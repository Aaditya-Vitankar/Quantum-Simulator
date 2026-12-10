/**
 * Qobj JSON importer compatible with QuantumCircuit.importQobj(qobj, errorCallback).
 */

import { UnsupportedOperationError, ValidationError } from "../errors.js";

function fail(errorCallback, msg, isUnsupported = false) {
  if (errorCallback) {
    errorCallback([{ msg }]);
    return;
  }
  if (isUnsupported) throw new UnsupportedOperationError(msg);
  throw new ValidationError(msg);
}

export function importQobj(circuit, qobj, errorCallback) {
  circuit.init();

  if (!qobj || !Array.isArray(qobj.experiments) || !qobj.experiments.length) {
    fail(errorCallback, "Invalid input file: no experiments found.");
    return;
  }

  const experiment = qobj.experiments[0];
  const header = experiment.header || {};
  const nQubits = parseInt(header.n_qubits || 0, 10);
  if (!Number.isInteger(nQubits) || nQubits < 0) {
    fail(errorCallback, `Invalid n_qubits in Qobj header: ${header.n_qubits}.`);
    return;
  }
  circuit.init(Math.max(1, nQubits));

  const cregData = {};
  if (Array.isArray(header.creg_sizes)) {
    let totalBits = 0;
    for (const cregDef of header.creg_sizes) {
      if (Array.isArray(cregDef) && cregDef.length > 1) {
        const cregName = String(cregDef[0]);
        const cregLen = parseInt(cregDef[1], 10);
        circuit.createCreg(cregName, cregLen);
        const cregMask = ((1 << (totalBits + cregLen)) - (1 << totalBits));
        cregData[cregName] = { mask: cregMask, offset: totalBits };
        totalBits += cregLen;
      }
    }
  }

  function conditionFromMaskAndValue(mask, value) {
    for (const [cregName, data] of Object.entries(cregData)) {
      if (data.mask === mask) {
        return { creg: cregName, value: value >> data.offset };
      }
    }
    return null;
  }

  function memoryToCreg(memory) {
    let totalBits = 0;
    for (const [cregName, creg] of Object.entries(circuit.cregs)) {
      if (totalBits + creg.length > memory) {
        return { name: cregName, bit: memory - totalBits };
      }
      totalBits += creg.length;
    }
    return null;
  }

  const instructions = experiment.instructions || [];
  const conditions = {};

  for (const inst of instructions) {
    if (!inst || typeof inst.name !== "string") {
      fail(errorCallback, "Malformed instruction in Qobj experiment.");
      return;
    }

    if (inst.name === "bfunc") {
      const cond = conditionFromMaskAndValue(parseInt(inst.mask, 16) || parseInt(inst.mask, 10), parseInt(inst.val, 16) || parseInt(inst.val, 10));
      // Also support exact decimal/hex parse like original parseInt(inst.mask)
      const condCompat = cond || conditionFromMaskAndValue(parseInt(inst.mask, 10), parseInt(inst.val, 10));
      if (!condCompat) {
        fail(errorCallback, "Invalid classical condition.");
        return;
      }
      conditions[inst.register] = condCompat;
      continue;
    }

    if (inst.name === "measure") {
      if (!Array.isArray(inst.qubits) || !Array.isArray(inst.memory) || inst.qubits.length !== inst.memory.length) {
        fail(errorCallback, "Invalid measurement instruction in Qobj.");
        return;
      }
      for (let qIndex = 0; qIndex < inst.qubits.length; qIndex++) {
        const qubit = inst.qubits[qIndex];
        const memory = inst.memory[qIndex];
        if (!Number.isInteger(qubit) || qubit < 0 || qubit >= circuit.numQubits) {
          fail(errorCallback, `Invalid qubit index ${qubit} in Qobj measure.`);
          return;
        }
        const creg = memoryToCreg(memory);
        if (!creg) {
          fail(errorCallback, "Invalid measurement destination.");
          return;
        }
        circuit.appendGate("measure", qubit, { creg });
      }
      continue;
    }

    if (inst.name === "barrier") {
      if (Array.isArray(inst.qubits) && inst.qubits.length) {
        const destCol = circuit.lastNonEmptyPlace(inst.qubits, false) + 1;
        for (const w of inst.qubits) circuit.addGate("barrier", destCol, w);
      }
      continue;
    }

    let gateName = inst.name;
    if (gateName === "iden") gateName = "id";
    if (gateName === "u") gateName = "u3";
    if (gateName === "p") gateName = "u1";
    if (gateName === "cp") gateName = "cu1";
    if (gateName === "cu") gateName = "cu3";
    if (gateName === "sx") gateName = "srn";
    if (gateName === "sxdg") gateName = "srndg";

    const gateDef = circuit.basicGates[gateName];
    if (!gateDef) {
      fail(errorCallback, `Unknown gate "${inst.name}".`, true);
      return;
    }

    const opts = { params: {}, condition: {} };
    if (gateDef.params && gateDef.params.length) {
      if (!inst.params || inst.params.length !== gateDef.params.length) {
        fail(errorCallback, `Invalid number of params for gate "${inst.name}".`);
        return;
      }
      for (let i = 0; i < gateDef.params.length; i++) {
        opts.params[gateDef.params[i]] = inst.params[i];
      }
    }

    if (inst.conditional !== undefined) {
      const cond = conditions[inst.conditional];
      if (!cond) {
        fail(errorCallback, "Invalid classical condition.");
        return;
      }
      opts.condition = cond;
    }

    if (!Array.isArray(inst.qubits)) {
      fail(errorCallback, `Invalid qubits list for gate "${inst.name}".`);
      return;
    }

    circuit.appendGate(gateName, inst.qubits, opts);
  }

  if (errorCallback) {
    errorCallback([]);
  }
}
