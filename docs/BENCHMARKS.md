# Quantum Statevector Simulator — Benchmarks & Scaling Report

## 1. 1-to-20 Qubits × 1-to-200 Randomized Gates Sweep (vs Qiskit)

Benchmarks `4,000` deterministic randomized quantum circuits (`n = 1..20` qubits, `g = 1..200` gates per qubit count; total `402,000` gate operations) across:
- **Quantum Statevector Simulator (`backend: "auto"`):** Adaptive engine (`js` for `n <= 7`, `wasm-simd` for `n = 8..15`, `wasm-threads` for `n >= 16`, measured after 1-time `78.7 ms` warm-up).
- **Qiskit Aer (`AerSimulator(method="statevector")`)**: Full `1..200` sweeps across all `n = 1..20` (`4,000` circuits, using Aer-native basis gates without transpilation overhead).
- **Qiskit `Statevector` (`qiskit.quantum_info.Statevector`)**: Full `1..200` sweeps for `n = 1..14`; sampled checkpoints `[1, 10, 25, 50, 75, 100, 125, 150, 175, 200]` for `n = 15..20` (due to `~2.7s` per 200-gate circuit at `n = 20`).

> **Accuracy Checkpoints (`n = 1..20`) vs Qiskit Aer:** `maxProbDiff = 3.664e-14`, `maxAmpDiff = 2.559e-15`

### Per-Qubit Full Sweep Totals (200 Circuits Each: `g = 1..200`)

| `n` | Selected Backend | Simulator Total (ms) | Simulator Median (ms) | Qiskit Aer Total (ms) | Qiskit Python SV Total (ms) | Speedup vs Aer |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | `js` | 82.52 | 0.377 | 369.65 | 304.55 | **4.48x** |
| 2 | `js` | 98.29 | 0.453 | 468.74 | 388.08 | **4.77x** |
| 3 | `js` | 93.27 | 0.438 | 460.53 | 392.81 | **4.94x** |
| 4 | `js` | 92.41 | 0.440 | 469.40 | 405.96 | **5.08x** |
| 5 | `js` | 90.01 | 0.428 | 501.44 | 412.64 | **5.57x** |
| 6 | `js` | 92.66 | 0.444 | 478.14 | 424.42 | **5.16x** |
| 7 | `js` | 93.87 | 0.457 | 483.30 | 427.46 | **5.15x** |
| 8 | `wasm-simd` | 117.77 | 0.577 | 482.36 | 443.12 | **4.10x** |
| 9 | `wasm-simd` | 117.97 | 0.607 | 491.29 | 472.17 | **4.16x** |
| 10 | `wasm-simd` | 155.52 | 0.765 | 531.12 | 526.32 | **3.42x** |
| 11 | `wasm-simd` | 156.23 | 0.780 | 564.92 | 591.72 | **3.62x** |
| 12 | `wasm-simd` | 179.93 | 0.976 | 662.06 | 723.05 | **3.68x** |
| 13 | `wasm-simd` | 191.76 | 0.972 | 850.65 | 1051.26 | **4.44x** |
| 14 | `wasm-simd` | 285.82 | 1.458 | 1256.39 | 1845.04 | **4.40x** |
| 15 | `wasm-simd` | 449.10 | 2.221 | 1795.10 | ckpts | **4.00x** |
| 16 | `wasm-threads` | 935.28 | 4.375 | 2030.02 | ckpts | **2.17x** |
| 17 | `wasm-threads` | 1235.77 | 6.038 | 2512.04 | ckpts | **2.03x** |
| 18 | `wasm-threads` | 1808.92 | 9.326 | 3496.02 | ckpts | **1.93x** |
| 19 | `wasm-threads` | 2479.05 | 12.097 | 5143.91 | ckpts | **2.07x** |
| 20 | `wasm-threads` | 5157.21 | 20.384 | 7891.79 | ckpts | **1.53x** |

**All 4,000 circuits cumulative execution time (`n = 1..20`, `g = 1..200`):**  
Simulator = **13,913.4 ms (13.91 s)** vs Qiskit Aer = **30,938.9 ms (30.94 s)** (**2.22x faster** overall across 4,000 circuits).

### Single-Circuit Comparison at `g = 200` Gates (`n = 1..20`)

