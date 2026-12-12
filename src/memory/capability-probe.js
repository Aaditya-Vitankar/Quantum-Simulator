/**
 * Hardware and browser runtime capability detection.
 * Operates safely across browsers, Web Workers, and Node.js without static Node imports.
 */

const MINIMAL_WASM = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);

// Minimal WASM module containing one v128.const instruction
const MINIMAL_SIMD_WASM = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b,
  0x03, 0x02, 0x01, 0x00,
  0x0a, 0x16, 0x01, 0x14, 0x00, 0xfd, 0x0c,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0x0b
]);

// Minimal WASM module declaring shared memory (1..1 page)
const MINIMAL_THREADS_WASM = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  0x05, 0x04, 0x01, 0x03, 0x01, 0x01
]);

let cachedCapabilities = null;

export function isNodeEnvironment() {
  return typeof process !== "undefined" && !!process.versions && !!process.versions.node && typeof window === "undefined";
}

function getNavigatorSafe() {
  return typeof navigator !== "undefined" ? navigator : null;
}

function detectCores() {
  const nav = getNavigatorSafe();
  if (nav && typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency > 0) {
    return nav.hardwareConcurrency;
  }
  return 1;
}

function detectDeviceMemoryBytes() {
  const nav = getNavigatorSafe();
  if (nav && typeof nav.deviceMemory === "number" && nav.deviceMemory > 0) {
    // navigator.deviceMemory is bucketed in GB (e.g., 0.25 .. 8+)
    return nav.deviceMemory * 1024 * 1024 * 1024;
  }
  return 2 * 1024 * 1024 * 1024; // Conservative 2 GiB default when unreported
}

function detectWasmSimd() {
  if (typeof WebAssembly !== "object" || typeof WebAssembly.validate !== "function") {
    return false;
  }
  try {
    return WebAssembly.validate(MINIMAL_SIMD_WASM);
  } catch {
    return false;
  }
}

function detectSharedWasmMemory() {
  if (typeof SharedArrayBuffer === "undefined") return false;
  if (typeof Atomics === "undefined") return false;
  if (typeof globalThis !== "undefined" && "crossOriginIsolated" in globalThis && !isNodeEnvironment()) {
    if (!globalThis.crossOriginIsolated) return false;
  }
  if (typeof WebAssembly !== "object" || typeof WebAssembly.validate !== "function") {
    return false;
  }
  try {
    if (!WebAssembly.validate(MINIMAL_THREADS_WASM)) return false;
    const mem = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
    return mem.buffer instanceof SharedArrayBuffer;
  } catch {
    return false;
  }
}

/**
 * Detect synchronous runtime capabilities.
 * @returns {object}
 */
export function detectCapabilities() {
  if (cachedCapabilities) return cachedCapabilities;

  const isNode = isNodeEnvironment();
  const nav = getNavigatorSafe();
  const hasWasm = typeof WebAssembly === "object" && typeof WebAssembly.validate === "function" && WebAssembly.validate(MINIMAL_WASM);
  const hasWasmSimd = hasWasm && detectWasmSimd();
  const hasSharedMemory = detectSharedWasmMemory();
  const hasWorkers = isNode || (typeof Worker === "function" && typeof Blob === "function" && typeof URL === "function" && typeof URL.createObjectURL === "function");
  const hasMultithreading = hasWasm && hasSharedMemory && hasWorkers;
  const hasWebGPU = !!(nav && typeof nav.gpu === "object" && nav.gpu !== null && typeof nav.gpu.requestAdapter === "function");

  let logicalCores = detectCores();
  let totalSystemMemoryBytes = detectDeviceMemoryBytes();
  let platform = isNode ? process.platform : (nav?.platform || "browser");

  // Browser wasm32 memory cap is typically 2 GiB - 4 GiB; conservative 1.5 GiB safe cap unless Node reports more
  const defaultSafeCap = isNode ? 4 * 1024 * 1024 * 1024 : Math.min(2 * 1024 * 1024 * 1024, Math.floor(totalSystemMemoryBytes * 0.5));

  cachedCapabilities = {
    environment: isNode ? "node" : "browser",
    platform,
    hasWasm,
    hasWasmSimd,
    hasSharedMemory,
    hasWorkers,
    hasMultithreading,
    hasWebGPU,
    logicalCores,
    totalSystemMemoryBytes,
    maxSafeMemoryBytes: Math.max(256 * 1024 * 1024, defaultSafeCap),
    wasmMaxMemoryBytes: 2 * 1024 * 1024 * 1024, // 32-bit wasm safe ceiling (32768 pages)
    nodeChecked: false,
    webgpuChecked: false,
    webgpuAvailable: false,
    webgpuLimits: null
  };

  return cachedCapabilities;
}

/**
 * Refine Node.js host CPU/RAM details asynchronously without top-level Node module imports.
 */
export async function refineHostCapabilitiesAsync() {
  const caps = detectCapabilities();
  if (caps.environment === "node" && !caps.nodeChecked) {
    caps.nodeChecked = true;
    try {
      const os = await import("node:os");
      const cpus = os.cpus();
      if (cpus && cpus.length) {
        caps.logicalCores = cpus.length;
        caps.cpuModel = cpus[0].model;
      }
      const totalMem = os.totalmem();
      if (totalMem > 0) {
        caps.totalSystemMemoryBytes = totalMem;
        caps.maxSafeMemoryBytes = Math.min(8 * 1024 * 1024 * 1024, Math.floor(totalMem * 0.5));
      }
    } catch {
      // Ignore if restricted
    }
  }
  if (caps.hasWebGPU && !caps.webgpuChecked) {
    caps.webgpuChecked = true;
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
      if (adapter) {
        caps.webgpuAvailable = true;
        caps.webgpuLimits = {
          maxBufferSize: adapter.limits?.maxBufferSize || 268435456,
          maxStorageBufferBindingSize: adapter.limits?.maxStorageBufferBindingSize || 134217728,
          maxComputeWorkgroupSizeX: adapter.limits?.maxComputeWorkgroupSizeX || 256
        };
      }
    } catch {
      caps.webgpuAvailable = false;
    }
  }
  return caps;
}

export function resetCapabilitiesCache() {
  cachedCapabilities = null;
}
