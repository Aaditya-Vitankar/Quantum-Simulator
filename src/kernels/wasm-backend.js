/**
 * WebAssembly & WebAssembly SIMD Execution Backend (shared by Statevector & Density Matrix Simulators).
 * Binds precompiled WASM modules directly to StateBuffer's linear WebAssembly.Memory
 * with zero array copying between JS and WASM.
 */

import { WASM_BASE64, decodeBase64 } from "./wasm-bytes.js";
import { WASM_HEADER_BYTES } from "../memory/state-buffer.js";
import { detectCapabilities } from "../memory/capability-probe.js";
import * as jsKernels from "./statevector-kernels.js";
import {
  applyDMDepolarize1Q,
  applyDMResetQubit,
  applyDMDepolarize2Q,
  applyDMCXDepol2Q,
  applyDMCP2Q,
  applyDMSwap2Q,
  applyDMFusedCX2Q
} from "./density-matrix-kernels.js";

const HDR_MAT_BYTES = 0;
const HDR_SORTED_Q_BYTES = 4096;
const HDR_OFFSETS_BYTES = 4224;
const HDR_SCRATCH_BYTES = 4480;

const compiledModules = {
  simd: null,
  simdThreads: null,
  scalar: null
};

const compilePromises = {
  simd: null,
  simdThreads: null,
  scalar: null
};

/**
 * Compile a WASM variant asynchronously (works in all browsers regardless of module byte size).
 * @param {"simd"|"simdThreads"|"scalar"} variant
 * @returns {Promise<WebAssembly.Module|null>}
 */
export async function compileWasmVariantAsync(variant) {
  if (compiledModules[variant]) return compiledModules[variant];
  if (compilePromises[variant]) return compilePromises[variant];

  const caps = detectCapabilities();
  if (!caps.hasWasm) return null;
  if ((variant === "simd" || variant === "simdThreads") && !caps.hasWasmSimd) return null;
  if (variant === "simdThreads" && !caps.hasSharedMemory) return null;

  compilePromises[variant] = (async () => {
    try {
      const bytes = decodeBase64(WASM_BASE64[variant]);
      const mod = await WebAssembly.compile(bytes);
      compiledModules[variant] = mod;
      return mod;
    } catch {
      return null;
    }
  })();

  return compilePromises[variant];
}

/**
 * Attempt synchronous compilation of a WASM variant.
 * Returns null gracefully if the browser main thread disallows synchronous compilation > 4 KB.
 * @param {"simd"|"simdThreads"|"scalar"} variant
 * @returns {WebAssembly.Module|null}
 */
export function getOrCompileWasmSync(variant) {
  if (compiledModules[variant]) return compiledModules[variant];
  const caps = detectCapabilities();
  if (!caps.hasWasm) return null;
  if ((variant === "simd" || variant === "simdThreads") && !caps.hasWasmSimd) return null;
  if (variant === "simdThreads" && !caps.hasSharedMemory) return null;

  try {
    const bytes = decodeBase64(WASM_BASE64[variant]);
    const mod = new WebAssembly.Module(bytes);
    compiledModules[variant] = mod;
    return mod;
  } catch {
    // Trigger background async compile so subsequent synchronous runs have it ready
    compileWasmVariantAsync(variant);
    return null;
  }
}

export async function warmUpWasmAsync() {
  const caps = detectCapabilities();
  const tasks = [];
  if (caps.hasWasmSimd) tasks.push(compileWasmVariantAsync("simd"));
  if (caps.hasMultithreading) tasks.push(compileWasmVariantAsync("simdThreads"));
  if (caps.hasWasm && !caps.hasWasmSimd) tasks.push(compileWasmVariantAsync("scalar"));
  await Promise.all(tasks);
}

// Kick off non-blocking background compilation in browser environments immediately
if (typeof WebAssembly === "object" && typeof WebAssembly.compile === "function") {
  const caps = detectCapabilities();
  if (caps.hasWasmSimd) compileWasmVariantAsync("simd");
  else if (caps.hasWasm) compileWasmVariantAsync("scalar");
}

/**
 * Stateful WASM instance bound to a specific WebAssembly.Memory.
 */
export class WasmExecutor {
  /**
   * @param {"simd"|"simdThreads"|"scalar"} variant
   */
  constructor(variant = "simd") {
    this.variant = variant;
    this.module = null;
    this.instance = null;
    this.boundMemory = null;
    this.cachedBuffer = null;
    this.hdrF64 = null;
    this.hdrI32 = null;
  }

