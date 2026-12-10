/**
 * Built-in QuantumCircuit / QConvert gate definitions (55 gates & instructions),
 * fast analytical matrix evaluators, and multi-language alias tables.
 */

import { ComplexValue, evalRealParam } from "../math/safe-expr.js";
import { ValidationError } from "../errors.js";

const SQRT1_2 = Math.SQRT1_2;

export function createBasicGates() {
  return {
    id: {
      description: "Single qubit identity gate",
      qubits: 1,
      matrix: [[1, 0], [0, 1]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "ID" },
      exportInfo: {
        qiskit: { name: "id" },
        quil: { name: "I" },
        qasm: { name: "id" },
        quirk: { name: "…", controlQubits: 0, targetQubits: 1 }
      },
      paramDetails: {}
    },
    x: {
      description: 'Pauli X (PI rotation over X-axis) aka "NOT" gate',
      qubits: 1,
      matrix: [[0, 1], [1, 0]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "X" },
      exportInfo: {
        quil: { name: "X" },
        ionq: { names: ["x", "not"] },
        quirk: { name: "X", controlQubits: 0, targetQubits: 1 }
      },
      paramDetails: {}
    },
    y: {
      description: "Pauli Y (PI rotation over Y-axis)",
      qubits: 1,
      matrix: [[0, "-i"], ["i", 0]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "Y" },
      exportInfo: {
        quil: { name: "Y" },
        ionq: { name: "y" },
        quirk: { name: "Y", controlQubits: 0, targetQubits: 1 }
      },
      paramDetails: {}
    },
    z: {
      description: "Pauli Z (PI rotation over Z-axis)",
      qubits: 1,
      matrix: [[1, 0], [0, -1]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "Z" },
      exportInfo: {
        quil: { name: "Z" },
        ionq: { name: "z" },
        quirk: { name: "Z", controlQubits: 0, targetQubits: 1 }
      },
      paramDetails: {}
    },
    h: {
      description: "Hadamard gate",
      qubits: 1,
      matrix: [["1 / sqrt(2)", "1 / sqrt(2)"], ["1 / sqrt(2)", "-1 / sqrt(2)"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "H" },
      exportInfo: {
        quil: { name: "H" },
        ionq: { name: "h" },
        quirk: { name: "H", controlQubits: 0, targetQubits: 1 }
      },
      paramDetails: {}
    },
    srn: {
      description: "Square root of NOT",
      qubits: 1,
      matrix: [["0.5+0.5i", "0.5-0.5i"], ["0.5-0.5i", "0.5+0.5i"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "√X" },
      exportInfo: {
        qiskit: { name: "sx" },
        quil: { name: "srn" },
        ionq: { name: "v" }
      },
      paramDetails: {}
    },
    srndg: {
      description: "Inverse square root of NOT",
      qubits: 1,
      matrix: [["0.5-0.5i", "0.5+0.5i"], ["0.5+0.5i", "0.5-0.5i"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "√X†" },
      exportInfo: {
        qiskit: { name: "sxdg" },
        quil: { name: "srndg" },
        ionq: { name: "vi" }
      },
      paramDetails: {}
    },
    r2: {
      description: "PI/2 phase shift (same as S gate)",
      qubits: 1,
      matrix: [[1, 0], [0, "exp(i * pi / 2)"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "R2" },
      exportInfo: { qasm: { replacement: [{ name: "s", params: {} }] } },
      paramDetails: {}
    },
    r4: {
      description: "PI/4 phase shift (same as T gate)",
      qubits: 1,
      matrix: [[1, 0], [0, "exp(i * pi / 4)"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "R4" },
      exportInfo: { qasm: { replacement: [{ name: "t", params: {} }] } },
      paramDetails: {}
    },
    r8: {
      description: "PI/8 phase shift",
      qubits: 1,
      matrix: [[1, 0], [0, "exp(i * pi / 8)"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "R8" },
      exportInfo: {},
      paramDetails: {}
    },
    rx: {
      description: "Rotation around X-axis",
      qubits: 1,
      matrix: [["cos(theta / 2)", "-i * sin(theta / 2)"], ["-i * sin(theta / 2)", "cos(theta / 2)"]],
      params: ["theta"],
      drawingInfo: { connectors: ["box"], label: "RX" },
      exportInfo: { quil: { name: "RX", params: ["theta"] }, ionq: { name: "rx", paramsKey: "rotation" } },
      paramDetails: { theta: { range: "4*pi" } }
    },
    ry: {
      description: "Rotation around Y-axis",
      qubits: 1,
      matrix: [["cos(theta / 2)", "-1 * sin(theta / 2)"], ["sin(theta / 2)", "cos(theta / 2)"]],
      params: ["theta"],
      drawingInfo: { connectors: ["box"], label: "RY" },
      exportInfo: { quil: { name: "RY", params: ["theta"] }, ionq: { name: "ry", paramsKey: "rotation" } },
      paramDetails: { theta: { range: "4*pi" } }
    },
    rz: {
      description: "Rotation around Z-axis",
      qubits: 1,
      matrix: [["cos(phi / 2) - i * sin(phi / 2)", 0], [0, "cos(phi / 2) + i * sin(phi / 2)"]],
      params: ["phi"],
      drawingInfo: { connectors: ["box"], label: "RZ" },
      exportInfo: { quil: { name: "RZ", params: ["phi"] }, ionq: { name: "rz", paramsKey: "rotation" } },
      paramDetails: { phi: { range: "4*pi" } }
    },
    u1: {
      description: "Phase shift gate",
      qubits: 1,
      matrix: [[1, 0], [0, "exp(i * lambda)"]],
      params: ["lambda"],
      drawingInfo: { connectors: ["box"], label: "U1" },
      exportInfo: { qiskit: { name: "p" }, quil: { name: "PHASE", params: ["lambda"] } },
      paramDetails: { lambda: { range: "2*pi" } }
    },
    u2: {
      description: "Single qubit U2 gate",
      qubits: 1,
      matrix: [["1 / sqrt(2)", "-exp(i * lambda) * 1 / sqrt(2)"], ["exp(i * phi) * 1 / sqrt(2)", "exp(i * lambda + i * phi) * 1 / sqrt(2)"]],
      params: ["phi", "lambda"],
      drawingInfo: { connectors: ["box"], label: "U2" },
      exportInfo: { quil: { name: "u2", params: ["phi", "lambda"] } },
      paramDetails: { phi: { range: "2*pi" }, lambda: { range: "2*pi" } }
    },
    u3: {
      description: "Generic single-qubit rotation gate",
      qubits: 1,
      matrix: [["cos(theta/2)", "-exp(i * lambda) * sin(theta / 2)"], ["exp(i * phi) * sin(theta / 2)", "exp(i * lambda + i * phi) * cos(theta / 2)"]],
      params: ["theta", "phi", "lambda"],
      drawingInfo: { connectors: ["box"], label: "U3" },
      exportInfo: { qiskit: { name: "u" }, quil: { name: "u3", params: ["theta", "phi", "lambda"] } },
      paramDetails: { theta: { range: "4*pi" }, phi: { range: "2*pi" }, lambda: { range: "2*pi" } }
    },
    s: {
      description: "PI/2 phase gate",
      qubits: 1,
      matrix: [[1, 0], [0, "i"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "S" },
      exportInfo: { quil: { name: "S" }, ionq: { name: "s" } },
      paramDetails: {}
    },
    t: {
      description: "PI/4 phase gate",
      qubits: 1,
      matrix: [[1, 0], [0, "exp(i * pi / 4)"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "T" },
      exportInfo: { quil: { name: "T" }, ionq: { name: "t" } },
      paramDetails: {}
    },
    sdg: {
      description: "Conjugate transpose of S gate",
      qubits: 1,
      matrix: [[1, 0], [0, "-i"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "S†" },
      exportInfo: { ionq: { name: "si" } },
      paramDetails: {}
    },
    tdg: {
      description: "Conjugate transpose of T gate",
      qubits: 1,
      matrix: [[1, 0], [0, "exp(-i * pi / 4)"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "T†" },
      exportInfo: { ionq: { name: "ti" } },
      paramDetails: {}
    },
    gpi: {
      description: "IonQ GPI gate",
      qubits: 1,
      matrix: [[0, "exp(-i*phi)"], ["exp(i*phi)", 0]],
      params: ["phi"],
      drawingInfo: { connectors: ["box"], label: "GPI" },
      exportInfo: { quil: { name: "gpi", params: ["phi"] }, ionq: { name: "gpi", paramsKey: "phase" } },
      paramDetails: { phi: { range: "2*pi" } }
    },
    gpi2: {
      description: "IonQ GPI2 gate",
      qubits: 1,
      matrix: [["1/sqrt(2)", "(-i*exp(-i*phi))/sqrt(2)"], ["(-i*exp(i*phi))/sqrt(2)", "1/sqrt(2)"]],
      params: ["phi"],
      drawingInfo: { connectors: ["box"], label: "GPI2" },
      exportInfo: { quil: { name: "gpi2", params: ["phi"] }, ionq: { name: "gpi2", paramsKey: "phase" } },
      paramDetails: { phi: { range: "2*pi" } }
    },
    vz: {
      description: "Virtual Z gate",
      qubits: 1,
      matrix: [["exp(-i*theta/2)", 0], [0, "exp(i*theta/2)"]],
      params: ["theta"],
      drawingInfo: { connectors: ["box"], label: "VZ" },
      exportInfo: { quil: { name: "vz", params: ["theta"] }, ionq: { name: "vz", paramsKey: "phase" } },
      paramDetails: { theta: { range: "4*pi" } }
    },
    cx: {
      description: "Controlled NOT (CNOT)",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 0, 1], [0, 0, 1, 0]],
      params: [],
      drawingInfo: { connectors: ["dot", "not"], root: "x", label: "CX" },
      exportInfo: { quil: { name: "CNOT" }, ionq: { name: "cnot" } },
      paramDetails: {}
    },
    cy: {
      description: "Controlled Y",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 0, "-i"], [0, 0, "i", 0]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "y", label: "Y" },
      exportInfo: { quil: { name: "cy" } },
      paramDetails: {}
    },
    cz: {
      description: "Controlled Z",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, -1]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "z", label: "Z" },
      exportInfo: { quil: { name: "CZ" } },
      paramDetails: {}
    },
    ch: {
      description: "Controlled Hadamard",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, "1 / sqrt(2)", "1 / sqrt(2)"], [0, 0, "1 / sqrt(2)", "-1 / sqrt(2)"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "h", label: "H" },
      exportInfo: { quil: { name: "ch" } },
      paramDetails: {}
    },
    csrn: {
      description: "Controlled square root of NOT",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, "0.5+0.5i", "0.5-0.5i"], [0, 0, "0.5-0.5i", "0.5+0.5i"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "srn", label: "√X" },
      exportInfo: { qasm: { name: "csx" }, qiskit: { name: "csx" }, quil: { name: "csrn" } },
      paramDetails: {}
    },
    swap: {
      description: "Swaps two qubits",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 0, 0, 1]],
      params: [],
      drawingInfo: { connectors: ["x", "x"], label: "SWAP" },
      exportInfo: { quil: { name: "SWAP" }, ionq: { name: "swap" } },
      paramDetails: {}
    },
    srswap: {
      description: "Square root of SWAP",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, "0.5 * (1 + i)", "0.5 * (1 - i)", 0], [0, "0.5 * (1 - i)", "0.5 * (1 + i)", 0], [0, 0, 0, 1]],
      params: [],
      drawingInfo: { connectors: ["box", "box"], label: "√SWAP" },
      exportInfo: { quil: { name: "srswap" } },
      paramDetails: {}
    },
    iswap: {
      description: "iSWAP gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 0, "0+i", 0], [0, "0+i", 0, 0], [0, 0, 0, 1]],
      params: [],
      drawingInfo: { connectors: ["box", "box"], label: "iSWAP" },
      exportInfo: { quil: { name: "ISWAP" } },
      paramDetails: {}
    },
    xx: {
      description: "Ising XX coupling gate",
      qubits: 2,
      matrix: [["cos(theta/2)", 0, 0, "-i*sin(theta/2)"], [0, "cos(theta/2)", "-i*sin(theta/2)", 0], [0, "-i*sin(theta/2)", "cos(theta/2)", 0], ["-i*sin(theta/2)", 0, 0, "cos(theta/2)"]],
      params: ["theta"],
      drawingInfo: { connectors: ["box", "box"], label: "XX" },
      exportInfo: { qasm: { name: "rxx" }, qiskit: { name: "rxx" }, quil: { name: "xx", params: ["theta"] }, ionq: { name: "xx", paramsKey: "phase" } },
      paramDetails: { theta: { range: "2*pi" } }
    },
    yy: {
      description: "Ising YY coupling gate",
      qubits: 2,
      matrix: [["cos(theta/2)", 0, 0, "i*sin(theta/2)"], [0, "cos(theta/2)", "-i*sin(theta/2)", 0], [0, "-i*sin(theta/2)", "cos(theta/2)", 0], ["i*sin(theta/2)", 0, 0, "cos(theta/2)"]],
      params: ["theta"],
      drawingInfo: { connectors: ["box", "box"], label: "YY" },
      exportInfo: { qasm: { name: "ryy" }, qiskit: { name: "ryy" }, quil: { name: "yy", params: ["theta"] }, ionq: { name: "yy", paramsKey: "phase" } },
      paramDetails: { theta: { range: "2*pi" } }
    },
    zz: {
      description: "Ising ZZ coupling gate",
      qubits: 2,
      matrix: [["exp(-i * theta / 2)", 0, 0, 0], [0, "exp(i * theta / 2)", 0, 0], [0, 0, "exp(i * theta / 2)", 0], [0, 0, 0, "exp(-i * theta / 2)"]],
      params: ["theta"],
      drawingInfo: { connectors: ["box", "box"], label: "ZZ" },
      exportInfo: { qasm: { name: "rzz" }, qiskit: { name: "rzz" }, quil: { name: "zz", params: ["theta"] }, ionq: { name: "zz", paramsKey: "phase" } },
      paramDetails: { theta: { range: "4*pi" } }
    },
    xy: {
      description: "XY interaction gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, "cos(phi / 2)", "i * sin(phi / 2)", 0], [0, "i * sin(phi / 2)", "cos(phi / 2)", 0], [0, 0, 0, 1]],
      params: ["phi"],
      drawingInfo: { connectors: ["box", "box"], label: "XY" },
      exportInfo: { quil: { name: "XY", params: ["phi"] } },
      paramDetails: { phi: { range: "4*pi" } }
    },
    ms: {
      description: "Mølmer-Sørensen gate",
      qubits: 2,
      matrix: [
        ["1/sqrt(2)", 0, 0, "(-i*exp(-i*(phi0+phi1)))/sqrt(2)"],
        [0, "1/sqrt(2)", "(-i*exp(-i*(phi0-phi1)))/sqrt(2)", 0],
        [0, "(-i*exp(i*(phi0-phi1)))/sqrt(2)", "1/sqrt(2)", 0],
        ["(-i*exp(i*(phi0+phi1)))/sqrt(2)", 0, 0, "1/sqrt(2)"]
      ],
      params: ["phi0", "phi1"],
      drawingInfo: { connectors: ["box", "box"], label: "MS" },
      exportInfo: { qasm: { name: "ms" }, qiskit: { name: "ms" }, quil: { name: "ms", params: ["phi0", "phi1"] }, ionq: { name: "ms", paramsKey: "phases" } },
      paramDetails: { phi0: { range: "2*pi" }, phi1: { range: "2*pi" } }
    },
    cr2: {
      description: "Controlled PI/2 phase shift",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, "exp(i * pi / 2)"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "r2", label: "R2" },
      exportInfo: {},
      paramDetails: {}
    },
    cr4: {
      description: "Controlled PI/4 phase shift",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, "exp(i * pi / 4)"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "r4", label: "R4" },
      exportInfo: {},
      paramDetails: {}
    },
    cr8: {
      description: "Controlled PI/8 phase shift",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, "exp(i * pi / 8)"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "r8", label: "R8" },
      exportInfo: {},
      paramDetails: {}
    },
    crx: {
      description: "Controlled X rotation",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, "cos(theta / 2)", "-i * sin(theta / 2)"], [0, 0, "-i * sin(theta / 2)", "cos(theta / 2)"]],
      params: ["theta"],
      drawingInfo: { connectors: ["dot", "box"], root: "rx", label: "RX" },
      exportInfo: { quil: { name: "crx", params: ["theta"] } },
      paramDetails: { theta: { range: "4*pi" } }
    },
    cry: {
      description: "Controlled Y rotation",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, "cos(theta / 2)", "-1 * sin(theta / 2)"], [0, 0, "sin(theta / 2)", "cos(theta / 2)"]],
      params: ["theta"],
      drawingInfo: { connectors: ["dot", "box"], root: "ry", label: "RY" },
      exportInfo: { quil: { name: "cry", params: ["theta"] } },
      paramDetails: { theta: { range: "4*pi" } }
    },
    crz: {
      description: "Controlled Z rotation",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, "cos(phi / 2) - i * sin(phi / 2)", 0], [0, 0, 0, "cos(phi / 2) + i * sin(phi / 2)"]],
      params: ["phi"],
      drawingInfo: { connectors: ["dot", "box"], root: "rz", label: "RZ" },
      exportInfo: { quil: { name: "crz", params: ["phi"] } },
      paramDetails: { phi: { range: "4*pi" } }
    },
    cu1: {
      description: "Controlled U1 gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, "exp(i * lambda)"]],
      params: ["lambda"],
      drawingInfo: { connectors: ["dot", "box"], root: "u1", label: "U1" },
      exportInfo: { qiskit: { name: "cp" }, quil: { name: "CPHASE", params: ["lambda"] } },
      paramDetails: { lambda: { range: "2*pi" } }
    },
    cu2: {
      description: "Controlled U2 gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, "1 / sqrt(2)", "-exp(i * lambda) * 1 / sqrt(2)"], [0, 0, "exp(i * phi) * 1 / sqrt(2)", "exp(i * lambda + i * phi) * 1 / sqrt(2)"]],
      params: ["phi", "lambda"],
      drawingInfo: { connectors: ["dot", "box"], root: "u2", label: "U2" },
      exportInfo: { quil: { name: "cu2", params: ["phi", "lambda"] } },
      paramDetails: { phi: { range: "2*pi" }, lambda: { range: "2*pi" } }
    },
    cu3: {
      description: "Controlled U3 gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, "cos(theta/2)", "-exp(i * lambda) * sin(theta / 2)"], [0, 0, "exp(i * phi) * sin(theta / 2)", "exp(i * lambda + i * phi) * cos(theta / 2)"]],
      params: ["theta", "phi", "lambda"],
      drawingInfo: { connectors: ["dot", "box"], root: "u3", label: "U3" },
      exportInfo: { qiskit: { name: "cu" }, quil: { name: "cu3", params: ["theta", "phi", "lambda"] } },
      paramDetails: { theta: { range: "4*pi" }, phi: { range: "2*pi" }, lambda: { range: "2*pi" } }
    },
    cs: {
      description: "Controlled S gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, "i"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "s", label: "S" },
      exportInfo: {},
      paramDetails: {}
    },
    ct: {
      description: "Controlled T gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, "exp(i * pi / 4)"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "t", label: "T" },
      exportInfo: {},
      paramDetails: {}
    },
    csdg: {
      description: "Controlled S dagger gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, "-i"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "sdg", label: "S†" },
      exportInfo: {},
      paramDetails: {}
    },
    ctdg: {
      description: "Controlled T dagger gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, "exp(-i * pi / 4)"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "tdg", label: "T†" },
      exportInfo: {},
      paramDetails: {}
    },
    ccx: {
      description: "Toffoli (CCNOT)",
      qubits: 3,
      matrix: [
        [1, 0, 0, 0, 0, 0, 0, 0],
        [0, 1, 0, 0, 0, 0, 0, 0],
        [0, 0, 1, 0, 0, 0, 0, 0],
        [0, 0, 0, 1, 0, 0, 0, 0],
        [0, 0, 0, 0, 1, 0, 0, 0],
        [0, 0, 0, 0, 0, 1, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 1],
        [0, 0, 0, 0, 0, 0, 1, 0]
      ],
      params: [],
      drawingInfo: { connectors: ["dot", "dot", "not"], root: "cx", label: "CCX" },
      exportInfo: { quil: { name: "CCNOT" } },
      paramDetails: {}
    },
    cswap: {
      description: "Fredkin (Controlled SWAP)",
      qubits: 3,
      matrix: [
        [1, 0, 0, 0, 0, 0, 0, 0],
        [0, 1, 0, 0, 0, 0, 0, 0],
        [0, 0, 1, 0, 0, 0, 0, 0],
        [0, 0, 0, 1, 0, 0, 0, 0],
        [0, 0, 0, 0, 1, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 1, 0],
        [0, 0, 0, 0, 0, 1, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 1]
      ],
      params: [],
      drawingInfo: { connectors: ["dot", "x", "x"], root: "swap", label: "CSWAP" },
      exportInfo: { quil: { name: "CSWAP" }, pyquil: { name: "CSWAP" } },
      paramDetails: {}
    },
    csrswap: {
      description: "Controlled square root of SWAP",
      qubits: 3,
      matrix: [
        [1, 0, 0, 0, 0, 0, 0, 0],
        [0, 1, 0, 0, 0, 0, 0, 0],
        [0, 0, 1, 0, 0, 0, 0, 0],
        [0, 0, 0, 1, 0, 0, 0, 0],
        [0, 0, 0, 0, 1, 0, 0, 0],
        [0, 0, 0, 0, 0, "0.5 * (1 + i)", "0.5 * (1 - i)", 0],
        [0, 0, 0, 0, 0, "0.5 * (1 - i)", "0.5 * (1 + i)", 0],
        [0, 0, 0, 0, 0, 0, 0, 1]
      ],
      params: [],
      drawingInfo: { connectors: ["dot", "box", "box"], root: "srswap", label: "√SWAP" },
      exportInfo: { quil: { name: "csrswap" } },
      paramDetails: {}
    },
    reset: {
      description: "Resets qubit to |0>",
      qubits: 1,
      matrix: [],
      params: [],
      drawingInfo: { connectors: ["box"], label: "|0>" },
      exportInfo: { quil: { name: "RESET" } },
      paramDetails: {}
    },
    measure: {
      description: "Measures qubit into classical bit",
      qubits: 1,
      matrix: [],
      params: [],
      drawingInfo: { connectors: ["box"], label: "M" },
      exportInfo: { quil: { name: "MEASURE" } },
      paramDetails: {}
    },
    barrier: {
      description: "Optimization barrier",
      qubits: 1,
      matrix: [],
      params: [],
      drawingInfo: { connectors: ["barrier"], label: "" },
      exportInfo: { quil: { name: "FENCE" } },
      paramDetails: {}
    }
  };
}

