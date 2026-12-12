/**
 * Statevector Simulator — High-performance in-place JavaScript TypedArray kernels.
 * Operates on interleaved Float64Array / Float32Array [re0, im0, re1, im1, ...]
 * using little-endian qubit indexing (wire 0 = LSB bit 0).
 * Zero per-gate heap allocations inside hot loops.
 */

const SQRT1_2 = Math.SQRT1_2;

// Pre-allocated scratch buffers for multi-qubit generic matrix kernels (up to k = 6 -> 64 amps)
const MAX_MULTI_QUBITS = 6;
const SCRATCH_INDS = new Int32Array(1 << MAX_MULTI_QUBITS);
const SCRATCH_CACHE = new Float64Array((1 << MAX_MULTI_QUBITS) * 2);
const SCRATCH_OFFSETS = new Int32Array(1 << MAX_MULTI_QUBITS);

/**
 * Compute base statevector index with zero bits inserted at `sortedQubits` positions.
 * Equivalent to Qiskit Aer's index0(). Valid up to n <= 30 (safe 31-bit signed int ops).
 */
function index0Sorted(sortedQubits, k) {
  let retval = k;
  for (let j = 0; j < sortedQubits.length; j++) {
    const q = sortedQubits[j];
    const lowMask = (1 << q) - 1;
    const lowbits = retval & lowMask;
    retval = ((retval >> q) << (q + 1)) | lowbits;
  }
  return retval;
}

function sortAscCopy(arr) {
  const sorted = arr.slice(0);
  sorted.sort((a, b) => a - b);
  return sorted;
}

/**
 * Pauli-X gate: swap amplitude pairs (a0, a1). Zero FLOPs.
 */
export function applyX(buf, numQubits, q) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  if (q === 0) {
    const len = N * 2;
    for (let i = 0; i < len; i += 4) {
      const r0 = buf[i];
      const i0 = buf[i + 1];
      buf[i] = buf[i + 2];
      buf[i + 1] = buf[i + 3];
      buf[i + 2] = r0;
      buf[i + 3] = i0;
    }
    return;
  }

  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p0 = j * 2;
      const p1 = (j + stride) * 2;
      const r0 = buf[p0];
      const i0 = buf[p0 + 1];
      buf[p0] = buf[p1];
      buf[p0 + 1] = buf[p1 + 1];
      buf[p1] = r0;
      buf[p1 + 1] = i0;
    }
  }
}

/**
 * Pauli-Y gate: (a0, a1) -> (-i * a1, i * a0) = ((im1, -re1), (-im0, re0)). Zero multiplies.
 */
export function applyY(buf, numQubits, q) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  if (q === 0) {
    const len = N * 2;
    for (let i = 0; i < len; i += 4) {
      const r0 = buf[i];
      const i0 = buf[i + 1];
      const r1 = buf[i + 2];
      const i1 = buf[i + 3];
      buf[i] = i1;
      buf[i + 1] = -r1;
      buf[i + 2] = -i0;
      buf[i + 3] = r0;
    }
    return;
  }

  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p0 = j * 2;
      const p1 = (j + stride) * 2;
      const r0 = buf[p0];
      const i0 = buf[p0 + 1];
      const r1 = buf[p1];
      const i1 = buf[p1 + 1];
      buf[p0] = i1;
      buf[p0 + 1] = -r1;
      buf[p1] = -i0;
      buf[p1 + 1] = r0;
    }
  }
}

/**
 * Pauli-Z gate: negate amplitudes where bit q == 1 (only half of statevector touched).
 */
export function applyZ(buf, numQubits, q) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  if (q === 0) {
    const len = N * 2;
    for (let i = 2; i < len; i += 4) {
      buf[i] = -buf[i];
      buf[i + 1] = -buf[i + 1];
    }
    return;
  }

  for (let base = stride; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p = j * 2;
      buf[p] = -buf[p];
      buf[p + 1] = -buf[p + 1];
    }
  }
}

/**
 * S (sign=+1) or Sdg (sign=-1): multiply bit q == 1 by +/-i. Zero multiplies.
 */
export function applyS(buf, numQubits, q, sign = 1) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  if (sign >= 0) {
    for (let base = stride; base < N; base += step) {
      const end = base + stride;
      for (let j = base; j < end; j++) {
        const p = j * 2;
        const r = buf[p];
        buf[p] = -buf[p + 1];
        buf[p + 1] = r;
      }
    }
  } else {
    for (let base = stride; base < N; base += step) {
      const end = base + stride;
      for (let j = base; j < end; j++) {
        const p = j * 2;
        const r = buf[p];
        buf[p] = buf[p + 1];
        buf[p + 1] = -r;
      }
    }
  }
}

