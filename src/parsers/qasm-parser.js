/**
 * Safe, zero-dependency OpenQASM 2.0 lexer and recursive-descent parser.
 * Compatible with QuantumCircuit.importQASM(input, errorCallback, compatibilityMode).
 */

import { QASM_GATE_ALIASES } from "../ir/gate-definitions.js";
import { UnsupportedOperationError, ValidationError } from "../errors.js";

const MAX_QASM_BYTES = 16 * 1024 * 1024;
const KEYWORDS = new Set([
  "OPENQASM", "include", "qreg", "creg", "gate", "opaque",
  "if", "barrier", "measure", "reset"
]);

function tokenizeQASM(src) {
  const tokens = [];
  let i = 0;
  let line = 1;
  let col = 1;
  const n = src.length;

  const advance = (count = 1) => {
    for (let k = 0; k < count; k++) {
      if (src[i] === "\n") {
        line++;
        col = 1;
      } else {
        col++;
      }
      i++;
    }
  };

  while (i < n) {
    const ch = src[i];
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      advance(1);
      continue;
    }

    // Line comment //
    if (ch === "/" && src[i + 1] === "/") {
      while (i < n && src[i] !== "\n") advance(1);
      continue;
    }

    // Block comment /* ... */
    if (ch === "/" && src[i + 1] === "*") {
      advance(2);
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) advance(1);
      if (i < n) advance(2);
      continue;
    }

    const tokLine = line;
    const tokCol = col;

    // String literal
    if (ch === '"') {
      advance(1);
      const start = i;
      while (i < n && src[i] !== '"') {
        if (src[i] === "\n") break;
        advance(1);
      }
      const val = src.slice(start, i);
      if (src[i] === '"') advance(1);
      tokens.push({ type: "string", value: val, line: tokLine, col: tokCol });
      continue;
    }

    // Two-char punctuation -> and ==
    if (ch === "-" && src[i + 1] === ">") {
      advance(2);
      tokens.push({ type: "op", value: "->", line: tokLine, col: tokCol });
      continue;
    }
    if (ch === "=" && src[i + 1] === "=") {
      advance(2);
      tokens.push({ type: "op", value: "==", line: tokLine, col: tokCol });
      continue;
    }

    // Single-char delimiters & operators
    if (";,(){}[]+-*/^".includes(ch)) {
      advance(1);
      tokens.push({ type: "op", value: ch, line: tokLine, col: tokCol });
      continue;
    }

    // Number (int or real with optional scientific notation)
    if ((ch >= "0" && ch <= "9") || (ch === "." && i + 1 < n && src[i + 1] >= "0" && src[i + 1] <= "9")) {
      const start = i;
      let isReal = false;
      while (i < n && src[i] >= "0" && src[i] <= "9") advance(1);
      if (i < n && src[i] === ".") {
        isReal = true;
        advance(1);
        while (i < n && src[i] >= "0" && src[i] <= "9") advance(1);
      }
      if (i < n && (src[i] === "e" || src[i] === "E")) {
        isReal = true;
        advance(1);
        if (i < n && (src[i] === "+" || src[i] === "-")) advance(1);
        while (i < n && src[i] >= "0" && src[i] <= "9") advance(1);
      }
      tokens.push({ type: isReal ? "real" : "int", value: src.slice(start, i), line: tokLine, col: tokCol });
      continue;
    }

    // Identifier / keyword
    if ((ch >= "A" && ch <= "Z") || (ch >= "a" && ch <= "z") || ch === "_") {
      const start = i;
      advance(1);
      while (i < n) {
        const c = src[i];
        if ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z") || (c >= "0" && c <= "9") || c === "_") {
          advance(1);
        } else {
          break;
        }
      }
      const ident = src.slice(start, i);
      tokens.push({
        type: KEYWORDS.has(ident) ? "kw" : "id",
        value: ident,
        line: tokLine,
        col: tokCol
      });
      continue;
    }

    tokens.push({ type: "unknown", value: ch, line: tokLine, col: tokCol });
    advance(1);
  }

  return tokens;
}

