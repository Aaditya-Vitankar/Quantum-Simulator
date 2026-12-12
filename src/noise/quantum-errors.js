/**
 * Quantum Noise Channels & CPTP Validation Engine.
 * Supports Kraus operators, Choi-matrix eigendecomposition, Superoperator S = sum(K* x K),
 * and canonical Qiskit Aer-compatible error constructors.
 */

import { ComplexValue, evalMathString, isComplexValue } from "../math/safe-expr.js";
import { NumericalValidationError, ValidationError } from "../errors.js";

function parseCell(c) {
  if (typeof c === "number") return [c, 0];
  if (isComplexValue(c)) return [c.re, c.im];
  if (Array.isArray(c) && c.length === 2) return [Number(c[0]), Number(c[1])];
  if (typeof c === "string") {
    const v = evalMathString(c);
    return typeof v === "number" ? [v, 0] : [v.re, v.im];
  }
  throw new ValidationError("Invalid complex matrix element in quantum channel.");
}

function toFlatMatrix(mat, expectedDim) {
  if (mat instanceof Float64Array || mat instanceof Float32Array) {
    if (mat.length !== expectedDim * expectedDim * 2) {
      throw new ValidationError(`Expected flat matrix length ${expectedDim * expectedDim * 2}, got ${mat.length}.`);
    }
    return new Float64Array(mat);
  }
  if (!Array.isArray(mat) || mat.length !== expectedDim) {
    throw new ValidationError(`Expected ${expectedDim}x${expectedDim} matrix.`);
  }
  const out = new Float64Array(expectedDim * expectedDim * 2);
  for (let r = 0; r < expectedDim; r++) {
    if (!Array.isArray(mat[r]) || mat[r].length !== expectedDim) {
      throw new ValidationError(`Row ${r} must have length ${expectedDim}.`);
    }
    for (let c = 0; c < expectedDim; c++) {
      const [re, im] = parseCell(mat[r][c]);
      const idx = (r * expectedDim + c) * 2;
      out[idx] = re;
      out[idx + 1] = im;
    }
  }
  return out;
}

/**
 * Cyclic Jacobi eigensolver for d x d complex Hermitian matrices (flat interleaved row-major).
 * Maps d x d complex Hermitian H into 2d x 2d real symmetric [[A, -B], [B, A]] where H = A + iB,
 * producing exact orthonormal eigenvectors in zero-dependency JS.
 */