export const BASIC_GATES = createBasicGates();

export const QASM_GATE_ALIASES = Object.freeze({
  CX: "cx",
  U: "u3",
  u: "u3",
  p: "u1",
  cp: "cu1",
  cu: "cu3",
  sx: "srn",
  sxdg: "srndg",
  csx: "csrn",
  rxx: "xx",
  ryy: "yy",
  rzz: "zz",
  iden: "id"
});

export const QUIL_GATE_ALIASES = Object.freeze({
  I: "id",
  X: "x",
  Y: "y",
  Z: "z",
  H: "h",
  S: "s",
  T: "t",
  RX: "rx",
  RY: "ry",
  RZ: "rz",
  PHASE: "u1",
  CNOT: "cx",
  CZ: "cz",
  SWAP: "swap",
  ISWAP: "iswap",
  XY: "xy",
  CPHASE: "cu1",
  CCNOT: "ccx",
  CSWAP: "cswap",
  RESET: "reset",
  MEASURE: "measure",
  FENCE: "barrier",
  FENCEALL: "barrier"
});

export const IONQ_GATE_ALIASES = Object.freeze({
  x: "x",
  not: "x",
  y: "y",
  z: "z",
  h: "h",
  v: "srn",
  vi: "srndg",
  rx: "rx",
  ry: "ry",
  rz: "rz",
  s: "s",
  t: "t",
  si: "sdg",
  ti: "tdg",
  gpi: "gpi",
  gpi2: "gpi2",
  vz: "vz",
  cnot: "cx",
  swap: "swap",
  xx: "xx",
  yy: "yy",
  zz: "zz",
  ms: "ms"
});

