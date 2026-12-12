/**
 * Qiskit Aer-compatible NoiseModel rule container.
 * Maps quantum errors and readout errors onto gates and specific qubit tuples.
 */

import { QuantumError, ReadoutError } from "./quantum-errors.js";
import { ValidationError } from "../errors.js";

function normalizeInstructions(instructions) {
  if (typeof instructions === "string") return [instructions.toLowerCase()];
  if (Array.isArray(instructions)) return instructions.map((s) => String(s).toLowerCase());
  throw new ValidationError("instructions must be a gate name string or array of strings.");
}

function qubitsKey(qubits) {
  return qubits.join(",");
}

export class NoiseModel {
  constructor() {
    this._allQubitErrors = new Map();       // gateName -> QuantumError
    this._localErrors = new Map();          // `${gateName}:${qKey}` -> QuantumError
    this._allQubitReadout = null;           // 1-qubit ReadoutError
    this._localReadout = new Map();         // qKey -> ReadoutError
  }

  addAllQubitQuantumError(error, instructions) {
    if (!(error instanceof QuantumError)) {
      throw new ValidationError("Expected QuantumError instance in addAllQubitQuantumError.");
    }
    for (const inst of normalizeInstructions(instructions)) {
      this._allQubitErrors.set(inst, error);
    }
    return this;
  }

  addQuantumError(error, instructions, qubits) {
    if (!(error instanceof QuantumError)) {
      throw new ValidationError("Expected QuantumError instance in addQuantumError.");
    }
    if (!Array.isArray(qubits) || qubits.length !== error.numQubits) {
      throw new ValidationError(`QuantumError targets ${error.numQubits} qubit(s), got ${qubits?.length}.`);
    }
    const keySuffix = qubitsKey(qubits);
    for (const inst of normalizeInstructions(instructions)) {
      this._localErrors.set(`${inst}:${keySuffix}`, error);
    }
    return this;
  }

  addAllQubitReadoutError(readoutError) {
    if (!(readoutError instanceof ReadoutError) || readoutError.numQubits !== 1) {
      throw new ValidationError("addAllQubitReadoutError requires a 1-qubit ReadoutError.");
    }
    this._allQubitReadout = readoutError;
    return this;
  }

  addReadoutError(readoutError, qubits) {
    if (!(readoutError instanceof ReadoutError)) {
      throw new ValidationError("Expected ReadoutError instance in addReadoutError.");
    }
    if (!Array.isArray(qubits) || qubits.length !== readoutError.numQubits) {
      throw new ValidationError(`ReadoutError targets ${readoutError.numQubits} qubit(s), got ${qubits?.length}.`);
    }
    this._localReadout.set(qubitsKey(qubits), readoutError);
    return this;
  }

  /**
   * Resolve the QuantumError attached to a specific gate name and logical wire list (specific overrides all-qubit).
   * @param {string} gateName
   * @param {number[]} wires
   * @returns {QuantumError|null}
   */
  getQuantumError(gateName, wires) {
    const g = String(gateName).toLowerCase();
    const specific = this._localErrors.get(`${g}:${qubitsKey(wires)}`);
    if (specific) return specific;
    const allQ = this._allQubitErrors.get(g);
    if (allQ && allQ.numQubits === wires.length) return allQ;
    return null;
  }

  /**
   * Resolve 1-qubit readout confusion matrices per wire `0..numQubits-1`.
   * @param {number} numQubits
   * @returns {(ReadoutError|null)[]}
   */
  getReadoutErrors(numQubits) {
    const out = new Array(numQubits).fill(null);
    for (let w = 0; w < numQubits; w++) {
      out[w] = this._localReadout.get(String(w)) || this._allQubitReadout || null;
    }
    return out;
  }

  hasReadoutErrors() {
    return Boolean(this._allQubitReadout || this._localReadout.size > 0);
  }
}
