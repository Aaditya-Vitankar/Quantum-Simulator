# Quantum Statevector Simulator — Benchmarks & Scaling Report

## 1. 1-to-27 Qubits × 1-to-1000 Randomized Gates Sweep (vs Qiskit)

Benchmarks deterministic randomized quantum circuits (`n = 1..27` qubits, `g = 1..1000` gate depths) across:
- **Quantum Statevector Simulator (`backend: "auto"`, run with `precision: "float32"`):** Adaptive engine (`js` for `n <= 7`, `wasm-simd` for `n = 8..15`, `wasm-threads` for `n >= 16`, with full `f32x4` SIMD kernels, topological commuting gate packing, and 2–4 qubit unitary/diagonal fusion; measured after 1-time `42.1 ms` warm-up; engine default precision is `float64` with `maxQubits: 26`).
- **Qiskit Aer (`AerSimulator(method="statevector")`, C++ AVX2+OMP `complex128`):** Full `1..1000` sweeps across `n = 1..17` (`17,000` circuits) and depth checkpoints `[1, 10, 50, 100, 250, 500, 1000]` across `n = 18..27` (native basis gates, without transpilation overhead).
- **Qiskit `Statevector` (`qiskit.quantum_info.Statevector`):** Full `1..1000` sweeps for `n = 1..12` (`12,000` circuits) and checkpoints `[1, 10, 50, 100, 250, 500, 1000]` for `n = 13..20` (`12.82 s` at `n = 20, g = 1000`).

> **Accuracy Checkpoints (`n = 1..27`, `g ∈ {1, 100, 500, 1000}`) vs Qiskit Aer (`float64`):** `maxProbDiff = 7.661e-7`, `maxAmpDiff = 3.432e-7`

### Cumulative Full-Sweep Totals (`g = 1..1000` Exhaustive per Qubit Count)

- **`n = 1..12` (`12,000` circuits):** Simulator = **`11.30 s`** vs Qiskit Aer = **`134.86 s` (`11.93x` faster)** vs Qiskit Python `Statevector` = **`147.31 s` (`13.03x` faster)**.
- **`n = 1..17` (`17,000` circuits, ~8.5M gates):** Simulator = **`51.52 s`** vs Qiskit Aer = **`320.10 s` (`6.21x` faster)**.

| `n` | Selected Backend | Simulator Total (ms) | Simulator Median (ms) | Qiskit Aer Total (ms) | Qiskit Python SV Total (ms) | Speedup vs Aer |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | `js` | 460.78 | 0.445 | 7496.62 | 7291.91 | **16.27x** |
| 2 | `js` | 565.12 | 0.527 | 9862.27 | 9169.51 | **17.45x** |
| 3 | `js` | 620.17 | 0.603 | 9514.12 | 9229.78 | **15.34x** |
| 4 | `js` | 620.73 | 0.593 | 9435.97 | 9289.34 | **15.20x** |
| 5 | `js` | 621.78 | 0.602 | 9531.43 | 9526.89 | **15.33x** |
| 6 | `js` | 642.89 | 0.652 | 9556.37 | 9762.05 | **14.86x** |
| 7 | `js` | 672.65 | 0.668 | 9683.17 | 9993.38 | **14.40x** |
| 8 | `wasm-simd` | 841.95 | 0.811 | 9709.71 | 10307.13 | **11.53x** |
| 9 | `wasm-simd` | 794.61 | 0.780 | 23355.54 | 29421.86 | **29.39x** |
| 10 | `wasm-simd` | 1493.15 | 1.452 | 10754.05 | 12138.87 | **7.20x** |
| 11 | `wasm-simd` | 1730.93 | 1.714 | 11736.60 | 13923.51 | **6.78x** |
| 12 | `wasm-simd` | 2237.34 | 2.252 | 14222.78 | 17260.71 | **6.36x** |
| 13 | `wasm-simd` | 3019.00 | 3.069 | 18800.57 | ckpts | **6.23x** |
| 14 | `wasm-simd` | 4618.48 | 4.570 | 28047.70 | ckpts | **6.07x** |
| 15 | `wasm-simd` | 7774.22 | 7.779 | 40305.19 | ckpts | **5.18x** |
| 16 | `wasm-threads` | 10754.19 | 10.428 | 46102.97 | ckpts | **4.29x** |
| 17 | `wasm-threads` | 14053.32 | 13.650 | 51982.21 | ckpts | **3.70x** |

