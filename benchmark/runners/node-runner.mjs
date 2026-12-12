/**
 * Dual-Track Node.js Benchmark Runner.
 * Executes SV-*, DM-*, STRESS-01, and THRU-01 cases, records phase-isolated timings,
 * RSS / ArrayBuffer / WASM memory metrics, numerical invariants, and reference checkpoints.
 */

import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import QuantumCircuit, {
  NoiseModel,
  QuantumError,
  ReadoutError,
  depolarizingError,
  bitFlipError,
  phaseFlipError,
  amplitudeDampingError,
  phaseDampingError,
  thermalRelaxationError,
  detectCapabilities,
  estimateStatevectorMemory,
  estimateDensityMatrixMemory,
  warmUpWasmAsync,
  MemoryLimitError,
  ExecutionTimeoutError,
} from "../../src/index.js";
import { compileCircuitToIR } from "../../src/ir/circuit-ir.js";
import { optimizeIR } from "../../src/ir/statevector-optimizer.js";
import { optimizeDensityMatrixIR } from "../../src/ir/density-matrix-optimizer.js";
import { disposeWorkerPool, createWorkerExecutor } from "../../src/workers/worker-runtime.js";
import * as gen from "../generators/circuit-generator.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const SPEC_PATH = path.join(ROOT, "benchmark/specs/suite.json");
const RESULTS_DIR = path.join(ROOT, "benchmark/results");

function summarize(arr) {
  const s = arr.slice().sort((a, b) => a - b);
  const n = s.length;
  const sum = s.reduce((a, b) => a + b, 0);
  const pct = (p) => s[Math.min(n - 1, Math.floor((n - 1) * p))];
  const median = n % 2 === 1 ? s[(n - 1) >> 1] : 0.5 * (s[(n >> 1) - 1] + s[n >> 1]);
  return {
    runs: n,
    meanMs: Number((sum / n).toFixed(4)),
    medianMs: Number(median.toFixed(4)),
    iqrMs: Number((pct(0.75) - pct(0.25)).toFixed(4)),
    p90Ms: Number(pct(0.90).toFixed(4)),
    p99Ms: Number(pct(0.99).toFixed(4)),
    minMs: Number(s[0].toFixed(4)),
    maxMs: Number(s[n - 1].toFixed(4)),
  };
}

function populateCircuit(desc) {
  const c = new QuantumCircuit(desc.numQubits);
  for (const g of desc.gates) {
    if (g.name === "measure") {
      c.addGate("measure", -1, g.wires, { creg: { name: g.creg || "c", bit: g.cbit || 0 } });
    } else if (g.name === "reset") {
      c.addGate("reset", -1, g.wires);
    } else if (g.name === "mcx") {
      c.registerMCXGate(g.wires.length - 1);
      c.addGate(`mcx_${g.wires.length - 1}`, -1, g.wires);
    } else {
      const opts = {};
      if (g.params) opts.params = g.params;
      if (g.condition) opts.condition = g.condition;
      c.addGate(g.name, -1, g.wires, Object.keys(opts).length ? opts : undefined);
    }
  }
  return c;
}