/**
 * Diagonal phase gate [[1, 0], [0, cos + i*sin]] (U1, T, Tdg, R2, R4, R8).
 */
export function applyPhase1Q(buf, numQubits, q, cosL, sinL) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  for (let base = stride; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p = j * 2;
      const r = buf[p];
      const im = buf[p + 1];
      buf[p] = r * cosL - im * sinL;
      buf[p + 1] = r * sinL + im * cosL;
    }
  }
}

/**
 * Hadamard gate: 4 real muls + 4 real adds per pair.
 */
export function applyH(buf, numQubits, q) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  if (q === 0) {
    const len = N * 2;
    for (let i = 0; i < len; i += 4) {
      const r0 = buf[i];
      const i0 = buf[i + 1];
      const r1 = buf[i + 2];
      const i1 = buf[i + 3];
      buf[i] = (r0 + r1) * SQRT1_2;
      buf[i + 1] = (i0 + i1) * SQRT1_2;
      buf[i + 2] = (r0 - r1) * SQRT1_2;
      buf[i + 3] = (i0 - i1) * SQRT1_2;
    }
    return;
  }

  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p0 = j * 2;
      const p1 = (j + stride) * 2;
      const r0 = buf[p0];
      const i0 = buf[p0 + 1];
      const r1 = buf[p1];
      const i1 = buf[p1 + 1];
      buf[p0] = (r0 + r1) * SQRT1_2;
      buf[p0 + 1] = (i0 + i1) * SQRT1_2;
      buf[p1] = (r0 - r1) * SQRT1_2;
      buf[p1 + 1] = (i0 - i1) * SQRT1_2;
    }
  }
}

/**
 * RX(theta): [[c, -is], [-is, c]] where c = cos(theta/2), s = sin(theta/2).
 */
export function applyRX(buf, numQubits, q, c, s) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p0 = j * 2;
      const p1 = (j + stride) * 2;
      const r0 = buf[p0];
      const i0 = buf[p0 + 1];
      const r1 = buf[p1];
      const i1 = buf[p1 + 1];
      buf[p0] = c * r0 + s * i1;
      buf[p0 + 1] = c * i0 - s * r1;
      buf[p1] = c * r1 + s * i0;
      buf[p1 + 1] = c * i1 - s * r0;
    }
  }
}

/**
 * RY(theta): [[c, -s], [s, c]] (purely real matrix).
 */
export function applyRY(buf, numQubits, q, c, s) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p0 = j * 2;
      const p1 = (j + stride) * 2;
      const r0 = buf[p0];
      const i0 = buf[p0 + 1];
      const r1 = buf[p1];
      const i1 = buf[p1 + 1];
      buf[p0] = c * r0 - s * r1;
      buf[p0 + 1] = c * i0 - s * i1;
      buf[p1] = s * r0 + c * r1;
      buf[p1 + 1] = s * i0 + c * i1;
    }
  }
}

/**
 * RZ(phi) / VZ(theta): [[c - is, 0], [0, c + is]].
 */
export function applyRZ(buf, numQubits, q, c, s) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p0 = j * 2;
      const p1 = (j + stride) * 2;
      const r0 = buf[p0];
      const i0 = buf[p0 + 1];
      const r1 = buf[p1];
      const i1 = buf[p1 + 1];
      // (c - is)*(r0 + i*i0) = (c*r0 + s*i0) + i*(c*i0 - s*r0)
      buf[p0] = c * r0 + s * i0;
      buf[p0 + 1] = c * i0 - s * r0;
      // (c + is)*(r1 + i*i1) = (c*r1 - s*i1) + i*(c*i1 + s*r1)
      buf[p1] = c * r1 - s * i1;
      buf[p1 + 1] = c * i1 + s * r1;
    }
  }
}

/**
 * General single-qubit 2x2 unitary matrix kernel.
 */
