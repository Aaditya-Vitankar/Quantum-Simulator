/**
 * Density Matrix Simulator — IR Optimizer & Selective Superoperator Fusion Pass.
 *
 * Strategy (inspired by Qiskit Aer SuperOpFusion):
 *   1. Keep pure unitary regions as compact 2^k x 2^k unitary operations (U on rows, U* on cols),
 *      fused via the Statevector optimizeIR() without blowing up into 4^k x 4^k superoperators.
 *   2. When a QuantumError attaches to a gate (or noisy 1Q/2Q runs occur consecutively),
 *      compose 1Q unitaries + 1Q noise across columns into a single 4x4 superoperator (`matn` on [q, q+n]),
 *      or absorb into fused single-pass kernels (`dm_depolarize1q`, `dm_depolarize2q`, `dm_cx_depol2q`,
 *      `dm_fused_cx_2q`, `dm_cp2q`, `dm_swap2q`, `dm_reset`).
 *   3. Lower remaining pure unitaries to [U_rows, U*_cols] for WASM SIMD / Worker parallel execution.
 */

import { optimizeIR, op1QToMatrix } from "./statevector-optimizer.js";
import { expandUnitaryOpTo2N } from "../kernels/density-matrix-kernels.js";
import { multiplyFlatMatrices } from "../math/complex-matrix.js";

function unitary1QToSuperopLSB(u) {
  // u is 2x2 [u00, u01, u10, u11]; S[(cp*2+rp)*4 + (c*2+r)] = u[rp, r] * conj(u[cp, c])
  const S = new Float64Array(16 * 2);
  for (let rp = 0; rp < 2; rp++) {
    for (let cp = 0; cp < 2; cp++) {
      const outRow = cp * 2 + rp;
      for (let r = 0; r < 2; r++) {
        const uOff = (rp * 2 + r) * 2;
        const ur = u[uOff], ui = u[uOff + 1];
        for (let c = 0; c < 2; c++) {
          const ucOff = (cp * 2 + c) * 2;
          const ucr = u[ucOff], uci = -u[ucOff + 1];
          const inCol = c * 2 + r;
          const sOff = (outRow * 4 + inCol) * 2;
          S[sOff] = ur * ucr - ui * uci;
          S[sOff + 1] = ur * uci + ui * ucr;
        }
      }
    }
  }
  return S;
}

function is1QUnitaryOp(op) {
  return (
    op.kind === "x" || op.kind === "y" || op.kind === "z" ||
    op.kind === "s" || op.kind === "sdg" || op.kind === "phase1q" ||
    op.kind === "h" || op.kind === "rx" || op.kind === "ry" ||
    op.kind === "rz" || op.kind === "u2x2"
  );
}

function noiseErrorToDMOp(err, logicalQubits, n, allowCustomDMKernels = true) {
  if (allowCustomDMKernels && err.kind === "depolarize1q" && logicalQubits.length === 1) {
    const q = logicalQubits[0];
    return {
      kind: "dm_depolarize1q",
      q,
      qCol: q + n,
      p: err.params.p,
      qubits: [q, q + n]
    };
  }
  if (allowCustomDMKernels && err.kind === "depolarize2q" && logicalQubits.length === 2) {
    const [q0, q1] = logicalQubits;
    return {
      kind: "dm_depolarize2q",
      q0,
      q1,
      q0Col: q0 + n,
      q1Col: q1 + n,
      p: err.params.p,
      qubits: [q0, q1, q0 + n, q1 + n]
    };
  }
  const colQubits = logicalQubits.map((q) => q + n);
  return {
    kind: "matn",
    qubits: logicalQubits.concat(colQubits),
    mat: err.superopLSB,
    _isSuperop: true,
    _logicalQubits: logicalQubits
  };
}

