/**
 * Statevector (2^n) and Density Matrix (4^n) memory estimation,
 * aligned buffer management, reuse pooling, and safety checks.
 */

import { MemoryLimitError, ValidationError } from "../errors.js";
import { detectCapabilities } from "./capability-probe.js";

export const WASM_PAGE_BYTES = 65536;
export const WASM_HEADER_BYTES = 32768; // Reserve 32 KiB header for matrices, expanded SIMD pairs, offsets & per-worker scratch

/**
 * Compute required memory in bytes for a statevector of `numQubits` at `precision`.
 * Uses floating-point powers of 2 so n >= 30 never overflows 32-bit bitshifts.
 * @param {number} numQubits
 * @param {"float32"|"float64"} [precision="float64"]
 * @returns {{ numAmplitudes: number, bytesPerAmplitude: number, totalBytes: number }}
 */
export function estimateStatevectorMemory(numQubits, precision = "float64") {
  if (!Number.isInteger(numQubits) || numQubits < 0) {
    throw new ValidationError(`Invalid qubit count: ${numQubits}. Expected non-negative integer.`);
  }
  if (precision !== "float64" && precision !== "float32") {
    throw new ValidationError(`Unsupported precision "${precision}". Expected "float32" or "float64".`);
  }
  if (numQubits > 50) {
    throw new MemoryLimitError(`Requested ${numQubits} qubits exceeds practical classical statevector memory limits.`);
  }
  const bytesPerAmplitude = precision === "float64" ? 16 : 8;
  const numAmplitudes = Math.pow(2, numQubits);
  const totalBytes = numAmplitudes * bytesPerAmplitude;
  return { numAmplitudes, bytesPerAmplitude, totalBytes };
}

/**
 * Compute required memory in bytes for an n-qubit density matrix (4^n = 2^(2n) complex entries).
 * @param {number} numQubits
 * @param {"float32"|"float64"} [precision="float64"]
 * @returns {{ numEntries: number, bytesPerEntry: number, totalBytes: number }}
 */
