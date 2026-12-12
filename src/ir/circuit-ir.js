/**
 * Flat Circuit Intermediate Representation (IR) and zero-serialization compiler
 * from QuantumCircuit gate grid directly to optimized kernel operations.
 */

import { eval1QMatrixFlat, resolveGateNumericParams } from "./gate-definitions.js";
import { evalMathString, substituteParamsInExpr } from "../math/safe-expr.js";
import { matrix2DToFlat, reverseMatrixQubits } from "../math/complex-matrix.js";
import { UnsupportedOperationError, ValidationError } from "../errors.js";

const SQRT1_2 = Math.SQRT1_2;

/**
 * Convert a 2x2 row-major matrix into a 4x4 controlled row-major matrix or extract 2x2 directly.
 */
function evalGateToIR(gateName, gateDef, wires, options, globalVars, reverseBitOrder, numQubits) {
  const mapWire = (w) => {
    if (!Number.isInteger(w) || w < 0 || w >= numQubits) {
      throw new ValidationError(`Invalid qubit index ${w} for ${numQubits}-qubit circuit.`);
    }
    return reverseBitOrder ? (numQubits - 1) - w : w;
  };

  if (gateName === "barrier") {
    return { kind: "barrier", qubits: wires.map(mapWire) };
  }

  if (gateName === "reset") {
    if (wires.length !== 1) {
      throw new ValidationError(`"reset" gate expects 1 qubit, got ${wires.length}.`);
    }
    return { kind: "reset", q: mapWire(wires[0]), qubits: [mapWire(wires[0])] };
  }

  if (gateName === "measure") {
    if (wires.length !== 1) {
      throw new ValidationError(`"measure" gate expects 1 qubit, got ${wires.length}.`);
    }
    if (!options || !options.creg || !options.creg.name || options.creg.bit === undefined) {
      throw new ValidationError('Error: "measure" gate requires destination.');
    }
    const cbit = parseInt(options.creg.bit, 10);
    if (!Number.isInteger(cbit) || cbit < 0) {
      throw new ValidationError(`Invalid classical bit index "${options.creg.bit}".`);
    }
    const q = mapWire(wires[0]);
    return {
      kind: "measure",
      q,
      wire: wires[0],
      qubits: [q],
      creg: String(options.creg.name),
      cbit
    };
  }

  const expectedQubits = gateDef.qubits || (gateDef.matrix ? Math.round(Math.log2(gateDef.matrix.length)) : 1);
  if (wires.length !== expectedQubits) {
    throw new ValidationError(`Gate "${gateName}" expects ${expectedQubits} qubit(s), got ${wires.length}.`);
  }

  // Ensure distinct wires for multi-qubit gates
  if (expectedQubits > 1) {
    for (let i = 0; i < wires.length; i++) {
      for (let j = i + 1; j < wires.length; j++) {
        if (wires[i] === wires[j]) {
          throw new ValidationError(`Gate "${gateName}" has duplicate qubit index ${wires[i]}.`);
        }
      }
    }
  }

  const p = resolveGateNumericParams(gateDef, options, globalVars);
  const mq = wires.map(mapWire);

  // Single-qubit specialized lowering
  switch (gateName) {
    case "id":
      return { kind: "nop", qubits: [mq[0]] };
    case "x":
      return { kind: "x", q: mq[0], qubits: [mq[0]] };
    case "y":
      return { kind: "y", q: mq[0], qubits: [mq[0]] };
    case "z":
      return { kind: "z", q: mq[0], qubits: [mq[0]] };
    case "h":
      return { kind: "h", q: mq[0], qubits: [mq[0]] };
    case "s":
    case "r2":
      return { kind: "s", q: mq[0], qubits: [mq[0]] };
    case "sdg":
      return { kind: "sdg", q: mq[0], qubits: [mq[0]] };
    case "t":
    case "r4":
      return { kind: "phase1q", q: mq[0], qubits: [mq[0]], cosL: SQRT1_2, sinL: SQRT1_2 };
    case "tdg":
      return { kind: "phase1q", q: mq[0], qubits: [mq[0]], cosL: SQRT1_2, sinL: -SQRT1_2 };
    case "r8": {
      const a = Math.PI / 8;
      return { kind: "phase1q", q: mq[0], qubits: [mq[0]], cosL: Math.cos(a), sinL: Math.sin(a) };
    }
    case "u1": {
      const lam = p[0];
      return { kind: "phase1q", q: mq[0], qubits: [mq[0]], cosL: Math.cos(lam), sinL: Math.sin(lam) };
    }
    case "rx": {
      const h = p[0] * 0.5;
      return { kind: "rx", q: mq[0], qubits: [mq[0]], c: Math.cos(h), s: Math.sin(h) };
    }
    case "ry": {
      const h = p[0] * 0.5;
      return { kind: "ry", q: mq[0], qubits: [mq[0]], c: Math.cos(h), s: Math.sin(h) };
    }
    case "rz":
    case "vz": {
      const h = p[0] * 0.5;
      return { kind: "rz", q: mq[0], qubits: [mq[0]], c: Math.cos(h), s: Math.sin(h) };
    }
    case "srn":
    case "srndg":
    case "u2":
    case "u3":
    case "gpi":
    case "gpi2": {
      const mat = eval1QMatrixFlat(gateName, p);
      return { kind: "u2x2", q: mq[0], qubits: [mq[0]], mat };
    }

    // Two-qubit specialized lowering
    case "cx":
      return { kind: "cx", ctrl: mq[0], tgt: mq[1], qubits: [mq[0], mq[1]] };
    case "cz":
      return { kind: "cz", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]] };
    case "swap":
      return { kind: "swap", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]] };
    case "cs":
    case "cr2":
      return { kind: "cp", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], cosL: 0, sinL: 1 };
    case "csdg":
      return { kind: "cp", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], cosL: 0, sinL: -1 };
    case "ct":
    case "cr4":
      return { kind: "cp", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], cosL: SQRT1_2, sinL: SQRT1_2 };
    case "ctdg":
      return { kind: "cp", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], cosL: SQRT1_2, sinL: -SQRT1_2 };
    case "cr8": {
      const a = Math.PI / 8;
      return { kind: "cp", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], cosL: Math.cos(a), sinL: Math.sin(a) };
    }
    case "cu1": {
      const lam = p[0];
      return { kind: "cp", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], cosL: Math.cos(lam), sinL: Math.sin(lam) };
    }
    case "cy":
    case "ch":
    case "csrn":
    case "crx":
    case "cry":
    case "crz":
    case "cu2":
    case "cu3": {
      const subName = gateName.slice(1);
      const mat = eval1QMatrixFlat(subName, p);
      return {
        kind: "cu2x2",
        ctrls: [mq[0]],
        tgt: mq[1],
        allQubits: [mq[0], mq[1]],
        onesMask: 1 << mq[0],
        qubits: [mq[0], mq[1]],
        mat
      };
    }
    case "iswap":
      return {
        kind: "sub0110",
        q0: mq[0],
        q1: mq[1],
        qubits: [mq[0], mq[1]],
        mat: new Float64Array([0, 0, 0, 1, 0, 1, 0, 0])
      };
    case "srswap":
      return {
        kind: "sub0110",
        q0: mq[0],
        q1: mq[1],
        qubits: [mq[0], mq[1]],
        mat: new Float64Array([0.5, 0.5, 0.5, -0.5, 0.5, -0.5, 0.5, 0.5])
      };
    case "xy": {
      const h = p[0] * 0.5;
      const c = Math.cos(h);
      const s = Math.sin(h);
      return {
        kind: "sub0110",
        q0: mq[0],
        q1: mq[1],
        qubits: [mq[0], mq[1]],
        mat: new Float64Array([c, 0, 0, s, 0, s, c, 0])
      };
    }
    case "xx": {
      const h = p[0] * 0.5;
      return { kind: "xx", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], c: Math.cos(h), s: Math.sin(h) };
    }
    case "yy": {
      const h = p[0] * 0.5;
      return { kind: "yy", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], c: Math.cos(h), s: Math.sin(h) };
    }
    case "zz": {
      const h = p[0] * 0.5;
      return { kind: "zz", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], c: Math.cos(h), s: Math.sin(h) };
    }
    case "ms": {
      const p0 = p[0], p1 = p[1];
      const a = p0 + p1, b = p0 - p1;
      const msFlatMSB = new Float64Array([
        SQRT1_2, 0, 0, 0, 0, 0, -Math.sin(a) * SQRT1_2, -Math.cos(a) * SQRT1_2,
        0, 0, SQRT1_2, 0, -Math.sin(b) * SQRT1_2, -Math.cos(b) * SQRT1_2, 0, 0,
        0, 0, Math.sin(b) * SQRT1_2, -Math.cos(b) * SQRT1_2, SQRT1_2, 0, 0, 0,
        Math.sin(a) * SQRT1_2, -Math.cos(a) * SQRT1_2, 0, 0, 0, 0, SQRT1_2, 0
      ]);
      // Convert wires[0]=MSB -> LSB-first [mq[1], mq[0]]
      return { kind: "matn", qubits: [mq[1], mq[0]], mat: msFlatMSB };
    }

    // Three-qubit specialized lowering
    case "ccx":
      return { kind: "ccx", c0: mq[0], c1: mq[1], tgt: mq[2], qubits: [mq[0], mq[1], mq[2]] };
    case "cswap":
      return { kind: "cswap", ctrl: mq[0], q0: mq[1], q1: mq[2], qubits: [mq[0], mq[1], mq[2]] };
    case "csrswap": {
      const matMSB = new Float64Array(64 * 2);
      for (let i = 0; i < 8; i++) {
        if (i === 5) {
          matMSB[(5 * 8 + 5) * 2] = 0.5; matMSB[(5 * 8 + 5) * 2 + 1] = 0.5;
          matMSB[(5 * 8 + 6) * 2] = 0.5; matMSB[(5 * 8 + 6) * 2 + 1] = -0.5;
        } else if (i === 6) {
          matMSB[(6 * 8 + 5) * 2] = 0.5; matMSB[(6 * 8 + 5) * 2 + 1] = -0.5;
          matMSB[(6 * 8 + 6) * 2] = 0.5; matMSB[(6 * 8 + 6) * 2 + 1] = 0.5;
        } else {
          matMSB[(i * 8 + i) * 2] = 1;
        }
      }
      return { kind: "matn", qubits: [mq[2], mq[1], mq[0]], mat: matMSB };
    }

    default: {
      // Custom-registered matrix gate
      if (gateDef.matrix && gateDef.matrix.length) {
        const flatMSB = matrix2DToFlat(gateDef.matrix);
        const lsbQubits = mq.slice(0).reverse();
        return { kind: "matn", qubits: lsbQubits, mat: flatMSB };
      }
      throw new UnsupportedOperationError(`Unsupported gate "${gateName}".`);
    }
  }
}

