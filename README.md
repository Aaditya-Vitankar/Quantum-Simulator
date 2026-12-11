# Quantum Statevector Simulator

A standalone, zero-dependency, browser-native **Quantum Statevector Simulator** combining a Qiskit Aer-inspired execution engine (`Float64`/`Float32` TypedArrays, precompiled WebAssembly `v128` SIMD, `SharedArrayBuffer` Worker Threads, optional WebGPU compute shaders, IR gate fusion, and single-pass `O(2^n + shots log shots)` sampling) with a full-featured `QuantumCircuit` modeling, import/export, and analysis API.

---

## Key Capabilities

- **Full `QuantumCircuit` Modeling & Simulation Toolkit:** 2D column-by-wire circuit builder, 55 built-in gates, recursive-descent expression parameters, global symbolic `params`, custom subcircuit gates, multi-controlled `MCX`/`MCU1` generators, classical registers (`cregs`), conditional `if(creg==val)` execution, mid-circuit measurement/reset, pure-state & entanglement analytics, 6 circuit importers, and 18+ framework/diagram exporters.
- **Hardware-Adaptive Execution (`backend: "auto"`):**
  - `js` — sub-microsecond TypedArray kernels for small circuits (`<= 7` qubits) and universal fallback.
  - `wasm` & `wasm-simd` — precompiled WebAssembly linear memory + `f64x2`/`f32x4` SIMD kernels.
  - `wasm-threads` — `SharedArrayBuffer` Web Workers / Node `worker_threads` parallel execution (`runAsync()`).
  - `webgpu` — WGSL GPU compute shaders for large `float32` circuits (`runAsync()`).
- **Memory & Precision Controls:** `float64` (`16 B/amplitude`, default, up to `26` qubits in `1 GiB`) or optional `float32` (`8 B/amplitude`, enabling WebGPU & up to `27+` qubits), host memory probing, aligned pooling via `StateBuffer`, explicit `.dispose()`, and typed `MemoryLimitError` guards.
- **Typed Strict Error Handling:** Zero silent failures — throws `ValidationError`, `UnsupportedOperationError`, `MemoryLimitError`, `NumericalValidationError`, `ExecutionTimeoutError`, or `CapabilityError` (with optional `errorCallback` collection on circuit importers).

---

## Quick Start

### Node.js (ESM)

```js
import QuantumCircuit from "quantum-statevector-simulator"; // or "./src/index.js"

const bell = new QuantumCircuit(2);
bell.appendGate("h", 0);
bell.appendGate("cx", [0, 1]);
bell.run(null, { seed: 42 });

console.log(bell.probabilities());         // [0.5, 0.5]
console.log(bell.measureAllMultishot(1000)); // { "11": 520, "00": 480 }
console.log(bell.stats);                   // { duration, start, end, backend, ... }
bell.dispose();
```

### Node.js (CommonJS)

```js
const QuantumCircuit = require("quantum-statevector-simulator"); // resolves ./dist/quantum-simulator.umd.cjs
const { detectCapabilities } = QuantumCircuit;

const qc = new QuantumCircuit(2);
qc.appendGate("h", 0);
qc.appendGate("cx", [0, 1]);
qc.run();
console.log(qc.stateAsString(true));
```

### Browser (`<script>` UMD Global)

```html
<script src="dist/quantum-simulator.umd.js"></script>
<script>
  const qc = new QuantumCircuit(2);
  qc.appendGate("h", 0);
  qc.appendGate("cx", [0, 1]);
  qc.run();
  console.log(qc.probabilities());
</script>
```

### Browser / Large Circuits (Async ES Module)

```html
<script type="module">
  import QuantumCircuit from "./dist/quantum-simulator.js";

  await QuantumCircuit.ready();
  const qc = new QuantumCircuit(16);
  qc.appendGate("h", 0);
  for (let i = 0; i < 15; i++) qc.appendGate("cx", [i, i + 1]);

  await qc.runAsync(null, { backend: "auto", precision: "float64" });
  console.log(qc.stats);
  qc.dispose();
</script>
```

> Serve with `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` headers to unlock `wasm-threads` (`SharedArrayBuffer`) in browsers; without cross-origin isolation, `"auto"` degrades cleanly to `wasm-simd` / `wasm` / `js`.

---

## Documentation

- **[Complete User & API Manual](docs/MANUAL.md)** — Step-by-step tutorials, full `QuantumCircuit` property/method request & response reference (verified outputs), all 55 built-in gates, 6 importers, 18+ exporters (OpenQASM 2.0, Quil, Qobj, IonQ, Quirk, Qiskit, CUDA-Q, QuEST, PyQuil, AQASM/PyAQASM, Cirq, TFQ, Q#, Braket, SVG), backend selection, memory sizing, numerical/security guarantees, and error catalog.
- **[Technical Architecture](docs/ARCHITECTURE.md)** — Internal IR, memory layout, WASM SIMD/worker kernels, exporter layer, optimizer, and bundle targets.
- **[Benchmark & Scaling Report](docs/BENCHMARKS.md)** — 1–27 qubit × 1–1000 depth sweep vs Qiskit Aer & Qiskit `Statevector`, plus internal `JS` / `WASM-SIMD` / `WASM-Threads` scaling benchmarks.

---

## Project Scripts

```bash
npm run build         # Compile WASM binaries and build dist/ bundles (ESM, UMD JS, UMD CJS)
npm test              # Run automated unit, backend, and optional differential test suite
npm run test:browser  # Run headless cross-browser verification (Chrome, Edge, Firefox)
npm run bench         # Run internal performance & backend scaling benchmarks
```