  ensureInstance(wasmMemory) {
    if (!this.module) {
      this.module = getOrCompileWasmSync(this.variant);
      if (!this.module) return false;
    }
    if (this.instance && this.boundMemory === wasmMemory) {
      return true;
    }
    this.instance = new WebAssembly.Instance(this.module, { env: { memory: wasmMemory } });
    this.boundMemory = wasmMemory;
    this.cachedBuffer = null;
    return true;
  }

  _syncHeaderViews(wasmMemory) {
    if (this.cachedBuffer !== wasmMemory.buffer) {
      this.cachedBuffer = wasmMemory.buffer;
      this.hdrF64 = new Float64Array(this.cachedBuffer, HDR_MAT_BYTES, 512);
      this.hdrI32 = new Int32Array(this.cachedBuffer, HDR_SORTED_Q_BYTES, 96); // covers sortedQubits (32) + offsets (64)
    }
  }

  _writeSortedAndOffsets(qubits) {
    const k = qubits.length;
    const sorted = qubits.slice(0).sort((a, b) => a - b);
    const hdrI32 = this.hdrI32;
    for (let i = 0; i < k; i++) {
      hdrI32[i] = sorted[i];
    }
    const offBase = (HDR_OFFSETS_BYTES - HDR_SORTED_Q_BYTES) >> 2;
    hdrI32[offBase] = 0;
    for (let bit = 0; bit < k; bit++) {
      const half = 1 << bit;
      const qMask = 1 << qubits[bit];
      for (let j = 0; j < half; j++) {
        hdrI32[offBase + half + j] = hdrI32[offBase + j] | qMask;
      }
    }
  }

  _writeSorted(qubits) {
    const sorted = qubits.slice(0).sort((a, b) => a - b);
    for (let i = 0; i < sorted.length; i++) {
      this.hdrI32[i] = sorted[i];
    }
  }

