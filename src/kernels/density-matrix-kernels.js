/**
 * High-performance Density Matrix execution & O(2^n) readout kernels.
 *
 * Vectorized layout (`vec(rho)`):
 *   flatIdx(row, col) = row | (col << n)
 *   - Row qubits occupy bits 0 .. n-1
 *   - Column qubits occupy bits n .. 2n-1
 *   Total complex entries: 4^n = 2^(2n), stored as interleaved [re, im, ...] pairs.
 */

import { ComplexValue } from "../math/safe-expr.js";
import { roundFloat } from "../math/complex-matrix.js";
import { NumericalValidationError, ValidationError } from "../errors.js";

/**
 * Compute bit-sorted index insertion with zeros at positions in `sortedBits`.
 */
function index0Sorted(sortedBits, k) {
  let retval = k;
  for (let j = 0; j < sortedBits.length; j++) {
    const q = sortedBits[j];
    const lowMask = (1 << q) - 1;
    const lowbits = retval & lowMask;
    retval = ((retval ^ lowbits) << 1) | lowbits;
  }
  return retval;
}

function conjugateFlatMatrix(mat) {
  const out = new Float64Array(mat.length);
  for (let i = 0; i < mat.length; i += 2) {
    out[i] = mat[i];
    out[i + 1] = -mat[i + 1];
  }
  return out;
}

/**
 * Lower a single unitary IR op on logical qubits `0..n-1` into a pair of `2n`-qubit
 * statevector operations: [U_on_rows(q), U*_on_cols(q + n)].
 * Preserves exact global phase (including imaginary gates like Y).
 */
export function expandUnitaryOpTo2N(op, n) {
  if (op.kind === "nop" || op.kind === "barrier") return [];

  const shiftQ = (q) => q + n;
  const shiftArr = (arr) => arr.map(shiftQ);

  switch (op.kind) {
    case "x":
    case "z":
    case "h":
      return [op, { ...op, q: shiftQ(op.q), qubits: [shiftQ(op.q)] }];
    case "y":
      // Y* = -Y (off-diagonals [+i, -i] instead of [-i, +i])
      return [
        op,
        {
          kind: "u2x2",
          q: shiftQ(op.q),
          qubits: [shiftQ(op.q)],
          mat: new Float64Array([0, 0, 0, 1, 0, -1, 0, 0])
        }
      ];
    case "s":
      return [op, { kind: "sdg", q: shiftQ(op.q), qubits: [shiftQ(op.q)] }];
    case "sdg":
      return [op, { kind: "s", q: shiftQ(op.q), qubits: [shiftQ(op.q)] }];
    case "phase1q":
      return [
        op,
        { kind: "phase1q", q: shiftQ(op.q), qubits: [shiftQ(op.q)], cosL: op.cosL, sinL: -op.sinL }
      ];
    case "rx":
    case "rz":
      return [op, { ...op, q: shiftQ(op.q), qubits: [shiftQ(op.q)], s: -op.s }];
    case "ry":
      return [op, { ...op, q: shiftQ(op.q), qubits: [shiftQ(op.q)] }];
    case "u2x2":
      return [
        op,
        { kind: "u2x2", q: shiftQ(op.q), qubits: [shiftQ(op.q)], mat: conjugateFlatMatrix(op.mat) }
      ];
    case "cx":
      return [
        op,
        { kind: "cx", ctrl: shiftQ(op.ctrl), tgt: shiftQ(op.tgt), qubits: [shiftQ(op.ctrl), shiftQ(op.tgt)] }
      ];
    case "cz":
    case "swap":
      return [
        op,
        { ...op, q0: shiftQ(op.q0), q1: shiftQ(op.q1), qubits: [shiftQ(op.q0), shiftQ(op.q1)] }
      ];
    case "cp":
      return [
        op,
        { ...op, q0: shiftQ(op.q0), q1: shiftQ(op.q1), qubits: [shiftQ(op.q0), shiftQ(op.q1)], sinL: -op.sinL }
      ];
    case "ccx":
      return [
        op,
        {
          kind: "ccx",
          c0: shiftQ(op.c0),
          c1: shiftQ(op.c1),
          tgt: shiftQ(op.tgt),
          qubits: [shiftQ(op.c0), shiftQ(op.c1), shiftQ(op.tgt)]
        }
      ];
    case "cswap":
      return [
        op,
        {
          kind: "cswap",
          ctrl: shiftQ(op.ctrl),
          q0: shiftQ(op.q0),
          q1: shiftQ(op.q1),
          qubits: [shiftQ(op.ctrl), shiftQ(op.q0), shiftQ(op.q1)]
        }
      ];
    case "mcx": {
      const ctrls = shiftArr(op.ctrls);
      const tgt = shiftQ(op.tgt);
      return [
        op,
        {
          kind: "mcx",
          ctrls,
          tgt,
          allQubits: ctrls.concat([tgt]),
          onesMask: op.onesMask * Math.pow(2, n),
          ctrlValMask: op.ctrlValMask,
          qubits: ctrls.concat([tgt])
        }
      ];
    }
    case "cu2x2": {
      const ctrls = shiftArr(op.ctrls);
      const tgt = shiftQ(op.tgt);
      return [
        op,
        {
          kind: "cu2x2",
          ctrls,
          tgt,
          allQubits: ctrls.concat([tgt]),
          onesMask: op.onesMask * Math.pow(2, n),
          ctrlValMask: op.ctrlValMask,
          qubits: ctrls.concat([tgt]),
          mat: conjugateFlatMatrix(op.mat)
        }
      ];
    }
    case "xx":
    case "yy":
    case "zz":
      return [
        op,
        { ...op, q0: shiftQ(op.q0), q1: shiftQ(op.q1), qubits: [shiftQ(op.q0), shiftQ(op.q1)], s: -op.s }
      ];
    case "sub0110":
      return [
        op,
        {
          kind: "sub0110",
          q0: shiftQ(op.q0),
          q1: shiftQ(op.q1),
          qubits: [shiftQ(op.q0), shiftQ(op.q1)],
          mat: conjugateFlatMatrix(op.mat)
        }
      ];
    case "diagn":
      return [
        op,
        {
          kind: "diagn",
          qubits: shiftArr(op.qubits),
          diag: conjugateFlatMatrix(op.diag)
        }
      ];
    case "matn":
      return [
        op,
        {
          kind: "matn",
          qubits: shiftArr(op.qubits),
          mat: conjugateFlatMatrix(op.mat)
        }
      ];
    default:
      throw new ValidationError(`Unsupported unitary op "${op.kind}" in density matrix lowering.`);
  }
}