function buildNoiseModel(kind) {
  const nm = new NoiseModel();
  if (kind === "standard_ansatz") {
    nm.addAllQubitQuantumError(thermalRelaxationError(50e-6, 70e-6, 50e-9), ["h", "rx", "ry", "rz"]);
    nm.addAllQubitQuantumError(depolarizingError(0.001, 1), ["x"]);
    nm.addAllQubitQuantumError(depolarizingError(0.01, 2), ["cx"]);
  } else if (kind === "depol") {
    nm.addAllQubitQuantumError(depolarizingError(0.02, 1), ["h", "rx", "ry", "rz"]);
    nm.addAllQubitQuantumError(depolarizingError(0.05, 2), ["cx", "cz", "cu1", "xx"]);
  } else if (kind === "pauli") {
    nm.addAllQubitQuantumError(bitFlipError(0.03), ["h", "ry"]);
    nm.addAllQubitQuantumError(phaseFlipError(0.03), ["rz", "x"]);
  } else if (kind === "ampDamp") {
    nm.addAllQubitQuantumError(amplitudeDampingError(0.04, 0, 0.02), ["h", "ry", "rz"]);
  } else if (kind === "phaseDamp") {
    nm.addAllQubitQuantumError(phaseDampingError(0.05), ["h", "ry", "rz"]);
  } else if (kind === "thermal_le") {
    nm.addAllQubitQuantumError(thermalRelaxationError(50e-6, 30e-6, 200e-9, 0.02), ["h", "ry", "rz"]);
  } else if (kind === "thermal_gt") {
    nm.addAllQubitQuantumError(thermalRelaxationError(40e-6, 70e-6, 200e-9, 0.02), ["h", "ry", "rz"]);
  } else if (kind === "customKraus") {
    const p = 0.04;
    const s0 = Math.sqrt(1 - p);
    const s1 = Math.sqrt(p / 3);
    const err = new QuantumError([
      new Float64Array([s0, 0, 0, 0, 0, 0, s0, 0]),
      new Float64Array([0, 0, s1, 0, s1, 0, 0, 0]),
      new Float64Array([0, 0, 0, -s1, 0, s1, 0, 0]),
      new Float64Array([s1, 0, 0, 0, 0, 0, -s1, 0]),
    ], { numQubits: 1 });
    nm.addAllQubitQuantumError(err, ["h", "ry", "rz"]);
  } else if (kind === "readout") {
    nm.addAllQubitQuantumError(depolarizingError(0.01, 1), ["h", "ry"]);
    nm.addAllQubitQuantumError(depolarizingError(0.02, 2), ["cx"]);
    nm.addAllQubitReadoutError(new ReadoutError([[0.97, 0.03], [0.02, 0.98]]));
  }
  return nm;
}

function measureMem() {
  const m = process.memoryUsage();
  return { rss: m.rss, heapUsed: m.heapUsed, external: m.external, arrayBuffers: m.arrayBuffers || 0 };
}

async function timeCircuit(desc, opts, runs = 3, noiseKind = null) {
  const c = populateCircuit(desc);
  c.setEngineOptions(opts);
  const nm = noiseKind ? buildNoiseModel(noiseKind) : null;
  if (nm) c.setNoiseModel(nm);

  const isAsync = opts.backend === "wasm-threads" || opts.backend === "auto" || opts.backend === "webgpu";
  const runOnce = () => (isAsync ? c.runAsync() : c.run());

  // Phase timing on warm run
  await runOnce(); // warmup
  const times = [];
  const memBefore = measureMem();
  let peakAb = memBefore.arrayBuffers;
  let peakRss = memBefore.rss;
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    await runOnce();
    times.push(performance.now() - t0);
    const m = measureMem();
    if (m.arrayBuffers > peakAb) peakAb = m.arrayBuffers;
    if (m.rss > peakRss) peakRss = m.rss;
  }

  const rawCompile0 = performance.now();
  const raw = compileCircuitToIR(c, opts);
  const compileMs = performance.now() - rawCompile0;

  const opt0 = performance.now();
  const optIR = opts.method === "density_matrix"
    ? optimizeDensityMatrixIR(raw, desc.numQubits, nm, opts)
    : optimizeIR(raw, desc.numQubits, opts);
  const optMs = performance.now() - opt0;

  // Invariants
  let normErr = 0;
  let traceVal = 1;
  let purityVal = 1;
  if (opts.method === "density_matrix") {
    traceVal = c.trace();
    purityVal = c.purity();
    normErr = Math.abs(traceVal - 1);
  } else {
    const view = c.getStatevectorView();
    let s = 0;
    for (let i = 0; i < view.length; i++) s += view[i] * view[i];
    normErr = Math.abs(s - 1);
  }
  const probs = opts.method === "density_matrix" ? null : c.probabilities();

  const memTheo = opts.method === "density_matrix"
    ? estimateDensityMatrixMemory(desc.numQubits, opts.precision || "float64").totalBytes
    : estimateStatevectorMemory(desc.numQubits, opts.precision || "float64").totalBytes;

  const result = {
    simulator: "ours-node",
    backend: c.stats.backend,
    precision: opts.precision || "float64",
    fusion: opts.fusion !== false,
    method: opts.method || "statevector",
    numQubits: desc.numQubits,
    gateCount: desc.gates.length,
    optimizedOps: optIR.length,
    ...summarize(times),
    compileMs: Number(compileMs.toFixed(4)),
    optMs: Number(optMs.toFixed(4)),
    theoBytes: memTheo,
    peakArrayBuffers: peakAb,
    peakRssBytes: peakRss,
    memOverheadRatio: Number(((c._stateBuffer?.capacityBytes || memTheo) / memTheo).toFixed(4)),
    normErr: Number(normErr.toExponential(3)),
    trace: Number(traceVal.toFixed(12)),
    purity: Number(purityVal.toFixed(12)),
    probs: probs ? probs.map((p) => Number(p.toFixed(10))) : null,
    status: "PASS",
  };

  c.dispose();
  return result;
}

