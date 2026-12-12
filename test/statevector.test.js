import test from "node:test";
import assert from "node:assert/strict";
import QuantumCircuit, {
  ValidationError,
  UnsupportedOperationError,
  MemoryLimitError,
  NumericalValidationError,
  ExecutionTimeoutError,
  CapabilityError,
  estimateStatevectorMemory
} from "../src/index.js";
import { evalMathString, parseMathString } from "../src/math/safe-expr.js";
import { applyOpOnViewJS } from "../src/kernels/wasm-backend.js";

function approxEq(a, b, tol = 1e-12) {
  assert.ok(Math.abs(a - b) <= tol, `Expected ${a} ~= ${b} (diff ${Math.abs(a - b)} > ${tol})`);
}

function assertAmp(qc, basisIdx, reExp, imExp, tol = 1e-12) {
  const c = qc.state[basisIdx] || { re: 0, im: 0 };
  approxEq(c.re, reExp, tol);
  approxEq(c.im, imExp, tol);
}

test("Safe expression parser & security guards", () => {
  assert.equal(evalMathString("2*pi/4").toFixed(12), (Math.PI / 2).toFixed(12));
  assert.equal(evalMathString("-pi/2").toFixed(12), (-Math.PI / 2).toFixed(12));
  const c1 = evalMathString("1 + 2i * cos(0)");
  approxEq(c1.re, 1);
  approxEq(c1.im, 2);
  const c2 = evalMathString("exp(i * pi)");
  approxEq(c2.re, -1, 1e-12);
  approxEq(c2.im, 0, 1e-12);

  // Reject unsafe identifiers, code injection, extreme nesting, division by zero
  assert.throws(() => evalMathString("process.exit(1)"), ValidationError);
  assert.throws(() => evalMathString("__proto__.polluted = 1"), ValidationError);
  assert.throws(() => evalMathString("constructor.constructor('return 1')()"), ValidationError);
  assert.throws(() => evalMathString("1 / 0"), ValidationError);
  assert.throws(() => parseMathString("(".repeat(80) + "1" + ")".repeat(80)), ValidationError);
  assert.throws(() => parseMathString("1+".repeat(3000) + "1"), ValidationError);
});

test("Validation & typed error hierarchy", () => {
  assert.throws(() => new QuantumCircuit(-1), ValidationError);
  assert.throws(() => new QuantumCircuit(2.5), ValidationError);

  const qc = new QuantumCircuit(2);
  assert.throws(() => {
    qc.addGate("nonexistent_gate", 0, 0);
    qc.run();
  }, UnsupportedOperationError);
  const qcClean = new QuantumCircuit(2);
  assert.throws(() => qcClean.addGate("h", 0, -1), ValidationError);
  assert.throws(() => qcClean.addGate("cx", 0, [0, 0]), ValidationError);
  assert.throws(() => qcClean.addGate("cx", 0, [0]), ValidationError);
  qcClean.addGate("h", 0, 5);
  assert.equal(qcClean.numQubits, 6); // Auto-expands numQubits when wire >= current numQubits
  assert.throws(() => qcClean.measure(99, "c", 0), ValidationError);
  assert.throws(() => qcClean.measureAllMultishot(0), ValidationError);
  assert.throws(() => qcClean.measureAllMultishot(-5), ValidationError);

  assert.throws(() => qcClean.run(null, { backend: "invalid_backend" }), ValidationError);
  assert.throws(() => qcClean.run(null, { precision: "float16" }), ValidationError);
  assert.throws(() => qcClean.run(null, { initialState: [0, 0, 0, 0] }), NumericalValidationError);
  assert.equal(qcClean._engineOptions.backend, "auto");
  assert.equal(qcClean._engineOptions.precision, "float64");
  assert.equal(qcClean._engineOptions.maxQubits, 26);
  assert.equal(qcClean._engineOptions.fusion, true);
  assert.equal(qcClean._engineOptions.fusionThreshold, 12);
  assert.equal(qcClean._engineOptions.fusionMaxQubits, 4);
  assert.equal(qcClean._engineOptions.parallelThreshold, 16);
  assert.throws(() => estimateStatevectorMemory(51, "float64"), MemoryLimitError);

  assert.throws(() => {
    const overDefault = new QuantumCircuit(27);
    overDefault.run();
  }, MemoryLimitError);

  assert.throws(() => {
    const big = new QuantumCircuit(26);
    big.setEngineOptions({ maxQubits: 25 });
    big.run();
  }, MemoryLimitError);

  assert.throws(() => {
    const tiny = new QuantumCircuit(10);
    tiny.setEngineOptions({ maxMemoryBytes: 1024 });
    tiny.run();
  }, MemoryLimitError);

  assert.throws(() => qcClean.run(null, { backend: "wasm-threads" }), CapabilityError);
});

