/**
 * Complex number helpers and dense square matrix utilities.
 * Matrices in compatibility methods use 2D arrays of numbers or ComplexValue objects,
 * while internal kernels consume flat interleaved Float64Array buffers.
 */

import { ComplexValue, isComplexValue, toComplex, complexAdd, complexMul } from "./safe-expr.js";
import { ValidationError } from "../errors.js";

export function roundFloat(value, decimals = 14) {
  if (!decimals) return value;
  const factor = Math.pow(10, decimals);
  const rounded = Math.round((value + Number.EPSILON * (value >= 0 ? 1 : -1)) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function roundComplex(val, decimals = 14) {
  if (typeof val === "number") return roundFloat(val, decimals);
  const c = toComplex(val);
  return new ComplexValue(roundFloat(c.re, decimals), roundFloat(c.im, decimals));
}

export function formatFloat(f, options = {}) {
  let val = f;
  if (options.decimalPlaces) {
    val = roundFloat(val, options.decimalPlaces);
  }
  let s = options.fixedWidth ? val.toFixed(options.decimalPlaces || 14) : String(val);
  let plusChar = options.plusChar;
  if (options.fixedWidth && !plusChar) plusChar = " ";
  if (plusChar && val >= 0) s = plusChar + s;
  return s;
}

export function formatComplex2(re, im, options = {}) {
  const sre = formatFloat(re, options);
  const opt = { ...options, plusChar: "+" };
  const sim = formatFloat(im, opt);
  let output = sre + sim + (options.iotaChar || "i");
  if (options.complexInBraces) output = `(${output})`;
  return output;
}

export function multiplySquareMatrices(m1, m2) {
  const len = m1.length;
  const res = new Array(len);
  for (let r = 0; r < len; r++) {
    const row = new Array(len);
    for (let c = 0; c < len; c++) {
      let acc = 0;
      for (let k = 0; k < len; k++) {
        const a = m1[r][k];
        const b = m2[k][c];
        if (a && b) {
          const prod = complexMul(a, b);
          acc = acc ? complexAdd(acc, prod) : prod;
        }
      }
      row[c] = acc;
    }
    res[r] = row;
  }
  return res;
}

/**
 * Convert a 2D matrix of numbers / ComplexValues (MSB-first row-major as in QuantumCircuit)
 * into a flat interleaved Float64Array [re, im, re, im, ...] in row-major order.
 * @param {Array<Array<number|ComplexValue>>} M
 * @returns {Float64Array}
 */
export function matrix2DToFlat(M) {
  const dim = M.length;
  const out = new Float64Array(dim * dim * 2);
  for (let r = 0; r < dim; r++) {
    const row = M[r];
    if (!Array.isArray(row) || row.length !== dim) {
      throw new ValidationError(`Expected ${dim}x${dim} square matrix.`);
    }
    for (let c = 0; c < dim; c++) {
      const val = row[c];
      const off = (r * dim + c) * 2;
      if (typeof val === "number") {
        if (!Number.isFinite(val)) throw new ValidationError("Non-finite matrix entry.");
        out[off] = val;
        out[off + 1] = 0;
      } else if (isComplexValue(val)) {
        if (!Number.isFinite(val.re) || !Number.isFinite(val.im)) {
          throw new ValidationError("Non-finite complex matrix entry.");
        }
        out[off] = val.re;
        out[off + 1] = val.im;
      } else if (val === 0 || val === undefined || val === null) {
        out[off] = 0;
        out[off + 1] = 0;
      } else {
        throw new ValidationError(`Invalid matrix entry of type ${typeof val}.`);
      }
    }
  }
  return out;
}

/**
 * Permute qubit order of a 2^k x 2^k flat matrix from MSB-first (`wires[0]` = MSB)
 * to LSB-first (`wires[0]` = bit 0) or vice versa (involution for pure bit-reversal!).
 * @param {Float64Array} flat
 * @param {number} k
 * @returns {Float64Array}
 */
export function reverseMatrixQubits(flat, k) {
  if (k <= 1) return flat;
  const dim = 1 << k;
  const out = new Float64Array(dim * dim * 2);
  const rev = new Int32Array(dim);
  for (let i = 0; i < dim; i++) {
    let r = 0;
    for (let b = 0; b < k; b++) {
      if (i & (1 << b)) r |= (1 << (k - 1 - b));
    }
    rev[i] = r;
  }
  for (let r = 0; r < dim; r++) {
    const rr = rev[r];
    for (let c = 0; c < dim; c++) {
      const cc = rev[c];
      const src = (r * dim + c) * 2;
      const dst = (rr * dim + cc) * 2;
      out[dst] = flat[src];
      out[dst + 1] = flat[src + 1];
    }
  }
  return out;
}

/**
 * Multiply two flat row-major interleaved 2^k x 2^k matrices: C = A * B.
 */
export function multiplyFlatMatrices(A, B, dim) {
  const C = new Float64Array(dim * dim * 2);
  for (let r = 0; r < dim; r++) {
    const rOff = r * dim;
    for (let k = 0; k < dim; k++) {
      const aOff = (rOff + k) * 2;
      const ar = A[aOff];
      const ai = A[aOff + 1];
      if (ar === 0 && ai === 0) continue;
      const kOff = k * dim;
      for (let c = 0; c < dim; c++) {
        const bOff = (kOff + c) * 2;
        const br = B[bOff];
        const bi = B[bOff + 1];
        const cOff = (rOff + c) * 2;
        C[cOff] += ar * br - ai * bi;
        C[cOff + 1] += ar * bi + ai * br;
      }
    }
  }
  return C;
}

export function isIdentityMatrix(m, precision = 12) {
  const tol = Math.pow(10, -precision);
  for (let r = 0; r < m.length; r++) {
    for (let c = 0; c < m[r].length; c++) {
      const v = toComplex(m[r][c]);
      const target = r === c ? 1 : 0;
      if (Math.abs(v.re - target) > tol || Math.abs(v.im) > tol) {
        return false;
      }
    }
  }
  return true;
}

export function isUnitaryMatrix(U, precision = 12) {
  if (!Array.isArray(U) || U.length === 0) return false;
  const n = U.length;
  const tol = Math.pow(10, -precision);
  for (let i = 0; i < n; i++) {
    if (!Array.isArray(U[i]) || U[i].length !== n) return false;
  }
  // Check U * U^\dagger == I directly without allocating conjugate transpose matrix
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      let sumRe = 0;
      let sumIm = 0;
      for (let k = 0; k < n; k++) {
        const a = toComplex(U[r][k]);
        const b = toComplex(U[c][k]);
        // a * conj(b)
        sumRe += a.re * b.re + a.im * b.im;
        sumIm += a.im * b.re - a.re * b.im;
      }
      const target = r === c ? 1 : 0;
      if (Math.abs(sumRe - target) > tol || Math.abs(sumIm) > tol) {
        return false;
      }
    }
  }
  return true;
}

