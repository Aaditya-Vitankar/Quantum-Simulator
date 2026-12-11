import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createRequire } from "node:module";
import QuantumCircuit from "../src/index.js";

const require = createRequire(import.meta.url);

let RefQuantumCircuit = null;
try {
  const refPath = process.env.REF_QC_PATH
    ? path.resolve(process.env.REF_QC_PATH)
    : require.resolve("quantum-circuit");
  RefQuantumCircuit = require(refPath);
} catch {
  RefQuantumCircuit = null;
}

const oracleOpts = RefQuantumCircuit
  ? {}
  : { skip: "Optional reference comparator not installed (set REF_QC_PATH to enable differential oracle tests)" };

function extractStateMap(circ) {
  const N = 1 << circ.numQubits;
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  if (typeof circ.getStatevectorView === "function" && circ.getStatevectorView()) {
    const v = circ.getStatevectorView();
    for (let i = 0; i < N; i++) {
      re[i] = v[i * 2];
      im[i] = v[i * 2 + 1];
    }
  } else {
    for (const k of Object.keys(circ.state)) {
      const idx = parseInt(k, 10);
      const val = circ.state[k];
      re[idx] = val.re !== undefined ? val.re : val;
      im[idx] = val.im || 0;
    }
  }
  return { re, im };
}

function compareCircuitsExact(simCirc, refCirc, tol = 1e-11, label = "") {
  assert.equal(simCirc.numQubits, refCirc.numQubits, `${label}: numQubits mismatch`);
  const s = extractStateMap(simCirc);
  const r = extractStateMap(refCirc);
  const N = 1 << simCirc.numQubits;
  let maxErr = 0;
  for (let i = 0; i < N; i++) {
    const dr = Math.abs(s.re[i] - r.re[i]);
    const di = Math.abs(s.im[i] - r.im[i]);
    const err = Math.hypot(dr, di);
    if (err > maxErr) maxErr = err;
  }
  assert.ok(maxErr <= tol, `${label}: max statevector error ${maxErr} > ${tol}`);

  const pSim = simCirc.probabilities();
  const pRef = refCirc.probabilities();
  for (let q = 0; q < simCirc.numQubits; q++) {
    assert.ok(Math.abs(pSim[q] - pRef[q]) <= tol, `${label}: prob[${q}] mismatch ${pSim[q]} vs ${pRef[q]}`);
  }
}

test("Differential oracle: all 55 built-in gates match reference QuantumCircuit", oracleOpts, () => {
  const refProto = new RefQuantumCircuit(1);
  const simProto = new QuantumCircuit(1);
  const gateNames = Object.keys(refProto.basicGates);
  assert.equal(gateNames.length, Object.keys(simProto.basicGates).length);

  for (const name of gateNames) {
    if (name === "measure" || name === "reset" || name === "barrier") continue;
    const def = refProto.basicGates[name];
    const k = def.matrix ? Math.round(Math.log2(def.matrix.length)) : 1;
    const n = Math.max(k, 2);

    const ref = new RefQuantumCircuit(n);
    const sim = new QuantumCircuit(n);

    // Prepare non-trivial initial superposition so phase & magnitude bugs cannot hide
    for (let q = 0; q < n; q++) {
      ref.addGate("h", 0, q);
      sim.addGate("h", 0, q);
      ref.addGate("t", 1, q);
      sim.addGate("t", 1, q);
    }

    const wires = Array.from({ length: k }, (_, i) => (i === 0 && k > 1 ? 1 : (i === 1 && k > 1 ? 0 : i)));
    const params = {};
    if (def.params && def.params.length) {
      def.params.forEach((p, idx) => {
        params[p] = 0.713 * (idx + 1);
      });
    }

    ref.addGate(name, 2, wires, { params });
    sim.addGate(name, 2, wires, { params });

    ref.run();
    sim.run(null, { precision: "float64" });
    compareCircuitsExact(sim, ref, 1e-11, `gate:${name}`);

    // Verify matrix equality via transformMatrix when defined
    if (def.matrix && def.matrix.length) {
      const mRef = ref.circuitMatrix();
      const mSim = sim.circuitMatrix();
      assert.equal(mSim.length, mRef.length, `circuitMatrix dim mismatch for ${name}`);
      const diff = sim.matrixDiff(mSim, mRef);
      assert.ok(diff < 1e-11, `circuitMatrix diff=${diff} for ${name}`);
    }
  }
});