test("Qubit ordering (Qiskit little-endian default vs reverseBitOrder)", () => {
  // Default: wire 0 is LSB (bit 0 -> basis index 1), wire 1 is MSB (bit 1 -> basis index 2)
  const qc = new QuantumCircuit(2);
  qc.addGate("x", 0, 0); // flips wire 0 -> |01> = index 1
  qc.run();
  assertAmp(qc, 1, 1, 0);
  assertAmp(qc, 2, 0, 0);
  assert.deepEqual(qc.probabilities(), [1, 0]);
  assert.deepEqual(qc.measureAll(), [1, 0]);
  assert.deepEqual(qc.measureAllMultishot(10), { "01": 10 }); // MSB-first binary string "q1 q0"

  // reverseBitOrder: wire 0 becomes MSB (basis index 2)
  const qcr = new QuantumCircuit(2);
  qcr.reverseBitOrder = true;
  qcr.addGate("x", 0, 0);
  qcr.run();
  assertAmp(qcr, 2, 1, 0);
  assertAmp(qcr, 1, 0, 0);
});

test("Analytical single-qubit, controlled, multi-qubit, and custom gates", () => {
  // Default float64 double-precision accuracy (<= 1e-12) + explicit float32 accuracy (<= 1e-5)
  const c1 = new QuantumCircuit(1);
  c1.addGate("h", 0, 0);
  c1.addGate("s", 1, 0);
  c1.addGate("t", 2, 0);
  c1.run(); // float64 default
  assertAmp(c1, 0, Math.SQRT1_2, 0, 1e-12);
  assertAmp(c1, 1, Math.SQRT1_2 * Math.cos(3 * Math.PI / 4), Math.SQRT1_2 * Math.sin(3 * Math.PI / 4), 1e-12);

  c1.run(null, { precision: "float32" });
  assertAmp(c1, 0, Math.SQRT1_2, 0, 1e-5);
  assertAmp(c1, 1, Math.SQRT1_2 * Math.cos(3 * Math.PI / 4), Math.SQRT1_2 * Math.sin(3 * Math.PI / 4), 1e-5);

  // Bell state + partialTrace + angles
  const bell = new QuantumCircuit(2);
  bell.addGate("h", 0, 0);
  bell.addGate("cx", 1, [0, 1]);
  bell.run();
  assertAmp(bell, 0, Math.SQRT1_2, 0, 1e-5);
  assertAmp(bell, 3, Math.SQRT1_2, 0, 1e-5);
  assert.deepEqual(bell.probabilities().map((x) => Number(x.toFixed(6))), [0.5, 0.5]);

  // 3-qubit GHZ + Toffoli (ccx) + Fredkin (cswap)
  const ghz = new QuantumCircuit(3);
  ghz.addGate("h", 0, 0);
  ghz.addGate("cx", 1, [0, 1]);
  ghz.addGate("cx", 2, [1, 2]);
  ghz.run();
  assertAmp(ghz, 0, Math.SQRT1_2, 0, 1e-5);
  assertAmp(ghz, 7, Math.SQRT1_2, 0, 1e-5);

  // Toffoli truth table |110> (wires=[1, 1, 0] -> idx = 3) -> |111> (idx = 7)
  const tof = new QuantumCircuit(3);
  tof.addGate("ccx", 0, [0, 1, 2]);
  tof.run([1, 1, 0]);
  assertAmp(tof, 7, 1, 0);

  // RXX(pi), RYY(pi), RZZ(pi)
  const xxCirc = new QuantumCircuit(2);
  xxCirc.addGate("xx", 0, [0, 1], { params: { theta: "pi" } });
  xxCirc.run();
  // exp(-i (pi/2) X\otimes X)|00> = -i|11>
  assertAmp(xxCirc, 3, 0, -1, 1e-5);

  // Custom gate
  const cust = new QuantumCircuit(1);
  cust.registerGate("myX", { matrix: [[0, 1], [1, 0]] });
  cust.addGate("myX", 0, 0);
  cust.run();
  assertAmp(cust, 1, 1, 0);
});