/**
 * Resolve global circuit parameters into numeric scalars.
 */
export function evaluateGlobalParams(rawGlobalParams) {
  const out = {};
  if (!rawGlobalParams) return out;
  for (const key of Object.keys(rawGlobalParams)) {
    const val = rawGlobalParams[key];
    if (val !== undefined && val !== null) {
      out[key] = evalMathString(val, out);
    }
  }
  return out;
}

/**
 * Compile a QuantumCircuit gate grid directly into a flat sequence of IR operations
 * (expanding custom gates in-memory with zero JSON round-tripping).
 */
export function compileCircuitToIR(circuit, options = {}) {
  const numQubits = circuit.numQubits;
  const reverseBitOrder = !!circuit.reverseBitOrder;
  const globalVars = evaluateGlobalParams(circuit.options && circuit.options.params);

  // Check if any non-measure gate follows a measure (mid-circuit measurement rule)
  const numCols = circuit.numCols();
  const hasNonMeasureAfter = computeHasNonMeasureAfter(circuit.gates, numQubits, numCols);

  const ops = [];
  const basicGates = circuit.basicGates;
  const customGates = circuit.customGates || {};

  function emitGate(gateName, wires, gateOptions, col, wire, topLevel, paramScope) {
    const cond = gateOptions && gateOptions.condition && gateOptions.condition.creg
      ? { creg: gateOptions.condition.creg, value: gateOptions.condition.value }
      : null;

    // Fast path for auto-generated multi-controlled gates (`mcx_*` / `mcu1_*`) when unmodified
    const customDef = customGates[gateName];
    if (!basicGates[gateName] && customDef) {
      if (customDef._fastMCInfo && (customDef._fastMCInfo.kind === "mcx" || customDef._fastMCInfo.kind === "mcu1")) {
        const info = customDef._fastMCInfo;
        const mapW = (w) => {
          if (!Number.isInteger(w) || w < 0 || w >= numQubits) {
            throw new ValidationError(`Invalid qubit index ${w} for "${gateName}" in ${numQubits}-qubit circuit.`);
          }
          return reverseBitOrder ? (numQubits - 1) - w : w;
        };
        const ctrls = [];
        let onesMask = 0;
        for (let i = 0; i < info.ctrlPolarity.length; i++) {
          const mw = mapW(wires[i]);
          ctrls.push(mw);
          if (info.ctrlPolarity[i]) onesMask |= (1 << mw);
        }
        const tgt = mapW(wires[wires.length - 1]);
        const allQubits = ctrls.concat([tgt]);
        if (info.kind === "mcx") {
          ops.push({
            kind: "mcx",
            ctrls,
            tgt,
            allQubits,
            onesMask,
            ctrlValMask: info.ctrlMask,
            qubits: allQubits,
            condition: cond,
            col: topLevel ? col : -1,
            wire: topLevel ? wire : -1
          });
        } else {
          const customVars = { ...globalVars, ...paramScope };
          const pObj = (gateOptions && gateOptions.params) || {};
          const rawLam = pObj.lambda !== undefined ? pObj.lambda : (Array.isArray(pObj) ? pObj[0] : 0);
          const lamStr = typeof rawLam === "string" ? substituteParamsInExpr(rawLam, paramScope) : rawLam;
          const lam = evalMathString(lamStr ?? 0, customVars);
          ops.push({
            kind: "cu2x2",
            ctrls,
            tgt,
            allQubits,
            onesMask,
            ctrlValMask: info.ctrlMask,
            qubits: allQubits,
            mat: new Float64Array([1, 0, 0, 0, 0, 0, Math.cos(lam), Math.sin(lam)]),
            condition: cond,
            col: topLevel ? col : -1,
            wire: topLevel ? wire : -1
          });
        }
        return;
      }

      // Custom matrix-defined gate (registered via registerGate(name, { matrix, params }))
      if (customDef.matrix && Array.isArray(customDef.matrix) && customDef.matrix.length && (!customDef.gates || !customDef.gates.length)) {
        const customVars = { ...globalVars, ...paramScope };
        const pObj = (gateOptions && gateOptions.params) || {};
        if (Array.isArray(customDef.params)) {
          for (let i = 0; i < customDef.params.length; i++) {
            const pName = customDef.params[i];
            const raw = Array.isArray(pObj) ? pObj[i] : pObj[pName];
            if (raw !== undefined) {
              customVars[pName] = evalMathString(typeof raw === "string" ? substituteParamsInExpr(raw, paramScope) : raw, customVars);
            }
          }
        }
        const evaledMatrix = customDef.matrix.map((row) =>
          row.map((cell) => (typeof cell === "string" ? evalMathString(cell, customVars) : cell))
        );
        const flatMSB = matrix2DToFlat(evaledMatrix);
        const mapW = (w) => {
          if (!Number.isInteger(w) || w < 0 || w >= numQubits) {
            throw new ValidationError(`Invalid qubit index ${w} for "${gateName}" in ${numQubits}-qubit circuit.`);
          }
          return reverseBitOrder ? (numQubits - 1) - w : w;
        };
        const mq = wires.map(mapW);
        const expectedQ = Math.round(Math.log2(evaledMatrix.length));
        if (mq.length !== expectedQ) {
          throw new ValidationError(`Gate "${gateName}" expects ${expectedQ} qubit(s), got ${mq.length}.`);
        }
        if (expectedQ === 1) {
          ops.push({
            kind: "u2x2",
            q: mq[0],
            qubits: [mq[0]],
            mat: flatMSB,
            condition: cond,
            col: topLevel ? col : -1,
            wire: topLevel ? wire : -1
          });
        } else {
          ops.push({
            kind: "matn",
            qubits: mq.slice(0).reverse(),
            mat: flatMSB,
            condition: cond,
            col: topLevel ? col : -1,
            wire: topLevel ? wire : -1
          });
        }
        return;
      }

      // Expand custom gate circuit inline
      const subGates = customDef.gates || [];
      const subNumQubits = customDef.numQubits || subGates.length;
      const subCols = subGates.length && subGates[0] ? subGates[0].length : 0;
      const subParamNames = customDef.params || [];
      const subScope = { ...paramScope };
      const parentParams = (gateOptions && gateOptions.params) || {};
      for (const pName of subParamNames) {
        if (parentParams[pName] !== undefined) {
          subScope[pName] = typeof parentParams[pName] === "string"
            ? substituteParamsInExpr(parentParams[pName], paramScope)
            : parentParams[pName];
        }
      }

      for (let sc = 0; sc < subCols; sc++) {
        for (let sw = 0; sw < subNumQubits; sw++) {
          const sg = subGates[sw][sc];
          if (!sg || sg.connector !== 0) continue;
          const sgWires = [];
          for (let ww = 0; ww < subNumQubits; ww++) {
            const cell = subGates[ww][sc];
            if (cell && cell.id === sg.id) {
              sgWires[cell.connector] = wires[ww];
            }
          }
          const mergedOpts = { ...(sg.options || {}) };
          if (sg.options && sg.options.params) {
            const resolvedParams = {};
            for (const [k, v] of Object.entries(sg.options.params)) {
              resolvedParams[k] = typeof v === "string" ? substituteParamsInExpr(v, subScope) : v;
            }
            mergedOpts.params = resolvedParams;
          }
          if (cond) mergedOpts.condition = cond;
          emitGate(sg.name, sgWires, mergedOpts, col, wire, false, subScope);
        }
      }
      return;
    }

    const gateDef = basicGates[gateName];
    if (!gateDef) {
      throw new UnsupportedOperationError(`Unknown gate "${gateName}".`);
    }

    const op = evalGateToIR(gateName, gateDef, wires, gateOptions, { ...globalVars, ...paramScope }, reverseBitOrder, numQubits);
    op.gateName = gateName;
    op.rawWires = wires.slice(0);
    op.condition = cond;
    op.col = topLevel ? col : -1;
    op.wire = topLevel ? wire : -1;

    if (op.kind === "measure") {
      op.doReset = !!options.strictMode || !!circuit.measureResetsQubit ||
        (topLevel && hasNonMeasureAfter[col * numQubits + wire]);
    }
    ops.push(op);
  }

  for (let col = 0; col < numCols; col++) {
    for (let wire = 0; wire < numQubits; wire++) {
      const cell = circuit.gates[wire][col];
      if (!cell || cell.connector !== 0) continue;
      const wires = [];
      const id = cell.id;
      for (let w = 0; w < numQubits; w++) {
        const c = circuit.gates[w][col];
        if (c && c.id === id) {
          wires[c.connector] = w;
        }
      }
      emitGate(cell.name, wires, cell.options || {}, col, wire, true, {});
    }
  }

  return ops;
}

function computeHasNonMeasureAfter(gates, numQubits, numCols) {
  const table = new Uint8Array(numCols * numQubits);
  let seenNonMeasure = false;
  for (let col = numCols - 1; col >= 0; col--) {
    for (let row = numQubits - 1; row >= 0; row--) {
      table[col * numQubits + row] = seenNonMeasure ? 1 : 0;
      const g = gates[row][col];
      if (g && g.name !== "measure") {
        seenNonMeasure = true;
      }
    }
  }
  return table;
}