/**
 * Reset logical qubit `q` in-place to |0><0| via deterministic partial trace + projection:
 *   rho'_{00} = rho_{00} + rho_{11},  rho'_{01} = rho'_{10} = rho'_{11} = 0.
 * Executes in one O(4^n) pass without branching.
 */
export function applyDMResetQubit(view, n, q) {
  const qR = q;
  const qC = q + n;
  const mR = 1 << qR;
  const mC = 1 << qC;
  const subCount = 1 << (2 * n - 2);

  for (let k = 0; k < subCount; k++) {
    // qR < qC always, so insert bit at qR first then qC
    const lowR = k & (mR - 1);
    const step1 = ((k ^ lowR) << 1) | lowR;
    const lowC = step1 & (mC - 1);
    const base = ((step1 ^ lowC) << 1) | lowC;

    const p00 = base * 2;
    const p01 = (base | mC) * 2;
    const p10 = (base | mR) * 2;
    const p11 = (base | mR | mC) * 2;

    view[p00] += view[p11];
    view[p00 + 1] += view[p11 + 1];
    view[p01] = 0; view[p01 + 1] = 0;
    view[p10] = 0; view[p10 + 1] = 0;
    view[p11] = 0; view[p11 + 1] = 0;
  }
}

/**
 * Specialized 1-qubit depolarizing noise kernel in O(4^n) with 0 matrix lookups.
 */
export function applyDMDepolarize1Q(view, n, q, p) {
  const kDiag = 1 - p * 0.5;
  const kCross = p * 0.5;
  const kOff = 1 - p;
  const qR = q;
  const qC = q + n;
  const mR = 1 << qR;
  const mC = 1 << qC;
  const subCount = 1 << (2 * n - 2);

  for (let k = 0; k < subCount; k++) {
    const lowR = k & (mR - 1);
    const step1 = ((k ^ lowR) << 1) | lowR;
    const lowC = step1 & (mC - 1);
    const base = ((step1 ^ lowC) << 1) | lowC;

    const p00 = base * 2;
    const p01 = (base | mC) * 2;
    const p10 = (base | mR) * 2;
    const p11 = (base | mR | mC) * 2;

    const r00 = view[p00], i00 = view[p00 + 1];
    const r11 = view[p11], i11 = view[p11 + 1];

    view[p00] = kDiag * r00 + kCross * r11;
    view[p00 + 1] = kDiag * i00 + kCross * i11;
    view[p11] = kDiag * r11 + kCross * r00;
    view[p11 + 1] = kDiag * i11 + kCross * i00;
    view[p01] *= kOff;
    view[p01 + 1] *= kOff;
    view[p10] *= kOff;
    view[p10 + 1] *= kOff;
  }
}

/**
 * Compute 4-bit sorted insertion base index for 4 distinct qubits [s0 < s1 < s2 < s3].
 */