test("Teleportation circuit (mid-circuit measure, collapse, classical condition)", () => {
  // Teleport unknown state |psi> = ry(1.1) |0> from q0 -> q2 across all seeded runs
  const theta = 1.1;
  const expected0 = Math.cos(theta / 2);
  const expected1 = Math.sin(theta / 2);

  for (let seed = 1; seed <= 8; seed++) {
    const qasm = `
      OPENQASM 2.0;
      include "qelib1.inc";
      qreg q[3];
      creg c0[1];
      creg c1[1];
      ry(${theta}) q[0];
      h q[1];
      cx q[1],q[2];
      cx q[0],q[1];
      h q[0];
      measure q[0] -> c0[0];
      measure q[1] -> c1[0];
      if(c0==1) z q[2];
      if(c1==1) x q[2];
    `;
    const qc = new QuantumCircuit();
    qc.importQASM(qasm);
    qc.run(null, { seed, strictMode: true });

    const view = qc.getStatevectorView();
    // Trace out q0, q1: only one basis state of (c0, c1) survives! Find its q2 amplitudes (indices with bit 0=m0, bit 1=m1)
    const m0 = qc.getCregValue("c0");
    const m1 = qc.getCregValue("c1");
    const base = m0 | (m1 << 1);
    const amp0 = { re: view[base * 2], im: view[base * 2 + 1] };
    const amp1 = { re: view[(base | 4) * 2], im: view[(base | 4) * 2 + 1] };
    // Match up to global sign +/-1 (teleportation preserves exact statevector up to global phase)
    const fid = Math.pow(amp0.re * expected0 + amp1.re * expected1, 2) + Math.pow(amp0.im * expected0 + amp1.im * expected1, 2);
    approxEq(fid, 1.0, 1e-5);
  }
});

test("Multishot statistical distribution, seeded determinism & float32 accuracy", () => {
  const qc = new QuantumCircuit(2);
  qc.addGate("ry", 0, 0, { params: { theta: 2 * Math.acos(Math.sqrt(0.3)) } }); // P(0)=0.3, P(1)=0.7
  qc.addGate("cx", 1, [0, 1]);

  qc.run(null, { seed: 12345 });
  const h1 = qc.measureAllMultishot(5000, false, { seed: 12345 });
  const h2 = qc.measureAllMultishot(5000, false, { seed: 12345 });
  assert.deepEqual(h1, h2); // exact seeded reproducibility

  // Check frequency within generous 5-sigma statistical bound
  const frac00 = (h1["00"] || 0) / 5000;
  const frac11 = (h1["11"] || 0) / 5000;
  assert.equal((h1["00"] || 0) + (h1["11"] || 0), 5000);
  approxEq(frac00, 0.3, 0.04);
  approxEq(frac11, 0.7, 0.04);

  // float32 accuracy
  const qc32 = new QuantumCircuit(8);
  for (let i = 0; i < 8; i++) qc32.addGate("h", 0, i);
  for (let i = 0; i < 7; i++) qc32.addGate("cx", i + 1, [i, i + 1]);
  qc32.run(null, { precision: "float32" });
  const p32 = qc32.probabilities();
  for (const p of p32) approxEq(p, 0.5, 1e-6);
});

