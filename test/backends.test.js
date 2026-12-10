import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import QuantumCircuit, { detectCapabilities } from "../src/index.js";
import { selectBackend } from "../src/backends/backend-selector.js";
import { disposeWorkerPool } from "../src/workers/worker-runtime.js";

const require = createRequire(import.meta.url);

function maxStateDiff(aView, bView) {
  let maxErr = 0;
  for (let i = 0; i < aView.length; i++) {
    const d = Math.abs(aView[i] - bView[i]);
    if (d > maxErr) maxErr = d;
  }
  return maxErr;
}

function buildTestWorkload(n, includeMultiQubit = true) {
  const qc = new QuantumCircuit(n);
  let col = 0;
  for (let q = 0; q < n; q++) qc.addGate("h", col, q);
  col++;
  for (let q = 0; q < n - 1; q++) {
    qc.addGate("cx", col++, [q, q + 1]);
    qc.addGate("rz", col++, q + 1, { params: { phi: 0.37 * (q + 1) } });
  }
  for (let q = 0; q < n; q++) {
    qc.addGate("rx", col, q, { params: { theta: 0.25 + q * 0.1 } });
    qc.addGate("ry", col + 1, q, { params: { theta: 0.45 - q * 0.05 } });
    qc.addGate("rz", col + 2, q, { params: { phi: 0.15 * (q + 1) } });
  }
  col += 3;
  if (includeMultiQubit && n >= 4) {
    qc.addGate("swap", col++, [0, 3]);
    qc.addGate("cu1", col++, [1, 2], { params: { lambda: 0.91 } });
    qc.addGate("cz", col++, [0, 2]);
    qc.addGate("ccx", col++, [0, 1, 3]);
    qc.addGate("mcx_2", col++, [0, 1, 2]); // multi-controlled if needed or standard gates
  }
  return qc;
}

function buildCrossBackendCircuit(n) {
  const c = new QuantumCircuit(n);
  let col = 0;
  for (let q = 0; q < n; q++) c.addGate("h", col, q);
  col++;
  for (let q = 0; q < n - 1; q++) {
    c.addGate("cx", col++, [q, q + 1]);
    c.addGate("cu1", col++, [q, (q + 2) % n], { params: { lambda: 0.41 * (q + 1) } });
    c.addGate("cz", col++, [(q + 1) % n, q]);
  }
  for (let q = 0; q < n; q++) {
    c.addGate("rx", col, q, { params: { theta: 0.33 * (q + 1) } });
    c.addGate("ry", col + 1, q, { params: { theta: 0.21 * (q + 1) } });
    c.addGate("s", col + 2, q);
    c.addGate("sdg", col + 3, q);
    c.addGate("t", col + 4, q);
    c.addGate("u2", col + 5, q, { params: { phi: 0.12, lambda: 0.77 } });
  }
  col += 6;
  c.addGate("swap", col++, [0, n - 1]);
  c.addGate("ccx", col++, [0, 1, 2]);
  c.addGate("crx", col++, [2, 5], { params: { theta: 0.65 } });
  c.addGate("xx", col++, [3, 4], { params: { theta: 0.52 } });
  c.addGate("cswap", col++, [1, 4, 6]);
  return c;
}

test("Cross-backend equivalence: js vs wasm vs wasm-simd vs wasm-threads (f64)", async () => {
  const n = 11; // > 256 pairs so threads slice cleanly across all workers
  const make = () => buildCrossBackendCircuit(n);

  const cJs = make();
  const cWasm = make();
  const cSimd = make();
  const cThreads = make();

  cJs.run(null, { backend: "js", precision: "float64", fusionThreshold: 2 });
  cWasm.run(null, { backend: "wasm", precision: "float64", fusionThreshold: 2 });
  cSimd.run(null, { backend: "wasm-simd", precision: "float64", fusionThreshold: 2 });
  await cThreads.runAsync(null, { backend: "wasm-threads", precision: "float64", fusionThreshold: 2 });

  const vJs = cJs.getStatevectorView();
  const vWasm = cWasm.getStatevectorView();
  const vSimd = cSimd.getStatevectorView();
  const vThreads = cThreads.getStatevectorView();

  assert.ok(maxStateDiff(vJs, vWasm) < 1e-12, "JS vs WASM-Scalar mismatch");
  assert.ok(maxStateDiff(vJs, vSimd) < 1e-12, "JS vs WASM-SIMD mismatch");
  assert.ok(maxStateDiff(vJs, vThreads) < 1e-12, "JS vs WASM-Threads mismatch");

  // Also test 4-qubit diagonal + multi-qubit fusion inside wasm-threads directly (float64 & float32)
  for (const [precision, tol] of [["float64", 1e-12], ["float32", 2e-5]]) {
    const cFused = new QuantumCircuit(11);
    for (let q = 0; q < 11; q++) cFused.addGate("h", 0, q);
    for (let rep = 0; rep < 3; rep++) {
      cFused.addGate("t", 1 + rep * 4, 0);
      cFused.addGate("s", 1 + rep * 4, 1);
      cFused.addGate("cz", 2 + rep * 4, [0, 1]);
      cFused.addGate("cu1", 2 + rep * 4, [2, 3], { params: { lambda: 0.5 } });
      cFused.addGate("cx", 3 + rep * 4, [1, 2]);
      cFused.addGate("ry", 4 + rep * 4, 3, { params: { theta: 0.4 } });
    }
    const cRef = new QuantumCircuit();
    cRef.load(cFused.save());
    cRef.run(null, { backend: "js", precision, fusion: false });
    await cFused.runAsync(null, { backend: "wasm-threads", precision, fusion: true, fusionThreshold: 2, fusionMaxQubits: 4 });
    assert.ok(maxStateDiff(cRef.getStatevectorView(), cFused.getStatevectorView()) < tol, `wasm-threads 4Q fused ${precision} mismatch`);
  }
});