async function runSVCases(spec, emit, aerQueue) {
  // SV-A01: Cold vs Warm phase breakdown across js, wasm-simd & wasm-threads
  const svA = spec.cases.find((c) => c.id === "SV-A01");
  for (const n of svA.qubits) {
    const desc = gen.buildBrickwallAnsatz(n, 4, 0xA01);
    const res = await timeCircuit(desc, { method: "statevector", backend: "auto", precision: "float64" }, n >= 22 ? 2 : svA.runs);
    emit({ caseId: "SV-A01", track: "sv", category: "A", workload: "brickwall_4L", ...res });
  }

  // SV-B01: Scaling sweep (auto f64 & f32, plus explicit js/wasm-simd)
  const svB = spec.cases.find((c) => c.id === "SV-B01");
  for (const precision of svB.precisions) {
    for (const n of svB.qubits) {
      const desc = gen.buildBrickwallAnsatz(n, 10, 0xB01);
      const runs = n >= 22 ? 2 : svB.runs;
      const resAuto = await timeCircuit(desc, { method: "statevector", backend: "auto", precision }, runs);
      emit({ caseId: "SV-B01", track: "sv", category: "B", workload: "brickwall_10L", ...resAuto });
      if (precision === "float64") {
        aerQueue.push({ caseId: "SV-B01", track: "sv", precision, fusion: true, desc, runs });
      }
      if (precision === "float64" && n <= 16) {
        const resSimd = await timeCircuit(desc, { method: "statevector", backend: "wasm-simd", precision }, runs);
        emit({ caseId: "SV-B01", track: "sv", category: "B", workload: "brickwall_10L", ...resSimd });
      }
    }
  }

  // SV-C01: Depth sweep
  const svC = spec.cases.find((c) => c.id === "SV-C01");
  for (const n of svC.qubits) {
    for (const d of svC.depths) {
      const desc = gen.buildRandomizedCircuit(n, d, 0xC01);
      for (const fusion of [true, false]) {
        const res = await timeCircuit(desc, { method: "statevector", backend: "auto", precision: "float64", fusion }, svC.runs);
        emit({ caseId: "SV-C01", track: "sv", category: "C", workload: `rand_d${d}`, ...res });
        aerQueue.push({ caseId: "SV-C01", track: "sv", precision: "float64", fusion, desc, runs: svC.runs });
      }
    }
  }

  // SV-D01: Gate-family & wire-stride microbenchmarks (n=20)
  const svD = spec.cases.find((c) => c.id === "SV-D01");
  const nD = svD.qubits;
  for (const g of svD.gates) {
    for (const stride of ["low", "high"]) {
      const w0 = stride === "low" ? 0 : nD - 1;
      const w1 = stride === "low" ? 1 : nD - 2;
      const w2 = stride === "low" ? 2 : nD - 3;
      const gates = [];
      for (let r = 0; r < svD.reps; r++) {
        if (["rx", "ry"].includes(g)) gates.push({ name: g, wires: [w0], params: { theta: 0.42 } });
        else if (g === "rz") gates.push({ name: g, wires: [w0], params: { phi: 0.42 } });
        else if (["cx", "cy", "cz", "swap"].includes(g)) gates.push({ name: g, wires: [w0, w1] });
        else if (g === "cp") gates.push({ name: "cu1", wires: [w0, w1], params: { lambda: 0.42 } });
        else if (g === "xx") gates.push({ name: "xx", wires: [w0, w1], params: { theta: 0.42 } });
        else if (g === "ccx") gates.push({ name: "ccx", wires: [w0, w1, w2] });
        else gates.push({ name: g, wires: [w0] });
      }
      const desc = { name: `micro_${g}_${stride}`, numQubits: nD, gates };
      const res = await timeCircuit(desc, { method: "statevector", backend: "wasm-threads", precision: "float64", fusion: false }, svD.runs);
      emit({ caseId: "SV-D01", track: "sv", category: "D", workload: g, stride, ...res });
    }
  }

  // SV-D02: Multi-controlled MCX
  const svD2 = spec.cases.find((c) => c.id === "SV-D02");
  for (const k of svD2.controls) {
    const gates = [{ name: "mcx", wires: Array.from({ length: k + 1 }, (_, i) => i) }];
    const desc = { name: `mcx_${k}`, numQubits: svD2.qubits, gates };
    const res = await timeCircuit(desc, { method: "statevector", backend: "auto", precision: "float64", fusion: false }, svD2.runs);
    emit({ caseId: "SV-D02", track: "sv", category: "D", workload: `mcx_k${k}`, ...res });
  }

  // SV-E01: Canonical families
  const svE = spec.cases.find((c) => c.id === "SV-E01");
  for (const fam of svE.families) {
    for (const n of svE.qubits) {
      let desc;
      if (fam === "product") desc = gen.buildProductCircuit(n, 6);
      else if (fam === "ghz") desc = gen.buildGHZ(n);
      else if (fam === "wstate") desc = gen.buildWState(n);
      else if (fam === "qft") desc = gen.buildQFT(n);
      else if (fam === "grover") desc = gen.buildGrover(n, 2);
      else if (fam === "vqe_hea") desc = gen.buildBrickwallAnsatz(n, 6);
      else desc = gen.buildQAOA(n, 2);
      const res = await timeCircuit(desc, { method: "statevector", backend: "auto", precision: "float64", fusion: true }, svE.runs);
      emit({ caseId: "SV-E01", track: "sv", category: "E", workload: fam, ...res });
      aerQueue.push({ caseId: "SV-E01", track: "sv", precision: "float64", fusion: true, desc, runs: svE.runs });
    }
  }

  // SV-F01: Memory audit + dispose retention
  const svF = spec.cases.find((c) => c.id === "SV-F01");
  for (const precision of svF.precisions) {
    for (const n of svF.qubits) {
      const desc = gen.buildGHZ(n);
      const before = measureMem();
      const res = await timeCircuit(desc, { method: "statevector", backend: "auto", precision, maxQubits: 27 }, 1);
      if (global.gc) global.gc();
      const afterDispose = measureMem();
      emit({
        caseId: "SV-F01", track: "sv", category: "F", workload: "memory_audit",
        ...res,
        retainedDeltaBytes: afterDispose.arrayBuffers - before.arrayBuffers
      });
    }
  }

  // SV-G01: Sampling GHZ vs W vs Random uniform
  const svG1 = spec.cases.find((c) => c.id === "SV-G01");
  for (const n of svG1.qubits) {
    for (const distKind of ["ghz", "wstate", "random_uniform"]) {
      const desc = distKind === "ghz" ? gen.buildGHZ(n) : distKind === "wstate" ? gen.buildWState(n) : gen.buildRandomizedCircuit(n, n * 6, 0x999);
      const c = populateCircuit(desc);
      await c.runAsync();
      const probT0 = performance.now();
      c.probabilities();
      const probMs = performance.now() - probT0;
      for (const shots of svG1.shots) {
        const times = [];
        for (let r = 0; r < svG1.runs; r++) {
          const t0 = performance.now();
          c.measureAllMultishot(shots, false, { seed: 42 + r });
          times.push(performance.now() - t0);
        }
        emit({
          caseId: "SV-G01", track: "sv", category: "G", workload: distKind,
          simulator: "ours-node", numQubits: n, shots, probMs: Number(probMs.toFixed(4)),
          ...summarize(times), status: "PASS"
        });
      }
      c.dispose();
    }
  }

  // SV-G02: Dynamic circuits
  const svG2 = spec.cases.find((c) => c.id === "SV-G02");
  for (const m of svG2.midMeasures) {
    const desc = gen.buildDynamicCircuit(svG2.qubits, m);
    const res = await timeCircuit(desc, { method: "statevector", backend: "auto", precision: "float64" }, svG2.runs);
    emit({ caseId: "SV-G02", track: "sv", category: "G", workload: `dynamic_m${m}`, ...res });
  }

  // SV-H01: Numerical echo f64 vs f32
  const svH = spec.cases.find((c) => c.id === "SV-H01");
  for (const n of svH.qubits) {
    for (const d of svH.depths) {
      const desc = gen.buildEchoCircuit(n, d >> 1);
      for (const precision of ["float64", "float32"]) {
        const res = await timeCircuit(desc, { method: "statevector", backend: "auto", precision }, svH.runs);
        const c = populateCircuit(desc);
        await c.runAsync(null, { method: "statevector", precision });
        const p0 = c.probabilities()[0]; // Note: marginal P(q0=1), check state[0] fidelity!
        const view = c.getStatevectorView();
        const amp0Sq = view[0] * view[0] + view[1] * view[1];
        c.dispose();
        emit({
          caseId: "SV-H01", track: "sv", category: "H", workload: `echo_d${d}`,
          ...res, echoInfidelity: Number(Math.max(0, 1 - amp0Sq).toExponential(3)), _p0: p0
        });
      }
    }
  }
}