test("Execution cancellation (AbortSignal & timeoutMs) and disposal", () => {
  const qc = new QuantumCircuit(12);
  for (let c = 0; c < 100; c++) {
    for (let q = 0; q < 12; q++) qc.addGate("rx", c, q, { params: { theta: 0.1 } });
  }
  const ac = new AbortController();
  ac.abort();
  assert.throws(() => qc.run(null, { signal: ac.signal }), ExecutionTimeoutError);

  qc.run(null, { fusion: false, onGate: () => {} });
  assert.ok(qc.getStatevectorView() !== null);
  qc.dispose();
  assert.equal(qc.getStatevectorView(), null);
});

test("Unitary & norm preservation on JS kernels directly", () => {
  const n = 4;
  const view = new Float64Array((1 << n) * 2);
  view[0] = 1;
  const ops = [
    { kind: "h", q: 0 },
    { kind: "rx", q: 1, c: Math.cos(0.3), s: Math.sin(0.3) },
    { kind: "ry", q: 2, c: Math.cos(0.4), s: Math.sin(0.4) },
    { kind: "rz", q: 3, c: Math.cos(0.5), s: Math.sin(0.5) },
    { kind: "cswap", ctrl: 0, q0: 1, q1: 2 },
    { kind: "mcx", ctrls: [0, 1, 2], tgt: 3, ctrlValMask: 7 }
  ];
  for (const op of ops) applyOpOnViewJS(op, view, n);
  let norm = 0;
  for (let i = 0; i < view.length; i += 2) norm += view[i] * view[i] + view[i + 1] * view[i + 1];
  approxEq(norm, 1.0, 1e-13);
});

test("Adversarial edge cases: destructive interference RNG=0, Float64Array(2N) initialState, multi-bit creg overwrite", () => {
  // 1. Sub-roundoff cancellation residual must never be sampled even if Math.random() returns 0.0
  const origRand = Math.random;
  try {
    const qcInt = new QuantumCircuit(2);
    qcInt.createCreg("c", 2);
    qcInt.addGate("h", 0, 0);
    qcInt.addGate("rz", 1, 0, { params: { phi: Math.PI } });
    qcInt.addGate("h", 2, 0);
    qcInt.addGate("measure", 3, 0, { creg: { name: "c", bit: 0 } });
    Math.random = () => 0.0;
    qcInt.run(null, { strictMode: true, fusion: false });
    assert.equal(qcInt.getCregValue("c"), 1);
  } finally {
    Math.random = origRand;
  }

  // 2. Interleaved Float64Array(2 * 2^n) initialState
  const cInit = new QuantumCircuit(2);
  cInit.addGate("cx", 0, [0, 1]);
  const f64 = new Float64Array([0, 0, Math.SQRT1_2, 0, 0, 0, 0, Math.SQRT1_2]);
  cInit.run(null, { initialState: f64 });
  assert.deepEqual(cInit.probabilities().map((x) => Number(x.toFixed(6))), [1, 0.5]);
  cInit.run(null, { initialState: f64, precision: "float64" });
  assert.deepEqual(cInit.probabilities().map((x) => Number(x.toFixed(12))), [1, 0.5]);

  // 3. Repeated measurement on same qubit overwriting same classical register bit
  const cOver = new QuantumCircuit(2);
  cOver.createCreg("c", 3);
  cOver.addGate("x", 0, 0);
  cOver.addGate("measure", 1, 0, { creg: { name: "c", bit: 2 } }); // c = 4 (0b100)
  cOver.addGate("x", 2, 0);
  cOver.addGate("measure", 3, 0, { creg: { name: "c", bit: 2 } }); // overwrite bit 2 -> c = 0
  cOver.run(null, { strictMode: true });
  assert.equal(cOver.getCregValue("c"), 0);
});