function insert4Bits(k, m0, m1, m2, m3) {
  let lo = k & (m0 - 1);
  let x = ((k ^ lo) << 1) | lo;
  lo = x & (m1 - 1);
  x = ((x ^ lo) << 1) | lo;
  lo = x & (m2 - 1);
  x = ((x ^ lo) << 1) | lo;
  lo = x & (m3 - 1);
  return ((x ^ lo) << 1) | lo;
}

/**
 * Specialized 2-qubit depolarizing noise kernel in O(4^n) with 0 matrix lookups:
 *   rho'_ii = (1 - p) * rho_ii + (p / 4) * (rho_00 + rho_11 + rho_22 + rho_33)
 *   rho'_ij = (1 - p) * rho_ij  for i != j.
 */
export function applyDMDepolarize2Q(view, n, q0, q1, p) {
  const kDiag = 1 - p;
  const kOffDiag = 0.25 * p;
  const qC0 = q0 + n;
  const qC1 = q1 + n;
  const sorted = [q0, q1, qC0, qC1].sort((a, b) => a - b);
  const sm0 = 1 << sorted[0], sm1 = 1 << sorted[1], sm2 = 1 << sorted[2], sm3 = 1 << sorted[3];
  const mR0 = 1 << q0, mR1 = 1 << q1, mC0 = 1 << qC0, mC1 = 1 << qC1;
  const subCount = 1 << (2 * n - 4);

  for (let k = 0; k < subCount; k++) {
    const base = insert4Bits(k, sm0, sm1, sm2, sm3);
    const d0 = base * 2;
    const d1 = (base | mR0 | mC0) * 2;
    const d2 = (base | mR1 | mC1) * 2;
    const d3 = (base | mR0 | mR1 | mC0 | mC1) * 2;

    const sumR = view[d0] + view[d1] + view[d2] + view[d3];
    const sumI = view[d0 + 1] + view[d1 + 1] + view[d2 + 1] + view[d3 + 1];
    const addR = kOffDiag * sumR;
    const addI = kOffDiag * sumI;

    // Update all 16 entries (diagonals get +add, off-diagonals just *kDiag)
    for (let rMask = 0; rMask < 4; rMask++) {
      const rOff = (rMask & 1 ? mR0 : 0) | (rMask & 2 ? mR1 : 0);
      for (let cMask = 0; cMask < 4; cMask++) {
        const cOff = (cMask & 1 ? mC0 : 0) | (cMask & 2 ? mC1 : 0);
        const idx = (base | rOff | cOff) * 2;
        if (rMask === cMask) {
          view[idx] = kDiag * view[idx] + addR;
          view[idx + 1] = kDiag * view[idx + 1] + addI;
        } else {
          view[idx] *= kDiag;
          view[idx + 1] *= kDiag;
        }
      }
    }
  }
}

/**
 * Fused single-pass CNOT (row + col) + optional 2-qubit depolarizing noise on DM.
 */
export function applyDMCXDepol2Q(view, n, ctrl, tgt, p) {
  const kDiag = 1 - p;
  const kOffDiag = 0.25 * p;
  const ctrlC = ctrl + n;
  const tgtC = tgt + n;
  const sorted = [ctrl, tgt, ctrlC, tgtC].sort((a, b) => a - b);
  const sm0 = 1 << sorted[0], sm1 = 1 << sorted[1], sm2 = 1 << sorted[2], sm3 = 1 << sorted[3];
  const mCR = 1 << ctrl, mTR = 1 << tgt, mCC = 1 << ctrlC, mTC = 1 << tgtC;
  const subCount = 1 << (2 * n - 4);
  const hasNoise = p !== 0;

  for (let k = 0; k < subCount; k++) {
    const base = insert4Bits(k, sm0, sm1, sm2, sm3);
    // Swap (ctrl=1, tgt=0) <-> (ctrl=1, tgt=1) on rows:
    // For each col state (c0, c1) in {00, 01, 10, 11}, swap row indices (mCR) <-> (mCR|mTR)
    // Then for each row state (r0, r1), swap col indices (mCC) <-> (mCC|mTC)
    const cMasks = [0, mCC, mTC, mCC | mTC];
    for (let i = 0; i < 4; i++) {
      const a = (base | mCR | cMasks[i]) * 2;
      const b = (base | mCR | mTR | cMasks[i]) * 2;
      const tr = view[a], ti = view[a + 1];
      view[a] = view[b]; view[a + 1] = view[b + 1];
      view[b] = tr; view[b + 1] = ti;
    }
    const rMasks = [0, mCR, mTR, mCR | mTR];
    for (let i = 0; i < 4; i++) {
      const a = (base | rMasks[i] | mCC) * 2;
      const b = (base | rMasks[i] | mCC | mTC) * 2;
      const tr = view[a], ti = view[a + 1];
      view[a] = view[b]; view[a + 1] = view[b + 1];
      view[b] = tr; view[b + 1] = ti;
    }
    if (hasNoise) {
      const d0 = base * 2;
      const d1 = (base | mCR | mCC) * 2;
      const d2 = (base | mTR | mTC) * 2;
      const d3 = (base | mCR | mTR | mCC | mTC) * 2;
      const addR = kOffDiag * (view[d0] + view[d1] + view[d2] + view[d3]);
      const addI = kOffDiag * (view[d0 + 1] + view[d1 + 1] + view[d2 + 1] + view[d3 + 1]);
      for (let rMask = 0; rMask < 4; rMask++) {
        const rOff = (rMask & 1 ? mCR : 0) | (rMask & 2 ? mTR : 0);
        for (let cMask = 0; cMask < 4; cMask++) {
          const cOff = (cMask & 1 ? mCC : 0) | (cMask & 2 ? mTC : 0);
          const idx = (base | rOff | cOff) * 2;
          if (rMask === cMask) {
            view[idx] = kDiag * view[idx] + addR;
            view[idx + 1] = kDiag * view[idx + 1] + addI;
          } else {
            view[idx] *= kDiag;
            view[idx + 1] *= kDiag;
          }
        }
      }
    }
  }
}