async function runDMCases(spec, emit, aerQueue) {
  // DM-B01: Noisy 3L Ansatz scaling (f64 & f32)
  const dmB = spec.cases.find((c) => c.id === "DM-B01");
  for (const precision of dmB.precisions) {
    for (const n of dmB.qubits) {
      const desc = gen.buildBrickwallAnsatz(n, 3, 0xD0B1);
      const runs = n >= 12 ? 2 : dmB.runs;
      const res = await timeCircuit(desc, { method: "density_matrix", backend: "auto", precision }, runs, "standard_ansatz");
      emit({ caseId: "DM-B01", track: "dm", category: "B", workload: "noisy_ansatz_3L", ...res });
      if (precision === "float64") {
        aerQueue.push({ caseId: "DM-B01", track: "dm", precision, fusion: true, noiseKind: "standard_ansatz", desc, runs });
      }
    }
  }

  // DM-E01: Structured noisy DM families
  const dmE = spec.cases.find((c) => c.id === "DM-E01");
  for (const fam of dmE.families) {
    for (const n of dmE.qubits) {
      const desc = fam === "ghz" ? gen.buildGHZ(n)
        : fam === "wstate" ? gen.buildWState(n)
        : fam === "qft" ? gen.buildQFT(n)
        : fam === "vqe_hea" ? gen.buildBrickwallAnsatz(n, 3)
        : gen.buildQAOA(n, 2);
      const res = await timeCircuit(desc, { method: "density_matrix", backend: "auto", precision: "float64" }, dmE.runs, "standard_ansatz");
      emit({ caseId: "DM-E01", track: "dm", category: "E", workload: fam, ...res });
      aerQueue.push({ caseId: "DM-E01", track: "dm", precision: "float64", fusion: true, noiseKind: "standard_ansatz", desc, runs: dmE.runs });
    }
  }

  // DM-F01: Memory audit O(4^n)
  const dmF = spec.cases.find((c) => c.id === "DM-F01");
  for (const precision of dmF.precisions) {
    for (const n of dmF.qubits) {
      if (precision === "float64" && n > 13) continue;
      const desc = gen.buildGHZ(n);
      const before = measureMem();
      const res = await timeCircuit(desc, { method: "density_matrix", backend: "auto", precision, maxQubits: 14 }, 1, "depol");
      if (global.gc) global.gc();
      const afterDispose = measureMem();
      emit({
        caseId: "DM-F01", track: "dm", category: "F", workload: "dm_memory_audit",
        ...res, retainedDeltaBytes: afterDispose.arrayBuffers - before.arrayBuffers
      });
    }
  }

  // DM-I01: DM primitive operations
  const dmI = spec.cases.find((c) => c.id === "DM-I01");
  for (const n of dmI.qubits) {
    const c = populateCircuit(gen.buildBrickwallAnsatz(n, 2));
    c.setEngineOptions({ method: "density_matrix", precision: "float64" });
    c.setNoiseModel(buildNoiseModel("standard_ansatz"));
    await c.runAsync();
    const benchOp = (fn) => {
      const t = [];
      for (let i = 0; i < 3; i++) { const t0 = performance.now(); fn(); t.push(performance.now() - t0); }
      return summarize(t).medianMs;
    };
    const traceMs = benchOp(() => c.trace());
    const purityMs = benchOp(() => c.purity());
    const expPauliMs = benchOp(() => c.expectationValue("Z".repeat(n)));
    const pt1QMs = benchOp(() => c.partialTrace(0));
    const pt2QMs = benchOp(() => c.partialTrace([0, 1]));
    const entropyMs = n <= 7 ? benchOp(() => c.entropy()) : null;
    const dmMatMs = n <= 8 ? benchOp(() => c.densityMatrix()) : null;
    c.dispose();
    emit({
      caseId: "DM-I01", track: "dm", category: "I", workload: "dm_primitives",
      simulator: "ours-node", numQubits: n, traceMs, purityMs, expPauliMs, pt1QMs, pt2QMs, entropyMs, dmMatMs, status: "PASS"
    });
  }

  // DM-J01: Noise channel families
  const dmJ1 = spec.cases.find((c) => c.id === "DM-J01");
  for (const ch of dmJ1.channels) {
    for (const n of dmJ1.qubits) {
      const desc = gen.buildBrickwallAnsatz(n, 2, 0x301);
      const res = await timeCircuit(desc, { method: "density_matrix", backend: "auto", precision: "float64" }, dmJ1.runs, ch);
      emit({ caseId: "DM-J01", track: "dm", category: "J", workload: ch, ...res });
      aerQueue.push({ caseId: "DM-J01", track: "dm", precision: "float64", fusion: true, noiseKind: ch, desc, runs: dmJ1.runs });
    }
  }

  // DM-J02: Un-specialized noisy 2Q gates (cz, cp, xx vs cx)
  const dmJ2 = spec.cases.find((c) => c.id === "DM-J02");
  for (const g2 of dmJ2.gates) {
    for (const n of dmJ2.qubits) {
      const gates = [];
      for (let q = 0; q < n; q++) gates.push({ name: "ry", wires: [q], params: { theta: 0.7 } });
      for (let q = 0; q + 1 < n; q++) {
        if (g2 === "cp") gates.push({ name: "cu1", wires: [q, q + 1], params: { lambda: 0.6 } });
        else if (g2 === "xx") gates.push({ name: "xx", wires: [q, q + 1], params: { theta: 0.6 } });
        else gates.push({ name: g2, wires: [q, q + 1] });
      }
      const desc = { name: `noisy_${g2}`, numQubits: n, gates };
      const res = await timeCircuit(desc, { method: "density_matrix", backend: "auto", precision: "float64" }, dmJ2.runs, "depol");
      emit({ caseId: "DM-J02", track: "dm", category: "J", workload: `noisy_2q_${g2}`, ...res });
      aerQueue.push({ caseId: "DM-J02", track: "dm", precision: "float64", fusion: true, noiseKind: "depol", desc, runs: dmJ2.runs });
    }
  }

  // DM-J03: ReadoutError + multishot sampling
  const dmJ3 = spec.cases.find((c) => c.id === "DM-J03");
  for (const n of dmJ3.qubits) {
    const c = populateCircuit(gen.buildBrickwallAnsatz(n, 2));
    c.setEngineOptions({ method: "density_matrix", precision: "float64" });
    c.setNoiseModel(buildNoiseModel("readout"));
    await c.runAsync();
    for (const shots of dmJ3.shots) {
      const times = [];
      for (let r = 0; r < dmJ3.runs; r++) {
        const t0 = performance.now();
        c.measureAllMultishot(shots, false, { seed: 77 + r });
        times.push(performance.now() - t0);
      }
      emit({
        caseId: "DM-J03", track: "dm", category: "J", workload: "readout_multishot",
        simulator: "ours-node", numQubits: n, shots, ...summarize(times), status: "PASS"
      });
    }
    c.dispose();
  }

  // DM-TR01: statevector_trajectory crossover
  const dmTr = spec.cases.find((c) => c.id === "DM-TR01");
  const nm = buildNoiseModel("standard_ansatz");
  for (const n of dmTr.qubits) {
    const desc = gen.buildBrickwallAnsatz(n, 2, 0x7801);
    for (const shots of dmTr.shots) {
      const c = populateCircuit(desc);
      c.setEngineOptions({ method: "statevector_trajectory", precision: "float64" });
      c.setNoiseModel(nm);
      const times = [];
      for (let r = 0; r < dmTr.runs; r++) {
        const t0 = performance.now();
        c.run(null, { shots, seed: 100 + r });
        times.push(performance.now() - t0);
      }
      c.dispose();
      emit({
        caseId: "DM-TR01", track: "dm", category: "B/J", workload: "trajectory",
        simulator: "ours-node", method: "statevector_trajectory", numQubits: n, shots,
        ...summarize(times), status: "PASS"
      });
    }
  }
}

