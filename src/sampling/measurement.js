/**
 * High-performance measurement, probability, state collapse, partial trace,
 * and O(2^n + shots log shots) single-pass shot sampling engine.
 */

import { ComplexValue } from "../math/safe-expr.js";
import { roundFloat } from "../math/complex-matrix.js";
import { NumericalValidationError, ValidationError } from "../errors.js";

/**
 * Create a fast deterministic PRNG (Mulberry32) when a seed is provided,
 * otherwise return Math.random.
 * @param {number} [seed]
 * @returns {() => number}
 */
export function createRng(seed) {
  if (seed === undefined || seed === null) return () => Math.random();
  let s = (Number(seed) >>> 0) || 1;
  return function mulberry32() {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Compute per-qubit marginal probability P(q_w = 1) in a single O(2^n) sweep.
 * @param {Float64Array|Float32Array} view
 * @param {number} numQubits
 * @param {boolean} [reverseBitOrder=false]
 * @returns {number[]}
 */
export function computeMarginalProbabilities(view, numQubits, reverseBitOrder = false) {
  const N = Math.pow(2, numQubits);
  const probs = new Float64Array(numQubits);

  for (let i = 0; i < N; i++) {
    const pIdx = i * 2;
    const r = view[pIdx];
    const im = view[pIdx + 1];
    if (r === 0 && im === 0) continue;
    const p = r * r + im * im;
    if (!Number.isFinite(p)) {
      throw new NumericalValidationError(`Non-finite amplitude detected at basis index ${i}.`);
    }
    if (i < 0x80000000) {
      let bits = i;
      while (bits) {
        const lsb = bits & -bits;
        const bitPos = 31 - Math.clz32(lsb);
        const wire = reverseBitOrder ? (numQubits - 1) - bitPos : bitPos;
        probs[wire] += p;
        bits ^= lsb;
      }
    } else {
      for (let bitPos = 0; bitPos < numQubits; bitPos++) {
        if (Math.floor(i / Math.pow(2, bitPos)) % 2 === 1) {
          const wire = reverseBitOrder ? (numQubits - 1) - bitPos : bitPos;
          probs[wire] += p;
        }
      }
    }
  }

  const out = new Array(numQubits);
  for (let w = 0; w < numQubits; w++) {
    out[w] = roundFloat(probs[w], 14);
  }
  return out;
}

/**
 * Sample a single computational basis outcome index from the statevector in one O(2^n) pass.
 * @param {Float64Array|Float32Array} view
 * @param {number} numQubits
 * @param {() => number} [rng=Math.random]
 * @returns {number}
 */
export function sampleSingleOutcomeIndex(view, numQubits, rng = Math.random) {
  const N = Math.pow(2, numQubits);
  const target = rng();
  let cdf = 0;
  let lastValid = -1;
  let maxP = -1;
  let maxIdx = 0;

  for (let i = 0; i < N; i++) {
    const pIdx = i * 2;
    const r = view[pIdx];
    const im = view[pIdx + 1];
    if (r === 0 && im === 0) continue;
    const p = r * r + im * im;
    if (!Number.isFinite(p)) {
      throw new NumericalValidationError(`Non-finite amplitude detected at basis index ${i}.`);
    }
    if (p > maxP) {
      maxP = p;
      maxIdx = i;
    }
    // Filter floating-point cancellation noise (~1e-32) so impossible basis states are never sampled even if rng() === 0
    if (p <= 1e-26) continue;
    lastValid = i;
    cdf += p;
    if (target < cdf || (target === 0 && lastValid >= 0)) {
      return i;
    }
  }
  return lastValid >= 0 ? lastValid : maxIdx;
}

/**
 * Convert a basis state index into per-wire collapsed bits matching QuantumCircuit.measureAll().
 */
export function basisIndexToBitArray(idx, numQubits, reverseBitOrder = false) {
  const bits = new Array(numQubits);
  if (reverseBitOrder) {
    for (let wire = 0; wire < numQubits; wire++) {
      const bitPos = (numQubits - 1) - wire;
      bits[wire] = bitPos < 30 ? ((idx & (1 << bitPos)) ? 1 : 0) : (Math.floor(idx / Math.pow(2, bitPos)) & 1);
    }
  } else {
    for (let wire = 0; wire < numQubits; wire++) {
      bits[wire] = wire < 30 ? ((idx & (1 << wire)) ? 1 : 0) : (Math.floor(idx / Math.pow(2, wire)) & 1);
    }
  }
  return bits;
}

/**
 * Sample `shots` shots from a static statevector in a SINGLE O(2^n + shots log shots) pass
 * with zero O(2^n) auxiliary arrays.
 * Returns { [bitstring]: count } dictionary using MSB-first bitstrings matching QuantumCircuit.
 *
 * @param {Float64Array|Float32Array} view
 * @param {number} numQubits
 * @param {number} shots
 * @param {() => number} [rng=Math.random]
 * @returns {Record<string, number>}
 */
export function sampleMultishotHistogram(view, numQubits, shots, rng = Math.random) {
  if (!Number.isInteger(shots) || shots < 1) {
    throw new ValidationError(`Invalid shot count: ${shots}. Expected positive integer >= 1.`);
  }

  const N = Math.pow(2, numQubits);
  const draws = new Float64Array(shots);
  for (let s = 0; s < shots; s++) {
    draws[s] = rng();
  }
  draws.sort();

  const counts = {};
  let sPtr = 0;
  let cdf = 0;
  let lastNonZero = 0;

  for (let i = 0; i < N && sPtr < shots; i++) {
    const pIdx = i * 2;
    const r = view[pIdx];
    const im = view[pIdx + 1];
    if (r === 0 && im === 0) continue;
    const p = r * r + im * im;
    if (!Number.isFinite(p)) {
      throw new NumericalValidationError(`Non-finite amplitude detected at basis index ${i}.`);
    }
    if (p <= 1e-26) continue;
    lastNonZero = i;
    cdf += p;
    if (draws[sPtr] < cdf || (draws[sPtr] === 0 && cdf > 0)) {
      let hitCount = 0;
      while (sPtr < shots && (draws[sPtr] < cdf || (draws[sPtr] === 0 && cdf > 0))) {
        hitCount++;
        sPtr++;
      }
      const key = i.toString(2).padStart(numQubits, "0");
      counts[key] = (counts[key] || 0) + hitCount;
    }
  }

  // Assign any remaining shots (e.g. due to floating-point sum slightly < 1) to lastNonZero
  if (sPtr < shots) {
    if (cdf <= 0) {
      throw new NumericalValidationError("Cannot sample from zero-norm statevector.");
    }
    const key = lastNonZero.toString(2).padStart(numQubits, "0");
    counts[key] = (counts[key] || 0) + (shots - sPtr);
  }

  return counts;
}

/**
 * Compute 2x2 reduced density matrix for a single qubit via one strided O(2^n) pass.
 * Returns [[rho00, rho01], [rho10, rho11]] with ComplexValue entries.
 */
export function partialTrace1Q(view, numQubits, qubit, reverseBitOrder = false) {
  const qPos = reverseBitOrder ? (numQubits - 1) - qubit : qubit;
  const N = 1 << numQubits;
  const stride = 1 << qPos;
  const step = stride << 1;

  let rho00 = 0;
  let rho11 = 0;
  let rho01r = 0;
  let rho01i = 0;

  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p0 = j * 2;
      const p1 = (j + stride) * 2;
      const r0 = view[p0];
      const i0 = view[p0 + 1];
      const r1 = view[p1];
      const i1 = view[p1 + 1];
      if (r0 !== 0 || i0 !== 0) {
        rho00 += r0 * r0 + i0 * i0;
      }
      if (r1 !== 0 || i1 !== 0) {
        rho11 += r1 * r1 + i1 * i1;
        if (r0 !== 0 || i0 !== 0) {
          // a0 * conj(a1) = (r0 + i*i0)(r1 - i*i1)
          rho01r += r0 * r1 + i0 * i1;
          rho01i += i0 * r1 - r0 * i1;
        }
      }
    }
  }

  return [
    [new ComplexValue(rho00, 0), new ComplexValue(rho01r, rho01i)],
    [new ComplexValue(rho01r, -rho01i), new ComplexValue(rho11, 0)]
  ];
}

/**
 * Compute Bloch sphere angles & Cartesian coordinates for every qubit,
 * matching QuantumCircuit.angles() rounding and coordinate conventions.
 */
export function computeBlochAngles(view, numQubits, reverseBitOrder = false) {
  const result = new Array(numQubits);
  for (let wire = 0; wire < numQubits; wire++) {
    const trace = partialTrace1Q(view, numQubits, wire, reverseBitOrder);
    const x = trace[0][1].re + trace[1][0].re;
    const y = trace[1][0].im - trace[0][1].im;
    const z = trace[0][0].re - trace[1][1].re;
    const radius = Math.sqrt(x * x + y * y + z * z);
    const theta = Math.max(0, Math.PI / 2 - Math.atan2(z, Math.sqrt(y * y + x * x)));
    const phi = Math.atan2(y, x);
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