export function hermitianEigen(flatH, d) {
  const n2 = 2 * d;
  const M = new Float64Array(n2 * n2);
  const V = new Float64Array(n2 * n2);
  for (let i = 0; i < n2; i++) V[i * n2 + i] = 1;

  for (let r = 0; r < d; r++) {
    for (let c = 0; c < d; c++) {
      const a = flatH[(r * d + c) * 2];
      const b = flatH[(r * d + c) * 2 + 1];
      M[r * n2 + c] = a;
      M[(r + d) * n2 + (c + d)] = a;
      M[r * n2 + (c + d)] = -b;
      M[(r + d) * n2 + c] = b;
    }
  }

  const maxSweeps = 40;
  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let maxOff = 0;
    for (let p = 0; p < n2; p++) {
      for (let q = p + 1; q < n2; q++) {
        const mpq = M[p * n2 + q];
        if (Math.abs(mpq) > maxOff) maxOff = Math.abs(mpq);
      }
    }
    if (maxOff < 1e-14) break;

    for (let p = 0; p < n2; p++) {
      for (let q = p + 1; q < n2; q++) {
        const g = M[p * n2 + q];
        if (Math.abs(g) < 1e-15) continue;
        const mpp = M[p * n2 + p];
        const mqq = M[q * n2 + q];
        const tau = (mqq - mpp) / (2 * g);
        const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;

        M[p * n2 + p] = mpp - t * g;
        M[q * n2 + q] = mqq + t * g;
        M[p * n2 + q] = 0;
        M[q * n2 + p] = 0;

        for (let k = 0; k < n2; k++) {
          if (k === p || k === q) continue;
          const mkp = M[k * n2 + p];
          const mkq = M[k * n2 + q];
          M[k * n2 + p] = c * mkp - s * mkq;
          M[p * n2 + k] = M[k * n2 + p];
          M[k * n2 + q] = s * mkp + c * mkq;
          M[q * n2 + k] = M[k * n2 + q];
        }

        for (let k = 0; k < n2; k++) {
          const vkp = V[k * n2 + p];
          const vkq = V[k * n2 + q];
          V[k * n2 + p] = c * vkp - s * vkq;
          V[k * n2 + q] = s * vkp + c * vkq;
        }
      }
    }
  }

  // Pair duplicate eigenvalues from 2d real embedding -> pick d orthogonal complex eigenvectors
  const allPairs = [];
  for (let i = 0; i < n2; i++) {
    allPairs.push({ val: M[i * n2 + i], idx: i });
  }
  allPairs.sort((a, b) => b.val - a.val);

  const values = new Float64Array(d);
  const vectors = [];
  const chosen = [];

  for (const item of allPairs) {
    if (vectors.length >= d) break;
    const vec = new Float64Array(d * 2);
    for (let r = 0; r < d; r++) {
      vec[r * 2] = V[r * n2 + item.idx];
      vec[r * 2 + 1] = V[(r + d) * n2 + item.idx];
    }
    // Gram-Schmidt orthogonalize against previously chosen eigenvectors of same eigenspace
    for (const prev of chosen) {
      let dr = 0;
      let di = 0;
      for (let r = 0; r < d; r++) {
        const pr = prev[r * 2], pi = prev[r * 2 + 1];
        const vr = vec[r * 2], vi = vec[r * 2 + 1];
        dr += pr * vr + pi * vi;
        di += pr * vi - pi * vr;
      }
      for (let r = 0; r < d; r++) {
        const pr = prev[r * 2], pi = prev[r * 2 + 1];
        vec[r * 2] -= dr * pr - di * pi;
        vec[r * 2 + 1] -= dr * pi + di * pr;
      }
    }
    let norm = 0;
    for (let r = 0; r < d * 2; r++) norm += vec[r] * vec[r];
    if (norm < 1e-10) continue;
    const inv = 1 / Math.sqrt(norm);
    for (let r = 0; r < d * 2; r++) vec[r] *= inv;
    values[vectors.length] = item.val;
    vectors.push(vec);
    chosen.push(vec);
  }

  return { values, vectors };
}

/**
 * Compute superoperator S = sum_m (K_m^* x K_m) in doubled LSB layout [q0..qk-1, q0+n..qk-1+n].
 * Row index of S is (c' << k) | r', col index is (c << k) | r.
 * Input Kraus matrices use MSB convention `wires[0]` = MSB, so we reverse bit-order internally once.
 */
function krausToSuperopLSB(krausList, numQubits) {
  const dim = 1 << numQubits;
  const sDim = dim * dim;
  const S = new Float64Array(sDim * sDim * 2);

  // Bit-reversal map from LSB index [0..dim-1] to MSB matrix index
  const rev = new Int32Array(dim);
  for (let i = 0; i < dim; i++) {
    let r = 0;
    for (let b = 0; b < numQubits; b++) {
      if (i & (1 << b)) r |= (1 << (numQubits - 1 - b));
    }
    rev[i] = r;
  }

  for (const K of krausList) {
    for (let rp = 0; rp < dim; rp++) {
      const mrp = rev[rp];
      for (let cp = 0; cp < dim; cp++) {
        const mcp = rev[cp];
        const outRow = (cp << numQubits) | rp;
        for (let r = 0; r < dim; r++) {
          const mr = rev[r];
          const kIdx = (mrp * dim + mr) * 2;
          const kr = K[kIdx], ki = K[kIdx + 1];
          if (kr === 0 && ki === 0) continue;
          for (let c = 0; c < dim; c++) {
            const mc = rev[c];
            const kcIdx = (mcp * dim + mc) * 2;
            const kcr = K[kcIdx], kci = -K[kcIdx + 1]; // conj(K[cp, c])
            if (kcr === 0 && kci === 0) continue;
            const inCol = (c << numQubits) | r;
            const sOff = (outRow * sDim + inCol) * 2;
            S[sOff] += kr * kcr - ki * kci;
            S[sOff + 1] += kr * kci + ki * kcr;
          }
        }
      }
    }
  }
  return S;
}

/**
 * Validates CPTP completeness: sum_m K_m^dagger K_m == I.
 */
