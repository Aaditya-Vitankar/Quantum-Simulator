# Quantum Statevector & Density Matrix Simulator — Technical Architecture

## 1. Layered Module Architecture

The codebase is organized into cleanly decoupled layers covering both the **Statevector Simulator**, **Density Matrix Simulator**, and **Hybrid Trajectory Runner** with zero external runtime dependencies:

```text
src/
├── errors.js                              # Shared typed error hierarchy (ValidationError, MemoryLimitError, etc.)
├── index.js                               # Public ESM entry point (QuantumCircuit, NoiseModel, errors, utilities)
├── index.cjs                              # CommonJS shim with ESM-to-UMD fallback for Node 18/20/22+
├── math/
│   ├── safe-expr.js                       # Shared recursive-descent math expression parser & evaluator (no eval)
│   └── complex-matrix.js                  # Shared complex matrix algebra, unitarity checks, Euler ZYZ
├── ir/
│   ├── gate-definitions.js                # Shared 55 built-in gate definitions & multi-format alias tables
│   ├── circuit-ir.js                      # Shared compact flat IR (op type, targets, controls, matrices, creg conditions)
│   ├── statevector-optimizer.js           # Statevector Simulator: dead-op removal, commuting pack & unitary fusion
│   └── density-matrix-optimizer.js        # Density Matrix Simulator: superoperator fusion & specialized 2Q lowering
├── memory/
│   ├── capability-probe.js                # Shared runtime detection (WASM, SIMD, SAB, Workers, WebGPU, cores, RAM)
│   └── state-buffer.js                    # Shared Statevector (2^n) & Density Matrix (4^n) memory pooling & limits
├── noise/
│   ├── quantum-errors.js                  # Density Matrix & Trajectory: CPTP Kraus channels, Choi solver, ReadoutError
│   └── noise-model.js                     # Density Matrix & Trajectory: NoiseModel per-gate & per-qubit rule container
├── kernels/
│   ├── statevector-kernels.js             # Statevector Simulator: TypedArray specialized & fused N-qubit JS kernels
│   ├── density-matrix-kernels.js          # Density Matrix Simulator: 2n unitary lowering, reset, depolarize & O(2^n) readout
│   ├── wasm-bytes.js                      # Shared precompiled WASM binaries (SIMD, threaded SIMD, scalar)
│   └── wasm-backend.js                    # Shared WASM & WASM-SIMD execution backend + memory bridge
├── sampling/
│   ├── statevector-measurement.js         # Statevector Simulator: probabilities, collapse, sorted CDF sampling & PRNG
│   └── density-matrix-metrics.js          # Density Matrix Simulator: expectationValue, fidelity, entropy, reduced DM
├── workers/
│   ├── webgpu-backend.js                  # Shared WGSL WebGPU compute backend (float32 Statevector & vectorized DM)
│   ├── worker-runtime.js                  # Shared SharedArrayBuffer worker pool (up to 16 workers, Statevector & DM)
│   └── trajectory-runner.js               # Hybrid Monte Carlo wavefunction unraveling runner (noisy n = 14..26)
├── backends/
│   └── backend-selector.js                # Shared adaptive capability-driven backend selection & fallback
├── parsers/                               # Shared circuit importers
│   ├── qasm-parser.js                     # Zero-dependency OpenQASM 2.0 lexer/parser & custom gate expander
│   ├── quil-parser.js                     # Quil parser (gates, DEFGATE, DEFCIRCUIT, DECLARE, MEASURE, RESET, FENCE)
│   ├── qobj-parser.js                     # Qobj JSON importer (bfunc, conditionals, measure)
│   ├── ionq-parser.js                     # IonQ JSON importer
│   └── raw-serializer.js                  # Raw program serializer & importer (importRaw / exportRaw)
├── exporters/                             # Shared code, JSON, & SVG exporters
│   ├── expr-format.js                     # Safe AST expression formatting & Jupyter notebook builders
│   ├── gate-metadata.js                   # Export metadata templates for Qiskit, Cirq, CUDA-Q, Q#, Braket, QuEST, PyQuil, AQASM, SVG
│   ├── code-exporters.js                  # Multi-target code generators (QASM, Quil, JS, Qiskit, CUDA-Q, Cirq, TFQ, Q#, QuEST, PyQuil, AQASM, Braket)
│   └── json-svg-exporters.js              # Qobj, IonQ, Quirk, Generator dataset & themed SVG circuit renderers
└── compat/
    ├── state-proxy.js                     # Zero-copy lazy Proxy exposing sparse circuit.state dictionary semantics
    └── quantum-circuit.js                 # Primary public QuantumCircuit facade for Statevector, DM, & Trajectory engines
```