  /**
   * Execute a single compiled operation on StateBuffer using WASM exports (or JS fallback).
   * Supports both float64 and float32 uniformly through identical dispatch logic.
   * @param {object} op
   * @param {import("../memory/state-buffer.js").StateBuffer} stateBuffer
   */
  applyOp(op, stateBuffer) {
    const n = stateBuffer.numQubits;
    const isF64 = stateBuffer.precision === "float64";
    const view = stateBuffer.refreshView();

    if (!this.ensureInstance(stateBuffer.wasmMemory)) {
      return applyOpOnViewJS(op, view, n);
    }
    this._syncHeaderViews(stateBuffer.wasmMemory);
    const ex = this.instance.exports;
    const dataPtr = WASM_HEADER_BYTES;
    const halfN = 1 << (n - 1);
    const qtrN = n >= 2 ? (1 << (n - 2)) : 0;

    switch (op.kind) {
      case "x": {
        const fn = isF64 ? ex.apply_x_f64 : ex.apply_x_f32;
        if (fn) { fn(dataPtr, op.q, 0, halfN); return; }
        break;
      }
      case "y": {
        const fn = isF64 ? ex.apply_y_f64 : ex.apply_y_f32;
        if (fn) { fn(dataPtr, op.q, 0, halfN); return; }
        break;
      }
      case "z": {
        const fn = isF64 ? ex.apply_z_f64 : ex.apply_z_f32;
        if (fn) { fn(dataPtr, op.q, 0, halfN); return; }
        break;
      }
      case "h": {
        const fn = isF64 ? ex.apply_h_f64 : ex.apply_h_f32;
        if (fn) { fn(dataPtr, op.q, 0, halfN); return; }
        break;
      }
      case "s":
      case "sdg":
      case "phase1q": {
        const fn = isF64 ? ex.apply_phase_f64 : ex.apply_phase_f32;
        if (fn) {
          const cosL = op.kind === "phase1q" ? op.cosL : 0;
          const sinL = op.kind === "phase1q" ? op.sinL : (op.kind === "s" ? 1 : -1);
          fn(dataPtr, op.q, cosL, sinL, 0, halfN);
          return;
        }
        break;
      }
      case "rx": {
        const fn = isF64 ? ex.apply_rx_f64 : ex.apply_rx_f32;
        if (fn) { fn(dataPtr, op.q, op.c, op.s, 0, halfN); return; }
        break;
      }
      case "ry": {
        const fn = isF64 ? ex.apply_ry_f64 : ex.apply_ry_f32;
        if (fn) { fn(dataPtr, op.q, op.c, op.s, 0, halfN); return; }
        break;
      }
      case "rz": {
        const fn = isF64 ? ex.apply_rz_f64 : ex.apply_rz_f32;
        if (fn) { fn(dataPtr, op.q, op.c, op.s, 0, halfN); return; }
        break;
      }
      case "u2x2": {
        const fn = isF64 ? ex.apply_u2x2_f64 : ex.apply_u2x2_f32;
        if (fn) { this.hdrF64.set(op.mat, 0); fn(dataPtr, op.q, 0, halfN); return; }
        break;
      }
      case "cx": {
        const fn = isF64 ? ex.apply_cx_f64 : ex.apply_cx_f32;
        if (fn) { fn(dataPtr, op.ctrl, op.tgt, 0, qtrN); return; }
        break;
      }
      case "cp": {
        const fn = isF64 ? ex.apply_cp_f64 : ex.apply_cp_f32;
        if (fn) { fn(dataPtr, op.q0, op.q1, op.cosL, op.sinL, 0, qtrN); return; }
        break;
      }
      case "cz": {
        const fn = isF64 ? ex.apply_cz_f64 : ex.apply_cz_f32;
        if (fn) { fn(dataPtr, op.q0, op.q1, 0, qtrN); return; }
        break;
      }
      case "swap": {
        const fn = isF64 ? ex.apply_swap_f64 : ex.apply_swap_f32;
        if (fn) { fn(dataPtr, op.q0, op.q1, 0, qtrN); return; }
        break;
      }
      case "xx": {
        const fn = isF64 ? ex.apply_xx_f64 : ex.apply_xx_f32;
        if (fn) { fn(dataPtr, op.q0, op.q1, op.theta, 0, qtrN); return; }
        break;
      }
      case "yy": {
        const fn = isF64 ? ex.apply_yy_f64 : ex.apply_yy_f32;
        if (fn) { fn(dataPtr, op.q0, op.q1, op.theta, 0, qtrN); return; }
        break;
      }
      case "zz": {
        const fn = isF64 ? ex.apply_zz_f64 : ex.apply_zz_f32;
        if (fn) { fn(dataPtr, op.q0, op.q1, op.theta, 0, qtrN); return; }
        break;
      }
      case "sub0110": {
        const fn = isF64 ? ex.apply_sub0110_f64 : ex.apply_sub0110_f32;
        if (fn) {
          this.u2x2F64.set(op.mat);
          fn(dataPtr, this.u2x2Ptr, op.q0, op.q1, 0, qtrN);
          return;
        }
        break;
      }
      case "ccx": {
        const fn = isF64 ? ex.apply_mcx_f64 : ex.apply_mcx_f32;
        if (fn && n >= 3) {
          this._writeSorted([op.c0, op.c1, op.tgt]);
          fn(dataPtr, 3, (1 << op.c0) | (1 << op.c1), 1 << op.tgt, 0, 1 << (n - 3));
          return;
        }
        break;
      }
      case "cswap": {
        const fn = isF64 ? ex.apply_cswap_f64 : ex.apply_cswap_f32;
        if (fn && n >= 3) {
          this._writeSorted([op.ctrl, op.q0, op.q1]);
          fn(dataPtr, 1 << op.q0, 1 << op.q1, 1 << op.ctrl, 0, 1 << (n - 3));
          return;
        }
        break;
      }
      case "mcx": {
        const fn = isF64 ? ex.apply_mcx_f64 : ex.apply_mcx_f32;
        if (fn && op.allQubits.length <= 30) {
          this._writeSorted(op.allQubits);
          fn(dataPtr, op.allQubits.length, op.onesMask, 1 << op.tgt, 0, 1 << (n - op.allQubits.length));
          return;
        }
        break;
      }
      case "cu2x2": {
        const fn = isF64 ? ex.apply_controlled_u2x2_f64 : ex.apply_controlled_u2x2_f32;
        if (fn && op.allQubits.length <= 30) {
          this.hdrF64.set(op.mat, 0);
          this._writeSorted(op.allQubits);
          fn(dataPtr, op.allQubits.length, op.onesMask, 1 << op.tgt, 0, 1 << (n - op.allQubits.length));
          return;
        }
        break;
      }
      case "diagn": {
        const fn = isF64 ? ex.apply_diag_n_f64 : ex.apply_diag_n_f32;
        if (fn && op.qubits.length <= 5) {
          this.hdrF64.set(op.diag, 0);
          this._writeSortedAndOffsets(op.qubits);
          fn(dataPtr, op.qubits.length, 0, 1 << (n - op.qubits.length));
          return;
        }
        break;
      }
      case "matn": {
        const fn2 = isF64 ? ex.apply_mat_2q_f64 : ex.apply_mat_2q_f32;
        if (op.qubits.length === 2 && fn2) {
          this.hdrF64.set(op.mat, 0);
          fn2(dataPtr, op.qubits[0], op.qubits[1], 0, qtrN);
          return;
        }
        const fnN = isF64 ? ex.apply_mat_n_f64 : ex.apply_mat_n_f32;
        if (fnN && op.qubits.length <= 4) {
          this.hdrF64.set(op.mat, 0);
          this._writeSortedAndOffsets(op.qubits);
          fnN(dataPtr, op.qubits.length, HDR_SCRATCH_BYTES, 0, 1 << (n - op.qubits.length));
          return;
        }
        break;
      }
      case "dm_depolarize1q": {
        const fn = isF64 ? ex.dm_depolarize1q_f64 : ex.dm_depolarize1q_f32;
        if (fn) {
          const p = op.p;
          fn(dataPtr, op.q, op.qCol, 1 - p * 0.5, p * 0.5, 1 - p, 0, qtrN);
          return;
        }
        break;
      }
      case "dm_reset": {
        const fn = isF64 ? ex.dm_reset1q_f64 : ex.dm_reset1q_f32;
        if (fn) {
          fn(dataPtr, op.q, op.qCol ?? (op.q + (n >> 1)), 0, qtrN);
          return;
        }
        break;
      }
      case "dm_depolarize2q": {
        const fn = isF64 ? ex.dm_depolarize2q_f64 : ex.dm_depolarize2q_f32;
        if (fn && n >= 4) {
          const p = op.p;
          fn(dataPtr, op.q0, op.q1, op.q0Col, op.q1Col, 1 - p, 0.25 * p, 0, 1 << (n - 4));
          return;
        }
        break;
      }
      case "dm_cx_depol2q": {
        const fn = isF64 ? ex.dm_cx_depol2q_f64 : ex.dm_cx_depol2q_f32;
        if (fn && n >= 4) {
          const p = op.p || 0;
          fn(dataPtr, op.ctrl, op.tgt, op.ctrlCol, op.tgtCol, 1 - p, 0.25 * p, p !== 0 ? 1 : 0, 0, 1 << (n - 4));
          return;
        }
        break;
      }
      case "dm_cp2q": {
        const fn = isF64 ? ex.dm_cp2q_f64 : ex.dm_cp2q_f32;
        if (fn && n >= 4) {
          fn(dataPtr, op.q0, op.q1, op.q0Col, op.q1Col, op.cosL, op.sinL, 0, 1 << (n - 4));
          return;
        }
        break;
      }
      case "dm_swap2q": {
        const fn = isF64 ? ex.dm_swap2q_f64 : ex.dm_swap2q_f32;
        if (fn && n >= 4) {
          fn(dataPtr, op.q0, op.q1, op.q0Col, op.q1Col, 0, 1 << (n - 4));
          return;
        }
        break;
      }
      case "dm_fused_cx_2q": {
        const fn = isF64 ? ex.dm_fused_cx_2q_f64 : ex.dm_fused_cx_2q_f32;
        if (fn && n >= 4) {
          if (op.sC) this.hdrF64.set(op.sC, 0);
          if (op.sT) this.hdrF64.set(op.sT, 32);
          const p = op.p || 0;
          const flags = (op.sC ? 1 : 0) | (op.sT ? 2 : 0) | (p !== 0 ? 4 : 0);
          fn(dataPtr, op.ctrl, op.tgt, op.ctrlCol, op.tgtCol, 1 - p, 0.25 * p, flags, HDR_SCRATCH_BYTES, 0, 1 << (n - 4));
          return;
        }
        break;
      }
      default:
        break;
    }

    // Fallback to JS kernel on the exact same memory view
    applyOpOnViewJS(op, view, n);
  }