export function isHermitianMatrix(H, precision = 12) {
  if (!Array.isArray(H) || H.length === 0) return false;
  const n = H.length;
  const tol = Math.pow(10, -precision);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const a = toComplex(H[r][c]);
      const b = toComplex(H[c][r]);
      if (Math.abs(a.re - b.re) > tol || Math.abs(a.im + b.im) > tol) {
        return false;
      }
    }
  }
  return true;
}

export function matrixDiff(m1, m2) {
  let diff = 0;
  for (let r = 0; r < m1.length; r++) {
    for (let c = 0; c < m1[r].length; c++) {
      const a = toComplex(m1[r][c] || 0);
      const b = toComplex(m2[r][c] || 0);
      diff += Math.hypot(a.re - b.re, a.im - b.im);
    }
  }
  return diff;
}

export function eulerAnglesZYZ(U) {
  const u00 = toComplex(U[0][0]);
  const u01 = toComplex(U[0][1]);
  const u10 = toComplex(U[1][0]);
  const u11 = toComplex(U[1][1]);
  // det = u00*u11 - u01*u10
  const det = new ComplexValue(
    (u00.re * u11.re - u00.im * u11.im) - (u01.re * u10.re - u01.im * u10.im),
    (u00.re * u11.im + u00.im * u11.re) - (u01.re * u10.im + u01.im * u10.re)
  );
  const detMag = det.abs();
  const detArg = det.arg();
  const scale = detMag > 0 ? 1 / Math.sqrt(detMag) : 1;
  const phase = 0.5 * detArg;
  const cPhase = new ComplexValue(scale * Math.cos(-phase), scale * Math.sin(-phase));
  const s00 = complexMul(cPhase, u00);
  const s10 = complexMul(cPhase, u10);
  const s11 = complexMul(cPhase, u11);
  const theta = 2 * Math.atan2(s10.abs(), s00.abs());
  const phiPlusLam = s11.arg();
  const phiMinusLam = s10.arg();
  return {
    theta,
    phi: phiPlusLam + phiMinusLam,
    lambda: phiPlusLam - phiMinusLam,
    phase
  };
}
