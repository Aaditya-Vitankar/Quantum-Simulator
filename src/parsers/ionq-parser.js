/**
 * IonQ JSON circuit importer compatible with QuantumCircuit.importIonq(data, errorCallback).
 */

import { IONQ_GATE_ALIASES } from "../ir/gate-definitions.js";
import { UnsupportedOperationError, ValidationError } from "../errors.js";

function fail(errorCallback, msg, isUnsupported = false) {
  if (errorCallback) {
    errorCallback([{ msg, line: -1, col: -1 }]);
    return;
  }
  if (isUnsupported) throw new UnsupportedOperationError(msg);
  throw new ValidationError(msg);
}

export function importIonq(circuit, data, errorCallback) {
  if (!data || typeof data !== "object" || !Array.isArray(data.circuit)) {
    circuit.init(1);
    fail(errorCallback, "Invalid file format.");
    return;
  }

  const numQubits = data.qubits || 1;
  circuit.init(numQubits);

  for (const ionqGate of data.circuit) {
    if (!ionqGate || typeof ionqGate.gate !== "string") {
      fail(errorCallback, 'Malformed IonQ gate entry without "gate" name.');
      return;
    }

    let internalName = null;
    if (circuit.customGates && circuit.customGates[ionqGate.gate]) {
      internalName = ionqGate.gate;
    } else if (Object.hasOwn(IONQ_GATE_ALIASES, ionqGate.gate)) {
      internalName = IONQ_GATE_ALIASES[ionqGate.gate];
    } else {
      for (const [gname, gdef] of Object.entries(circuit.basicGates)) {
        const info = gdef.exportInfo?.ionq;
        if (info && (info.name === ionqGate.gate || (info.names && info.names.includes(ionqGate.gate)))) {
          internalName = gname;
          break;
        }
      }
    }

    if (!internalName) {
      fail(errorCallback, `Unknown gate "${ionqGate.gate}"`, true);
      return;
    }

    const gateDef = circuit.basicGates[internalName] || circuit.customGates[internalName];
    const wires = [];
    if (ionqGate.control !== undefined) wires.push(ionqGate.control);
    if (Array.isArray(ionqGate.controls)) wires.push(...ionqGate.controls);
    if (ionqGate.target !== undefined) wires.push(ionqGate.target);
    if (Array.isArray(ionqGate.targets)) wires.push(...ionqGate.targets);

    const params = [];
    if (ionqGate.rotation !== undefined) params.push(ionqGate.rotation);
    if (ionqGate.phase !== undefined) params.push(ionqGate.phase);
    if (Array.isArray(ionqGate.phases)) params.push(...ionqGate.phases);

    const gateQubits = gateDef.qubits || gateDef.numQubits || (gateDef.matrix?.length ? Math.round(Math.log2(gateDef.matrix.length)) : 1);
    const gateParams = gateDef.params || [];

    if (wires.length !== gateQubits) {
      fail(errorCallback, `Gate "${ionqGate.gate}": invalid number of qubits. Expected ${gateQubits} but got ${wires.length}.`);
      return;
    }
    if (params.length !== gateParams.length) {
      fail(errorCallback, `Gate "${ionqGate.gate}": invalid number of params. Expected ${gateParams.length} but got ${params.length}.`);
      return;
    }

    const options = {};
    if (params.length) {
      options.params = {};
      gateParams.forEach((paramName, idx) => {
        options.params[paramName] = ionqGate.rotation !== undefined ? params[idx] : 2 * Math.PI * params[idx];
      });
    }

    circuit.appendGate(internalName, wires, options);
  }

  if (errorCallback) {
    errorCallback([]);
  }
}