/**
 * Evaluate numeric parameters for a gate given gate.options.params and globalParams.
 * @param {object} gateDef
 * @param {object} gateOptions
 * @param {Record<string, number>} globalVars
 * @returns {number[]}
 */
export function resolveGateNumericParams(gateDef, gateOptions, globalVars = {}) {
  const paramNames = gateDef.params || [];
  if (!paramNames.length) return [];
  const rawParams = (gateOptions && gateOptions.params) || {};
  const out = new Array(paramNames.length);
  for (let i = 0; i < paramNames.length; i++) {
    const pName = paramNames[i];
    let rawVal;
    if (Array.isArray(rawParams)) {
      rawVal = i < rawParams.length ? rawParams[i] : undefined;
    } else {
      rawVal = rawParams[pName];
    }
    if (rawVal === undefined || rawVal === null) {
      throw new ValidationError(`Missing parameter "${pName}" for gate.`);
    }
    out[i] = evalRealParam(rawVal, globalVars);
  }
  return out;
}

/**
 * Compute a 2x2 unitary matrix directly in flat interleaved Float64Array [u00r,u00i, u01r,u01i, u10r,u10i, u11r,u11i]
 * (row-major). Avoids string evaluation completely for all built-in 1-qubit & controlled-1-qubit gates.
 */