/**
 * Single-pass controlled-phase conjugation on DM:
 *   rho'_{r,c} = e^{+i*lam} rho_{r,c} if (r0&r1)==1 & (c0&c1)==0,
 *   rho'_{r,c} = e^{-i*lam} rho_{r,c} if (r0&r1)==0 & (c0&c1)==1,
 *   10 of 16 block entries are untouched.
 */
export function applyDMCP2Q(view, n, q0, q1, cosL, sinL) {
  const qC0 = q0 + n;
  const qC1 = q1 + n;
  const sorted = [q0, q1, qC0, qC1].sort((a, b) => a - b);
  const sm0 = 1 << sorted[0], sm1 = 1 << sorted[1], sm2 = 1 << sorted[2], sm3 = 1 << sorted[3];
  const mR0 = 1 << q0, mR1 = 1 << q1, mC0 = 1 << qC0, mC1 = 1 << qC1;
  const mR11 = mR0 | mR1;
  const mC11 = mC0 | mC1;
  const subCount = 1 << (2 * n - 4);
  const cOffs = [0, mC0, mC1];
  const rOffs = [0, mR0, mR1];

  for (let k = 0; k < subCount; k++) {
    const base = insert4Bits(k, sm0, sm1, sm2, sm3);
    for (let i = 0; i < 3; i++) {
      const pPos = (base | mR11 | cOffs[i]) * 2;
      const ar = view[pPos], ai = view[pPos + 1];
      view[pPos] = ar * cosL - ai * sinL;
      view[pPos + 1] = ar * sinL + ai * cosL;

      const pNeg = (base | rOffs[i] | mC11) * 2;
      const br = view[pNeg], bi = view[pNeg + 1];
      view[pNeg] = br * cosL + bi * sinL;
      view[pNeg + 1] = -br * sinL + bi * cosL;
    }
  }
}

/**
 * Single-pass SWAP(q0, q1) conjugation on DM (swaps row bits q0<->q1 and col bits q0+n<->q1+n).
 */
export function applyDMSwap2Q(view, n, q0, q1) {
  const qC0 = q0 + n;
  const qC1 = q1 + n;
  const sorted = [q0, q1, qC0, qC1].sort((a, b) => a - b);
  const sm0 = 1 << sorted[0], sm1 = 1 << sorted[1], sm2 = 1 << sorted[2], sm3 = 1 << sorted[3];
  const mR0 = 1 << q0, mR1 = 1 << q1, mC0 = 1 << qC0, mC1 = 1 << qC1;
  const subCount = 1 << (2 * n - 4);
  const cMasks = [0, mC0, mC1, mC0 | mC1];
  const rMasks = [0, mR0, mR1, mR0 | mR1];

  for (let k = 0; k < subCount; k++) {
    const base = insert4Bits(k, sm0, sm1, sm2, sm3);
    for (let i = 0; i < 4; i++) {
      const a = (base | mR0 | cMasks[i]) * 2;
      const b = (base | mR1 | cMasks[i]) * 2;
      const tr = view[a], ti = view[a + 1];
      view[a] = view[b]; view[a + 1] = view[b + 1];
      view[b] = tr; view[b + 1] = ti;
    }
    for (let i = 0; i < 4; i++) {
      const a = (base | rMasks[i] | mC0) * 2;
      const b = (base | rMasks[i] | mC1) * 2;
      const tr = view[a], ti = view[a + 1];
      view[a] = view[b]; view[a + 1] = view[b + 1];
      view[b] = tr; view[b + 1] = ti;
    }
  }
}

/**
 * Single-pass fused [optional 4x4 superop on ctrl] x [optional 4x4 superop on tgt] -> CX -> [optional depol2q(p)].
 */
