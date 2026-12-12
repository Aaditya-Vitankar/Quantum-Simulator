/**
 * Density Matrix Observables, State Metrics & Multi-Qubit Partial Trace Engine.
 */

import { ComplexValue, isComplexValue } from "../math/safe-expr.js";
import { hermitianEigen } from "../noise/quantum-errors.js";
import { MemoryLimitError, ValidationError } from "../errors.js";

/**
 * Compute Tr(rho * P) for a single Pauli string label (MSB-first `label[0]` = highest wire, matching Qiskit)
 * in a single O(2^n) monomial trace sweep!
 */
export function computePauliExpectation(view, n, pauliStr, reverseBitOrder = false) {
  if (typeof pauliStr !== "string" || pauliStr.length !== n) {
    throw new ValidationError(`Pauli string "${pauliStr}" must have length ${n}.`);
  }
  let xMask = 0;
  let zMask = 0;
  let yCount = 0;

  for (let wire = 0; wire < n; wire++) {
    const ch = pauliStr[n - 1 - wire];
    const bit = reverseBitOrder ? (n - 1) - wire : wire;
    if (ch === "I") continue;
    else if (ch === "X") xMask |= (1 << bit);
    else if (ch === "Y") { xMask |= (1 << bit); zMask |= (1 << bit); yCount++; }
    else if (ch === "Z") zMask |= (1 << bit);
    else throw new ValidationError(`Invalid Pauli character "${ch}" in observable "${pauliStr}".`);
  }

  // Global i^{yCount}
  const yPhaseMod = yCount & 3; // 0: 1, 1: i, 2: -1, 3: -i
  const N = 1 << n;
  let sumR = 0;
  let sumI = 0;

  for (let r = 0; r < N; r++) {
    const c = r ^ xMask;
    // Sign (-1)^{popcount(r & zMask)}
    let bits = r & zMask;
    let parity = 0;
    while (bits) { parity ^= 1; bits &= bits - 1; }
    const sgn = parity ? -1 : 1;

    // Tr(rho * P) = sum_r rho_{c, r} * P_{r, c}
    const idx = (c | (r << n)) * 2;
    sumR += sgn * view[idx];
    sumI += sgn * view[idx + 1];
  }

  // Multiply by i^{yPhaseMod}
  if (yPhaseMod === 1) return -sumI;
  if (yPhaseMod === 2) return -sumR;
  if (yPhaseMod === 3) return sumI;
  return sumR;
}

/**
 * Compute expectation value Tr(rho * O) for:
 *  - Pauli string ("IXZ")
 *  - Weighted Pauli sum ([["ZZ", 0.5], ["XX", -0.5]])
 *  - Diagonal vector (Array/Float64Array of length 2^n)
 *  - General 2^n x 2^n Hermitian matrix
 */
export function computeDMExpectationValue(view, n, observable, reverseBitOrder = false) {
  if (typeof observable === "string") {
    return computePauliExpectation(view, n, observable, reverseBitOrder);
  }
  if (Array.isArray(observable) && observable.length > 0 && Array.isArray(observable[0]) && typeof observable[0][0] === "string") {
    let total = 0;
    for (const [label, coeff] of observable) {
      total += Number(coeff) * computePauliExpectation(view, n, label, reverseBitOrder);
    }
    return total;
  }
  const N = 1 << n;
  if ((Array.isArray(observable) || observable instanceof Float64Array || observable instanceof Float32Array) && observable.length === N && typeof observable[0] === "number") {
    const diagStep = N + 1;
    let total = 0;
    for (let i = 0; i < N; i++) {
      total += observable[i] * view[(i * diagStep) * 2];
    }
    return total;
  }
  if (Array.isArray(observable) && observable.length === N && Array.isArray(observable[0])) {
    let totalR = 0;
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const cell = observable[r][c];
        const or = typeof cell === "number" ? cell : isComplexValue(cell) ? cell.re : 0;
        const oi = typeof cell === "number" ? 0 : isComplexValue(cell) ? cell.im : 0;
        if (or === 0 && oi === 0) continue;
        const rhoOff = (c | (r << n)) * 2;
        totalR += or * view[rhoOff] - oi * view[rhoOff + 1];
      }
    }
    return totalR;
  }
  throw new ValidationError("Unsupported observable format for expectationValue().");
}