function depolarize1qToSuperop(p) {
  const off = 1 - p;
  const kDiag = 1 - p * 0.5;
  const kCross = p * 0.5;
  const errS = new Float64Array(32);
  errS[(0 * 4 + 0) * 2] = kDiag; errS[(0 * 4 + 3) * 2] = kCross;
  errS[(1 * 4 + 1) * 2] = off;
  errS[(2 * 4 + 2) * 2] = off;
  errS[(3 * 4 + 0) * 2] = kCross; errS[(3 * 4 + 3) * 2] = kDiag;
  return errS;
}

function opTo1QSuperop(op) {
  if (op._isSuperop) return op.mat;
  if (op.kind === "dm_depolarize1q") return depolarize1qToSuperop(op.p);
  return unitary1QToSuperopLSB(op1QToMatrix(op));
}

function op2QToMatrixLSB(op) {
  const U = new Float64Array(32);
  switch (op.kind) {
    case "cx": {
      const m = op.ctrl < op.tgt
        ? [0, 1, 3, 2] // q0=ctrl(bit0), q1=tgt(bit1): |00>->|00>, |01>->|11>, |10>->|10>, |11>->|01>
        : [0, 1, 2, 3];
      if (op.ctrl < op.tgt) {
        U[0] = 1; U[(3 * 4 + 1) * 2] = 1; U[(2 * 4 + 2) * 2] = 1; U[(1 * 4 + 3) * 2] = 1;
      } else {
        U[0] = 1; U[(1 * 4 + 1) * 2] = 1; U[(3 * 4 + 2) * 2] = 1; U[(2 * 4 + 3) * 2] = 1;
      }
      void m;
      return U;
    }
    case "cz":
      U[0] = 1; U[(1 * 4 + 1) * 2] = 1; U[(2 * 4 + 2) * 2] = 1; U[(3 * 4 + 3) * 2] = -1;
      return U;
    case "cp":
      U[0] = 1; U[(1 * 4 + 1) * 2] = 1; U[(2 * 4 + 2) * 2] = 1;
      U[(3 * 4 + 3) * 2] = op.cosL; U[(3 * 4 + 3) * 2 + 1] = op.sinL;
      return U;
    case "swap":
      U[0] = 1; U[(2 * 4 + 1) * 2] = 1; U[(1 * 4 + 2) * 2] = 1; U[(3 * 4 + 3) * 2] = 1;
      return U;
    case "xx": {
      const c = op.c, s = -op.s;
      U[0] = c; U[(3 * 4 + 0) * 2 + 1] = s;
      U[(1 * 4 + 1) * 2] = c; U[(2 * 4 + 1) * 2 + 1] = s;
      U[(2 * 4 + 2) * 2] = c; U[(1 * 4 + 2) * 2 + 1] = s;
      U[(3 * 4 + 3) * 2] = c; U[(0 * 4 + 3) * 2 + 1] = s;
      return U;
    }
    case "yy": {
      const c = op.c, s = op.s;
      U[0] = c; U[(3 * 4 + 0) * 2 + 1] = s;
      U[(1 * 4 + 1) * 2] = c; U[(2 * 4 + 1) * 2 + 1] = -s;
      U[(2 * 4 + 2) * 2] = c; U[(1 * 4 + 2) * 2 + 1] = -s;
      U[(3 * 4 + 3) * 2] = c; U[(0 * 4 + 3) * 2 + 1] = s;
      return U;
    }
    case "zz": {
      const c = op.c, s = op.s;
      U[0] = c; U[1] = -s;
      U[(1 * 4 + 1) * 2] = c; U[(1 * 4 + 1) * 2 + 1] = s;
      U[(2 * 4 + 2) * 2] = c; U[(2 * 4 + 2) * 2 + 1] = s;
      U[(3 * 4 + 3) * 2] = c; U[(3 * 4 + 3) * 2 + 1] = -s;
      return U;
    }
    case "sub0110": {
      const m = op.mat;
      U[0] = 1; U[(3 * 4 + 3) * 2] = 1;
      U[(1 * 4 + 1) * 2] = m[0]; U[(1 * 4 + 1) * 2 + 1] = m[1];
      U[(1 * 4 + 2) * 2] = m[2]; U[(1 * 4 + 2) * 2 + 1] = m[3];
      U[(2 * 4 + 1) * 2] = m[4]; U[(2 * 4 + 1) * 2 + 1] = m[5];
      U[(2 * 4 + 2) * 2] = m[6]; U[(2 * 4 + 2) * 2 + 1] = m[7];
      return U;
    }
    case "cu2x2": {
      if (op.ctrls.length !== 1) return null;
      const ctrl = op.ctrls[0], tgt = op.tgt;
      const m = op.mat;
      if (ctrl < tgt) {
        // ctrl is bit0, tgt is bit1 -> active for (1,0)=1 and (1,1)=3
        U[0] = 1; U[(2 * 4 + 2) * 2] = 1;
        U[(1 * 4 + 1) * 2] = m[0]; U[(1 * 4 + 1) * 2 + 1] = m[1];
        U[(1 * 4 + 3) * 2] = m[2]; U[(1 * 4 + 3) * 2 + 1] = m[3];
        U[(3 * 4 + 1) * 2] = m[4]; U[(3 * 4 + 1) * 2 + 1] = m[5];
        U[(3 * 4 + 3) * 2] = m[6]; U[(3 * 4 + 3) * 2 + 1] = m[7];
      } else {
        // ctrl is bit1, tgt is bit0 -> active for (0,1)=2 and (1,1)=3
        U[0] = 1; U[(1 * 4 + 1) * 2] = 1;
        U[(2 * 4 + 2) * 2] = m[0]; U[(2 * 4 + 2) * 2 + 1] = m[1];
        U[(2 * 4 + 3) * 2] = m[2]; U[(2 * 4 + 3) * 2 + 1] = m[3];
        U[(3 * 4 + 2) * 2] = m[4]; U[(3 * 4 + 2) * 2 + 1] = m[5];
        U[(3 * 4 + 3) * 2] = m[6]; U[(3 * 4 + 3) * 2 + 1] = m[7];
      }
      return U;
    }
    default:
      return null;
  }
}