function validateCPTPKraus(krausList, dim, tol = 1e-9) {
  const sum = new Float64Array(dim * dim * 2);
  for (const K of krausList) {
    for (let r = 0; r < dim; r++) {
      for (let c = 0; c < dim; c++) {
        let accR = 0, accI = 0;
        for (let t = 0; t < dim; t++) {
          const aIdx = (t * dim + r) * 2; // conj(K[t, r])
          const bIdx = (t * dim + c) * 2; // K[t, c]
          const ar = K[aIdx], ai = -K[aIdx + 1];
          const br = K[bIdx], bi = K[bIdx + 1];
          accR += ar * br - ai * bi;
          accI += ar * bi + ai * br;
        }
        const outIdx = (r * dim + c) * 2;
        sum[outIdx] += accR;
        sum[outIdx + 1] += accI;
      }
    }
  }
  for (let r = 0; r < dim; r++) {
    for (let c = 0; c < dim; c++) {
      const idx = (r * dim + c) * 2;
      const target = r === c ? 1 : 0;
      const diff = Math.hypot(sum[idx] - target, sum[idx + 1]);
      if (diff > tol) {
        throw new NumericalValidationError(
          `Kraus operators are not trace-preserving (CPTP violation: max |sum(K^dagger K) - I| = ${diff.toExponential(2)}).`
        );
      }
    }
  }
}

export class QuantumError {
  /**
   * @param {Array<Array<Array<number|ComplexValue>>|Float64Array>} krausOps
   * @param {object} [meta]
   */
  constructor(krausOps, meta = {}) {
    if (!Array.isArray(krausOps) || krausOps.length === 0) {
      throw new ValidationError("QuantumError requires a non-empty array of Kraus operators.");
    }
    const first = krausOps[0];
    const dim = first instanceof Float64Array || first instanceof Float32Array
      ? Math.round(Math.sqrt(first.length / 2))
      : Array.isArray(first) ? first.length : 0;
    const numQubits = Math.round(Math.log2(dim));
    if (dim < 2 || (1 << numQubits) !== dim || numQubits > 4) {
      throw new ValidationError(`Invalid Kraus operator dimension ${dim}. Expected 2^k for k=1..4.`);
    }

    this.numQubits = numQubits;
    this.dim = dim;
    this.kraus = krausOps.map((k) => toFlatMatrix(k, dim));
    validateCPTPKraus(this.kraus, dim);

    this.superopLSB = krausToSuperopLSB(this.kraus, numQubits);
    this.kind = meta.kind || "kraus";
    this.params = meta.params || {};
    this.probabilities = meta.probabilities || null;
    this.pauliTerms = meta.pauliTerms || null;
  }

  toSuperop() {
    return this.superopLSB;
  }

  toKraus() {
    return this.kraus.map((k) => {
      const rows = [];
      for (let r = 0; r < this.dim; r++) {
        const row = [];
        for (let c = 0; c < this.dim; c++) {
          const off = (r * this.dim + c) * 2;
          row.push(new ComplexValue(k[off], k[off + 1]));
        }
        rows.push(row);
      }
      return rows;
    });
  }
}

const PAULI_1Q = {
  I: new Float64Array([1, 0, 0, 0, 0, 0, 1, 0]),
  X: new Float64Array([0, 0, 1, 0, 1, 0, 0, 0]),
  Y: new Float64Array([0, 0, 0, -1, 0, 1, 0, 0]),
  Z: new Float64Array([1, 0, 0, 0, 0, 0, -1, 0])
};

function tensorFlat(A, dimA, B, dimB) {
  const dim = dimA * dimB;
  const out = new Float64Array(dim * dim * 2);
  for (let ar = 0; ar < dimA; ar++) {
    for (let ac = 0; ac < dimA; ac++) {
      const aOff = (ar * dimA + ac) * 2;
      const aRe = A[aOff], aIm = A[aOff + 1];
      if (aRe === 0 && aIm === 0) continue;
      for (let br = 0; br < dimB; br++) {
        for (let bc = 0; bc < dimB; bc++) {
          const bOff = (br * dimB + bc) * 2;
          const bRe = B[bOff], bIm = B[bOff + 1];
          const r = ar * dimB + br;
          const c = ac * dimB + bc;
          const outOff = (r * dim + c) * 2;
          out[outOff] = aRe * bRe - aIm * bIm;
          out[outOff + 1] = aRe * bIm + aIm * bRe;
        }
      }
    }
  }
  return out;
}

