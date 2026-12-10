/**
 * Quil parser compatible with QuantumCircuit.importQuil.
 */

import { QUIL_GATE_ALIASES } from "../ir/gate-definitions.js";
import { UnsupportedOperationError, ValidationError } from "../errors.js";

function findQuilGate(circuit, gateName) {
  if (circuit.customGates && circuit.customGates[gateName]) {
    return { name: gateName, customGate: circuit.customGates[gateName] };
  }
  if (Object.hasOwn(QUIL_GATE_ALIASES, gateName)) {
    const mapped = QUIL_GATE_ALIASES[gateName];
    return { name: mapped, gateDef: circuit.basicGates[mapped], quilDef: circuit.basicGates[mapped].exportInfo?.quil };
  }
  for (const [gname, gdef] of Object.entries(circuit.basicGates)) {
    const q = gdef.exportInfo?.quil;
    const pq = gdef.exportInfo?.pyquil;
    if (q && q.name === gateName) return { name: gname, gateDef: gdef, quilDef: q };
    if (pq && pq.name === gateName) return { name: gname, gateDef: gdef, quilDef: pq };
  }
  return null;
}

function reportOrThrow(errorCallback, errors, isUnsupported = false) {
  if (errorCallback) {
    errorCallback(errors);
    return;
  }
  const first = errors[0];
  if (isUnsupported) throw new UnsupportedOperationError(first.msg);
  throw new ValidationError(first.msg);
}