### Single-Circuit Comparison at `g = 1000` Gates (`n = 1..27`)

| `n` | Selected Backend | Simulator (ms) | Qiskit Aer (ms) | Qiskit Python SV (ms) | Speedup vs Aer | Speedup vs Python SV |
| :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| 1 | `js` | 0.494 | 14.707 | 14.597 | **29.77x** | **29.5x** |
| 2 | `js` | 1.269 | 19.581 | 18.040 | **15.43x** | **14.2x** |
| 3 | `js` | 0.859 | 19.192 | 17.803 | **22.34x** | **20.7x** |
| 4 | `js` | 0.778 | 18.945 | 18.298 | **24.35x** | **23.5x** |
| 5 | `js` | 0.840 | 18.776 | 18.979 | **22.35x** | **22.6x** |
| 6 | `js` | 1.099 | 18.914 | 18.726 | **17.21x** | **17.0x** |
| 7 | `js` | 1.064 | 18.518 | 19.150 | **17.40x** | **18.0x** |
| 8 | `wasm-simd` | 1.026 | 19.492 | 20.262 | **19.00x** | **19.7x** |
| 9 | `wasm-simd` | 1.644 | 46.761 | 70.296 | **28.44x** | **42.8x** |
| 10 | `wasm-simd` | 3.041 | 21.252 | 25.100 | **6.99x** | **8.3x** |
| 11 | `wasm-simd` | 2.935 | 22.509 | 27.054 | **7.67x** | **9.2x** |
| 12 | `wasm-simd` | 4.157 | 28.895 | 34.977 | **6.95x** | **8.4x** |
| 13 | `wasm-simd` | 5.186 | 36.617 | 53.556 | **7.06x** | **10.3x** |
| 14 | `wasm-simd` | 10.035 | 53.387 | 85.649 | **5.32x** | **8.5x** |
| 15 | `wasm-simd` | 16.076 | 85.573 | 212.211 | **5.32x** | **13.2x** |
| 16 | `wasm-threads` | 20.483 | 89.006 | 945.314 | **4.35x** | **46.2x** |
| 17 | `wasm-threads` | 26.567 | 102.788 | 1743.785 | **3.87x** | **65.6x** |
| 18 | `wasm-threads` | 39.521 | 69.506 | 3374.001 | **1.76x** | **85.4x** |
| 19 | `wasm-threads` | 54.364 | 124.613 | 6384.003 | **2.29x** | **117.4x** |
| 20 | `wasm-threads` | 93.645 | 182.377 | 12823.073 | **1.95x** | **136.9x** |
| 21 | `wasm-threads` | 158.019 | 351.555 | — | **2.22x** | — |
| 22 | `wasm-threads` | 390.208 | 1024.759 | — | **2.63x** | — |
| 23 | `wasm-threads` | 1307.326 | 2409.650 | — | **1.84x** | — |
| 24 | `wasm-threads` | 3013.608 | 4738.217 | — | **1.57x** | — |
| 25 | `wasm-threads` | 6844.993 | 9508.746 | — | **1.39x** | — |
| 26 | `wasm-threads` | 12771.557 | 17512.295 | — | **1.37x** | — |
| 27 | `wasm-threads` | 25767.372 | 37776.798 | — | **1.47x** | — |

---

## 2. Internal Backend Suite (`npm run bench`)

Measured via `node benchmark/run-benchmarks.js` on Node `v22.17.0` (`12th Gen Intel Core i9-12900`, `24` logical cores, `31.68 GiB` RAM, Windows 11):

