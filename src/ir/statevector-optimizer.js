/**
 * Statevector Simulator — Circuit Optimization & Intelligent Gate Fusion Pass.
 *
 * Optimizations preserve exact quantum circuit semantics and global phase:
 *   1. Dead-op removal (`nop`, `barrier` in pure unitary regions)
 *   2. Consecutive 1-qubit gate merging & exact identity cancellation
 *   3. Topological commuting-gate packing (`packCommutingOps`, up to `fusionMaxQubits = 4`)
 *   4. Diagonal gate fusion (`z`, `s`, `sdg`, `phase1q`, `rz`, `cz`, `cp`, `zz`, `diagn`)
 *   5. Cost-based multi-qubit unitary fusion (`matn`, 2..4 qubits) using dynamic programming when `numQubits >= fusionThreshold`
 */

import { applyOpOnViewJS } from "../kernels/wasm-backend.js";
import { multiplyFlatMatrices } from "../math/complex-matrix.js";

const SQRT1_2 = Math.SQRT1_2;

function isExactIdentity1Q(m, tol = 1e-13) {
  return (
    Math.abs(m[0] - 1) <= tol && Math.abs(m[1]) <= tol &&
    Math.abs(m[2]) <= tol && Math.abs(m[3]) <= tol &&
    Math.abs(m[4]) <= tol && Math.abs(m[5]) <= tol &&
    Math.abs(m[6] - 1) <= tol && Math.abs(m[7]) <= tol
  );
}

/**
 * Convert any 1-qubit IR op into a 2x2 interleaved Float64Array [u00, u01, u10, u11].
 */
export function op1QToMatrix(op) {
  switch (op.kind) {
    case "x": return new Float64Array([0, 0, 1, 0, 1, 0, 0, 0]);
    case "y": return new Float64Array([0, 0, 0, -1, 0, 1, 0, 0]);
    case "z": return new Float64Array([1, 0, 0, 0, 0, 0, -1, 0]);
    case "h": return new Float64Array([SQRT1_2, 0, SQRT1_2, 0, SQRT1_2, 0, -SQRT1_2, 0]);
    case "s": return new Float64Array([1, 0, 0, 0, 0, 0, 0, 1]);
    case "sdg": return new Float64Array([1, 0, 0, 0, 0, 0, 0, -1]);
    case "phase1q": return new Float64Array([1, 0, 0, 0, 0, 0, op.cosL, op.sinL]);
    case "rx": return new Float64Array([op.c, 0, 0, -op.s, 0, -op.s, op.c, 0]);
    case "ry": return new Float64Array([op.c, 0, -op.s, 0, op.s, 0, op.c, 0]);
    case "rz": return new Float64Array([op.c, -op.s, 0, 0, 0, 0, op.c, op.s]);
    case "u2x2": return op.mat;
    default: return null;
  }
}

function isSingleQubitUnitary(op) {
  return !op.condition && (
    op.kind === "x" || op.kind === "y" || op.kind === "z" || op.kind === "h" ||
    op.kind === "s" || op.kind === "sdg" || op.kind === "phase1q" ||
    op.kind === "rx" || op.kind === "ry" || op.kind === "rz" || op.kind === "u2x2"
  );
}

function isDiagonalOp(op) {
  if (op.condition) return false;
  return (
    op.kind === "z" || op.kind === "s" || op.kind === "sdg" ||
    op.kind === "phase1q" || op.kind === "rz" ||
    op.kind === "cz" || op.kind === "cp" || op.kind === "zz" || op.kind === "diagn"
  );
}

function isFusableUnitary(op, maxFusedQubits) {
  if (op.condition) return false;
  if (op.kind === "measure" || op.kind === "reset" || op.kind === "barrier" || op.kind === "nop") {
    return false;
  }
  return op.qubits && op.qubits.length <= maxFusedQubits;
}

/**
 * Extract the diagonal vector (length 2^k * 2) for a diagonal op on remapped qubits `0..k-1`.
 */
