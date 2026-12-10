/**
 * Public entry point for the Quantum Statevector Simulator.
 * Exposes QConvert / QuantumCircuit-compatible default & named exports,
 * plus capability probe, error classes, and hardware backend warmup helpers.
 */

import { QuantumCircuit, registerAsyncBackends } from "./compat/quantum-circuit.js";
import { detectCapabilities, refineHostCapabilitiesAsync } from "./memory/capability-probe.js";
import { estimateStatevectorMemory, StateBuffer } from "./memory/state-buffer.js";
import { warmUpWasmAsync } from "./kernels/wasm-backend.js";
import { createWorkerExecutor } from "./workers/worker-runtime.js";
import { createWebGPUExecutor } from "./workers/webgpu-backend.js";
import * as errors from "./errors.js";

registerAsyncBackends({
  workerExecutor: createWorkerExecutor,
  webgpuExecutor: createWebGPUExecutor
});

export {
  QuantumCircuit,
  detectCapabilities,
  refineHostCapabilitiesAsync,
  estimateStatevectorMemory,
  StateBuffer,
  warmUpWasmAsync,
  errors
};

export * from "./errors.js";

export default QuantumCircuit;
