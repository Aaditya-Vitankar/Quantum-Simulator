/**
 * JSON, Generator, Quirk, IonQ, Qobj, and SVG exporters matching QConvert / QuantumCircuit (v0.9.252).
 * Zero external runtime dependencies and strict-mode safe.
 */

import { evalMathString, isComplexValue, toComplex } from "../math/safe-expr.js";
import { roundFloat } from "../math/complex-matrix.js";
import { parseAndFormatExpr, deepMerge, qubitLetter } from "./expr-format.js";
import { exportToQASM } from "./code-exporters.js";

function evalGlobalParams(circuit) {
  const globalParams = JSON.parse(JSON.stringify(circuit.options?.params || {}));
  for (const key of Object.keys(globalParams)) {
    globalParams[key] = evalMathString(globalParams[key]);
  }
  return globalParams;
}

/**
 * IonQ JSON circuit exporter matching QuantumCircuit.exportToIonq.
 */
export function exportToIonq(circuit, _options = {}, _circuitReplacement) {
  const globalParams = evalGlobalParams(circuit);
  const Proto = Object.getPrototypeOf(circuit);
  const cloned = new Proto.constructor();
  cloned.load(circuit.save(true));

  const ionqCircuit = {
    qubits: cloned.numQubits,
    circuit: []
  };

  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      const gateDef = cloned.getGateDef(gate.name);
      const ionqInfo = gateDef?.exportInfo?.ionq;
      if (ionqInfo && (ionqInfo.name || ionqInfo.names)) {
        const ionqGate = {
          gate: ionqInfo.name || ionqInfo.names[0]
        };
        if (gateDef.params?.length) {
          ionqGate[ionqInfo.paramsKey] = gateDef.params.map((paramName) => {
            let val = evalMathString(gate.options.params[paramName], globalParams);
            if (typeof val === "object") val = val.re;
            if (ionqInfo.paramsKey !== "rotation") {
              val = val / (2 * Math.PI);
            }
            return val;
          });
        }
        ionqCircuit.circuit.push(ionqGate);
      } else {
        ionqCircuit.circuit.push({
          gate: `Export gate "${gate.name}" to IONQ not supported yet. Comming soon.`
        });
      }
    }
  }

  return ionqCircuit;
}

/**
 * Quirk JSON exporter matching QuantumCircuit.exportQuirk.
 */
export function exportQuirk(circuit) {
  const Proto = Object.getPrototypeOf(circuit);
  const cloned = new Proto.constructor();
  cloned.load(circuit.save(true));

  const quirk = { cols: [], gates: [] };
  const numQubits = cloned.numQubits;
  const emptyColumn = Array.from({ length: numQubits }, () => 1);
  const numCols = cloned.numCols();
  for (let column = 0; column < numCols; column++) {
    quirk.cols.push([...emptyColumn]);
  }

  const globalParams = evalGlobalParams(cloned);
  let quirkCol = 0;
  const processedGateIds = new Set();

  for (let column = 0; column < numCols; column++) {
    let columnGotControl = false;
    let definedGate = false;
    let quirkName = "";
    let ignoreSubsequent = false;
    let firstGateInColumn = true;

    for (let wire = 0; wire < numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate) continue;

      const gateDef = cloned.basicGates[gate.name];
      const quirkInfo = gateDef?.exportInfo?.quirk || {};
      if (!processedGateIds.has(gate.id)) {
        processedGateIds.add(gate.id);
        ignoreSubsequent = false;

        if (quirkInfo.name) {
          definedGate = false;
          quirkName = quirkInfo.name;
        } else {
          definedGate = true;
          quirkName = `~${gate.name}`;
          if (gateDef?.params?.length && gate.options?.params) {
            for (const param of gateDef.params) {
              const rawVal = evalMathString(gate.options.params[param], globalParams);
              const angle = roundFloat(typeof rawVal === "object" ? rawVal.re : rawVal, 7);
              quirkName += `_${angle}`;
            }
          }

          const minWire = Math.min(...gate.wires);
          const maxWire = Math.max(...gate.wires);
          const targetWires = gate.wires.map((tw) => {
            const wIndex = tw - minWire;
            quirkName += `_${wIndex}`;
            return wIndex;
          });

          if (!quirk.gates.find((gt) => gt.id === quirkName)) {
            const rawMatrix = cloned.getRawGate(gateDef, gate.options);
            const gateMatrix = cloned.transformMatrix(maxWire - minWire + 1, rawMatrix, targetWires);
            const matrixStr = "{" + gateMatrix.map((row) =>
              "{" + row.map((cell) => {
                if (typeof cell === "number") return String(cell);
                return toComplex(cell).toString();
              }).join(",") + "}"
            ).join(",") + "}";

            quirk.gates.push({ id: quirkName, matrix: matrixStr });
          }
        }

        if (!firstGateInColumn && !columnGotControl) {
          columnGotControl = !!quirkInfo.controlQubits;
        }
        if (columnGotControl) {
          quirk.cols.splice(quirkCol + 1, 0, [...emptyColumn]);
          quirkCol++;
        } else {
          columnGotControl = !!quirkInfo.controlQubits;
        }
        firstGateInColumn = false;
      }

      if (!ignoreSubsequent) {
        quirk.cols[quirkCol][wire] = (gate.connector < (quirkInfo.controlQubits || 0)) ? "•" : quirkName;
      }
      ignoreSubsequent = definedGate;
    }
    quirkCol++;
  }

  return quirk;
}

/**
 * Qobj exporter matching QuantumCircuit.exportToQobj.
 */