export function apply1QMatrix(buf, numQubits, q, m) {
  const u00r = m[0], u00i = m[1], u01r = m[2], u01i = m[3];
  const u10r = m[4], u10i = m[5], u11r = m[6], u11i = m[7];

  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  if (q === 0) {
    const len = N * 2;
    for (let i = 0; i < len; i += 4) {
      const r0 = buf[i];
      const i0 = buf[i + 1];
      const r1 = buf[i + 2];
      const i1 = buf[i + 3];
      buf[i] = (u00r * r0 - u00i * i0) + (u01r * r1 - u01i * i1);
      buf[i + 1] = (u00r * i0 + u00i * r0) + (u01r * i1 + u01i * r1);
      buf[i + 2] = (u10r * r0 - u10i * i0) + (u11r * r1 - u11i * i1);
      buf[i + 3] = (u10r * i0 + u10i * r0) + (u11r * i1 + u11i * r1);
    }
    return;
  }

  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p0 = j * 2;
      const p1 = (j + stride) * 2;
      const r0 = buf[p0];
      const i0 = buf[p0 + 1];
      const r1 = buf[p1];
      const i1 = buf[p1 + 1];
      buf[p0] = (u00r * r0 - u00i * i0) + (u01r * r1 - u01i * i1);
      buf[p0 + 1] = (u00r * i0 + u00i * r0) + (u01r * i1 + u01i * r1);
      buf[p1] = (u10r * r0 - u10i * i0) + (u11r * r1 - u11i * i1);
      buf[p1 + 1] = (u10r * i0 + u10i * r0) + (u11r * i1 + u11i * r1);
    }
  }
}

/**
 * CNOT / CX: swaps pairs on `tgt` only when `ctrl` == 1 (touches 2^(n-1) states).
 */
export function applyCX(buf, numQubits, ctrl, tgt) {
  const cMask = 1 << ctrl;
  const tMask = 1 << tgt;
  const qLo = ctrl < tgt ? ctrl : tgt;
  const qHi = ctrl < tgt ? tgt : ctrl;
  const loMask = (1 << qLo) - 1;
  const midMask = ((1 << (qHi - 1)) - 1) ^ loMask;
  const hiMask = ~((1 << (qHi - 1)) - 1);
  const subCount = 1 << (numQubits - 2);

  for (let k = 0; k < subCount; k++) {
    const base = ((k & hiMask) << 2) | ((k & midMask) << 1) | (k & loMask) | cMask;
    const p0 = base * 2;
    const p1 = (base | tMask) * 2;
    const r0 = buf[p0];
    const i0 = buf[p0 + 1];
    buf[p0] = buf[p1];
    buf[p0 + 1] = buf[p1 + 1];
    buf[p1] = r0;
    buf[p1 + 1] = i0;
  }
}

/**
 * CZ: negates amplitudes where both q0 == 1 and q1 == 1 (touches 2^(n-2) states).
 */
export function applyCZ(buf, numQubits, q0, q1) {
  const bothMask = (1 << q0) | (1 << q1);
  const qLo = q0 < q1 ? q0 : q1;
  const qHi = q0 < q1 ? q1 : q0;
  const loMask = (1 << qLo) - 1;
  const midMask = ((1 << (qHi - 1)) - 1) ^ loMask;
  const hiMask = ~((1 << (qHi - 1)) - 1);
  const subCount = 1 << (numQubits - 2);

  for (let k = 0; k < subCount; k++) {
    const idx = ((k & hiMask) << 2) | ((k & midMask) << 1) | (k & loMask) | bothMask;
    const p = idx * 2;
    buf[p] = -buf[p];
    buf[p + 1] = -buf[p + 1];
  }
}

/**
 * Controlled phase (CU1, CP, CS, CT, CSdg, CTdg, CR2, CR4, CR8):
 * multiplies amplitudes where both q0 == 1 and q1 == 1 by cosL + i*sinL.
 */
export function applyCP(buf, numQubits, q0, q1, cosL, sinL) {
  const bothMask = (1 << q0) | (1 << q1);
  const qLo = q0 < q1 ? q0 : q1;
  const qHi = q0 < q1 ? q1 : q0;
  const loMask = (1 << qLo) - 1;
  const midMask = ((1 << (qHi - 1)) - 1) ^ loMask;
  const hiMask = ~((1 << (qHi - 1)) - 1);
  const subCount = 1 << (numQubits - 2);

  for (let k = 0; k < subCount; k++) {
    const idx = ((k & hiMask) << 2) | ((k & midMask) << 1) | (k & loMask) | bothMask;
    const p = idx * 2;
    const r = buf[p];
    const im = buf[p + 1];
    buf[p] = r * cosL - im * sinL;
    buf[p + 1] = r * sinL + im * cosL;
  }
}

/**
 * SWAP(q0, q1): swaps |01> and |10> amplitudes (touches only 0.5 * 2^n amplitudes).
 */