function evalOpDiag(op, qubitMap, k) {
  const dim = 1 << k;
  const diag = new Float64Array(dim * 2);
  for (let i = 0; i < dim; i++) {
    diag[i * 2] = 1;
  }

  switch (op.kind) {
    case "z": {
      const bit = 1 << qubitMap.get(op.q);
      for (let i = 0; i < dim; i++) {
        if (i & bit) diag[i * 2] = -1;
      }
      return diag;
    }
    case "s":
    case "sdg": {
      const bit = 1 << qubitMap.get(op.q);
      const im = op.kind === "s" ? 1 : -1;
      for (let i = 0; i < dim; i++) {
        if (i & bit) { diag[i * 2] = 0; diag[i * 2 + 1] = im; }
      }
      return diag;
    }
    case "phase1q": {
      const bit = 1 << qubitMap.get(op.q);
      for (let i = 0; i < dim; i++) {
        if (i & bit) { diag[i * 2] = op.cosL; diag[i * 2 + 1] = op.sinL; }
      }
      return diag;
    }
    case "rz": {
      const bit = 1 << qubitMap.get(op.q);
      for (let i = 0; i < dim; i++) {
        diag[i * 2] = op.c;
        diag[i * 2 + 1] = (i & bit) ? op.s : -op.s;
      }
      return diag;
    }
    case "cz": {
      const m = (1 << qubitMap.get(op.q0)) | (1 << qubitMap.get(op.q1));
      for (let i = 0; i < dim; i++) {
        if ((i & m) === m) diag[i * 2] = -1;
      }
      return diag;
    }
    case "cp": {
      const m = (1 << qubitMap.get(op.q0)) | (1 << qubitMap.get(op.q1));
      for (let i = 0; i < dim; i++) {
        if ((i & m) === m) { diag[i * 2] = op.cosL; diag[i * 2 + 1] = op.sinL; }
      }
      return diag;
    }
    case "zz": {
      const b0 = 1 << qubitMap.get(op.q0);
      const b1 = 1 << qubitMap.get(op.q1);
      for (let i = 0; i < dim; i++) {
        const same = (((i & b0) !== 0) === ((i & b1) !== 0));
        diag[i * 2] = op.c;
        diag[i * 2 + 1] = same ? -op.s : op.s;
      }
      return diag;
    }
    case "diagn": {
      const mapped = op.qubits.map((q) => qubitMap.get(q));
      for (let i = 0; i < dim; i++) {
        let idx = 0;
        for (let b = 0; b < mapped.length; b++) {
          if (i & (1 << mapped[b])) idx |= (1 << b);
        }
        diag[i * 2] = op.diag[idx * 2];
        diag[i * 2 + 1] = op.diag[idx * 2 + 1];
      }
      return diag;
    }
    default:
      return null;
  }
}

/**
 * Fuse a list of diagonal ops into a single `diagn` op.
 */
function fuseDiagonalOps(opsList) {
  const qSet = new Set();
  for (const op of opsList) {
    for (const q of op.qubits) qSet.add(q);
  }
  const qubits = Array.from(qSet).sort((a, b) => a - b);
  const k = qubits.length;
  const dim = 1 << k;
  const qMap = new Map();
  qubits.forEach((q, idx) => qMap.set(q, idx));

  const diag = new Float64Array(dim * 2);
  for (let i = 0; i < dim; i++) diag[i * 2] = 1;

  for (const op of opsList) {
    const d = evalOpDiag(op, qMap, k);
    for (let i = 0; i < dim; i++) {
      const off = i * 2;
      const ar = diag[off], ai = diag[off + 1];
      const br = d[off], bi = d[off + 1];
      diag[off] = ar * br - ai * bi;
      diag[off + 1] = ar * bi + ai * br;
    }
  }

  return { kind: "diagn", qubits, diag };
}

/**
 * Fuse an arbitrary sequence of unitary ops on <= 4 qubits into a single `matn` (or `u2x2`) op
 * by evolving the 2^k columns of the identity matrix using our exact JS kernels.
 */
function fuseUnitaryOps(opsList) {
  const qSet = new Set();
  for (const op of opsList) {
    for (const q of op.qubits) qSet.add(q);
  }
  const qubits = Array.from(qSet).sort((a, b) => a - b);
  const k = qubits.length;
  const dim = 1 << k;
  const qMap = new Map();
  qubits.forEach((q, idx) => qMap.set(q, idx));

  // Column j of U is U |j>. Start each column vector |j>, apply ops in order, write row-major matrix.
  const colVec = new Float64Array(dim * 2);
  const mat = new Float64Array(dim * dim * 2);

  // Remap ops to 0..k-1
  const remappedOps = opsList.map((op) => remapOp(op, qMap));

  for (let col = 0; col < dim; col++) {
    colVec.fill(0);
    colVec[col * 2] = 1;
    for (const rOp of remappedOps) {
      applyOpOnViewJS(rOp, colVec, k);
    }
    for (let row = 0; row < dim; row++) {
      const dst = (row * dim + col) * 2;
      const src = row * 2;
      mat[dst] = colVec[src];
      mat[dst + 1] = colVec[src + 1];
    }
  }

  if (k === 1) {
    return { kind: "u2x2", q: qubits[0], qubits, mat };
  }

  let isDiag = true;
  for (let r = 0; r < dim && isDiag; r++) {
    for (let c = 0; c < dim; c++) {
      if (r === c) continue;
      const off = (r * dim + c) * 2;
      if (mat[off] * mat[off] + mat[off + 1] * mat[off + 1] > 1e-28) {
        isDiag = false;
        break;
      }
    }
  }
  if (isDiag) {
    const diag = new Float64Array(dim * 2);
    for (let i = 0; i < dim; i++) {
      const off = (i * dim + i) * 2;
      diag[i * 2] = mat[off];
      diag[i * 2 + 1] = mat[off + 1];
    }
    return { kind: "diagn", qubits, diag };
  }

  return { kind: "matn", qubits, mat };
}