export function exportToQobj(circuit, options = {}, circuitReplacement) {
  const circuitName = options.circuitName || "";
  const experimentName = options.experimentName || "";
  const numShots = options.numShots || 1;
  const globalParams = evalGlobalParams(circuit);

  const Proto = Object.getPrototypeOf(circuit);
  const cloned = new Proto.constructor();
  cloned.load(circuit.save(true));

  const mathToStringHandler = (node, opts) => {
    if (node.isSymbolNode) {
      let nodeName = node.name;
      if (opts?.replaceVars && opts.replaceVars[nodeName] !== undefined) {
        nodeName = opts.replaceVars[nodeName];
        if (circuit.params.includes(nodeName)) return `(${globalParams[nodeName]})`;
        return `(${nodeName})`;
      }
      if (circuit.params.includes(node.name)) return String(globalParams[node.name]);
    }
    return undefined;
  };

  const id = circuit.randomString();
  const parentQobj = {
    qobj_id: `qobj_${id}`,
    type: "QASM",
    schema_version: "1.0",
    experiments: [],
    header: { description: circuitName },
    config: { shots: numShots, memory_slots: 0 }
  };
  const qobj = {
    header: {
      memory_slots: 0,
      n_qubits: 0,
      qreg_sizes: [],
      qubit_labels: [],
      creg_sizes: [],
      clbit_labels: [],
      name: "circuit0"
    },
    config: { n_qubits: 0, memory_slots: 0 },
    instructions: []
  };

  const cregNames = Object.keys(cloned.cregs);
  if (!circuitReplacement) {
    if (experimentName) qobj.header.description = experimentName;
    for (const cregName of cregNames) {
      const cregLength = cloned.cregs[cregName].length;
      parentQobj.config.memory_slots += cregLength;
      qobj.header.creg_sizes.push([cregName, cregLength]);
      for (let i = 0; i < cregLength; i++) {
        qobj.header.clbit_labels.push([cregName, i]);
      }
    }
    qobj.header.memory_slots = parentQobj.config.memory_slots;
    qobj.header.n_qubits = cloned.numQubits;
    qobj.config.memory_slots = parentQobj.config.memory_slots;
    qobj.config.n_qubits = cloned.numQubits;
    qobj.header.qreg_sizes.push(["q", cloned.numQubits]);
  }

  let registerSlots = parentQobj.config.memory_slots;
  const numCols = cloned.numCols();

  for (let column = 0; column < numCols; column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (column === 0) qobj.header.qubit_labels.push(["q", wire]);
      if (!gate || gate.connector !== 0) continue;

      const gateDef = cloned.getGateDef(gate.name);
      const qInfo = gateDef?.exportInfo?.qasm;
      let expanded = false;

      if (qInfo?.replacement) {
        expanded = true;
        for (const rep of qInfo.replacement) {
          const repCirc = new Proto.constructor();
          repCirc.cregs = JSON.parse(JSON.stringify(circuit.cregs));
          const repParams = { ...(rep.params || {}) };
          if (gate.options?.params) {
            for (const pk of Object.keys(gate.options.params)) {
              if (Object.hasOwn(repParams, pk)) repParams[pk] = gate.options.params[pk];
            }
          }
          repCirc.addGate(rep.name, column, gate.wires, { params: repParams, condition: gate.options?.condition || {} });
          qobj.instructions = qobj.instructions.concat(exportToQobj(repCirc, { circuitName: "", experimentName: "", numShots: "" }, true));
        }
      } else if (qInfo?.equivalent) {
        expanded = true;
        for (const eq of qInfo.equivalent) {
          const eqCirc = new Proto.constructor();
          eqCirc.cregs = JSON.parse(JSON.stringify(circuit.cregs));
          const gateWires = eq.wires.length > 1 ? gate.wires : gate.wires[eq.wires[0]];
          const eqParams = {};
          if (eq.params) {
            const gateParams = {};
            if (gate.options?.params) {
              for (const [gpk, gpv] of Object.entries(gate.options.params)) {
                gateParams[gpk] = parseAndFormatExpr(gpv, { handler: mathToStringHandler });
              }
            }
            for (const [epk, epv] of Object.entries(eq.params)) {
              eqParams[epk] = parseAndFormatExpr(epv, { handler: mathToStringHandler, replaceVars: gateParams });
            }
          }
          eqCirc.addGate(eq.name, column, gateWires, { params: eqParams, condition: gate.options?.condition || {} });
          qobj.instructions = qobj.instructions.concat(exportToQobj(eqCirc, { circuitName: "", experimentName: "", numShots: "" }, true));
        }
      }

      if (expanded) continue;

      const gateName = gate.name === "id" ? "iden" : gate.name;
      const gateParams = gate.options?.params || {};
      if (!cloned.basicGates[gate.name]) continue;

      const qobjInstruction = { name: gateName, qubits: gate.wires };
      if (gate.options?.condition?.creg) {
        const cregName = gate.options.condition.creg;
        const cregSize = cloned.cregs[cregName].length;
        let shift = 0;
        const idx = cregNames.indexOf(cregName);
        for (let i = 0; i < idx; i++) shift += cloned.cregs[cregNames[i]].length;

        const value = (gate.options.condition.value % Math.pow(2, cregSize)) * Math.pow(2, shift);
        let maskVal = 0;
        if (shift > 0) {
          let exp = Math.pow(2, shift);
          for (let b = 0; b < cregSize; b++) {
            maskVal += exp;
            exp *= 2;
          }
        } else {
          maskVal = Math.pow(2, cregSize) - 1;
        }
        qobj.instructions.push({
          name: "bfunc",
          register: registerSlots,
          relation: "==",
          mask: `0x${maskVal.toString(16).toUpperCase()}`,
          val: `0x${value.toString(16).toUpperCase()}`
        });
        qobjInstruction.conditional = registerSlots;
        registerSlots++;
      }

      if (gateName === "measure" && gate.options?.creg) {
        let prevLen = 0;
        const idx = cregNames.indexOf(gate.options.creg.name);
        for (let i = 0; i < idx; i++) prevLen += cloned.cregs[cregNames[i]].length;
        const cregBit = prevLen + gate.options.creg.bit;
        qobjInstruction.memory = [cregBit];
        qobjInstruction.register = [cregBit];
      }

      const targetDef = cloned.basicGates[gateName] || cloned.basicGates[gate.name] || cloned.customGates[gateName];
      const paramDef = targetDef?.params || [];
      if (paramDef.length) {
        qobjInstruction.params = [];
        for (const pName of paramDef) {
          if (gateParams[pName] !== undefined) {
            const v = evalMathString(gateParams[pName], globalParams);
            qobjInstruction.params.push(isComplexValue(v) ? { re: v.re, im: v.im } : v);
          }
        }
      }

      qobj.instructions.push(qobjInstruction);
    }
  }

  if (circuitReplacement) return qobj.instructions;
  if (qobj.instructions.length) parentQobj.experiments.push(qobj);
  return parentQobj;
}

/**
 * Circuit Generator dataset exporter (powered by our internal statevector simulator).
 */
