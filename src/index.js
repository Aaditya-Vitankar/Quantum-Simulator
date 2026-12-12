/**
 * Public entry point for the Quantum Statevector & Density Matrix Simulator.
 * Exposes `QuantumCircuit`, `NoiseModel`, quantum noise channel constructors,
 * memory/capability probes, error classes, and hardware backend warmup helpers.
 */

import { QuantumCircuit, registerAsyncBackends } from "./compat/quantum-circuit.js";
import { detectCapabilities, refineHostCapabilitiesAsync } from "./memory/capability-probe.js";
import { estimateStatevectorMemory, estimateDensityMatrixMemory, StateBuffer } from "./memory/state-buffer.js";
import { warmUpWasmAsync } from "./kernels/wasm-backend.js";
import { createWorkerExecutor } from "./workers/worker-runtime.js";
import { createWebGPUExecutor } from "./workers/webgpu-backend.js";
import {
  QuantumError,
  ReadoutError,
  pauliError,
  depolarizingError,
  bitFlipError,
  phaseFlipError,
  bitPhaseFlipError,
  amplitudeDampingError,
  phaseDampingError,
  thermalRelaxationError,
  resetError,
  coherentUnitaryError
} from "./noise/quantum-errors.js";
import { NoiseModel } from "./noise/noise-model.js";
import * as errors from "./errors.js";

registerAsyncBackends({
  workerExecutor: createWorkerExecutor,
  webgpuExecutor: createWebGPUExecutor
});

export {
  QuantumCircuit,
  NoiseModel,
  QuantumError,
  ReadoutError,
  pauliError,
  depolarizingError,
  bitFlipError,
  phaseFlipError,
  bitPhaseFlipError,
  amplitudeDampingError,
  phaseDampingError,
  thermalRelaxationError,
  resetError,
  coherentUnitaryError,
  detectCapabilities,
  refineHostCapabilitiesAsync,
  estimateStatevectorMemory,
  estimateDensityMatrixMemory,
  StateBuffer,
  warmUpWasmAsync,
  errors
};

export * from "./errors.js";

export default QuantumCircuit;