function remapOp(op, qMap) {
  const m = (q) => qMap.get(q);
  switch (op.kind) {
    case "x":
    case "y":
    case "z":
    case "h":
    case "s":
    case "sdg":
    case "phase1q":
    case "rx":
    case "ry":
    case "rz":
    case "u2x2":
      return { ...op, q: m(op.q), qubits: [m(op.q)] };
    case "cx":
      return { ...op, ctrl: m(op.ctrl), tgt: m(op.tgt), qubits: [m(op.ctrl), m(op.tgt)] };
    case "cz":
    case "cp":
    case "swap":
    case "xx":
    case "yy":
    case "zz":
    case "sub0110":
      return { ...op, q0: m(op.q0), q1: m(op.q1), qubits: [m(op.q0), m(op.q1)] };
    case "ccx":
      return { ...op, c0: m(op.c0), c1: m(op.c1), tgt: m(op.tgt), qubits: [m(op.c0), m(op.c1), m(op.tgt)] };
    case "cswap":
      return { ...op, ctrl: m(op.ctrl), q0: m(op.q0), q1: m(op.q1), qubits: [m(op.ctrl), m(op.q0), m(op.q1)] };
    case "mcx":
    case "cu2x2": {
      const ctrls = op.ctrls.map(m);
      const tgt = m(op.tgt);
      let onesMask = 0;
      for (let i = 0; i < ctrls.length; i++) {
        if (op.ctrlValMask === undefined || op.ctrlValMask < 0 || (op.ctrlValMask & (1 << i))) {
          onesMask |= 1 << ctrls[i];
        }
      }
      return { ...op, ctrls, tgt, allQubits: ctrls.concat([tgt]), onesMask, qubits: ctrls.concat([tgt]) };
    }
    case "diagn":
    case "matn":
      return { ...op, qubits: op.qubits.map(m) };
    default:
      return op;
  }
}

/**
 * Pass 1: Merge consecutive single-qubit gates per wire inside a pure unitary segment.
 * Preserves topological dependencies across multi-qubit gates.
 */
function fuseSingleQubitRuns(ops, numQubits) {
  const pending1Q = new Array(numQubits).fill(null);
  const out = [];

  const flushQubit = (q) => {
    const p = pending1Q[q];
    if (!p) return;
    pending1Q[q] = null;
    if (p.count === 1) {
      out.push(p.firstOp);
    } else if (!isExactIdentity1Q(p.mat)) {
      out.push({ kind: "u2x2", q, qubits: [q], mat: p.mat });
    }
  };

  for (const op of ops) {
    if (op.kind === "nop" || op.kind === "barrier") continue;
    if (isSingleQubitUnitary(op)) {
      const q = op.q;
      const cur = pending1Q[q];
      const m = op1QToMatrix(op);
      if (!cur) {
        pending1Q[q] = { firstOp: op, mat: m, count: 1 };
      } else {
        // Order: op after cur -> U_new = M_op * M_cur
        cur.mat = multiplyFlatMatrices(m, cur.mat, 2);
        cur.count++;
      }
    } else {
      if (op.qubits) {
        for (const q of op.qubits) flushQubit(q);
      }
      out.push(op);
    }
  }

  for (let q = 0; q < numQubits; q++) flushQubit(q);
  return out;
}

/**
 * Pass 2: Merge commuting adjacent dense diagonal gates (rz, z, s, sdg, phase1q, zz)
 * up to `maxDiagQubits`. Leaves sparse 25%-touch controlled-phase (`cp`, `cz`) alone
 * unless at least one dense diagonal or >= 4 ops overlap on the exact same 2 qubits.
 */
