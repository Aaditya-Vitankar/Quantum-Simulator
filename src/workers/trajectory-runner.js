/**
 * Hybrid Quantum Trajectory (Monte Carlo Wavefunction Unraveling) Engine.
 * Executes noisy circuits beyond the 4^n density-matrix RAM ceiling (n = 14..26)
 * using O(2^n) pure statevectors and exact CPTP Kraus stochastic unraveling.
 */

import { StateBuffer } from "../memory/state-buffer.js";
import { applyOpOnViewJS } from "../kernels/wasm-backend.js";
import * as jsKernels from "../kernels/statevector-kernels.js";
import { applyResetQubit, applyX, applyY, applyZ } from "../kernels/statevector-kernels.js";
import { partialTrace1Q, sampleSingleOutcomeIndex, basisIndexToBitArray } from "../sampling/statevector-measurement.js";
import { createSyncExecutor } from "../backends/backend-selector.js";
import { detectCapabilities } from "../memory/capability-probe.js";
import { optimizeIR } from "../ir/statevector-optimizer.js";

function samplePauliNoise(err, view, n, qubits, rng) {
  const probs = err.probabilities;
  const terms = err.pauliTerms;
  const r = rng();
  let cdf = 0;
  let chosen = terms[terms.length - 1];
  for (let i = 0; i < probs.length; i++) {
    cdf += probs[i];
    if (r < cdf) {
      chosen = terms[i];
      break;
    }
  }
  for (let idx = 0; idx < qubits.length; idx++) {
    const ch = chosen[idx];
    const q = qubits[idx];
    if (ch === "X") applyX(view, n, q);
    else if (ch === "Y") applyY(view, n, q);
    else if (ch === "Z") applyZ(view, n, q);
  }
}

function sampleKraus1Q(err, view, n, q, rng) {
  const rho = partialTrace1Q(view, n, q, false);
  const r00 = rho[0][0].re, r01r = rho[0][1].re, r01i = rho[0][1].im;
  const r10r = rho[1][0].re, r10i = rho[1][0].im, r11 = rho[1][1].re;

  const kraus = err.kraus;
  const probs = new Float64Array(kraus.length);
  let total = 0;

  // p_m = Tr(K_m^dagger K_m rho_q) = Tr(M * rho_q)
  for (let m = 0; m < kraus.length; m++) {
    const K = kraus[m];
    // K = [a, b, c, d]
    const ar = K[0], ai = K[1], br = K[2], bi = K[3];
    const cr = K[4], ci = K[5], dr = K[6], di = K[7];
    // M = K^dagger K: M00 = |a|^2+|c|^2, M11 = |b|^2+|d|^2, M01 = a*b + c*d
    const m00 = ar * ar + ai * ai + cr * cr + ci * ci;
    const m11 = br * br + bi * bi + dr * dr + di * di;
    const m01r = (ar * br + ai * bi) + (cr * dr + ci * di);
    const m01i = (ar * bi - ai * br) + (cr * di - ci * dr);
    const pm = Math.max(0, m00 * r00 + m11 * r11 + 2 * (m01r * r01r - m01i * r01i));
    probs[m] = pm;
    total += pm;
  }

  const target = rng() * (total || 1);
  let cdf = 0;
  let chosenIdx = kraus.length - 1;
  for (let m = 0; m < kraus.length; m++) {
    cdf += probs[m];
    if (target < cdf) {
      chosenIdx = m;
      break;
    }
  }

  const pChosen = probs[chosenIdx] > 0 ? probs[chosenIdx] : 1;
  const invSqrtP = 1 / Math.sqrt(pChosen);
  const K = kraus[chosenIdx];
  const scaled = new Float64Array(8);
  for (let i = 0; i < 8; i++) scaled[i] = K[i] * invSqrtP;
  jsKernels.apply1QMatrix(view, n, q, scaled);
}

/**
 * Apply readout confusion matrix flip to sampled bit vector `[b_0 .. b_{n-1}]`.
 */
export function applyReadoutErrorsToBits(bits, readoutErrors, rng) {
  if (!readoutErrors) return bits;
  for (let w = 0; w < bits.length; w++) {
    const ro = readoutErrors[w];
    if (!ro) continue;
    const trueBit = bits[w] ? 1 : 0;
    const p0 = ro.matrix[trueBit * 2]; // P(measured=0 | trueBit)
    bits[w] = rng() < p0 ? 0 : 1;
  }
  return bits;
}

/**
 * Execute `shots` noisy Monte Carlo statevector trajectories in O(shots * gates * 2^n) time, O(2^n) RAM.
 */