export function applySwap(buf, numQubits, q0, q1) {
  if (q0 === q1) return;
  const m0 = 1 << q0;
  const m1 = 1 << q1;
  const qLo = q0 < q1 ? q0 : q1;
  const qHi = q0 < q1 ? q1 : q0;
  const loMask = (1 << qLo) - 1;
  const midMask = ((1 << (qHi - 1)) - 1) ^ loMask;
  const hiMask = ~((1 << (qHi - 1)) - 1);
  const subCount = 1 << (numQubits - 2);

  for (let k = 0; k < subCount; k++) {
    const base = ((k & hiMask) << 2) | ((k & midMask) << 1) | (k & loMask);
    const p0 = (base | m0) * 2;
    const p1 = (base | m1) * 2;
    const r0 = buf[p0];
    const i0 = buf[p0 + 1];
    buf[p0] = buf[p1];
    buf[p0 + 1] = buf[p1 + 1];
    buf[p1] = r0;
    buf[p1 + 1] = i0;
  }
}

/**
 * Toffoli (CCX): swaps `tgt` pairs when `c0 == 1 && c1 == 1` (touches 2^(n-3) pairs).
 */
export function applyCCX(buf, numQubits, c0, c1, tgt) {
  const ctrlMask = (1 << c0) | (1 << c1);
  const tMask = 1 << tgt;
  const sorted = sortAscCopy([c0, c1, tgt]);
  const subCount = 1 << (numQubits - 3);

  for (let k = 0; k < subCount; k++) {
    const idx0 = index0Sorted(sorted, k) | ctrlMask;
    const p0 = idx0 * 2;
    const p1 = (idx0 | tMask) * 2;
    const r0 = buf[p0];
    const i0 = buf[p0 + 1];
    buf[p0] = buf[p1];
    buf[p0 + 1] = buf[p1 + 1];
    buf[p1] = r0;
    buf[p1 + 1] = i0;
  }
}

/**
 * Fredkin (CSWAP): swaps q0 <-> q1 when ctrl == 1 (touches 2^(n-3) pairs).
 */
export function applyCSwap(buf, numQubits, ctrl, q0, q1) {
  const cMask = 1 << ctrl;
  const m0 = 1 << q0;
  const m1 = 1 << q1;
  const sorted = sortAscCopy([ctrl, q0, q1]);
  const subCount = 1 << (numQubits - 3);

  for (let k = 0; k < subCount; k++) {
    const base = index0Sorted(sorted, k) | cMask;
    const p0 = (base | m0) * 2;
    const p1 = (base | m1) * 2;
    const r0 = buf[p0];
    const i0 = buf[p0 + 1];
    buf[p0] = buf[p1];
    buf[p0 + 1] = buf[p1 + 1];
    buf[p1] = r0;
    buf[p1 + 1] = i0;
  }
}

/**
 * Multi-controlled X (arbitrary number of control qubits, with optional active-0 controls via ctrlMask).
 */
export function applyMCX(buf, numQubits, ctrls, tgt, ctrlValMask = -1) {
  const all = ctrls.concat([tgt]);
  const sorted = sortAscCopy(all);
  let onesMask = 0;
  for (let i = 0; i < ctrls.length; i++) {
    if (ctrlValMask < 0 || (ctrlValMask & (1 << i))) {
      onesMask |= 1 << ctrls[i];
    }
  }
  const tMask = 1 << tgt;
  const subCount = 1 << (numQubits - all.length);

  for (let k = 0; k < subCount; k++) {
    const base = index0Sorted(sorted, k) | onesMask;
    const p0 = base * 2;
    const p1 = (base | tMask) * 2;
    const r0 = buf[p0];
    const i0 = buf[p0 + 1];
    buf[p0] = buf[p1];
    buf[p0 + 1] = buf[p1 + 1];
    buf[p1] = r0;
    buf[p1 + 1] = i0;
  }
}

/**
 * Multi-controlled arbitrary 1-qubit 2x2 unitary.
 */