async function runStressAndThru(spec, emit) {
  // STRESS-01: Subprocess / Guardrails & Post-OOM recovery
  let svOomCaught = false;
  let dmOomCaught = false;
  let abortCaught = false;

  try {
    const c = new QuantumCircuit(60);
    c.run();
  } catch (e) {
    svOomCaught = e instanceof MemoryLimitError;
  }

  try {
    const c = new QuantumCircuit(15);
    c.setEngineOptions({ method: "density_matrix" });
    c.run();
  } catch (e) {
    dmOomCaught = e instanceof MemoryLimitError;
  }

  try {
    const ac = new AbortController();
    const desc = gen.buildRandomizedCircuit(18, 400, 0x999);
    const c = populateCircuit(desc);
    ac.abort();
    await c.runAsync(null, { backend: "wasm-threads", signal: ac.signal });
    c.dispose();
  } catch (e) {
    abortCaught = e instanceof ExecutionTimeoutError;
  }

  // 50,000-gate stress test
  const t50k0 = performance.now();
  const c50k = new QuantumCircuit(8);
  for (let i = 0; i < 50000; i++) c50k.addGate(i % 2 === 0 ? "rx" : "rz", -1, i % 8, { params: { theta: 0.01, phi: 0.01 } });
  await c50k.runAsync();
  const ms50k = performance.now() - t50k0;
  c50k.dispose();

  // Post-OOM recovery check
  const rec = new QuantumCircuit(4);
  rec.addGate("h", 0, 0);
  rec.addGate("cx", 1, [0, 1]);
  await rec.runAsync();
  const probs = rec.probabilities();
  const recoveryOk = Math.abs(probs[0] - 0.5) < 1e-12 && Math.abs(probs[1] - 0.5) < 1e-12;
  rec.dispose();

  emit({
    caseId: "STRESS-01", track: "stress", category: "K", workload: "guardrails_recovery",
    simulator: "ours-node", svOomCaught, dmOomCaught, abortCaught, ms50k: Number(ms50k.toFixed(2)), recoveryOk,
    status: (svOomCaught && dmOomCaught && abortCaught && recoveryOk) ? "PASS" : "FAIL"
  });

  // THRU-01: 300 pooled vs fresh circuits
  const thru = spec.cases.find((c) => c.id === "THRU-01");
  const svDesc = gen.buildBrickwallAnsatz(thru.svQubits, 3, 0x111);
  const dmDesc = gen.buildBrickwallAnsatz(thru.dmQubits, 2, 0x222);

  for (const mode of ["reused", "fresh"]) {
    const tList = [];
    const m0 = measureMem();
    const sharedC = mode === "reused" ? populateCircuit(svDesc) : null;
    if (sharedC) sharedC.setEngineOptions({ method: "statevector", backend: "wasm-simd" });
    for (let i = 0; i < thru.iterations; i++) {
      const t0 = performance.now();
      const c = sharedC || populateCircuit(svDesc);
      c.run(null, { method: "statevector", backend: "wasm-simd" });
      tList.push(performance.now() - t0);
      if (!sharedC) c.dispose();
    }
    if (sharedC) sharedC.dispose();
    const m1 = measureMem();
    const s = summarize(tList);
    const totalMs = tList.reduce((a, b) => a + b, 0);
    emit({
      caseId: "THRU-01", track: "thru", category: "L", workload: `sv_${mode}`,
      simulator: "ours-node", numQubits: thru.svQubits, iterations: thru.iterations,
      circuitsPerSec: Number(((thru.iterations * 1000) / totalMs).toFixed(2)),
      ...s, rssDeltaBytes: m1.rss - m0.rss, status: "PASS"
    });
  }

  {
    const tList = [];
    const nm = buildNoiseModel("standard_ansatz");
    const c = populateCircuit(dmDesc);
    c.setEngineOptions({ method: "density_matrix", backend: "wasm-simd" });
    c.setNoiseModel(nm);
    for (let i = 0; i < thru.iterations; i++) {
      const t0 = performance.now();
      c.run();
      tList.push(performance.now() - t0);
    }
    c.dispose();
    const totalMs = tList.reduce((a, b) => a + b, 0);
    emit({
      caseId: "THRU-01", track: "thru", category: "L", workload: "dm_reused",
      simulator: "ours-node", numQubits: thru.dmQubits, iterations: thru.iterations,
      circuitsPerSec: Number(((thru.iterations * 1000) / totalMs).toFixed(2)),
      ...summarize(tList), status: "PASS"
    });
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const trackArg = [...args].find((a) => a.startsWith("--track="))?.split("=")[1] || "all";
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const spec = JSON.parse(fs.readFileSync(SPEC_PATH, "utf8"));

  await warmUpWasmAsync();
  await createWorkerExecutor();

  const outLines = [];
  const aerQueue = [];
  const emit = (rec) => {
    outLines.push(JSON.stringify(rec));
  };

  // Write host manifest
  const caps = detectCapabilities();
  emit({
    type: "manifest",
    timestamp: new Date().toISOString(),
    os: `${os.type()} ${os.release()} (${os.arch()})`,
    cpu: os.cpus()[0]?.model || "unknown",
    logicalCores: os.cpus().length,
    totalRamBytes: os.totalmem(),
    nodeVersion: process.version,
    capabilities: caps,
  });

  if (trackArg === "all" || trackArg === "sv") await runSVCases(spec, emit, aerQueue);
  if (trackArg === "all" || trackArg === "dm") await runDMCases(spec, emit, aerQueue);
  if (trackArg === "all" || trackArg === "stress" || trackArg === "thru") await runStressAndThru(spec, emit);

  fs.writeFileSync(path.join(RESULTS_DIR, "node.ndjson"), outLines.join("\n") + "\n");
  if (aerQueue.length > 0) {
    fs.writeFileSync(path.join(RESULTS_DIR, "aer-tasks.json"), JSON.stringify(aerQueue));
  }

  await disposeWorkerPool();
  console.log(`Node benchmark wrote ${outLines.length} NDJSON records (${aerQueue.length} Aer tasks queued).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