---

## 2. Statevector Representation & Memory Strategy

### Layout Choice: Interleaved Complex Pairs (`[re_0, im_0, re_1, im_1, ...]`)
- **Complex128 (Default, `precision: "float64"`):** `Float64Array` of length `2^(n+1)` (`2^n × 16` bytes, up to `26` qubits in `1 GiB`), naturally 16-byte aligned in `ArrayBuffer` / `SharedArrayBuffer` / `WebAssembly.Memory`.
- **Complex64 (Optional, `precision: "float32"`):** `Float32Array` of length `2^(n+1)` (`2^n × 8` bytes, up to `27` qubits in `1 GiB`), unlocking WebGPU compute & 2-complex `f32x4` WASM SIMD kernels.
- **Advantages over Split Real/Imag (`SoA`):**
  1. Single allocation and single base pointer (`buf[2*i]`, `buf[2*i+1]`).
  2. Each complex amplitude `(re, im)` occupies contiguous bytes in the same cache line (half the TLB & cache-stream misses on strided multi-qubit gates).
  3. Direct `v128.load` / `v128.store` mapping to WebAssembly `f32x4` (two complex numbers per SIMD register) and `f64x2` (one complex number per SIMD register), plus direct alignment with WGSL `vec2<f32>`.

### Memory Safety & Reuse
- **Pre-allocation estimation:** Before allocating `2^n × bytesPerAmplitude`, check against configured `maxQubits` (default `26`) / `maxMemoryBytes`, `navigator.deviceMemory` heuristics (browser) or `os.totalmem()` (Node), and WebAssembly linear memory limits (`<= 2 GiB`).
- **Buffer pooling / in-place reuse:** `StateBuffer` reuses allocated typed/WASM buffers across repeated `run()` calls and across dynamic multishot re-executions (`measureAllMultishot`) when `numQubits` and `precision` do not grow, and exposes `.dispose()` to release large buffers promptly.
- **Lazy `circuit.state` Proxy:** Never materializes `2^n` JS objects unless a caller explicitly calls `stateAsArray()`, `stateAsSimpleArray()`, or enumerates `circuit.state`.

---

## 3. High-Performance Gate Execution & Fusion

### Qubit Indexing Convention
- Internal engine uses **little-endian qubit indexing** (`wire 0` = bit `0`, `wire k` = bit `k`), matching Qiskit conventions.
- When `reverseBitOrder === true`, wire `w` is mapped once during IR lowering to `(numQubits - 1) - w`.
- Gate matrices defined with `wires[0]` as MSB of `U` are mapped once per unique gate to LSB-first `[w_{k-1}, ..., w_0]` or dispatched directly to specialized kernels.

### Specialized `O(2^n)` & Subspace `O(2^{n-c})` Kernels
1. **Single-Qubit Specialized Kernels:**
   - `id`: eliminated in IR optimization.
   - `x`, `y`: pure swaps / sign flips (0 multiplies).
   - `z`, `s`, `sdg`: half-space (`0.5 × 2^n`) phase updates (`s`/`sdg` need 0 multiplies).
   - `u1`/`t`/`tdg`/`r2`/`r4`/`r8`: half-space diagonal phase multiply (`0.5 × 2^n` complex multiplies).
   - `rz`/`vz`: diagonal 2-element phase multiply (no cross-terms).
   - `h`: specialized `invSqrt2 * (a0 ± a1)` butterfly (4 real muls vs 16 for generic 2×2).
   - `rx`, `ry`: real/pure-imag structured butterflies (halved FLOPs).
   - Generic `2×2` (`u2`, `u3`, `srn`, `srndg`, `gpi`, `gpi2`, fused 1q): SIMD `f64x2` / `f32x4` kernel.
2. **Two-Qubit & Controlled Kernels:**
   - `swap`: `0.25 × 2^n` pair swaps (0 FLOPs).
   - `cx`, `cy`, `cz`, `ch`, `csrn`, `crx`, `cry`, `crz`, `cu1`, `cu2`, `cu3`, `cs`, `ct`, `csdg`, `ctdg`: Qiskit Aer `index0`-style subspace traversal over only `2^{n-1}` / `2^{n-2}` / `2^{n-c}` indices where control bit(s) == 1.
   - `ccx`, `cswap`, `mcx`, `mcu1`: direct `O(2^{n-c})` subspace kernels up to `30` qubits in WASM SIMD/Workers with $O(k)$ registration (no $2^k$ circuit decomposition overhead).
   - `xx`, `yy`, `iswap`, `srswap`, `xy`: 2×2 subspace butterflies on `(00,11)` / `(01,10)` instead of dense 4×4 matrix multiplication.
   - `zz` & multi-qubit diagonal gates: in-place diagonal scaling without temp caches.