test("ComplexValue arithmetic methods, O(k) 21Q MCX/MCU1, single-pass Bloch, topStates & QASM fixes", async () => {
  // 1. ComplexValue math.js-style arithmetic methods on circuit.state[i]
  const cBell = new QuantumCircuit(2);
  cBell.addGate("h", 0, 0);
  cBell.addGate("cx", 1, [0, 1]);
  cBell.run();
  const a0 = cBell.state[0];
  assert.ok(Math.abs(a0.mul(a0).re - 0.5) < 1e-12);
  assert.ok(a0.add({ re: 0, im: 1 }).equals({ re: a0.re, im: 1 }));
  assert.ok(a0.sub(a0).equals(0));
  assert.ok(a0.div(a0).equals(1));
  assert.ok(a0.neg().equals({ re: -a0.re, im: -a0.im }));
  assert.ok(Math.abs(a0.mul(a0.inverse()).re - 1) < 1e-12);
  assert.ok(Math.abs(a0.toPolar().r - Math.SQRT1_2) < 1e-12);
  assert.ok(Math.abs(a0.sqrt().mul(a0.sqrt()).re - a0.re) < 1e-12);

  // 2. Single-pass Bloch angles: maximally mixed Bell qubits clamp theta/phi to 0
  const blochBell = cBell.angles();
  assert.equal(blochBell.length, 2);
  assert.equal(blochBell[0].radius, 0);
  assert.equal(blochBell[0].theta, 0);
  assert.equal(blochBell[0].phi, 0);
  assert.equal(blochBell[1].theta, 0);

  // Also test high-wire (>12 qubits) Bloch + topStates + getReadoutSummary consistency
  const c14 = new QuantumCircuit(14);
  for (let q = 0; q < 14; q++) c14.addGate("h", 0, q);
  c14.addGate("rz", 1, 13, { params: { phi: Math.PI / 3 } });
  c14.run();
  const readout = c14.getReadoutSummary({ topK: 16 });
  assert.equal(readout.topStates.length, 16);
  assert.equal(readout.probabilities.length, 14);
  assert.equal(readout.angles.length, 14);
  assert.ok(Math.abs(readout.angles[13].x - Math.cos(Math.PI / 3)) < 1e-9);
  assert.ok(Math.abs(readout.angles[13].y - Math.sin(Math.PI / 3)) < 1e-9);
  for (let w = 0; w < 14; w++) {
    const pt = c14.partialTrace(w);
    const expectedZ = pt[0][0].re - pt[1][1].re;
    assert.ok(Math.abs(readout.angles[w].z - expectedZ) < 1e-9);
  }

  // 3. O(k) 21-qubit MCX / MCU1 registration & execution without OOM (Grover oracle/diffuser)
  const c21 = new QuantumCircuit(21);
  const mcx20 = c21.registerMCXGate(20);
  const mcu1_20 = c21.registerMCU1Gate(20);
  assert.equal(c21.customGates[mcx20].gates[0].length, 0);
  const wires21 = Array.from({ length: 21 }, (_, i) => i);
  for (let q = 0; q < 20; q++) c21.addGate("x", 0, q);
  c21.addGate(mcx20, 1, wires21);
  c21.addGate(mcu1_20, 2, wires21, { params: { lambda: "pi" } });
  await c21.runAsync(null, { backend: "wasm-simd", precision: "float32" });
  const top = c21.topStates(4);
  assert.equal(top.length, 1);
  assert.equal(top[0].index, (1 << 21) - 1);
  assert.ok(Math.abs(top[0].re + 1) < 1e-5); // -|111...1>
  c21.dispose();

  // 4. QASM EOF syntax error line reporting (> 0) & 5-qubit roundtrip parity
  const cQasmErr = new QuantumCircuit();
  const errs = [];
  cQasmErr.importQASM('OPENQASM 2.0;\ninclude "qelib1.inc";\nqreg q[2];\nh q[0];\nx q[1]', (e) => errs.push(...e));
  assert.equal(errs.length, 1);
  assert.equal(errs[0].line, 5);

  const c5 = new QuantumCircuit(5);
  c5.addGate("h", 0, 0);
  c5.addGate("cx", 1, [0, 4]);
  const qasm5 = c5.exportToQASM();
  const c5Back = new QuantumCircuit();
  c5Back.importQASM(qasm5);
  assert.equal(c5Back.numQubits, 5);
});