test("Cross-backend equivalence: float32 mode (js vs wasm-simd vs wasm-threads)", async () => {
  const n = 11;
  const make = () => buildCrossBackendCircuit(n);

  const c64 = make();
  const cJs32 = make();
  const cSimd32 = make();
  const cThr32 = make();

  c64.run(null, { backend: "js", precision: "float64", fusionThreshold: 2 });
  cJs32.run(null, { backend: "js", precision: "float32", fusionThreshold: 2 });
  cSimd32.run(null, { backend: "wasm-simd", precision: "float32", fusionThreshold: 2 });
  await cThr32.runAsync(null, { backend: "wasm-threads", precision: "float32", fusionThreshold: 2 });

  assert.ok(maxStateDiff(c64.getStatevectorView(), cJs32.getStatevectorView()) < 1e-5);
  assert.ok(maxStateDiff(cJs32.getStatevectorView(), cSimd32.getStatevectorView()) < 2e-5);
  assert.ok(maxStateDiff(cJs32.getStatevectorView(), cThr32.getStatevectorView()) < 2e-5);
});

test("Adaptive backend selection policy & entry bundles parity", async () => {
  const small = selectBackend({ numQubits: 5, opCount: 10, isAsync: true, precision: "float64" });
  assert.equal(small.backend, "js");

  const caps = detectCapabilities();
  if (caps.hasWasmSimd) {
    const medSync = selectBackend({ numQubits: 12, opCount: 50, isAsync: false, precision: "float64" });
    assert.equal(medSync.backend, "wasm-simd");
  }
  if (caps.hasMultithreading && caps.logicalCores > 1) {
    const largeAsync = selectBackend({
      numQubits: 18,
      opCount: 50,
      isAsync: true,
      precision: "float64",
      hasWorkerPool: true
    });
    assert.equal(largeAsync.backend, "wasm-threads");
  }

  // Test mid-circuit classical control on wasm-threads
  const qc = new QuantumCircuit(3);
  qc.createCreg("c", 1);
  qc.addGate("x", 0, 0);
  qc.addGate("measure", 1, 0, { creg: { name: "c", bit: 0 } });
  qc.addGate("x", 2, 1, { condition: { creg: "c", value: 1 } });
  qc.addGate("h", 3, 2);
  await qc.runAsync(null, { backend: "wasm-threads", strictMode: true });
  assert.deepEqual(qc.probabilities().map((x) => Number(x.toFixed(6))), [1, 1, 0.5]);

  // Verify UMD/CJS & ESM bundles match src
  const esmMod = await import("../dist/quantum-simulator.js");
  const UmdQC = require("../dist/quantum-simulator.umd.cjs");
  const ShimQC = require("../src/index.cjs");

  const c1 = new esmMod.default(3);
  const c2 = new UmdQC(3);
  const c3 = new ShimQC(3);
  for (const c of [c1, c2, c3]) {
    c.addGate("h", 0, 0);
    c.addGate("cx", 1, [0, 1]);
    c.addGate("cx", 2, [1, 2]);
    c.run();
  }
  assert.ok(maxStateDiff(c1.getStatevectorView(), c2.getStatevectorView()) === 0);
  assert.ok(maxStateDiff(c1.getStatevectorView(), c3.getStatevectorView()) === 0);

  disposeWorkerPool();
});
