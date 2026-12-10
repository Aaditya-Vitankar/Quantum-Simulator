/**
 * Comprehensive Comparative & Scaling Benchmark Suite.
 * Benchmarks:
 *   Cat A: Initialization, memory allocation, backend startup
 *   Cat B: Single-qubit gates (X, Y, Z, H, S, T, RX, RY, RZ)
 *   Cat C: Multi-qubit gates (CX, CY, CZ, SWAP, CU1/CP, CCX, MCX)
 *   Cat D: Circuits (Bell, GHZ, QFT, Random, Deep Ansatz) & Qubit Scaling
 *   Cat E: Measurement & multishot sampling (probabilities, 1-shot, 1k, 100k shots)
 * Compares across internal backends (JS, WASM SIMD, WASM Threads-f64, WASM Threads-f32, Auto)
 * and an optional external reference comparator when `REF_QC_PATH` is configured.
 */

import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { createRequire } from "node:module";
import QuantumCircuit, { detectCapabilities, estimateStatevectorMemory } from "../src/index.js";
import { StateBuffer } from "../src/memory/state-buffer.js";
import { warmUpWasmAsync } from "../src/kernels/wasm-backend.js";
import { disposeWorkerPool, createWorkerExecutor } from "../src/workers/worker-runtime.js";

const require = createRequire(import.meta.url);
let RefQuantumCircuit = null;
try {
  const refPath = process.env.REF_QC_PATH
    ? path.resolve(process.env.REF_QC_PATH)
    : require.resolve("quantum-circuit");
  if (fs.existsSync(refPath)) RefQuantumCircuit = require(refPath);
} catch {
  RefQuantumCircuit = null;
}

function summarizeSamples(samples) {
  const sorted = samples.slice().sort((a, b) => a - b);
  const n = sorted.length;
  const median = n % 2 === 1 ? sorted[(n - 1) >> 1] : 0.5 * (sorted[n / 2 - 1] + sorted[n / 2]);
  const q1 = sorted[Math.floor(n * 0.25)];
  const q3 = sorted[Math.floor(n * 0.75)];
  return { median, min: sorted[0], max: sorted[n - 1], iqr: q3 - q1 };
}

function measureSync(fn, warmups = 2, runs = 7) {
  for (let i = 0; i < warmups; i++) fn();
  const samples = [];
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    fn();
    samples.push(performance.now() - t0);
  }
  return summarizeSamples(samples);
}

async function measureAsync(fn, warmups = 1, runs = 5) {
  for (let i = 0; i < warmups; i++) await fn();
  const samples = [];
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    await fn();
    samples.push(performance.now() - t0);
  }
  return summarizeSamples(samples);
}

function buildGHZ(QC, n) {
  const c = new QC(n);
  c.addGate("h", 0, 0);
  for (let i = 0; i < n - 1; i++) c.addGate("cx", i + 1, [i, i + 1]);
  return c;
}

function buildQFT(QC, n) {
  const c = new QC(n);
  let col = 0;
  for (let i = 0; i < n; i++) {
    c.addGate("h", col++, i);
    for (let j = i + 1; j < n; j++) {
      const k = j - i + 1;
      c.addGate("cu1", col++, [j, i], { params: { lambda: Math.PI / Math.pow(2, k - 1) } });
    }
  }
  for (let i = 0; i < Math.floor(n / 2); i++) {
    c.addGate("swap", col++, [i, n - 1 - i]);
  }
  return c;
}

function buildDeepAnsatz(QC, n, layers = 8) {
  const c = new QC(n);
  let col = 0;
  for (let l = 0; l < layers; l++) {
    for (let q = 0; q < n; q++) {
      c.addGate("ry", col, q, { params: { theta: 0.31 + l * 0.07 + q * 0.03 } });
      c.addGate("rz", col + 1, q, { params: { phi: 0.19 + l * 0.05 + q * 0.02 } });
    }
    col += 2;
    for (let q = l & 1; q + 1 < n; q += 2) {
      c.addGate("cx", col++, [q, q + 1]);
    }
  }
  return c;
}

function buildRandomBench(QC, n, depth = 12) {
  const c = new QC(n);
  let seed = 0x13572468 + n;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const g1 = ["h", "x", "rx", "ry", "rz", "s", "t"];
  let col = 0;
  for (let d = 0; d < depth; d++) {
    for (let q = 0; q < n; q++) {
      const name = g1[Math.floor(rand() * g1.length)];
      const opts = name.startsWith("r") ? { params: { theta: 0.5, phi: 0.5 } } : undefined;
      c.addGate(name, col, q, opts);
    }
    col++;
    for (let q = d & 1; q + 1 < n; q += 2) {
      c.addGate(rand() < 0.6 ? "cx" : "cz", col++, [q, q + 1]);
    }
  }
  return c;
}