function fuseDiagonalRuns(ops, maxDiagQubits = 3) {
  const out = [];
  let i = 0;
  while (i < ops.length) {
    const isDenseDiag = (op) =>
      op.kind === "rz" || op.kind === "zz" || op.kind === "diagn" ||
      op.kind === "z" || op.kind === "s" || op.kind === "sdg" || op.kind === "phase1q";

    if (!isDiagonalOp(ops[i]) || ops[i].qubits.length > maxDiagQubits) {
      out.push(ops[i]);
      i++;
      continue;
    }

    const run = [ops[i]];
    const qSet = new Set(ops[i].qubits);
    let denseCount = isDenseDiag(ops[i]) ? 1 : 0;
    let j = i + 1;
    while (j < ops.length && isDiagonalOp(ops[j])) {
      const added = [];
      for (const q of ops[j].qubits) {
        if (!qSet.has(q)) added.push(q);
      }
      if (qSet.size + added.length > maxDiagQubits) break;
      for (const q of added) qSet.add(q);
      if (isDenseDiag(ops[j])) denseCount++;
      run.push(ops[j]);
      j++;
    }

    // Only fuse into dense diagn when we eliminate >=2 full/dense passes (e.g. zz+rz) or >=4 ops on <=2 qubits
    const shouldFuse = run.length >= 2 && (denseCount >= 2 || (qSet.size <= 2 && run.length >= 3));
    if (!shouldFuse) {
      for (const r of run) out.push(r);
    } else {
      out.push(fuseDiagonalOps(run));
    }
    i = j;
  }
  return out;
}

/**
 * Pass 2b: Topological commuting-gate packer.
 * Reorders commuting unitary gates into contiguous <= `maxPackQubits`-qubit clusters
 * without ever violating causal DAG dependencies, enabling multi-qubit fusion on
 * circuits whose gates interleave across many qubits (e.g., random / QFT / ansatz).
 */
function packCommutingOps(ops, numQubits, maxPackQubits) {
  if (ops.length < 3 || maxPackQubits < 2) return ops;

  const buckets = [];
  const lastCluster = new Int32Array(numQubits).fill(-1);

  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    const qList = op.qubits;
    if (!qList || qList.length === 0 || qList.length > maxPackQubits || op.condition) {
      const idx = buckets.length;
      buckets.push({ ops: [op], qSet: new Set(qList || []), sealed: true });
      if (qList) {
        for (let t = 0; t < qList.length; t++) lastCluster[qList[t]] = idx;
      }
      continue;
    }

    let maxIdx = -1;
    for (let t = 0; t < qList.length; t++) {
      const c = lastCluster[qList[t]];
      if (c > maxIdx) maxIdx = c;
    }

    if (maxIdx >= 0 && !buckets[maxIdx].sealed) {
      const target = buckets[maxIdx];
      let newQCount = target.qSet.size;
      for (let t = 0; t < qList.length; t++) {
        if (!target.qSet.has(qList[t])) newQCount++;
      }
      if (newQCount <= maxPackQubits) {
        target.ops.push(op);
        for (let t = 0; t < qList.length; t++) {
          target.qSet.add(qList[t]);
          lastCluster[qList[t]] = maxIdx;
        }
        continue;
      }
    }

    const idx = buckets.length;
    buckets.push({ ops: [op], qSet: new Set(qList), sealed: false });
    for (let t = 0; t < qList.length; t++) lastCluster[qList[t]] = idx;
  }

  const out = [];
  for (let b = 0; b < buckets.length; b++) {
    const list = buckets[b].ops;
    for (let k = 0; k < list.length; k++) out.push(list[k]);
  }
  return out;
}

/**
 * Pass 3: Qiskit Aer-style Cost-Based DP Fusion over unitary runs.
 * Calibrated for browser WASM SIMD + memory-bandwidth cost model:
 *   - Sparse controlled phase (`cp`, `cz`) touches 25% of statevector -> low cost 0.30
 *   - `cx` / `swap` touches 50% with zero FLOPs -> cost 0.55
 *   - Full 1Q unitary (`h`, `rx`, `ry`, `rz`, `u2x2`) touches 100% -> cost 1.00
 *   - Register-only fused 2Q (`apply_mat_2q`) -> cost 1.25 (wins whenever >=2 full/CX ops fuse!)
 */