3. **N-Qubit Fused Unitary (`k = 2..4` qubits):**
   - Stack/header small scratch array (`4..16` complex values) loaded once per `index0` tuple, multiplied by fused `2^k × 2^k` unitary, stored once.

### Circuit Optimization & Intelligent Gate Fusion
1. **Dead-Op & Algebraic Simplification:**
   - Remove `id` and redundant `barrier` nodes (preserving barriers when `preserveCallbacks` / classical boundaries require).
   - Merge consecutive 1-qubit gates on the same qubit into a single 2×2 unitary (and cancel adjacent self-inverses).
2. **Topological Commuting Gate Packing:**
   - Reorders commuting gates acting on disjoint qubit sets into contiguous local clusters (`<= maxFusedQubits`) while strictly preserving causal DAG dependencies across qubits, unlocking multi-qubit fusion even when gates interleave across many wires.
3. **Diagonal Gate Fusion:**
   - Combine adjacent commuting diagonal gates (`rz`, `u1`, `s`, `t`, `z`, `cu1`, `cz`, `zz`, `crz`, etc.) acting on `<= maxDiagQubits` into a single diagonal operation (accelerating QFT and QAOA/Ising workloads).
4. **Cost-Based N-Qubit Fusion (`float32` & `float64`):**
   - Enabled above `fusionThreshold` (`12` default; `maxFusedQubits = 4` default on CPU WASM/JS, capped to `2` for `n < 16` unless `fusionThreshold === 2` and capped to `2` on WebGPU) using a bounded dynamic-programming cost model balancing memory bandwidth against `2^{2k}` compute cost. Both `float32` (`f32x4` paired 2-block SIMD) and `float64` (`f64x2` SIMD) execute fused `2Q`/`3Q`/`4Q` unitary and diagonal (`diagn`, including diagonal `matn` detection) kernels natively across worker threads.

---

## 4. Adaptive Backend Selection

At startup, `CapabilityProbe` inspects the runtime environment (browser or Node.js) and builds a hardware capability profile:

| Backend | Requirements | Synchronous `run()` | Async `runAsync()` | Typical Sweet Spot |
|---|---|---|---|---|
| `wasm-threads` | WASM + SIMD + `SharedArrayBuffer` + Workers (`cores > 1`) | No (requires `runAsync()`) | Yes | `n >= 16` on multi-core CPUs |
| `wasm-simd` | WASM + `v128` SIMD | Yes (once compiled / sync if allowed) | Yes | `n = 8..15` single-thread |
| `wasm` | WASM baseline | Yes | Yes | Older runtimes without WASM SIMD |
| `js` | Always available | Yes | Yes | Small circuits (`n <= 7`) & universal fallback |
| `webgpu` | `navigator.gpu` adapter + device | No (GPU is async) | Yes (deep `float32`, `n >= 22`, `opCount >= 80`) | Large deep `float32` circuits within `maxStorageBufferBindingSize` |

**Selection Policy:**
- Small circuits (`n <= 7`, `<= 128` amplitudes): `js` backend avoids WASM call/marshaling overhead for sub-millisecond circuits.
- Async `float32` GPU candidates (`n >= 22`, `opCount >= 80` within WebGPU storage limits): `webgpu`.
- Async multi-core (`n >= parallelThreshold`): `wasm-threads`.
- Medium circuits (`8 <= n < parallelThreshold`): `wasm-simd` -> `wasm` -> `js`.
- Pinning an unavailable backend explicitly throws `CapabilityError`.

---

## 5. Measurement & Shot Sampling

- **Marginal probabilities (`probabilities()`):** Single linear `O(2^n)` pass accumulating `P(q_w = 1)` across all wires simultaneously.
- **Bloch vectors (`angles()`) & top-K readout (`topStates()`, `getReadoutSummary()`):** Cache-tiled single-pass Bloch reduction for low wires (`q <= 11`) + sequential high-wire streaming (clamping `radius < 1e-14` to `theta = 0, phi = 0`), paired with a single `O(2^n log K)` fixed-size min-heap scan for top basis states without `2^n` JS object allocations.
- **Single-shot collapse (`measure()`, `measureAll()`, `resetQubit()`):** Single-pass CDF scan (`O(2^n)`) ignoring cancellation residual noise (`p <= 1e-26`), with in-place projection + renormalization.
- **High-throughput multishot (`measureAllMultishot(shots)`):**
  - **Static circuits:** Generate `shots` uniform floats, sort ascending (`O(shots log shots)`), and perform **one single `O(2^n)` sweep** over the statevector (`O(2^n + shots log shots)` total time, zero `O(2^n)` auxiliary buffers).
  - **Dynamic circuits:** Reuse the compiled IR and pooled `StateBuffer` across shots (`O(shots × circuit_cost)` with zero re-parsing or re-allocation).