export function applyControlled1Q(buf, numQubits, ctrls, tgt, m, ctrlValMask = -1) {
  const u00r = m[0], u00i = m[1], u01r = m[2], u01i = m[3];
  const u10r = m[4], u10i = m[5], u11r = m[6], u11i = m[7];

  const all = ctrls.concat([tgt]);
  const sorted = sortAscCopy(all);
  let onesMask = 0;
  for (let i = 0; i < ctrls.length; i++) {
    if (ctrlValMask < 0 || (ctrlValMask & (1 << i))) {
      onesMask |= 1 << ctrls[i];
    }
  }
  const tMask = 1 << tgt;
  const subCount = 1 << (numQubits - all.length);

  for (let k = 0; k < subCount; k++) {
    const base = index0Sorted(sorted, k) | onesMask;
    const p0 = base * 2;
    const p1 = (base | tMask) * 2;
    const r0 = buf[p0];
    const i0 = buf[p0 + 1];
    const r1 = buf[p1];
    const i1 = buf[p1 + 1];
    buf[p0] = (u00r * r0 - u00i * i0) + (u01r * r1 - u01i * i1);
    buf[p0 + 1] = (u00r * i0 + u00i * r0) + (u01r * i1 + u01i * r1);
    buf[p1] = (u10r * r0 - u10i * i0) + (u11r * r1 - u11i * i1);
    buf[p1 + 1] = (u10r * i0 + u10i * r0) + (u11r * i1 + u11i * r1);
  }
}

/**
 * Ising XX(theta) specialized butterfly kernel: mixes (00, 11) and (01, 10) separately.
 */
export function applyXX(buf, numQubits, q0, q1, c, s) {
  const m0 = 1 << q0;
  const m1 = 1 << q1;
  const m01 = m0 | m1;
  const qLo = q0 < q1 ? q0 : q1;
  const qHi = q0 < q1 ? q1 : q0;
  const loMask = (1 << qLo) - 1;
  const midMask = ((1 << (qHi - 1)) - 1) ^ loMask;
  const hiMask = ~((1 << (qHi - 1)) - 1);
  const subCount = 1 << (numQubits - 2);

  for (let k = 0; k < subCount; k++) {
    const b00 = ((k & hiMask) << 2) | ((k & midMask) << 1) | (k & loMask);
    const p00 = b00 * 2;
    const p01 = (b00 | m0) * 2;
    const p10 = (b00 | m1) * 2;
    const p11 = (b00 | m01) * 2;

    // Pair (00, 11): [[c, -is], [-is, c]]
    const r00 = buf[p00], i00 = buf[p00 + 1];
    const r11 = buf[p11], i11 = buf[p11 + 1];
    buf[p00] = c * r00 + s * i11;
    buf[p00 + 1] = c * i00 - s * r11;
    buf[p11] = c * r11 + s * i00;
    buf[p11 + 1] = c * i11 - s * r00;

    // Pair (01, 10): [[c, -is], [-is, c]]
    const r01 = buf[p01], i01 = buf[p01 + 1];
    const r10 = buf[p10], i10 = buf[p10 + 1];
    buf[p01] = c * r01 + s * i10;
    buf[p01 + 1] = c * i01 - s * r10;
    buf[p10] = c * r10 + s * i01;
    buf[p10 + 1] = c * i10 - s * r01;
  }
}

/**
 * Ising YY(theta) specialized butterfly kernel:
 * (00, 11) uses [[c, +is], [+is, c]], (01, 10) uses [[c, -is], [-is, c]].
 */
export function applyYY(buf, numQubits, q0, q1, c, s) {
  const m0 = 1 << q0;
  const m1 = 1 << q1;
  const m01 = m0 | m1;
  const qLo = q0 < q1 ? q0 : q1;
  const qHi = q0 < q1 ? q1 : q0;
  const loMask = (1 << qLo) - 1;
  const midMask = ((1 << (qHi - 1)) - 1) ^ loMask;
  const hiMask = ~((1 << (qHi - 1)) - 1);
  const subCount = 1 << (numQubits - 2);

  for (let k = 0; k < subCount; k++) {
    const b00 = ((k & hiMask) << 2) | ((k & midMask) << 1) | (k & loMask);
    const p00 = b00 * 2;
    const p01 = (b00 | m0) * 2;
    const p10 = (b00 | m1) * 2;
    const p11 = (b00 | m01) * 2;

    // Pair (00, 11): [[c, +is], [+is, c]] -> (c*r00 - s*i11) + i*(c*i00 + s*r11)
    const r00 = buf[p00], i00 = buf[p00 + 1];
    const r11 = buf[p11], i11 = buf[p11 + 1];
    buf[p00] = c * r00 - s * i11;
    buf[p00 + 1] = c * i00 + s * r11;
    buf[p11] = c * r11 - s * i00;
    buf[p11 + 1] = c * i11 + s * r00;

    // Pair (01, 10): [[c, -is], [-is, c]]
    const r01 = buf[p01], i01 = buf[p01 + 1];
    const r10 = buf[p10], i10 = buf[p10 + 1];
    buf[p01] = c * r01 + s * i10;
    buf[p01 + 1] = c * i01 - s * r10;
    buf[p10] = c * r10 + s * i01;
    buf[p10 + 1] = c * i10 - s * r01;
  }
}