function costBasedFusion(ops, maxFusedQubits = 4, costFactor = 1.8) {
  if (ops.length < 2) return ops;

  const estimateOpCost = (op) => {
    if (op.kind === "cp" || op.kind === "cz") return 0.30;
    if (op.kind === "cx" || op.kind === "swap") return 0.55;
    if (op.kind === "ccx" || op.kind === "cswap" || op.kind === "mcx") return 0.35;
    if (op.kind === "diagn") return 0.85;
    if (isSingleQubitUnitary(op)) return 1.0;
    return costFactor;
  };

  const fusedMatrixCost = (nQubits) => {
    switch (nQubits) {
      case 1: return 1.0;
      case 2: return 1.25;
      case 3: return 1.85;
      case 4: return 2.85;
      default: return Math.pow(costFactor, Math.max(1, nQubits - 1));
    }
  };

  const n = ops.length;
  const costs = new Float64Array(n);
  const fusionFrom = new Int32Array(n);
  const maxLookback = 48;

  costs[0] = estimateOpCost(ops[0]);
  fusionFrom[0] = 0;

  for (let i = 1; i < n; i++) {
    const singleCost = estimateOpCost(ops[i]);
    costs[i] = costs[i - 1] + singleCost;
    fusionFrom[i] = i;

    if (!isFusableUnitary(ops[i], maxFusedQubits)) continue;

    const qSet = new Set(ops[i].qubits);
    let allDiag = isDiagonalOp(ops[i]);
    let sparseCount = (ops[i].kind === "cp" || ops[i].kind === "cz") ? 1 : 0;
    const minJ = Math.max(0, i - maxLookback);

    for (let j = i - 1; j >= minJ; j--) {
      const opJ = ops[j];
      if (!isFusableUnitary(opJ, maxFusedQubits)) break;
      for (const q of opJ.qubits) qSet.add(q);
      if (qSet.size > maxFusedQubits) break;

      if (!isDiagonalOp(opJ)) allDiag = false;
      if (opJ.kind === "cp" || opJ.kind === "cz") sparseCount++;

      const sliceLen = i - j + 1;
      let blockCost;
      if (allDiag && sparseCount === sliceLen) {
        blockCost = (sliceLen >= 3 && qSet.size <= maxFusedQubits)
          ? Math.min(0.95, 0.35 + 0.08 * sliceLen)
          : sliceLen * 0.30 + 0.5;
      } else if (allDiag) {
        blockCost = 0.90;
      } else {
        blockCost = fusedMatrixCost(qSet.size);
      }

      const fusedCost = blockCost + (j > 0 ? costs[j - 1] : 0);
      if (fusedCost < costs[i]) {
        costs[i] = fusedCost;
        fusionFrom[i] = j;
      }
    }
  }

  const out = [];
  for (let i = n - 1; i >= 0;) {
    const start = fusionFrom[i];
    if (start === i) {
      out.push(ops[i]);
    } else {
      const slice = ops.slice(start, i + 1);
      if (slice.every(isDiagonalOp)) {
        out.push(fuseDiagonalOps(slice));
      } else {
        out.push(fuseUnitaryOps(slice));
      }
    }
    i = start - 1;
  }
  out.reverse();
  return out;
}

/**
 * Optimize a flat IR operation list while strictly preserving measurement, reset,
 * classical condition, and callback boundaries.
 * @param {object[]} ops
 * @param {number} numQubits
 * @param {object} [opts]
 */
export function optimizeIR(ops, numQubits, opts = {}) {
  if (opts.fusion === false || opts.preserveCallbacks) {
    return ops.filter((op) => op.kind !== "nop" && op.kind !== "barrier");
  }

  const fusionThreshold = typeof opts.fusionThreshold === "number" ? opts.fusionThreshold : 12;
  const requestedMaxQ = typeof opts.fusionMaxQubits === "number" ? Math.min(4, Math.max(2, opts.fusionMaxQubits)) : 4;
  const maxFusedQubits = (opts.fusionThreshold === 2 || numQubits >= 16) ? requestedMaxQ : Math.min(requestedMaxQ, 2);
  const maxDiagQubits = typeof opts.maxDiagQubits === "number" ? opts.maxDiagQubits : Math.min(4, maxFusedQubits + 1);
  const enableMultiFusion = numQubits >= fusionThreshold;

  const optimized = [];
  let segment = [];

  const flushSegment = () => {
    if (!segment.length) return;
    let cur = fuseSingleQubitRuns(segment, numQubits);
    if (enableMultiFusion && cur.length >= 2) {
      cur = packCommutingOps(cur, numQubits, Math.min(4, maxFusedQubits));
      cur = fuseSingleQubitRuns(cur, numQubits);
      cur = fuseDiagonalRuns(cur, maxDiagQubits);
      cur = costBasedFusion(cur, maxFusedQubits);
    }
    for (const op of cur) optimized.push(op);
    segment = [];
  };

  for (const op of ops) {
    if (op.kind === "nop" || op.kind === "barrier") continue;
    if (op.condition || op.kind === "measure" || op.kind === "reset") {
      flushSegment();
      optimized.push(op);
    } else {
      segment.push(op);
    }
  }
  flushSegment();

  return optimized;
}