  /**
   * Compute marginal probability P(q == 1) using WASM SIMD if available.
   */
  qubitProb1(stateBuffer, q) {
    const n = stateBuffer.numQubits;
    const isF64 = stateBuffer.precision === "float64";
    const view = stateBuffer.refreshView();
    if (this.ensureInstance(stateBuffer.wasmMemory)) {
      const ex = this.instance.exports;
      const fn = isF64 ? ex.qubit_prob1_f64 : ex.qubit_prob1_f32;
      if (fn) {
        return fn(WASM_HEADER_BYTES, q, 0, 1 << (n - 1));
      }
    }
    const N = 1 << n;
    const stride = 1 << q;
    const step = stride << 1;
    let p = 0;
    for (let base = stride; base < N; base += step) {
      const end = base + stride;
      for (let j = base; j < end; j++) {
        const idx = j * 2;
        const r = view[idx];
        const im = view[idx + 1];
        p += r * r + im * im;
      }
    }
    return p;
  }

  /**
   * Compute total norm sum |amp|^2 using WASM SIMD if available.
   */
  norm(stateBuffer) {
    const n = stateBuffer.numQubits;
    const isF64 = stateBuffer.precision === "float64";
    const view = stateBuffer.refreshView();
    const N = 1 << n;
    if (this.ensureInstance(stateBuffer.wasmMemory)) {
      const ex = this.instance.exports;
      const fn = isF64 ? ex.sum_prob_range_f64 : ex.sum_prob_range_f32;
      if (fn) {
        return fn(WASM_HEADER_BYTES, 0, N);
      }
    }
    let acc = 0;
    for (let i = 0; i < N * 2; i += 2) {
      const r = view[i];
      const im = view[i + 1];
      acc += r * r + im * im;
    }
    return acc;
  }
}