/**
 * Ising ZZ(theta) diagonal kernel: 00,11 -> e^{-i*theta/2}, 01,10 -> e^{+i*theta/2}.
 */
export function applyZZ(buf, numQubits, q0, q1, c, s) {
  const m0 = 1 << q0;
  const m1 = 1 << q1;
  const m01 = m0 | m1;
  const qLo = q0 < q1 ? q0 : q1;
  const qHi = q0 < q1 ? q1 : q0;
  const loMask = (1 << qLo) - 1;
  const midMask = ((1 << (qHi - 1)) - 1) ^ loMask;
  const hiMask = ~((1 << (qHi - 1)) - 1);
  const subCount = 1 << (numQubits - 2);

  for (let k = 0; k < subCount; k++) {
    const b00 = ((k & hiMask) << 2) | ((k & midMask) << 1) | (k & loMask);
    const p00 = b00 * 2;
    const p01 = (b00 | m0) * 2;
    const p10 = (b00 | m1) * 2;
    const p11 = (b00 | m01) * 2;

    // 00 & 11: multiply by (c - i*s)
    const r00 = buf[p00], i00 = buf[p00 + 1];
    buf[p00] = c * r00 + s * i00;
    buf[p00 + 1] = c * i00 - s * r00;

    const r11 = buf[p11], i11 = buf[p11 + 1];
    buf[p11] = c * r11 + s * i11;
    buf[p11 + 1] = c * i11 - s * r11;

    // 01 & 10: multiply by (c + i*s)
    const r01 = buf[p01], i01 = buf[p01 + 1];
    buf[p01] = c * r01 - s * i01;
    buf[p01 + 1] = c * i01 + s * r01;

    const r10 = buf[p10], i10 = buf[p10 + 1];
    buf[p10] = c * r10 - s * i10;
    buf[p10 + 1] = c * i10 + s * r10;
  }
}

/**
 * iSWAP / XY / srSWAP subspace kernel operating ONLY on (01, 10) pairs (2x2 matrix m2x2).
 */
export function applySubspace0110(buf, numQubits, q0, q1, m) {
  const u00r = m[0], u00i = m[1], u01r = m[2], u01i = m[3];
  const u10r = m[4], u10i = m[5], u11r = m[6], u11i = m[7];

  const m0 = 1 << q0;
  const m1 = 1 << q1;
  const qLo = q0 < q1 ? q0 : q1;
  const qHi = q0 < q1 ? q1 : q0;
  const loMask = (1 << qLo) - 1;
  const midMask = ((1 << (qHi - 1)) - 1) ^ loMask;
  const hiMask = ~((1 << (qHi - 1)) - 1);
  const subCount = 1 << (numQubits - 2);

  for (let k = 0; k < subCount; k++) {
    const b00 = ((k & hiMask) << 2) | ((k & midMask) << 1) | (k & loMask);
    const p01 = (b00 | m0) * 2;
    const p10 = (b00 | m1) * 2;
    const r0 = buf[p01], i0 = buf[p01 + 1];
    const r1 = buf[p10], i1 = buf[p10 + 1];
    buf[p01] = (u00r * r0 - u00i * i0) + (u01r * r1 - u01i * i1);
    buf[p01 + 1] = (u00r * i0 + u00i * r0) + (u01r * i1 + u01i * r1);
    buf[p10] = (u10r * r0 - u10i * i0) + (u11r * r1 - u11i * i1);
    buf[p10 + 1] = (u10r * i0 + u10i * r0) + (u11r * i1 + u11i * r1);
  }
}

/**
 * Multi-qubit diagonal matrix kernel.
 * `qubits` is LSB-first (qubits[i] corresponds to bit i of `diagFlat` index).
 */