function fmtMs(stat) {
  return `${stat.median.toFixed(2)}ms (iqr ${stat.iqr.toFixed(2)})`;
}

async function runBenchmarks() {
  const caps = detectCapabilities();
  const cpus = os.cpus();

  console.log("=== Quantum Statevector Simulator Benchmarks ===");
  console.log(`OS: ${os.type()} ${os.release()} (${os.arch()})`);
  console.log(`Runtime: Node ${process.version}`);
  console.log(`CPU: ${cpus[0]?.model || "unknown"} (${cpus.length} logical cores)`);
  console.log(`RAM: ${(os.totalmem() / (1024 ** 3)).toFixed(2)} GiB`);
  console.log(`Capabilities: WASM=${caps.hasWasm}, SIMD=${caps.hasWasmSimd}, Threads=${caps.hasMultithreading}`);
  console.log(`Reference comparator: ${RefQuantumCircuit ? "enabled" : "disabled (set REF_QC_PATH to enable)"}\n`);

  // Warm up WASM and worker pool (timed separately from circuit execution)
  const tWasmStart = performance.now();
  await warmUpWasmAsync();
  const wasmInitMs = performance.now() - tWasmStart;

  const tPoolStart = performance.now();
  const pool = await createWorkerExecutor();
  const poolInitMs = performance.now() - tPoolStart;

  // Cat A: Initialization
  console.log("--- Category A: Initialization & Memory ---");
  console.log(`Backend warm-up: WASM=${wasmInitMs.toFixed(2)}ms, WorkerPool(${pool.numWorkers} workers)=${poolInitMs.toFixed(2)}ms`);
  for (const n of [12, 16, 20, 22]) {
    const est64 = estimateStatevectorMemory(n, "float64");
    const sb = new StateBuffer();
    const stat = measureSync(() => {
      sb.allocate(n, "float64", "wasm");
      sb.initBasisState(0);
    }, 1, 5);
    sb.dispose();
    console.log(`  Init n=${n} (${(est64.totalBytes / (1024 * 1024)).toFixed(2)} MiB f64): ${fmtMs(stat)}`);
  }

  // Cat B: Single-Qubit Gates (50 gates on n=16 and n=20)
  console.log("\n--- Category B: Single-Qubit Gates (10 gates each, n=18, unfused) ---");
  for (const g of ["x", "y", "z", "h", "s", "t", "rx", "ry", "rz"]) {
    const c = new QuantumCircuit(18);
    const opts = g.startsWith("r") ? { params: { theta: 0.42, phi: 0.42 } } : undefined;
    for (let rep = 0; rep < 10; rep++) c.addGate(g, rep, rep % 18, opts);
    c.run(null, { backend: "js", fusion: false }); // pre-allocate
    const sJs = measureSync(() => c.run(null, { backend: "js", fusion: false }), 1, 5);
    const sSimd = measureSync(() => c.run(null, { backend: "wasm-simd", fusion: false }), 1, 5);
    const sThr = await measureAsync(() => c.runAsync(null, { backend: "wasm-threads", fusion: false }), 1, 5);
    console.log(`  ${g.padEnd(3)} n=18: JS=${sJs.median.toFixed(2)}ms | SIMD=${sSimd.median.toFixed(2)}ms | Threads=${sThr.median.toFixed(2)}ms`);
  }

  // Cat C: Multi-Qubit Gates (10 gates on n=18)
  console.log("\n--- Category C: Multi-Qubit Gates (10 gates each, n=18, unfused) ---");
  for (const spec of [
    { name: "cx", wires: [0, 5] },
    { name: "cy", wires: [0, 5] },
    { name: "cz", wires: [0, 5] },
    { name: "swap", wires: [2, 9] },
    { name: "cu1", wires: [1, 7], opts: { params: { lambda: 0.7 } } },
    { name: "ccx", wires: [0, 3, 8] }
  ]) {
    const c = new QuantumCircuit(18);
    for (let rep = 0; rep < 10; rep++) c.addGate(spec.name, rep, spec.wires, spec.opts);
    const sJs = measureSync(() => c.run(null, { backend: "js", fusion: false }), 1, 5);
    const sSimd = measureSync(() => c.run(null, { backend: "wasm-simd", fusion: false }), 1, 5);
    const sThr = await measureAsync(() => c.runAsync(null, { backend: "wasm-threads", fusion: false }), 1, 5);
    console.log(`  ${spec.name.padEnd(4)} n=18: JS=${sJs.median.toFixed(2)}ms | SIMD=${sSimd.median.toFixed(2)}ms | Threads=${sThr.median.toFixed(2)}ms`);
  }

  // Cat D: Circuits & Comparative Scaling (Across Internal Backends & Reference)
  console.log("\n--- Category D: Comparative Circuits & Qubit Scaling ---");
  const scenarios = [
    { name: "GHZ", fn: (QC, n) => buildGHZ(QC, n), qubits: [10, 14, 18, 20, 22] },
    { name: "QFT", fn: (QC, n) => buildQFT(QC, n), qubits: [10, 14, 18, 20] },
    { name: "DeepAnsatz-8", fn: (QC, n) => buildDeepAnsatz(QC, n, 8), qubits: [10, 14, 18, 20, 22] },
    { name: "Random-12", fn: (QC, n) => buildRandomBench(QC, n, 12), qubits: [10, 14, 18] }
  ];

  for (const sc of scenarios) {
    console.log(`\n  [${sc.name}]`);
    for (const n of sc.qubits) {
      const c = sc.fn(QuantumCircuit, n);
      const gates = c.numGates();
      const depth = c.getDepth();
      const memMiB = (estimateStatevectorMemory(n, "float64").totalBytes / (1024 * 1024)).toFixed(2);

      let refStr = "N/A";
      let accStr = "";
      if (RefQuantumCircuit && n <= 14) {
        const cr = sc.fn(RefQuantumCircuit, n);
        const sRef = measureSync(() => cr.run(), 0, 2);
        refStr = `${sRef.median.toFixed(2)}ms`;
        if (n <= 14) {
          c.run(null, { backend: "wasm-simd" });
          const v = c.getStatevectorView();
          const pRef = cr.probabilities();
          const pSim = c.probabilities();
          let maxP = 0;
          for (let q = 0; q < n; q++) maxP = Math.max(maxP, Math.abs(pRef[q] - pSim[q]));
          accStr = ` | maxΔp=${maxP.toExponential(1)}`;
        }
      }

      const runs = n >= 20 ? 3 : 5;
      const sJs = n <= 20 ? measureSync(() => c.run(null, { backend: "js" }), 1, runs) : null;
      const sSimd = measureSync(() => c.run(null, { backend: "wasm-simd" }), 1, runs);
      const sThr = await measureAsync(() => c.runAsync(null, { backend: "wasm-threads" }), 1, runs);
      const sF32 = await measureAsync(() => c.runAsync(null, { backend: "wasm-threads", precision: "float32" }), 1, runs);
      const sAuto = await measureAsync(() => c.runAsync(null, { backend: "auto" }), 1, runs);

      const jsText = sJs ? `${sJs.median.toFixed(2)}ms` : "skip";
      console.log(
        `    n=${String(n).padStart(2)} (g=${gates}, d=${depth}, ${memMiB}MiB): ` +
        `Ref=${refStr} | JS=${jsText} | SIMD=${sSimd.median.toFixed(2)}ms | Threads-f64=${sThr.median.toFixed(2)}ms | Threads-f32=${sF32.median.toFixed(2)}ms | Auto(${c.stats.backend})=${sAuto.median.toFixed(2)}ms${accStr}`
      );
    }
  }

  // Cat E: Measurement & Multishot Sampling
  console.log("\n--- Category E: Measurement & Sampling ---");
  for (const n of [12, 16, 20]) {
    const c = buildDeepAnsatz(QuantumCircuit, n, 4);
    c.run();
    const sProb = measureSync(() => c.probabilities(), 1, 5);
    const s1 = measureSync(() => c.measureAll(true), 1, 5);
    const s1k = measureSync(() => c.measureAllMultishot(1000), 1, 5);
    const s100k = measureSync(() => c.measureAllMultishot(100000), 1, 3);

    let refSampleStr = "";
    if (RefQuantumCircuit && n <= 14) {
      const cr = buildDeepAnsatz(RefQuantumCircuit, n, 4);
      cr.run();
      const sRef1k = measureSync(() => cr.measureAllMultishot(1000), 1, 3);
      refSampleStr = ` | Ref-1k=${sRef1k.median.toFixed(2)}ms`;
    }

    console.log(
      `  n=${n}: prob=${sProb.median.toFixed(2)}ms | 1-shot=${s1.median.toFixed(2)}ms | 1k-shots=${s1k.median.toFixed(2)}ms | 100k-shots=${s100k.median.toFixed(2)}ms${refSampleStr}`
    );
  }

  disposeWorkerPool();
}

runBenchmarks().catch((err) => {
  console.error(err);
  process.exit(1);
});
