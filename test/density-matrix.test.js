import test from "node:test";
import assert from "node:assert/strict";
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
  estimateDensityMatrixMemory,
  ValidationError,
  MemoryLimitError,
  NumericalValidationError
} from "../src/index.js";
import { hermitianEigen } from "../src/noise/quantum-errors.js";

test("Density Matrix vs Statevector exact unitary equivalence & metrics", async () => {
  const build = (method) => {
    const qc = new QuantumCircuit(4);
    qc.setEngineOptions({ method });
    qc.addGate("h", 0, 0);
    qc.addGate("rx", 0, 1, { params: { theta: 0.7 } });
    qc.addGate("ry", 0, 2, { params: { theta: 1.1 } });
    qc.addGate("u3", 0, 3, { params: { theta: 0.5, phi: 0.9, lambda: 1.3 } });
    qc.addGate("cx", 1, [0, 1]);
    qc.addGate("cz", 1, [2, 3]);
    qc.addGate("cu1", 2, [1, 2], { params: { lambda: 0.65 } });
    qc.addGate("ccx", 3, [0, 2, 3]);
    qc.addGate("xx", 4, [0, 1], { params: { theta: 0.44 } });
    qc.addGate("yy", 5, [2, 3], { params: { theta: 0.33 } });
    qc.addGate("zz", 6, [1, 2], { params: { theta: 0.55 } });
    return qc;
  };

  const cSV = build("statevector");
  const cDM = build("density_matrix");
  cSV.run();
  await cDM.runAsync();

  const psi = cSV.getStatevectorView();
  const rho = cDM.getDensityMatrixView();
  const N = 1 << 4;
  let maxErr = 0;
  for (let r = 0; r < N; r++) {
    const pr = psi[r * 2], pi = psi[r * 2 + 1];
    for (let c = 0; c < N; c++) {
      const cr = psi[c * 2], ci = -psi[c * 2 + 1];
      const expR = pr * cr - pi * ci;
      const expI = pr * ci + pi * cr;
      const off = (r | (c << 4)) * 2;
      maxErr = Math.max(maxErr, Math.hypot(rho[off] - expR, rho[off + 1] - expI));
    }
  }
  assert.ok(maxErr < 1e-12, `DM vs SV maxErr=${maxErr}`);
  assert.ok(Math.abs(cDM.trace() - 1) < 1e-12);
  assert.ok(Math.abs(cDM.purity() - 1) < 1e-12);
  assert.ok(cDM.entropy() < 1e-10);
  assert.ok(Math.abs(cDM.stateFidelity(psi) - 1) < 1e-12);
  assert.throws(() => cDM.getStatevectorView(), ValidationError);
  assert.deepEqual(
    cDM.probabilities().map((x) => Number(x.toFixed(10))),
    cSV.probabilities().map((x) => Number(x.toFixed(10)))
  );
  assert.ok(Math.abs(cDM.expectationValue("ZIIZ") - cSV.expectationValue("ZIIZ")) < 1e-12);
});

test("Density Matrix physical mixed-state reset & multi-qubit partialTrace", () => {
  // Entangled Bell state -> reset qubit 0 -> partner qubit 1 stays in 50/50 mixed state!
  const qc = new QuantumCircuit(2);
  qc.setEngineOptions({ method: "density_matrix" });
  qc.addGate("h", 0, 0);
  qc.addGate("cx", 1, [0, 1]);
  qc.addGate("reset", 2, 0);
  qc.run();

  assert.deepEqual(qc.probabilities().map((x) => Number(x.toFixed(12))), [0, 0.5]);
  assert.ok(Math.abs(qc.trace() - 1) < 1e-12);
  assert.ok(Math.abs(qc.purity() - 0.5) < 1e-12);
  assert.ok(Math.abs(qc.entropy() - 1) < 1e-12);

  const reduced1 = qc.partialTrace([1]);
  assert.ok(Math.abs(reduced1[0][0].re - 0.5) < 1e-12);
  assert.ok(Math.abs(reduced1[1][1].re - 0.5) < 1e-12);
  assert.ok(Math.abs(reduced1[0][1].re) < 1e-12);
});