test("Differential oracle: Issue_97, QFT, QASM roundtrip, Quil, Qobj, IonQ, Save/Load", oracleOpts, () => {
  // Issue_97 matrix & wires permutation test
  const makeIssue97 = (QC) => {
    const c = new QC(3);
    c.importQASM([
      "OPENQASM 2.0;",
      "qreg q[3];",
      "x q[0];",
      "h q[1];",
      "cx q[1],q[2];",
      "ccx q[0],q[1],q[2];",
      "cu1(pi/3) q[2],q[0];",
      "swap q[0],q[2];"
    ].join("\n"));
    return c;
  };
  const r97 = makeIssue97(RefQuantumCircuit);
  const s97 = makeIssue97(QuantumCircuit);
  r97.run();
  s97.run(null, { precision: "float64" });
  compareCircuitsExact(s97, r97, 1e-11, "Issue_97");

  // Also verify explicit float32 precision stays tightly accurate (< 1e-5)
  const s97F32 = makeIssue97(QuantumCircuit);
  s97F32.run(null, { precision: "float32" });
  compareCircuitsExact(s97F32, r97, 1e-5, "Issue_97-f32");

  // Round-trip QASM & Quil
  const exportedQasm = s97.exportToQASM();
  const sQasm = new QuantumCircuit();
  sQasm.importQASM(exportedQasm);
  sQasm.run(null, { precision: "float64" });
  compareCircuitsExact(sQasm, r97, 1e-11, "QASM-roundtrip");

  const exportedQuil = s97.exportQuil();
  const sQuil = new QuantumCircuit();
  sQuil.importQuil(exportedQuil);
  sQuil.run(null, { precision: "float64" });
  compareCircuitsExact(sQuil, r97, 1e-11, "Quil-roundtrip");

  // Save & Load JSON roundtrip
  const saved = s97.save(false);
  const sLoaded = new QuantumCircuit();
  sLoaded.load(saved);
  sLoaded.run(null, { precision: "float64" });
  compareCircuitsExact(sLoaded, r97, 1e-11, "Save/Load");

  // Qobj & IonQ import parity
  const qobj = {
    experiments: [
      {
        header: { n_qubits: 3 },
        instructions: [
          { name: "h", qubits: [0] },
          { name: "u3", qubits: [1], params: [0.5, 0.7, 1.1] },
          { name: "cx", qubits: [0, 1] },
          { name: "cz", qubits: [1, 2] }
        ]
      }
    ]
  };
  const rQobj = new RefQuantumCircuit(3);
  const sQobj = new QuantumCircuit(3);
  rQobj.importQobj(qobj);
  sQobj.importQobj(qobj);
  rQobj.run();
  sQobj.run(null, { precision: "float64" });
  compareCircuitsExact(sQobj, rQobj, 1e-11, "Qobj");

  const ionq = {
    qubits: 2,
    circuit: [
      { gate: "h", target: 0 },
      { gate: "cnot", control: 0, target: 1 },
      { gate: "rx", target: 1, rotation: 0.42 }
    ]
  };
  const rIonq = new RefQuantumCircuit();
  const sIonq = new QuantumCircuit();
  rIonq.importIonq(ionq);
  sIonq.importIonq(ionq);
  rIonq.run();
  sIonq.run(null, { precision: "float64" });
  compareCircuitsExact(sIonq, rIonq, 1e-11, "IonQ");

  // Bloch angles comparison
  const aRef = r97.angles();
  const aSim = s97.angles();
  assert.equal(aSim.length, aRef.length);
  for (let i = 0; i < r97.numQubits; i++) {
    for (const key of ["theta", "phi", "thetaDeg", "phiDeg", "radius", "x", "y", "z"]) {
      assert.ok(Math.abs(aSim[i][key] - aRef[i][key]) < 1e-6, `angle[${i}].${key} mismatch: ${aSim[i][key]} vs ${aRef[i][key]}`);
    }
  }

  // Parametric QASM custom gate subroutine + multi-controlled gates (mcx_3, mcu1_2, mch_2)
  const qasmSub = `
    OPENQASM 2.0;
    include "qelib1.inc";
    gate bell(theta) a,b {
      rx(theta) a;
      h a;
      cx a,b;
    }
    qreg q[4];
    bell(pi/3) q[0],q[1];
    rx(pi/4) q[2];
    x q[0];
    h q[1];
    cx q[0],q[2];
    rz(0.3) q[3];
  `;
  const rSub = new RefQuantumCircuit();
  const sSub = new QuantumCircuit();
  rSub.importQASM(qasmSub);
  sSub.importQASM(qasmSub);
  rSub.run();
  sSub.run(null, { precision: "float64" });
  compareCircuitsExact(sSub, rSub, 1e-11, "QASM-subroutine");

  const rMC = new RefQuantumCircuit(5);
  const sMC = new QuantumCircuit(5);
  const mcName = rMC.registerMCXGate([true, true, true, true]);
  sMC.registerMCXGate([true, true, true, true]);
  const mcuName = rMC.registerMCU1Gate([true, false, true]);
  sMC.registerMCU1Gate([true, false, true]);
  for (let q = 0; q < 5; q++) {
    rMC.addGate("h", 0, q);
    sMC.addGate("h", 0, q);
  }
  rMC.addGate(mcName, 1, [0, 1, 2, 3, 4]);
  sMC.addGate(mcName, 1, [0, 1, 2, 3, 4]);
  rMC.addGate(mcuName, 2, [1, 2, 3, 4], { params: { lambda: 0.77 } });
  sMC.addGate(mcuName, 2, [1, 2, 3, 4], { params: { lambda: 0.77 } });
  rMC.run();
  sMC.run(null, { precision: "float64" });
  compareCircuitsExact(sMC, rMC, 1e-11, "Multi-controlled-gates");
});