function unitary2QToSuperopLSB(u) {
  const S = new Float64Array(256 * 2);
  for (let rp = 0; rp < 4; rp++) {
    for (let cp = 0; cp < 4; cp++) {
      const outRow = cp * 4 + rp;
      for (let r = 0; r < 4; r++) {
        const uOff = (rp * 4 + r) * 2;
        const ur = u[uOff], ui = u[uOff + 1];
        if (ur === 0 && ui === 0) continue;
        for (let c = 0; c < 4; c++) {
          const ucOff = (cp * 4 + c) * 2;
          const ucr = u[ucOff], uci = -u[ucOff + 1];
          if (ucr === 0 && uci === 0) continue;
          const inCol = c * 4 + r;
          const sOff = (outRow * 16 + inCol) * 2;
          S[sOff] = ur * ucr - ui * uci;
          S[sOff + 1] = ur * uci + ui * ucr;
        }
      }
    }
  }
  return S;
}

function depolarize2qToSuperop(p) {
  const S = new Float64Array(256 * 2);
  const kDiag = 1 - p;
  const kOff = 0.25 * p;
  const diags = [0, 5, 10, 15];
  for (let i = 0; i < 16; i++) {
    S[(i * 16 + i) * 2] = kDiag;
  }
  if (p !== 0) {
    for (let a = 0; a < 4; a++) {
      for (let b = 0; b < 4; b++) {
        S[(diags[a] * 16 + diags[b]) * 2] += kOff;
      }
    }
  }
  return S;
}