test("Noise channels analytical exactness, CPTP validation & thermal relaxation T1/T2", () => {
  // 1. Validation guards
  assert.throws(() => new QuantumError([[[1, 0, 0], [0, 1, 0], [0, 0, 1]]]), ValidationError);
  assert.throws(() => new QuantumError([[[0.5, 0], [0, 0], [0, 0], [0, 0]]]), ValidationError);
  assert.throws(() => new QuantumError([[[2, 0], [0, 0]]]), NumericalValidationError);
  assert.throws(() => thermalRelaxationError(100, 250, 10), ValidationError); // T2 > 2*T1 invalid!

  // 2. Amplitude damping on |+> and |1>
  const ampNoise = new NoiseModel().addAllQubitQuantumError(amplitudeDampingError(0.36), ["id"]);
  const c1 = new QuantumCircuit(1);
  c1.addGate("h", 0, 0);
  c1.addGate("id", 1, 0);
  c1.run(null, { method: "density_matrix", noiseModel: ampNoise });
  const dm = c1.densityMatrix();
  assert.ok(Math.abs(dm[0][0].re - (0.5 + 0.5 * 0.36)) < 1e-12);
  assert.ok(Math.abs(dm[1][1].re - 0.5 * (1 - 0.36)) < 1e-12);
  assert.ok(Math.abs(dm[0][1].re - 0.5 * Math.sqrt(1 - 0.36)) < 1e-12);

  // 3. Thermal relaxation T1 < T2 <= 2*T1 (Choi eigendecomposition branch) vs T2 <= T1
  for (const [t1, t2] of [[100, 80], [100, 160]]) {
    const t = 25;
    const thNoise = new NoiseModel().addAllQubitQuantumError(thermalRelaxationError(t1, t2, t), ["id"]);
    const cTh = new QuantumCircuit(1);
    cTh.addGate("h", 0, 0);
    cTh.addGate("id", 1, 0);
    cTh.run(null, { method: "density_matrix", noiseModel: thNoise });
    const dTh = cTh.densityMatrix();
    const expPop1 = 0.5 * Math.exp(-t / t1);
    const expCoh = 0.5 * Math.exp(-t / t2);
    assert.ok(Math.abs(dTh[1][1].re - expPop1) < 1e-11);
    assert.ok(Math.abs(dTh[0][1].re - expCoh) < 1e-11);
  }

  // 4. ReadoutError confusion matrix sampling
  const roNoise = new NoiseModel().addAllQubitReadoutError(new ReadoutError([[0.9, 0.1], [0.2, 0.8]]));
  const cRo = new QuantumCircuit(1);
  cRo.addGate("x", 0, 0); // true state |1> -> P(measured 1) = 0.8, P(measured 0) = 0.2
  cRo.run(null, { method: "density_matrix", noiseModel: roNoise });
  const roCounts = cRo.measureAllMultishot(20000, false, { seed: 99 });
  assert.ok(Math.abs(roCounts["1"] / 20000 - 0.8) < 0.015);
});