export function applyDMFusedCX2Q(view, n, ctrl, tgt, sC, sT, p = 0) {
  const ctrlC = ctrl + n;
  const tgtC = tgt + n;
  const sorted = [ctrl, tgt, ctrlC, tgtC].sort((a, b) => a - b);
  const sm0 = 1 << sorted[0], sm1 = 1 << sorted[1], sm2 = 1 << sorted[2], sm3 = 1 << sorted[3];
  const mCR = 1 << ctrl, mTR = 1 << tgt, mCC = 1 << ctrlC, mTC = 1 << tgtC;
  const masks = [0, mCR, mTR, mCR | mTR, mCC, mCC | mCR, mCC | mTR, mCC | mCR | mTR,
    mTC, mTC | mCR, mTC | mTR, mTC | mCR | mTR, mTC | mCC, mTC | mCC | mCR, mTC | mCC | mTR, mTC | mCC | mCR | mTR];
  const subCount = 1 << (2 * n - 4);
  const bufRe = new Float64Array(16);
  const bufIm = new Float64Array(16);
  const tmpRe = new Float64Array(4);
  const tmpIm = new Float64Array(4);
  const kDiag = 1 - p;
  const kOffDiag = 0.25 * p;

  for (let k = 0; k < subCount; k++) {
    const base = insert4Bits(k, sm0, sm1, sm2, sm3);
    for (let i = 0; i < 16; i++) {
      const idx = (base | masks[i]) * 2;
      bufRe[i] = view[idx];
      bufIm[i] = view[idx + 1];
    }
    if (sC) {
      for (const b1 of [0, 2, 8, 10]) {
        const idx4 = [b1, b1 | 1, b1 | 4, b1 | 5];
        for (let r = 0; r < 4; r++) {
          let ar = 0, ai = 0;
          for (let c = 0; c < 4; c++) {
            const mOff = (r * 4 + c) * 2;
            const mr = sC[mOff], mi = sC[mOff + 1];
            const vr = bufRe[idx4[c]], vi = bufIm[idx4[c]];
            ar += mr * vr - mi * vi;
            ai += mr * vi + mi * vr;
          }
          tmpRe[r] = ar; tmpIm[r] = ai;
        }
        for (let r = 0; r < 4; r++) { bufRe[idx4[r]] = tmpRe[r]; bufIm[idx4[r]] = tmpIm[r]; }
      }
    }
    if (sT) {
      for (const b0 of [0, 1, 4, 5]) {
        const idx4 = [b0, b0 | 2, b0 | 8, b0 | 10];
        for (let r = 0; r < 4; r++) {
          let ar = 0, ai = 0;
          for (let c = 0; c < 4; c++) {
            const mOff = (r * 4 + c) * 2;
            const mr = sT[mOff], mi = sT[mOff + 1];
            const vr = bufRe[idx4[c]], vi = bufIm[idx4[c]];
            ar += mr * vr - mi * vi;
            ai += mr * vi + mi * vr;
          }
          tmpRe[r] = ar; tmpIm[r] = ai;
        }
        for (let r = 0; r < 4; r++) { bufRe[idx4[r]] = tmpRe[r]; bufIm[idx4[r]] = tmpIm[r]; }
      }
    }
    // CX on rows (r0=1 -> flip r1=bit1) & cols (c0=1 -> flip c1=bit3)
    for (const i of [1, 5, 9, 13]) {
      const j = i ^ 2;
      const tr = bufRe[i], ti = bufIm[i]; bufRe[i] = bufRe[j]; bufIm[i] = bufIm[j]; bufRe[j] = tr; bufIm[j] = ti;
    }
    for (const i of [4, 5, 6, 7]) {
      const j = i ^ 8;
      const tr = bufRe[i], ti = bufIm[i]; bufRe[i] = bufRe[j]; bufIm[i] = bufIm[j]; bufRe[j] = tr; bufIm[j] = ti;
    }
    if (p !== 0) {
      const addR = kOffDiag * (bufRe[0] + bufRe[5] + bufRe[10] + bufRe[15]);
      const addI = kOffDiag * (bufIm[0] + bufIm[5] + bufIm[10] + bufIm[15]);
      for (let i = 0; i < 16; i++) {
        bufRe[i] *= kDiag;
        bufIm[i] *= kDiag;
      }
      for (const d of [0, 5, 10, 15]) {
        bufRe[d] += addR;
        bufIm[d] += addI;
      }
    }
    for (let i = 0; i < 16; i++) {
      const idx = (base | masks[i]) * 2;
      view[idx] = bufRe[i];
      view[idx + 1] = bufIm[i];
    }
  }
}

/**
 * Projective single-shot measurement collapse on logical qubit `q` onto `outcome` (0 | 1),
 * renormalizing by `1 / probOutcome` in a single O(4^n) pass.
 */
