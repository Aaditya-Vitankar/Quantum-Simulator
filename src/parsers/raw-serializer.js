/**
 * Serialization, raw import/export ("toaster"), and OpenQASM/Quil round-trip exporters
 * for QuantumCircuit API compatibility.
 */

import { evalMathString } from "../math/safe-expr.js";
import { getRawGateMatrix2D } from "../ir/gate-definitions.js";
import { UnsupportedOperationError, ValidationError } from "../errors.js";

function failRaw(errorCallback, msg, isUnsupported = false) {
  if (errorCallback) {
    errorCallback([{ msg, line: 0, col: 0 }]);
    return;
  }
  if (isUnsupported) throw new UnsupportedOperationError(msg);
  throw new ValidationError(msg);
}

export function importRaw(circuit, data, errorCallback) {
  const numQubits = data ? (data.qubits || 0) : 0;
  circuit.init(numQubits);

  if (!data) {
    if (errorCallback) errorCallback([]);
    return;
  }

  if (Array.isArray(data.cregs)) {
    for (let i = 0; i < data.cregs.length; i++) {
      const creg = data.cregs[i];
      if (!creg || !creg.name) {
        failRaw(errorCallback, `Classical register ${i} doesn't have a "name".`);
        return;
      }
      circuit.createCreg(creg.name, creg.len || 0);
    }
  }

  if (Array.isArray(data.program)) {
    for (let i = 0; i < data.program.length; i++) {
      const gate = data.program[i];
      if (!gate || !gate.name) {
        failRaw(errorCallback, `Gate ${i} doesn't have a "name". Name is optional and this is OK for QubitToaster but we cannot import gate from matrix. Not implemented yet.`, true);
        return;
      }
      const basicGate = circuit.basicGates[gate.name];
      if (!basicGate) {
        failRaw(errorCallback, `Unknown gate "${gate.name}". Name is optional and this is OK for QubitToaster but we cannot import gate from matrix. We can import only gates by name from set of known gates.`, true);
        return;
      }

      const wires = JSON.parse(JSON.stringify(gate.wires || []));
      const options = JSON.parse(JSON.stringify(gate.options || {}));
      const basicGateQubits = basicGate.qubits || (basicGate.matrix && basicGate.matrix.length ? Math.round(Math.log2(basicGate.matrix.length)) : 1);
      if (wires.length !== basicGateQubits) {
        failRaw(errorCallback, `Gate "${gate.name}" has ${wires.length} wires but should have ${basicGateQubits} wires.`);
        return;
      }

      if (basicGate.params && basicGate.params.length) {
        if (!options.params) {
          failRaw(errorCallback, `Missing parameters for gate "${gate.name}". Expecting ${basicGate.params.length} parameters.`);
          return;
        }
        for (const paramName of basicGate.params) {
          if (options.params[paramName] === undefined) {
            failRaw(errorCallback, `Missing parameter "${paramName}" for gate "${gate.name}".`);
            return;
          }
        }
      }

      circuit.appendGate(gate.name, wires, options);
    }
  }

  if (errorCallback) errorCallback([]);
}

export function exportRaw(circuit) {
  const globalParams = {};
  if (circuit.options && circuit.options.params) {
    for (const [k, v] of Object.entries(circuit.options.params)) {
      globalParams[k] = evalMathString(v);
    }
  }

  const Proto = Object.getPrototypeOf(circuit);
  const decomposed = new Proto.constructor();
  decomposed.load(circuit.save(true));

  const numCols = decomposed.numCols();
  const sequence = [];
  for (let col = 0; col < numCols; col++) {
    for (let wire = 0; wire < decomposed.numQubits; wire++) {
      const gate = decomposed.getGateAt(col, wire);
      if (!gate || gate.connector !== 0) continue;
      const gt = decomposed.basicGates[gate.name];
      if (!gt) {
        throw new UnsupportedOperationError(`Unknown gate "${gate.name}".`);
      }

      const rawGate = gt.matrix && gt.matrix.length ? getRawGateMatrix2D(gate.name, gt, gate.options, globalParams) : [];
      const rawMatrix = (rawGate || []).map((row) => row.map((cell) => {
        if (typeof cell === "number") return cell;
        return { type: "complex", re: cell.re, im: cell.im };
      }));

      const options = gate.options ? JSON.parse(JSON.stringify(gate.options)) : {};
      if (options.params) {
        for (const pName of Object.keys(options.params)) {
          options.params[pName] = evalMathString(options.params[pName], globalParams);
        }
      }

      sequence.push({
        name: gate.name,
        matrix: rawMatrix,
        wires: gate.wires,
        options
      });
    }
  }

  const cregs = Object.entries(decomposed.cregs).map(([name, arr]) => ({
    name,
    len: arr.length || 0
  }));

  return {
    qubits: decomposed.numQubits,
    cregs,
    program: sequence
  };
}

import { exportToQASM, exportToQuil } from "../exporters/code-exporters.js";

export { exportToQASM, exportToQuil };