test("Density Matrix PSD, Hermiticity, Trace=1 invariants & cross-backend parity", async () => {
  const nm = new NoiseModel()
    .addAllQubitQuantumError(depolarizingError(0.03, 1), ["h", "rx", "ry", "rz"])
    .addAllQubitQuantumError(thermalRelaxationError(500, 750, 40, 0.05), ["s", "t"])
    .addAllQubitQuantumError(depolarizingError(0.04, 2), ["cx", "cz"]);

  // 1. Full PSD eigenvalue check on 4-qubit noisy circuit
  const c4 = new QuantumCircuit(4);
  c4.addGate("h", 0, 0);
  c4.addGate("rx", 0, 1, { params: { theta: 0.8 } });
  c4.addGate("ry", 0, 2, { params: { theta: 1.2 } });
  c4.addGate("cx", 1, [0, 1]);
  c4.addGate("cz", 1, [2, 3]);
  c4.addGate("rz", 2, 1, { params: { phi: 0.5 } });
  c4.addGate("s", 2, 2);
  c4.addGate("cx", 3, [1, 2]);
  c4.run(null, { method: "density_matrix", noiseModel: nm });

  const v4 = c4.getDensityMatrixView();
  const N4 = 16;
  const flatSq = new Float64Array(N4 * N4 * 2);
  for (let r = 0; r < N4; r++) {
    for (let c = 0; c < N4; c++) {
      const a = (r | (c << 4)) * 2;
      const b = (c | (r << 4)) * 2;
      assert.ok(Math.hypot(v4[a] - v4[b], v4[a + 1] + v4[b + 1]) < 1e-12, "Hermiticity violation");
      flatSq[(r * N4 + c) * 2] = v4[a];
      flatSq[(r * N4 + c) * 2 + 1] = v4[a + 1];
    }
  }
  const eig = hermitianEigen(flatSq, N4);
  for (let i = 0; i < N4; i++) {
    assert.ok(eig.values[i] >= -1e-11, `Negative DM eigenvalue ${eig.values[i]}`);
  }
  assert.ok(Math.abs(c4.trace() - 1) < 1e-12);

  // 2. Cross-backend parity (js vs wasm-simd vs wasm-threads, fused vs unfused) on n=8 (2n=16)
  const build8 = () => {
    const qc = new QuantumCircuit(8);
    for (let q = 0; q < 8; q++) qc.addGate("h", 0, q);
    for (let q = 0; q < 7; q++) {
      qc.addGate("cx", q + 1, [q, q + 1]);
      qc.addGate("rx", q + 1, q, { params: { theta: 0.3 } });
    }
    qc.addGate("reset", 9, 0);
    return qc;
  };
  const cJs = build8();
  const cSimd = build8();
  const cThr = build8();
  const cF32 = build8();
  cJs.run(null, { method: "density_matrix", backend: "js", fusion: false, noiseModel: nm });
  cSimd.run(null, { method: "density_matrix", backend: "wasm-simd", fusion: true, noiseModel: nm });
  await cThr.runAsync(null, { method: "density_matrix", backend: "wasm-threads", fusion: true, noiseModel: nm });
  await cF32.runAsync(null, { method: "density_matrix", backend: "wasm-threads", precision: "float32", fusion: true, noiseModel: nm });

  const vJs = cJs.getDensityMatrixView();
  const vSimd = cSimd.getDensityMatrixView();
  const vThr = cThr.getDensityMatrixView();
  const vF32 = cF32.getDensityMatrixView();
  let maxSimd = 0, maxThr = 0, maxF32 = 0;
  for (let i = 0; i < vJs.length; i++) {
    maxSimd = Math.max(maxSimd, Math.abs(vJs[i] - vSimd[i]));
    maxThr = Math.max(maxThr, Math.abs(vJs[i] - vThr[i]));
    maxF32 = Math.max(maxF32, Math.abs(vJs[i] - vF32[i]));
  }
  assert.ok(maxSimd < 1e-11, `DM JS vs SIMD diff=${maxSimd}`);
  assert.ok(maxThr < 1e-11, `DM JS vs Threads diff=${maxThr}`);
  assert.ok(maxF32 < 1e-5, `DM f64 vs Threads f32 diff=${maxF32}`);
});

test("Hybrid trajectory unraveling convergence, DM memory limits & Josza fidelity", async () => {
  const est13 = estimateDensityMatrixMemory(13, "float64");
  assert.equal(est13.totalBytes, 1073741824); // 1 GiB

  const over13 = new QuantumCircuit(14);
  over13.setEngineOptions({ method: "density_matrix" });
  assert.throws(() => over13.run(), MemoryLimitError);

  const nm = new NoiseModel()
    .addAllQubitQuantumError(bitFlipError(0.1), ["x"])
    .addAllQubitQuantumError(phaseFlipError(0.05), ["h"])
    .addAllQubitQuantumError(amplitudeDampingError(0.12), ["rx"]);

  const make = () => {
    const qc = new QuantumCircuit(3);
    qc.addGate("h", 0, 0);
    qc.addGate("rx", 1, 1, { params: { theta: 1.2 } });
    qc.addGate("x", 2, 2);
    qc.addGate("cx", 3, [0, 2]);
    return qc;
  };

  const cDM = make();
  await cDM.runAsync(null, { method: "density_matrix", noiseModel: nm });
  const dmProbs = cDM.probabilities();

  const cTraj = make();
  await cTraj.runAsync(null, { method: "statevector_trajectory", trajectories: 5000, seed: 42, noiseModel: nm });
  const trajProbs = cTraj.probabilities();
  for (let w = 0; w < 3; w++) {
    assert.ok(Math.abs(dmProbs[w] - trajProbs[w]) < 0.03, `Trajectory mismatch w=${w}: ${dmProbs[w]} vs ${trajProbs[w]}`);
  }

  // Josza mixed fidelity with self === 1
  assert.ok(Math.abs(cDM.stateFidelity(cDM.densityMatrix()) - 1) < 1e-10);
});