export function eval1QMatrixFlat(gateName, p) {
  switch (gateName) {
    case "id": return new Float64Array([1, 0, 0, 0, 0, 0, 1, 0]);
    case "x": return new Float64Array([0, 0, 1, 0, 1, 0, 0, 0]);
    case "y": return new Float64Array([0, 0, 0, -1, 0, 1, 0, 0]);
    case "z": return new Float64Array([1, 0, 0, 0, 0, 0, -1, 0]);
    case "h": return new Float64Array([SQRT1_2, 0, SQRT1_2, 0, SQRT1_2, 0, -SQRT1_2, 0]);
    case "srn": return new Float64Array([0.5, 0.5, 0.5, -0.5, 0.5, -0.5, 0.5, 0.5]);
    case "srndg": return new Float64Array([0.5, -0.5, 0.5, 0.5, 0.5, 0.5, 0.5, -0.5]);
    case "s":
    case "r2": return new Float64Array([1, 0, 0, 0, 0, 0, 0, 1]);
    case "sdg": return new Float64Array([1, 0, 0, 0, 0, 0, 0, -1]);
    case "t":
    case "r4": return new Float64Array([1, 0, 0, 0, 0, 0, SQRT1_2, SQRT1_2]);
    case "tdg": return new Float64Array([1, 0, 0, 0, 0, 0, SQRT1_2, -SQRT1_2]);
    case "r8": {
      const a = Math.PI / 8;
      return new Float64Array([1, 0, 0, 0, 0, 0, Math.cos(a), Math.sin(a)]);
    }
    case "rx": {
      const h = p[0] * 0.5;
      const c = Math.cos(h);
      const s = Math.sin(h);
      return new Float64Array([c, 0, 0, -s, 0, -s, c, 0]);
    }
    case "ry": {
      const h = p[0] * 0.5;
      const c = Math.cos(h);
      const s = Math.sin(h);
      return new Float64Array([c, 0, -s, 0, s, 0, c, 0]);
    }
    case "rz":
    case "vz": {
      const h = p[0] * 0.5;
      const c = Math.cos(h);
      const s = Math.sin(h);
      return new Float64Array([c, -s, 0, 0, 0, 0, c, s]);
    }
    case "u1": {
      const lam = p[0];
      return new Float64Array([1, 0, 0, 0, 0, 0, Math.cos(lam), Math.sin(lam)]);
    }
    case "u2": {
      const phi = p[0];
      const lam = p[1];
      const cl = Math.cos(lam) * SQRT1_2;
      const sl = Math.sin(lam) * SQRT1_2;
      const cp = Math.cos(phi) * SQRT1_2;
      const sp = Math.sin(phi) * SQRT1_2;
      const cpl = Math.cos(phi + lam) * SQRT1_2;
      const spl = Math.sin(phi + lam) * SQRT1_2;
      return new Float64Array([SQRT1_2, 0, -cl, -sl, cp, sp, cpl, spl]);
    }
    case "u3": {
      const h = p[0] * 0.5;
      const phi = p[1];
      const lam = p[2];
      const ct = Math.cos(h);
      const st = Math.sin(h);
      const cl = Math.cos(lam);
      const sl = Math.sin(lam);
      const cp = Math.cos(phi);
      const sp = Math.sin(phi);
      const cpl = Math.cos(phi + lam);
      const spl = Math.sin(phi + lam);
      return new Float64Array([
        ct, 0,
        -cl * st, -sl * st,
        cp * st, sp * st,
        cpl * ct, spl * ct
      ]);
    }
    case "gpi": {
      const c = Math.cos(p[0]);
      const s = Math.sin(p[0]);
      return new Float64Array([0, 0, c, -s, c, s, 0, 0]);
    }
    case "gpi2": {
      const c = Math.cos(p[0]);
      const s = Math.sin(p[0]);
      // (-i * (c - i*s)) / sqrt2 = (-s - i*c) / sqrt2
      // (-i * (c + i*s)) / sqrt2 = (s - i*c) / sqrt2
      return new Float64Array([
        SQRT1_2, 0,
        -s * SQRT1_2, -c * SQRT1_2,
        s * SQRT1_2, -c * SQRT1_2,
        SQRT1_2, 0
      ]);
    }
    default:
      return null;
  }
}