### Category A: Warm-up & Statevector Initialization (`float64`)
- **Backend warm-up:** `WASM = 0.31 ms`, `WorkerPool (8 workers) = 36.53 ms`
- `n=12` (`0.06 MiB`): `0.00 ms` | `n=16` (`1.00 MiB`): `0.03 ms` | `n=20` (`16.00 MiB`): `0.39 ms` | `n=22` (`64.00 MiB`): `4.69 ms`

### Category B & C: Raw Gate Kernels (`10` Unfused Gates at `n = 18`)

| Gate | JS (`ms`) | WASM-SIMD (`ms`) | WASM-Threads (`ms`) |
| :--- | :---: | :---: | :---: |
| `x` / `y` / `z` | 2.79 / 3.34 / 2.47 | 1.23 / 1.10 / 0.75 | 1.55 / 1.56 / 1.50 |
| `h` / `s` / `t` | 4.52 / 2.09 / 2.78 | 1.27 / 0.80 / 0.76 | 1.61 / 1.51 / 1.49 |
| `rx` / `ry` / `rz` | 4.71 / 4.74 / 4.61 | 0.99 / 0.88 / 1.17 | 1.51 / 1.52 / 1.47 |
| `cx` / `cy` / `cz` | 1.75 / 6.16 / 1.59 | 1.19 / 3.58 / 1.18 | 1.50 / 2.07 / 1.50 |
| `swap` / `cu1` / `ccx` | 1.91 / 1.71 / 2.33 | 1.16 / 1.79 / 1.47 | 1.61 / 1.63 / 1.66 |

### Category D: Full Circuit Workloads (`GHZ`, `QFT`, `DeepAnsatz-8`, `Random-12`)

| Circuit & Qubits | Gates / Depth | Memory (`f64`) | JS (`ms`) | WASM-SIMD (`ms`) | Threads-f64 (`ms`) | Threads-f32 (`ms`) | Auto (`ms`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `GHZ` (`n=14`) | `14 / 14` | `0.25 MiB` | 0.45 | 0.19 | 0.99 | 0.91 | 0.47 (`wasm-simd`) |
| `GHZ` (`n=20`) | `20 / 20` | `16.00 MiB` | 23.41 | 10.01 | 7.17 | 5.96 | 4.65 (`wasm-threads`) |
| `GHZ` (`n=22`) | `22 / 22` | `64.00 MiB` | skip | 50.30 | 19.53 | 18.14 | 16.75 (`wasm-threads`) |
| `QFT` (`n=14`) | `112 / 28` | `0.25 MiB` | 2.27 | 1.20 | 3.99 | 3.60 | 1.47 (`wasm-simd`) |
| `QFT` (`n=20`) | `220 / 40` | `16.00 MiB` | 205.76 | 127.38 | 32.47 | 31.10 | 32.62 (`wasm-threads`) |
| `DeepAnsatz-8` (`n=14`) | `276 / 24` | `0.25 MiB` | 4.56 | 1.31 | 2.85 | 2.54 | 1.60 (`wasm-simd`) |
| `DeepAnsatz-8` (`n=20`) | `396 / 24` | `16.00 MiB` | 354.25 | 76.42 | 22.12 | 21.22 | 21.41 (`wasm-threads`) |
| `DeepAnsatz-8` (`n=22`) | `436 / 24` | `64.00 MiB` | skip | 356.65 | 107.12 | 111.04 | 108.71 (`wasm-threads`) |
| `Random-12` (`n=18`) | `318 / 24` | `4.00 MiB` | 122.79 | 27.83 | 13.49 | 11.55 | 11.75 (`wasm-threads`) |

### Category E: Probability & Multishot Sampling Latency

| Qubits (`n`) | `probabilities()` | 1-Shot `measureAll(true)` | 1,000 Shots | 100,000 Shots |
| :---: | :---: | :---: | :---: | :---: |
| `12` | `0.06 ms` | `0.15 ms` | `0.67 ms` | `10.90 ms` |
| `16` | `1.10 ms` | `0.21 ms` | `1.01 ms` | `22.65 ms` |
| `20` | `23.54 ms` | `1.27 ms` | `4.07 ms` | `56.00 ms` |