export function importQuil(circuit, quil, errorCallback, options = {}, qubitNames = null, renamedGates = {}, lineOffset = 0) {
  circuit.init();

  if (typeof quil !== "string") {
    reportOrThrow(errorCallback, [{ msg: `Invalid Quil input: expected string, got ${typeof quil}.`, line: 0, col: 0 }]);
    return;
  }

  const lines = quil.split("\n");
  const commands = [];
  let multiline = false;

  lines.forEach((rawLine, lineIndex) => {
    let line = rawLine.split("#")[0];
    if (!line.trim().length) {
      multiline = false;
      return;
    }

    if (multiline && !/^\s/.test(rawLine)) {
      multiline = false;
    }

    line = line.trim();

    if (!multiline) {
      const clines = line.split(";").map((c) => c.trim()).filter(Boolean);
      for (const codeline of clines) {
        let tokens = codeline.split(/\s+/);
        let lastToken = tokens[tokens.length - 1];
        if (!lastToken || !lastToken.length) continue;

        if (lastToken.endsWith(":")) {
          multiline = true;
          tokens[tokens.length - 1] = lastToken.slice(0, -1);
          if (!tokens[tokens.length - 1].length) tokens.pop();
        }

        if (!tokens.length) continue;
        let type = "GATE";
        if (tokens[0] === "DEFGATE" || tokens[0] === "DEFCIRCUIT") {
          type = tokens.shift();
        }

        let name = tokens.join(" ");
        let params = [];
        const paramStart = name.indexOf("(");
        if (paramStart >= 0) {
          const paramEnd = name.indexOf(")");
          if (paramEnd > paramStart) {
            params = name.substring(paramStart + 1, paramEnd).split(",").map((par) => {
              let p = par.trim();
              while (p.startsWith("%")) p = p.slice(1);
              return p;
            });
            const tail = name.substring(paramEnd + 1).trim();
            tokens = tail.length ? tail.split(/\s+/) : [];
            name = name.substring(0, paramStart).trim();
          }
        } else {
          name = tokens.shift().trim();
        }

        const args = tokens.map((tok) => {
          if (qubitNames) {
            const qIndex = qubitNames.indexOf(tok);
            return qIndex >= 0 ? qIndex : tok;
          }
          return tok;
        });

        commands.push({ type, name, params, args, body: [], line: lineIndex, col: 0 });
      }
    } else {
      const clines = line.split(";").map((c) => c.trim()).filter(Boolean);
      for (const codeline of clines) {
        commands[commands.length - 1].body.push(codeline);
      }
    }
  });

  const unsupportedDefgates = new Set();

  for (const command of commands) {
    if (renamedGates[command.name]) {
      command.name = renamedGates[command.name];
    }

    if (command.type === "DEFGATE") {
      if (command.name === command.name.toUpperCase()) {
        const lower = command.name.toLowerCase();
        renamedGates[command.name] = lower;
        command.name = lower;
      }
      if (!findQuilGate(circuit, command.name)) {
        unsupportedDefgates.add(command.name);
      }
      continue;
    }

    if (command.type === "DEFCIRCUIT") {
      let cname = command.name;
      if (cname === cname.toUpperCase()) {
        const lower = cname.toLowerCase();
        renamedGates[cname] = lower;
        cname = lower;
      }
      const Proto = Object.getPrototypeOf(circuit);
      const subCircuit = new Proto.constructor();
      let subErr = null;
      subCircuit.importQuil(command.body.join("\n"), (errs) => { if (errs && errs.length) subErr = errs; }, options, command.args, renamedGates, command.line + 1);
      if (subErr) {
        reportOrThrow(errorCallback, subErr);
        return;
      }
      subCircuit.params = command.params.slice(0);
      circuit.registerGate(cname, subCircuit.save());
      continue;
    }

    if (command.name === "DECLARE") {
      if (command.args.length >= 2) {
        const regName = String(command.args[0]);
        const match = /^BIT\[(\d+)\]$/i.exec(String(command.args[1]));
        if (match) {
          circuit.createCreg(regName, parseInt(match[1], 10));
        }
      }
      continue;
    }

    if (command.name === "PRAGMA") {
      continue;
    }

    if (command.name === "FENCEALL") {
      const destCol = circuit.lastNonEmptyPlace([0, Math.max(0, circuit.numQubits - 1)], false) + 1;
      for (let w = 0; w < circuit.numQubits; w++) {
        circuit.addGate("barrier", destCol, w);
      }
      continue;
    }

    if (command.name === "FENCE") {
      const wires = command.args.map((a) => parseInt(a, 10));
      if (wires.some((w) => !Number.isInteger(w) || w < 0)) {
        reportOrThrow(errorCallback, [{ msg: "Invalid qubit index in FENCE.", line: lineOffset + command.line, col: command.col }]);
        return;
      }
      const destCol = circuit.lastNonEmptyPlace(wires, false) + 1;
      for (const w of wires) circuit.addGate("barrier", destCol, w);
      continue;
    }

    const unsupportedDirectives = new Set([
      "DEFFRAME", "DEFWAVEFORM", "PULSE", "SET-FREQUENCY", "SHIFT-FREQUENCY",
      "SET-PHASE", "SHIFT-PHASE", "SET-SCALE", "CAPTURE", "RAW-CAPTURE", "DELAY", "HALT"
    ]);
    if (unsupportedDirectives.has(command.name)) {
      reportOrThrow(errorCallback, [{
        msg: `Unsupported Quil instruction "${command.name}".`,
        line: lineOffset + command.line,
        col: command.col
      }], true);
      return;
    }

    const gateInfo = findQuilGate(circuit, command.name);
    if (!gateInfo) {
      reportOrThrow(errorCallback, [{
        msg: `Cannot recognize "${command.name}".`,
        line: lineOffset + command.line,
        col: command.col
      }], true);
      return;
    }

    const params = {};
    const gateDef = gateInfo.gateDef || gateInfo.customGate;
    if (gateInfo.gateDef) {
      const qParams = gateInfo.quilDef?.params || [];
      if (qParams.length !== command.params.length) {
        reportOrThrow(errorCallback, [{
          msg: `Invalid number of params. Expected ${qParams.length} got ${command.params.length}.`,
          line: lineOffset + command.line,
          col: command.col
        }]);
        return;
      }
      for (let i = 0; i < gateDef.params.length; i++) {
        const pName = gateDef.params[i];
        const pIdx = qParams.indexOf(pName);
        if (pIdx < 0 || pIdx >= command.params.length) {
          reportOrThrow(errorCallback, [{
            msg: `Internal error: QUIL definition for gate "${command.name}" is invalid.`,
            line: lineOffset + command.line,
            col: command.col
          }]);
          return;
        }
        params[pName] = command.params[pIdx];
      }
    } else {
      const cParams = gateDef.params || [];
      if (cParams.length !== command.params.length) {
        reportOrThrow(errorCallback, [{
          msg: `Invalid number of params. Expected ${cParams.length} got ${command.params.length}.`,
          line: lineOffset + command.line,
          col: command.col
        }]);
        return;
      }
      for (let i = 0; i < cParams.length; i++) {
        params[cParams[i]] = command.params[i];
      }
    }

    if (command.name === "MEASURE") {
      if (command.args.length !== 2) {
        reportOrThrow(errorCallback, [{
          msg: `Expecting 2 arguments (qubit and target register) but found ${command.args.length}.`,
          line: lineOffset + command.line,
          col: command.col
        }]);
        return;
      }
      const qIdx = parseInt(command.args[0], 10);
      if (!Number.isInteger(qIdx) || qIdx < 0) {
        reportOrThrow(errorCallback, [{ msg: `Invalid argument "${command.args[0]}"`, line: lineOffset + command.line, col: command.col }]);
        return;
      }
      const targetStr = String(command.args[1]);
      const match = /^([^\[\]]+)\[(\d+)\]$/.exec(targetStr);
      if (!match) {
        reportOrThrow(errorCallback, [{ msg: `Invalid measurement target "${targetStr}".`, line: lineOffset + command.line, col: command.col }]);
        return;
      }
      const creg = { name: match[1], bit: parseInt(match[2], 10) };
      circuit.appendGate(gateInfo.name, [qIdx], { params, creg });
      continue;
    }

    const qubitCount = gateDef.numQubits || gateDef.qubits || (gateDef.matrix?.length ? Math.round(Math.log2(gateDef.matrix.length)) : 1);
    if (command.args.length !== qubitCount) {
      reportOrThrow(errorCallback, [{
        msg: `Expecting ${qubitCount} arguments but found ${command.args.length}.`,
        line: lineOffset + command.line,
        col: command.col
      }]);
      return;
    }

    const args = [];
    for (const rawArg of command.args) {
      const argInt = parseInt(rawArg, 10);
      if (!Number.isInteger(argInt) || argInt < 0) {
        reportOrThrow(errorCallback, [{ msg: `Invalid argument "${rawArg}"`, line: lineOffset + command.line, col: command.col }]);
        return;
      }
      args.push(argInt);
    }

    circuit.appendGate(gateInfo.name, args, { params, creg: {} });
  }

  if (errorCallback) {
    errorCallback([]);
  }
}