export function exportToGenerator(circuit, options = {}) {
  const qasm = exportToQASM(circuit, { comment: null, decompose: false, compatibilityMode: true }, null, false);
  const usedGates = circuit.usedGates({ noCustomGates: true, unitariesOnly: true });
  const couplingMap = circuit.getCouplingMap({ unitariesOnly: true });

  const output = {
    source: { circuit: { qasm } },
    problem: [],
    type: "circuit",
    settings: {
      allowed_gates: usedGates.join(","),
      coupling_map: couplingMap
    }
  };

  const Proto = Object.getPrototypeOf(circuit);
  const cloned = new Proto.constructor();
  cloned.load(circuit.save(true));

  if (options.fromMatrix) {
    const matrix = cloned.circuitMatrix();
    const unitary = [];
    for (const row of matrix) {
      for (const value of row) {
        if (typeof value === "object") unitary.push([value.re, value.im]);
        else unitary.push(value);
      }
    }
    output.problem.push({ unitary });
    return output;
  }

  if (!options.noVectors) {
    if (options.basisInputVectors) {
      const vectorLen = Math.pow(2, circuit.numQubits);
      const numSamples = options.numSamples || vectorLen;
      const initialVector = Array.from({ length: vectorLen }, () => ({ re: 0, im: 0 }));

      for (let i = 0; i < numSamples; i++) {
        initialVector[i] = { re: 1, im: 0 };
        const input = initialVector.map((el) => [el.re, el.im]);
        cloned.run(null, { initialState: initialVector });
        const out = cloned.stateAsArray().map((s) => [s.amplitude.re, s.amplitude.im]);
        output.problem.push({ input, output: out });
        initialVector[i] = { re: 0, im: 0 };
      }
    } else {
      const stateCircuit = new Proto.constructor();
      const numSamples = options.numSamples ||
        (circuit.numQubits < 3 ? 8 : (circuit.numQubits < 5 ? ((1 << circuit.numQubits) + 1) : (circuit.numQubits < 9 ? (circuit.numQubits * 4) : circuit.numQubits)));

      for (let i = 0; i < numSamples + 1; i++) {
        let initialVector;
        let input;
        if (i > 0) {
          stateCircuit.randomCircuit(circuit.numQubits, 20, {
            useGates: options.useGates || ["u3", "cx"],
            noClassicControl: true,
            noMeasure: true,
            noReset: true
          });
          stateCircuit.run();
          input = stateCircuit.stateAsArray().map((s) => [s.amplitude.re, s.amplitude.im]);
          initialVector = stateCircuit.getStatevectorView();
        } else {
          cloned.initState();
          input = cloned.stateAsArray().map((s) => [s.amplitude.re, s.amplitude.im]);
          initialVector = new Float64Array(cloned.getStatevectorView());
        }
        cloned.run(null, { initialState: initialVector });
        const out = cloned.stateAsArray().map((s) => [s.amplitude.re, s.amplitude.im]);
        output.problem.push({ input, output: out });
      }
    }
  }

  return output;
}

export function getDefaultSVGThemes() {
  const defaultLightBgColor = "white";
  const defaultLightFgColor = "black";
  const defaultLightSelectionColor = "#2185d0";
  const defaultLightMutedFgColor = "gray";
  const defaultDarkBgColor = "#1b1c1d";
  const defaultDarkFgColor = "#d4d4d4";
  const defaultDarkSelectionColor = "#2185d0";
  const defaultDarkMutedFgColor = "gray";

  const sharedDims = {
    cellWidth: 40,
    cellHeight: 40,
    hSpacing: 28,
    vSpacing: 34,
    gateCornerRadius: 0,
    blackboxPaddingX: 2,
    blackboxPaddingY: 2,
    blackboxCornerRadius: 0,
    cArrowSize: 10,
    wireLength: 1,
    wireTextHeight: 8,
    wireTextDown: 16,
    wireMargin: 20,
    wireLabelWidth: 40,
    dotRadius: 5,
    paramTextHeight: 6,
    selectionPaddingX: 4,
    selectionPaddingY: 4
  };
  const sharedLight = {
    blackboxLineColor: defaultLightFgColor,
    blackboxSelectedLineColor: defaultLightFgColor,
    wireColor: defaultLightFgColor,
    wireInvertedColor: defaultLightBgColor,
    gateLineColor: defaultLightFgColor,
    gateSelectedLineColor: defaultLightFgColor,
    gateGalleryLineColor: defaultLightMutedFgColor,
    gateBgColor: defaultLightBgColor,
    gateFgColor: defaultLightFgColor,
    cWireColor: defaultLightMutedFgColor,
    cWireSelectedColor: defaultLightMutedFgColor,
    hWireColor: defaultLightFgColor,
    edWireColor: defaultLightFgColor,
    selectionLineColor: defaultLightSelectionColor
  };
  const sharedDark = {
    blackboxLineColor: defaultDarkFgColor,
    blackboxSelectedLineColor: defaultDarkFgColor,
    wireColor: defaultDarkFgColor,
    wireInvertedColor: defaultDarkBgColor,
    gateLineColor: defaultDarkFgColor,
    gateSelectedLineColor: defaultDarkFgColor,
    gateGalleryLineColor: defaultDarkMutedFgColor,
    gateBgColor: defaultDarkBgColor,
    gateFgColor: defaultDarkFgColor,
    cWireColor: defaultDarkMutedFgColor,
    cWireSelectedColor: defaultDarkMutedFgColor,
    hWireColor: defaultDarkFgColor,
    edWireColor: defaultDarkFgColor,
    selectionLineColor: defaultDarkSelectionColor
  };

  return {
    default: {
      displayName: "Default theme (mono)",
      dimensions: { ...sharedDims },
      lightColors: { ...sharedLight },
      darkColors: { ...sharedDark }
    },
    color1: {
      displayName: "Default theme (color)",
      dimensions: { ...sharedDims },
      lightColors: { ...sharedLight },
      darkColors: { ...sharedDark },
      gateColors: {
        id: { gateBgColor: "#0288D1", gateFgColor: "#ffffff" },
        x: { gateBgColor: "#0288D1", gateFgColor: "#ffffff" },
        y: { gateBgColor: "#0288D1", gateFgColor: "#ffffff" },
        z: { gateBgColor: "#0288D1", gateFgColor: "#ffffff" },
        h: { gateBgColor: "#0288D1", gateFgColor: "#ffffff" },
        srn: { gateBgColor: "#0288D1", gateFgColor: "#ffffff" },
        srndg: { gateBgColor: "#0288D1", gateFgColor: "#ffffff" },
        s: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        t: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        sdg: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        tdg: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        r2: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        r4: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        r8: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        rx: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        ry: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        rz: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        u1: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        u2: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        u3: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        gpi: { gateBgColor: "#FFC107", gateFgColor: "#000000" },
        gpi2: { gateBgColor: "#FFC107", gateFgColor: "#000000" },
        vz: { gateBgColor: "#FFC107", gateFgColor: "#000000" },
        cx: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        swap: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        srswap: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        iswap: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        xx: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        yy: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        zz: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        xy: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        ms: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        cu1: { gateBgColor: "#E91E63", gateFgColor: "#ffffff" },
        cu2: { gateBgColor: "#E91E63", gateFgColor: "#ffffff" },
        cu3: { gateBgColor: "#E91E63", gateFgColor: "#ffffff" },
        reset: { gateBgColor: "#263238", gateFgColor: "#ffffff" },
        measure: { gateBgColor: "#263238", gateFgColor: "#ffffff" }
      }
    }
  };
}

export function getValidSVGTheme(theme = {}) {
  const defaultTheme = getDefaultSVGThemes().default;
  const valid = { ...defaultTheme };
  if (theme.displayName) valid.displayName = theme.displayName;
  if (theme.dimensions) valid.dimensions = deepMerge(valid.dimensions, theme.dimensions);
  if (theme.lightColors) valid.lightColors = deepMerge(valid.lightColors, theme.lightColors);
  if (theme.darkColors) valid.darkColors = deepMerge(valid.darkColors, theme.darkColors);
  if (theme.gateColors) valid.gateColors = deepMerge(valid.gateColors || {}, theme.gateColors);
  return valid;
}

/**
 * SVG circuit & palette exporter matching QuantumCircuit.exportToSVG.
 */