function pauliLabelToMatrix(label) {
  const first = PAULI_1Q[label[0]];
  if (!first) throw new ValidationError(`Invalid Pauli symbol "${label[0]}".`);
  let mat = new Float64Array(first);
  let dim = 2;
  for (let i = 1; i < label.length; i++) {
    const p = PAULI_1Q[label[i]];
    if (!p) throw new ValidationError(`Invalid Pauli symbol "${label[i]}".`);
    mat = tensorFlat(mat, dim, p, 2);
    dim *= 2;
  }
  return mat;
}

/**
 * Pauli error channel: pauliError([["I", 0.99], ["X", 0.01]]) or multi-qubit [["IX", 0.02], ...].
 */
export function pauliError(noiseOps) {
  if (!Array.isArray(noiseOps) || noiseOps.length === 0) {
    throw new ValidationError("pauliError requires a non-empty array of [pauliLabel, probability] pairs.");
  }
  const nq = noiseOps[0][0].length;
  let sumP = 0;
  const kraus = [];
  const probs = [];
  const labels = [];

  for (const [label, p] of noiseOps) {
    if (typeof label !== "string" || label.length !== nq) {
      throw new ValidationError(`Pauli label "${label}" must have length ${nq}.`);
    }
    if (typeof p !== "number" || p < 0 || p > 1 + 1e-12) {
      throw new ValidationError(`Invalid Pauli probability ${p}.`);
    }
    sumP += p;
    if (p === 0) continue;
    const baseMat = pauliLabelToMatrix(label);
    const scale = Math.sqrt(p);
    for (let i = 0; i < baseMat.length; i++) baseMat[i] *= scale;
    kraus.push(baseMat);
    probs.push(p);
    labels.push(label);
  }
  if (Math.abs(sumP - 1) > 1e-9) {
    throw new ValidationError(`Pauli error probabilities must sum to 1 (got ${sumP}).`);
  }
  return new QuantumError(kraus, {
    kind: "pauli",
    probabilities: probs,
    pauliTerms: labels
  });
}

/**
 * Qiskit Aer-compatible n-qubit depolarizing error:
 *   E(rho) = (1 - param * (4^n - 1) / 4^n) rho + (param / 4^n) sum_{P != I} P rho P.
 */
export function depolarizingError(param, numQubits = 1) {
  if (!Number.isInteger(numQubits) || numQubits < 1 || numQubits > 3) {
    throw new ValidationError(`depolarizingError numQubits must be 1..3 (got ${numQubits}).`);
  }
  const numTerms = Math.pow(4, numQubits);
  const maxParam = numTerms / (numTerms - 1);
  if (typeof param !== "number" || param < 0 || param > maxParam + 1e-12) {
    throw new ValidationError(`Depolarizing parameter ${param} out of valid range [0, ${maxParam}].`);
  }
  const p = Math.min(maxParam, Math.max(0, param));
  const pPauli = p / numTerms;
  const pId = 1 - p + pPauli;

  const syms = ["I", "X", "Y", "Z"];
  const terms = [];
  const build = (prefix, depth) => {
    if (depth === numQubits) {
      const isId = /^I+$/.test(prefix);
      terms.push([prefix, isId ? pId : pPauli]);
      return;
    }
    for (const s of syms) build(prefix + s, depth + 1);
  };
  build("", 0);

  const err = pauliError(terms);
  err.kind = numQubits === 1 ? "depolarize1q" : numQubits === 2 ? "depolarize2q" : "pauli";
  err.params = { p };
  return err;
}

export function bitFlipError(p) {
  return pauliError([["I", 1 - p], ["X", p]]);
}

export function phaseFlipError(p) {
  return pauliError([["I", 1 - p], ["Z", p]]);
}

export function bitPhaseFlipError(p) {
  return pauliError([["I", 1 - p], ["Y", p]]);
}

/**
 * Generalized amplitude damping + phase damping channel (1 qubit).
 */