function embed1QSuperopTo2Q(s4, slot) {
  const S = new Float64Array(256 * 2);
  for (let r1 = 0; r1 < 2; r1++) {
    for (let c1 = 0; c1 < 2; c1++) {
      for (let r0 = 0; r0 < 2; r0++) {
        for (let c0 = 0; c0 < 2; c0++) {
          const inCol = slot === 0
            ? (c1 * 2 + c0) * 4 + (r1 * 2 + r0)
            : (c0 * 2 + c1) * 4 + (r0 * 2 + r1);
          const sIn = c0 * 2 + r0;
          for (let r0p = 0; r0p < 2; r0p++) {
            for (let c0p = 0; c0p < 2; c0p++) {
              const sOut = c0p * 2 + r0p;
              const sOff = (sOut * 4 + sIn) * 2;
              const re = s4[sOff], im = s4[sOff + 1];
              if (re === 0 && im === 0) continue;
              const outRow = slot === 0
                ? (c1 * 2 + c0p) * 4 + (r1 * 2 + r0p)
                : (c0p * 2 + c1) * 4 + (r0p * 2 + r1);
              const dOff = (outRow * 16 + inCol) * 2;
              S[dOff] = re;
              S[dOff + 1] = im;
            }
          }
        }
      }
    }
  }
  return S;
}

function toCanonical2QSuperop(op, n) {
  if (op._isSuperop && op._logicalQubits && op._logicalQubits.length === 2) {
    const [q0, q1] = op._logicalQubits;
    if (q0 < q1) return op;
    // Swap logical qubits 0 and 1 in 16x16 superop
    const perm = new Int32Array(16);
    for (let i = 0; i < 16; i++) {
      const r0 = i & 1, r1 = (i >> 1) & 1, c0 = (i >> 2) & 1, c1 = (i >> 3) & 1;
      perm[i] = r1 | (r0 << 1) | (c1 << 2) | (c0 << 3);
    }
    const mat = new Float64Array(512);
    for (let r = 0; r < 16; r++) {
      for (let c = 0; c < 16; c++) {
        const dst = (perm[r] * 16 + perm[c]) * 2;
        const src = (r * 16 + c) * 2;
        mat[dst] = op.mat[src];
        mat[dst + 1] = op.mat[src + 1];
      }
    }
    return {
      kind: "matn",
      qubits: [q1, q0, q1 + n, q0 + n],
      mat,
      _isSuperop: true,
      _logicalQubits: [q1, q0]
    };
  }
  if (op.kind === "dm_cx_depol2q" || op.kind === "dm_fused_cx_2q") {
    const qLo = Math.min(op.ctrl, op.tgt);
    const qHi = Math.max(op.ctrl, op.tgt);
    let S = unitary2QToSuperopLSB(op2QToMatrixLSB({ kind: "cx", ctrl: op.ctrl, tgt: op.tgt }));
    if (op.sC) S = multiplyFlatMatrices(S, embed1QSuperopTo2Q(op.sC, op.ctrl === qLo ? 0 : 1), 16);
    if (op.sT) S = multiplyFlatMatrices(S, embed1QSuperopTo2Q(op.sT, op.tgt === qLo ? 0 : 1), 16);
    if (op.p) S = multiplyFlatMatrices(depolarize2qToSuperop(op.p), S, 16);
    return {
      kind: "matn",
      qubits: [qLo, qHi, qLo + n, qHi + n],
      mat: S,
      _isSuperop: true,
      _logicalQubits: [qLo, qHi]
    };
  }
  if (op.kind === "dm_cp2q" || op.kind === "dm_swap2q" || op.kind === "dm_depolarize2q") {
    const qLo = Math.min(op.q0, op.q1);
    const qHi = Math.max(op.q0, op.q1);
    const S = op.kind === "dm_depolarize2q"
      ? depolarize2qToSuperop(op.p)
      : unitary2QToSuperopLSB(op2QToMatrixLSB({
          kind: op.kind === "dm_cp2q" ? "cp" : "swap",
          q0: qLo, q1: qHi, cosL: op.cosL, sinL: op.sinL
        }));
    return {
      kind: "matn",
      qubits: [qLo, qHi, qLo + n, qHi + n],
      mat: S,
      _isSuperop: true,
      _logicalQubits: [qLo, qHi]
    };
  }
  return null;
}