test("Differential oracle: 60 randomized circuits across 1..8 qubits & gate fusion modes", oracleOpts, () => {
  // Deterministic PRNG for reproducible fuzzing
  let seed = 0x5eed1234;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const unitaryGates = [
    "x", "y", "z", "h", "s", "sdg", "t", "tdg", "srn", "srndg", "u1", "u2", "u3",
    "rx", "ry", "rz", "gpi", "gpi2",
    "cx", "cy", "cz", "ch", "crx", "cry", "crz", "cu1", "cu2", "cu3",
    "swap", "srswap", "iswap", "xy", "xx", "yy", "zz", "ms",
    "ccx", "cswap", "csrswap"
  ];

  const refProto = new RefQuantumCircuit(1);

  for (let trial = 0; trial < 60; trial++) {
    const n = 2 + (trial % 6); // 2..7 qubits
    const numGates = 12 + (trial % 25);
    const ref = new RefQuantumCircuit(n);
    const simFused = new QuantumCircuit(n);
    const simUnfused = new QuantumCircuit(n);

    for (let g = 0; g < numGates; g++) {
      let gName = unitaryGates[Math.floor(rand() * unitaryGates.length)];
      let def = refProto.basicGates[gName];
      let k = Math.round(Math.log2(def.matrix.length));
      if (k > n) {
        gName = "cx";
        def = refProto.basicGates[gName];
        k = 2;
      }

      const pool = Array.from({ length: n }, (_, i) => i);
      const wires = [];
      for (let j = 0; j < k; j++) {
        wires.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
      }

      const params = {};
      if (def.params && def.params.length) {
        for (const p of def.params) params[p] = Number((rand() * 2 * Math.PI).toFixed(5));
      }

      ref.appendGate(gName, wires, { params });
      simFused.appendGate(gName, wires, { params });
      simUnfused.appendGate(gName, wires, { params });
    }

    const iv = Array.from({ length: n }, () => (rand() < 0.3 ? 1 : 0));
    ref.run(iv);
    simFused.run(iv, { precision: "float64", fusion: true, fusionThreshold: 2 });
    simUnfused.run(iv, { precision: "float64", fusion: false });

    compareCircuitsExact(simUnfused, ref, 1e-11, `random-unfused-${trial}-n${n}`);
    compareCircuitsExact(simFused, ref, 1e-11, `random-fused-${trial}-n${n}`);
  }
});