export function amplitudeDampingError(paramAmp, paramPhase = 0, excitedStatePopulation = 0) {
  if (paramAmp < 0 || paramAmp > 1 || paramPhase < 0 || paramPhase > 1 || paramAmp + paramPhase > 1 + 1e-12) {
    throw new ValidationError(`Invalid amplitude/phase damping parameters (${paramAmp}, ${paramPhase}).`);
  }
  if (excitedStatePopulation < 0 || excitedStatePopulation > 1) {
    throw new ValidationError(`Invalid excitedStatePopulation ${excitedStatePopulation}.`);
  }
  const p0 = 1 - excitedStatePopulation;
  const p1 = excitedStatePopulation;
  const gA = paramAmp;
  const gP = paramPhase;
  const rest = Math.max(0, 1 - gA - gP);

  const kraus = [];
  if (p0 > 0) {
    const s0 = Math.sqrt(p0);
    kraus.push(new Float64Array([s0, 0, 0, 0, 0, 0, s0 * Math.sqrt(rest), 0]));
    if (gA > 0) {
      kraus.push(new Float64Array([0, 0, s0 * Math.sqrt(gA), 0, 0, 0, 0, 0]));
    }
    if (gP > 0) {
      kraus.push(new Float64Array([0, 0, 0, 0, 0, 0, s0 * Math.sqrt(gP), 0]));
    }
  }
  if (p1 > 0) {
    const s1 = Math.sqrt(p1);
    kraus.push(new Float64Array([s1 * Math.sqrt(rest), 0, 0, 0, 0, 0, s1, 0]));
    if (gA > 0) {
      kraus.push(new Float64Array([0, 0, 0, 0, s1 * Math.sqrt(gA), 0, 0, 0]));
    }
    if (gP > 0) {
      kraus.push(new Float64Array([s1 * Math.sqrt(gP), 0, 0, 0, 0, 0, 0, 0]));
    }
  }
  return new QuantumError(kraus, {
    kind: "amplitude_damping",
    params: { paramAmp, paramPhase, excitedStatePopulation }
  });
}

export function phaseDampingError(gamma) {
  if (gamma < 0 || gamma > 1) {
    throw new ValidationError(`Invalid phase damping parameter ${gamma}. Expected [0, 1].`);
  }
  const k0 = new Float64Array([1, 0, 0, 0, 0, 0, Math.sqrt(1 - gamma), 0]);
  const k1 = new Float64Array([0, 0, 0, 0, 0, 0, Math.sqrt(gamma), 0]);
  return new QuantumError([k0, k1], {
    kind: "dephase1q",
    params: { gamma }
  });
}

/**
 * Qiskit Aer-compatible T1 / T2 thermal relaxation channel for gate duration `time`.
 * Enforces physical constraint T2 <= 2 * T1.
 */
export function thermalRelaxationError(t1, t2, time, excitedStatePopulation = 0) {
  if (t1 <= 0 || t2 <= 0 || time < 0) {
    throw new ValidationError(`Invalid thermal relaxation parameters (t1=${t1}, t2=${t2}, time=${time}).`);
  }
  if (t2 > 2 * t1 + 1e-12) {
    throw new ValidationError(`Unphysical thermal relaxation parameters: T2 (${t2}) cannot exceed 2 * T1 (${2 * t1}).`);
  }
  if (excitedStatePopulation < 0 || excitedStatePopulation > 1) {
    throw new ValidationError(`Invalid excitedStatePopulation ${excitedStatePopulation}.`);
  }

  const pReset = time === Infinity ? 1 : 1 - Math.exp(-time / t1);
  const pReset1 = pReset * excitedStatePopulation;
  const pReset0 = pReset - pReset1;
  const expT2 = time === Infinity ? 0 : Math.exp(-time / t2);

  if (t2 <= t1 + 1e-12) {
    // Exact probabilistic mixture of I, Z, Reset0, Reset1
    const pZ = Math.max(0, 0.5 * (1 - pReset - expT2));
    const pI = Math.max(0, 1 - pReset - pZ);
    const kraus = [];
    if (pI > 0) kraus.push(new Float64Array([Math.sqrt(pI), 0, 0, 0, 0, 0, Math.sqrt(pI), 0]));
    if (pZ > 0) kraus.push(new Float64Array([Math.sqrt(pZ), 0, 0, 0, 0, 0, -Math.sqrt(pZ), 0]));
    if (pReset0 > 0) {
      const s0 = Math.sqrt(pReset0);
      kraus.push(new Float64Array([s0, 0, 0, 0, 0, 0, 0, 0]));
      kraus.push(new Float64Array([0, 0, s0, 0, 0, 0, 0, 0]));
    }
    if (pReset1 > 0) {
      const s1 = Math.sqrt(pReset1);
      kraus.push(new Float64Array([0, 0, 0, 0, s1, 0, 0, 0]));
      kraus.push(new Float64Array([0, 0, 0, 0, 0, 0, s1, 0]));
    }
    return new QuantumError(kraus, { kind: "thermal_relaxation", params: { t1, t2, time, excitedStatePopulation } });
  }

  // Case T1 < T2 <= 2*T1: construct exact 4x4 Choi matrix J = sum |v_i><v_i| and extract Kraus operators
  // Row/Col basis |00>, |01>, |10>, |11> where index = 2*in + out (or standard Qiskit column-stacking)
  const J = new Float64Array(16 * 2);
  J[(0 * 4 + 0) * 2] = 1 - pReset1;
  J[(0 * 4 + 3) * 2] = expT2;
  J[(1 * 4 + 1) * 2] = pReset1;
  J[(2 * 4 + 2) * 2] = pReset0;
  J[(3 * 4 + 0) * 2] = expT2;
  J[(3 * 4 + 3) * 2] = 1 - pReset0;

  const { values, vectors } = hermitianEigen(J, 4);
  const kraus = [];
  for (let m = 0; m < 4; m++) {
    const lam = values[m];
    if (lam <= 1e-13) continue;
    const scale = Math.sqrt(lam);
    const v = vectors[m];
    // Column-stacked vec(K) = [K00, K10, K01, K11]
    const K = new Float64Array([
      v[0] * scale, v[1] * scale, v[4] * scale, v[5] * scale,
      v[2] * scale, v[3] * scale, v[6] * scale, v[7] * scale
    ]);
    kraus.push(K);
  }
  return new QuantumError(kraus, {
    kind: "thermal_relaxation",
    params: { t1, t2, time, excitedStatePopulation }
  });
}