/**
 * Compile raw circuit IR + optional NoiseModel into an optimized flat 2n-qubit IR stream.
 * @param {object[]} rawOps
 * @param {number} n Logical qubit count
 * @param {import("../noise/noise-model.js").NoiseModel|null} noiseModel
 * @param {object} [opts]
 */
export function optimizeDensityMatrixIR(rawOps, n, noiseModel = null, opts = {}) {
  const enableFusion = opts.fusion !== false && !opts.preserveCallbacks;
  const allowCustomDMKernels = opts.allowCustomDMKernels !== false;

  // Step 1: Expand noise model attachments onto rawOps
  const expanded = [];
  for (let i = 0; i < rawOps.length; i++) {
    const op = rawOps[i];
    if (op.kind === "barrier") continue;
    if (op.kind === "nop") {
      if (noiseModel) {
        const lookupName = op.gateName || "id";
        const lookupWires = op.rawWires || op.qubits || [];
        const err = noiseModel.getQuantumError(lookupName, lookupWires);
        if (err && op.qubits && op.qubits.length === err.numQubits) {
          expanded.push(noiseErrorToDMOp(err, op.qubits, n, allowCustomDMKernels));
        }
      }
      continue;
    }

    if (op.kind === "reset") {
      if (allowCustomDMKernels) {
        expanded.push({ kind: "dm_reset", q: op.q, qCol: op.q + n, qubits: [op.q], condition: op.condition, col: op.col, wire: op.wire });
      } else {
        const sReset = new Float64Array(32);
        sReset[(0 * 4 + 0) * 2] = 1;
        sReset[(0 * 4 + 3) * 2] = 1;
        expanded.push({ kind: "matn", qubits: [op.q, op.q + n], mat: sReset, _isSuperop: true, _logicalQubits: [op.q] });
      }
      if (noiseModel) {
        const err = noiseModel.getQuantumError("reset", op.rawWires || [op.wire >= 0 ? op.wire : op.q]);
        if (err) expanded.push(noiseErrorToDMOp(err, [op.q], n, allowCustomDMKernels));
      }
      continue;
    }

    if (op.kind === "measure") {
      expanded.push(op);
      continue;
    }

    expanded.push(op);
    if (noiseModel) {
      const lookupName = op.gateName || op.kind;
      const lookupWires = op.rawWires || op.qubits || [];
      const err = noiseModel.getQuantumError(lookupName, lookupWires);
      if (err && op.qubits && op.qubits.length === err.numQubits) {
        expanded.push(noiseErrorToDMOp(err, op.qubits, n, allowCustomDMKernels));
      }
    }
  }

  // Step 2: Cross-column per-qubit 1Q fusion + pure unitary island optimization
  const out = [];
  let pureRun = [];
  const pending1Q = new Array(n).fill(null);

  const flushQubit1Q = (q) => {
    const slot = pending1Q[q];
    if (!slot) return;
    pending1Q[q] = null;
    if (slot.superop) {
      out.push({
        kind: "matn",
        qubits: [q, q + n],
        mat: slot.superop,
        _isSuperop: true,
        _logicalQubits: [q]
      });
    } else if (slot.depolOp) {
      out.push(slot.depolOp);
    } else if (slot.pureOps.length) {
      for (const uOp of slot.pureOps) {
        pureRun.push(uOp);
      }
    }
  };

  const flushAll1Q = () => {
    for (let q = 0; q < n; q++) flushQubit1Q(q);
  };

  const consumeQubit1QSuperop = (q) => {
    const slot = pending1Q[q];
    if (!slot) return null;
    pending1Q[q] = null;
    let S = slot.superop || (slot.depolOp ? opTo1QSuperop(slot.depolOp) : null);
    for (let k = 0; k < slot.pureOps.length; k++) {
      const uS = opTo1QSuperop(slot.pureOps[k]);
      S = S ? multiplyFlatMatrices(uS, S, 4) : uS;
    }
    return S;
  };

  const flushPureRun = () => {
    if (!pureRun.length) return;
    const optPure = enableFusion
      ? optimizeIR(pureRun, n, {
          fusion: true,
          fusionThreshold: 2,
          fusionMaxQubits: Math.min(3, opts.fusionMaxQubits ?? 3),
          preserveCallbacks: false
        })
      : pureRun;
    for (let k = 0; k < optPure.length; k++) {
      const uOp = optPure[k];
      if (allowCustomDMKernels && uOp.kind === "cx" && !uOp.condition) {
        out.push({
          kind: "dm_cx_depol2q",
          ctrl: uOp.ctrl,
          tgt: uOp.tgt,
          ctrlCol: uOp.ctrl + n,
          tgtCol: uOp.tgt + n,
          p: 0,
          qubits: [uOp.ctrl, uOp.tgt, uOp.ctrl + n, uOp.tgt + n]
        });
      } else if (allowCustomDMKernels && uOp.kind === "cp" && !uOp.condition) {
        out.push({
          kind: "dm_cp2q",
          q0: uOp.q0,
          q1: uOp.q1,
          q0Col: uOp.q0 + n,
          q1Col: uOp.q1 + n,
          cosL: uOp.cosL,
          sinL: uOp.sinL,
          qubits: [uOp.q0, uOp.q1, uOp.q0 + n, uOp.q1 + n]
        });
      } else if (allowCustomDMKernels && uOp.kind === "swap" && !uOp.condition) {
        out.push({
          kind: "dm_swap2q",
          q0: uOp.q0,
          q1: uOp.q1,
          q0Col: uOp.q0 + n,
          q1Col: uOp.q1 + n,
          qubits: [uOp.q0, uOp.q1, uOp.q0 + n, uOp.q1 + n]
        });
      } else {
        const pair = expandUnitaryOpTo2N(uOp, n);
        for (const p of pair) out.push(p);
      }
    }
    pureRun = [];
  };

  // Step 3: Cross-column 1Q fusion + 2Q cx+depol2q fusion
  for (let i = 0; i < expanded.length; i++) {
    const cur = expanded[i];
    if (cur.condition || cur.kind === "measure" || cur.kind === "dm_reset") {
      flushAll1Q();
      flushPureRun();
      out.push(cur);
      continue;
    }

    const isSingleQOp =
      is1QUnitaryOp(cur) ||
      cur.kind === "dm_depolarize1q" ||
      (cur._isSuperop && cur._logicalQubits && cur._logicalQubits.length === 1);

    if (enableFusion && isSingleQOp) {
      const q = is1QUnitaryOp(cur) ? cur.q : (cur.kind === "dm_depolarize1q" ? cur.q : cur._logicalQubits[0]);
      let slot = pending1Q[q];
      if (!slot) {
        slot = { pureOps: [], superop: null, depolOp: null };
        pending1Q[q] = slot;
      }
      if (is1QUnitaryOp(cur)) {
        if (slot.superop) {
          slot.superop = multiplyFlatMatrices(opTo1QSuperop(cur), slot.superop, 4);
        } else if (slot.depolOp) {
          slot.superop = multiplyFlatMatrices(opTo1QSuperop(cur), opTo1QSuperop(slot.depolOp), 4);
          slot.depolOp = null;
        } else {
          slot.pureOps.push(cur);
        }
      } else if (cur.kind === "dm_depolarize1q" && !slot.superop && !slot.depolOp && slot.pureOps.length === 0) {
        slot.depolOp = cur;
      } else {
        let S = slot.superop || (slot.depolOp ? opTo1QSuperop(slot.depolOp) : null);
        for (let k = 0; k < slot.pureOps.length; k++) {
          const uS = opTo1QSuperop(slot.pureOps[k]);
          S = S ? multiplyFlatMatrices(uS, S, 4) : uS;
        }
        const curS = opTo1QSuperop(cur);
        slot.superop = S ? multiplyFlatMatrices(curS, S, 4) : curS;
        slot.pureOps.length = 0;
        slot.depolOp = null;
      }
      continue;
    }

    if (cur.kind === "dm_depolarize1q" || cur.kind === "dm_depolarize2q" || cur._isSuperop) {
      const touched = cur.kind === "dm_depolarize1q"
        ? [cur.q]
        : cur.kind === "dm_depolarize2q"
          ? [cur.q0, cur.q1]
          : cur._logicalQubits;
      for (const tq of touched) {
        if (pending1Q[tq]) flushQubit1Q(tq);
      }
      flushPureRun();
      const prev = out[out.length - 1];
      if (
        allowCustomDMKernels &&
        cur.kind === "dm_depolarize2q" &&
        prev && (prev.kind === "dm_cx_depol2q" || prev.kind === "dm_fused_cx_2q") && prev.p === 0 &&
        ((prev.ctrl === cur.q0 && prev.tgt === cur.q1) || (prev.ctrl === cur.q1 && prev.tgt === cur.q0))
      ) {
        prev.p = cur.p;
      } else if (
        enableFusion &&
        cur.kind === "dm_depolarize2q" &&
        prev && (prev.kind === "dm_cp2q" || prev.kind === "dm_swap2q" || (prev._isSuperop && prev._logicalQubits?.length === 2)) &&
        (() => {
          const pQ = prev._logicalQubits || [prev.q0, prev.q1];
          return (pQ[0] === cur.q0 && pQ[1] === cur.q1) || (pQ[0] === cur.q1 && pQ[1] === cur.q0);
        })()
      ) {
        const canon = toCanonical2QSuperop(prev, n);
        canon.mat = multiplyFlatMatrices(depolarize2qToSuperop(cur.p), canon.mat, 16);
        out[out.length - 1] = canon;
      } else {
        out.push(cur);
      }
      continue;
    }

    if (cur.kind === "cx" && allowCustomDMKernels && !cur.condition) {
      flushPureRun();
      const sC = enableFusion ? consumeQubit1QSuperop(cur.ctrl) : null;
      const sT = enableFusion ? consumeQubit1QSuperop(cur.tgt) : null;
      if (sC || sT) {
        out.push({
          kind: "dm_fused_cx_2q",
          ctrl: cur.ctrl,
          tgt: cur.tgt,
          ctrlCol: cur.ctrl + n,
          tgtCol: cur.tgt + n,
          sC,
          sT,
          p: 0,
          qubits: [cur.ctrl, cur.tgt, cur.ctrl + n, cur.tgt + n]
        });
      } else {
        out.push({
          kind: "dm_cx_depol2q",
          ctrl: cur.ctrl,
          tgt: cur.tgt,
          ctrlCol: cur.ctrl + n,
          tgtCol: cur.tgt + n,
          p: 0,
          qubits: [cur.ctrl, cur.tgt, cur.ctrl + n, cur.tgt + n]
        });
      }
      continue;
    }

    const qList = cur.qubits || (cur.q !== undefined ? [cur.q] : []);
    if (
      enableFusion &&
      !cur.condition &&
      qList.length === 2 &&
      (cur.kind === "cz" || cur.kind === "cp" || cur.kind === "swap" || cur.kind === "xx" || cur.kind === "yy" || cur.kind === "zz" || cur.kind === "sub0110" || (cur.kind === "cu2x2" && cur.ctrls.length === 1))
    ) {
      const qLo = Math.min(qList[0], qList[1]);
      const qHi = Math.max(qList[0], qList[1]);
      const nextOp = expanded[i + 1];
      const nextIsDepol2q = Boolean(
        nextOp && nextOp.kind === "dm_depolarize2q" &&
        ((nextOp.q0 === qLo && nextOp.q1 === qHi) || (nextOp.q0 === qHi && nextOp.q1 === qLo))
      );
      const hasPending = Boolean(pending1Q[qLo] || pending1Q[qHi]);
      const isSpecializedPure = allowCustomDMKernels && (cur.kind === "cp" || cur.kind === "swap") && !hasPending && !nextIsDepol2q;
      if (!isSpecializedPure) {
        flushPureRun();
        const s0 = consumeQubit1QSuperop(qLo);
        const s1 = consumeQubit1QSuperop(qHi);
        const u4 = op2QToMatrixLSB(cur);
        if (u4) {
          let S = unitary2QToSuperopLSB(u4);
          if (s0) S = multiplyFlatMatrices(S, embed1QSuperopTo2Q(s0, 0), 16);
          if (s1) S = multiplyFlatMatrices(S, embed1QSuperopTo2Q(s1, 1), 16);
          out.push({
            kind: "matn",
            qubits: [qLo, qHi, qLo + n, qHi + n],
            mat: S,
            _isSuperop: true,
            _logicalQubits: [qLo, qHi]
          });
          continue;
        }
      }
    }

    for (const tq of qList) {
      if (tq < n) flushQubit1Q(tq);
    }
    if (cur.kind === "cp" && allowCustomDMKernels && !cur.condition) {
      flushPureRun();
      out.push({
        kind: "dm_cp2q",
        q0: cur.q0,
        q1: cur.q1,
        q0Col: cur.q0 + n,
        q1Col: cur.q1 + n,
        cosL: cur.cosL,
        sinL: cur.sinL,
        qubits: [cur.q0, cur.q1, cur.q0 + n, cur.q1 + n]
      });
    } else if (cur.kind === "swap" && allowCustomDMKernels && !cur.condition) {
      flushPureRun();
      out.push({
        kind: "dm_swap2q",
        q0: cur.q0,
        q1: cur.q1,
        q0Col: cur.q0 + n,
        q1Col: cur.q1 + n,
        qubits: [cur.q0, cur.q1, cur.q0 + n, cur.q1 + n]
      });
    } else {
      pureRun.push(cur);
    }
  }
  flushAll1Q();
  flushPureRun();

  // Pass 4: Merge consecutive 4x4 (1Q) and 16x16 (2Q) superops on the exact same logical wire set
  if (!enableFusion || out.length < 2) return out;
  const finalOps = [];
  for (let i = 0; i < out.length; i++) {
    const cur = out[i];
    const prev = finalOps[finalOps.length - 1];
    if (
      prev &&
      prev._isSuperop && cur._isSuperop &&
      prev.qubits.length === 2 && cur.qubits.length === 2 &&
      prev.qubits[0] === cur.qubits[0] && prev.qubits[1] === cur.qubits[1]
    ) {
      prev.mat = multiplyFlatMatrices(cur.mat, prev.mat, 4);
      continue;
    }
    const prevPair = prev && (
      (prev._isSuperop && prev._logicalQubits?.length === 2 && prev._logicalQubits) ||
      ((prev.kind === "dm_cx_depol2q" || prev.kind === "dm_fused_cx_2q") && [prev.ctrl, prev.tgt]) ||
      ((prev.kind === "dm_cp2q" || prev.kind === "dm_swap2q" || prev.kind === "dm_depolarize2q") && [prev.q0, prev.q1])
    );
    const curPair = cur && (
      (cur._isSuperop && cur._logicalQubits?.length === 2 && cur._logicalQubits) ||
      ((cur.kind === "dm_cx_depol2q" || cur.kind === "dm_fused_cx_2q") && [cur.ctrl, cur.tgt]) ||
      ((cur.kind === "dm_cp2q" || cur.kind === "dm_swap2q" || cur.kind === "dm_depolarize2q") && [cur.q0, cur.q1])
    );
    if (
      prevPair && curPair &&
      Math.min(prevPair[0], prevPair[1]) === Math.min(curPair[0], curPair[1]) &&
      Math.max(prevPair[0], prevPair[1]) === Math.max(curPair[0], curPair[1])
    ) {
      const cPrev = toCanonical2QSuperop(prev, n);
      const cCur = toCanonical2QSuperop(cur, n);
      if (cPrev && cCur) {
        cPrev.mat = multiplyFlatMatrices(cCur.mat, cPrev.mat, 16);
        finalOps[finalOps.length - 1] = cPrev;
        continue;
      }
    }
    finalOps.push(cur);
  }
  return finalOps;
}