/**
 * Execute an IR gate op directly on a Float64Array / Float32Array view using JS kernels.
 */
export function applyOpOnViewJS(op, view, numQubits) {
  switch (op.kind) {
    case "nop":
    case "barrier":
      return;
    case "x": jsKernels.applyX(view, numQubits, op.q); return;
    case "y": jsKernels.applyY(view, numQubits, op.q); return;
    case "z": jsKernels.applyZ(view, numQubits, op.q); return;
    case "s": jsKernels.applyS(view, numQubits, op.q, 1); return;
    case "sdg": jsKernels.applyS(view, numQubits, op.q, -1); return;
    case "phase1q": jsKernels.applyPhase1Q(view, numQubits, op.q, op.cosL, op.sinL); return;
    case "h": jsKernels.applyH(view, numQubits, op.q); return;
    case "rx": jsKernels.applyRX(view, numQubits, op.q, op.c, op.s); return;
    case "ry": jsKernels.applyRY(view, numQubits, op.q, op.c, op.s); return;
    case "rz": jsKernels.applyRZ(view, numQubits, op.q, op.c, op.s); return;
    case "u2x2": jsKernels.apply1QMatrix(view, numQubits, op.q, op.mat); return;
    case "cx": jsKernels.applyCX(view, numQubits, op.ctrl, op.tgt); return;
    case "cz": jsKernels.applyCZ(view, numQubits, op.q0, op.q1); return;
    case "cp": jsKernels.applyCP(view, numQubits, op.q0, op.q1, op.cosL, op.sinL); return;
    case "swap": jsKernels.applySwap(view, numQubits, op.q0, op.q1); return;
    case "ccx": jsKernels.applyCCX(view, numQubits, op.c0, op.c1, op.tgt); return;
    case "cswap": jsKernels.applyCSwap(view, numQubits, op.ctrl, op.q0, op.q1); return;
    case "mcx": jsKernels.applyMCX(view, numQubits, op.ctrls, op.tgt, op.ctrlValMask); return;
    case "cu2x2": jsKernels.applyControlled1Q(view, numQubits, op.ctrls, op.tgt, op.mat, op.ctrlValMask); return;
    case "xx": jsKernels.applyXX(view, numQubits, op.q0, op.q1, op.c, op.s); return;
    case "yy": jsKernels.applyYY(view, numQubits, op.q0, op.q1, op.c, op.s); return;
    case "zz": jsKernels.applyZZ(view, numQubits, op.q0, op.q1, op.c, op.s); return;
    case "sub0110": jsKernels.applySubspace0110(view, numQubits, op.q0, op.q1, op.mat); return;
    case "diagn": jsKernels.applyDiagonalN(view, numQubits, op.qubits, op.diag); return;
    case "matn": jsKernels.applyMatrixN(view, numQubits, op.qubits, op.mat); return;
    case "dm_depolarize1q": applyDMDepolarize1Q(view, numQubits >> 1, op.q, op.p); return;
    case "dm_reset": applyDMResetQubit(view, numQubits >> 1, op.q); return;
    case "dm_depolarize2q": applyDMDepolarize2Q(view, numQubits >> 1, op.q0, op.q1, op.p); return;
    case "dm_cx_depol2q": applyDMCXDepol2Q(view, numQubits >> 1, op.ctrl, op.tgt, op.p || 0); return;
    case "dm_cp2q": applyDMCP2Q(view, numQubits >> 1, op.q0, op.q1, op.cosL, op.sinL); return;
    case "dm_swap2q": applyDMSwap2Q(view, numQubits >> 1, op.q0, op.q1); return;
    case "dm_fused_cx_2q": applyDMFusedCX2Q(view, numQubits >> 1, op.ctrl, op.tgt, op.sC, op.sT, op.p || 0); return;
    default:
      throw new Error(`Unsupported kernel op kind "${op.kind}".`);
  }
}
