/**
 * Adaptive Hardware-Aware Backend Selector.
 * Chooses optimal execution backend (`js`, `wasm`, `wasm-simd`, `wasm-threads`, `webgpu`)
 * based on detected runtime capabilities, circuit size, precision, and sync/async mode.
 */

import { detectCapabilities } from "../memory/capability-probe.js";
import { WasmExecutor, applyOpOnViewJS, getOrCompileWasmSync, compileWasmVariantAsync } from "../kernels/wasm-backend.js";
import { CapabilityError, ValidationError } from "../errors.js";

export const VALID_BACKENDS = Object.freeze([
  "auto",
  "js",
  "wasm",
  "wasm-simd",
  "wasm-threads",
  "webgpu"
]);

/**
 * Select the best backend for the given circuit parameters and capabilities.
 * @param {object} params
 * @param {number} params.numQubits
 * @param {number} params.opCount
 * @param {boolean} params.isAsync
 * @param {"float32"|"float64"} [params.precision="float64"]
 * @param {string} [params.requestedBackend="auto"]
 * @param {number} [params.parallelThreshold=16]
 * @param {boolean} [params.hasWorkerPool=false]
 * @param {boolean} [params.hasWebGPUExecutor=false]
 * @returns {{ backend: string, storageMode: "arraybuffer"|"wasm"|"wasm-shared", reason: string }}
 */
export function selectBackend({
  numQubits,
  opCount = 0,
  isAsync = false,
  precision = "float64",
  requestedBackend = "auto",
  parallelThreshold = 16,
  hasWorkerPool = false,
  hasWebGPUExecutor = false
}) {
  if (!VALID_BACKENDS.includes(requestedBackend)) {
    throw new ValidationError(
      `Unsupported backend "${requestedBackend}". Valid choices: ${VALID_BACKENDS.join(", ")}.`
    );
  }
  if (precision !== "float64" && precision !== "float32") {
    throw new ValidationError(
      `Unsupported precision "${precision}". Valid choices: float64, float32.`
    );
  }

  const caps = detectCapabilities();

  if (requestedBackend === "js") {
    return { backend: "js", storageMode: "arraybuffer", reason: "explicit-js" };
  }

  if (requestedBackend === "wasm") {
    if (!caps.hasWasm) throw new CapabilityError("WebAssembly is not supported in this runtime.");
    if (!getOrCompileWasmSync("scalar") && !isAsync) {
      return { backend: "js", storageMode: "arraybuffer", reason: "wasm-sync-compile-fallback" };
    }
    return { backend: "wasm", storageMode: "wasm", reason: "explicit-wasm" };
  }

  if (requestedBackend === "wasm-simd") {
    if (!caps.hasWasmSimd) throw new CapabilityError("WebAssembly SIMD is not supported in this runtime.");
    return { backend: "wasm-simd", storageMode: "wasm", reason: "explicit-wasm-simd" };
  }

  if (requestedBackend === "wasm-threads") {
    if (!caps.hasMultithreading) {
      throw new CapabilityError("WebAssembly multithreading (SharedArrayBuffer + Workers) is not available.");
    }
    if (!isAsync) {
      throw new CapabilityError('Backend "wasm-threads" requires async execution via runAsync().');
    }
    return { backend: "wasm-threads", storageMode: "wasm-shared", reason: "explicit-wasm-threads" };
  }

  if (requestedBackend === "webgpu") {
    if (!caps.hasWebGPU || !hasWebGPUExecutor) {
      throw new CapabilityError("WebGPU is not available in this runtime.");
    }
    if (!isAsync) {
      throw new CapabilityError('Backend "webgpu" requires async execution via runAsync().');
    }
    return { backend: "webgpu", storageMode: "arraybuffer", reason: "explicit-webgpu" };
  }

  // ---- Adaptive automatic selection ("auto") ----
  // Small circuits (<= 7 qubits, <= 128 amplitudes): JS TypedArray avoids WASM/IPC call overhead
  if (numQubits <= 7) {
    return { backend: "js", storageMode: "arraybuffer", reason: "small-circuit-js" };
  }

  // Async WebGPU: beneficial for deep float32 workloads >= 22 qubits when GPU buffer limits accommodate
  if (isAsync && precision === "float32" && caps.webgpuAvailable && hasWebGPUExecutor && numQubits >= 22 && opCount >= 80) {
    const neededBytes = Math.pow(2, numQubits) * 8;
    const maxGpuBytes = caps.webgpuLimits?.maxStorageBufferBindingSize || 0;
    if (neededBytes <= maxGpuBytes) {
      return { backend: "webgpu", storageMode: "arraybuffer", reason: "adaptive-webgpu-f32" };
    }
  }

  // Async multi-threaded WASM SIMD over SharedArrayBuffer when statevector >= parallelThreshold and cores > 1
  if (isAsync && hasWorkerPool && caps.hasMultithreading && caps.logicalCores > 1 && numQubits >= parallelThreshold) {
    return { backend: "wasm-threads", storageMode: "wasm-shared", reason: "adaptive-wasm-threads" };
  }

  // Single-threaded WASM SIMD
  if (caps.hasWasmSimd) {
    if (isAsync || getOrCompileWasmSync("simd")) {
      return { backend: "wasm-simd", storageMode: "wasm", reason: "adaptive-wasm-simd" };
    }
  }

  // Baseline scalar WASM
  if (caps.hasWasm) {
    if (isAsync || getOrCompileWasmSync("scalar")) {
      return { backend: "wasm", storageMode: "wasm", reason: "adaptive-wasm-scalar" };
    }
  }

  return { backend: "js", storageMode: "arraybuffer", reason: "fallback-js" };
}

export async function ensureBackendReadyAsync(backend) {
  if (backend === "wasm-simd") await compileWasmVariantAsync("simd");
  else if (backend === "wasm-threads") await compileWasmVariantAsync("simdThreads");
  else if (backend === "wasm") await compileWasmVariantAsync("scalar");
}

const syncExecutorCache = {
  simd: null,
  scalar: null
};

export function createSyncExecutor(backend) {
  if (backend === "wasm-simd") {
    if (!syncExecutorCache.simd) syncExecutorCache.simd = new WasmExecutor("simd");
    return syncExecutorCache.simd;
  }
  if (backend === "wasm") {
    if (!syncExecutorCache.scalar) syncExecutorCache.scalar = new WasmExecutor("scalar");
    return syncExecutorCache.scalar;
  }
  return {
    applyOp(op, stateBuffer) {
      applyOpOnViewJS(op, stateBuffer.refreshView(), stateBuffer.numQubits);
    }
  };
}