export function applyDMProjectiveMeasure(view, n, q, outcome, probOutcome) {
  if (probOutcome <= 0) {
    throw new NumericalValidationError(`Cannot collapse onto zero-probability outcome ${outcome}.`);
  }
  const invP = 1 / probOutcome;
  const qR = q;
  const qC = q + n;
  const mR = 1 << qR;
  const mC = 1 << qC;
  const subCount = 1 << (2 * n - 2);

  for (let k = 0; k < subCount; k++) {
    const lowR = k & (mR - 1);
    const step1 = ((k ^ lowR) << 1) | lowR;
    const lowC = step1 & (mC - 1);
    const base = ((step1 ^ lowC) << 1) | lowC;

    const p00 = base * 2;
    const p01 = (base | mC) * 2;
    const p10 = (base | mR) * 2;
    const p11 = (base | mR | mC) * 2;

    if (outcome === 0) {
      view[p00] *= invP;
      view[p00 + 1] *= invP;
      view[p11] = 0; view[p11 + 1] = 0;
    } else {
      view[p11] *= invP;
      view[p11 + 1] *= invP;
      view[p00] = 0; view[p00 + 1] = 0;
    }
    view[p01] = 0; view[p01 + 1] = 0;
    view[p10] = 0; view[p10 + 1] = 0;
  }
}

/**
 * Non-selective dephasing measurement channel: rho -> |0><0| rho |0><0| + |1><1| rho |1><1|.
 */
export function applyDMNonSelectiveMeasure(view, n, q) {
  const qR = q;
  const qC = q + n;
  const mR = 1 << qR;
  const mC = 1 << qC;
  const subCount = 1 << (2 * n - 2);

  for (let k = 0; k < subCount; k++) {
    const lowR = k & (mR - 1);
    const step1 = ((k ^ lowR) << 1) | lowR;
    const lowC = step1 & (mC - 1);
    const base = ((step1 ^ lowC) << 1) | lowC;

    const p01 = (base | mC) * 2;
    const p10 = (base | mR) * 2;
    view[p01] = 0; view[p01 + 1] = 0;
    view[p10] = 0; view[p10 + 1] = 0;
  }
}

/**
 * Single-pass O(4^n) fused 1-qubit unitary rho <- U rho U^dagger in registers.
 */
export function applyDMUnitary1Q(view, n, q, m) {
  const u00r = m[0], u00i = m[1], u01r = m[2], u01i = m[3];
  const u10r = m[4], u10i = m[5], u11r = m[6], u11i = m[7];

  const qR = q;
  const qC = q + n;
  const mR = 1 << qR;
  const mC = 1 << qC;
  const subCount = 1 << (2 * n - 2);

  for (let k = 0; k < subCount; k++) {
    const lowR = k & (mR - 1);
    const step1 = ((k ^ lowR) << 1) | lowR;
    const lowC = step1 & (mC - 1);
    const base = ((step1 ^ lowC) << 1) | lowC;

    const p00 = base * 2;
    const p01 = (base | mC) * 2;
    const p10 = (base | mR) * 2;
    const p11 = (base | mR | mC) * 2;

    const r00 = view[p00], i00 = view[p00 + 1];
    const r01 = view[p01], i01 = view[p01 + 1];
    const r10 = view[p10], i10 = view[p10 + 1];
    const r11 = view[p11], i11 = view[p11 + 1];

    // Step 1: T = U * R
    const t00r = (u00r * r00 - u00i * i00) + (u01r * r10 - u01i * i10);
    const t00i = (u00r * i00 + u00i * r00) + (u01r * i10 + u01i * r10);
    const t01r = (u00r * r01 - u00i * i01) + (u01r * r11 - u01i * i11);
    const t01i = (u00r * i01 + u00i * r01) + (u01r * i11 + u01i * r11);
    const t10r = (u10r * r00 - u10i * i00) + (u11r * r10 - u11i * i10);
    const t10i = (u10r * i00 + u10i * r00) + (u11r * i10 + u11i * r10);
    const t11r = (u10r * r01 - u10i * i01) + (u11r * r11 - u11i * i11);
    const t11i = (u10r * i01 + u10i * r01) + (u11r * i11 + u11i * r11);

    // Step 2: R' = T * U^dagger (U^dagger_{ab} = conj(U_{ba}))
    view[p00]     = (t00r * u00r + t00i * u00i) + (t01r * u01r + t01i * u01i);
    view[p00 + 1] = (t00i * u00r - t00r * u00i) + (t01i * u01r - t01r * u01i);
    view[p01]     = (t00r * u10r + t00i * u10i) + (t01r * u11r + t01i * u11i);
    view[p01 + 1] = (t00i * u10r - t00r * u10i) + (t01i * u11r - t01r * u11i);
    view[p10]     = (t10r * u00r + t10i * u00i) + (t11r * u01r + t11i * u01i);
    view[p10 + 1] = (t10i * u00r - t10r * u00i) + (t11i * u01r - t11r * u01i);
    view[p11]     = (t10r * u10r + t10i * u10i) + (t11r * u11r + t11i * u11i);
    view[p11 + 1] = (t10i * u10r - t10r * u10i) + (t11i * u11r - t11r * u11i);
  }
}