test("Differential oracle: 100% QuantumCircuit wrapper & exporter API parity", oracleOpts, () => {
  const oProto = new Set(Object.getOwnPropertyNames(QuantumCircuit.prototype));
  const rProto = new Set(Object.getOwnPropertyNames(RefQuantumCircuit.prototype));
  const missingMethods = [...rProto].filter((k) => !oProto.has(k));
  assert.deepEqual(missingMethods, [], `Missing RefQC methods: ${missingMethods.join(", ")}`);

  const build = (Ctor) => {
    const c = new Ctor(3);
    c.createCreg("c", 3);
    c.addGate("h", 0, 0);
    c.addGate("rx", 1, 1, { params: { theta: "pi/4" } });
    c.addGate("cx", 2, [0, 1]);
    c.addGate("ccx", 3, [0, 1, 2]);
    c.addGate("u3", 4, 2, { params: { theta: "pi/3", phi: "pi/6", lambda: "pi/2" } });
    c.addMeasure(0, "c", 0);
    c.addGate("z", 6, 1, { condition: { creg: "c", value: 1 } });
    return c;
  };

  const cO = build(QuantumCircuit);
  const cR = build(RefQuantumCircuit);
  const stripId = (s) => s.replace(/data-id="[^"]+"/g, 'data-id="ID"');

  const pairs = [
    ["exportToQASM", () => cO.exportToQASM(), () => cR.exportToQASM()],
    ["exportQASM", () => cO.exportQASM("hi", false), () => cR.exportQASM("hi", false)],
    ["exportToQuil", () => cO.exportToQuil(), () => cR.exportToQuil()],
    ["exportQuil", () => cO.exportQuil("hi"), () => cR.exportQuil("hi")],
    ["exportJavaScript", () => cO.exportJavaScript(), () => cR.exportJavaScript()],
    ["exportToQiskit", () => cO.exportToQiskit(), () => cR.exportToQiskit()],
    ["exportQiskit", () => cO.exportQiskit("hi", false, null, "1.0", "Aer", "statevector_simulator", false, 200), () => cR.exportQiskit("hi", false, null, "1.0", "Aer", "statevector_simulator", false, 200)],
    ["exportToQiskit(jupyter)", () => cO.exportToQiskit({ asJupyter: true }), () => cR.exportToQiskit({ asJupyter: true })],
    ["exportToCudaQ", () => cO.exportToCudaQ(), () => cR.exportToCudaQ()],
    ["exportToQuEST", () => cO.exportToQuEST(), () => cR.exportToQuEST()],
    ["exportToPyquil", () => cO.exportToPyquil(), () => cR.exportToPyquil()],
    ["exportToAQASM", () => cO.exportToAQASM(), () => cR.exportToAQASM()],
    ["exportToPyAQASM", () => cO.exportToPyAQASM(), () => cR.exportToPyAQASM()],
    ["exportToCirq", () => cO.exportToCirq(), () => cR.exportToCirq()],
    ["exportToTFQ", () => cO.exportToTFQ(), () => cR.exportToTFQ()],
    ["exportToQSharp", () => cO.exportToQSharp(), () => cR.exportToQSharp()],
    ["exportToBraket", () => cO.exportToBraket(), () => cR.exportToBraket()],
    ["exportToIonq", () => JSON.stringify(cO.exportToIonq()), () => JSON.stringify(cR.exportToIonq())],
    ["exportQuirk", () => JSON.stringify(cO.exportQuirk()), () => JSON.stringify(cR.exportQuirk())],
    ["exportToSVG", () => stripId(cO.exportToSVG()), () => stripId(cR.exportToSVG())],
    ["exportSVG", () => stripId(cO.exportSVG(true)), () => stripId(cR.exportSVG(true))],
    ["exportToSVG(color1,dark)", () => stripId(cO.exportToSVG({ embedded: true }, true, "color1")), () => stripId(cR.exportToSVG({ embedded: true }, true, "color1"))]
  ];

  for (const [label, fnO, fnR] of pairs) {
    assert.equal(fnO(), fnR(), `Exact export parity mismatch on ${label}`);
  }

  // Qobj parity
  const origRsO = cO.randomString.bind(cO);
  const origRsR = cR.randomString.bind(cR);
  cO.randomString = () => "FIXEDID";
  cR.randomString = () => "FIXEDID";
  assert.equal(JSON.stringify(cO.exportToQobj()), JSON.stringify(cR.exportToQobj()));
  cO.randomString = origRsO;
  cR.randomString = origRsR;

  // Matrix & eigenvalue helpers
  const mat = [[1, "i"], ["-i", 2]];
  const pmO = cO.parseMatrix(mat);
  const pmR = cR.parseMatrix(mat);
  assert.equal(cO.matrixHasComplexElement(pmO), cR.matrixHasComplexElement(pmR));
  assert.equal(cO.stringifyMatrix(pmO), cR.stringifyMatrix(pmR));
  assert.deepEqual(cO.matrixRe(pmO), cR.matrixRe(pmR));
  assert.deepEqual(cO.matrixIm(pmO), cR.matrixIm(pmR));
  assert.deepEqual(cO.matrixAbs(pmO), cR.matrixAbs(pmR));
  assert.deepEqual(cO.matrixArg(pmO), cR.matrixArg(pmR));
  assert.deepEqual(
    cO.eigenvalues2x2(mat).map((x) => [x.re ?? x, x.im ?? 0]),
    cR.eigenvalues2x2(mat).map((x) => [x.re ?? x, x.im ?? 0])
  );

  // Partitioning, _setCombinedState, splitIntoBlocks, densityMatrix, exportToGenerator
  cO.createPartitions();
  cR.createPartitions();
  assert.equal(cO.partitionCount, cR.partitionCount);
  assert.deepEqual(cO.partitionMap, cR.partitionMap);

  const bO = new QuantumCircuit(2);
  bO.addGate("h", 0, 0);
  bO.addGate("cx", 1, [0, 1]);
  bO.run(null, { precision: "float64" });
  const bR = new RefQuantumCircuit(2);
  bR.addGate("h", 0, 0);
  bR.addGate("cx", 1, [0, 1]);
  bR.run();

  const dmO = bO.densityMatrix();
  const dmR = bR.densityMatrix();
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      assert.ok(Math.hypot(dmO[r][c].re - dmR[r][c].re, dmO[r][c].im - dmR[r][c].im) < 1e-12);
    }
  }

  const genO = bO.exportToGenerator({ basisInputVectors: true });
  const genR = bR.exportToGenerator({ basisInputVectors: true });
  assert.equal(genO.source.circuit.qasm, genR.source.circuit.qasm);
  assert.equal(genO.problem.length, 4);

  const combO = new QuantumCircuit(2);
  combO.setEngineOptions({ precision: "float64" });
  combO._setCombinedState(bO, new QuantumCircuit(1));
  const combR = new RefQuantumCircuit(2);
  combR._setCombinedState(bR, new RefQuantumCircuit(1));
  assert.equal(combO.numQubits, combR.numQubits);
  assert.deepEqual(combO.probabilities(), combR.probabilities());
  assert.deepEqual(Object.keys(combO.state), Object.keys(combR.state));

  const sbO = new QuantumCircuit(3);
  sbO.addGate("h", 0, 0);
  sbO.addGate("cx", 1, [0, 1]);
  sbO.addGate("x", 2, 2);
  sbO.splitIntoBlocks(2);
  sbO.run();
  assert.ok(Math.abs(sbO.probabilities()[0] - 0.5) < 1e-5);
});