export function applyDiagonalN(buf, numQubits, qubits, diagFlat) {
  const k = qubits.length;
  if (k === 1) {
    const q = qubits[0];
    const d0r = diagFlat[0], d0i = diagFlat[1];
    const d1r = diagFlat[2], d1i = diagFlat[3];
    const N = 1 << numQubits;
    const stride = 1 << q;
    const step = stride * 2;
    for (let base = 0; base < N; base += step) {
      const end = base + stride;
      for (let j = base; j < end; j++) {
        const p0 = j * 2;
        const p1 = (j + stride) * 2;
        const r0 = buf[p0], i0 = buf[p0 + 1];
        const r1 = buf[p1], i1 = buf[p1 + 1];
        buf[p0] = d0r * r0 - d0i * i0;
        buf[p0 + 1] = d0r * i0 + d0i * r0;
        buf[p1] = d1r * r1 - d1i * i1;
        buf[p1 + 1] = d1r * i1 + d1i * r1;
      }
    }
    return;
  }

  const dim = 1 << k;
  const sorted = sortAscCopy(qubits);
  const offsets = k <= MAX_MULTI_QUBITS ? SCRATCH_OFFSETS : new Int32Array(dim);
  offsets[0] = 0;
  for (let bit = 0; bit < k; bit++) {
    const half = 1 << bit;
    const qBitMask = 1 << qubits[bit];
    for (let j = 0; j < half; j++) {
      offsets[half + j] = offsets[j] | qBitMask;
    }
  }

  const subCount = 1 << (numQubits - k);
  for (let s = 0; s < subCount; s++) {
    const base = index0Sorted(sorted, s);
    for (let m = 0; m < dim; m++) {
      const dOff = m * 2;
      const dr = diagFlat[dOff];
      const di = diagFlat[dOff + 1];
      if (dr === 1 && di === 0) continue;
      const p = (base | offsets[m]) * 2;
      const r = buf[p];
      const im = buf[p + 1];
      buf[p] = dr * r - di * im;
      buf[p + 1] = dr * im + di * r;
    }
  }
}

/**
 * General N-qubit dense unitary kernel (row-major `matFlat`, LSB-first `qubits`).
 * Uses preallocated scratch arrays when qubits.length <= 6.
 */
export function applyMatrixN(buf, numQubits, qubits, matFlat) {
  const k = qubits.length;
  if (k === 1) {
    apply1QMatrix(buf, numQubits, qubits[0], matFlat);
    return;
  }

  const dim = 1 << k;
  const sorted = sortAscCopy(qubits);
  const offsets = k <= MAX_MULTI_QUBITS ? SCRATCH_OFFSETS : new Int32Array(dim);
  const inds = k <= MAX_MULTI_QUBITS ? SCRATCH_INDS : new Int32Array(dim);
  const cache = k <= MAX_MULTI_QUBITS ? SCRATCH_CACHE : new Float64Array(dim * 2);

  offsets[0] = 0;
  for (let bit = 0; bit < k; bit++) {
    const half = 1 << bit;
    const qBitMask = 1 << qubits[bit];
    for (let j = 0; j < half; j++) {
      offsets[half + j] = offsets[j] | qBitMask;
    }
  }

  // Specialized unrolled 2-qubit (4x4) path with register variables
  if (k === 2) {
    const o0 = offsets[0], o1 = offsets[1], o2 = offsets[2], o3 = offsets[3];
    const subCount = 1 << (numQubits - 2);
    for (let s = 0; s < subCount; s++) {
      const base = index0Sorted(sorted, s);
      const p0 = (base | o0) * 2;
      const p1 = (base | o1) * 2;
      const p2 = (base | o2) * 2;
      const p3 = (base | o3) * 2;

      const x0r = buf[p0], x0i = buf[p0 + 1];
      const x1r = buf[p1], x1i = buf[p1 + 1];
      const x2r = buf[p2], x2i = buf[p2 + 1];
      const x3r = buf[p3], x3i = buf[p3 + 1];

      // Row 0
      buf[p0] =
        (matFlat[0] * x0r - matFlat[1] * x0i) + (matFlat[2] * x1r - matFlat[3] * x1i) +
        (matFlat[4] * x2r - matFlat[5] * x2i) + (matFlat[6] * x3r - matFlat[7] * x3i);
      buf[p0 + 1] =
        (matFlat[0] * x0i + matFlat[1] * x0r) + (matFlat[2] * x1i + matFlat[3] * x1r) +
        (matFlat[4] * x2i + matFlat[5] * x2r) + (matFlat[6] * x3i + matFlat[7] * x3r);

      // Row 1
      buf[p1] =
        (matFlat[8] * x0r - matFlat[9] * x0i) + (matFlat[10] * x1r - matFlat[11] * x1i) +
        (matFlat[12] * x2r - matFlat[13] * x2i) + (matFlat[14] * x3r - matFlat[15] * x3i);
      buf[p1 + 1] =
        (matFlat[8] * x0i + matFlat[9] * x0r) + (matFlat[10] * x1i + matFlat[11] * x1r) +
        (matFlat[12] * x2i + matFlat[13] * x2r) + (matFlat[14] * x3i + matFlat[15] * x3r);

      // Row 2
      buf[p2] =
        (matFlat[16] * x0r - matFlat[17] * x0i) + (matFlat[18] * x1r - matFlat[19] * x1i) +
        (matFlat[20] * x2r - matFlat[21] * x2i) + (matFlat[22] * x3r - matFlat[23] * x3i);
      buf[p2 + 1] =
        (matFlat[16] * x0i + matFlat[17] * x0r) + (matFlat[18] * x1i + matFlat[19] * x1r) +
        (matFlat[20] * x2i + matFlat[21] * x2r) + (matFlat[22] * x3i + matFlat[23] * x3r);

      // Row 3
      buf[p3] =
        (matFlat[24] * x0r - matFlat[25] * x0i) + (matFlat[26] * x1r - matFlat[27] * x1i) +
        (matFlat[28] * x2r - matFlat[29] * x2i) + (matFlat[30] * x3r - matFlat[31] * x3i);
      buf[p3 + 1] =
        (matFlat[24] * x0i + matFlat[25] * x0r) + (matFlat[26] * x1i + matFlat[27] * x1r) +
        (matFlat[28] * x2i + matFlat[29] * x2r) + (matFlat[30] * x3i + matFlat[31] * x3r);
    }
    return;
  }

  const subCount = 1 << (numQubits - k);
  for (let s = 0; s < subCount; s++) {
    const base = index0Sorted(sorted, s);
    for (let i = 0; i < dim; i++) {
      const p = (base | offsets[i]) * 2;
      inds[i] = p;
      const cOff = i * 2;
      cache[cOff] = buf[p];
      cache[cOff + 1] = buf[p + 1];
    }
    for (let r = 0; r < dim; r++) {
      let sumR = 0;
      let sumI = 0;
      const rowBase = r * dim * 2;
      for (let c = 0; c < dim; c++) {
        const mOff = rowBase + (c << 1);
        const mr = matFlat[mOff];
        const mi = matFlat[mOff + 1];
        if (mr === 0 && mi === 0) continue;
        const cOff = c * 2;
        const xr = cache[cOff];
        const xi = cache[cOff + 1];
        sumR += mr * xr - mi * xi;
        sumI += mr * xi + mi * xr;
      }
      const p = inds[r];
      buf[p] = sumR;
      buf[p + 1] = sumI;
    }
  }
}