/**
 * Evaluate a built-in gate matrix into 2D compatibility form (`number | ComplexValue` entries)
 * using fast analytical evaluation when possible.
 */
export function getRawGateMatrix2D(gateName, gateDef, gateOptions, globalVars = {}) {
  const params = resolveGateNumericParams(gateDef, gateOptions, globalVars);

  const flat1 = eval1QMatrixFlat(gateName, params);
  if (flat1) {
    return flatTo2D(flat1, 2);
  }

  // Fast paths for controlled 1-qubit gates
  if (gateName.startsWith("c") && gateName.length > 1) {
    const baseName = gateName.slice(1);
    const sub = eval1QMatrixFlat(baseName, params);
    if (sub) {
      return [
        [1, 0, 0, 0],
        [0, 1, 0, 0],
        [0, 0, toCompatCell(sub[0], sub[1]), toCompatCell(sub[2], sub[3])],
        [0, 0, toCompatCell(sub[4], sub[5]), toCompatCell(sub[6], sub[7])]
      ];
    }
  }

  if (gateName === "swap") {
    return [[1, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 0, 0, 1]];
  }
  if (gateName === "srswap") {
    return [
      [1, 0, 0, 0],
      [0, new ComplexValue(0.5, 0.5), new ComplexValue(0.5, -0.5), 0],
      [0, new ComplexValue(0.5, -0.5), new ComplexValue(0.5, 0.5), 0],
      [0, 0, 0, 1]
    ];
  }
  if (gateName === "iswap") {
    return [
      [1, 0, 0, 0],
      [0, 0, new ComplexValue(0, 1), 0],
      [0, new ComplexValue(0, 1), 0, 0],
      [0, 0, 0, 1]
    ];
  }
  if (gateName === "xx") {
    const h = params[0] * 0.5;
    const c = Math.cos(h);
    const s = Math.sin(h);
    const mis = new ComplexValue(0, -s);
    return [[c, 0, 0, mis], [0, c, mis, 0], [0, mis, c, 0], [mis, 0, 0, c]];
  }
  if (gateName === "yy") {
    const h = params[0] * 0.5;
    const c = Math.cos(h);
    const s = Math.sin(h);
    const pis = new ComplexValue(0, s);
    const mis = new ComplexValue(0, -s);
    return [[c, 0, 0, pis], [0, c, mis, 0], [0, mis, c, 0], [pis, 0, 0, c]];
  }
  if (gateName === "zz") {
    const h = params[0] * 0.5;
    const c = Math.cos(h);
    const s = Math.sin(h);
    const em = new ComplexValue(c, -s);
    const ep = new ComplexValue(c, s);
    return [[em, 0, 0, 0], [0, ep, 0, 0], [0, 0, ep, 0], [0, 0, 0, em]];
  }
  if (gateName === "xy") {
    const h = params[0] * 0.5;
    const c = Math.cos(h);
    const s = Math.sin(h);
    const pis = new ComplexValue(0, s);
    return [[1, 0, 0, 0], [0, c, pis, 0], [0, pis, c, 0], [0, 0, 0, 1]];
  }
  if (gateName === "ms") {
    const p0 = params[0];
    const p1 = params[1];
    const a = p0 + p1;
    const b = p0 - p1;
    // -i * exp(-i*x) / sqrt2 = (-sin(x) - i*cos(x)) * SQRT1_2
    // -i * exp(+i*x) / sqrt2 = (sin(x) - i*cos(x)) * SQRT1_2
    const m03 = new ComplexValue(-Math.sin(a) * SQRT1_2, -Math.cos(a) * SQRT1_2);
    const m12 = new ComplexValue(-Math.sin(b) * SQRT1_2, -Math.cos(b) * SQRT1_2);
    const m21 = new ComplexValue(Math.sin(b) * SQRT1_2, -Math.cos(b) * SQRT1_2);
    const m30 = new ComplexValue(Math.sin(a) * SQRT1_2, -Math.cos(a) * SQRT1_2);
    return [
      [SQRT1_2, 0, 0, m03],
      [0, SQRT1_2, m12, 0],
      [0, m21, SQRT1_2, 0],
      [m30, 0, 0, SQRT1_2]
    ];
  }
  if (gateName === "ccx" || gateName === "cswap" || gateName === "csrswap") {
    const M = gateDef.matrix;
    const out = new Array(8);
    for (let r = 0; r < 8; r++) {
      const row = new Array(8);
      for (let c = 0; c < 8; c++) {
        const cell = M[r][c];
        if (typeof cell === "number") row[c] = cell;
        else if (cell === "0.5 * (1 + i)") row[c] = new ComplexValue(0.5, 0.5);
        else row[c] = new ComplexValue(0.5, -0.5);
      }
      out[r] = row;
    }
    return out;
  }

  return null;
}

function toCompatCell(re, im) {
  if (im === 0) return re;
  return new ComplexValue(re, im);
}

function flatTo2D(flat, dim) {
  const out = new Array(dim);
  for (let r = 0; r < dim; r++) {
    const row = new Array(dim);
    for (let c = 0; c < dim; c++) {
      const idx = (r * dim + c) * 2;
      row[c] = toCompatCell(flat[idx], flat[idx + 1]);
    }
    out[r] = row;
  }
  return out;
}