export function estimateDensityMatrixMemory(numQubits, precision = "float64") {
  if (!Number.isInteger(numQubits) || numQubits < 0) {
    throw new ValidationError(`Invalid qubit count: ${numQubits}. Expected non-negative integer.`);
  }
  if (precision !== "float64" && precision !== "float32") {
    throw new ValidationError(`Unsupported precision "${precision}". Expected "float32" or "float64".`);
  }
  if (numQubits > 25) {
    throw new MemoryLimitError(`Requested ${numQubits} qubits exceeds practical classical density matrix memory limits.`);
  }
  const bytesPerEntry = precision === "float64" ? 16 : 8;
  const numEntries = Math.pow(2, 2 * numQubits);
  const totalBytes = numEntries * bytesPerEntry;
  return { numEntries, bytesPerEntry, totalBytes };
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(2)} KiB`;
  return `${bytes} B`;
}

/**
 * Manages a reusable, aligned interleaved typed array statevector buffer,
 * backed either by standard ArrayBuffer, SharedArrayBuffer, or WebAssembly.Memory.
 */
export class StateBuffer {
  constructor() {
    this.numQubits = 0;
    this.logicalQubits = 0;
    this.isDensityMatrix = false;
    this.numAmplitudes = 0;
    this.precision = "float64";
    this.storageType = "none"; // "arraybuffer" | "wasm" | "wasm-shared"
    this.wasmMemory = null;
    this.dataOffsetBytes = 0;
    this.view = null; // Float32Array | Float64Array covering exactly 2 * numAmplitudes floats
    this.capacityBytes = 0;
  }

  /**
   * Ensure the buffer holds at least `numQubits` amplitudes of `precision` using `mode`.
   * Reuses existing underlying storage whenever compatible and large enough.
   * @param {number} numQubits
   * @param {"float32"|"float64"} [precision="float64"]
   * @param {"arraybuffer"|"wasm"|"wasm-shared"} [mode="arraybuffer"]
   * @param {object} [limits]
   */
  allocate(numQubits, precision = "float64", mode = "arraybuffer", limits = {}) {
    const est = estimateStatevectorMemory(numQubits, precision);
    const caps = detectCapabilities();

    const maxQubits = typeof limits.maxQubits === "number" ? limits.maxQubits : 26;
    if (numQubits > maxQubits) {
      throw new MemoryLimitError(
        `Circuit requires ${numQubits} qubits (${formatBytes(est.totalBytes)}), exceeding configured maxQubits=${maxQubits}.`,
        { numQubits, requiredBytes: est.totalBytes, maxQubits }
      );
    }

    const maxMemoryBytes = typeof limits.maxMemoryBytes === "number"
      ? limits.maxMemoryBytes
      : caps.maxSafeMemoryBytes;

    if (est.totalBytes > maxMemoryBytes) {
      throw new MemoryLimitError(
        `Statevector for ${numQubits} qubits (${precision}) requires ${formatBytes(est.totalBytes)}, exceeding safe memory limit of ${formatBytes(maxMemoryBytes)}.`,
        { numQubits, precision, requiredBytes: est.totalBytes, maxMemoryBytes }
      );
    }

    if ((mode === "wasm" || mode === "wasm-shared") && est.totalBytes + WASM_HEADER_BYTES > caps.wasmMaxMemoryBytes) {
      throw new MemoryLimitError(
        `Statevector for ${numQubits} qubits (${formatBytes(est.totalBytes)}) exceeds 32-bit WebAssembly linear memory limit (${formatBytes(caps.wasmMaxMemoryBytes)}).`,
        { numQubits, requiredBytes: est.totalBytes }
      );
    }

    // Reuse existing buffer if compatible and sufficient capacity
    const floatCount = est.numAmplitudes * 2;
    const TypedArrayCtor = precision === "float64" ? Float64Array : Float32Array;

    if (mode === "arraybuffer" && this.storageType === "arraybuffer" && this.view && this.view.buffer.byteLength >= est.totalBytes) {
      if (this.precision === precision && this.view.length === floatCount) {
        this.numQubits = numQubits;
        this.numAmplitudes = est.numAmplitudes;
        return this.view;
      }
      this.view = new TypedArrayCtor(this.view.buffer, 0, floatCount);
      this.numQubits = numQubits;
      this.numAmplitudes = est.numAmplitudes;
      this.precision = precision;
      return this.view;
    }

    if ((mode === "wasm" || mode === "wasm-shared") && this.storageType === mode && this.wasmMemory) {
      const neededTotal = WASM_HEADER_BYTES + est.totalBytes;
      if (this.wasmMemory.buffer.byteLength < neededTotal) {
        const extraPages = Math.ceil((neededTotal - this.wasmMemory.buffer.byteLength) / WASM_PAGE_BYTES);
        try {
          this.wasmMemory.grow(extraPages);
        } catch (err) {
          throw new MemoryLimitError(
            `Failed to grow WebAssembly memory to ${formatBytes(neededTotal)} for ${numQubits} qubits: ${err.message}`,
            { numQubits, requiredBytes: neededTotal }
          );
        }
      }
      this.dataOffsetBytes = WASM_HEADER_BYTES;
      this.view = new TypedArrayCtor(this.wasmMemory.buffer, WASM_HEADER_BYTES, floatCount);
      this.numQubits = numQubits;
      this.numAmplitudes = est.numAmplitudes;
      this.precision = precision;
      this.capacityBytes = this.wasmMemory.buffer.byteLength;
      return this.view;
    }

    // Fresh allocation
    this.dispose();

    try {
      if (mode === "wasm" || mode === "wasm-shared") {
        const totalBytes = WASM_HEADER_BYTES + est.totalBytes;
        const pages = Math.max(1, Math.ceil(totalBytes / WASM_PAGE_BYTES));
        const shared = mode === "wasm-shared";
        const preferredMaxPages = shared
          ? Math.min(32768, Math.max(pages, 16384))
          : Math.min(32768, Math.max(pages * 4, 256)); // avoid 1 GiB VA reservation on small unshared circuits
        let mem;
        try {
          mem = new WebAssembly.Memory({ initial: pages, maximum: preferredMaxPages, shared });
        } catch {
          // Fallback to exact page maximum if platform restricts virtual address reservation
          mem = new WebAssembly.Memory({ initial: pages, maximum: pages, shared });
        }
        this.wasmMemory = mem;
        this.storageType = mode;
        this.dataOffsetBytes = WASM_HEADER_BYTES;
        this.view = new TypedArrayCtor(this.wasmMemory.buffer, WASM_HEADER_BYTES, floatCount);
        this.capacityBytes = this.wasmMemory.buffer.byteLength;
      } else {
        const buf = new ArrayBuffer(est.totalBytes);
        this.storageType = "arraybuffer";
        this.dataOffsetBytes = 0;
        this.view = new TypedArrayCtor(buf, 0, floatCount);
        this.capacityBytes = est.totalBytes;
      }
    } catch (err) {
      this.dispose();
      throw new MemoryLimitError(
        `Memory allocation failed for ${numQubits} qubits (${formatBytes(est.totalBytes)}): ${err.message}`,
        { numQubits, requiredBytes: est.totalBytes }
      );
    }

    this.numQubits = numQubits;
    this.logicalQubits = numQubits;
    this.isDensityMatrix = false;
    this.numAmplitudes = est.numAmplitudes;
    this.precision = precision;
    return this.view;
  }

  /**
   * Allocate an n-qubit density matrix mapped onto 2*n vectorized indices (4^n complex entries).
   * Enforces default maxQubits=13 unless overridden via limits.maxQubits.
   * @param {number} numQubits
   * @param {"float32"|"float64"} [precision="float64"]
   * @param {"arraybuffer"|"wasm"|"wasm-shared"} [mode="arraybuffer"]
   * @param {object} [limits]
   */
  allocateDensityMatrix(numQubits, precision = "float64", mode = "arraybuffer", limits = {}) {
    const maxQubits = typeof limits.maxQubits === "number" ? limits.maxQubits : 13;
    const est = estimateDensityMatrixMemory(numQubits, precision);
    if (numQubits > maxQubits) {
      throw new MemoryLimitError(
        `Density matrix for ${numQubits} qubits (${formatBytes(est.totalBytes)}) exceeds configured maxQubits=${maxQubits}.`,
        { numQubits, requiredBytes: est.totalBytes, maxQubits }
      );
    }
    const doubledLimits = {
      ...limits,
      maxQubits: maxQubits * 2
    };
    const view = this.allocate(2 * numQubits, precision, mode, doubledLimits);
    this.logicalQubits = numQubits;
    this.isDensityMatrix = true;
    return view;
  }

  /**
   * Initialize density matrix to |basisIndex><basisIndex| (default |0...0><0...0|).
   * @param {number} [basisIndex=0]
   */
  initDensityBasisState(basisIndex = 0) {
    const view = this.refreshView();
    if (!view) return;
    view.fill(0);
    const dim = Math.pow(2, this.logicalQubits);
    if (basisIndex >= 0 && basisIndex < dim) {
      const flatIdx = basisIndex * dim + basisIndex;
      view[flatIdx * 2] = 1;
    }
  }

  /**
   * Ensure the view stays synced after WebAssembly.Memory.grow().
   */
  refreshView() {
    if ((this.storageType === "wasm" || this.storageType === "wasm-shared") && this.wasmMemory) {
      const floatCount = this.numAmplitudes * 2;
      const TypedArrayCtor = this.precision === "float64" ? Float64Array : Float32Array;
      if (!this.view || this.view.buffer !== this.wasmMemory.buffer) {
        this.view = new TypedArrayCtor(this.wasmMemory.buffer, this.dataOffsetBytes, floatCount);
      }
    }
    return this.view;
  }

  /**
   * Initialize statevector to |basisIndex> (default |0...0>).
   * @param {number} [basisIndex=0]
   */
  initBasisState(basisIndex = 0) {
    const view = this.refreshView();
    if (!view) return;
    view.fill(0);
    if (basisIndex >= 0 && basisIndex < this.numAmplitudes) {
      view[basisIndex * 2] = 1;
    }
  }

  /**
   * Release references to allocated memory so GC can reclaim large arrays immediately.
   */
  dispose() {
    this.view = null;
    this.wasmMemory = null;
    this.storageType = "none";
    this.dataOffsetBytes = 0;
    this.capacityBytes = 0;
    this.numQubits = 0;
    this.logicalQubits = 0;
    this.isDensityMatrix = false;
    this.numAmplitudes = 0;
  }
}