/**
 * Compute pure-state fidelity <psi| rho |psi> in O(4^n) or Josza fidelity for small mixed states (n <= 7).
 */
export function computeDMStateFidelity(view, n, target) {
  const N = 1 << n;
  // Pure statevector target
  if (target instanceof Float64Array || target instanceof Float32Array || (Array.isArray(target) && (typeof target[0] === "number" || isComplexValue(target[0])))) {
    const isInterleaved = (target instanceof Float64Array || target instanceof Float32Array) && target.length === N * 2;
    const vec = new Float64Array(N * 2);
    if (isInterleaved) {
      vec.set(target);
    } else if (target.length === N) {
      for (let i = 0; i < N; i++) {
        const el = target[i];
        if (typeof el === "number") vec[i * 2] = el;
        else if (isComplexValue(el)) { vec[i * 2] = el.re; vec[i * 2 + 1] = el.im; }
        else throw new ValidationError("Invalid amplitude in target statevector.");
      }
    } else {
      throw new ValidationError(`Target statevector length must be ${N} (or ${2 * N} interleaved).`);
    }

    let fidR = 0;
    for (let r = 0; r < N; r++) {
      const pr = vec[r * 2], pi = -vec[r * 2 + 1]; // conj(psi_r)
      if (pr === 0 && pi === 0) continue;
      let rowAccR = 0, rowAccI = 0;
      for (let c = 0; c < N; c++) {
        const cr = vec[c * 2], ci = vec[c * 2 + 1];
        if (cr === 0 && ci === 0) continue;
        const rhoOff = (r | (c << n)) * 2;
        const rr = view[rhoOff], ri = view[rhoOff + 1];
        rowAccR += rr * cr - ri * ci;
        rowAccI += rr * ci + ri * cr;
      }
      fidR += pr * rowAccR - pi * rowAccI;
    }
    return Math.max(0, fidR);
  }

  // Mixed-state target matrix (n <= 7)
  if (n > 7) {
    throw new MemoryLimitError(`Mixed-state Josza fidelity requires O(8^n) eigendecomposition and is capped at n <= 7 (got ${n}).`);
  }
  if (!Array.isArray(target) || target.length !== N) {
    throw new ValidationError(`Expected ${N}x${N} target density matrix or statevector.`);
  }
  const flatSigma = new Float64Array(N * N * 2);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const cell = target[r][c];
      const off = (r * N + c) * 2;
      if (typeof cell === "number") flatSigma[off] = cell;
      else if (isComplexValue(cell)) { flatSigma[off] = cell.re; flatSigma[off + 1] = cell.im; }
    }
  }

  const flatRho = new Float64Array(N * N * 2);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const srcOff = (r | (c << n)) * 2;
      const dstOff = (r * N + c) * 2;
      flatRho[dstOff] = view[srcOff];
      flatRho[dstOff + 1] = view[srcOff + 1];
    }
  }

  const eigRho = hermitianEigen(flatRho, N);
  // sqrt(rho)
  const sqrtRho = new Float64Array(N * N * 2);
  for (let m = 0; m < N; m++) {
    const lam = Math.max(0, eigRho.values[m]);
    if (lam <= 1e-15) continue;
    const sLam = Math.sqrt(lam);
    const v = eigRho.vectors[m];
    for (let r = 0; r < N; r++) {
      const vr = v[r * 2], vi = v[r * 2 + 1];
      for (let c = 0; c < N; c++) {
        const cr = v[c * 2], ci = -v[c * 2 + 1];
        const off = (r * N + c) * 2;
        sqrtRho[off] += sLam * (vr * cr - vi * ci);
        sqrtRho[off + 1] += sLam * (vr * ci + vi * cr);
      }
    }
  }

  // M = sqrt(rho) * sigma * sqrt(rho)
  const tmp = new Float64Array(N * N * 2);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      let ar = 0, ai = 0;
      for (let t = 0; t < N; t++) {
        const aOff = (r * N + t) * 2;
        const bOff = (t * N + c) * 2;
        ar += sqrtRho[aOff] * flatSigma[bOff] - sqrtRho[aOff + 1] * flatSigma[bOff + 1];
        ai += sqrtRho[aOff] * flatSigma[bOff + 1] + sqrtRho[aOff + 1] * flatSigma[bOff];
      }
      tmp[(r * N + c) * 2] = ar;
      tmp[(r * N + c) * 2 + 1] = ai;
    }
  }
  const M = new Float64Array(N * N * 2);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      let ar = 0, ai = 0;
      for (let t = 0; t < N; t++) {
        const aOff = (r * N + t) * 2;
        const bOff = (t * N + c) * 2;
        ar += tmp[aOff] * sqrtRho[bOff] - tmp[aOff + 1] * sqrtRho[bOff + 1];
        ai += tmp[aOff] * sqrtRho[bOff + 1] + tmp[aOff + 1] * sqrtRho[bOff];
      }
      M[(r * N + c) * 2] = ar;
      M[(r * N + c) * 2 + 1] = ai;
    }
  }
  const eigM = hermitianEigen(M, N);
  let trSqrt = 0;
  for (let m = 0; m < N; m++) trSqrt += Math.sqrt(Math.max(0, eigM.values[m]));
  return trSqrt * trSqrt;
}