---

## 6. Build Pipeline & Distribution Bundles

1. **`npm run build:wasm`** (`scripts/build-wasm.js`): Synthesizes WebAssembly Text (WAT) kernels for `simd`, `simdThreads`, and `scalar`, compiles via `wabt`, and embeds compact base64 binaries directly inside `src/kernels/wasm-bytes.js` for zero-fetch synchronous/asynchronous loading.
2. **`npm run build:bundle`** (`scripts/build-bundle.js`): Traces all 33 ESM modules from `src/index.js` and emits standalone zero-dependency targets:
   - `dist/quantum-simulator.js` — Native ESM bundle (`export default`, named exports)
   - `dist/quantum-simulator.umd.js` — Browser UMD (`window.QuantumCircuit`) / AMD / CJS
   - `dist/quantum-simulator.umd.cjs` — Node.js CommonJS entrypoint referenced by `package.json` (`main`, `require`)

---

## Density Matrix & Quantum Noise Architecture

When `method: "density_matrix"` is enabled, an $n$-qubit density matrix $\rho \in \mathbb{C}^{2^n \times 2^n}$ is stored in column-major vectorized form $|\rho\rangle\rangle \in \mathbb{C}^{2^{2n}}$ (`flatIdx = row | (col << n)`), reusing the existing `StateBuffer` ($2n$-qubit layout, default `maxQubits: 13` in `float64` = `1 GiB`) and backend executors (`JS`, `WASM-SIMD`, `WASM-Threads`, and `WebGPU` in `float32`).

- **Noise Channels & Superoperators (`src/noise/quantum-errors.js`, `src/noise/noise-model.js`)** — Implements `QuantumError` (CPTP Kraus validation + superoperator construction $S = \sum_m K_m^* \otimes K_m$ in doubled LSB wire order `[q, q + n]`), `ReadoutError`, `depolarizingError`, `pauliError`, `bitFlipError`, `phaseFlipError`, `bitPhaseFlipError`, `amplitudeDampingError`, `phaseDampingError`, `thermalRelaxationError` (including $4 \times 4$ Choi matrix Jacobi eigendecomposition for $T_1 < T_2 \le 2T_1$), `resetError`, `coherentUnitaryError`, and `NoiseModel`.
- **Density Matrix Kernels (`src/kernels/density-matrix-kernels.js` + `scripts/build-wasm.js`)** — Implements unitary expansion to $2n$ qubits ($U^*_{\text{col}} \otimes U_{\text{row}}$), mixed-state projective measurement & reset, $O(2^n)$ diagonal probability extraction, $O(2^n)$ 1Q partial trace, and specialized WASM `v128` SIMD kernels (`dm_depolarize1q_f64/f32`, `dm_depolarize2q_f64/f32`, `dm_cx_depol2q_f64/f32`, `dm_fused_cx_2q_f64/f32`, `dm_cp2q_f64/f32`, `dm_swap2q_f64/f32`, `dm_reset1q_f64/f32`, `dm_zero_init_f64/f32`).
- **Selective DM Optimizer (`src/ir/density-matrix-optimizer.js`)** — Fuses consecutive ideal unitary runs, commutes and merges 1Q unitaries/superoperators across columns, absorbs 1Q superoperators and 2Q depolarizing noise directly into `dm_fused_cx_2q` / 4-wire superoperator passes across `cx`, `cz`, `cp`, `swap`, `xx`, `yy`, `zz`, `sub0110`, and `cu2x2`, merges consecutive 4-wire 2Q superoperators, lowers `cp`/`swap` to single-pass 2Q DM kernels, and expands to `4x4` `matn` ops when targeting `WebGPU` (`allowCustomDMKernels: false`).
- **Metrics & Trajectory Fallback (`src/sampling/density-matrix-metrics.js`, `src/workers/trajectory-runner.js`)** — Provides `trace()`, `purity()` (accelerated via WASM SIMD `norm()` on WASM-backed density matrices), `entropy()`, `expectationValue()`, `stateFidelity()`, and `statevector_trajectory` Monte Carlo unraveling (using pre-resolved noise lookups and `wasm-simd` for `n >= 6`) for large noisy circuits ($n > 13$).