| `n` | Simulator (ms) | Qiskit Aer (ms) | Qiskit Python SV (ms) | Speedup vs Aer | Speedup vs Python SV |
| :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | 0.426 | 3.249 | 2.796 | **7.63x** | **6.6x** |
| 2 | 0.505 | 4.236 | 3.552 | **8.39x** | **7.0x** |
| 3 | 0.653 | 4.358 | 3.721 | **6.67x** | **5.7x** |
| 4 | 1.587 | 4.515 | 4.322 | **2.84x** | **2.7x** |
| 5 | 0.580 | 4.154 | 3.729 | **7.16x** | **6.4x** |
| 6 | 0.631 | 4.292 | 3.970 | **6.80x** | **6.3x** |
| 7 | 0.815 | 4.203 | 3.885 | **5.16x** | **4.8x** |
| 8 | 0.750 | 4.340 | 4.094 | **5.79x** | **5.5x** |
| 9 | 0.885 | 4.509 | 4.437 | **5.09x** | **5.0x** |
| 10 | 0.884 | 4.712 | 4.990 | **5.33x** | **5.6x** |
| 11 | 1.002 | 5.294 | 5.546 | **5.28x** | **5.5x** |
| 12 | 1.281 | 6.249 | 7.289 | **4.88x** | **5.7x** |
| 13 | 1.342 | 7.851 | 10.271 | **5.85x** | **7.7x** |
| 14 | 2.569 | 11.678 | 17.623 | **4.55x** | **6.9x** |
| 15 | 4.234 | 16.724 | 51.362 | **3.95x** | **12.1x** |
| 16 | 6.989 | 19.126 | 215.109 | **2.74x** | **30.8x** |
| 17 | 10.300 | 24.534 | 384.783 | **2.38x** | **37.4x** |
| 18 | 15.455 | 34.260 | 696.760 | **2.22x** | **45.1x** |
| 19 | 22.023 | 52.350 | 1402.058 | **2.38x** | **63.7x** |
| 20 | 34.032 | 65.534 | 2719.036 | **1.93x** | **79.9x** |

---

## 2. Internal Backend Suite (`npm run bench`)

Measured via `node benchmark/run-benchmarks.js` on Node `v22.17.0` (`12th Gen Intel Core i9-12900`, `24` logical cores, `31.68 GiB` RAM, Windows 11):

### Category A: Warm-up & Statevector Initialization (`float64`)
- **Backend warm-up:** `WASM = 0.35 ms`, `WorkerPool (8 workers) = 33.83 ms`
- `n=12` (`0.06 MiB`): `0.00 ms` | `n=16` (`1.00 MiB`): `0.04 ms` | `n=20` (`16.00 MiB`): `0.36 ms` | `n=22` (`64.00 MiB`): `4.63 ms`

### Category B & C: Raw Gate Kernels (`10` Unfused Gates at `n = 18`)

| Gate | JS (`ms`) | WASM-SIMD (`ms`) | WASM-Threads (`ms`) |
| :--- | :---: | :---: | :---: |
| `x` / `y` / `z` | 3.14 / 2.99 / 2.17 | 2.22 / 2.36 / 1.24 | 1.82 / 1.77 / 1.70 |
| `h` / `s` / `t` | 3.52 / 2.06 / 2.43 | 2.40 / 1.34 / 1.28 | 1.66 / 1.59 / 1.64 |
| `rx` / `ry` / `rz` | 3.83 / 3.78 / 3.72 | 1.71 / 2.35 / 2.25 | 1.84 / 1.76 / 1.84 |
| `cx` / `cy` / `cz` | 2.19 / 6.01 / 1.69 | 1.91 / 3.56 / 1.77 | 1.86 / 2.06 / 1.77 |
| `swap` / `cu1` / `ccx` | 1.98 / 1.66 / 2.55 | 1.71 / 1.67 / 1.74 | 1.72 / 1.67 / 1.78 |

### Category D: Full Circuit Workloads (`GHZ`, `QFT`, `DeepAnsatz-8`, `Random-12`)

| Circuit & Qubits | Gates / Depth | Memory (`f64`) | JS (`ms`) | WASM-SIMD (`ms`) | Threads-f64 (`ms`) | Threads-f32 (`ms`) | Auto (`ms`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `GHZ` (`n=14`) | `14 / 14` | `0.25 MiB` | 0.26 | 0.19 | 0.95 | 1.04 | 0.43 (`wasm-simd`) |
| `GHZ` (`n=20`) | `20 / 20` | `16.00 MiB` | 16.33 | 13.69 | 7.32 | 5.85 | 5.92 (`wasm-threads`) |
| `QFT` (`n=14`) | `112 / 28` | `0.25 MiB` | 1.61 | 1.13 | 4.12 | 3.69 | 1.32 (`wasm-simd`) |
| `QFT` (`n=20`) | `220 / 40` | `16.00 MiB` | 164.91 | 120.27 | 35.19 | 37.14 | 35.18 (`wasm-threads`) |
| `DeepAnsatz-8` (`n=14`) | `276 / 24` | `0.25 MiB` | 3.92 | 1.75 | 2.61 | 2.61 | 1.89 (`wasm-simd`) |
| `DeepAnsatz-8` (`n=20`) | `396 / 24` | `16.00 MiB` | 311.09 | 133.89 | 29.84 | 29.01 | 30.92 (`wasm-threads`) |
| `Random-12` (`n=18`) | `318 / 24` | `4.00 MiB` | 102.46 | 48.79 | 14.67 | 12.99 | 13.15 (`wasm-threads`) |

### Category E: Probability & Multishot Sampling Latency

| Qubits (`n`) | `probabilities()` | 1-Shot `measureAll(true)` | 1,000 Shots | 100,000 Shots |
| :---: | :---: | :---: | :---: | :---: |
| `12` | `0.06 ms` | `0.12 ms` | `0.71 ms` | `10.52 ms` |
| `16` | `1.07 ms` | `0.25 ms` | `0.79 ms` | `20.18 ms` |
| `20` | `21.38 ms` | `0.67 ms` | `3.67 ms` | `44.42 ms` |