export function resetError(p0, p1 = 0) {
  if (p0 < 0 || p1 < 0 || p0 + p1 > 1 + 1e-12) {
    throw new ValidationError(`Invalid resetError probabilities (${p0}, ${p1}).`);
  }
  const pI = Math.max(0, 1 - p0 - p1);
  const kraus = [];
  if (pI > 0) kraus.push(new Float64Array([Math.sqrt(pI), 0, 0, 0, 0, 0, Math.sqrt(pI), 0]));
  if (p0 > 0) {
    const s0 = Math.sqrt(p0);
    kraus.push(new Float64Array([s0, 0, 0, 0, 0, 0, 0, 0]));
    kraus.push(new Float64Array([0, 0, s0, 0, 0, 0, 0, 0]));
  }
  if (p1 > 0) {
    const s1 = Math.sqrt(p1);
    kraus.push(new Float64Array([0, 0, 0, 0, s1, 0, 0, 0]));
    kraus.push(new Float64Array([0, 0, 0, 0, 0, 0, s1, 0]));
  }
  return new QuantumError(kraus, { kind: "reset_error", params: { p0, p1 } });
}

export function coherentUnitaryError(unitaryMatrix) {
  return new QuantumError([unitaryMatrix], { kind: "coherent" });
}

/**
 * Classical readout confusion matrix P(measuredOutcome | trueState).
 */
export class ReadoutError {
  /**
   * @param {number[][]} probabilities Row-stochastic 2^k x 2^k matrix
   */
  constructor(probabilities) {
    if (!Array.isArray(probabilities) || probabilities.length < 2) {
      throw new ValidationError("ReadoutError expects a 2^k x 2^k row-stochastic probability matrix.");
    }
    const dim = probabilities.length;
    const numQubits = Math.round(Math.log2(dim));
    if ((1 << numQubits) !== dim) {
      throw new ValidationError(`ReadoutError dimension ${dim} must be a power of 2.`);
    }
    const flat = new Float64Array(dim * dim);
    for (let r = 0; r < dim; r++) {
      const row = probabilities[r];
      if (!Array.isArray(row) || row.length !== dim) {
        throw new ValidationError(`ReadoutError row ${r} must have length ${dim}.`);
      }
      let sum = 0;
      for (let c = 0; c < dim; c++) {
        const val = Number(row[c]);
        if (!Number.isFinite(val) || val < 0 || val > 1 + 1e-12) {
          throw new ValidationError(`Invalid probability ${row[c]} in ReadoutError.`);
        }
        sum += val;
        flat[r * dim + c] = val;
      }
      if (Math.abs(sum - 1) > 1e-9) {
        throw new ValidationError(`ReadoutError row ${r} probabilities must sum to 1 (got ${sum}).`);
      }
    }
    this.dim = dim;
    this.numQubits = numQubits;
    this.matrix = flat;
  }
}