export function executeTrajectorySampling({
  rawIR,
  numQubits,
  noiseModel,
  shots = 1024,
  precision = "float64",
  maxQubits = 26,
  rng = Math.random,
  reverseBitOrder = false,
  initialBasisIndex = 0
}) {
  const caps = detectCapabilities();
  const useWasm = numQubits >= 6 && caps.wasmSimd;
  const wasmExec = useWasm ? createSyncExecutor("wasm-simd") : null;
  const sb = new StateBuffer();
  const view = sb.allocate(numQubits, precision, wasmExec ? "wasm" : "arraybuffer", { maxQubits });
  const readoutErrors = noiseModel ? noiseModel.getReadoutErrors(numQubits) : null;

  const effectiveIR = !noiseModel ? optimizeIR(rawIR, numQubits) : rawIR;
  const preppedOps = [];
  for (let i = 0; i < effectiveIR.length; i++) {
    const op = effectiveIR[i];
    if (op.kind === "nop" || op.kind === "barrier") continue;
    let err = null;
    if (noiseModel && op.kind !== "measure") {
      const candidate = noiseModel.getQuantumError(op.gateName || op.kind, op.rawWires || op.qubits || []);
      if (candidate && op.qubits && op.qubits.length === candidate.numQubits) {
        if ((candidate.pauliTerms && candidate.probabilities) || candidate.numQubits === 1) {
          err = candidate;
        }
      }
    }
    preppedOps.push({ op, err });
  }

  const useFastIntCounts = numQubits <= 30;
  const useTypedCounts = numQubits <= 16;
  const typedCounts = useTypedCounts ? new Int32Array(1 << numQubits) : null;
  const mapCounts = (!useTypedCounts && useFastIntCounts) ? new Map() : null;
  const counts = Object.create(null);
  const probsAcc = new Float64Array(numQubits);

  const activeRO = [];
  if (useFastIntCounts && readoutErrors) {
    for (let w = 0; w < numQubits; w++) {
      const ro = readoutErrors[w];
      if (ro && ro.matrix && (ro.matrix[0] < 1 || ro.matrix[2] > 0)) {
        activeRO.push({ w, mask: 1 << w, p00: ro.matrix[0], p01: ro.matrix[2] });
      }
    }
  }

  try {
    for (let s = 0; s < shots; s++) {
      sb.initBasisState(initialBasisIndex);
      const cregMap = Object.create(null);

      for (let i = 0; i < preppedOps.length; i++) {
        const { op, err } = preppedOps[i];
        if (op.condition && op.condition.creg) {
          if ((cregMap[op.condition.creg] || 0) !== op.condition.value) continue;
        }
        if (op.kind === "reset") {
          applyResetQubit(view, numQubits, op.q, 0);
        } else if (op.kind === "measure") {
          const idx = sampleSingleOutcomeIndex(view, numQubits, rng);
          const bit = (idx >> op.q) & 1;
          const prev = cregMap[op.creg] || 0;
          cregMap[op.creg] = bit ? (prev | (1 << op.cbit)) : (prev & ~(1 << op.cbit));
          if (op.doReset) {
            applyResetQubit(view, numQubits, op.q, bit);
          }
        } else if (wasmExec) {
          wasmExec.applyOp(op, sb);
        } else {
          applyOpOnViewJS(op, view, numQubits);
        }

        if (err) {
          if (err.pauliTerms && err.probabilities) {
            samplePauliNoise(err, view, numQubits, op.qubits, rng);
          } else if (err.numQubits === 1) {
            sampleKraus1Q(err, view, numQubits, op.qubits[0], rng);
          }
        }
      }

      const outcomeIdx = sampleSingleOutcomeIndex(view, numQubits, rng);
      if (useFastIntCounts) {
        let outMask = 0;
        if (reverseBitOrder) {
          for (let w = 0; w < numQubits; w++) {
            const q = (numQubits - 1) - w;
            if ((outcomeIdx >> q) & 1) outMask |= (1 << w);
          }
        } else {
          outMask = outcomeIdx;
        }
        for (let k = 0; k < activeRO.length; k++) {
          const ro = activeRO[k];
          if ((outMask & ro.mask) === 0) {
            if (rng() >= ro.p00) outMask |= ro.mask;
          } else {
            if (rng() < ro.p01) outMask &= ~ro.mask;
          }
        }
        for (let w = 0; w < numQubits; w++) {
          if ((outMask >> w) & 1) probsAcc[w] += 1;
        }
        if (useTypedCounts) typedCounts[outMask]++;
        else mapCounts.set(outMask, (mapCounts.get(outMask) || 0) + 1);
      } else {
        const bits = basisIndexToBitArray(outcomeIdx, numQubits, reverseBitOrder);
        applyReadoutErrorsToBits(bits, readoutErrors, rng);
        for (let w = 0; w < numQubits; w++) {
          if (bits[w]) probsAcc[w] += 1;
        }
        const key = bits.slice().reverse().join("");
        counts[key] = (counts[key] || 0) + 1;
      }
    }
  } finally {
    sb.dispose();
  }

  if (useTypedCounts) {
    for (let m = 0; m < typedCounts.length; m++) {
      const c = typedCounts[m];
      if (c > 0) counts[m.toString(2).padStart(numQubits, "0")] = c;
    }
  } else if (mapCounts) {
    for (const [m, c] of mapCounts.entries()) {
      counts[m.toString(2).padStart(numQubits, "0")] = c;
    }
  }

  const probabilities = new Array(numQubits);
  for (let w = 0; w < numQubits; w++) probabilities[w] = probsAcc[w] / shots;
  return { counts, probabilities, shots };
}