function resolveGateName(circuit, rawName) {
  if (circuit.basicGates[rawName] || circuit.customGates[rawName]) return rawName;
  if (Object.hasOwn(QASM_GATE_ALIASES, rawName)) return QASM_GATE_ALIASES[rawName];
  for (const [name, def] of Object.entries(circuit.basicGates)) {
    if (def.exportInfo?.qasm?.name === rawName || def.exportInfo?.qiskit?.name === rawName) {
      return name;
    }
  }
  return null;
}

export function importQASM(circuit, input, errorCallback, compatibilityMode = false) {
  circuit.init();

  if (typeof input !== "string") {
    const err = { msg: `Invalid QASM input: expected string, got ${typeof input}.`, line: 1, col: 1 };
    if (errorCallback) {
      errorCallback([err]);
      return;
    }
    throw new ValidationError(err.msg);
  }
  if (input.length > MAX_QASM_BYTES) {
    const err = { msg: `QASM input exceeds maximum allowed size (${MAX_QASM_BYTES} chars).`, line: 1, col: 1 };
    if (errorCallback) {
      errorCallback([err]);
      return;
    }
    throw new ValidationError(err.msg);
  }

  const tokens = tokenizeQASM(input);
  const errors = [];
  const qregMap = {};
  const cregMap = {};
  let pos = 0;

  const peek = (offset = 0) => tokens[pos + offset] || null;
  const consume = () => tokens[pos++] || null;

  const addError = (msg, tok) => {
    const fallback = tokens.length ? tokens[tokens.length - 1] : null;
    const tRef = tok || fallback;
    errors.push({ msg, line: tRef ? tRef.line : 1, col: tRef ? tRef.col : 1 });
  };

  const expectOp = (val) => {
    const t = peek();
    if (!t || t.type !== "op" || t.value !== val) {
      addError(`Expected "${val}"${t ? ` before "${t.value}"` : ""}.`, t);
      return false;
    }
    consume();
    return true;
  };

  const qregBase = (name) => {
    let base = 0;
    for (const r of Object.keys(qregMap)) {
      if (r === name) return base;
      base += qregMap[r];
    }
    return base;
  };

  const syncToSemicolon = () => {
    while (pos < tokens.length) {
      const t = consume();
      if (t.type === "op" && t.value === ";") break;
      if (t.type === "op" && t.value === "}") break;
    }
  };

  const parseIdList = () => {
    const ids = [];
    while (pos < tokens.length) {
      const t = peek();
      if (!t || (t.type !== "id" && t.type !== "kw")) break;
      ids.push(consume().value);
      if (peek()?.type === "op" && peek().value === ",") {
        consume();
      } else {
        break;
      }
    }
    return ids;
  };

  const parseAnyList = () => {
    const items = [];
    while (pos < tokens.length) {
      const t = peek();
      if (!t || (t.type !== "id" && t.type !== "kw")) break;
      const regTok = consume();
      if (peek()?.type === "op" && peek().value === "[") {
        consume();
        const idxTok = consume();
        if (!idxTok || idxTok.type !== "int") {
          addError(`Expected integer register index in "${regTok.value}[...]".`, idxTok || regTok);
          return null;
        }
        if (!expectOp("]")) return null;
        items.push({ reg: regTok.value, bit: parseInt(idxTok.value, 10), tok: regTok });
      } else {
        items.push({ reg: regTok.value, bit: -1, tok: regTok });
      }
      if (peek()?.type === "op" && peek().value === ",") {
        consume();
      } else {
        break;
      }
    }
    return items;
  };

  const parseArg = () => {
    const regTok = peek();
    if (!regTok || (regTok.type !== "id" && regTok.type !== "kw")) {
      addError("Expected register identifier.", regTok);
      return null;
    }
    consume();
    if (peek()?.type === "op" && peek().value === "[") {
      consume();
      const idxTok = consume();
      if (!idxTok || idxTok.type !== "int") {
        addError(`Expected integer index for "${regTok.value}".`, idxTok || regTok);
        return null;
      }
      if (!expectOp("]")) return null;
      return { reg: regTok.value, bit: parseInt(idxTok.value, 10), tok: regTok };
    }
    return { reg: regTok.value, bit: -1, tok: regTok };
  };

  // Capture raw balanced parenthesized parameter expressions (supports nested function calls like sin(pi/2))
  const parseExpListStrings = () => {
    if (peek()?.type !== "op" || peek().value !== "(") return null;
    consume(); // '('
    const exprs = [];
    if (peek()?.type === "op" && peek().value === ")") {
      consume();
      return exprs;
    }
    let depth = 0;
    let cur = "";
    while (pos < tokens.length) {
      const t = consume();
      if (t.type === "op" && t.value === "(") {
        depth++;
        cur += "(";
      } else if (t.type === "op" && t.value === ")") {
        if (depth === 0) {
          if (cur.trim().length) exprs.push(cur.trim());
          return exprs;
        }
        depth--;
        cur += ")";
      } else if (t.type === "op" && t.value === "," && depth === 0) {
        exprs.push(cur.trim());
        cur = "";
      } else {
        cur += t.value;
      }
    }
    addError('Missing closing ")" in parameter list.', peek());
    return exprs;
  };

  const parseQop = (targetCircuit, localQubits, condition, inGateBody) => {
    const first = peek();
    if (!first) return false;

    // barrier
    if (first.type === "kw" && first.value === "barrier") {
      consume();
      const args = parseAnyList();
      expectOp(";");
      if (!args || !args.length) return true;
      if (inGateBody) {
        const wires = args.map((a) => localQubits.indexOf(a.reg)).filter((w) => w >= 0);
        if (wires.length) targetCircuit.addGate("barrier", -1, wires, { params: {} });
        return true;
      }
      const wires = [];
      for (const a of args) {
        const len = qregMap[a.reg];
        if (!len) {
          addError(`Unknown quantum register "${a.reg}" in barrier.`, a.tok);
          return true;
        }
        const base = qregBase(a.reg);
        if (a.bit < 0) {
          for (let b = 0; b < len; b++) wires.push(base + b);
        } else {
          if (a.bit >= len) {
            addError(`Qubit index ${a.reg}[${a.bit}] out of bounds (size ${len}).`, a.tok);
            return true;
          }
          wires.push(base + a.bit);
        }
      }
      if (wires.length) {
        const destCol = targetCircuit.lastNonEmptyPlace(wires, false) + 1;
        for (const dw of wires) targetCircuit.addGate("barrier", destCol, dw);
      }
      return true;
    }

    // reset
    if (first.type === "kw" && first.value === "reset") {
      consume();
      const arg = parseArg();
      expectOp(";");
      if (!arg) return true;
      const len = qregMap[arg.reg];
      if (!len) {
        addError(`Unknown quantum register "${arg.reg}" in reset.`, arg.tok);
        return true;
      }
      const base = qregBase(arg.reg);
      if (arg.bit < 0) {
        for (let b = 0; b < len; b++) {
          targetCircuit.addGate("reset", -1, base + b, { condition: condition || {} });
        }
      } else {
        if (arg.bit >= len) {
          addError(`Qubit index ${arg.reg}[${arg.bit}] out of bounds.`, arg.tok);
          return true;
        }
        targetCircuit.addGate("reset", -1, base + arg.bit, { condition: condition || {} });
      }
      return true;
    }

    // measure
    if (first.type === "kw" && first.value === "measure") {
      consume();
      const qArg = parseArg();
      expectOp("->");
      const cArg = parseArg();
      expectOp(";");
      if (!qArg || !cArg) return true;
      const qLen = qregMap[qArg.reg];
      const cLen = cregMap[cArg.reg];
      if (!qLen) {
        addError(`Unknown quantum register "${qArg.reg}" in measure.`, qArg.tok);
        return true;
      }
      if (!cLen) {
        addError(`Unknown classical register "${cArg.reg}" in measure.`, cArg.tok);
        return true;
      }
      const qBase = qregBase(qArg.reg);
      if (qArg.bit < 0 && cArg.bit < 0) {
        if (qLen !== cLen) {
          addError(`Register sizes mismatch in measure "${qArg.reg}" (${qLen}) -> "${cArg.reg}" (${cLen}).`, qArg.tok);
          return true;
        }
        for (let x = 0; x < qLen; x++) {
          targetCircuit.addGate("measure", -1, qBase + x, { creg: { name: cArg.reg, bit: x }, condition: condition || {} });
        }
      } else if (qArg.bit >= 0 && cArg.bit >= 0) {
        if (qArg.bit >= qLen) {
          addError(`Qubit index ${qArg.reg}[${qArg.bit}] out of bounds (size ${qLen}).`, qArg.tok);
          return true;
        }
        if (cArg.bit >= cLen) {
          addError(`Classical bit index ${cArg.reg}[${cArg.bit}] out of bounds (size ${cLen}).`, cArg.tok);
          return true;
        }
        targetCircuit.addGate("measure", -1, qBase + qArg.bit, { creg: { name: cArg.reg, bit: cArg.bit }, condition: condition || {} });
      } else if (qArg.bit >= 0) {
        if (qArg.bit >= qLen) {
          addError(`Qubit index ${qArg.reg}[${qArg.bit}] out of bounds.`, qArg.tok);
          return true;
        }
        for (let x = 0; x < qLen && x < cLen; x++) {
          targetCircuit.addGate("measure", -1, qBase + qArg.bit, { creg: { name: cArg.reg, bit: x }, condition: condition || {} });
        }
      } else {
        if (cArg.bit >= cLen) {
          addError(`Classical bit index ${cArg.reg}[${cArg.bit}] out of bounds.`, cArg.tok);
          return true;
        }
        for (let x = 0; x < qLen; x++) {
          targetCircuit.addGate("measure", -1, qBase + x, { creg: { name: cArg.reg, bit: cArg.bit }, condition: condition || {} });
        }
      }
      return true;
    }

    // Gate invocation (uop): ID [(explist)] anylist ;
    if (first.type === "id" || (first.type === "kw" && (first.value === "U" || first.value === "CX"))) {
      const gateTok = consume();
      const rawName = gateTok.value;
      const exprs = parseExpListStrings();
      const args = parseAnyList();
      expectOp(";");

      const resolvedName = resolveGateName(circuit, rawName);
      if (!resolvedName) {
        addError(`Unknown or unsupported gate "${rawName}".`, gateTok);
        return true;
      }

      const gateDef = circuit.basicGates[resolvedName] || circuit.customGates[resolvedName];
      const expectedParams = gateDef.params || [];
      const providedParams = exprs || [];
      if (expectedParams.length !== providedParams.length) {
        addError(`Gate "${rawName}" expects ${expectedParams.length} parameter(s), got ${providedParams.length}.`, gateTok);
        return true;
      }

      const params = {};
      for (let i = 0; i < expectedParams.length; i++) {
        params[expectedParams[i]] = providedParams[i];
      }

      const gateOptions = { params, condition: condition || {} };

      if (!args || !args.length) {
        addError(`Missing qubit arguments for gate "${rawName}".`, gateTok);
        return true;
      }

      const expectedWires = gateDef.numQubits || gateDef.qubits || (gateDef.matrix ? Math.round(Math.log2(gateDef.matrix.length)) : 1);
      if (args.length !== expectedWires) {
        addError(`Gate "${rawName}" expects ${expectedWires} qubit argument(s), got ${args.length}.`, gateTok);
        return true;
      }

      if (inGateBody) {
        const wires = [];
        for (const a of args) {
          const idx = localQubits.indexOf(a.reg);
          if (idx < 0 || a.bit >= 0) {
            addError(`Invalid qubit argument "${a.reg}" inside gate "${rawName}" definition.`, a.tok);
            return true;
          }
          wires.push(idx);
        }
        const extCustom = circuit.customGates[resolvedName];
        if (extCustom) {
          targetCircuit.registerGate(resolvedName, JSON.parse(JSON.stringify(extCustom)));
        }
        targetCircuit.addGate(resolvedName, -1, wires, gateOptions);
        return true;
      }

      // Top-level qop: handle single-bit, whole-register broadcasting, and mixed args
      let broadcastLen = 1;
      for (const a of args) {
        const len = qregMap[a.reg];
        if (!len) {
          addError(`Unknown quantum register "${a.reg}".`, a.tok);
          return true;
        }
        if (a.bit < 0) {
          if (broadcastLen > 1 && len !== broadcastLen) {
            addError(`Mismatched register broadcast sizes (${broadcastLen} vs ${len}).`, a.tok);
            return true;
          }
          broadcastLen = len;
        } else if (a.bit >= len) {
          addError(`Qubit index ${a.reg}[${a.bit}] out of bounds (size ${len}).`, a.tok);
          return true;
        }
      }

      for (let step = 0; step < broadcastLen; step++) {
        const wires = args.map((a) => (a.bit < 0 ? step : a.bit) + qregBase(a.reg));
        targetCircuit.addGate(resolvedName, -1, wires, { params: { ...params }, condition: condition ? { ...condition } : {} });
      }
      return true;
    }

    return false;
  };

  while (pos < tokens.length) {
    const t = peek();
    if (!t) break;

    if (t.type === "unknown") {
      addError(`Unexpected character "${t.value}".`, t);
      consume();
      continue;
    }

    if (t.type === "kw" && t.value === "OPENQASM") {
      consume();
      const ver = consume();
      if (!ver || (ver.type !== "real" && ver.type !== "int")) {
        addError("Expected OpenQASM version number.", ver || t);
      }
      expectOp(";");
      continue;
    }

    if (t.type === "kw" && t.value === "include") {
      consume();
      const fileTok = consume();
      if (!fileTok || fileTok.type !== "string") {
        addError("Expected filename string after include.", fileTok || t);
      }
      expectOp(";");
      continue;
    }

    if (t.type === "kw" && (t.value === "qreg" || t.value === "creg")) {
      const kind = consume().value;
      const nameTok = consume();
      if (!nameTok || nameTok.type !== "id") {
        addError(`Expected identifier after ${kind}.`, nameTok || t);
        syncToSemicolon();
        continue;
      }
      if (!expectOp("[")) { syncToSemicolon(); continue; }
      const sizeTok = consume();
      if (!sizeTok || sizeTok.type !== "int") {
        addError(`Expected positive integer size for ${kind} "${nameTok.value}".`, sizeTok || nameTok);
        syncToSemicolon();
        continue;
      }
      const size = parseInt(sizeTok.value, 10);
      if (size <= 0) {
        addError(`Register "${nameTok.value}" size must be > 0.`, sizeTok);
        syncToSemicolon();
        continue;
      }
      if (!expectOp("]")) { syncToSemicolon(); continue; }
      expectOp(";");

      if (kind === "qreg") {
        if (Object.hasOwn(qregMap, nameTok.value)) {
          addError(`Duplicate qreg declaration "${nameTok.value}".`, nameTok);
        } else {
          qregMap[nameTok.value] = size;
          const newTotal = Object.values(qregMap).reduce((a, b) => a + b, 0);
          if (newTotal > circuit.numQubits) {
            circuit.numQubits = newTotal;
            while (circuit.gates.length < newTotal) {
              const cols = circuit.numCols();
              circuit.gates.push(new Array(cols).fill(null));
            }
          }
        }
      } else {
        if (Object.hasOwn(cregMap, nameTok.value)) {
          addError(`Duplicate creg declaration "${nameTok.value}".`, nameTok);
        } else {
          cregMap[nameTok.value] = size;
          circuit.createCreg(nameTok.value, size);
        }
      }
      continue;
    }

    if (t.type === "kw" && t.value === "opaque") {
      consume();
      const gTok = consume();
      if (peek()?.type === "op" && peek().value === "(") parseExpListStrings();
      parseIdList();
      expectOp(";");
      addError(`Unsupported opaque gate "${gTok ? gTok.value : ""}" without implementation.`, gTok || t);
      continue;
    }

    if (t.type === "kw" && t.value === "gate") {
      consume();
      const nameTok = consume();
      if (!nameTok || nameTok.type !== "id") {
        addError("Expected gate name in gate declaration.", nameTok || t);
        syncToSemicolon();
        continue;
      }
      let paramNames = [];
      if (peek()?.type === "op" && peek().value === "(") {
        consume();
        paramNames = parseIdList();
        expectOp(")");
      }
      const qubitArgs = parseIdList();
      if (!expectOp("{")) { syncToSemicolon(); continue; }

      const Proto = Object.getPrototypeOf(circuit);
      const customGate = new Proto.constructor(Math.max(1, qubitArgs.length));
      customGate.numQubits = qubitArgs.length;
      customGate.params = paramNames.slice(0);

      while (pos < tokens.length) {
        const cur = peek();
        if (!cur) {
          addError(`Unterminated gate "${nameTok.value}" declaration.`, nameTok);
          break;
        }
        if (cur.type === "op" && cur.value === "}") {
          consume();
          break;
        }
        if (!parseQop(customGate, qubitArgs, null, true)) {
          addError(`Unexpected token "${cur.value}" inside gate "${nameTok.value}".`, cur);
          consume();
        }
      }

      circuit.registerGate(nameTok.value, customGate.save(false));
      continue;
    }

    if (t.type === "kw" && t.value === "if") {
      consume();
      if (!expectOp("(")) { syncToSemicolon(); continue; }
      const regTok = consume();
      if (!regTok || regTok.type !== "id") {
        addError("Expected classical register name in if condition.", regTok || t);
        syncToSemicolon();
        continue;
      }
      if (!Object.hasOwn(cregMap, regTok.value)) {
        addError(`Unknown classical register "${regTok.value}" in if condition.`, regTok);
      }
      if (!expectOp("==")) { syncToSemicolon(); continue; }
      const valTok = consume();
      if (!valTok || valTok.type !== "int") {
        addError("Expected integer value in if condition.", valTok || t);
        syncToSemicolon();
        continue;
      }
      if (!expectOp(")")) { syncToSemicolon(); continue; }
      const cond = { creg: regTok.value, value: parseInt(valTok.value, 10) };
      if (!parseQop(circuit, null, cond, false)) {
        addError(`Expected quantum operation after if(${regTok.value}==${valTok.value}).`, peek() || t);
        syncToSemicolon();
      }
      continue;
    }

    if (!parseQop(circuit, null, null, false)) {
      addError(`Unexpected token "${t.value}".`, t);
      consume();
    }
  }

  if (errorCallback) {
    errorCallback(errors);
  } else if (errors.length > 0) {
    const firstErr = errors[0];
    if (firstErr.msg.startsWith("Unknown or unsupported") || firstErr.msg.startsWith("Unsupported")) {
      throw new UnsupportedOperationError(`QASM line ${firstErr.line}:${firstErr.col}: ${firstErr.msg}`);
    }
    throw new ValidationError(`QASM line ${firstErr.line}:${firstErr.col}: ${firstErr.msg}`);
  }
}