/**
 * Compute per-qubit marginal probabilities P(q_w = 1) in O(2^n) by reading only the main diagonal.
 */
export function computeDMDiagonalProbabilities(view, n, reverseBitOrder = false) {
  const N = 1 << n;
  const diagStep = N + 1;
  const probs = new Float64Array(n);

  for (let i = 0; i < N; i++) {
    const p = view[(i * diagStep) * 2];
    if (p <= 0) continue;
    let bits = i;
    while (bits) {
      const lsb = bits & -bits;
      const bitPos = 31 - Math.clz32(lsb);
      const wire = reverseBitOrder ? (n - 1) - bitPos : bitPos;
      probs[wire] += p;
      bits ^= lsb;
    }
  }

  const out = new Array(n);
  for (let w = 0; w < n; w++) out[w] = roundFloat(probs[w], 14);
  return out;
}

/**
 * Sample one basis index from the density matrix diagonal in O(2^n).
 */
export function sampleDMOutcomeIndex(view, n, rng = Math.random) {
  const N = 1 << n;
  const diagStep = N + 1;
  const target = rng();
  let cdf = 0;
  let lastValid = -1;
  let maxP = -1;
  let maxIdx = 0;

  for (let i = 0; i < N; i++) {
    const p = view[(i * diagStep) * 2];
    if (!Number.isFinite(p)) {
      throw new NumericalValidationError(`Non-finite diagonal probability at index ${i}.`);
    }
    if (p <= 1e-26) continue;
    lastValid = i;
    if (p > maxP) { maxP = p; maxIdx = i; }
    cdf += p;
    if (target < cdf) return i;
  }

  if (lastValid < 0) {
    throw new NumericalValidationError("Cannot sample from zero-trace density matrix.");
  }
  return target >= cdf ? lastValid : maxIdx;
}

/**
 * Single-pass O(2^n + shots log shots) multishot histogram from density matrix diagonal.
 */
export function sampleDMMultishotHistogram(view, n, shots, rng = Math.random) {
  const N = 1 << n;
  const diagStep = N + 1;
  const draws = new Float64Array(shots);
  for (let s = 0; s < shots; s++) draws[s] = rng();
  draws.sort();

  const counts = Object.create(null);
  let cdf = 0;
  let sPtr = 0;
  let lastNonZero = 0;

  for (let i = 0; i < N && sPtr < shots; i++) {
    const p = view[(i * diagStep) * 2];
    if (p <= 1e-26) continue;
    lastNonZero = i;
    cdf += p;
    if (draws[sPtr] < cdf) {
      let c = 0;
      while (sPtr < shots && draws[sPtr] < cdf) {
        c++;
        sPtr++;
      }
      const key = i.toString(2).padStart(n, "0");
      counts[key] = (counts[key] || 0) + c;
    }
  }

  if (sPtr < shots) {
    if (cdf <= 0) throw new NumericalValidationError("Cannot sample from zero-trace density matrix.");
    const key = lastNonZero.toString(2).padStart(n, "0");
    counts[key] = (counts[key] || 0) + (shots - sPtr);
  }

  return counts;
}

/**
 * Compute Tr(rho) in O(2^n).
 */
export function computeDMTrace(view, n) {
  const N = 1 << n;
  const diagStep = N + 1;
  let tr = 0;
  for (let i = 0; i < N; i++) {
    tr += view[(i * diagStep) * 2];
  }
  return tr;
}

/**
 * Compute purity Tr(rho^2) = sum_{r,c} |rho_{rc}|^2 in O(4^n).
 */
export function computeDMPurity(view, n) {
  const len = Math.pow(2, 2 * n) * 2;
  let acc = 0;
  for (let i = 0; i < len; i += 2) {
    const r = view[i];
    const im = view[i + 1];
    acc += r * r + im * im;
  }
  return acc;
}

/**
 * Compute 2x2 reduced density matrix for a single logical qubit in O(2^{n-1})!
 * Sums rho_{r,c} over matching environment bits r_env == c_env.
 */
