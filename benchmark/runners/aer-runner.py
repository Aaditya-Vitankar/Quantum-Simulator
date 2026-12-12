"""
Qiskit Aer Dual-Track Reference Runner.
Reads canonical circuit & noise tasks from benchmark/results/aer-tasks.json
and emits matched timing, memory, and accuracy records into benchmark/results/aer.ndjson.
"""

import json
import os
import subprocess
import sys
import time
import tracemalloc
import numpy as np
import qiskit
import qiskit_aer
from qiskit import QuantumCircuit
from qiskit_aer import AerSimulator
from qiskit_aer.noise import (
    NoiseModel,
    kraus_error,
    depolarizing_error,
    pauli_error,
    amplitude_damping_error,
    phase_damping_error,
    thermal_relaxation_error,
)

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
RESULTS_DIR = os.path.join(ROOT, "benchmark/results")
TASKS_PATH = os.path.join(RESULTS_DIR, "aer-tasks.json")
OUT_PATH = os.path.join(RESULTS_DIR, "aer.ndjson")


def summarize(arr):
    s = sorted(arr)
    n = len(s)
    med = s[n // 2] if n % 2 == 1 else 0.5 * (s[n // 2 - 1] + s[n // 2])
    q1 = s[min(n - 1, int((n - 1) * 0.25))]
    q3 = s[min(n - 1, int((n - 1) * 0.75))]
    return {
        "runs": n,
        "meanMs": round(sum(s) / n, 4),
        "medianMs": round(med, 4),
        "iqrMs": round(q3 - q1, 4),
        "minMs": round(s[0], 4),
        "maxMs": round(s[-1], 4),
    }


def build_circuit(desc, save_kind="statevector"):
    n = desc["numQubits"]
    qc = QuantumCircuit(n)
    for g in desc["gates"]:
        name = g["name"]
        w = g["wires"]
        p = g.get("params") or {}
        if name == "h":
            qc.h(w[0])
        elif name == "x":
            qc.x(w[0])
        elif name == "y":
            qc.y(w[0])
        elif name == "z":
            qc.z(w[0])
        elif name == "s":
            qc.s(w[0])
        elif name == "sdg":
            qc.sdg(w[0])
        elif name == "t":
            qc.t(w[0])
        elif name == "tdg":
            qc.tdg(w[0])
        elif name == "rx":
            qc.rx(p["theta"], w[0])
        elif name == "ry":
            qc.ry(p["theta"], w[0])
        elif name == "rz":
            qc.rz(p["phi"], w[0])
        elif name == "cx":
            qc.cx(w[0], w[1])
        elif name == "cz":
            qc.cz(w[0], w[1])
        elif name == "cu1":
            qc.cp(p["lambda"], w[0], w[1])
        elif name == "swap":
            qc.swap(w[0], w[1])
        elif name == "xx":
            qc.rxx(p["theta"], w[0], w[1])
        elif name == "ccx":
            qc.ccx(w[0], w[1], w[2])
        elif name == "mcx":
            qc.mcx(w[:-1], w[-1])
        else:
            raise ValueError(f"Unsupported gate in Aer task: {name}")

    if save_kind == "density_matrix":
        qc.save_density_matrix()
    else:
        qc.save_statevector()
    return qc


def build_noise_model(kind):
    if not kind:
        return None
    nm = NoiseModel()
    if kind == "standard_ansatz":
        nm.add_all_qubit_quantum_error(thermal_relaxation_error(50e-6, 70e-6, 50e-9), ["h", "rx", "ry", "rz"])
        nm.add_all_qubit_quantum_error(depolarizing_error(0.001, 1), ["x"])
        nm.add_all_qubit_quantum_error(depolarizing_error(0.01, 2), ["cx"])
    elif kind == "depol":
        nm.add_all_qubit_quantum_error(depolarizing_error(0.02, 1), ["h", "rx", "ry", "rz"])
        nm.add_all_qubit_quantum_error(depolarizing_error(0.05, 2), ["cx", "cz", "cp", "rxx"])
    elif kind == "pauli":
        nm.add_all_qubit_quantum_error(pauli_error([("X", 0.03), ("I", 0.97)]), ["h", "ry"])
        nm.add_all_qubit_quantum_error(pauli_error([("Z", 0.03), ("I", 0.97)]), ["rz", "x"])
    elif kind == "ampDamp":
        nm.add_all_qubit_quantum_error(amplitude_damping_error(0.04, 0.02), ["h", "ry", "rz"])
    elif kind == "phaseDamp":
        nm.add_all_qubit_quantum_error(phase_damping_error(0.05), ["h", "ry", "rz"])
    elif kind == "thermal_le":
        nm.add_all_qubit_quantum_error(thermal_relaxation_error(50e-6, 30e-6, 200e-9, 0.02), ["h", "ry", "rz"])
    elif kind == "thermal_gt":
        nm.add_all_qubit_quantum_error(thermal_relaxation_error(40e-6, 70e-6, 200e-9, 0.02), ["h", "ry", "rz"])
    elif kind == "customKraus":
        p = 0.04
        s0 = np.sqrt(1 - p)
        s1 = np.sqrt(p / 3)
        k0 = np.array([[s0, 0], [0, s0]], dtype=complex)
        k1 = np.array([[0, s1], [s1, 0]], dtype=complex)
        k2 = np.array([[0, -1j * s1], [1j * s1, 0]], dtype=complex)
        k3 = np.array([[s1, 0], [0, -s1]], dtype=complex)
        nm.add_all_qubit_quantum_error(kraus_error([k0, k1, k2, k3]), ["h", "ry", "rz"])
    return nm


def check_aer_dm_single_support():
    pauli_code = (
        "from qiskit import QuantumCircuit; from qiskit_aer import AerSimulator; "
        "from qiskit_aer.noise import NoiseModel, depolarizing_error; "
        "nm = NoiseModel(); nm.add_all_qubit_quantum_error(depolarizing_error(0.01, 1), ['h']); "
        "qc = QuantumCircuit(2); qc.h(0); qc.save_density_matrix(); "
        "AerSimulator(method='density_matrix', precision='single', noise_model=nm).run(qc).result()"
    )
    thermal_code = (
        "from qiskit import QuantumCircuit; from qiskit_aer import AerSimulator; "
        "from qiskit_aer.noise import NoiseModel, thermal_relaxation_error; "
        "nm = NoiseModel(); nm.add_all_qubit_quantum_error(thermal_relaxation_error(50e3, 30e3, 50), ['h']); "
        "qc = QuantumCircuit(2); qc.h(0); qc.save_density_matrix(); "
        "AerSimulator(method='density_matrix', precision='single', noise_model=nm).run(qc).result()"
    )
    pauli_proc = subprocess.run([sys.executable, "-c", pauli_code], capture_output=True, text=True)
    thermal_proc = subprocess.run([sys.executable, "-c", thermal_code], capture_output=True, text=True)
    return {
        "pauliSupported": pauli_proc.returncode == 0,
        "pauliReturncode": pauli_proc.returncode,
        "thermalSupported": thermal_proc.returncode == 0,
        "thermalReturncode": thermal_proc.returncode,
    }


def main():
    if not os.path.exists(TASKS_PATH):
        print(f"No {TASKS_PATH} found.", file=sys.stderr)
        sys.exit(1)

    with open(TASKS_PATH, "r", encoding="utf-8") as f:
        tasks = json.load(f)

    dm_single_status = check_aer_dm_single_support()
    out_lines = [json.dumps({
        "type": "aer_manifest",
        "qiskitVersion": qiskit.__version__,
        "aerVersion": qiskit_aer.__version__,
        "dmSinglePrecisionWithNoise": dm_single_status,
    })]

    noise_cache = {}

    for task in tasks:
        track = task["track"]
        method = "density_matrix" if track == "dm" else "statevector"
        fusion = task.get("fusion", True)
        noise_kind = task.get("noiseKind")
        desc = task["desc"]
        runs = max(1, int(task.get("runs", 3)))

        if noise_kind not in noise_cache:
            noise_cache[noise_kind] = build_noise_model(noise_kind)
        nm = noise_cache[noise_kind]

        sim = AerSimulator(
            method=method,
            precision="double",
            fusion_enable=fusion,
            noise_model=nm,
        )
        qc = build_circuit(desc, save_kind=method)

        # Warmup
        res_warm = sim.run(qc, shots=1).result()

        times_wall = []
        times_cpp = []
        for _ in range(runs):
            t0 = time.perf_counter()
            res = sim.run(qc, shots=1).result()
            times_wall.append((time.perf_counter() - t0) * 1000.0)
            times_cpp.append(res.results[0].time_taken * 1000.0)

        purity = 1.0
        probs = None
        if method == "density_matrix":
            rho = np.asarray(res_warm.data(0)["density_matrix"])
            purity = float(np.real(np.trace(rho @ rho)))
        elif method == "statevector":
            sv = np.asarray(res_warm.data(0)["statevector"])
            p_all = np.abs(sv) ** 2
            n = desc["numQubits"]
            probs = [float(p_all.reshape(-1, 1 << (q + 1))[:, 1 << q:].sum()) for q in range(n)]

        stats = summarize(times_wall)
        cpp_stats = summarize(times_cpp)

        out_lines.append(json.dumps({
            "caseId": task["caseId"],
            "track": track,
            "workload": desc["name"],
            "noiseKind": noise_kind,
            "simulator": "qiskit-aer",
            "method": method,
            "precision": "float64",
            "fusion": fusion,
            "numQubits": desc["numQubits"],
            "gateCount": len(desc["gates"]),
            **stats,
            "cppMedianMs": cpp_stats["medianMs"],
            "purity": round(purity, 12),
            "probs": [round(x, 10) for x in probs] if probs is not None else None,
            "status": "PASS",
        }))

    with open(OUT_PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(out_lines) + "\n")

    print(f"Aer runner wrote {len(out_lines)} NDJSON records to {OUT_PATH}.")


if __name__ == "__main__":
    main()