/**
 * Reset qubit `q` to |targetVal> (0 or 1), collapsing & renormalizing in-place.
 * If probability of targetVal is 0, swaps the state to targetVal directly (matching QuantumCircuit.resetQubit).
 */
export function applyResetQubit(buf, numQubits, q, targetVal = 0) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  let prob = 0;
  const startBase = targetVal ? stride : 0;
  for (let base = startBase; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p = j * 2;
      const r = buf[p];
      const im = buf[p + 1];
      prob += r * r + im * im;
    }
  }

  if (Math.abs(prob - 1) <= 1e-14) {
    // Already collapsed to targetVal; zero out opposite branch for numerical cleanliness
    const otherBase = targetVal ? 0 : stride;
    for (let base = otherBase; base < N; base += step) {
      const end = base + stride;
      for (let j = base; j < end; j++) {
        const p = j * 2;
        buf[p] = 0;
        buf[p + 1] = 0;
      }
    }
    return;
  }

  if (prob <= 1e-14) {
    // Zero probability in targetVal: move amplitudes from !targetVal -> targetVal
    for (let base = 0; base < N; base += step) {
      const end = base + stride;
      for (let j = base; j < end; j++) {
        const p0 = j * 2;
        const p1 = (j + stride) * 2;
        if (targetVal) {
          buf[p1] = buf[p0];
          buf[p1 + 1] = buf[p0 + 1];
          buf[p0] = 0;
          buf[p0 + 1] = 0;
        } else {
          buf[p0] = buf[p1];
          buf[p0 + 1] = buf[p1 + 1];
          buf[p1] = 0;
          buf[p1 + 1] = 0;
        }
      }
    }
    return;
  }

  const invNorm = 1 / Math.sqrt(prob);
  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const pKeep = (targetVal ? (j + stride) : j) * 2;
      const pZero = (targetVal ? j : (j + stride)) * 2;
      buf[pKeep] *= invNorm;
      buf[pKeep + 1] *= invNorm;
      buf[pZero] = 0;
      buf[pZero + 1] = 0;
    }
  }
}