export function partialTraceDM1Q(view, n, qubit, reverseBitOrder = false) {
  const qPos = reverseBitOrder ? (n - 1) - qubit : qubit;
  const qMask = 1 << qPos;
  const colShift = n;
  const strideC = 1 << (qPos + colShift);
  const envCount = 1 << (n - 1);

  let rho00 = 0;
  let rho11 = 0;
  let rho01r = 0;
  let rho01i = 0;

  for (let env = 0; env < envCount; env++) {
    const low = env & (qMask - 1);
    const r0 = ((env ^ low) << 1) | low;
    const base = r0 | (r0 << colShift);

    rho00 += view[base * 2];
    rho11 += view[(base | qMask | strideC) * 2];
    const p01 = (base | strideC) * 2;
    rho01r += view[p01];
    rho01i += view[p01 + 1];
  }

  return [
    [new ComplexValue(rho00, 0), new ComplexValue(rho01r, rho01i)],
    [new ComplexValue(rho01r, -rho01i), new ComplexValue(rho11, 0)]
  ];
}

/**
 * Compute Bloch sphere vectors for all n qubits in O(n * 2^{n-1}) from the density matrix.
 */
export function computeDMBlochAngles(view, n, reverseBitOrder = false) {
  const result = new Array(n);
  for (let wire = 0; wire < n; wire++) {
    const tr = partialTraceDM1Q(view, n, wire, reverseBitOrder);
    const x = 2 * tr[0][1].re;
    const y = -2 * tr[0][1].im;
    const z = tr[0][0].re - tr[1][1].re;
    const radius = Math.sqrt(x * x + y * y + z * z);
    const isMixed = radius < 1e-14;
    const theta = isMixed ? 0 : Math.max(0, Math.PI / 2 - Math.atan2(z, Math.sqrt(y * y + x * x)));
    const phi = isMixed ? 0 : Math.atan2(y, x);
    result[wire] = {
      theta: roundFloat(theta, 12),
      phi: roundFloat(phi, 12),
      thetaDeg: roundFloat(theta * (180 / Math.PI), 7),
      phiDeg: roundFloat(phi * (180 / Math.PI), 7),
      radius: roundFloat(radius, 7),
      x: roundFloat(x, 12),
      y: roundFloat(y, 12),
      z: roundFloat(z, 12)
    };
  }
  return result;
}

/**
 * Extract top-K basis state probabilities from the density matrix diagonal in O(2^n log K).
 */
export function computeDMTopStates(view, n, limit = 1024, reverseBitOrder = false) {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new ValidationError(`Invalid topStates limit: ${limit}. Expected positive integer.`);
  }
  const N = 1 << n;
  const diagStep = N + 1;
  const K = Math.min(limit, N);
  const heapP = new Float64Array(K);
  const heapIdx = new Int32Array(K);
  let heapLen = 0;

  const siftUp = (pos) => {
    const p = heapP[pos];
    const idx = heapIdx[pos];
    while (pos > 0) {
      const parent = (pos - 1) >> 1;
      if (heapP[parent] <= p) break;
      heapP[pos] = heapP[parent];
      heapIdx[pos] = heapIdx[parent];
      pos = parent;
    }
    heapP[pos] = p;
    heapIdx[pos] = idx;
  };

  const siftDown = (pos) => {
    const p = heapP[pos];
    const idx = heapIdx[pos];
    const half = heapLen >> 1;
    while (pos < half) {
      let child = (pos << 1) + 1;
      const right = child + 1;
      if (right < heapLen && heapP[right] < heapP[child]) child = right;
      if (p <= heapP[child]) break;
      heapP[pos] = heapP[child];
      heapIdx[pos] = heapIdx[child];
      pos = child;
    }
    heapP[pos] = p;
    heapIdx[pos] = idx;
  };

  const revMask = (idx) => {
    let out = 0;
    for (let b = 0; b < n; b++) {
      if (idx & (1 << b)) out |= (1 << (n - 1 - b));
    }
    return out;
  };

  for (let i = 0; i < N; i++) {
    const p = view[(i * diagStep) * 2];
    if (p <= 0) continue;
    if (heapLen < K) {
      heapP[heapLen] = p;
      heapIdx[heapLen] = i;
      siftUp(heapLen++);
    } else if (p > heapP[0]) {
      heapP[0] = p;
      heapIdx[0] = i;
      siftDown(0);
    }
  }

  const out = new Array(heapLen);
  for (let j = 0; j < heapLen; j++) {
    const rawIdx = heapIdx[j];
    const displayIdx = reverseBitOrder ? revMask(rawIdx) : rawIdx;
    const p = heapP[j];
    const ampMag = Math.sqrt(Math.max(0, p));
    out[j] = {
      index: displayIdx,
      indexBinStr: displayIdx.toString(2).padStart(n, "0"),
      re: roundFloat(ampMag, 14),
      im: 0,
      amplitude: new ComplexValue(roundFloat(ampMag, 14), 0),
      probability: p,
      chance: p * 100,
      phase: 0
    };
  }
  out.sort((a, b) => b.probability - a.probability || a.index - b.index);
  return out;
}