export function exportToSVG(circuit, options = { embedded: false, drawBlochSpheres: false }, darkMode, themeName, customThemes) {
  let opts = { ...(options || {}) };
  opts.embedded = opts.embedded || false;
  opts.drawBlochSpheres = opts.drawBlochSpheres || false;
  if (opts.drawHybrid === undefined) opts.drawHybrid = !!circuit.options?.hybrid;
  if (opts.drawEncoderDecoder === undefined) opts.drawEncoderDecoder = !!circuit.options?.encoderDecoder;

  const gallery = opts.gateGallery || opts.gateGalleryRaw || opts.customGateGallery;

  const themes = getDefaultSVGThemes();
  if (customThemes) {
    for (const customThemeName of Object.keys(customThemes)) {
      themes[customThemeName] = customThemes[customThemeName];
    }
  }
  const selectedTheme = getValidSVGTheme((themeName && themes[themeName]) ? themes[themeName] : themes.default);
  opts = deepMerge(opts, selectedTheme.dimensions);
  opts = deepMerge(opts, selectedTheme[darkMode ? "darkColors" : "lightColors"]);
  opts.gateColors = selectedTheme.gateColors || {};

  const numRows = circuit.numQubits;
  const numCols = circuit.numCols();
  const numCregs = circuit.cregCount();
  let columnOffset = 0;
  let paddingTop = 0;
  let totalCols = numCols + (opts.drawBlochSpheres ? 1 : 0);
  let totalWireCols = totalCols;
  if (opts.drawHybrid) totalCols += 2;
  if (opts.drawEncoderDecoder) {
    columnOffset = 1;
    totalCols += 2;
    totalWireCols += 1;
    paddingTop = opts.cellHeight + opts.vSpacing;
  }

  const getCellX = (col) => opts.wireLabelWidth + ((opts.cellWidth + opts.hSpacing) * col) + opts.hSpacing;
  const getCellY = (wire) => ((opts.cellHeight + opts.vSpacing) * wire) + opts.vSpacing + paddingTop;
  const getGateBgColor = (gn) => opts.gateColors?.[gn]?.gateBgColor || opts.gateBgColor;
  const getGateFgColor = (gn) => opts.gateColors?.[gn]?.gateFgColor || opts.gateFgColor;
  const totalWidth = getCellX(totalCols);
  const totalWireWidth = getCellX(totalWireCols);
  const totalHeight = ((opts.cellHeight + opts.vSpacing) * (numRows + numCregs + (opts.drawHybrid ? 1 : 0))) + opts.vSpacing + paddingTop;
  const hybridWireY = ((opts.cellHeight + opts.vSpacing) * (numRows + numCregs)) + opts.vSpacing + (opts.cellHeight / 2) + paddingTop;

  const cregKeys = Object.keys(circuit.cregs);
  const getCregIndex = (name) => {
    const idx = cregKeys.indexOf(name);
    return idx >= 0 ? idx : cregKeys.length;
  };
  const polarToCartesian = (cx, cy, r, deg) => {
    const rad = (deg - 90) * Math.PI / 180.0;
    return { x: cx + (r * Math.cos(rad)), y: cy + (r * Math.sin(rad)) };
  };
  const describeArc = (x, y, r, startAngle, endAngle) => {
    const start = polarToCartesian(x, y, r, endAngle);
    const end = polarToCartesian(x, y, r, startAngle);
    const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
    return ["M", start.x, start.y, "A", r, r, 0, largeArc, 0, end.x, end.y].join(" ");
  };
  const qWireY = (w) => ((opts.cellHeight + opts.vSpacing) * w) + (opts.vSpacing + (opts.cellHeight / 2)) + paddingTop;
  const qGateY = (w) => ((opts.cellHeight + opts.vSpacing) * w) + opts.vSpacing + paddingTop;
  const cWireY = (cname) => ((opts.cellHeight + opts.vSpacing) * (numRows + getCregIndex(cname))) + (opts.vSpacing + (opts.cellHeight / 2)) + paddingTop;
  const gateCoverSVG = (gx, gy, gw, gh) =>
    `<rect class="qc-gate-cover" x="${gx}" y="${gy}" width="${gw}" height="${gh}" stroke="none" fill="transparent" stroke-width="0" />`;

  const gateBoxSVG = (gx, gy, gn, label, sel, cov) => {
    const x = gx + 0.5, y = gy + 0.5, w = opts.cellWidth - 1, h = opts.cellHeight - 1;
    const stroke = gallery ? opts.gateGalleryLineColor : (sel ? opts.gateSelectedLineColor : opts.gateLineColor);
    const rx = opts.gateCornerRadius ? ` rx="${opts.gateCornerRadius}"` : "";
    let s = `<rect class="qc-gate-box" x="${x}" y="${y}" width="${w}" height="${h}" stroke="${stroke}" fill="${getGateBgColor(gn)}" stroke-width="1"${rx} />`;
    if (label) s += `<text class="qc-gate-label" x="${x + w / 2}" y="${y + h / 2}" dominant-baseline="middle" text-anchor="middle" fill="${getGateFgColor(gn)}">${label}</text>`;
    if (cov) s += gateCoverSVG(x, y, w, h);
    return s;
  };
  const gateBarrierSVG = (gx, gy, _gn, sel, cov) => {
    const gw = opts.cellWidth, gh = opts.cellHeight + opts.vSpacing;
    const lx = gx + gw / 2, top = gy - opts.vSpacing / 2;
    let s = `<line class="qc-gate-barrier-line" x1="${lx}" y1="${top}" x2="${lx}" y2="${top + gh}" stroke="${sel ? opts.cWireSelectedColor : opts.cWireColor}" stroke-width="1" stroke-dasharray="5,5" />`;
    if (cov) s += gateCoverSVG(gx, gy, gw, gh);
    return s;
  };
  const gateRectSVG = (gx, gy, gn, label, sel, cov) => {
    const x = gx + 0.5, y = gy + 0.5, w = opts.cellWidth * 2 - 1, h = opts.cellHeight - 1;
    const stroke = gallery ? opts.gateGalleryLineColor : (sel ? opts.gateSelectedLineColor : opts.gateLineColor);
    let s = `<rect class="qc-gate-rect" x="${x}" y="${y}" width="${w}" height="${h}" stroke="${stroke}" fill="${getGateBgColor(gn)}" stroke-width="1" />`;
    if (label) s += `<text class="qc-gate-label" x="${x + w / 2}" y="${y + h / 2}" dominant-baseline="middle" text-anchor="middle" fill="${getGateFgColor(gn)}">${label}</text>`;
    if (cov) s += gateCoverSVG(x, y, w, h);
    return s;
  };
  const gateCircleSVG = (cx, cy, gn, label, sel, cov) => {
    const centerX = cx + opts.cellWidth / 2, centerY = cy + opts.cellHeight / 2;
    const gw = opts.cellWidth * 0.8, gh = opts.cellHeight * 0.8;
    const gx = cx + (opts.cellWidth - gw) / 2, gy = cy + (opts.cellHeight - gh) / 2;
    let s = `<ellipse class="qc-gate-not" cx="${centerX}" cy="${centerY}" rx="${gw / 2}" ry="${gh / 2}" stroke="${sel ? opts.gateSelectedLineColor : opts.gateLineColor}" fill="${getGateBgColor(gn)}" stroke-width="1" />`;
    if (label) s += `<text class="qc-gate-label" x="${gx + gw / 2}" y="${gy + gh / 2}" dominant-baseline="middle" text-anchor="middle" fill="${getGateFgColor(gn)}">${label}</text>`;
    if (cov) s += gateCoverSVG(cx, cy, opts.cellWidth, opts.cellHeight);
    return s;
  };
  const gateNotSVG = (cx, cy, gn, sel, cov) => {
    const centerX = cx + opts.cellWidth / 2, centerY = cy + opts.cellHeight / 2;
    const gw = opts.cellWidth * 0.8, gh = opts.cellHeight * 0.8;
    const gx = cx + (opts.cellWidth - gw) / 2, gy = cy + (opts.cellHeight - gh) / 2;
    let s = `<ellipse class="qc-gate-not" cx="${centerX}" cy="${centerY}" rx="${gw / 2}" ry="${gh / 2}" stroke="${sel ? opts.gateSelectedLineColor : opts.gateLineColor}" fill="${getGateBgColor(gn)}" stroke-width="1" />`;
    s += `<line class="qc-gate-not-line" x1="${centerX}" x2="${centerX}" y1="${gy}" y2="${gy + gh}" stroke="${getGateFgColor(gn)}" stroke-width="1" />`;
    s += `<line class="qc-gate-not-line" x1="${gx}" x2="${gx + gw}" y1="${centerY}" y2="${centerY}" stroke="${getGateFgColor(gn)}" stroke-width="1" />`;
    if (cov) s += gateCoverSVG(cx, cy, opts.cellWidth, opts.cellHeight);
    return s;
  };
  const gateGaugeSVG = (gx, gy, gn, sel, cov) => {
    const x = gx + 0.5, y = gy + 0.5, w = opts.cellWidth - 1, h = opts.cellHeight - 1;
    const centerX = x + w / 2, centerY = y + h / 2, md = h / 5;
    const stroke = gallery ? opts.gateGalleryLineColor : (sel ? opts.gateSelectedLineColor : opts.gateLineColor);
    const rx = opts.gateCornerRadius ? ` rx="${opts.gateCornerRadius}"` : "";
    let s = `<rect class="qc-gate-box" x="${x}" y="${y}" width="${w}" height="${h}" stroke="${stroke}" fill="${getGateBgColor(gn)}" stroke-width="1"${rx} />`;
    s += `<path class="gc-gate-gauge-arc" d="${describeArc(centerX, centerY + md, w / 2.3, 300, 60)}" stroke="${getGateFgColor(gn)}" fill="none" stroke-width="1" />`;
    s += `<line class="qc-gate-gauge-scale" x1="${centerX}" x2="${x + w - md}" y1="${centerY + md}" y2="${y + md}" stroke="${getGateFgColor(gn)}" stroke-width="1" />`;
    if (cov) s += gateCoverSVG(x, y, w, h);
    return s;
  };
  const gateXSVG = (cx, cy, _gn, sel, cov) => {
    const gw = opts.cellWidth * 0.4, gh = opts.cellHeight * 0.4;
    const gx = cx + (opts.cellWidth - gw) / 2, gy = cy + (opts.cellHeight - gh) / 2;
    const stroke = sel ? opts.gateSelectedLineColor : opts.gateLineColor;
    let s = `<line class="qc-gate-x" x1="${gx}" x2="${gx + gw}" y1="${gy}" y2="${gy + gh}" stroke="${stroke}" stroke-width="1" />`;
    s += `<line class="qc-gate-x" x1="${gx}" x2="${gx + gw}" y1="${gy + gh}" y2="${gy}" stroke="${stroke}" stroke-width="1" />`;
    if (cov) s += gateCoverSVG(cx, cy, opts.cellWidth, opts.cellHeight);
    return s;
  };
  const gateDotSVG = (cx, cy, _gn, _sel, cov) => {
    const s = `<circle class="qc-gate-dot" cx="${cx + opts.cellWidth / 2}" cy="${cy + opts.cellHeight / 2}" r="${opts.dotRadius}" stroke="${opts.wireColor}" fill="${opts.wireColor}" stroke-width="1" />`;
    return cov ? s + gateCoverSVG(cx, cy, opts.cellWidth, opts.cellHeight) : s;
  };
  const gateInvertedDotSVG = (cx, cy, _gn, _sel, cov) => {
    const s = `<circle class="qc-gate-ndot" cx="${cx + opts.cellWidth / 2}" cy="${cy + opts.cellHeight / 2}" r="${opts.dotRadius}" stroke="${opts.wireColor}" fill="${opts.wireInvertedColor}" stroke-width="1" />`;
    return cov ? s + gateCoverSVG(cx, cy, opts.cellWidth, opts.cellHeight) : s;
  };

  const gateSVG = (gx, gy, gn, label, conn, drawBox, sel, cov) => {
    let res = (conn !== "box" && drawBox) ? gateBoxSVG(gx, gy, gn, "", sel, cov) : "";
    switch (conn) {
      case "box": res += gateBoxSVG(gx, gy, gn, label, sel, cov); break;
      case "rect": res += gateRectSVG(gx, gy, gn, label, sel, cov); break;
      case "circle": res += gateCircleSVG(gx, gy, gn, label, sel, cov); break;
      case "not": res += gateNotSVG(gx, gy, gn, sel, cov); break;
      case "x": res += gateXSVG(gx, gy, gn, sel, cov); break;
      case "dot": res += gateDotSVG(gx, gy, gn, sel, cov); break;
      case "ndot": res += gateInvertedDotSVG(gx, gy, gn, sel, cov); break;
      case "gauge": res += gateGaugeSVG(gx, gy, gn, sel, cov); break;
      case "barrier": res += gateBarrierSVG(gx, gy, gn, sel, cov); break;
    }
    return res;
  };

  const escapeHtml = (str) => String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

  const xmlProlog = '<?xml version="1.0"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">';

  if (gallery) {
    const gateList = [];
    if (opts.gateGallery || opts.gateGalleryRaw) {
      const uniq = new Set();
      for (const [gateName, gate] of Object.entries(circuit.basicGates)) {
        const dinfo = JSON.parse(JSON.stringify(gate.drawingInfo || { connectors: ["box"] }));
        if (!dinfo.connectors) continue;
        const gateLabel = dinfo.label || gateName;
        let connector = dinfo.connectors[dinfo.connectors.length - 1] || "box";
        if (opts.gateGallery && (connector === "x" || connector === "dot")) connector = "box";
        const uniqStr = `${gateLabel}|${connector}`;
        if (!uniq.has(uniqStr) && gateName !== "ccx") {
          uniq.add(uniqStr);
          let itemSvg = opts.embedded ? "" : xmlProlog;
          itemSvg += `<svg class="qc-gate-gallery-item" data-gate="${escapeHtml(gateName)}" data-content="${escapeHtml(gate.description || "")}" width="${opts.cellWidth}" height="${opts.cellHeight}" version="1.1" xmlns="http://www.w3.org/2000/svg">`;
          itemSvg += `<title>${gate.description || gateName}</title>`;
          itemSvg += gateSVG(0, 0, gateName, gateLabel, connector, !!opts.gateGallery, false, true);
          itemSvg += "</svg>";
          gateList.push(opts.gateGallery ? itemSvg : { name: gateName, svg: itemSvg });
        }
      }
      for (const special of ["dot", "ndot"]) {
        let s = opts.embedded ? "" : xmlProlog;
        s += `<svg class="qc-gate-gallery-item" data-gate="${special}" data-content="Control" width="${opts.cellWidth}" height="${opts.cellHeight}" version="1.1" xmlns="http://www.w3.org/2000/svg">`;
        s += gateSVG(0, 0, special, special, special, !!opts.gateGallery, false, true);
        s += "</svg>";
        gateList.push(opts.gateGallery ? s : { name: special, svg: s });
      }
    }
    if (opts.customGateGallery) {
      for (const gateName of Object.keys(circuit.customGates)) {
        let s = opts.embedded ? "" : xmlProlog;
        s += `<svg class="qc-custom-gate-gallery-item" data-gate="${gateName}" width="${opts.cellWidth * 2}" height="${opts.cellHeight}" version="1.1" xmlns="http://www.w3.org/2000/svg">`;
        s += gateSVG(0, 0, gateName, gateName, "rect", false, false, true);
        s += "</svg>";
        gateList.push(s);
      }
    }
    return gateList;
  }

  let svg = opts.embedded ? "" : xmlProlog;
  svg += `<svg class="qc-circuit" width="${totalWidth}" height="${totalHeight}" version="1.1" xmlns="http://www.w3.org/2000/svg">`;

  if (opts.placeholders) {
    for (let col = 0; col <= numCols; col++) {
      for (let w = 0; w <= circuit.numQubits; w++) {
        const gx = getCellX(columnOffset + col) - opts.hSpacing;
        const gy = getCellY(w) - opts.vSpacing;
        const gw = col === numCols ? opts.hSpacing : opts.cellWidth + opts.hSpacing;
        const gh = w === numRows ? opts.vSpacing : opts.cellHeight + opts.vSpacing;
        svg += `<rect class="qc-gate-placeholder" data-row="${w}" data-col="${col}" x="${gx}" y="${gy}" width="${gw}" height="${gh}" stroke="none" fill="transparent" stroke-width="0" />`;
      }
    }
  }

  for (let w = 0; w < numRows; w++) {
    const wireY = qWireY(w);
    const initSymbol = opts.customGate ? qubitLetter(w, numRows) : "0";
    svg += `<text class="qc-wire-init" x="0" y="${wireY}" dominant-baseline="middle" text-anchor="start" fill="${opts.wireColor}">|${initSymbol}&#x27E9;</text>`;
    svg += `<line class="qc-wire" x1="${opts.wireMargin}" x2="${totalWireWidth}" y1="${wireY}" y2="${wireY}" stroke="${opts.wireColor}" stroke-width="${opts.wireWidth}" />`;
    svg += `<text class="qc-wire-label" x="${opts.wireMargin}" y="${wireY - opts.wireTextHeight * 2}" dominant-baseline="hanging" text-anchor="start" font-size="75%" fill="${opts.wireColor}">q${w}</text>`;
  }

  for (const cregName of cregKeys) {
    const wireY = cWireY(cregName);
    svg += `<text class="qc-wire-init" x="0" y="${wireY}" dominant-baseline="middle" text-anchor="start" fill="${opts.cWireColor}">0</text>`;
    svg += `<line class="qc-wire-c" x1="${opts.wireMargin}" x2="${totalWireWidth}" y1="${wireY}" y2="${wireY}" stroke="${opts.cWireColor}" stroke-width="${opts.wireWidth}" />`;
    svg += `<text class="qc-wire-label" x="${opts.wireMargin}" y="${wireY - opts.wireTextHeight * 2}" dominant-baseline="hanging" text-anchor="start" font-size="75%" fill="${opts.cWireColor}">${cregName}</text>`;
  }

  const drawGate = (gate, colIdx) => {
    let dinfo = circuit.basicGates[gate.name]?.drawingInfo || circuit.customGates[gate.name]?.drawingInfo || null;
    let blackbox = false;
    const selected = !!opts.selection?.includes(gate.id);
    if (!dinfo) {
      dinfo = { connectors: [] };
      blackbox = true;
    } else {
      dinfo = { ...dinfo, connectors: [...(dinfo.connectors || [])] };
    }
    while (dinfo.connectors.length < gate.wires.length) dinfo.connectors.push("box");

    const topWire = Math.min(...gate.wires);
    const bottomWire = Math.max(...gate.wires);
    let cLinkTopY = cWireY(bottomWire);
    let gSvg = `<g class="qc-gate-group" data-id="${gate.id}" data-gate="${gate.name}">`;

    if (blackbox) {
      const gx = getCellX(colIdx) - opts.blackboxPaddingX + 0.5;
      const gy = qGateY(topWire) - opts.blackboxPaddingY + 0.5;
      const gw = opts.cellWidth + 2 * opts.blackboxPaddingX - 1;
      const gh = ((qGateY(bottomWire) + opts.cellHeight) - (gy - 0.5)) + opts.blackboxPaddingY - 1;
      cLinkTopY = gy + gh;
      const rx = opts.blackboxCornerRadius ? ` rx="${opts.blackboxCornerRadius}"` : "";
      gSvg += `<text class="qc-blackbox-label" x="${gx + gw / 2}" y="${gy - opts.wireTextHeight - opts.blackboxPaddingY * 2}" dominant-baseline="hanging" text-anchor="middle" font-size="75%" fill="${selected ? opts.blackboxSelectedLineColor : opts.blackboxLineColor}">${dinfo.label || gate.name}</text>`;
      gSvg += `<rect class="qc-gate-blackbox" x="${gx}" y="${gy}" width="${gw}" height="${gh}" stroke="${selected ? opts.blackboxSelectedLineColor : opts.blackboxLineColor}" fill="transparent" stroke-width="1"${rx} />`;
    }

    if (selected) {
      const gx = getCellX(colIdx) - opts.selectionPaddingX;
      const gy = qGateY(topWire) - opts.selectionPaddingY;
      const gw = opts.cellWidth + 2 * opts.selectionPaddingX;
      const gh = ((qGateY(bottomWire) + opts.cellHeight) - gy) + opts.selectionPaddingY;
      cLinkTopY = gy + gh;
      gSvg += `<rect class="qc-gate-selection" x="${gx}" y="${gy}" width="${gw}" height="${gh}" stroke="${opts.selectionLineColor}" fill="transparent" stroke-dasharray="4" stroke-width="1" />`;
    }

    if (topWire !== bottomWire && !blackbox) {
      const linkX = getCellX(colIdx) + opts.cellWidth / 2;
      const ly1 = getCellY(topWire) + opts.cellHeight / 2;
      const ly2 = getCellY(bottomWire) + opts.cellHeight / 2;
      gSvg += `<line class="qc-gate-link" x1="${linkX}" x2="${linkX}" y1="${ly1}" y2="${ly2}" stroke="${selected ? opts.gateSelectedLineColor : opts.wireColor}" stroke-width="1" />`;
    }

    gate.wires.forEach((w, connector) => {
      const cellX = getCellX(colIdx);
      const cellY = getCellY(w);
      const kind = dinfo.connectors[connector];
      const lbl = blackbox ? qubitLetter(connector, numRows) : (dinfo.label || gate.name);
      gSvg += gateSVG(cellX, cellY, gate.name, lbl, kind, false, selected, false);
      if (!blackbox && w === bottomWire) {
        if (kind === "circle" || kind === "not") {
          const gh = opts.cellHeight * 0.8;
          cLinkTopY = cellY + gh + (opts.cellHeight - gh) / 2;
        } else if (kind === "x" || kind === "dot" || kind === "ndot") {
          cLinkTopY = qWireY(bottomWire) + (kind === "x" ? 0 : opts.dotRadius);
        } else {
          cLinkTopY = cellY + opts.cellHeight;
        }
      }
      if (gate.options?.params && w === bottomWire) {
        const entries = Object.values(gate.options.params).map((pv) => {
          let v = pv;
          if (typeof v === "string" && /^[\+\-]?\d*\.?\d+(?:[Ee][\+\-]?\d+)?$/.test(v)) v = parseFloat(v);
          if (typeof v === "number") v = roundFloat(v, 3);
          return String(v);
        });
        let pStr = entries.join(", ");
        if (pStr.length > 26) pStr = `(${entries.length} params)`;
        gSvg += `<text class="qc-gate-params" x="${cellX + opts.cellWidth / 2}" y="${cellY + opts.cellHeight + opts.paramTextHeight}" dominant-baseline="hanging" text-anchor="middle" font-size="75%" fill="${selected ? opts.gateSelectedLineColor : opts.gateLineColor}">${pStr}</text>`;
      }
    });

    if (gate.name === "measure" && gate.options?.creg?.name) {
      const lx = getCellX(colIdx) + opts.cellWidth / 2;
      const ly2 = cWireY(gate.options.creg.name);
      const colr = selected ? opts.cWireSelectedColor : opts.cWireColor;
      gSvg += `<line class="qc-gate-link-c" x1="${lx}" x2="${lx}" y1="${cLinkTopY}" y2="${ly2}" stroke="${colr}" stroke-width="1" />`;
      gSvg += `<line class="qc-gate-link-c" x2="${lx}" x1="${lx - opts.cArrowSize / 2}" y1="${ly2 - opts.cArrowSize}" y2="${ly2}" stroke="${colr}" stroke-width="1" />`;
      gSvg += `<line class="qc-gate-link-c" x2="${lx}" x1="${lx + opts.cArrowSize / 2}" y1="${ly2 - opts.cArrowSize}" y2="${ly2}" stroke="${colr}" stroke-width="1" />`;
      gSvg += `<text class="qc-wire-label" x="${lx}" y="${ly2 + opts.wireTextHeight}" dominant-baseline="hanging" text-anchor="middle" font-size="75%" fill="${colr}">${gate.options.creg.bit}</text>`;
    }

    if (gate.options?.condition?.creg) {
      const lx = getCellX(colIdx) + opts.cellWidth / 2;
      const ly2 = cWireY(gate.options.condition.creg);
      const colr = selected ? opts.cWireSelectedColor : opts.cWireColor;
      gSvg += `<line class="qc-gate-link-c" x1="${lx}" x2="${lx}" y1="${cLinkTopY}" y2="${ly2}" stroke="${colr}" stroke-width="1" />`;
      gSvg += `<circle class="qc-gate-dot-c" cx="${lx}" cy="${ly2}" r="${opts.dotRadius}" stroke="${colr}" fill="${colr}" stroke-width="1" />`;
      gSvg += `<text class="qc-wire-label" x="${lx}" y="${ly2 + opts.wireTextHeight}" dominant-baseline="hanging" text-anchor="middle" font-size="75%" fill="${colr}">== ${gate.options.condition.value}</text>`;
    }

    gSvg += "</g>";
    return gSvg;
  };

  for (let column = 0; column < numCols; column++) {
    for (let wire = 0; wire < numRows; wire++) {
      const gate = circuit.getGateAt(column, wire);
      if (gate && gate.connector === 0) svg += drawGate(gate, columnOffset + column);
    }
  }

  if (opts.placeholders) {
    for (let column = 0; column < numCols; column++) {
      for (let wire = 0; wire < numRows; wire++) {
        const gate = circuit.getGateAt(column, wire);
        if (gate) {
          svg += `<rect class="qc-gate-handle" data-id="${gate.id}" data-gate="${gate.name}" data-row="${wire}" data-col="${column}" x="${getCellX(columnOffset + column)}" y="${getCellY(wire)}" width="${opts.cellWidth}" height="${opts.cellHeight}" stroke="none" fill="transparent" stroke-width="0" />`;
        }
      }
    }
  }

  if (opts.drawBlochSpheres) {
    let curCol = totalCols - 1 - (opts.drawHybrid ? 2 : 0) - (opts.drawEncoderDecoder ? 1 : 0);
    for (let wire = 0; wire < numRows; wire++) {
      const gx = getCellX(curCol), gy = getCellY(wire);
      svg += `<g class="qc-bloch-group" data-row="${wire}"><rect class="qc-canvas-box" x="${gx}" y="${gy}" width="${opts.cellWidth}" height="${opts.cellHeight}" stroke="transparent" fill="${opts.gateBgColor}" stroke-width="1" /><foreignObject class="qc-canvas-object" x="${gx}" y="${gy}" width="${opts.cellWidth}" height="${opts.cellHeight}"><div style="position:relative;"><canvas id="qc-bloch-canvas-${wire}" class="qc-bloch-canvas" width="${opts.cellWidth}" height="${opts.cellHeight}"></canvas></div></foreignObject></g>`;
    }
  }

  if (opts.drawHybrid) {
    const colIdx = totalCols - 2;
    const gateX = getCellX(colIdx) + opts.blackboxPaddingX - 2;
    const gateY = qGateY(0) + opts.blackboxPaddingY;
    const gateWidth = opts.cellWidth - 2 * opts.blackboxPaddingX;
    const gateHeight = ((qGateY(numRows + numCregs - 1) + opts.cellHeight) - gateY) - opts.blackboxPaddingY;
    const centerX = gateX + gateWidth / 2, centerY = gateY + gateHeight / 2;
    const gate2X = getCellX(colIdx + 1) + opts.blackboxPaddingX;
    const center2X = gate2X + gateWidth / 2;

    svg += `<rect class="qc-cost-h" x="${gateX}" y="${gateY}" width="${gateWidth}" height="${gateHeight}" stroke="${opts.hWireColor}" fill="${opts.gateBgColor}" stroke-width="1" rx="8" />`;
    svg += `<text class="qc-label-h" x="${centerX}" y="${centerY}" dominant-baseline="middle" text-anchor="middle" fill="${opts.gateFgColor}" transform="rotate(-90, ${centerX}, ${centerY})">Cost</text>`;
    svg += `<marker id="qc-arrow-head" orient="auto" markerWidth="8" markerHeight="10" refX="8" refY="5"><path d="M0,0 V10 L8,5 Z" fill="${opts.hWireColor}"/></marker>`;
    svg += `<line class="qc-link-h" x1="${gateX + gateWidth}" x2="${gate2X}" y1="${centerY}" y2="${centerY}" stroke="${opts.hWireColor}" stroke-width="${opts.wireWidth}" marker-end="url(#qc-arrow-head)" />`;
    svg += `<rect class="qc-optimizer-h" x="${gate2X}" y="${gateY}" width="${gateWidth}" height="${gateHeight}" stroke="${opts.hWireColor}" fill="${opts.gateBgColor}" stroke-width="1" rx="8" />`;
    svg += `<text class="qc-label-h" x="${center2X}" y="${centerY}" dominant-baseline="middle" text-anchor="middle" fill="${opts.gateFgColor}" transform="rotate(-90, ${center2X}, ${centerY})">Optimizer</text>`;
    svg += `<line class="qc-wire-h" x1="${center2X}" x2="${center2X}" y1="${gateY + gateHeight}" y2="${hybridWireY}" stroke="${opts.hWireColor}" stroke-dasharray="4" stroke-width="1" />`;

    const globalParamsInfo = circuit.findGlobalParams();
    if (globalParamsInfo.globalParams.length) {
      const hWireX = getCellX(globalParamsInfo.cells[0][0]) + opts.cellWidth + opts.hSpacing / 2;
      for (const cell of globalParamsInfo.cells) {
        const l2x = getCellX(cell[0]) + opts.cellWidth + opts.hSpacing / 2;
        const l2y2 = getCellY(cell[1]) + opts.cellHeight + opts.vSpacing - opts.paramTextHeight / 2;
        const brx = getCellX(cell[0]) + opts.cellWidth;
        const bry = getCellY(cell[1]) + opts.cellHeight + opts.paramTextHeight * 2 + 4;
        svg += `<line class="qc-wire-h" x1="${l2x}" x2="${l2x}" y1="${hybridWireY}" y2="${l2y2}" stroke="${opts.hWireColor}" stroke-dasharray="4" stroke-width="1" />`;
        svg += `<line class="qc-wire-h" x1="${l2x}" x2="${brx}" y1="${l2y2}" y2="${bry}" stroke="${opts.hWireColor}" stroke-dasharray="4" stroke-width="1" marker-end="url(#qc-arrow-head)" />`;
      }
      svg += `<line class="qc-wire-h" x1="${hWireX}" x2="${center2X}" y1="${hybridWireY}" y2="${hybridWireY}" stroke="${opts.hWireColor}" stroke-dasharray="4" stroke-width="${opts.wireWidth}" />`;
    } else {
      const hWireX = getCellX(totalWireCols + 1);
      svg += `<line class="qc-wire-h" x1="${center2X}" x2="${hWireX}" y1="${hybridWireY}" y2="${hybridWireY}" stroke="${opts.hWireColor}" stroke-dasharray="4" stroke-width="${opts.wireWidth}" marker-end="url(#qc-arrow-head)" />`;
      svg += `<text class="qc-warning-params-h" x="${hWireX - 5}" y="${hybridWireY}" dominant-baseline="middle" text-anchor="end" fill="${opts.hWireColor}">(no global params)</text>`;
    }
  }

  if (opts.drawEncoderDecoder) {
    const gw = opts.cellWidth - 2 * opts.blackboxPaddingX;
    const gy = qGateY(0) + opts.blackboxPaddingY;
    const gh = ((qGateY(numRows + numCregs - 1) + opts.cellHeight) - gy) - opts.blackboxPaddingY;

    const encX = getCellX(0) + opts.blackboxPaddingX;
    const encCX = encX + gw / 2, encCY = gy + gh / 2;
    svg += `<marker id="qc-arrow-head-ed" orient="auto" markerWidth="8" markerHeight="10" refX="8" refY="5"><path d="M0,0 V10 L8,5 Z" fill="${opts.hWireColor}"/></marker>`;
    svg += `<rect class="qc-encoder-ed" x="${encX}" y="${gy}" width="${gw}" height="${gh}" stroke="${opts.edWireColor}" fill="${opts.gateBgColor}" stroke-width="1" rx="8" />`;
    svg += `<text class="qc-label-ed" x="${encCX}" y="${encCY}" dominant-baseline="middle" text-anchor="middle" fill="${opts.gateFgColor}" transform="rotate(-90, ${encCX}, ${encCY})">Encoder</text>`;
    const encY1 = gy - (opts.cellHeight + opts.vSpacing);
    svg += `<line class="qc-wire-ed" x1="${encCX}" x2="${encCX}" y1="${encY1}" y2="${gy}" stroke="${opts.edWireColor}" stroke-width="1" marker-end="url(#qc-arrow-head-ed)" />`;
    svg += `<text class="qc-label-input-ed" x="${encCX}" y="${encY1 - 10}" dominant-baseline="middle" text-anchor="middle" fill="${opts.edWireColor}">Input</text>`;

    const decX = getCellX(totalCols - 1) + opts.blackboxPaddingX - 2;
    const decCX = decX + gw / 2, decCY = gy + gh / 2;
    svg += `<rect class="qc-decoder-ed" x="${decX}" y="${gy}" width="${gw}" height="${gh}" stroke="${opts.edWireColor}" fill="${opts.gateBgColor}" stroke-width="1" rx="8" />`;
    svg += `<text class="qc-label-ed" x="${decCX}" y="${decCY}" dominant-baseline="middle" text-anchor="middle" fill="${opts.gateFgColor}" transform="rotate(-90, ${decCX}, ${decCY})">Decoder</text>`;
    svg += `<line class="qc-wire-ed" x1="${decCX}" x2="${decCX}" y1="${gy}" y2="${encY1}" stroke="${opts.edWireColor}" stroke-width="1" marker-end="url(#qc-arrow-head-ed)" />`;
    svg += `<text class="qc-label-output-ed" x="${decCX}" y="${encY1 - 10}" dominant-baseline="middle" text-anchor="middle" fill="${opts.edWireColor}">Output</text>`;
  }

  svg += "</svg>";
  return svg;
}