/**
 * Exact von Neumann entropy S(rho) = -sum lambda_i log_base(lambda_i) for n <= 7.
 */
export function computeDMVonNeumannEntropy(view, n, base = 2) {
  if (n > 7) {
    throw new MemoryLimitError(`Exact von Neumann entropy requires O(8^n) eigendecomposition and is capped at n <= 7 (got ${n}).`);
  }
  const N = 1 << n;
  const flatRho = new Float64Array(N * N * 2);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const srcOff = (r | (c << n)) * 2;
      const dstOff = (r * N + c) * 2;
      flatRho[dstOff] = view[srcOff];
      flatRho[dstOff + 1] = view[srcOff + 1];
    }
  }
  const { values } = hermitianEigen(flatRho, N);
  const invLog = 1 / Math.log(base);
  let s = 0;
  for (let i = 0; i < N; i++) {
    const lam = values[i];
    if (lam > 1e-14) {
      s -= lam * Math.log(lam) * invLog;
    }
  }
  return Math.max(0, s);
}

/**
 * Generalized multi-qubit reduced density matrix keeping `keepWires` (traces out remaining wires).
 */
export function computeDMReducedMatrix(view, n, keepWires, reverseBitOrder = false) {
  if (!Array.isArray(keepWires) || keepWires.length === 0 || keepWires.length > 8) {
    throw new ValidationError("keepWires must specify 1..8 valid qubit indices.");
  }
  const k = keepWires.length;
  const dimK = 1 << k;
  const keepSet = new Set(keepWires);
  if (keepSet.size !== k) {
    throw new ValidationError("Duplicate wires in partial trace.");
  }
  const keepBits = keepWires.map((w) => {
    if (!Number.isInteger(w) || w < 0 || w >= n) throw new ValidationError(`Invalid wire ${w}.`);
    return reverseBitOrder ? (n - 1) - w : w;
  });
  const envBits = [];
  for (let w = 0; w < n; w++) {
    if (!keepSet.has(w)) envBits.push(reverseBitOrder ? (n - 1) - w : w);
  }

  const out = Array.from({ length: dimK }, () => new Array(dimK));
  const envCount = 1 << envBits.length;

  for (let rk = 0; rk < dimK; rk++) {
    let rkMask = 0;
    for (let b = 0; b < k; b++) {
      if ((rk >> (k - 1 - b)) & 1) rkMask |= (1 << keepBits[b]);
    }
    for (let ck = 0; ck < dimK; ck++) {
      let ckMask = 0;
      for (let b = 0; b < k; b++) {
        if ((ck >> (k - 1 - b)) & 1) ckMask |= (1 << keepBits[b]);
      }
      let accR = 0, accI = 0;
      for (let e = 0; e < envCount; e++) {
        let eMask = 0;
        for (let eb = 0; eb < envBits.length; eb++) {
          if ((e >> eb) & 1) eMask |= (1 << envBits[eb]);
        }
        const rFull = rkMask | eMask;
        const cFull = ckMask | eMask;
        const off = (rFull | (cFull << n)) * 2;
        accR += view[off];
        accI += view[off + 1];
      }
      out[rk][ck] = new ComplexValue(accR, accI);
    }
  }
  return out;
}
