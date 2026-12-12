# Quantum Statevector & Density Matrix Simulator — Complete User & API Manual

> **Package:** `quantum-statevector-simulator` (`v1.0.0`)  
> **Dependencies:** Zero runtime dependencies (pure JavaScript + precompiled WebAssembly `v128` SIMD + Web Workers + optional WebGPU)

---

## Table of Contents

1. [Overview](#1-overview)
2. [Installation & Distribution Targets](#2-installation--distribution-targets)
3. [Core Concepts & Conventions](#3-core-concepts--conventions)
4. [Quick Start & Step-by-Step Circuit Tutorials](#4-quick-start--step-by-step-circuit-tutorials)
5. [Complete API Request & Response Reference](#5-complete-api-request--response-reference)
   - [5.1 Constructor & Instance Properties](#51-constructor--instance-properties)
   - [5.2 Static Methods & Runtime Warm-Up](#52-static-methods--runtime-warm-up)
   - [5.3 Lifecycle, Reset & Engine Configuration](#53-lifecycle-reset--engine-configuration)
   - [5.4 Circuit Execution & Statistics (`run`, `runAsync`, `continue`, `stats`)](#54-circuit-execution--statistics-run-runasync-continue-stats)
   - [5.5 Circuit Grid Building & Editing](#55-circuit-grid-building--editing)
   - [5.6 Gate Inspection, Coupling Map & Global Parameters](#56-gate-inspection-coupling-map--global-parameters)
   - [5.7 Custom Gates, Multi-Controlled Gates & Partitioning](#57-custom-gates-multi-controlled-gates--partitioning)
   - [5.8 Quantum State Inspection & Direct State/Matrix Manipulation](#58-quantum-state-inspection--direct-statematrix-manipulation)
   - [5.9 Measurement, Multishot Sampling & Classical Registers](#59-measurement-multishot-sampling--classical-registers)
   - [5.10 Math & Matrix Utility Methods](#510-math--matrix-utility-methods)
   - [5.11 Native Circuit Serialization (`save` & `load`)](#511-native-circuit-serialization-save--load)
6. [Importers & Exporters Manual (6 Inputs, 18+ Targets)](#6-importers--exporters-manual-6-inputs-18-targets)
7. [Built-In Gate Reference (All 55 Gates & Directives)](#7-built-in-gate-reference-all-55-gates--directives)
8. [Hardware Adaptation, Backends & Memory Management](#8-hardware-adaptation-backends--memory-management)
9. [Numerical Precision, Determinism & Security Guarantees](#9-numerical-precision-determinism--security-guarantees)
10. [Error Handling & Troubleshooting Catalog](#10-error-handling--troubleshooting-catalog)
11. [Density Matrix & Quantum Noise Simulation](#11-density-matrix--quantum-noise-simulation)

---

## 1. Overview

`quantum-statevector-simulator` is a standalone, browser-native quantum statevector engine and circuit toolkit combining Qiskit Aer-class execution performance with a rich high-level `QuantumCircuit` programming model.

Key architectural capabilities:

- **Unified `QuantumCircuit` Interface**: Provides a 2D column-by-wire circuit builder, 55 built-in gates, safe expression parameters, custom subcircuits, multi-controlled gate generators, classical registers (`cregs`), conditional execution (`if(creg==val)`), state inspection methods, math utilities, 6 importers, and 18+ code/diagram exporters.
- **Zero-Allocation `O(2^n)` Engine**: Evolves interleaved `Float64Array` (`complex128`, default, supporting up to `26` qubits in `1 GiB`) or `Float32Array` (`complex64`, optional, enabling WebGPU & up to `27` qubits in `1 GiB`) statevectors in place using strided bitwise kernels, subspace controlled kernels (`O(2^{n-c})`), identity/barrier elimination, algebraic gate cancellation, topological commuting gate packing, diagonal fusion, and cost-modeled multi-qubit unitary fusion (`fusionMaxQubits = 4` default on CPU WASM/JS, capped at `2` on WebGPU).
- **Hardware-Adaptive Execution**: Automatically chooses between:
  - `js`: Fast `TypedArray` kernels for small circuits (`<= 7` qubits) or universal fallback.
  - `wasm`: Baseline 32-bit WebAssembly linear memory kernels.
  - `wasm-simd`: Precompiled WebAssembly `v128` SIMD (`f64x2` / `f32x4`) kernels.
  - `wasm-threads`: `SharedArrayBuffer` parallel Web Worker / Node `worker_threads` pool (via `runAsync()`).
  - `webgpu`: Optional WGSL compute shaders (`precision: "float32"`, via `runAsync()`).
- **Single-Pass Multishot Sampling**: Samples static circuits in `O(2^n + shots log shots)` time with a sorted uniform draw sweep, and automatically falls back to compiled-IR pooled re-execution for dynamic circuits containing mid-circuit measurements, resets, or classical control.

---

## 2. Installation & Distribution Targets

All distribution bundles reside in `dist/` alongside ESM/CJS entry points in `src/`. There are zero third-party runtime dependencies.

| Environment | File / Import Path | Global / Export Style |
| :--- | :--- | :--- |
| **Browser `<script>` (UMD)** | `dist/quantum-simulator.umd.js` | Attaches global `window.QuantumCircuit` (plus AMD / CJS support) |
| **Browser ES Module** | `dist/quantum-simulator.js` (or `src/index.js`) | Default + named ESM exports |
| **Node.js ESM** | `src/index.js` / `"quantum-statevector-simulator"` / `"quantum-statevector-simulator/quantum-circuit"` | Default `QuantumCircuit` + named exports |
| **Node.js CommonJS** | `dist/quantum-simulator.umd.cjs` / `src/index.cjs` | `module.exports = QuantumCircuit` (`main` & `require` export target) with named helpers attached as static properties (`QuantumCircuit.detectCapabilities`, etc.) |

### Browser `<script>` Tag (UMD Global)

```html
<script src="dist/quantum-simulator.umd.js"></script>
<script>
  const circuit = new QuantumCircuit(2);
  circuit.appendGate("h", 0);
  circuit.appendGate("cx", [0, 1]);
  circuit.run();
  console.log(circuit.probabilities()); // [0.5, 0.5]
</script>
```

### Browser ES Module (Recommended for Large Circuits)

```html
<script type="module">
  import QuantumCircuit, {
    detectCapabilities,
    estimateStatevectorMemory
  } from "./dist/quantum-simulator.js";

  // Pre-compile WebAssembly SIMD modules and detect WebGPU adapter asynchronously
  const caps = await QuantumCircuit.ready();
  console.log("Capabilities:", caps);

  const circuit = new QuantumCircuit(14);
  circuit.appendGate("h", 0);
  for (let i = 0; i < 13; i++) circuit.appendGate("cx", [i, i + 1]);

  await circuit.runAsync();
  console.log(circuit.stats);
  circuit.dispose(); // Release statevector memory immediately when done
</script>
```

### Node.js ESM

```js
import QuantumCircuit, {
  detectCapabilities,
  refineHostCapabilitiesAsync,
  estimateStatevectorMemory,
  StateBuffer,
  warmUpWasmAsync,
  errors,
  ValidationError
} from "quantum-statevector-simulator";
```

You can also import via the `quantum-circuit` subpath alias configured in `package.json`:

```js
import QuantumCircuit from "quantum-statevector-simulator/quantum-circuit";
```

### Node.js CommonJS

```js
const QuantumCircuit = require("./dist/quantum-simulator.umd.cjs");
// or: const QuantumCircuit = require("quantum-statevector-simulator");

const { detectCapabilities, estimateStatevectorMemory, errors } = QuantumCircuit;
```

### Enabling Browser Multithreading (`wasm-threads`)

Browsers disable `SharedArrayBuffer` unless the top-level document is **cross-origin isolated** (`globalThis.crossOriginIsolated === true`). To unlock `wasm-threads` in browsers, serve your HTML with both headers:

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

Without these headers, `detectCapabilities().hasSharedMemory` evaluates to `false` and the engine automatically falls back to single-threaded `wasm-simd`, `wasm`, or `js`.

---

## 3. Core Concepts & Conventions

### Qubit Ordering & Endianness

- **Wire indices** are zero-based integers (`0` to `numQubits - 1`).
- **Default mode (`reverseBitOrder = false`)** uses **little-endian qubit indexing**, matching standard Qiskit conventions:
  - `wire 0` is bit `0` (LSB, weight `2^0`) in the computational basis index `i`.
  - `wire k` is bit `k` (weight `2^k`).
  - String keys returned by `measureAllMultishot()` and `stateAsString()` format basis states **MSB-first** as `|q_{n-1} ... q_1 q_0>`. For example, `|q1=1, q0=0>` is `"10"` (decimal index `2`).
- **Big-endian mode (`reverseBitOrder = true`)** flips mapping so `wire 0` becomes bit `n - 1` (MSB):

```js
const qc = new QuantumCircuit(2);
qc.appendGate("x", 0);
qc.run([0, 1]);                 // initial: q0=0, q1=1 -> X(q0) -> |11> (index 3)
console.log(Object.keys(qc.state)); // ["3"]

qc.reverseBitOrder = true;
qc.run([1, 0]);                 // wire0=MSB=1, wire1=0 -> X(wire0) -> |00> (index 0)
console.log(Object.keys(qc.state)); // ["0"]
```

### 2D Grid Circuit Model

A circuit stores operations in a 2D array `circuit.gates[wire][column]`:

- Multi-qubit gates occupy one cell per involved wire at the same column (`connector: 0` for the first wire in `wires`, `1` for the second, etc.).
- When adding a gate via `appendGate(gateName, wires)` or `addGate(gateName, -1, wires)`, the simulator scans `lastNonEmptyPlace(wires)` to find the earliest column where all target wires (and classical registers if conditional or measuring) are free.

### Multi-Qubit Matrix Bit Order

For 2+ qubit gates defined in `basicGates` (`cx`, `cu1`, `swap`, etc.) or matrices passed to `applyTransform(U, wires)`, `wires[0]` acts as the most significant qubit of `U`. For instance, `appendGate("cx", [control, target])` uses `wires[0]` as control and `wires[1]` as target.

### Complex Numbers & `circuit.state`

- Individual amplitudes exposed via `circuit.state[i]` or `stateAsSimpleArray()` are `ComplexValue` instances `{ re, im }` with helper methods:
  - `.abs()`, `.arg()`, `.conjugate()`, `.clone()`, `.neg()`, `.add(other)`, `.sub(other)`, `.mul(other)`, `.div(other)`, `.inverse()`, `.sqrt()`, `.toPolar()`, `.equals(other)`, `.toString()`
  - Prototype getter `.mathjs` returning `"Complex"` (compatible with consumers inspecting `amp.mathjs === "Complex"`).
- `circuit.state` is a **zero-copy lazy Proxy** over the underlying `Float64Array`/`Float32Array` buffer. It never materializes `2^n` JavaScript objects unless you iterate or index into it.
- Serializing `JSON.stringify(circuit.state)` invokes the Proxy's `toJSON()` trap and emits the sparse non-zero amplitude dictionary:

```json
{
  "0": { "mathjs": "Complex", "re": 0.7071067811865476, "im": 0 },
  "3": { "mathjs": "Complex", "re": 0.7071067811865476, "im": 0 }
}
```

---

## 4. Quick Start & Step-by-Step Circuit Tutorials

### Tutorial 1: Creating and Inspecting a Bell State

```js
import QuantumCircuit from "quantum-statevector-simulator";

// 1. Allocate a 2-qubit circuit
const bell = new QuantumCircuit(2);

// 2. Build the circuit
bell.appendGate("h", 0);
bell.appendGate("cx", [0, 1]);

// 3. Execute deterministically with a seed
bell.run(null, { seed: 42 });

// 4. Inspect statevector, marginals, and samples
console.log(bell.stats);
console.log(bell.stateAsString(true));
console.log("Probabilities per qubit:", bell.probabilities());
console.log("1000-shot histogram:", bell.measureAllMultishot(1000));

// 5. Release memory (good habit for large circuits)
bell.dispose();
```

**Verified Output:**

```text
stats: {
  duration: 0.437,
  backend: "js",
  backendReason: "small-circuit-js",
  originalOps: 2,
  optimizedOps: 2,
  memoryBytes: 32
}
stateAsString(true):
 0.70710677+0.00000000i|00>	 50.00000%
 0.70710677+0.00000000i|11>	 50.00000%

Probabilities per qubit: [ 0.49999998288573, 0.49999998288573 ]
1000-shot histogram: { "11": 520, "00": 480 }
```

---

### Tutorial 2: Initial States, Continuation & Custom Bit Initialization

You can initialize qubits with bit arrays (`initialValues`), normalized arbitrary statevectors (`options.initialState`), or continue executing a modified circuit from the current state (`continue()`):

```js
const qc = new QuantumCircuit(2);
qc.appendGate("x", 0);

// Method A: Computational basis bit array (wire 0 = 0, wire 1 = 1 -> |10>)
qc.run([0, 1]);
console.log(Object.keys(qc.state)); // ["3"] (X flips wire 0 to 1 -> |11>)

// Method B: Custom complex initial statevector (Array of Complex / [re, im] / strings)
qc.run(null, { initialState: ["1 / sqrt(2)", 0, 0, [0, "1 / sqrt(2)"]] });

// Method C: TypedArray interleaved float buffer ([re0, im0, re1, im1, ...])
const initBuf = new Float64Array([1, 0, 0, 0, 0, 0, 0, 0]);
qc.run(null, { initialState: initBuf });

// Method D: Sparse dictionary matching circuit.state
qc.run(null, { initialState: { 0: { re: 1, im: 0 } } });

// Method E: Continue evolving from the current state without resetting to |0>
qc.continue(); // Same as qc.run(null, { continue: true })
```

> **Note:** If you pass `options.initialState`, the engine verifies that the norm is finite and greater than `0` (throwing `NumericalValidationError` otherwise). When `initialValues` is passed alongside `continue: true` or `initialState`, `X` gates are applied to wires where `initialValues[wire]` is truthy.

---

### Tutorial 3: Parameterized Gates, Safe Math Expressions & Global Parameters

Gate parameters accept numbers, strings with math expressions, or symbolic variable names bound globally via `circuit.params` and `circuit.options.params`. Expressions are evaluated by an internal recursive-descent parser (no `eval()`).

**Built-in Constants:** `pi`, `PI`, `e`, `E`, `tau`, `phi` (Golden ratio)  
**Built-in Functions:** `sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `atan2`, `sinh`, `cosh`, `tanh`, `exp`, `ln`, `log`, `log2`, `log10`, `sqrt`, `abs`, `pow`, `round`, `floor`, `ceil`, `min`, `max`, `re`, `im`, `arg`, `conj`  
**Imaginary Unit:** `i` (suffix or standalone symbol, e.g., `"0.5 + 0.5i"`, `"exp(i * pi / 4)"`)

```js
const qc = new QuantumCircuit(2);
qc.appendGate("rx", 0, { params: { theta: "pi / 4" } });
qc.appendGate("u3", 1, { params: { theta: "pi / 2", phi: "myPhase", lambda: "pi" } });

// Define/override symbolic parameter values
qc.params.push("myPhase");
qc.options.params.myPhase = "pi / 3";

// Or convert all gate parameters into auto-named global parameters (var0, var1, ...)
qc.makeAllParamsGlobal();
console.log(qc.getGlobalParams()); // ["myPhase", "var0", "var1", "var2"]
```

---

### Tutorial 4: Dynamic Quantum Teleportation (Measurements, `cregs` & `if` Control)

This simulator natively executes mid-circuit projective measurements, state collapse, reset, classical registers, and classically conditioned gates (`if(creg == value)`):

```js
const qc = new QuantumCircuit(3);
qc.createCreg("c", 2);

// Prepare |1> on wire 0 to teleport to wire 2
qc.appendGate("x", 0);

// Create entangled Bell pair on wires 1 and 2
qc.appendGate("h", 1);
qc.appendGate("cx", [1, 2]);

// Bell-basis measurement on wires 0 and 1
qc.appendGate("cx", [0, 1]);
qc.appendGate("h", 0);
qc.addMeasure(0, "c", 0);
qc.addMeasure(1, "c", 1);

// Conditional Pauli corrections on wire 2
qc.appendGate("z", 2, { condition: { creg: "c", value: 1 } }); // c == 01 (binary) -> c[0]=1
qc.appendGate("x", 2, { condition: { creg: "c", value: 2 } }); // c == 10 (binary) -> c[1]=1
qc.appendGate("x", 2, { condition: { creg: "c", value: 3 } }); // c == 11 (binary)
qc.appendGate("z", 2, { condition: { creg: "c", value: 3 } });

qc.run(null, { seed: 123 });

console.log("Got classical control:", qc.gotClassicalControl());         // true
console.log("Got mid-circuit measure:", qc.gotMidCircuitMeasurement()); // true
console.log("Classical register value:", qc.getCregValue("c"));         // 0..3
console.log("Creg table:\n" + qc.cregsAsString());
console.log("P(q2 = 1):", qc.probability(2));                         // 1 (state teleported!)
console.log("200 shots:", qc.measureAllMultishot(200));
// Example output: { "100": 46, "101": 52, "110": 55, "111": 47 } (q2 is always 1!)
```

> **Classical Register Bit Layout:** Inside register `c` of length `N`, `c[0]` is bit `0` (weight `1`), `c[1]` is bit `1` (weight `2`), up to `2^N - 1`. In `cregsAsString()`, bits are printed MSB-first (`c[N-1]...c[0]`).

---

### Tutorial 5: Custom Subcircuits, Multi-Controlled Gates & Direct Unitary Transforms

#### A. Custom Subcircuit Gates

`registerGate(name, obj)` registers a `QuantumCircuit` instance (or its `.save()` JSON object) as a reusable composite gate:

```js
// Define a 2-qubit subcircuit creating a Bell pair
const sub = new QuantumCircuit(2);
sub.appendGate("h", 0);
sub.appendGate("cx", [0, 1]);

// Register and apply it in a larger 3-qubit circuit
const host = new QuantumCircuit(3);
host.registerGate("bell_pair", sub.save(false));
host.appendGate("bell_pair", [0, 1]);
host.appendGate("z", 2);

host.run();
console.log("Raw gate count:", host.numGates(false));        // 2
console.log("Decomposed gate count:", host.numGates(true));  // 3
console.log("Probabilities:", host.probabilities());         // [0.5, 0.5, 0]
```

> **Important:** `registerGate` registers *circuit-based* subcircuits (so they can be decomposed by `save(true)` and exported to QASM/Qiskit/Cirq/etc.). If you want to apply an arbitrary numerical unitary matrix `U` directly to the current statevector without gate synthesis, use [`circuit.applyTransform(U, wires)`](#circuitapplytransformu-wires).

#### B. Multi-Controlled Gates (`MCX` and `MCU1` with Optional Inverted Controls)

```js
const qc = new QuantumCircuit(3);

// Register 2-control NOT (Toffoli-equivalent) with normal active-1 controls
const mcxName = qc.registerMCXGate(2); // "mcx_2"
qc.appendGate(mcxName, [0, 1, 2]);

// Register 2-control Phase gate where control 0 triggers on |1>, control 1 triggers on |0>
const mcu1Inv = qc.registerMCU1Gate([1, 0]); // "mcu1_2_10"
qc.appendGate(mcu1Inv, [0, 1, 2], { params: { lambda: "pi" } });

console.log(qc.decodeMultiControlledGateName(mcu1Inv));
// { name: "mcu1", rootName: "cu1", numCtrlQubits: 2, ctrlQubits: [true, false] }
```

During simulation, `mcx_*` gates execute directly via the engine's `O(2^{n-c})` multi-controlled X kernel (`_fastMCInfo`) rather than executing the decomposed gate sequence.

---

### Tutorial 6: High-Performance Async Execution, Progress Hooks & Cancellation

For circuits `>= 8` qubits (`wasm-simd`), `>= 16` qubits (`wasm-threads` multi-core), or large `float32` workloads (`webgpu`), prefer `runAsync()`:

```js
await QuantumCircuit.ready();

const qc = new QuantumCircuit(16);
qc.appendGate("h", 0);
for (let i = 0; i < 15; i++) qc.appendGate("cx", [i, i + 1]);

// Optional cancellation & progress tracking
const controller = new AbortController();

await qc.runAsync(null, {
  backend: "auto",         // "auto" | "js" | "wasm" | "wasm-simd" | "wasm-threads" | "webgpu"
  precision: "float64",    // "float64" (default) | "float32" (WebGPU / 50% RAM)
  fusion: true,            // IR gate fusion
  timeoutMs: 10000,        // Abort if execution exceeds 10s
  signal: controller.signal
});

console.log(qc.stats);
// Example on 10 qubits float32:
// { duration: 1.654, backend: "wasm-simd", backendReason: "adaptive-wasm-simd",
//   originalOps: 10, optimizedOps: 9, memoryBytes: 8192 }

qc.dispose(); // Free underlying memory buffer immediately
```

---

## 5. Complete API Request & Response Reference

### 5.1 Constructor & Instance Properties

#### `new QuantumCircuit(numQubits = 1)`

- **Request:**
  - `numQubits` (`number`, optional, default `1`): Initial qubit count (`>= 1` internally when omitted). Passed to `init(numQubits)`.
- **Response:** Returns a configured `QuantumCircuit` instance.

#### Public Instance Properties

| Property | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `numQubits` | `number` | `1` (or constructor arg) | Total quantum wires in the circuit |
| `reverseBitOrder` | `boolean` | `false` | `false` = little-endian (`wire 0` = LSB); `true` = big-endian (`wire 0` = MSB) |
| `measureResetsQubit` | `boolean` | `false` | When `true` (or `options.strictMode: true`), `measure` resets the measured wire to `|0>` after recording the collapsed outcome |
| `params` | `string[]` | `[]` | Global symbolic parameter names used across gates |
| `options` | `object` | `{ params: {}, hybrid: false, ... }` | Circuit options including `options.params` dictionary, `hybridOptions`, and `encoderDecoderOptions` |
| `gates` | `(Cell \| null)[][]` | `Array(numQubits).fill([])` | 2D grid `[wire][column]`. Each occupied cell has `{ id, name, connector, options }` |
| `customGates` | `Record<string, object>` | `{}` | Registered custom subcircuit definitions keyed by gate name |
| `basicGates` | `Record<string, GateDef>` | 55-gate catalog | Built-in gate definitions (matrix, params, `drawingInfo`, `exportInfo`) |
| `cregs` | `Record<string, (0 \| 1)[]>` | `{}` | Classical registers mapping register name to bit array `[b_0, b_1, ...]` (`cregs[name].length` is register size) |
| `state` | `Proxy<Record<string, ComplexValue>>` | Lazy Proxy | Dictionary-shaped view of non-zero amplitudes (assignable or readable by index) |
| `stateBits` | `number` | `0` | Updated on `initState()`, `resetState()`, and explicit `circuit.state = {...}` setter; stays `0` during fast `run()`/`runAsync()` |
| `collapsed` | `number[]` | `[]` | Last collapsed wire bit array from `measure()` / `measureAll()` |
| `prob` | `number[]` | `[]` | Cached marginal probabilities array populated on `probabilities()` / `measure()` |
| `stats` | `object` | `{ duration: 0 }` | Execution telemetry populated after `run()` / `runAsync()` |

---

### 5.2 Static Methods & Runtime Warm-Up

#### `await QuantumCircuit.ready()`

- **Request:** No arguments.
- **Behavior:** Pre-compiles WebAssembly modules (`scalar`, `simd`, and `simdThreads` if supported) asynchronously and calls `refineHostCapabilitiesAsync()` (detecting Node CPU model/`os.totalmem()` or requesting WebGPU adapter limits).
- **Response (`Promise<Capabilities>`):** Resolves with the capability profile object (see [`detectCapabilities()`](#detectcapabilities--await-refinehostcapabilitiesasync)).

#### `QuantumCircuit.capabilities()`

- **Request:** No arguments.
- **Response (`Capabilities`):** Synchronously detects capabilities (alias of [`detectCapabilities()`](#detectcapabilities--await-refinehostcapabilitiesasync)).

---

### 5.3 Lifecycle, Reset & Engine Configuration

#### `circuit.setEngineOptions(opts)`

Sets persistent engine defaults stored in `this._engineOptions`. Accepts partial updates.

- **Request (`opts`):**
  ```js
  {
    backend: "auto",         // "auto" | "js" | "wasm" | "wasm-simd" | "wasm-threads" | "webgpu"
    precision: "float64",    // "float64" (default) | "float32"
    maxQubits: 26,           // Hard safety qubit limit before allocation (1 GiB in float64)
    maxMemoryBytes: undefined, // Custom byte ceiling (overrides detected host cap)
    fusion: true,            // Enable IR gate fusion optimization
    fusionThreshold: 12,     // Minimum qubits before multi-qubit unitary/diagonal fusion engages
    fusionMaxQubits: 4,      // Max qubits per fused unitary (2..4; capped at 2 on WebGPU)
    parallelThreshold: 16,   // Minimum qubits for auto selection of wasm-threads
    seed: undefined          // Numeric seed for deterministic Mulberry32 PRNG
  }
  ```
- **Response:** Returns `this` (chainable). Throws `ValidationError` if `precision` is not `"float32"` / `"float64"` or `backend` is not in `VALID_BACKENDS`.

#### `circuit.init(numQubits = 1, options = {})`

Re-initializes the circuit grid, custom gates (unless `options.keepCustomGates === true`), and state for `numQubits` (`0` or omitted resets `numQubits` to `1`).

- **Request:** `numQubits` (`number`), optional `options` (`{ keepCustomGates?: boolean }`).
- **Response:** `undefined`.

#### `circuit.clearGates()` / `circuit.clear()` / `circuit.resetState()` / `circuit.initState()`

- `clearGates()`: Clears all columns in `this.gates` while keeping `numQubits`. Returns `undefined`.
- `clear()`: Calls `clearGates()` followed by `initState()`. Returns `undefined`.
- `initState()`: Calls `resetState()` and prepares `|0...0>` (lazily for `numQubits > 16` until `run()` or `state` access). Sets `stateBits = 0`. Returns `undefined`.
- `resetState()`: Resets `cregs` values to `0`, clears `collapsed` / `prob` / `stats`, zeroes the allocated buffer if present, and resets cached compiled IR. Returns `undefined`.

#### `circuit.dispose()`

Immediately drops references to `ArrayBuffer`, `SharedArrayBuffer`, and `WebAssembly.Memory` buffers inside `StateBuffer`, and clears `collapsed`, `prob`, and worker/GPU caches on the instance so garbage collection can reclaim gigabyte-scale statevectors promptly. Returns `undefined`.

#### `circuit.defaultHybridOptions()` / `circuit.defaultEncoderDecoderOptions()`

Return default template objects for `options.hybridOptions` (`{ optimizer: "Powell", tolerance: 0.001, costFunction: { python: "", javascript: "" } }`) and `options.encoderDecoderOptions` (`{ functionName: "", inputEncoding: {...}, outputDecoding: {...}, data: [] }`).

---

### 5.4 Circuit Execution & Statistics (`run`, `runAsync`, `continue`, `stats`)

#### `circuit.run(initialValues, options = {})`

Synchronously compiles, optimizes, selects a backend, initializes state, and executes the circuit.

- **Request Arguments:**
  - `initialValues` (`number[] | null | undefined`): Per-wire `0`/`1` initial computational basis values (e.g., `[0, 1]`). Throws `ValidationError` if non-null/defined and not an `Array`.
  - `options` (`object`, optional):
    - `backend` (`"auto" | "js" | "wasm" | "wasm-simd"`): Explicitly requesting `"wasm-threads"` or `"webgpu"` in synchronous `run()` throws `CapabilityError`.
    - `precision` (`"float64" | "float32"`): Overrides precision for this run (default `"float64"`). Invalid values throw `ValidationError`.
    - `fusion` (`boolean`): Override IR fusion toggle.
    - `fusionThreshold` (`number`): Override fusion qubit threshold.
    - `fusionMaxQubits` (`number`): Override max fused qubits (`2..4`).
    - `parallelThreshold` (`number`): Override parallel threshold.
    - `strictMode` (`boolean`): Sets `this.measureResetsQubit = !!options.strictMode`.
    - `seed` (`number`): Sets deterministic Mulberry32 PRNG seed and saves it on `_engineOptions.seed`.
    - `continue` (`boolean`): If `true`, keeps the existing statevector rather than resetting to `|0...0>`.
    - `initialState` (`Array | Float64Array | Float32Array | Record<string, ComplexLike>`): Custom normalized initial statevector.
      - Dense `Array` (`length <= 2^n`): each element may be a `number`, `[re, im]`, math string (`"1/sqrt(2)"`), or `{ re, im }`.
      - `TypedArray`: if `length === 2 * 2^n`, treated as interleaved `[re0, im0, ...]`; otherwise elements (`<= 2^n`) treated as real amplitudes.
      - Plain object dictionary: assigned via `circuit.state` setter.
      - Throws `ValidationError` on bad shape/type or length overflow, and `NumericalValidationError` on non-finite values or norm `<= 0`.
    - `onGate` (`(col: number, wire: number, gateCounter: number) => void`): Called after each gate with column `>= 0`. Automatically sets `preserveCallbacks: true` (disables cross-gate fusion so every gate triggers).
    - `onColumn` (`(col: number) => void`): Called as execution finishes each occupied column.
    - `timeoutMs` (`number`): Elapsed wall-clock timeout in milliseconds; throws `ExecutionTimeoutError` when exceeded (checked every 16 IR ops).
    - `signal` (`AbortSignal`): Checked on every IR op; throws `ExecutionTimeoutError` if aborted.
- **Response:** Returns `undefined`. Updates `circuit.state`, `circuit.cregs`, and `circuit.stats`.

**Verified Callback Trace (`onGate` & `onColumn` on a 2-gate Bell Circuit):**

```json
[
  { "event": "gate", "col": 0, "wire": 0, "gateCounter": 1 },
  { "event": "col",  "col": 0 },
  { "event": "gate", "col": 1, "wire": 0, "gateCounter": 2 },
  { "event": "col",  "col": 1 }
]
```

#### `await circuit.runAsync(initialValues, options = {})`

Asynchronous counterpart to `run()`. Accepts all `run()` parameters plus:

- Refines Node host memory/CPU info and probes WebGPU adapter asynchronously.
- Unlocks `backend: "wasm-threads"` and `backend: "webgpu"` (or auto-selection of both).
- Safely compiles larger WASM modules in browsers that restrict synchronous `WebAssembly.Module` compilation on the main thread.
- **Response:** `Promise<void>`.

#### `circuit.continue()`

- **Request:** No arguments. Equivalent to `circuit.run(null, { continue: true })`.
- **Response:** `undefined`.

#### `circuit.stats` Response Structure

Verified output after `await asyncCirc.runAsync(null, { backend: "auto", precision: "float32" })` on a 10-qubit GHZ circuit:

```json
{
  "duration": 1.654,
  "start": "2026-12-09T11:55:18.204Z",
  "end": "2026-12-09T11:55:18.206Z",
  "backend": "wasm-simd",
  "backendReason": "adaptive-wasm-simd",
  "originalOps": 10,
  "optimizedOps": 9,
  "memoryBytes": 8192
}
```

| Field | Type | Meaning |
| :--- | :--- | :--- |
| `duration` | `number` | Elapsed execution time in milliseconds (rounded to 3 decimal places; accumulates on `continue()`) |
| `start` / `end` | `Date` | Wall-clock start and end timestamps |
| `backend` | `string` | Selected backend (`"js"`, `"wasm"`, `"wasm-simd"`, `"wasm-threads"`, `"webgpu"`) |
| `backendReason` | `string` | Human-readable selection reason (e.g. `"small-circuit-js"`, `"adaptive-wasm-simd"`, `"adaptive-wasm-threads"`, `"explicit-webgpu"`, `"adaptive-webgpu-f32"`) |
| `originalOps` | `number` | IR operation count compiled from circuit before optimization |
| `optimizedOps` | `number` | IR operation count after identity/barrier stripping and fusion |
| `memoryBytes` | `number` | Allocated statevector footprint (`2^n * 16` for `float64`, `2^n * 8` for `float32`) |

---

### 5.5 Circuit Grid Building & Editing

#### `circuit.addGate(gateName, column, wires, options)`

- **Request:**
  - `gateName` (`string`): Built-in gate name (see [Section 7](#7-built-in-gate-reference-all-55-gates--directives)) or registered custom gate name.
  - `column` (`number`): Zero-based column index, or `-1` to append at `lastNonEmptyPlace(wires) + 1`. Auto-expands `this.numQubits` if a wire `>= numQubits`.
  - `wires` (`number | number[]`): Single wire index or ordered array of wire indices (`[control, target]`).
  - `options` (`object`, optional):
    - `params` (`Record<string, number | string>`): Gate parameter values (e.g., `{ theta: "pi / 4" }`).
    - `condition` (`{ creg: string, value: number }`): Classical control predicate (`creg == value`).
    - `creg` (`{ name: string, bit: number }`): Destination classical bit for `"measure"`. Auto-creates register if missing or expands if needed.
- **Response (`string`):** Unique 18-character gate ID (e.g., `"biWxhj5IGKYvMUctmP"`).
- **Errors:** Throws `ValidationError` on non-string/empty `gateName`, negative/non-integer/duplicate wires, `column < -1`, or wrong wire count for known gates (`Gate "cx" expects 2 wire(s), got 1.`). Unknown gate names can still be added (for forward custom gate registration) and will throw `UnsupportedOperationError` at `run()` if never registered.

#### `circuit.appendGate(gateName, wires, options)`

- **Request:** Same as `addGate(gateName, -1, wires, options)`.
- **Response (`string`):** Created gate ID.

#### `circuit.addMeasure(wire, creg, cbit)`

- **Request:** `wire` (`number`), `creg` (`string`), `cbit` (`number`). Creates/expands `creg` automatically so it contains bit `cbit`, then appends `"measure"`.
- **Response (`string`):** Created measurement gate ID.

#### `circuit.insertGate(gateName, column, wires, options)`

- Like `addGate`, but if any cell at `[w, column]` (or spanning wires for `condition`) is already occupied, inserts a blank column at `column` first before placing the gate. Returns the new gate ID (`string`).

#### `circuit.insertSpace(column, wires)` / `circuit.insertColumn(colIndex = 0)`

- `insertSpace(column, wires)`: Inserts a column of `null` across all wires if `[w, column]` is occupied on any wire in `wires`, shifting downstream gates right on those wires and realigning columns. Returns `undefined`.
- `insertColumn(colIndex = 0)`: Shifts all wires' cells right starting at `colIndex`, inserting `null` at `colIndex`. Returns `undefined`.

#### `circuit.removeGateAt(column, wire)` / `circuit.removeGate(gateId)`

- Removes all wire connectors belonging to the gate at `(column, wire)` or matching `gateId`, and cleans up trailing empty columns. Returns `undefined`.

#### `circuit.appendCircuit(otherCircuit)`

- Auto-registers any `otherCircuit.customGates`, ensures `this.numQubits >= otherCircuit.numQubits` and matching `cregs`, and appends every gate in column order. Returns `undefined`.

#### Grid Reshaping & Dimension Helpers

| Method | Request / Args | Response / Behavior |
| :--- | :--- | :--- |
| `appendQubits(n)` | `n` (`number`) | Expands circuit by `n` new `|0>` qubits using `setCombinedState` (`undefined`) |
| `removeQubit(wire)` | `wire` (`number`) | Removes row `wire` and any multi-qubit gates touching it (`undefined`) |
| `removeTrailingColumns()` | None | Trims trailing all-`null` columns (`undefined`) |
| `removeLeadingColumns()` | None | Trims leading all-`null` columns (`undefined`) |
| `removeTrailingRows()` | None | Trims trailing unused bottom wires (`undefined`) |
| `flipVertically()` | None | Reverses wire order top-to-bottom across gates and grid (`undefined`) |
| `flipHorizontally()` | None | Reverses column order left-to-right across the grid (`undefined`) |
| `numAmplitudes(onlyPossible)` | `onlyPossible` (`boolean`) | Total `2^n` (or count of non-zero amplitudes when `onlyPossible === true`) |
| `numCols()` | None | Current column count (`number`) |
| `numGates(decompose = false)` | `decompose` (`boolean`) | Count of gates (`decompose = true` expands custom gates first) |
| `getDepth(decompose = false)` | `decompose` (`boolean`) | Critical-path circuit depth (`number`) |
| `isEmptyCell(col, wire)` | `col`, `wire` | `boolean` (`true` if cell is `null` or out of bounds) |
| `isEmptyPlace(col, wires, usingCregs)` | `col`, `wires[]`, `boolean` | `boolean` checking if the vertical span (and creg row) at `col` is free |
| `lastNonEmptyPlace(wires, usingCregs)` | `wires[]`, `boolean` | Last occupied column index across `wires` (`-1` if all clear) |

---

### 5.6 Gate Inspection, Coupling Map & Global Parameters

#### Verified Request/Response Examples

```js
const qc = new QuantumCircuit(2);
const id1 = qc.addGate("h", 0, 0);
const id2 = qc.addGate("cx", 1, [0, 1]);
qc.addGate("rx", 2, 0, { params: { theta: "pi/4" } });

qc.getGateById(id2);
// { id: 'biWxhj5IGKYvMUctmP', name: 'cx', connector: 0, options: {}, column: 1, wires: [ 0, 1 ] }

qc.getGatePosById(id2);
// { wires: [ 0, 1 ], col: 1 }

qc.getGatesAtColumn(1);
// [ { id: 'biWxhj5IGKYvMUctmP', name: 'cx', connector: 0, options: {}, column: 1, wires: [ 0, 1 ] } ]

qc.getControllableGatesAtColumn(0);
// [ { id: 'zksRhWYFxOpPys0GRJ', name: 'h', connector: 0, options: {}, column: 0, wires: [ 0 ] } ]

qc.getGateBefore(2, 0);
// { id: 'biWxhj5IGKYvMUctmP', name: 'cx', connector: 0, options: {}, column: 1, wires: [ 0, 1 ] }

qc.getRawGate(qc.basicGates.rx, { params: { theta: "pi/4" } });
// [
//   [ 0.9238795325112867, ComplexValue { re: 0, im: -0.3826834323650898 } ],
//   [ ComplexValue { re: 0, im: -0.3826834323650898 }, 0.9238795325112867 ]
// ]
```

#### Summary of Inspection & Global Parameter Methods

| Method | Request Args | Response |
| :--- | :--- | :--- |
| `getGateDef(name)` | `name` (`string`) | Returns `basicGates[name] \|\| customGates[name] \|\| null` |
| `getRawGate(gateDef, gateOpts, globalOpts)` | `GateDef`, options | Evaluated 2D matrix (numbers & `ComplexValue`) for parameterized/matrix gates |
| `getGateAt(column, wire)` | `column`, `wire` | Full gate descriptor `{ id, name, connector, options, column, wires }` or `null` |
| `getGateById(gateId)` | `gateId` (`string`) | Same descriptor object or `null` |
| `getGatePosById(gateId)` | `gateId` (`string`) | `{ wires: number[], col: number }` or `null` |
| `getGatesAtColumn(column)` | `column` (`number`) | Array of unique gate descriptors at `column` (deduplicated across multi-wire connectors) |
| `getGateBefore(column, wire)` | `column`, `wire` | Previous non-null gate descriptor on `wire` before `column`, or `null` |
| `getControllableGatesAtColumn(column)` | `column` (`number`) | Subset of `getGatesAtColumn(column)` where `isControllableGate(name)` is `true` |
| `countParameterizedGates()` | None | Number of gates having `options.params` (`number`) |
| `findGlobalParams()` | None | Sorted `string[]` of free variables referenced by gate parameters (`undefined`-safe AST scan) |
| `getGlobalParams()` | None | Calls `updateGlobalParams()` and returns `this.params` (`string[]`) |
| `gotGlobalParams()` | None | `boolean` (`true` if `updateGlobalParams()` has variables or `params.length > 0`) |
| `updateGlobalParams()` | None | Syncs `this.params` and initializes missing `this.options.params[k] = 0` (`undefined`) |
| `isGateParamsGlobal(gate)` | `gate` | `boolean` (`true` if all gate parameter expressions already reference `this.params`) |
| `makeGateParamsGlobal(gate)` | `gate` | Converts numeric/inline parameter values on `gate` into `var0`, `var1`, ... in `this.params` |
| `makeAllParamsGlobal()` | None | Applies `makeGateParamsGlobal()` to every gate in the circuit |
| `usedGates(options = {})` | `{ noCustomGates?, unitariesOnly? }` | Array of distinct gate names used (e.g. `["rx", "u3", "cx", "ccx", "x", "cu1", "mcx_2", "mcu1_2_10"]`) |
| `countOps(obj, options = {})` | `obj?`, `{ shallow? }` | Frequency map `{ [gateName]: count }` (`shallow: true` skips inside custom subcircuits) |
| `getCouplingMap(options = {})` | `{ unitariesOnly? }` | Array of distinct qubit-tuple wires touched (e.g. `[[0], [0, 1], [1]]`) |
| `gotClassicalControl()` | None | `boolean` (`true` if any gate has `options.condition.creg`) |
| `gotMeasurement()` | None | `boolean` (`true` if circuit contains any `"measure"` gate) |
| `gotMidCircuitMeasurement()` | None | `boolean` (`true` if any `"measure"` appears before downstream gates/operations) |
| `randomCircuit(nQubits, nGates, options)` | `{ useGates?, noMeasure?, noReset?, noClassicControl? }` | Generates a random valid circuit in-place (`undefined`) |
| `randomUnitary(numQubits = 1)` | `numQubits` | Generates random circuit with `["rx","rz","cz"]` and returns `circuitMatrix()` |
| `randomString(len = 18)` | `len` | Random alphanumeric ID string (`string`) |

---

### 5.7 Custom Gates, Multi-Controlled Gates & Partitioning

#### Custom Gates & Decomposition

- **`registerGate(name, obj)`**: Stores `obj instanceof QuantumCircuit ? obj.save() : obj` under `this.customGates[name]` and auto-computes `drawingInfo.connectors` for `mcx_*`/`mcu1_*` names. Returns `undefined`.
- **`decompose(obj)`**: Expands all `obj.customGates` references inline into a flat saved circuit object (substituting parameters and propagating classical `options.condition`), returning the decomposed object with `customGates: {}`.
- **`decomposeGateAt(column, wire)`**: Replaces a custom gate instance at `(column, wire)` directly inside `this.gates` with its underlying basic gates, inserting space columns automatically. Returns the temporary decomposed `QuantumCircuit` (or `undefined` if not custom).
- **`removeMeasurementAndClassicalControl()`**: Deletes all `"measure"` cells, strips `options.condition`, and empties `this.cregs`.
- **`validCustomGateName(baseName)`**: Returns `"baseName"` or `"baseName_1"`, `"baseName_2"`, ... avoiding collisions with `basicGates` and `customGates`.
- **`convertToCustomGate(gateName = "custom", decompose, addToCircuit)`**: Packages the current circuit (after stripping measurements/conditions and outer empty columns) as a custom gate via `registerGate`, optionally replacing the current circuit with one gate call (`addToCircuit: true`). Returns the final unique gate name (`string`).

#### Multi-Controlled Gate Generators

| Method | Request | Response |
| :--- | :--- | :--- |
| `grayCodeChain(numCtrlQubits, gateName, gateOpts)` | `number`, root 2q gate, options | Gray-code CNOT + alternating-sign controlled gate decomposition rules |
| `MCU1Circuit(ctrlQubits)` | `number \| (boolean \| number)[]` | New `QuantumCircuit` implementing `mcu1` (inverted controls when element is falsy / `< 0`) |
| `MCXCircuit(ctrlQubits)` | `number \| (boolean \| number)[]` | New `QuantumCircuit` implementing `mcx` via `H` + `mcu1` + `H` (or `cx`/`ccx` for 1–2 controls) |
| `registerMCXGate(ctrlQubits)` | `number \| (boolean \| number)[]` | Registers `mcx_k` or `mcx_k_mask` with `_fastMCInfo` ($O(k)$ metadata for `k > 8`, lazy decomposition `k <= 14`; `O(2^{n-c})` direct WASM/JS kernel up to `30` qubits) |
| `registerMCU1Gate(ctrlQubits)` | `number \| (boolean \| number)[]` | Registers `mcu1_k` or `mcu1_k_mask` with `_fastMCInfo` ($O(k)$ metadata for `k > 8`, `O(2^{n-c})` direct `cu2x2` kernel) and returns gate name |
| `registerMultiControlledGate(rootName, ctrlQubits)` | `"cx" \| "cu1"`, controls | Calls `registerMCXGate` / `registerMCU1Gate`; returns name or `""` |
| `getOrRegisterMultiControlledEquivalent(gateName, inverseControl)` | Gate name, `boolean` | Finds `"c" + gateName` / matching `drawingInfo.root`, or registers/extends `mcx`/`mcu1` equivalent |
| `removeUnusedMultiControlledGates()` | None | Deletes unreferenced `mcx_*` / `mcu1_*` entries from `this.customGates` |
| `multiControlledGateName(prefix, ctrlQubits)` | `"mcx" \| "mcu1"`, count/mask | Formatted name, e.g., `"mcx_2"`, `"mcu1_2_10"` |
| `decodeMultiControlledGateName(gateName)` | `string` | `{ name, rootName, numCtrlQubits, ctrlQubits: boolean[] }` or `null` |
| `isMultiControlledGate(gateName)` | `string` | `boolean` |
| `isControllableGate(gateName)` | `string` | `boolean` (`true` for controllable basic gates & MC gates) |

#### Partitioning & Block Splitting

- **`createPartitions()`**: Computes connected circuit sub-components across time and wires, populating `this.partitionMap`, `this.partitionCount`, and `this.partitionInfo`. Returns `undefined`.
- **`clearPartitions()`**: Resets partition metadata arrays to `-1`.
- **`printPartitions()`**: Logs visual partition grid (`q00 ...`) to `console.log`.
- **`partitionBounds(partitionIndex)`**: Returns `{ wire: { top, bottom }, column: { left, right }, wireMap, parents, numQubits }` or `null`.
- **`partitionCircuit(partitionIndex)`**: Builds a standalone `QuantumCircuit` slice for partition index (requires `partitionCache` if `parents` is non-empty).
- **`splitIntoBlocks(blockSize, options = {})`**: **Mutates `this` in-place**, grouping runs of contiguous unitary gates touching at most `blockSize` distinct wires (and identical classical conditions) into custom gates `"block1"`, `"block2"`, ... Options: `{ verticalOnly?: boolean, flexibleBlockSize?: boolean }`. Returns `undefined`.

---

### 5.8 Quantum State Inspection & Direct State/Matrix Manipulation

#### `circuit.state` Getter & Setter

- **Reading `circuit.state[index]`:** Returns `ComplexValue { re, im }` if non-zero (`|re| > 1e-15 || |im| > 1e-15`), or `undefined` if zero. Supports `Object.keys(circuit.state)`, `index in circuit.state`, `for (const k in circuit.state)`, and `JSON.stringify(circuit.state)`.
- **Assigning `circuit.state = dict`:** Zeroes buffer and populates specified indices `{ [index]: number | [re,im] | string | Complex }`, updating `stateBits`.

#### `circuit.getStatevectorView()`

Returns the raw backing `Float64Array` or `Float32Array` of interleaved `[re_0, im_0, re_1, im_1, ...]` pairs (length `2^(n+1)`), allocating it if not yet created. Calling `dispose()` detaches/releases this view.

#### `circuit.topStates(limit = 1024, reverseBits = false)` / `circuit.getReadoutSummary({ topK = 1024, reverseBits = false })`

- **`topStates(limit, reverseBits)`:** Extracts the top `limit` highest-probability non-zero basis states in a single `O(2^n log K)` scan without allocating `2^n` JS objects, returning `{ index, indexBinStr, re, im, amplitude, probability, chance, phase }[]` sorted by descending probability.
- **`getReadoutSummary({ topK, reverseBits })`:** Returns `{ topStates, probabilities, angles }` in one call for low-latency UI/worker updates.

#### `circuit.stateAsArray(onlyPossible = false, skipItems = 0, blockSize, reverseBits = false)`

Verified response on Bell state (`stateAsArray(true)`):

```json
[
  {
    "index": 0,
    "indexBinStr": "00",
    "amplitude": { "re": 0.70710676908493, "im": 0 },
    "amplitudeStr": " 0.70710677+0.00000000i",
    "magnitude": 0.4999999828857285,
    "chance": 49.99999828857285,
    "chanceStr": "50.00000",
    "phase": 0,
    "phaseStr": "0.00000"
  },
  {
    "index": 3,
    "indexBinStr": "11",
    "amplitude": { "re": 0.70710676908493, "im": 0 },
    "amplitudeStr": " 0.70710677+0.00000000i",
    "magnitude": 0.4999999828857285,
    "chance": 49.99999828857285,
    "chanceStr": "50.00000",
    "phase": 0,
    "phaseStr": "0.00000"
  }
]
```

#### `circuit.stateAsSimpleArray(reverseBits = false)`

Returns a dense `ComplexValue[]` array of length `2^n` (rounded to 14 decimals).

#### `circuit.stateAsString(onlyPossible = false)` / `circuit.print(onlyPossible = false)`

Formats each amplitude line as `re+im i|ket>\t percent%` (`print()` logs it via `console.log`).

#### `circuit.applyTransform(U, wires)`

Directly evolves the active statevector in place (`O(2^n)`) by the complex matrix `U` (size `2^k x 2^k`) on `wires` (`length = k`). Zeroes `collapsed` and `prob` caches. Note: `wires[0]` acts as the MSB of `U`.

#### `circuit.applyGate(gateName, column, wires, options)`

Immediately evolves the active statevector by a built-in, `mcx_*`, `mcu1_*`, or custom gate (including classical `options.condition` check). Returns `undefined`.

#### `circuit.resetQubit(wire, value = 0)`

Projects qubit `wire` onto `|0>` (`value = 0`) or `|1>` (`value = 1`) and renormalizes the statevector in place (if probability of the chosen branch is 0, applies `X` to deterministically flip into the target branch). Clears `collapsed` and `prob`.

#### `circuit.setCombinedState(combineList)` / `circuit._setCombinedState(c1, c2, options)`

Computes the tensor product state across subcircuits mapped to target wires (`combineList = [{ circuit, wires }, ...]`), auto-expanding `this.numQubits` if needed.

#### State Analysis & Unitary Matrix Helpers

- **`circuit.probabilities()`**: Single-pass `O(2^n)` vector `[P(q_0=1), P(q_1=1), ...]`. Bell verified response (`float32`): `[0.49999998288573, 0.49999998288573]`.
- **`circuit.probability(wire)`**: Marginal `P(wire = 1)` (`number`).
- **`circuit.partialTrace(qubit)`**: Reduced 2x2 density matrix `[[rho00, rho01], [rho10, rho11]]` with `ComplexValue` entries (Bell verified: `[[{re:0.4999999828857291,im:0}, {re:0,im:0}], [{re:0,im:0}, {re:0.4999999828857291,im:0}]]`).
- **`circuit.angles()`**: Bloch coordinates & angles array computed via cache-tiled single-pass reduction (one object per wire; maximally mixed qubits with `radius < 1e-14` clamp deterministically to `theta: 0, phi: 0`):
  ```json
  [
    { "theta": 0, "phi": 0, "thetaDeg": 0, "phiDeg": 0, "radius": 0, "x": 0, "y": 0, "z": 0 },
    { "theta": 0, "phi": 0, "thetaDeg": 0, "phiDeg": 0, "radius": 0, "x": 0, "y": 0, "z": 0 }
  ]
  ```
- **`circuit.densityMatrix()`**: Full `2^n x 2^n` pure-state density matrix `|psi><psi|` of `ComplexValue` entries. Throws `MemoryLimitError` when `numQubits > 12` (`Refusing to materialize N x N density matrix`).
- **`circuit.getBipartiteState(q1, q2)`**: 2-qubit dictionary `{ [0..3]: ComplexValue }` (`|q1 q2>` bipartite slice). Bell verified: `{ "0": { re: 0.7071067690849304, im: 0 }, "3": { re: 0.7071067690849304, im: 0 } }`.
- **`circuit.chanceMap()`**: Pairwise entanglement/concurrence matrix across all qubit pairs `(i, j)`. Verified response on Bell state (note the `concurence` / `concurencePercent` property names):
  ```json
  {
    "0": { "0": null, "1": { "entangled": true, "concurence": 1, "concurencePercent": 100 } },
    "1": { "0": { "entangled": true, "concurence": 1, "concurencePercent": 100 }, "1": null }
  }
  ```
- **`circuit.transformMatrix(totalQubits, U, targetQubits, endianness)`**: Embeds small gate matrix `U` into a full `2^totalQubits x 2^totalQubits` operator.
- **`circuit.circuitMatrix(endianness)`**: Computes the full `2^n x 2^n` unitary matrix of the entire decomposed circuit (returns `[]` if `gotClassicalControl()` is true).

---

### 5.9 Measurement, Multishot Sampling & Classical Registers

#### `circuit.measure(wire, creg, cbit, forceSampling)`

- **Behavior:** Reads or lazily samples `this.collapsed[wire]` via `measureAll(forceSampling)` (`O(2^n)` single-pass collapse without allocating a full probability array) and optionally writes the bit `outcome` into `creg[cbit]`. During `run()` / `runAsync()`, inline `"measure"` gates also reset the measured wire afterwards if `this.measureResetsQubit` (`options.strictMode`) is enabled. Throws `ValidationError` on out-of-range wire.
- **Response (`0 | 1`):** Measured bit value.

#### `circuit.measureAll(forceSampling)`

- **Request:** `forceSampling` (`boolean`, optional).
- **Behavior:** Returns cached `this.collapsed` when valid and `!forceSampling`; otherwise samples one `n`-bit computational basis outcome `i` in a single `O(2^n)` CDF sweep (ignoring interference noise `<= 1e-26`), stores `this.collapsed` ordered by wire `[bit_0, bit_1, ...]`, and returns it.
- **Response (`(0 | 1)[]`):** Array of length `numQubits` (e.g., `[0, 0]` or `[1, 1]` on Bell).

#### `circuit.measureAllMultishot(shots = 1, forceRerun = false, options = {})`

- **Request:**
  - `shots` (`number`, default `1`): Must be a positive integer `>= 1` (`ValidationError` otherwise).
  - `forceRerun` (`boolean`, default `false`): Forces full circuit re-execution even on static circuits.
  - `options` (`object`, optional): Supports `{ seed }` to override/reset the PRNG seed before sampling. (Dynamic reruns reuse `lastRunArguments` and cached compiled IR.)
- **Execution Strategy:**
  - **Static circuits** (no mid-circuit measurements, resets, or classical control, and `!forceRerun`): Samples all `shots` in a single `O(2^n + shots log shots)` sorted-CDF sweep directly off the already-simulated statevector.
  - **Dynamic / `forceRerun` circuits**: Reuses compiled IR (`_lastCompiledIR`) and pooled `StateBuffer` to execute `shots` independent dynamic runs and tally outcomes.
- **Response (`Record<string, number>`):** Shot count histogram keyed by **MSB-first** bitstring (`|q_{n-1}...q_0>`), e.g., `{ "11": 520, "00": 480 }`.

#### Classical Register (`creg`) APIs

| Method | Args | Response / Behavior |
| :--- | :--- | :--- |
| `createCreg(creg, len = 1)` | `name`, `len` | Initializes `this.cregs[name] = new Array(len).fill(0)` |
| `removeCreg(creg)` | `name` | Deletes register, removes `"measure"` gates targeting it, and strips `options.condition` references to it |
| `renameCreg(oldName, newName)` | `old`, `new` | Renames register and updates all references in `measure` and `condition` |
| `resizeCreg(creg, size)` | `name`, `size` | Resizes bit array (clamped at `minCregSize(creg)`) |
| `minCregSize(creg)` | `name` | Highest referenced bit index `+ 1` across `measure` / `condition` (min `1`) |
| `cregCount()` | None | Number of declared classical registers (`Object.keys(this.cregs).length`) |
| `cregTotalBits()` | None | Sum of bit array lengths across all registers |
| `cregBase(creg)` | `name` | Cumulative starting bit offset of `creg` in packed register order |
| `getCreg(creg)` | `name` | Raw bit array `[b_0, b_1, ...]` from `this.cregs[creg]` (e.g., `[1, 1]`) |
| `getCregBit(creg, cbit)` | `name`, `bit` | `0 \| 1` bit value at `cbit` (throws `ValidationError` on missing register or out-of-range bit) |
| `setCregBit(creg, cbit, value)` | `name`, `bit`, `0 \| 1 \| bool` | Sets or clears bit `cbit` in `this.cregs[name]` (auto-expanding if needed) |
| `getCregValue(creg)` | `name` | Unsigned integer value decoded little-endian from `this.cregs[creg]` (`c[0]*1 + c[1]*2 + ...`) |
| `getCregs()` | None | Map `{ [cregName]: getCregValue(cregName) }` (e.g., `{ c: 3 }`) |
| `cregsAsString()` | None | Tab-separated table, e.g. `"reg\tbin\tdec\nc\t11\t3\n"` |

---

### 5.10 Math & Matrix Utility Methods

Every helper below is exposed directly on any `QuantumCircuit` instance and uses the internal safe math evaluator (zero `eval`):

| Method | Request Example | Verified Response |
| :--- | :--- | :--- |
| `parseMathString(expr)` | `"pi / 2"` | `{ expression: "(pi / 2)", variables: ["pi"], freeVariables: [], node: { type: "bin", op: "/", ... } }` |
| `evalMathString(expr, scope)` | `"cos(pi / 3) + 0.5i"` | `{ re: 0.5000000000000001, im: 0.5 }` (returns `number` if real, `ComplexValue` if `im !== 0`) |
| `formatComplex(c, opts)` | `{ re: 0.70710678, im: -0.70710678 }, { decimalPlaces: 4, iotaChar: "i" }` | `"0.7071-0.7071i"` (`opts`: `{ fixedWidth?, decimalPlaces?, iotaChar? }`) |
| `parseMatrix(M, vars)` | `[[1, 0], [0, "i"]]` | `[[1, 0], [0, { re: 0, im: 1 }]]` (`vars` optional scope object) |
| `multiplySquareMatrices(A, B)` | `[[0,1],[1,0]], [[1,0],[0,-1]]` | `[[0, -1], [1, 0]]` |
| `isIdentityMatrix(M, tol)` | `[[1, 0], [0, 1]]` | `true` |
| `isUnitaryMatrix(M, tol)` | `[[0, 1], [1, 0]]` | `true` |
| `isHermitianMatrix(M, tol)` | `[[1, 0], [0, -1]]` | `true` |
| `matrixDiff(A, B)` | `[[0,1],[1,0]], [[0,1],[1,0]]` | `0` (Frobenius/element norm difference) |
| `eigenvalues2x2(M)` | `[[1, 0], [0, -1]]` | `[1, -1]` |
| `eulerAnglesZYZ(U)` | `qc.getRawGate(qc.basicGates.h)` | `{ theta: 1.570796..., phi: 2.22e-16, lambda: 3.141592..., phase: 1.570796... }` *(Requires numeric/Complex entries — run `getRawGate()` or `parseMatrix()` first on string matrices)* |
| `matrixHasComplexElement(M)` | 2D matrix | `boolean` |
| `matrixZeroImagToReal(M)` | 2D matrix | Mutates zero-imaginary `{ re, im: 0 }` cells in place to plain `re` numbers |
| `stringifyMatrix(M, opts)` | `[[1, 0], [0, -1]]` | `"[\n  [1, 0],\n  [0, -1]\n]"` (`opts`: `{ fixedWidth?, csv?, minify?, decimalPlaces?, iotaChar? }`) |
| `matrixRe(M)` / `matrixIm(M)` | Matrix `M` | Real part / imaginary part 2D array |
| `matrixAbs(M)` / `matrixArg(M)` | Matrix `M` | Element-wise magnitude / phase angle 2D array |

---

### 5.11 Native Circuit Serialization (`save` & `load`)

#### `circuit.save(decompose = false, lightweight = false)`

- **Request:**
  - `decompose` (`boolean`, default `false`): Inline-expands all `customGates` into basic gates.
  - `lightweight` (`boolean`, default `false`): Strips per-gate `id` fields for compact JSON storage.
- **Verified Response (`host.save(false, true)`):**

```json
{
  "numQubits": 3,
  "params": [],
  "options": {
    "params": {},
    "hybrid": false,
    "hybridOptions": { "optimizer": "Powell", "tolerance": 0.001, "costFunction": { "python": "", "javascript": "" } },
    "encoderDecoder": false,
    "encoderDecoderOptions": { "...": "..." }
  },
  "gates": [
    [ { "name": "bell_pair", "connector": 0, "options": {} } ],
    [ { "name": "bell_pair", "connector": 1, "options": {} } ],
    [ { "name": "z", "connector": 0, "options": {} } ]
  ],
  "customGates": {
    "bell_pair": {
      "numQubits": 2,
      "gates": [
        [ { "name": "h", "connector": 0, "options": {} }, { "name": "cx", "connector": 0, "options": {} } ],
        [ null, { "name": "cx", "connector": 1, "options": {} } ]
      ],
      "customGates": {},
      "cregs": {}
    }
  },
  "cregs": {}
}
```

#### `circuit.load(obj)`

- **Request:** Saved object produced by `save()`.
- **Response:** `undefined`. Throws `ValidationError` if `obj` is missing or not an object.

---

## 6. Importers & Exporters Manual (6 Inputs, 18+ Targets)

### 6.1 Importers Error Behavior (`errorCallback` vs Exceptions)

Every importer supports an optional `errorCallback(errors)` parameter:

- **Without `errorCallback`**: Invalid syntax/format throws `ValidationError` (or `UnsupportedOperationError` for unknown gates).
- **With `errorCallback`**: Errors are collected as `[{ msg, line, col }]` objects and passed to `errorCallback(errors)` without throwing (on success, `errorCallback([])` is invoked for formats like `importQASM`, `importQuil`, `importQobj`, `importIonq`).

Verified `importQASM` callback capture on unknown gate `foo`:

```json
[
  { "msg": "Unknown or unsupported gate \"foo\".", "line": 1, "col": 26 }
]
```

### 6.2 Importers Reference

| Method | Request Signature | Accepted Schema / Directives & Notes |
| :--- | :--- | :--- |
| `importQASM` | `(input, errorCallback, compatibilityMode = false)` | Zero-dependency OpenQASM 2.0 lexer/parser (`OPENQASM 2.0;`, `include "qelib1.inc";`, `qreg`, `creg`, `gate` composite declarations, `if(reg==val)`, `measure`, `reset`, `barrier`, `u3`/`u2`/`u1`/`u`/`p`/`cp`/`sx`/`sxdg`/`iden`/`rzz`/`rxx`/`ryy`). Max input 16 MiB. Rejects `opaque` gates with error. |
| `importQuil` | `(quil, errorCallback, options, qubitNames, renamedGates, lineOffset)` | Rigetti Quil parser supporting `DEFGATE`, `DEFCIRCUIT`, `DECLARE`, `MEASURE`, `RESET`, `FENCE`, `FENCEALL`, `PRAGMA`, parametric gates, and qubit aliases. |
| `importQobj` | `(qobj, errorCallback)` | IBM Qobj JSON (`{ experiments: [{ header: { n_qubits, creg_sizes }, instructions: [{ name, qubits, params, memory, conditional, mask, val }] }] }`, including `bfunc` classical conditions and alias mapping `iden`->`id`, `u`->`u3`, `p`->`u1`, `cp`->`cu1`, `cu`->`cu3`, `sx`->`srn`, `sxdg`->`srndg`). |
| `importIonq` | `(data, errorCallback)` | IonQ JSON `{ qubits, circuit: [{ gate, target, targets, control, controls, rotation, phase, phases }] }` (automatically converts IonQ `phase`/`phases` turns via `2 * pi` to radians). |
| `importRaw` | `(data, errorCallback)` | Raw instruction list `{ qubits, cregs: [{ name, len }], program: [{ name, matrix, wires, options }] }`. |
| `load` | `(obj)` | Native circuit JSON saved via `save()`. |

**Verified `importIonq` Example Request:**

```js
qc.importIonq({
  qubits: 2,
  circuit: [
    { gate: "h", target: 0 },
    { gate: "cnot", control: 0, target: 1 }
  ]
});
```

---

### 6.3 Structured & Visual Exporters

| Method | Signature & Options | Verified Response Summary |
| :--- | :--- | :--- |
| `exportToQASM` / `exportQASM` | `exportToQASM(options = {}, exportAsGateName, circuitReplacement, insideSubmodule)`<br>`options`: `{ comment?, decompose?, compatibilityMode? }`<br>Legacy: `exportQASM(comment, decompose, exportAsGateName, circuitReplacement, compatibilityMode, insideSubmodule)` | Returns OpenQASM 2.0 string:<br>`// Bell Circuit\nOPENQASM 2.0;\ninclude "qelib1.inc";\nqreg q[2];\ncreg c[2];\nh q[0];\ncx q[0], q[1];\nmeasure q[0] -> c[0];\nmeasure q[1] -> c[1];\n` |
| `exportToQuil` / `exportQuil` | `exportToQuil(options = {}, exportAsGateName)`<br>`options`: `{ comment?, decompose?, versionStr? }`<br>Legacy: `exportQuil(comment, decompose, exportAsGateName, versionStr)` | Returns Quil string:<br>`# Bell Circuit\n\nDECLARE ro BIT[2]\nH 0\nCNOT 0 1\nMEASURE 0 ro[0]\nMEASURE 1 ro[1]\n` |
| `exportToQobj` / `exportQobj` | `exportToQobj(options = {}, circuitReplacement)`<br>`options`: `{ circuitName?, experimentName?, numShots? }`<br>Legacy: `exportQobj(circuitName, experimentName, numShots, circuitReplacement)` | Returns Qobj JSON object (`type: "QASM"`, `schema_version: "1.0"`, `experiments[0].header`, `experiments[0].instructions`, `config.shots`). |
| `exportToIonq` | `exportToIonq(options = {}, circuitReplacement)` | Returns IonQ JSON object (e.g. `{ "qubits": 2, "circuit": [{ "gate": "h" }, { "gate": "cnot" }] }` plus `rotation`/`phase`/`phases` when parameterized). |
| `exportQuirk` | `exportQuirk()` | Returns Quirk JSON `{ "cols": [["H", 1], ["•", "X"], ["Measure", 1], [1, "Measure"]], "gates": [] }`. |
| `exportRaw` | `exportRaw()` | Returns `{ qubits, cregs: [{ name, len }], program: [{ name, matrix, wires, options }] }` with evaluated numeric gate matrices. |
| `exportToGenerator` | `exportToGenerator(options = {})`<br>`options`: `{ fromMatrix?, noVectors?, basisInputVectors?, numSamples? }` | Returns `{ source: { circuit: { qasm } }, problem: [{ input, output }, ...], type: "circuit", settings: { allowed_gates, coupling_map } }` (or `[{ unitary }]` when `fromMatrix: true`). |
| `exportToSVG` / `exportSVG` | `exportToSVG(options = { embedded: false, drawBlochSpheres: false }, darkMode, themeName, customThemes)`<br>`options`: `{ embedded?, drawBlochSpheres?, drawHybrid?, drawEncoderDecoder?, gateGallery? }`<br>Legacy: `exportSVG(embedded, options)` | Returns `<svg class="qc-circuit" ...>` (with XML header unless `embedded: true`). Supports built-in light/dark color palettes and Bloch sphere glyphs when `drawBlochSpheres: true`. |
| `getDefaultSVGThemes` | `getDefaultSVGThemes()` | Returns theme map containing `default` theme dimensions, `lightColors`, `darkColors`, and `gateColors` per gate. |
| `getValidSVGTheme` | `getValidSVGTheme(theme)` | Validates and fills missing fields in a partial custom SVG theme object. |

**Verified `exportToSVG({ embedded: true, drawBlochSpheres: true }, true, "dark")` Output Head:**

```xml
<svg class="qc-circuit" width="272" height="182" version="1.1" xmlns="http://www.w3.org/2000/svg"><text class="qc-wire-init" x="0" y="54" dominant-baseline="middle" text-anchor="start" fill="#d4d4d4">...
```

---

### 6.4 Code & Framework Exporters (with `asJupyter` & PEP-723 Support)

All Python SDK generators wrap dependencies in PEP-723 `# /// script` headers and return runnable standalone scripts — or a **Jupyter Notebook v4.0 JSON string** (`{ metadata, nbformat: 4, nbformat_minor: 0, cells }`) when passed `{ asJupyter: true }`.

| Method | Signature & Key Options | Target Language / Framework |
| :--- | :--- | :--- |
| `exportJavaScript` | `(comment, decompose, exportAsGateName, asJupyter)` | Node.js / Browser `quantum-circuit` JS script |
| `exportToQiskit` / `exportQiskit` | `options`: `{ comment?, decompose?, versionStr?, providerName? ("Aer"), backendName?, asJupyter?, shots? (1024), hybrid?, encoderDecoder? }` | Python (`qiskit` + `qiskit_aer` `AerSimulator`) |
| `exportToCudaQ` / `exportCudaQ` | `options`: `{ comment?, decompose?, versionStr?, providerName?, backendName?, stateVector?, commentOutUnknownGates?, asJupyter?, shots? (1024), hybrid?, encoderDecoder? }` | Python (`cudaq` `@cudaq.kernel`) |
| `exportToQuEST` / `exportQuEST` | `options`: `{ comment?, decompose? }`, `exportAsGateName`, `definedFunc` | C (`QuEST.h`, `createQureg`, `destroyQureg`) |
| `exportToPyquil` / `exportPyquil` | `options`: `{ comment?, decompose?, versionStr? ("2.12"), lattice?, asQVM?, asJupyter?, shots? (1024), hybrid?, encoderDecoder? }` | Python (`pyquil`, `Program`, `get_qc`) |
| `exportToAQASM` / `exportAQASM` | `options`: `{ comment?, decompose?, asJupyter?, shots? (1024), hybrid?, encoderDecoder? }` | Atos QLM `AQASM` text (`BEGIN ... END`) |
| `exportToPyAQASM` / `exportPyAQASM` | Same as `exportToAQASM` (`isExportPyAQASM = true`) | Python (`qat.lang.AQASM`, `get_default_qpu`) |
| `exportToCirq` / `exportCirq` | `options`: `{ comment?, decompose?, versionStr? ("0.7"), asJupyter?, shots? (1024), exportTfq? }` | Python (`cirq`, `cirq.NamedQubit`, `cirq.Simulator`) |
| `exportToTFQ` / `exportTFQ` | `options`: `{ comment?, decompose?, versionStr?, asJupyter?, shots? (1024) }` | Python (`tensorflow_quantum` + `cirq.GridQubit`) |
| `exportToQSharp` / `exportQSharp` | `options`: `{ comment?, decompose?, versionStr?, asJupyter?, circuitName? ("Circuit"), indentDepth? }` | Microsoft Q# (`namespace Quantum`) |
| `exportToBraket` / `exportBraket` | `options`: `{ comment?, decompose?, versionStr?, asJupyter?, shots? (1024), hybrid?, encoderDecoder?, indentDepth? }` | Python (`braket.circuits.Circuit`, `LocalSimulator`) |

**Verified `exportToQiskit({ shots: 1024 })` Output on a Measured Bell Circuit:**

```python
# /// script
# dependencies = [
#     "qiskit",
#     "qiskit-aer",
#     "numpy"
# ]
# ///

from qiskit import QuantumCircuit, QuantumRegister, ClassicalRegister
from qiskit_aer import AerSimulator
import numpy as np

backend = AerSimulator(method="statevector")

shots = 1024

qc = QuantumCircuit()

q = QuantumRegister(2, 'q')
c = ClassicalRegister(2, 'c')

qc.add_register(q)
qc.add_register(c)

qc.h(q[0])
qc.cx(q[0], q[1])
qc.measure(q[0], c[0])
qc.measure(q[1], c[1])

job = backend.run(qc, shots=shots)
job_result = job.result()
print(job_result.get_counts(qc))
```

---

## 7. Built-In Gate Reference (All 55 Gates & Directives)

Verified complete inventory of `circuit.basicGates` (count: **55**):

### Single-Qubit Gates (23)

| Name | Qubits | Params | Description |
| :--- | :---: | :--- | :--- |
| `id` | 1 | `—` | Single qubit identity gate |
| `x` | 1 | `—` | Pauli X (PI rotation over X-axis) aka "NOT" gate |
| `y` | 1 | `—` | Pauli Y (PI rotation over Y-axis) |
| `z` | 1 | `—` | Pauli Z (PI rotation over Z-axis) |
| `h` | 1 | `—` | Hadamard gate |
| `srn` | 1 | `—` | Square root of NOT (`√X`) |
| `srndg` | 1 | `—` | Inverse square root of NOT (`√X†`) |
| `r2` | 1 | `—` | PI/2 rotation over Z-axis aka "Phase PI/2" |
| `r4` | 1 | `—` | PI/4 rotation over Z-axis aka "Phase PI/4" |
| `r8` | 1 | `—` | PI/8 rotation over Z-axis aka "Phase PI/8" |
| `rx` | 1 | `theta` | Rotation around the X-axis by given angle |
| `ry` | 1 | `theta` | Rotation around the Y-axis by given angle |
| `rz` | 1 | `phi` | Rotation around the Z-axis by given angle |
| `u1` | 1 | `lambda` | Single-qubit rotation about the Z axis |
| `u2` | 1 | `phi`, `lambda` | Single-qubit rotation about the X+Z axis |
| `u3` | 1 | `theta`, `phi`, `lambda` | Generic single-qubit rotation gate with 3 Euler angles |
| `s` | 1 | `—` | PI/2 rotation over Z-axis (synonym for `r2`) |
| `t` | 1 | `—` | PI/4 rotation over Z-axis (synonym for `r4`) |
| `sdg` | 1 | `—` | (-PI/2) rotation over Z-axis |
| `tdg` | 1 | `—` | (-PI/4) rotation over Z-axis |
| `gpi` | 1 | `phi` | GPi gate |
| `gpi2` | 1 | `phi` | GPi2 gate |
| `vz` | 1 | `theta` | VirtualZ gate |

### Two-Qubit & Controlled Gates (26)

| Name | Qubits | Params | Description |
| :--- | :---: | :--- | :--- |
| `cx` | 2 | `—` | Controlled NOT (CNOT) gate (`[control, target]`) |
| `cy` | 2 | `—` | Controlled Y gate |
| `cz` | 2 | `—` | Controlled Z gate |
| `ch` | 2 | `—` | Controlled Hadamard gate |
| `csrn` | 2 | `—` | Controlled square root of NOT |
| `swap` | 2 | `—` | Swaps the state of two qubits |
| `srswap` | 2 | `—` | Square root of swap |
| `iswap` | 2 | `—` | Swaps state of two qubits with `-i` off-diagonal phases |
| `xx` | 2 | `theta` | XX Ising coupling gate |
| `yy` | 2 | `theta` | YY Ising coupling gate |
| `zz` | 2 | `theta` | Parametric 2-qubit rotation about ZZ |
| `xy` | 2 | `phi` | XY interaction gate |
| `ms` | 2 | `phi0`, `phi1` | Mølmer-Sørensen gate |
| `cr2` | 2 | `—` | Controlled PI/2 rotation over Z-axis |
| `cr4` | 2 | `—` | Controlled PI/4 rotation over Z-axis |
| `cr8` | 2 | `—` | Controlled PI/8 rotation over Z-axis |
| `crx` | 2 | `theta` | Controlled X-axis rotation |
| `cry` | 2 | `theta` | Controlled Y-axis rotation |
| `crz` | 2 | `phi` | Controlled Z-axis rotation |
| `cu1` | 2 | `lambda` | Controlled Z-axis phase rotation |
| `cu2` | 2 | `phi`, `lambda` | Controlled X+Z rotation |
| `cu3` | 2 | `theta`, `phi`, `lambda` | Controlled 3-Euler-angle rotation |
| `cs` | 2 | `—` | Controlled PI/2 Z rotation (synonym for `cr2`) |
| `ct` | 2 | `—` | Controlled PI/4 Z rotation (synonym for `cr4`) |
| `csdg` | 2 | `—` | Controlled (-PI/2) Z rotation |
| `ctdg` | 2 | `—` | Controlled (-PI/4) Z rotation |

### Three-Qubit Gates (3)

| Name | Qubits | Params | Description |
| :--- | :---: | :--- | :--- |
| `ccx` | 3 | `—` | Toffoli ("CCNOT") gate (`[ctrl0, ctrl1, target]`) |
| `cswap` | 3 | `—` | Controlled swap ("Fredkin") gate (`[ctrl, qA, qB]`) |
| `csrswap` | 3 | `—` | Controlled square root of swap (`[ctrl, qA, qB]`) |

### Non-Unitary Operations & Directives (3)

| Name | Qubits | Params | Description |
| :--- | :---: | :--- | :--- |
| `reset` | 1 | `—` | Resets qubit to `\|0>` via projection + flip if needed |
| `measure` | 1 | `—` | Measures qubit in computational basis (`creg` target in `options.creg`) |
| `barrier` | 1 | `—` | Scheduling / exporter barrier directive |

---

## 8. Hardware Adaptation, Backends & Memory Management

### 8.1 Adaptive Selection Decision Order (`backend: "auto"`)

When `backend === "auto"`, `selectBackend` evaluates conditions in this exact order:

1. **Small circuits (`numQubits <= 7`, `<= 128` amplitudes):** Selects `js` (`reason: "small-circuit-js"`) to eliminate WASM boundary & thread-dispatch overhead.
2. **Async WebGPU (`isAsync && precision === "float32"`):** Selects `webgpu` (`reason: "adaptive-webgpu-f32"`) when `webgpuAvailable && hasWebGPUExecutor && numQubits >= 22 && opCount >= 80` and `2^n * 8 <= webgpuLimits.maxStorageBufferBindingSize` (fusion capped at `<= 2` qubits including 1Q/2Q diagonal gates for native WGSL compute shaders).
3. **Async Multithreaded WASM SIMD:** Selects `wasm-threads` (`reason: "adaptive-wasm-threads"`) when `isAsync && hasWorkerPool && caps.hasMultithreading && caps.logicalCores > 1 && numQubits >= parallelThreshold` (default `16`). Runs all 25 gate & fused `diagn`/`matn` kernels natively in both `float32` (`f32x4` paired-complex SIMD) and `float64` (`f64x2` SIMD).
4. **Single-Threaded WASM SIMD:** Selects `wasm-simd` (`reason: "adaptive-wasm-simd"`) when `caps.hasWasmSimd` (and WASM binary is already synchronously compiled or running via `runAsync()`).
5. **Baseline Scalar WASM:** Selects `wasm` (`reason: "adaptive-wasm-scalar"`) when `caps.hasWasm`.
6. **Universal JS Fallback:** Returns `js` (`reason: "fallback-js"`).

Pinning an unavailable backend explicitly (e.g., `backend: "webgpu"` on Node without WebGPU, or `backend: "wasm-threads"` in synchronous `run()`) throws `CapabilityError`.

### 8.2 Statevector Memory Sizing & Caps

Memory footprint for `n` qubits (`estimateStatevectorMemory(n, precision)`):

| Qubits (`n`) | Amplitudes (`2^n`) | `float64` (16 B/amp, default) | `float32` (8 B/amp, optional) |
| :---: | :---: | :---: | :---: |
| `10` | `1,024` | `16 KiB` | `8 KiB` |
| `16` | `65,536` | `1 MiB` | `512 KiB` |
| `20` | `1,048,576` | `16 MiB` | `8 MiB` |
| `24` | `16,777,216` | `256 MiB` | `128 MiB` |
| `26` | `67,108,864` | `1 GiB` *(default `maxQubits` ceiling)* | `512 MiB` |
| `27` | `134,217,728` | `2 GiB` *(hits WASM ceiling; requires `maxQubits >= 27`)* | `1 GiB` *(requires `maxQubits >= 27`)* |
| `28` | `268,435,456` | `4 GiB` *(JS `ArrayBuffer` only on >=16 GiB hosts)* | `2 GiB` *(requires `backend: "js"` + `maxQubits >= 28`)* |

> WebAssembly linear memory allocations reserve an additional `32,768` bytes (`WASM_HEADER_BYTES`) for aligned SIMD constants and per-worker matrix scratch, up to `wasmMaxMemoryBytes` (`2 GiB`). Default `maxQubits` is **`26`** (matching the `1 GiB` `float64` ceiling where WebAssembly, Worker Threads, and browser safe limits all succeed; set `maxQubits: 27` with `precision: "float32"` for 27Q in `1 GiB`; hard ceiling `50` in `estimateStatevectorMemory`).

### 8.3 Low-Level Runtime & Memory Exports

Exported directly from `"quantum-statevector-simulator"` (and attached statically on `QuantumCircuit` in CJS):

#### `detectCapabilities()` & `await refineHostCapabilitiesAsync()`

Verified capability object returned in Node.js (and populated symmetrically in browsers):

```json
{
  "environment": "node",
  "platform": "win32",
  "hasWasm": true,
  "hasWasmSimd": true,
  "hasSharedMemory": true,
  "hasWorkers": true,
  "hasMultithreading": true,
  "hasWebGPU": false,
  "logicalCores": 24,
  "totalSystemMemoryBytes": 34013261824,
  "maxSafeMemoryBytes": 8589934592,
  "wasmMaxMemoryBytes": 2147483648,
  "webgpuChecked": false,
  "webgpuAvailable": false,
  "webgpuLimits": null,
  "cpuModel": "12th Gen Intel(R) Core(TM) i9-12900"
}
```

#### `estimateStatevectorMemory(numQubits, precision = "float64")`

Verified response for `(20, "float32")` and `(20, "float64")`:

```js
estimateStatevectorMemory(20, "float32");
// { numAmplitudes: 1048576, bytesPerAmplitude: 8, totalBytes: 8388608 }

estimateStatevectorMemory(20, "float64");
// { numAmplitudes: 1048576, bytesPerAmplitude: 16, totalBytes: 16777216 }
```

Throws `ValidationError` for negative/non-integer qubits or invalid precision, and `MemoryLimitError` for `numQubits > 50`.

#### `new StateBuffer()`

Reusable low-level aligned complex buffer manager used internally by `QuantumCircuit`:

```js
const sb = new StateBuffer();
const view = sb.allocate(3, "float32", "arraybuffer"); // Float32Array of length 16
sb.initBasisState(5);                                   // Sets amplitude 5 to 1+0i
// sb.refreshView() re-syncs TypedArray view after WebAssembly.Memory.grow()
sb.dispose();                                           // Releases memory immediately
```

`allocate(numQubits, precision = "float64", mode = "arraybuffer", limits = {})` enforces `limits.maxQubits` (default `26`), `limits.maxMemoryBytes`, and `caps.wasmMaxMemoryBytes`, and reuses compatible buffers without re-allocating.

#### `await warmUpWasmAsync()`

Pre-compiles all supported WASM binaries (`scalar`, `simd`, and `simdThreads` if `hasMultithreading`). Called automatically inside `QuantumCircuit.ready()`.

---

## 9. Numerical Precision, Determinism & Security Guarantees

| Area | Behavior & Guarantees |
| :--- | :--- |
| **Numerical Precision** | Default `precision: "float64"` (`16 B/amplitude`, up to `26` qubits in `1 GiB`) delivers full double precision (`~1e-15` single-amplitude accuracy, `~1e-12` across deep circuits). Optional `"float32"` (`8 B/amplitude`) cuts memory in half (up to `27` qubits in `1 GiB` with `maxQubits: 27`) and unlocks WebGPU compute & 2-complex `f32x4` SIMD kernels (~6–7 decimal digits). |
| **Zero-Amplitude Sampling Guard** | Both `measureAll()` and `measureAllMultishot()` ignore destructive interference residuals (`p <= 1e-26`), ensuring impossible basis states cannot be sampled even if `rng() === 0`. |
| **Deterministic Seeding** | Passing `options.seed` to `run()`, `runAsync()`, `setEngineOptions()`, or `measureAllMultishot()` configures a deterministic Mulberry32 PRNG for repeatable measurements and histograms. |
| **Clean Collapse / Reset** | `resetQubit()` and inline `measure`/`reset` operations project and renormalize the typed buffer in place and invalidate stale `collapsed` and `prob` caches automatically. |
| **Lazy `state` & `stateBits`** | `circuit.state` exposes non-zero amplitudes lazily via Proxy without allocating `2^n` objects upfront; `stateBits` updates on `initState()`, `resetState()`, and explicit `circuit.state = {...}` assignment, remaining untouched during fast `run()`/`runAsync()` sweeps. |
| **Barrier Preservation** | `barrier` gates are preserved in `exportToQASM()` and prevent cross-barrier gate fusion when execution callbacks (`onGate`/`onColumn`) require gate boundaries. |
| **Strict Typed Errors** | Invalid circuit structures, out-of-range wires/shots, unknown gates, unnormalized `initialState`, and unavailable hardware capabilities fail explicitly via typed `QuantumSimulatorError` subclasses rather than being silently ignored. |
| **Untrusted Input Sandboxing** | Zero `eval()` or `new Function()` usage anywhere: the recursive-descent expression parser rejects prototype lookups (`__proto__`, `constructor`), caps expression length at `4096` chars and AST depth at `64`, and OpenQASM 2.0 input is bounded (`<= 16 MiB`). |

---

## 10. Error Handling & Troubleshooting Catalog

Every simulator failure throws a subclass of `QuantumSimulatorError` (exported directly and under `errors.*`), each carrying `.name`, `.code`, `.message`, and optional `.details`.

| Error Class | Code | Verified Example Message | Common Cause & Fix |
| :--- | :--- | :--- | :--- |
| `ValidationError` | `ERR_VALIDATION` | `Gate "cx" expects 2 wire(s), got 1.` | Wrong gate arity, negative/duplicate wires, invalid `shots` (`< 1`), invalid `precision`, invalid `backend`, malformed QASM/IonQ/Qobj/Quil/Raw inputs (unless `errorCallback` is provided). |
| `UnsupportedOperationError` | `ERR_UNSUPPORTED_OPERATION` | `QASM line 1:48: Unknown or unsupported gate "magic".` | Running a gate never registered in `basicGates`/`customGates`, `opaque` QASM declarations, or unknown gates during parsing without `errorCallback`. |
| `MemoryLimitError` | `ERR_MEMORY_LIMIT` | `Requested 60 qubits exceeds practical classical statevector memory limits.` | Qubit count exceeds `maxQubits` (default `26`), `maxMemoryBytes`, or 32-bit WASM ceiling (`2 GiB`). Lower qubits, adjust `setEngineOptions({ maxQubits, maxMemoryBytes, precision: "float32" })`, or run with `backend: "js"` for `>= 28` qubits if host RAM permits. |
| `NumericalValidationError` | `ERR_NUMERICAL_VALIDATION` | `Invalid initialState norm (0). Statevector must be normalized.` | `NaN`/`Infinity` amplitude or zero-norm state passed to `initialState` / encountered at measurement. Ensure statevectors are finite and normalized. |
| `ExecutionTimeoutError` | `ERR_EXECUTION_TIMEOUT` | `Circuit execution aborted by AbortSignal.` | `timeoutMs` elapsed or `AbortController.abort()` triggered on `signal`. Increase `timeoutMs` or split work. |
| `CapabilityError` | `ERR_CAPABILITY` | `WebGPU is not available in this runtime.` | Explicitly pinned `backend: "wasm-threads"` / `"webgpu"` in synchronous `run()`, without `runAsync()`, or on a host lacking `SharedArrayBuffer` (COOP/COEP headers missing) / `navigator.gpu`. Leave `backend: "auto"` to allow graceful fallback. |

---

## 11. Density Matrix & Quantum Noise Simulation

Switch from pure statevector evolution to full mixed-state density matrix evolution or Monte Carlo trajectory simulation via `setEngineOptions`:

| `method` | Memory | Default `maxQubits` | Use Case |
| --- | --- | --- | --- |
| `"statevector"` *(default)* | $2^n \times 16$ B (`float64`) | `26` | Ideal unitary circuits & projective measurement. |
| `"density_matrix"` | $4^n \times 16$ B (`float64`) | `13` (`1 GiB`) | Exact mixed-state noise, decoherence, partial trace, & readout errors. |
| `"statevector_trajectory"` | $2^n \times 16$ B (`float64`) | `26` | Monte Carlo unraveling for noisy circuits with $n > 13$ (`measureAllMultishot`). |

### Noise Models & Quantum Channels

```js
import QuantumCircuit, {
  NoiseModel,
  QuantumError,
  ReadoutError,
  depolarizingError,
  pauliError,
  bitFlipError,
  phaseFlipError,
  bitPhaseFlipError,
  amplitudeDampingError,
  phaseDampingError,
  thermalRelaxationError,
  resetError,
  coherentUnitaryError,
  estimateDensityMatrixMemory,
} from "quantum-statevector-simulator";

const mem = estimateDensityMatrixMemory(10, "float64"); // { qubits: 10, stateDim: 1024, amplitudes: 1048576, bytes: 16777216, megabytes: 16 }

const noise = new NoiseModel();
noise.addAllQubitQuantumError(depolarizingError(0.001, 1), ["h", "rx", "ry", "rz"]);
noise.addAllQubitQuantumError(depolarizingError(0.01, 2), ["cx"]);
noise.addAllQubitQuantumError(thermalRelaxationError(50e-6, 70e-6, 50e-9), ["h"]);
noise.addAllQubitReadoutError(new ReadoutError([[0.985, 0.015], [0.02, 0.98]]));

const qc = new QuantumCircuit(3);
qc.setEngineOptions({ method: "density_matrix", precision: "float64" });
qc.setNoiseModel(noise);
qc.addGate("h", 0, 0);
qc.addGate("cx", 1, [0, 1]);
qc.addGate("cx", 2, [1, 2]);
await qc.runAsync();
```

- **`NoiseModel`**: `addAllQubitQuantumError(error, gates)`, `addQuantumError(error, gates, qubits)`, `addAllQubitReadoutError(readoutError)`, `addReadoutError(readoutError, qubits)`.
- **Channel Constructors**: `depolarizingError(p, numQubits)`, `pauliError(terms)`, `bitFlipError(p)`, `phaseFlipError(p)`, `bitPhaseFlipError(p)`, `amplitudeDampingError(gamma)`, `phaseDampingError(lambda)`, `thermalRelaxationError(t1, t2, gateTime, excitedStatePopulation?)`, `resetError(p0, p1)`, `coherentUnitaryError(unitaryFlat, numQubits)`, `new QuantumError(krausList, numQubits)`.

### Density Matrix Metrics & Inspection Methods

- `qc.setNoiseModel(noiseModel)` — Attaches (or clears with `null`) a `NoiseModel` for `density_matrix` or `statevector_trajectory` runs.
- `qc.getDensityMatrixView()` — Returns a zero-copy typed array view (`Float64Array` or `Float32Array`) over the vectorized $2^n \times 2^n$ density matrix (`flatIdx = row | (col << n)`).
- `qc.trace()` — Returns $\operatorname{Tr}(\rho)$ (should be `1.0`).
- `qc.purity()` — Returns $\operatorname{Tr}(\rho^2) \in [2^{-n}, 1]$ (`1.0` for pure states).
- `qc.entropy(base = 2)` — Returns von Neumann entropy $S(\rho) = -\operatorname{Tr}(\rho \log_{\text{base}} \rho)$ (`n <= 7`).
- `qc.expectationValue(observable)` — Computes $\operatorname{Tr}(O\rho)$ in $O(2^n)$ for Pauli strings (e.g. `"ZZ"`, `"IXY"`), weighted Pauli sums (`[{ pauli, coeff }]`), or dense $2^n \times 2^n$ observables.
- `qc.stateFidelity(target)` — Computes Uhlmann-Jozsa fidelity $F(\rho, \sigma)$ against a pure statevector or another `QuantumCircuit` / density matrix.
