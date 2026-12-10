/**
 * Framework & language code exporters compatible with QConvert / QuantumCircuit (v0.9.252).
 * Pure zero-dependency ES module; never invokes external eval() or mutates gate metadata.
 */

import { evalMathString } from "../math/safe-expr.js";
import {
  parseAndFormatExpr,
  qubitLetter,
  getIndent,
  adjustIndentation,
  formatCommentBlock,
  formatJupyterNotebook,
  wrapPep723Script
} from "./expr-format.js";

function cloneDecomposedCircuit(circuit, decompose) {
  const Proto = Object.getPrototypeOf(circuit);
  const cloned = new Proto.constructor();
  cloned.load(circuit.save(!!decompose));
  return cloned;
}

function fixPythonReserved(s) {
  return String(s).replace(/\blambda\b/g, "_lambda");
}

function makePythonNumpyHandler(self, hybrid, paramsArrayExpr = true) {
  const numpys = new Set(["pi", "sin", "cos", "tan", "asin", "acos", "atan"]);
  return (node, opts) => {
    if (node.isSymbolNode) {
      if (numpys.has(node.name)) return `np.${node.name}`;
      let nodeName = node.name;
      if (opts?.replaceVars && opts.replaceVars[nodeName] !== undefined) {
        nodeName = opts.replaceVars[nodeName];
        if (self.params.includes(nodeName) && hybrid && paramsArrayExpr) {
          return `params[${self.params.indexOf(nodeName)}]`;
        }
        return nodeName;
      }
      if (self.params.includes(node.name) && hybrid && paramsArrayExpr) {
        return `params[${self.params.indexOf(node.name)}]`;
      }
    }
    return undefined;
  };
}

function makeGlobalParamSubstHandler(self, globalParams, prefixNpPi = false) {
  return (node, opts) => {
    if (node.isSymbolNode) {
      if (prefixNpPi && node.name === "pi") return "np.pi";
      let nodeName = node.name;
      if (opts?.replaceVars && opts.replaceVars[nodeName] !== undefined) {
        nodeName = opts.replaceVars[nodeName];
        if (self.params.includes(nodeName)) {
          return `(${globalParams[nodeName]})`;
        }
        return `(${nodeName})`;
      }
      if (self.params.includes(node.name)) {
        return String(globalParams[node.name]);
      }
    }
    return undefined;
  };
}

function formatEncoderDecoderDef(encoderDecoderOptions, indent, targetObj = {}) {
  const inputEncoding = encoderDecoderOptions.inputEncoding || {};
  const outputDecoding = encoderDecoderOptions.outputDecoding || {};
  let code = "";

  if (inputEncoding.type === "custom") {
    const customEncoder = inputEncoding.customFunction?.python ||
      "def custom_encoder(input_data_row, input_encoding):\n    pass\n";
    code += `${customEncoder}\n`;
  }
  if (outputDecoding.type === "custom") {
    const customDecoder = outputDecoding.customFunction?.python ||
      "def custom_decoder(counts, output_decoding):\n    pass\n";
    code += `${customDecoder}\n`;
  }

  const functionName = encoderDecoderOptions.functionName || "my_function";
  const argList = (inputEncoding.colDefs || []).map((c) => c.name).join(", ");
  code += `def ${functionName}(${argList}):\n`;

  const normalizeIoConfig = (cfg, fnToken) => {
    const copy = JSON.parse(JSON.stringify(cfg));
    if (copy.colDefs) {
      for (const colDef of copy.colDefs) {
        if (colDef.min) colDef.min = evalMathString(colDef.min);
        if (colDef.max) colDef.max = evalMathString(colDef.max);
      }
    }
    if (copy.data !== undefined) delete copy.data;
    if (copy.type === "custom") {
      copy.customFunction = { python: `$${fnToken}$` };
    } else if (copy.customFunction) {
      delete copy.customFunction;
    }
    return copy;
  };

  const inCopy = normalizeIoConfig(inputEncoding, "custom_encoder");
  const outCopy = normalizeIoConfig(outputDecoding, "custom_decoder");

  const inStr = `input_encoding = ${JSON.stringify(inCopy, null, 4)}`.replace('"$custom_encoder$"', "custom_encoder");
  const outStr = `output_decoding = ${JSON.stringify(outCopy, null, 4)}`.replace('"$custom_decoder$"', "custom_decoder");
  code += adjustIndentation(inStr, indent) + "\n";
  code += adjustIndentation(outStr, indent) + "\n";

  const colDefs = inputEncoding.colDefs || [];
  const inputRowInner = colDefs.map((c) => `"${c.name}": ${c.name}`).join(", ");
  targetObj.inputRowStr = colDefs.length ? `{ ${inputRowInner} }` : "{}";
  return code;
}

function buildInputRowDataExpr(inputEncoding) {
  const colDefs = inputEncoding.colDefs || [];
  if (!colDefs.length) return "{}";
  return `{ ${colDefs.map((c) => `"${c.name}": ${c.name}`).join(", ")} }`;
}

function expandEquivalentParams(gate, equivalent, handler) {
  const eqParams = {};
  if (!equivalent.params) return eqParams;
  const gateParams = {};
  if (gate.options?.params) {
    for (const [pn, pv] of Object.entries(gate.options.params)) {
      gateParams[pn] = parseAndFormatExpr(pv, { handler });
    }
  }
  for (const [epn, epv] of Object.entries(equivalent.params)) {
    eqParams[epn] = parseAndFormatExpr(epv, { handler, replaceVars: gateParams });
  }
  return eqParams;
}

/**
 * OpenQASM 2.0 exporter matching QConvert / QuantumCircuit.exportToQASM.
 */
export function exportToQASM(circuit, options = {}, exportAsGateName, circuitReplacement, insideSubmodule) {
  const comment = options.comment;
  const decompose = options.decompose;
  const compatibilityMode = options.compatibilityMode;
  const globalParams = circuit.options?.params || {};

  const mathToStringHandler = (node, opts) => {
    if (node.isSymbolNode) {
      let nodeName = node.name;
      if (opts?.replaceVars && opts.replaceVars[nodeName] !== undefined) {
        nodeName = opts.replaceVars[nodeName];
        if (!compatibilityMode && circuit.params.includes(nodeName)) {
          return `(${globalParams[nodeName]})`;
        }
        return `(${nodeName})`;
      }
      if (!compatibilityMode && circuit.params.includes(node.name)) {
        return String(globalParams[node.name]);
      }
    }
    return undefined;
  };

  const cloned = cloneDecomposedCircuit(circuit, decompose);
  const subIndent = (exportAsGateName || insideSubmodule) ? "  " : "";
  let qasm = formatCommentBlock(comment, "// ", subIndent);

  if (exportAsGateName) {
    qasm += `gate ${exportAsGateName}`;
    if (cloned.params?.length) {
      qasm += `(${cloned.params.join(", ")})`;
    }
    for (let i = 0; i < cloned.numQubits; i++) {
      qasm += i === 0 ? " " : ", ";
      qasm += qubitLetter(i, cloned.numQubits);
    }
    qasm += "\n{\n";
  } else if (!circuitReplacement) {
    qasm += "OPENQASM 2.0;\n";
    qasm += 'include "qelib1.inc";\n';
    qasm += `qreg q[${cloned.numQubits}];\n`;
    for (const [cregName, bits] of Object.entries(cloned.cregs)) {
      qasm += `creg ${cregName}[${bits.length || 1}];\n`;
    }
    if (!decompose) {
      for (const usedGateName of cloned.usedGates()) {
        if (!cloned.basicGates[usedGateName] && circuit.customGates[usedGateName]) {
          const customCircuit = new (Object.getPrototypeOf(circuit).constructor)();
          customCircuit.load(circuit.customGates[usedGateName]);
          qasm += exportToQASM(customCircuit, { comment: "", decompose: false, compatibilityMode }, usedGateName, false, false);
        }
      }
    }
  }

  const numCols = cloned.numCols();
  const Proto = Object.getPrototypeOf(circuit);
  for (let column = 0; column < numCols; column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      if (wire === 0 && gate.name === "barrier") {
        let spanEntire = true;
        for (let w = 1; w < cloned.numQubits; w++) {
          const g = cloned.getGateAt(column, w);
          if (!g || g.connector !== 0 || g.name !== "barrier") {
            spanEntire = false;
            break;
          }
        }
        if (spanEntire) {
          qasm += `${subIndent}barrier q;\n`;
          break;
        }
      }

      let qasmName = gate.name;
      let qasmReplacement = null;
      let qasmEquivalent = null;

      if (!compatibilityMode) {
        const gateDef = cloned.getGateDef(gate.name);
        const qInfo = gateDef?.exportInfo?.qasm;
        if (qInfo?.name) {
          qasmName = qInfo.name;
        } else if (qInfo?.replacement) {
          qasmReplacement = qInfo.replacement;
          const repCirc = new Proto.constructor();
          repCirc.cregs = JSON.parse(JSON.stringify(circuit.cregs));
          for (const rep of qasmReplacement) {
            const repParams = { ...(rep.params || {}) };
            if (gate.options?.params) {
              for (const pk of Object.keys(gate.options.params)) {
                if (Object.hasOwn(repParams, pk)) {
                  repParams[pk] = gate.options.params[pk];
                }
              }
            }
            const repCond = gate.options?.condition || {};
            repCirc.appendGate(rep.name, gate.wires, { params: repParams, condition: repCond });
          }
          qasm += "\n" + exportToQASM(repCirc, { comment: gate.name, decompose: false, compatibilityMode }, false, true, !!exportAsGateName || !!insideSubmodule) + "\n";
        } else if (qInfo?.equivalent) {
          qasmEquivalent = qInfo.equivalent;
          const eqCirc = new Proto.constructor();
          eqCirc.cregs = JSON.parse(JSON.stringify(circuit.cregs));
          for (const eq of qasmEquivalent) {
            const gateWires = eq.wires.length > 1 ? gate.wires : gate.wires[eq.wires[0]];
            const eqParams = expandEquivalentParams(gate, eq, mathToStringHandler);
            const eqCond = gate.options?.condition || {};
            eqCirc.appendGate(eq.name, gateWires, { params: eqParams, condition: eqCond });
          }
          qasm += "\n" + exportToQASM(eqCirc, { comment: gate.name, decompose: false, compatibilityMode }, "", true, !!exportAsGateName || !!insideSubmodule) + "\n";
        }
      }

      if (!qasmReplacement && !qasmEquivalent) {
        qasm += subIndent;
        if (gate.options?.condition?.creg) {
          qasm += `if(${gate.options.condition.creg}==${gate.options.condition.value}) `;
        }
      }

      if ((!qasmReplacement && !qasmEquivalent) || compatibilityMode) {
        const gateParams = gate.options?.params || {};
        qasm += compatibilityMode ? gate.name : qasmName;

        const gateDef = cloned.basicGates[gate.name] || cloned.customGates[gate.name];
        const paramDef = gateDef?.params || [];
        if (paramDef.length) {
          qasm += " (";
          paramDef.forEach((paramName, p) => {
            if (p > 0) qasm += ", ";
            let val = gateParams[paramName];
            if (!exportAsGateName && !insideSubmodule && !compatibilityMode && val !== undefined) {
              val = parseAndFormatExpr(val, { handler: mathToStringHandler });
            }
            qasm += val;
          });
          qasm += ")";
        }

        gate.wires.forEach((w, idx) => {
          if (idx > 0) qasm += ",";
          qasm += (exportAsGateName || insideSubmodule)
            ? ` ${qubitLetter(w, cloned.numQubits)}`
            : ` q[${w}]`;
        });

        if (gate.name === "measure" && gate.options?.creg) {
          qasm += ` -> ${gate.options.creg.name}[${gate.options.creg.bit}]`;
        }
        qasm += ";\n";
      }
    }
  }

  if (exportAsGateName) {
    qasm += "}\n\n";
  }
  return qasm;
}

/**
 * Rigetti Quil exporter matching QConvert / QuantumCircuit.exportToQuil.
 */
export function exportToQuil(circuit, options = {}, exportAsGateName) {
  const comment = options.comment;
  const decompose = true;
  let version = parseFloat(options.versionStr || "2.0");
  if (Number.isNaN(version)) version = 2.0;

  const cloned = cloneDecomposedCircuit(circuit, decompose);
  let quil = formatCommentBlock(comment, "# ");

  for (const usedGateName of cloned.usedGates()) {
    const defgate = cloned.basicGates[usedGateName]?.exportInfo?.quil?.defgate;
    if (defgate) {
      quil += defgate + "\n\n";
    }
  }

  const gotConditions = circuit.gotClassicalControl();
  const mathToStringHandler = (node) => {
    if (node.isSymbolNode && cloned.params.includes(node.name)) {
      return `%${node.name}`;
    }
    return undefined;
  };

  let indent = "";
  if (exportAsGateName) {
    const params = cloned.params.length ? `(${cloned.params.map((p) => `%${p}`).join(", ")})` : "";
    const args = Array.from({ length: cloned.numQubits }, (_, i) => `q${i}`).join(" ");
    quil += `DEFCIRCUIT ${exportAsGateName}${params ? ` ${params}` : ""}${args ? ` ${args}` : ""}:\n`;
    indent = "    ";
  } else {
    quil += "\n";
    if (version >= 2) {
      let totalBits = cloned.cregTotalBits();
      if (gotConditions) totalBits += 1;
      if (totalBits) {
        quil += `DECLARE ro BIT[${totalBits}]\n`;
      }
    }
    if (circuit.params.length) {
      quil += "\n";
      for (const globalParamName of circuit.params) {
        quil += `DECLARE ${globalParamName} REAL[1]\n`;
      }
      quil += "\n";
    }
  }

  let labelCounter = 1;
  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      let gateDef = cloned.getGateDef(gate.name);
      let gateParams = gate.options?.params || {};
      let quilInfo = null;
      if (!gateDef) continue;

      if (gateDef.exportInfo?.quil?.replacement) {
        const rep = gateDef.exportInfo.quil.replacement;
        if (rep.params) gateParams = rep.params;
        gateDef = cloned.getGateDef(rep.name);
      }
      quilInfo = gateDef?.exportInfo?.quil || null;

      let insideControl = false;
      if (gate.options?.condition?.creg) {
        insideControl = true;
        quil += "\n";
        const testBit = circuit.cregTotalBits();
        const condition = gate.options.condition;
        const conditionValue = condition.value || 0;
        const cregBase = circuit.cregBase(condition.creg);
        const regRef = (bit) => (version < 2 ? `[${bit}]` : `ro[${bit}]`);

        if (conditionValue === 0) {
          const cregSize = circuit.cregs[condition.creg].length;
          quil += `${indent}FALSE ${regRef(testBit)}\n`;
          for (let b = 0; b < cregSize; b++) {
            quil += `${indent}OR ${regRef(b + cregBase)} ${regRef(testBit)}\n`;
          }
          quil += `${indent}NOT ${regRef(testBit)}\n`;
          quil += `JUMP-WHEN @THEN${labelCounter} ${regRef(testBit)}\n`;
          quil += `JUMP @END${labelCounter + 1}\n`;
          quil += `LABEL @THEN${labelCounter}\n`;
        } else {
          const bitStr = conditionValue.toString(2).split("").reverse().map((b) => parseInt(b, 10));
          const ones = bitStr.reduce((acc, v, idx) => (v ? [...acc, idx] : acc), []);
          if (ones.length === 1) {
            quil += `JUMP-WHEN @THEN${labelCounter} ${regRef(ones[0] + cregBase)}\n`;
            quil += `JUMP @END${labelCounter + 1}\n`;
            quil += `LABEL @THEN${labelCounter}\n`;
          } else {
            quil += `${indent}FALSE ${regRef(testBit)}\n`;
            ones.forEach((bIdx, k) => {
              const opName = k === 0 ? "OR" : "AND";
              quil += `${indent}${opName} ${regRef(bIdx + cregBase)} ${regRef(testBit)}\n`;
            });
            quil += `JUMP-WHEN @THEN${labelCounter} ${regRef(testBit)}\n`;
            quil += `JUMP @END${labelCounter + 1}\n`;
            quil += `LABEL @THEN${labelCounter}\n`;
          }
        }
      }

      quil += indent + (quilInfo ? quilInfo.name : gate.name) + " ";
      let argCount = 0;
      const paramNames = quilInfo?.params?.length ? quilInfo.params : (gateDef?.params || []);
      if (paramNames.length) {
        quil += "(";
        for (const pName of paramNames) {
          if (argCount > 0) quil += ", ";
          if (gateParams[pName] !== undefined) {
            quil += parseAndFormatExpr(gateParams[pName], { handler: mathToStringHandler });
          }
          argCount++;
        }
        quil += ")";
      }

      for (const w of gate.wires) {
        if (argCount > 0) quil += " ";
        quil += exportAsGateName ? `q${w}` : String(w);
        argCount++;
      }

      if (gate.name === "measure" && gate.options?.creg) {
        const targetBit = parseInt(gate.options.creg.bit, 10) || 0;
        if (argCount > 0) quil += " ";
        const globalBit = targetBit + circuit.cregBase(gate.options.creg.name);
        quil += version < 2 ? `[${globalBit}]` : `ro[${globalBit}]`;
        argCount++;
      }

      quil += "\n";
      if (insideControl) {
        quil += `LABEL @END${labelCounter + 1}\n\n`;
        labelCounter += 2;
      }
    }
  }

  if (exportAsGateName) quil += "\n";
  return quil;
}

/**
 * JavaScript (quantum-circuit) exporter.
 */
export function exportJavaScript(circuit, comment, decompose, exportAsGateName, asJupyter) {
  const target = decompose ? cloneDecomposedCircuit(circuit, true) : circuit;
  let js = formatCommentBlock(comment, "// ");
  let indent = "";
  let circuitVar = "circuit";

  if (exportAsGateName) {
    indent = "    ";
    circuitVar = "circ";
    js += `const ${exportAsGateName} = function() {\n`;
    js += `${indent}const ${circuitVar} = new QuantumCircuit(${target.numQubits});\n\n`;
    if (target.params?.length) {
      js += `${indent}${circuitVar}.params = ${JSON.stringify(target.params)}\n\n`;
    }
  } else {
    js += 'const QuantumCircuit = require("quantum-circuit");\n\n';
    js += `${indent}const ${circuitVar} = new QuantumCircuit(${target.numQubits});\n\n`;
    if (!decompose) {
      const added = [];
      for (const usedName of target.usedGates()) {
        if (!target.basicGates[usedName] && circuit.customGates[usedName]) {
          const sub = new (Object.getPrototypeOf(circuit).constructor)();
          sub.load(circuit.customGates[usedName]);
          js += exportJavaScript(sub, "", true, usedName);
          added.push(usedName);
        }
      }
      for (const name of added) {
        js += `${indent}${circuitVar}.registerGate("${name}", ${name}());\n`;
      }
      if (added.length) js += "\n";
    }
  }

  const cregEntries = Object.entries(circuit.cregs);
  for (const [cregName, bits] of cregEntries) {
    js += `${indent}${circuitVar}.createCreg("${cregName}", ${bits.length || 1});\n`;
  }
  if (cregEntries.length) js += "\n";

  for (let column = 0; column < target.numCols(); column++) {
    for (let wire = 0; wire < circuit.numQubits; wire++) {
      const gate = target.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      if (gate.name === "measure" && gate.options?.creg) {
        js += `${indent}${circuitVar}.addMeasure(${wire}, "${gate.options.creg.name}", ${gate.options.creg.bit});\n`;
      } else {
        const wiresStr = gate.wires.length === 1 ? String(gate.wires[0]) : `[${gate.wires.join(",")}]`;
        let optPart = "";
        if (gate.options) {
          const opt = {};
          for (const [k, v] of Object.entries(gate.options)) {
            if (!v) continue;
            if (typeof v === "object" && Object.keys(v).length === 0 && v.constructor === Object) continue;
            opt[k] = v;
          }
          optPart = `, ${JSON.stringify(opt)}`;
        }
        js += `${indent}${circuitVar}.appendGate("${gate.name}", ${wiresStr}${optPart});\n`;
      }
    }
  }

  if (exportAsGateName) {
    js += `\n${indent}return ${circuitVar};\n};\n\n`;
  } else {
    js += `\n${indent}${circuitVar}.run();\n\n`;
    js += `${indent}console.log("Probabilities:");\n`;
    js += `${indent}console.log(JSON.stringify(circuit.probabilities()));\n\n`;
    js += `${indent}console.log("Measure all:");\n`;
    js += `${indent}console.log(JSON.stringify(circuit.measureAll()));\n\n`;
    if (target.cregCount()) {
      js += `${indent}console.log("Classical registers:");\n`;
      js += `${indent}console.log(circuit.cregsAsString());\n\n`;
    }
  }

  if (asJupyter) {
    return formatJupyterNotebook(js, {
      displayName: "Javascript (Node.js)",
      language: "javascript",
      kernelName: "javascript",
      languageInfo: { file_extension: ".js", mimetype: "application/javascript", name: "javascript" }
    });
  }
  return js;
}

/**
 * IBM Qiskit Python exporter.
 */
export function exportToQiskit(circuit, options = {}, exportAsGateName, circuitReplacement, insideSubmodule) {
  const comment = options.comment;
  const decompose = options.decompose;
  const providerName = options.providerName || "Aer";
  let backendName = options.backendName || "";
  const asJupyter = options.asJupyter;
  const shots = options.shots || 1024;
  const hybrid = options.hybrid !== undefined ? options.hybrid : !!circuit.options?.hybrid;
  const encoderDecoder = options.encoderDecoder !== undefined ? options.encoderDecoder : !!circuit.options?.encoderDecoder;

  const costFunction = circuit.options?.hybridOptions?.costFunction?.python || "";
  const encoderDecoderOptions = circuit.options?.encoderDecoderOptions || {};
  const inputEncoding = encoderDecoderOptions.inputEncoding || {};
  const outputDecoding = encoderDecoderOptions.outputDecoding || {};

  if (providerName === "Aer") {
    if (!backendName) {
      backendName = (hybrid && costFunction.includes("state")) ? "statevector_simulator" : "qasm_simulator";
    }
    if (backendName === "aer_simulator") backendName = "qasm_simulator";
    if (backendName === "aer_simulator_statevector") backendName = "statevector_simulator";
  } else if (providerName === "IONQ" && !backendName) {
    backendName = "ionq_simulator";
  } else if (providerName === "IQM" && !backendName) {
    backendName = "sirius";
  }

  let version = parseFloat(options.versionStr || "1.0");
  if (Number.isNaN(version)) version = 1;

  const packageList = [];
  const cloned = cloneDecomposedCircuit(circuit, decompose);
  let qiskit = formatCommentBlock(comment, "# ");
  const mathHandler = makePythonNumpyHandler(circuit, hybrid, true);

  let identation = "";
  let needTranspile = false;
  let isIonqNative = false;
  const Proto = Object.getPrototypeOf(circuit);

  if (exportAsGateName) {
    qiskit += `def ${exportAsGateName}(qc`;
    for (const p of (cloned.params || [])) qiskit += `, ${fixPythonReserved(p)}`;
    for (let i = 0; i < cloned.numQubits; i++) qiskit += `, ${qubitLetter(i, cloned.numQubits)}`;
    qiskit += "):\n";
  } else if (!circuitReplacement) {
    const usedGates = cloned.usedGates();
    qiskit += "from qiskit import QuantumCircuit, QuantumRegister, ClassicalRegister\n";
    packageList.push(version >= 1 ? "qiskit" : `qiskit==${version}`);

    if (providerName === "Aer") {
      if (version >= 1) {
        qiskit += "from qiskit_aer import AerSimulator\n";
        packageList.push("qiskit-aer");
      } else {
        qiskit += `from qiskit import execute, ${providerName}\n`;
      }
      if (hybrid && costFunction.includes("state") && backendName !== "statevector_simulator") {
        qiskit += "from qiskit_experiments.library import StateTomography\n";
      }
    } else if (providerName === "IBMQ") {
      qiskit += `from qiskit import execute, ${providerName}\nfrom qiskit.providers.ibmq import least_busy\n`;
      if (hybrid && costFunction.includes("state")) {
        qiskit += "from qiskit_experiments.library import StateTomography\n";
      }
      packageList.push("qiskit-ibmq-provider");
    } else if (providerName === "IONQ") {
      needTranspile = true;
      qiskit += "from qiskit_ionq import IonQProvider\n";
      if (hybrid && costFunction.includes("state")) {
        qiskit += "from qiskit_experiments.library import StateTomography\n";
      }
      packageList.push("qiskit-ionq");
    } else if (providerName === "IQM") {
      needTranspile = true;
      qiskit += "from iqm.qiskit_iqm import IQMProvider\n";
      if (hybrid && costFunction.includes("state")) {
        qiskit += "from qiskit_experiments.library import StateTomography\n";
      }
      packageList.push("iqm-client");
    }

    if (usedGates.includes("ms") || usedGates.includes("gpi") || usedGates.includes("gpi2")) {
      needTranspile = true;
      qiskit += "from qiskit_ionq import GPIGate, GPI2Gate, MSGate\n";
    }
    if (needTranspile) qiskit += "from qiskit import transpile\n";
    if (hybrid) {
      qiskit += "from scipy.optimize import minimize\nfrom collections import Counter\n";
      packageList.push("scipy");
    }
    if (encoderDecoder) {
      qiskit += "from quantastica.encoder_decoder import encode_input, decode_output\n";
      packageList.push("quantastica-encoder-decoder");
    }
    qiskit += "import numpy as np\n\n";
    packageList.push("numpy");

    if (providerName === "Aer") {
      qiskit += version >= 1
        ? 'backend = AerSimulator(method="statevector")\n\n'
        : `backend = Aer.get_backend("${backendName}")\n\n`;
    } else if (providerName === "IBMQ") {
      qiskit += 'IBMQ.load_account()\nprovider = IBMQ.get_provider(hub="ibm-q", group="open", project="main")\n';
      qiskit += backendName
        ? `backend = provider.get_backend("${backendName}")\n\n`
        : "backends = provider.backends()\nbackend = least_busy(backends)\n\n";
    } else if (providerName === "IONQ") {
      const ionqNative = new Set(["measure", "delay", "barrier", "reset", "snapshot", "ms", "gpi2", "gpi"]);
      isIonqNative = usedGates.every((g) => ionqNative.has(g));
      qiskit += "# Requires QISKIT_IONQ_API_TOKEN environment variable to be set\nprovider = IonQProvider()\n";
      qiskit += `backend = provider.get_backend("${backendName}"${isIonqNative ? ', gateset="native"' : ""})\n\n`;
    } else if (providerName === "IQM") {
      qiskit += `# Requires IQM_TOKEN environment variable to be set\niqm_server_url = "https://resonance.meetiqm.com"\nquantum_computer = "${backendName}"\nprovider = IQMProvider(iqm_server_url, quantum_computer=quantum_computer)\nbackend = provider.get_backend()\n\n\n`;
    }

    if (shots) qiskit += `shots = ${shots}\n\n`;

    const globalParams = circuit.options?.params || {};
    if (circuit.params.length) {
      for (const gp of circuit.params) {
        qiskit += `${gp} = ${parseAndFormatExpr(globalParams[gp], { handler: mathHandler })}\n`;
      }
      qiskit += "\n";
    }
    if (hybrid) {
      qiskit += `tolerance = ${circuit.options?.hybridOptions?.tolerance || "0.001"}\n\n`;
    }

    if (!decompose) {
      for (const usedName of usedGates) {
        if (!cloned.basicGates[usedName] && circuit.customGates[usedName]) {
          const sub = new Proto.constructor();
          sub.load(circuit.customGates[usedName]);
          qiskit += exportToQiskit(sub, {
            comment: "",
            decompose: true,
            versionStr: options.versionStr,
            providerName: "",
            backendName: false,
            asJupyter: false,
            shots: false,
            hybrid: null,
            encoderDecoder: false
          }, usedName, circuitReplacement, insideSubmodule);
        }
      }
    }

    if (hybrid) {
      identation = "  ";
      qiskit += "def objective_function(params):\n";
    }
    if (encoderDecoder) {
      identation = "  ";
      qiskit += formatEncoderDecoderDef(encoderDecoderOptions, identation);
    }

    qiskit += `${identation}qc = QuantumCircuit()\n\n`;
    qiskit += `${identation}q = QuantumRegister(${cloned.numQubits}, 'q')\n`;
    for (const [cregName, bits] of Object.entries(circuit.cregs)) {
      qiskit += `${identation}${cregName} = ClassicalRegister(${bits.length || 1}, '${cregName}')\n`;
    }
    qiskit += `\n${identation}qc.add_register(q)\n`;
    for (const cregName of Object.keys(circuit.cregs)) {
      qiskit += `${identation}qc.add_register(${cregName})\n`;
    }
    qiskit += "\n";

    if (encoderDecoder) {
      qiskit += `${identation}input_data_row = ${buildInputRowDataExpr(inputEncoding)}\n`;
      qiskit += `${identation}input_qasm = encode_input(input_data_row, input_encoding)\n`;
      qiskit += `${identation}input_qc = QuantumCircuit()\n`;
      qiskit += `${identation}input_qc = input_qc.from_qasm_str(input_qasm)\n`;
      qiskit += `${identation}qc = qc.compose(input_qc)\n`;
      qiskit += `${identation}qc.barrier()\n\n`;
    }
  }

  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < circuit.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      const cond = gate.options?.condition?.creg ? gate.options.condition : null;
      const gateDef = cloned.getGateDef(gate.name);
      const qkInfo = (!isIonqNative && gateDef?.exportInfo?.qiskit) ? gateDef.exportInfo.qiskit : null;
      let expanded = false;

      if (qkInfo?.replacement) {
        expanded = true;
        qiskit += `\n${identation}# ${gate.name}\n`;
        const repCirc = new Proto.constructor();
        for (const rep of qkInfo.replacement) {
          const repParams = { ...(rep.params || {}) };
          if (gate.options?.params) {
            for (const pk of Object.keys(gate.options.params)) {
              if (Object.hasOwn(repParams, pk)) repParams[pk] = gate.options.params[pk];
            }
          }
          repCirc.appendGate(rep.name, gate.wires, { params: repParams, condition: cond });
        }
        qiskit += adjustIndentation(
          exportToQiskit(repCirc, {
            comment: "", decompose: false, versionStr: false, providerName: false,
            backendName: false, asJupyter: false, shots: false, hybrid: null, encoderDecoder: false
          }, false, true, !!exportAsGateName || !!insideSubmodule),
          identation
        );
      } else if (qkInfo?.equivalent) {
        expanded = true;
        qiskit += `\n${identation}# ${gate.name}\n`;
        const eqCirc = new Proto.constructor();
        for (const eq of qkInfo.equivalent) {
          const gateWires = eq.wires.length > 1 ? gate.wires : gate.wires[eq.wires[0]];
          const eqParams = expandEquivalentParams(gate, eq);
          eqCirc.appendGate(eq.name, gateWires, { params: eqParams, condition: cond });
        }
        qiskit += adjustIndentation(
          exportToQiskit(eqCirc, {
            comment: "", decompose: false, versionStr: false, providerName: false,
            backendName: false, asJupyter: false, shots: false, hybrid: null, encoderDecoder: false
          }, false, true, !!exportAsGateName || !!insideSubmodule),
          identation
        );
      }

      if (expanded) continue;

      if (exportAsGateName || insideSubmodule || hybrid || encoderDecoder) {
        qiskit += "  ";
      }

      const gateParams = gate.options?.params || {};
      if (backendName === "statevector_simulator" && gate.name === "measure" && hybrid) {
        qiskit += "# ";
      }
      if (circuit.basicGates[gate.name]) {
        qiskit += "qc.";
      }

      let gateName = gateDef?.exportInfo?.qiskit?.name || gate.name;
      let qcAppend = false;
      let angleInTurns = false;
      if (gateName === "ms") {
        qcAppend = true;
        angleInTurns = true;
        gateName = "MSGate";
      } else if (gateName === "gpi" && isIonqNative) {
        qcAppend = true;
        angleInTurns = true;
        gateName = "GPIGate";
      } else if (gateName === "gpi2" && isIonqNative) {
        qcAppend = true;
        angleInTurns = true;
        gateName = "GPI2Gate";
      }

      if (qcAppend) qiskit += "append(";
      qiskit += `${gateName}(`;

      let argCount = 0;
      const ownDef = circuit.basicGates[gate.name] || circuit.customGates[gate.name];
      if (!circuit.basicGates[gate.name] && ownDef) {
        qiskit += "qc";
        argCount++;
      }
      const paramDef = ownDef?.params || [];
      for (const pName of paramDef) {
        if (argCount > 0) qiskit += ", ";
        if (gateParams[pName] !== undefined) {
          let valStr = parseAndFormatExpr(gateParams[pName], { handler: mathHandler });
          if (angleInTurns) valStr = `(${valStr}) / (2*np.pi)`;
          qiskit += fixPythonReserved(valStr);
        }
        argCount++;
      }
      if (gateName === "cu" && !gateParams.gamma && paramDef.length) {
        qiskit += ", 0";
        argCount++;
      }

      if (qcAppend) {
        if (argCount) qiskit += "), ";
        qiskit += "[" + gate.wires.map((w) => (exportAsGateName || insideSubmodule ? qubitLetter(w, cloned.numQubits) : w)).join(", ") + "]";
      } else {
        for (const w of gate.wires) {
          if (argCount > 0) qiskit += ", ";
          qiskit += (exportAsGateName || insideSubmodule) ? qubitLetter(w, cloned.numQubits) : `q[${w}]`;
          argCount++;
        }
      }

      if (gateName === "measure" && gate.options?.creg) {
        if (argCount > 0) qiskit += ", ";
        qiskit += `${gate.options.creg.name}[${gate.options.creg.bit}]`;
      }
      qiskit += ")";

      if (cond) {
        qiskit += `.c_if(${cond.creg}, ${cond.value})`;
      }
      qiskit += "\n";
    }
  }

  if (!circuitReplacement) {
    if (exportAsGateName) {
      qiskit += "\n";
    } else {
      qiskit += "\n";
      const execIndent = (hybrid || encoderDecoder) ? "  " : "";
      if (backendName === "statevector_simulator" && version >= 1) {
        qiskit += `${execIndent}qc.save_statevector()\n\n`;
      }
      if (encoderDecoder) {
        qiskit += `${execIndent}qc.measure_all(q)\n\n`;
      }
      if (needTranspile) {
        qiskit += `${execIndent}qc = transpile(qc, backend)\n`;
      }

      const appendPostExec = (provider) => {
        const useExecute = provider === "Aer" ? version < 1 : (provider !== "IONQ" && version < 1);
        let execBlock = useExecute
          ? `${execIndent}job = execute(qc, backend=backend${shots ? ", shots=shots" : ""})\n`
          : `${execIndent}job = backend.run(qc${shots ? ", shots=shots" : ""})\n`;
        execBlock += `${execIndent}job_result = job.result()\n`;

        if (hybrid) {
          if (provider === "Aer" && backendName === "statevector_simulator") {
            qiskit += execBlock + `${execIndent}state = job_result.get_statevector(qc).data\n\n`;
          } else if (costFunction.includes("state")) {
            qiskit += `${execIndent}qst = StateTomography(qc)\n`;
            qiskit += `${execIndent}qst_analysis = qst.run(backend).block_for_results()\n`;
            qiskit += `${execIndent}density = qst_analysis.analysis_results("state").value\n`;
            qiskit += `${execIndent}state = np.diag(density)\n\n`;
          } else {
            const cntExpr = provider === "IONQ" ? "job.get_counts()" : "job_result.get_counts(qc)";
            qiskit += execBlock + `${execIndent}counts = Counter(${cntExpr})\n\n`;
          }
          const cf = costFunction.trim() ? costFunction : "# CALCULATE COST HERE\ncost = 0";
          qiskit += adjustIndentation(cf, execIndent) + `\n${execIndent}return cost\n`;
        } else if (encoderDecoder) {
          qiskit += execBlock;
          qiskit += `${execIndent}counts = job_result.get_counts(qc)\n\n`;
          qiskit += `${execIndent}output_data_row = decode_output(counts, output_decoding, unpack_values=True)\n`;
          qiskit += `${execIndent}return output_data_row\n`;
        } else {
          qiskit += execBlock;
          const cntExpr = provider === "IONQ" ? "job.get_counts()" : "job_result.get_counts(qc)";
          qiskit += `${execIndent}print(${cntExpr})\n`;
        }
      };

      if (["Aer", "IBMQ", "IQM", "IONQ"].includes(providerName)) {
        appendPostExec(providerName);
      }

      if (hybrid) {
        const optimizer = circuit.options?.hybridOptions?.optimizer || "Powell";
        qiskit += `\nparams = np.array([${circuit.params.join(", ")}])\n\n`;
        qiskit += `minimum = minimize(objective_function, params, method="${optimizer}", tol=tolerance)\n`;
        qiskit += 'print("cost:", minimum.fun, "params:", minimum.x)\n';
      }
    }

    if (asJupyter) {
      return formatJupyterNotebook(qiskit, { packages: packageList });
    }
    qiskit = wrapPep723Script(qiskit, packageList);
  }

  return qiskit;
}

/**
 * NVIDIA CUDA-Q Python exporter.
 */
export function exportToCudaQ(circuit, options = {}, exportAsGateName, circuitReplacement, insideSubmodule) {
  const comment = options.comment;
  const decompose = !!options.decompose;
  const providerName = options.providerName || "";
  const asJupyter = options.asJupyter;
  const shots = options.shots || 1024;
  const hybrid = options.hybrid !== undefined ? options.hybrid : !!circuit.options?.hybrid;
  const encoderDecoder = options.encoderDecoder !== undefined ? options.encoderDecoder : !!circuit.options?.encoderDecoder;

  const costFunction = circuit.options?.hybridOptions?.costFunction?.python || "";
  const encoderDecoderOptions = circuit.options?.encoderDecoderOptions || {};
  const inputEncoding = encoderDecoderOptions.inputEncoding || {};
  const stateVector = options.stateVector !== undefined
    ? options.stateVector
    : Boolean(hybrid && costFunction.includes("state"));

  const packageList = [];
  const cloned = cloneDecomposedCircuit(circuit, decompose);
  let cudaq = formatCommentBlock(comment, "# ");
  const mathHandler = makePythonNumpyHandler(circuit, hybrid, true);
  const Proto = Object.getPrototypeOf(circuit);

  let identation = "";
  if (exportAsGateName) {
    cudaq += `@cudaq.kernel\ndef ${exportAsGateName}(`;
    const sigArgs = [
      ...(cloned.params || []).map((p) => `${p}: float`),
      ...Array.from({ length: cloned.numQubits }, (_, i) => `q_${i}: cudaq.qubit`)
    ];
    cudaq += `${sigArgs.join(", ")}):\n`;
    identation = "  ";
  } else if (!circuitReplacement) {
    const usedGates = cloned.usedGates();
    cudaq += "import cudaq\n";
    packageList.push("cudaq");
    if (hybrid) {
      cudaq += "from scipy.optimize import minimize\nfrom collections import Counter\n";
      packageList.push("scipy");
    }
    if (encoderDecoder) {
      cudaq += "from quantastica.encoder_decoder import encode_input, decode_output\n";
      packageList.push("quantastica-encoder-decoder");
    }
    cudaq += "import numpy as np\n\n";
    packageList.push("numpy");

    let gotCustomOps = false;
    for (const g of usedGates) {
      const ci = cloned.basicGates[g]?.exportInfo?.cudaq;
      if (ci?.matrix) {
        cudaq += `cudaq.register_operation("${ci.name || g}", np.array(${ci.matrix}))\n`;
        gotCustomOps = true;
      }
    }
    if (gotCustomOps) cudaq += "\n";

    if (providerName) cudaq += `cudaq.set_target("${providerName}")\n\n`;
    if (shots) cudaq += `shots = ${shots}\n\n`;

    const globalParams = cloned.options?.params || {};
    if (cloned.params.length) {
      cudaq += "params = [\n";
      cloned.params.forEach((gp, idx) => {
        const comma = idx < cloned.params.length - 1 ? "," : "";
        const valStr = parseAndFormatExpr(String(globalParams[gp]), { handler: mathHandler });
        cudaq += `  ${valStr}${comma} # ${gp}\n`;
      });
      cudaq += "]\n\n";
    }
    if (hybrid) {
      cudaq += `tolerance = ${cloned.options?.hybridOptions?.tolerance || "0.001"}\n\n`;
    }
    if (!decompose) {
      for (const usedName of usedGates) {
        if (!cloned.basicGates[usedName] && circuit.customGates[usedName]) {
          const sub = new Proto.constructor();
          sub.load(circuit.customGates[usedName]);
          cudaq += exportToCudaQ(sub, {
            comment: "", decompose: true, versionStr: options.versionStr, providerName: "",
            backendName: false, asJupyter: false, shots: null, hybrid: null,
            encoderDecoder: false, commentOutUnknownGates: options.commentOutUnknownGates
          }, usedName, circuitReplacement, insideSubmodule);
        }
      }
    }
    if (encoderDecoder) {
      identation += "  ";
      cudaq += formatEncoderDecoderDef(encoderDecoderOptions, identation);
    }

    const kArgs = (!exportAsGateName && cloned.params?.length) ? "params: list[float]" : "";
    cudaq += `${identation}@cudaq.kernel\n${identation}def circuit(${kArgs}):\n`;
    identation += "  ";
    cudaq += `${identation}q = cudaq.qvector(${cloned.numQubits})\n`;
    if (encoderDecoder) {
      cudaq += `${identation}input_data_row = ${buildInputRowDataExpr(inputEncoding)}\n`;
      cudaq += `${identation}input_qasm = encode_input(input_data_row, input_encoding)\n`;
      cudaq += `${identation}# !!! CREATE KERNEL FROM QASM: NOT SUPPORTED YET.\n`;
    }
  }

  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      const cond = gate.options?.condition?.creg ? gate.options.condition : null;
      const gateDef = cloned.getGateDef(gate.name);
      const cqInfo = gateDef?.exportInfo?.cudaq;
      let expanded = false;

      if (cqInfo?.replacement) {
        expanded = true;
        cudaq += `\n${identation}# ${gate.name}\n`;
        const repCirc = new Proto.constructor();
        const reps = Array.isArray(cqInfo.replacement) ? cqInfo.replacement : [cqInfo.replacement];
        for (const rep of reps) {
          const repParams = { ...(rep.params || {}) };
          if (gate.options?.params) {
            for (const pk of Object.keys(gate.options.params)) {
              if (Object.hasOwn(repParams, pk)) repParams[pk] = gate.options.params[pk];
            }
          }
          repCirc.appendGate(rep.name, gate.wires, { params: repParams, condition: cond });
        }
        cudaq += adjustIndentation(
          exportToCudaQ(repCirc, {
            comment: "", decompose: false, versionStr: options.versionStr, providerName: "", backendName: "",
            asJupyter: false, shots: null, hybrid: false, encoderDecoder: false,
            commentOutUnknownGates: options.commentOutUnknownGates
          }, false, true, !!exportAsGateName || !!insideSubmodule),
          identation
        );
      } else if (cqInfo?.equivalent) {
        expanded = true;
        cudaq += `\n${identation}# ${gate.name}\n`;
        const eqCirc = new Proto.constructor();
        const eqs = Array.isArray(cqInfo.equivalent) ? cqInfo.equivalent : [cqInfo.equivalent];
        for (const eq of eqs) {
          const gateWires = eq.wires.length > 1 ? gate.wires : gate.wires[eq.wires[0]];
          const eqParams = expandEquivalentParams(gate, eq);
          eqCirc.appendGate(eq.name, gateWires, { params: eqParams, condition: cond });
        }
        cudaq += adjustIndentation(
          exportToCudaQ(eqCirc, {
            comment: "", decompose: false, versionStr: options.versionStr, providerName: "", backendName: "",
            asJupyter: false, shots: null, hybrid: false, encoderDecoder: false,
            commentOutUnknownGates: options.commentOutUnknownGates
          }, false, true, !!exportAsGateName || !!insideSubmodule),
          identation
        );
      }

      if (expanded) continue;

      if (cond) {
        cudaq += `${identation}if ${cond.creg}:\n  `;
      }
      cudaq += identation;

      if (gate.name === "measure") {
        if (stateVector && hybrid) cudaq += "# ";
        if (cloned.gotClassicalControl() && gate.options?.creg) {
          cudaq += `${gate.options.creg.name} = `;
        }
      }
      if (cloned.basicGates[gate.name] && !cqInfo && options.commentOutUnknownGates) {
        cudaq += "# ";
      }

      let gateName = gate.name;
      let controlWiresCount = 0;
      if (cqInfo?.name) {
        gateName = cqInfo.name;
        if (cqInfo.adjoint) gateName += ".adj";
        if (cqInfo.controlled) {
          gateName += ".ctrl";
          controlWiresCount = cqInfo.controlWiresCount || 1;
        }
      }

      cudaq += `${gateName}(`;
      let argCount = 0;
      const gateParams = gate.options?.params || {};
      const paramDef = gateDef?.params || [];
      for (const pName of paramDef) {
        if (argCount > 0) cudaq += ", ";
        if (gateParams[pName] !== undefined) {
          let valStr = parseAndFormatExpr(String(gateParams[pName]), { handler: mathHandler });
          if (!exportAsGateName) {
            const gIdx = cloned.params.indexOf(valStr);
            if (gIdx >= 0) valStr = `params[${gIdx}]`;
          }
          cudaq += valStr;
        }
        argCount++;
      }
      if (gateName === "cu" && !gateParams.gamma && paramDef.length) {
        cudaq += ", 0";
        argCount++;
      }

      gate.wires.forEach((w, wIdx) => {
        if (argCount > 0) cudaq += ", ";
        if (wIdx === 0 && controlWiresCount) cudaq += "[";
        cudaq += (exportAsGateName || insideSubmodule) ? `q_${w}` : `q[${w}]`;
        if (wIdx === controlWiresCount - 1 && controlWiresCount) cudaq += "]";
        argCount++;
      });

      if (gateName === "measure" && gate.options?.creg) {
        if (argCount > 0) cudaq += ", ";
        cudaq += `${gate.options.creg.name}[${gate.options.creg.bit}]`;
      }
      cudaq += ")\n";
    }
  }

  if (!circuitReplacement) {
    if (exportAsGateName) {
      cudaq += "\n";
    } else {
      cudaq += "\n";
      if (encoderDecoder) cudaq += `${identation}mz()\n\n`;
      const tailIndent = `${hybrid ? "  " : ""}${encoderDecoder ? "  " : ""}`;
      const paramArg = cloned.params?.length ? ", params" : "";
      const execBlock = stateVector
        ? `${tailIndent}state = cudaq.get_state(circuit${paramArg})\n`
        : `${tailIndent}counts = cudaq.sample(circuit${paramArg}${shots ? ", shots_count=shots" : ""})\n`;

      if (hybrid) {
        cudaq += `def objective_function(params):\n${execBlock}`;
        if (!stateVector) cudaq += `${tailIndent}counts = Counter(dict(counts.items()))\n`;
        const cf = costFunction.trim() ? costFunction : "# CALCULATE COST HERE\ncost = 0";
        cudaq += adjustIndentation(cf, tailIndent) + `\n${tailIndent}return cost\n`;
        const optimizer = cloned.options?.hybridOptions?.optimizer || "Powell";
        cudaq += `\nminimum = minimize(objective_function, params, method="${optimizer}", tol=tolerance)\n`;
        cudaq += 'print("cost:", minimum.fun, "params:", minimum.x)\n';
      } else if (encoderDecoder) {
        cudaq += execBlock;
        cudaq += `${tailIndent}output_data_row = decode_output(counts, output_decoding, unpack_values=True)\n`;
        cudaq += `${tailIndent}return output_data_row\n`;
      } else {
        cudaq += execBlock + `${tailIndent}print(counts)\n`;
      }
    }
    if (asJupyter) return formatJupyterNotebook(cudaq, { packages: packageList });
    cudaq = wrapPep723Script(cudaq, packageList);
  }
  return cudaq;
}

/**
 * QuEST C exporter.
 */
export function exportToQuEST(circuit, options = {}, exportAsGateName, definedFunc = []) {
  const comment = options.comment;
  const decompose = options.decompose;
  const functions = ["unitary", "controlledUnitary"];
  const cloned = cloneDecomposedCircuit(circuit, decompose);
  let quest = formatCommentBlock(comment, "// ");

  for (let i = 0; i < circuit.numQubits; i++) {
    const row = circuit.gates[i] || [];
    for (const gate of row) {
      if (!gate || !circuit.basicGates[gate.name]) continue;
      const qi = circuit.basicGates[gate.name].exportInfo?.quest;
      if (qi && !definedFunc.includes(gate.name)) {
        if (functions.includes(qi.name) || qi.func) {
          definedFunc.push(gate.name);
        }
      }
    }
  }

  if (exportAsGateName) {
    quest += `Qureg ${exportAsGateName}(Qureg qubits`;
    for (let i = 0; i < cloned.numQubits; i++) quest += `, const int q${i}`;
    for (const p of (cloned.params || [])) quest += `, double ${p}`;
    quest += ") {\n";
  } else {
    quest += '#include <math.h>\n#include "QuEST.h"\n\n#ifndef M_PI\n#define M_PI 3.14159265\n#endif\n\n';
    const customQuEST = [];
    if (!decompose) {
      for (const usedName of cloned.usedGates()) {
        if (!cloned.basicGates[usedName] && circuit.customGates[usedName]) {
          const sub = new (Object.getPrototypeOf(circuit).constructor)();
          sub.load(circuit.customGates[usedName]);
          customQuEST.push(exportToQuEST(sub, { comment: "", decompose: false }, usedName, definedFunc));
        }
      }
    }

    for (const gateName of definedFunc) {
      const qi = circuit.basicGates[gateName]?.exportInfo?.quest;
      if (!qi) continue;
      if (qi.name === "unitary" || qi.name === "controlledUnitary") {
        const matrix = qi.matrix;
        const questParams = qi.params;
        quest += `void ${gateName}(Qureg qubits, const int ${qi.name === "controlledUnitary" ? "q1, const int q2" : "q"}`;
        if (questParams) {
          for (const qp of questParams) quest += `, double ${qp}`;
        }
        quest += ") {\n    ComplexMatrix2 u;\n";
        quest += `    u.r0c0 = (Complex) {.real=${matrix[0][0][0]}, .imag= ${matrix[0][0][1]}};\n`;
        quest += `    u.r0c1 = (Complex) {.real=${matrix[0][1][0]}, .imag= ${matrix[0][1][1]}};\n`;
        quest += `    u.r1c0 = (Complex) {.real=${matrix[1][0][0]}, .imag= ${matrix[1][0][1]}};\n`;
        quest += `    u.r1c1 = (Complex) {.real=${matrix[1][1][0]}, .imag= ${matrix[1][1][1]}};\n`;
        quest += `    ${qi.name}(qubits, ${qi.name === "controlledUnitary" ? "q1, q2" : "q"}, u);\n}\n\n`;
      } else if (qi.func) {
        quest += `${qi.func}\n\n`;
      }
    }

    for (const cq of customQuEST) quest += cq;
    quest += "int main(int argc, char *argv[]) {\n";
    quest += "    QuESTEnv env = createQuESTEnv();\n";
    quest += `    Qureg qubits = createQureg(${cloned.numQubits}, env);\n`;
    quest += `    int measured[${cloned.numQubits}];\n\n`;
  }

  quest += "\n";
  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < circuit.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      if (gate.options?.condition?.creg) {
        quest += `if(${gate.options.condition.creg}==${gate.options.condition.value}) {\n`;
      }

      const gateParams = gate.options?.params || {};
      const gateDef = circuit.basicGates[gate.name];
      if (gate.name === "measure") {
        quest += `    measured[${gate.wires[0]}] = measure(qubits, ${gate.wires[0]}`;
      } else if (gateDef) {
        const qInfo = gateDef.exportInfo.quest;
        const fnName = functions.includes(qInfo.name) ? gate.name : qInfo.name;
        quest += `    ${fnName}(qubits`;
        for (const w of gate.wires) quest += exportAsGateName ? `, q${w}` : `, ${w}`;
        if (qInfo.params) {
          if (qInfo.name === "compactUnitary") {
            quest += `, ${qInfo.params.alpha}, ${qInfo.params.beta}`;
          } else if ((qInfo.name === "phaseShift" || qInfo.name === "controlledPhaseShift") && qInfo.params.theta) {
            quest += `, ${qInfo.params.theta}`;
          }
        }
      } else {
        quest += `    qubits = ${gate.name}(qubits`;
        for (const w of gate.wires) quest += `, ${w}`;
      }

      const defObj = gateDef || circuit.customGates[gate.name];
      for (const pName of (defObj?.params || [])) {
        quest += `, ${gateParams[pName]}`;
      }
      quest += ");\n";

      if (gate.options?.condition?.creg) quest += "}\n";
    }
  }

  if (exportAsGateName) {
    quest += "\n    return qubits;\n}\n\n";
  } else {
    quest += "\n    destroyQureg(qubits, env);\n    destroyQuESTEnv(env);\n    return 0;\n}\n";
  }
  return quest;
}

/**
 * Rigetti PyQuil exporter.
 */
export function exportToPyquil(circuit, options = {}, exportAsGateName) {
  const comment = options.comment;
  const decompose = options.decompose;
  const lattice = options.lattice;
  const asQVM = options.asQVM;
  const asJupyter = options.asJupyter;
  const shots = options.shots || 1024;
  const hybrid = options.hybrid !== undefined ? options.hybrid : !!circuit.options?.hybrid;

  let version = parseFloat(options.versionStr || "2.12");
  if (Number.isNaN(version)) version = 2.1;

  const packageList = [];
  const cloned = cloneDecomposedCircuit(circuit, decompose);
  const mathHandler = makePythonNumpyHandler(circuit, hybrid, true);

  const importGatesArr = [];
  const defParams = [];
  let defGates = "";
  let defRun = "";
  let defArrays = "";
  const usedGates = cloned.usedGates();
  const gotMeasurement = cloned.gotMeasurement();
  const defGateNames = [];
  const defCircNames = [];

  for (const usedName of usedGates) {
    const basicGate = cloned.basicGates[usedName];
    if (!basicGate) continue;
    const pq = basicGate.exportInfo?.pyquil;
    const ql = basicGate.exportInfo?.quil;
    if (pq?.array) {
      let paramList = "";
      if (pq.params) {
        paramList = `, [${pq.params.map((pn) => {
          const defLine = `p_${pn} = Parameter('${pn}')`;
          if (!defParams.includes(defLine)) defParams.push(defLine);
          return `p_${pn}`;
        }).join(", ")}]`;
      }
      defRun += `p.inst(${pq.name}_defgate)\n`;
      defArrays += `${pq.name}_array = np.array(${pq.array})\n`;
      defGates += `${pq.name}_defgate = DefGate('${pq.name}', ${pq.name}_array${paramList})\n`;
      defGates += `${pq.name} = ${pq.name}_defgate.get_constructor()\n`;
      defGateNames.push(pq.name);
    } else if (pq) {
      let importName = pq.name;
      if (pq.replacement) {
        const bg = cloned.basicGates[pq.replacement.name];
        importName = bg?.exportInfo?.pyquil?.name || bg?.exportInfo?.quil?.name || "";
      }
      if (importName) importGatesArr.push(importName);
    } else if (ql && !ql.defgate) {
      let importName = ql.name;
      if (ql.replacement) {
        const bg = cloned.basicGates[ql.replacement.name];
        importName = bg?.exportInfo?.pyquil?.name || bg?.exportInfo?.quil?.name || "";
      }
      if (importName) importGatesArr.push(importName);
    }
  }

  let importGates = importGatesArr.join(", ");
  const gotConditions = cloned.gotClassicalControl();
  if (gotConditions) {
    if (importGates) importGates += ", ";
    importGates += version < 2 ? "FALSE, NOT, OR, AND" : "MOVE, NOT, IOR, AND";
  }

  let importsForDefgate = "";
  if (defGates) {
    importsForDefgate = version < 2.12
      ? "from pyquil.parameters import Parameter, quil_sin, quil_cos, quil_sqrt, quil_exp, quil_cis\nfrom pyquil.quilbase import DefGate"
      : "from pyquil.quilatom import Parameter, quil_sin, quil_cos, quil_sqrt, quil_exp, quil_cis\nfrom pyquil.quilbase import DefGate";
  }

  let pyquil = formatCommentBlock(comment, "# ");
  let indent = "";
  if (exportAsGateName) {
    const args = [
      ...cloned.params,
      ...Array.from({ length: cloned.numQubits }, (_, i) => `q${i}`)
    ].join(", ");
    pyquil += `def ${exportAsGateName}${args ? `(${args})` : ""}:\n`;
    indent = "  ";
  } else {
    packageList.push("pyquil");
    pyquil += version < 2
      ? "from pyquil.api import QVMConnection\nfrom pyquil.quil import Program\n"
      : "from pyquil import Program, get_qc\n";
    if (importGates) pyquil += `from pyquil.gates import ${importGates}\n`;
    if (importsForDefgate) pyquil += `${importsForDefgate}\n`;
    pyquil += "from functools import reduce\n";
    if (hybrid) {
      pyquil += "from scipy.optimize import minimize\nfrom collections import Counter\n";
      packageList.push("scipy");
    }
    pyquil += "import numpy as np\n";
    packageList.push("numpy");

    if (shots) pyquil += `\nshots = ${shots}\n`;

    const globalParams = circuit.options?.params || {};
    if (circuit.params.length) {
      pyquil += "\n";
      for (const gp of circuit.params) {
        pyquil += `${gp} = ${parseAndFormatExpr(globalParams[gp], { handler: mathHandler })}\n`;
      }
      pyquil += "\n";
    }
    if (hybrid) {
      pyquil += `tolerance = ${circuit.options?.hybridOptions?.tolerance || "0.001"}\n\n`;
    }
    if (defGates) {
      if (defParams.length) pyquil += `\n${defParams.join("\n")}\n`;
      pyquil += `\n${defArrays}\n\n${defGates}\n`;
    }
    pyquil += "\n";

    if (!decompose) {
      for (const usedName of usedGates) {
        if (!cloned.basicGates[usedName] && circuit.customGates[usedName]) {
          const sub = new (Object.getPrototypeOf(circuit).constructor)();
          sub.load(circuit.customGates[usedName]);
          pyquil += exportToPyquil(sub, { comment: "", decompose: false, versionStr: options.versionStr }, usedName);
          defCircNames.push(usedName);
        }
      }
    }
  }

  if (hybrid) {
    indent += "  ";
    pyquil += "def objective_function(params):\n";
  }

  if (version >= 2 && !exportAsGateName) {
    pyquil += (asQVM || lattice)
      ? `${indent}p = Program('PRAGMA INITIAL_REWIRING "PARTIAL"')\n\n`
      : `${indent}p = Program()\n\n`;
    let totalBits = cloned.cregTotalBits();
    if (gotConditions) totalBits += 1;
    if (totalBits) {
      pyquil += `${indent}ro = p.declare('ro', memory_type='BIT', memory_size=${totalBits})\n\n`;
    }
  } else {
    pyquil += `${indent}p = Program()\n\n`;
  }

  if (defRun) pyquil += `${indent}${defRun}\n`;

  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      let gateDef = cloned.getGateDef(gate.name);
      if (!gateDef) {
        pyquil += `${indent}# Export to pyquil WARNING: unknown gate "${gate.name}".`;
        continue;
      }

      let gateParams = gate.options?.params || {};
      if (gateDef.exportInfo?.pyquil?.replacement) {
        const rep = gateDef.exportInfo.pyquil.replacement;
        if (rep.params) gateParams = rep.params;
        gateDef = cloned.getGateDef(rep.name);
      } else if (gateDef.exportInfo?.quil?.replacement) {
        const rep = gateDef.exportInfo.quil.replacement;
        if (rep.params) gateParams = rep.params;
        gateDef = cloned.getGateDef(rep.name);
      }
      const quilInfo = gateDef?.exportInfo?.pyquil || gateDef?.exportInfo?.quil || null;
      const isDefGate = defGateNames.includes(quilInfo ? quilInfo.name : gate.name);

      let insideControl = false;
      if (gate.options?.condition?.creg) {
        insideControl = true;
        pyquil += "\n";
        const testBit = circuit.cregTotalBits();
        const condition = gate.options.condition;
        const conditionValue = condition.value || 0;
        const cregBase = circuit.cregBase(condition.creg);
        const bitRef = (b) => (version < 2 ? String(b) : `ro[${b}]`);

        if (conditionValue === 0) {
          const cregSize = circuit.cregs[condition.creg].length;
          if (version < 2) {
            pyquil += `${indent}p.inst(FALSE(${testBit}))\n`;
            for (let b = 0; b < cregSize; b++) pyquil += `${indent}p.inst(OR(${b + cregBase}, ${testBit}))\n`;
            pyquil += `${indent}p.inst(NOT(${testBit}))\n`;
          } else {
            pyquil += `${indent}p.inst(MOVE(ro[${testBit}], 0))\n`;
            for (let b = 0; b < cregSize; b++) pyquil += `${indent}p.inst(IOR(ro[${testBit}], ro[${b + cregBase}]))\n`;
            pyquil += `${indent}p.inst(NOT(ro[${testBit}]))\n`;
          }
          pyquil += `${indent}p.if_then(${bitRef(testBit)}, Program(`;
        } else {
          const bitStr = conditionValue.toString(2).split("").reverse().map((b) => parseInt(b, 10));
          const ones = bitStr.reduce((acc, v, idx) => (v ? [...acc, idx] : acc), []);
          if (ones.length === 1) {
            pyquil += `${indent}p.if_then(${bitRef(ones[0] + cregBase)}, Program(`;
          } else {
            if (version < 2) {
              pyquil += `${indent}p.inst(FALSE(${testBit}))\n`;
              ones.forEach((bIdx, k) => {
                pyquil += `${indent}p.inst(${k === 0 ? "OR" : "AND"}(${bIdx + cregBase}, ${testBit}))\n`;
              });
            } else {
              pyquil += `${indent}p.inst(MOVE(ro[${testBit}], 0))\n`;
              ones.forEach((bIdx, k) => {
                pyquil += `${indent}p.inst(${k === 0 ? "IOR" : "AND"}(ro[${testBit}], ro[${bIdx + cregBase}]))\n`;
              });
            }
            pyquil += `${indent}p.if_then(${bitRef(testBit)}, Program(`;
          }
        }
      } else {
        pyquil += `${indent}p.inst(`;
      }

      pyquil += quilInfo ? quilInfo.name : gate.name;
      let gotOpenBrace = false;
      const paramNames = quilInfo?.params?.length ? quilInfo.params : (gateDef?.params || []);
      if (paramNames.length) {
        pyquil += "(";
        gotOpenBrace = true;
        paramNames.forEach((pn, pIdx) => {
          if (pIdx > 0) pyquil += ", ";
          if (gateParams[pn] !== undefined) {
            pyquil += parseAndFormatExpr(gateParams[pn], { handler: mathHandler });
          }
        });
        pyquil += (version < 2 || isDefGate) ? ")" : ", ";
      }

      if (gate.wires.length) {
        if (version < 2 || !gotOpenBrace || isDefGate) {
          pyquil += "(";
        }
        let argCount = 0;
        for (const w of gate.wires) {
          if (argCount > 0) pyquil += ", ";
          pyquil += exportAsGateName ? `q${w}` : String(w);
          argCount++;
        }
        if (gate.name === "measure" && gate.options?.creg) {
          const targetBit = parseInt(gate.options.creg.bit, 10) || 0;
          const globalBit = targetBit + circuit.cregBase(gate.options.creg.name);
          if (argCount > 0) pyquil += ", ";
          pyquil += version < 2 ? String(globalBit) : `ro[${globalBit}]`;
        }
        pyquil += ")";
      }

      pyquil += ")";
      if (insideControl) pyquil += ")\n";
      pyquil += "\n";
    }
  }

  if (exportAsGateName) {
    pyquil += `${indent}return p\n\n`;
  } else {
    pyquil += "\n";
    const appendHybridCost = () => {
      const cf = circuit.options?.hybridOptions?.costFunction?.python || "";
      pyquil += `\n${indent}# CALCULATE COST HERE\n`;
      pyquil += adjustIndentation(cf.trim() ? cf : "cost = 0", indent);
      pyquil += `\n${indent}return cost\n`;
    };

    if (version < 2) {
      pyquil += `${indent}qvm = QVMConnection()\n`;
      if (hybrid) appendHybridCost();
      else pyquil += `${indent}print(qvm.run(p))\n`;
    } else {
      if (shots) pyquil += `${indent}p.wrap_in_numshots_loop(shots)\n\n`;
      const latticeName = lattice || (version < 2.1 ? `${circuit.numQubits}q-generic-qvm` : `${circuit.numQubits}q-qvm`);
      pyquil += `${indent}qc = get_qc('${latticeName}'${lattice ? `, as_qvm=${asQVM ? "True" : "False"}` : ""})\n`;
      if (lattice) {
        pyquil += `${indent}ep = qc.compile(p)\n`;
        if (gotMeasurement) {
          pyquil += `${indent}results_list = qc.run(ep).readout_data.get("ro")\n`;
          pyquil += `${indent}results = list(map(lambda arr: reduce(lambda x, y: str(x) + str(y), arr[::-1], ""), results_list))\n`;
          if (hybrid) {
            pyquil += `${indent}counts = Counter(dict(zip(results,[results.count(i) for i in results])))\n`;
            appendHybridCost();
          } else {
            pyquil += `${indent}counts = dict(zip(results,[results.count(i) for i in results]))\n${indent}print(counts)\n`;
          }
        } else if (hybrid) {
          pyquil += `${indent}counts = Counter(dict(zip(results,[results.count(i) for i in results])))\n`;
          appendHybridCost();
        } else {
          pyquil += `${indent}print(qc.run(ep).readout_data.get("ro"))\n`;
        }
      } else {
        pyquil += `${indent}results_list = qc.run(p).readout_data.get("ro")\n`;
        pyquil += `${indent}results = list(map(lambda arr: reduce(lambda x, y: str(x) + str(y), arr[::-1], ""), results_list))\n`;
        if (hybrid) {
          pyquil += `${indent}counts = Counter(dict(zip(results,[results.count(i) for i in results])))\n`;
          appendHybridCost();
        } else if (gotMeasurement) {
          pyquil += `${indent}counts = dict(zip(results,[results.count(i) for i in results]))\n${indent}print(counts)\n`;
        } else {
          pyquil += `${indent}print(results)\n`;
        }
      }
    }

    if (hybrid) {
      const opt = circuit.options?.hybridOptions?.optimizer || "Powell";
      pyquil += `\nparams = np.array([${circuit.params.join(", ")}])\n\n`;
      pyquil += `minimum = minimize(objective_function, params, method="${opt}", tol=tolerance)\n`;
      pyquil += 'print("cost:", minimum.fun, "params:", minimum.x)\n';
    }
  }

  if (asJupyter) return formatJupyterNotebook(pyquil, { packages: packageList });
  return wrapPep723Script(pyquil, packageList);
}

/**
 * Atos myQLM / AQASM & PyAQASM exporter.
 */
export function exportToAQASM(circuit, options = {}, isExportPyAQASM, exportAsGateName, indentDepth = 0) {
  const decompose = options.decompose;
  const asJupyter = options.asJupyter;
  const shots = options.shots || 1024;
  const hybrid = isExportPyAQASM
    ? (options.hybrid !== undefined ? options.hybrid : !!circuit.options?.hybrid)
    : false;

  const cloned = cloneDecomposedCircuit(circuit, !!decompose);
  const tempCircuit = cloneDecomposedCircuit(circuit, !!decompose);
  const globalParams = circuit.options?.params || {};
  const mathHandler = makeGlobalParamSubstHandler(circuit, globalParams, true);

  if (!isExportPyAQASM && !decompose) {
    const gatesToAdd = [];
    for (let column = tempCircuit.numCols() - 1; column >= 0; column--) {
      for (let wire = 0; wire < tempCircuit.numQubits; wire++) {
        const gate = tempCircuit.gates[wire]?.[column];
        if (gate && gate.connector === 0 && !tempCircuit.basicGates[gate.name]) {
          const decSub = tempCircuit.decomposeGateAt(column, wire);
          for (let dc = 0; dc < decSub.numCols(); dc++) {
            for (let dw = 0; dw < decSub.numQubits; dw++) {
              const sg = decSub.getGateAt(dc, dw);
              if (sg && sg.connector === 0) gatesToAdd.push(sg);
            }
          }
          for (const row of cloned.gates) {
            for (const gRem of row) {
              if (gRem && gRem.name === gate.name) cloned.removeGate(gRem.id);
            }
          }
        }
      }
    }
    for (const gAdd of gatesToAdd) {
      cloned.insertGate(gAdd.name, gAdd.column, gAdd.wires, gAdd.options);
    }
  }

  let aqasm = "";
  let depth = indentDepth || 0;
  let indent = getIndent(depth);
  const usedGates = cloned.usedGates();
  let submoduleCount = 0;
  let args = "";

  if (!isExportPyAQASM) {
    aqasm += `${indent}BEGIN\n${indent}qubits ${cloned.numQubits}\n`;
    if (cloned.cregs) {
      let cregLength = 0;
      for (const bits of Object.values(cloned.cregs)) cregLength += bits.length;
      aqasm += `${indent}cbits ${cregLength}\n`;
    }
  } else if (exportAsGateName) {
    args = [
      ...cloned.params,
      ...Array.from({ length: cloned.numQubits }, (_, i) => qubitLetter(i, cloned.numQubits))
    ].join(", ");
  } else {
    aqasm += `${indent}from qat.lang.AQASM import *\n`;
    aqasm += `${indent}from qat.qpus import get_default_qpu\n`;
    aqasm += `${indent}from collections import Counter\n`;
    if (hybrid) aqasm += `${indent}from scipy.optimize import minimize\n`;
    aqasm += `${indent}import numpy as np\n\n`;

    let unsupportedDefs = "";
    for (const usedName of usedGates) {
      const bg = cloned.basicGates[usedName];
      if (bg) {
        if (!decompose && bg.exportInfo?.aqasm?.array) {
          const ua = bg.exportInfo.aqasm;
          const gateUnitary = `${usedName}_gate`;
          const pStr = (ua.params || []).map((pn) => `${indent}p_${pn}`).join(", ");
          aqasm += `${indent}def ${gateUnitary}(${pStr}):\n${getIndent(depth + 1)}return np.array(${ua.array})\n\n`;
          const floatTypes = (ua.params || []).map(() => "float").join(", ");
          const arity = bg.matrix ? Math.round(Math.log2(bg.matrix.length)) : 1;
          unsupportedDefs += `${usedName} = AbstractGate("${usedName}", [${floatTypes}], matrix_generator=${gateUnitary}, arity=${arity})\n`;
        }
      } else if (circuit.customGates[usedName]) {
        const sub = new (Object.getPrototypeOf(circuit).constructor)();
        sub.load(circuit.customGates[usedName]);
        aqasm += exportToAQASM(sub, { comment: "", decompose: true, asJupyter: false, shots: null, hybrid: false }, isExportPyAQASM, usedName, depth);
        submoduleCount++;
      }
    }
    aqasm += unsupportedDefs + "\n";
    if (shots) aqasm += `${indent}shots = ${shots}\n\n`;
    aqasm += `${indent}program = Program()\n${indent}qubits_reg = program.qalloc(${cloned.numQubits})\n`;
    for (const [cregName, bits] of Object.entries(cloned.cregs)) {
      aqasm += `${indent}${cregName} = program.calloc(${bits.length})\n`;
    }
    aqasm += "\n";
    if (circuit.params.length) {
      for (const gp of circuit.params) {
        aqasm += `${gp} = ${parseAndFormatExpr(globalParams[gp], { handler: mathHandler })}\n`;
      }
      aqasm += "\n";
    }
    if (hybrid) {
      aqasm += `${indent}tolerance = ${circuit.options?.hybridOptions?.tolerance || "0.001"}\n\n`;
    }
  }

  if (exportAsGateName) {
    aqasm += `def ${exportAsGateName}${args ? `(${args})` : ""}:\n`;
    depth++;
    indent = getIndent(depth);
    aqasm += `${indent}circuit = QRoutine()\n`;
  } else if (hybrid) {
    aqasm += "def objective_function(params):\n";
    depth++;
    indent = getIndent(depth);
  }

  if (!exportAsGateName && submoduleCount) {
    aqasm += "\n";
    for (const usedName of usedGates) {
      if (!cloned.basicGates[usedName] && circuit.customGates[usedName]) {
        aqasm += `${indent}${usedName}(`;
      }
    }
  }

  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      const gateDef = cloned.getGateDef(gate.name);
      const gateParams = gate.options?.params || {};
      let name = "";

      if (gate.name === "measure") name = isExportPyAQASM ? "program.measure" : "MEAS";
      if (gate.name === "reset") name = isExportPyAQASM ? "program.reset" : "RESET";

      const ai = gateDef?.exportInfo?.aqasm;
      if (ai?.name) {
        let baseName = ai.name;
        if (gateDef.params?.length) {
          for (const param of gateDef.params) {
            const pVal = parseAndFormatExpr(gateParams[param], { handler: mathHandler });
            baseName = `${ai.name}${isExportPyAQASM ? `(${pVal})` : `[${pVal}]`}`;
          }
        }
        if (ai.controlled && ai.dagger) {
          name += isExportPyAQASM ? `${baseName}.dag().ctrl()` : `CTRL(DAG(${baseName}))`;
        } else if (ai.controlled) {
          name += isExportPyAQASM ? `${baseName}.ctrl()` : `CTRL(${baseName})`;
        } else if (ai.dagger) {
          name += isExportPyAQASM ? `${baseName}.dag()` : `DAG(${baseName})`;
        } else {
          name += baseName;
        }
      } else if (ai?.matrix) {
        if (!isExportPyAQASM) {
          const rows = ai.matrix.map((row) => {
            const cells = row.map((el) => {
              let expr = String(el);
              if (ai.params) {
                for (const pn of ai.params) {
                  if (expr.includes(pn) && gateParams[pn] !== undefined) {
                    expr = expr.replace(pn, gateParams[pn]);
                  }
                }
              }
              const val = evalMathString(expr, globalParams);
              const re = typeof val === "object" ? val.re : val;
              const im = typeof val === "object" ? val.im : 0;
              return `(${re}, ${im})`;
            });
            return `[${cells.join(" ")}]`;
          });
          name = `[${rows.join(" ")}]`;
        } else {
          const pVals = (gateDef.params || []).map((pn) => parseAndFormatExpr(gateParams[pn], { handler: mathHandler }));
          name += `${gate.name}(${pVals.join(", ")})`;
        }
      }

      aqasm += indent + name + (isExportPyAQASM ? "(" : " ");
      aqasm += gate.wires.map((w) => {
        if (!isExportPyAQASM) return `q[${w}]`;
        return exportAsGateName ? qubitLetter(w, cloned.numQubits) : `qubits_reg[${w}]`;
      }).join(", ");

      if (gate.options?.creg) {
        aqasm += `, ${gate.options.creg.name}[${gate.options.creg.bit}]`;
      }
      if (isExportPyAQASM) aqasm += ")";
      aqasm += "\n";
    }
  }

  if (exportAsGateName) {
    aqasm += `${indent}return circuit\n\n`;
  }
  if (!isExportPyAQASM) {
    aqasm += "END";
  } else if (!exportAsGateName) {
    aqasm += `${indent}\n`;
    aqasm += `${indent}circuit = program.to_circ()\n`;
    aqasm += `${indent}job = circuit.to_job(nbshots=shots, aggregate_data=False)\n`;
    aqasm += `${indent}qpu = get_default_qpu()\n`;
    aqasm += `${indent}job_result = qpu.submit(job)\n`;
    aqasm += `${indent}counts = Counter()\n\n`;
    aqasm += `${indent}for state in job_result:\n`;
    aqasm += `${indent}    string_state = str(state.state)\n`;
    aqasm += `${indent}    string_state = string_state[string_state.find('|') + 1: string_state.find('>')]\n`;
    aqasm += `${indent}    string_state = string_state[::-1]\n`;
    aqasm += `${indent}    counts[string_state] += 1\n\n`;

    if (hybrid) {
      const cf = circuit.options?.hybridOptions?.costFunction?.python || "";
      aqasm += `${indent}# CALCULATE COST HERE\n`;
      aqasm += adjustIndentation(cf.trim() ? cf : "cost = 0", indent);
      aqasm += `\n${indent}return cost\n`;
      const opt = circuit.options?.hybridOptions?.optimizer || "Powell";
      aqasm += `\nparams = np.array([${circuit.params.join(", ")}])\n\n`;
      aqasm += `minimum = minimize(objective_function, params, method="${opt}", tol=tolerance)\n`;
      aqasm += 'print("cost:", minimum.fun, "params:", minimum.x)\n';
    } else {
      aqasm += `${indent}print(counts)`;
    }
  }

  if (asJupyter && isExportPyAQASM) {
    return formatJupyterNotebook(aqasm);
  }
  return aqasm;
}

/**
 * Google Cirq exporter.
 */
export function exportToCirq(circuit, options = {}, exportAsGateName) {
  const comment = options.comment;
  const decompose = options.decompose;
  const asJupyter = options.asJupyter;
  const shots = options.shots !== undefined ? options.shots : 1024;
  const exportTfq = options.exportTfq;
  const platform = exportTfq ? "TFQ" : "cirq";

  let version = parseFloat(options.versionStr || "0.7");
  if (Number.isNaN(version)) version = 0.7;

  const packageList = [];
  const cloned = cloneDecomposedCircuit(circuit, decompose);
  let cirq = formatCommentBlock(comment, "# ");
  const mathHandler = makePythonNumpyHandler(circuit, false, false);
  let indent = "";

  if (exportAsGateName) {
    const args = [
      ...cloned.params,
      ...Array.from({ length: cloned.numQubits }, (_, i) => qubitLetter(i, cloned.numQubits))
    ].join(", ");
    cirq += `def ${exportAsGateName}${args ? `(${args})` : ""}:\n    return [\n`;
    indent = "        ";
  } else {
    if (exportTfq) {
      cirq += "import tensorflow_quantum as tfq\n";
      packageList.push("tensorflow", "tensorflow-quantum");
    }
    cirq += "import cirq\nimport numpy as np\nfrom functools import reduce\n\n";
    packageList.push("cirq", "numpy");

    const globalParams = circuit.options?.params || {};
    if (circuit.params.length) {
      for (const gp of circuit.params) {
        cirq += `${gp} = ${parseAndFormatExpr(globalParams[gp], { handler: mathHandler })}\n`;
      }
      cirq += "\n";
    }

    const usedGates = cloned.usedGates();
    if (!decompose) {
      for (const usedName of usedGates) {
        if (!cloned.basicGates[usedName] && circuit.customGates[usedName]) {
          const sub = new (Object.getPrototypeOf(circuit).constructor)();
          sub.load(circuit.customGates[usedName]);
          cirq += exportToCirq(sub, { comment: "", decompose: true, versionStr: options.versionStr }, usedName);
        }
      }
    }

    let defGates = "";
    for (const usedName of usedGates) {
      const bg = cloned.basicGates[usedName];
      if (!bg?.exportInfo?.cirq) continue;
      let ci = bg.exportInfo.cirq;
      let isReplaced = false;
      if (ci.replacement) {
        ci = cloned.getGateDef(ci.replacement.name)?.exportInfo?.cirq;
        isReplaced = true;
      }
      if (ci?.array && !exportTfq) {
        const defName = isReplaced ? ci.name : usedName;
        if (!defGates.includes(defName)) {
          const pArgs = (ci.params || []).map((pn) => `p_${pn}`).join(", ");
          defGates += `def ${defName}(${pArgs}):\n`;
          if (bg.matrix?.length) {
            if (version < 0.7) {
              if (bg.matrix.length === 2) defGates += `    return cirq.SingleQubitMatrixGate(np.array(${ci.array}))\n`;
              else if (bg.matrix.length === 4) defGates += `    return cirq.TwoQubitMatrixGate(np.array(${ci.array}))\n`;
              else defGates += `    # Export to ${platform} WARNING: Cannot define ${bg.matrix.length} x ${bg.matrix.length} matrix gate\n`;
            } else {
              defGates += `    return cirq.MatrixGate(np.array(${ci.array}))\n`;
            }
          }
          defGates += "\n";
        }
      }
    }
    cirq += defGates;

    cirq += exportTfq
      ? `q = cirq.GridQubit.rect(1, ${cloned.numQubits})\n\n`
      : `q = [cirq.NamedQubit('q' + str(i)) for i in range(${cloned.numQubits})]\n\n`;
    cirq += version < 0.7 ? "circuit = cirq.Circuit.from_ops(\n" : "circuit = cirq.Circuit(\n";
    indent = "    ";
  }

  const numCols = cloned.numCols();
  let gateCounter = 0;
  let multishotKeys = "";
  let noTfqSupport = false;

  for (let column = 0; column < numCols; column++) {
    for (let wire = 0; wire < circuit.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      if (gateCounter > 0) {
        cirq += ",";
        if (exportTfq && noTfqSupport) {
          cirq += `${indent}# Export to TFQ WARNING: Gate not yet supported by Tensorflow Quantum`;
        }
        cirq += "\n";
      }

      let gateDef = cloned.getGateDef(gate.name);
      let gateParams = gate.options?.params || {};
      let cirqInfo = null;
      let isControlledGate = false;
      const isBasicGate = !!cloned.basicGates[gate.name];

      if (!gateDef) {
        cirq += `${indent}# Export to ${platform} WARNING: unknown gate "${gate.name}".`;
        continue;
      }

      if (gateDef.exportInfo?.cirq) {
        noTfqSupport = !!gateDef.exportInfo.cirq.notTfqSupported;
        if (gateDef.exportInfo.cirq.replacement) {
          const rep = gateDef.exportInfo.cirq.replacement;
          if (rep.params) gateParams = rep.params;
          isControlledGate = rep.type === "controlled";
          noTfqSupport = !!rep.notTfqSupported;
          gateDef = cloned.getGateDef(rep.name);
        }
        cirqInfo = gateDef?.exportInfo?.cirq || null;
      }

      gateCounter++;
      if (gate.options?.condition?.creg) {
        cirq += `${indent}# Export to ${platform} WARNING: classical control not implemented yet.\n`;
      }

      const paramDef = gate.name === "yy" ? [] : (gateDef?.params || []);
      let paramString = "";
      if (paramDef.length) {
        const vals = paramDef.map((pn) => {
          let expr = gateParams[pn];
          if (expr === undefined && gate.options?.params) {
            const firstKey = Object.keys(gate.options.params)[0];
            expr = gate.options.params[firstKey];
          }
          return expr !== undefined ? parseAndFormatExpr(expr, { handler: mathHandler }) : "";
        });
        paramString = `(${vals.join(", ")}${isBasicGate ? ")" : ", "}`;
      }

      if (cirqInfo) {
        const addBraces = cirqInfo.name.includes("**");
        const targetName = (exportTfq && cirqInfo.tfqReplacement?.name) ? `cirq.${cirqInfo.tfqReplacement.name}` : `${cirqInfo.array ? "" : "cirq."}${cirqInfo.name}`;
        cirq += indent + (addBraces ? `(${targetName})` : targetName);
      } else {
        cirq += `${indent}${gate.name}`;
      }

      cirq += paramString;
      if (isControlledGate) cirq += ".controlled().on(";
      else if (isBasicGate) cirq += "(";

      let argCount = 0;
      for (const w of gate.wires) {
        if (argCount > 0) cirq += ", ";
        cirq += exportAsGateName ? qubitLetter(w, cloned.numQubits) : `q[${w}]`;
        argCount++;
      }

      if (gate.name === "measure" && gate.options?.creg) {
        if (argCount > 0) cirq += ", key=";
        const keyToken = `'${gate.options.creg.name}${gate.options.creg.bit}'`;
        cirq += keyToken;
        multishotKeys += (column === numCols - 1 && wire === circuit.numQubits - 1) ? keyToken : `${keyToken}, `;
      }
      cirq += ")";
    }
  }

  if (exportTfq && noTfqSupport) {
    cirq += `${indent}# Export to TFQ WARNING: Gate not yet supported by Tensorflow Quantu`;
  }

  if (!exportAsGateName) {
    cirq += "\n)\n\n";
    if (!exportTfq) {
      cirq += `simulator = cirq.Simulator()\nresult = simulator.run(circuit, repetitions=${shots})\n`;
      cirq += `result_dict = dict(result.multi_measurement_histogram(keys=[${multishotKeys}]))\n`;
      cirq += "keys = list(map(lambda arr: reduce(lambda x, y: str(x) + str(y), arr[::-1]), result_dict.keys()))\n";
      cirq += "counts = dict(zip(keys,[value for value in result_dict.values()]))\nprint(counts)";
    }
    if (asJupyter) return formatJupyterNotebook(cirq, { packages: packageList });
    cirq = wrapPep723Script(cirq, packageList);
  } else {
    cirq += "\n    ]\n\n";
  }
  return cirq;
}

/**
 * TensorFlow Quantum exporter.
 */
export function exportToTFQ(circuit, options = {}, exportAsGateName) {
  const shots = options.shots !== undefined ? options.shots : 1024;
  let tfq = exportToCirq(circuit, {
    comment: options.comment,
    decompose: options.decompose,
    versionStr: options.versionStr,
    asJupyter: false,
    shots,
    exportTfq: true
  }, exportAsGateName);

  tfq += `results_list = tfq.layers.Sample()(circuit, repetitions=${shots}).to_list()[0]\n`;
  tfq += "results = list(map(lambda arr: reduce(lambda x, y: str(x) + str(y), arr[::-1]), results_list))\n";
  tfq += "counts = dict(zip(results,[results.count(i) for i in results]))\nprint(counts)";

  if (options.asJupyter) return formatJupyterNotebook(tfq);
  return tfq;
}

/**
 * Microsoft Q# exporter.
 */
export function exportToQSharp(circuit, options = {}, exportAsGateName) {
  const decompose = options.decompose;
  const asJupyter = options.asJupyter;
  const operationName = options.circuitName || "Circuit";
  let indentDepth = options.indentDepth || 0;

  const mathToStringHandler = (node) => {
    if (node.isSymbolNode && node.name === "pi") return "PI()";
    if (node.isConstantNode && Number.isInteger(node.value)) return node.value.toFixed(1);
    return undefined;
  };

  const cloned = cloneDecomposedCircuit(circuit, decompose);
  let qsharp = "";
  let indent = getIndent(indentDepth);

  if (!exportAsGateName) {
    if (!asJupyter) {
      qsharp += "namespace Quantum {\n";
      indentDepth++;
      indent = getIndent(indentDepth);
    }
    qsharp += `${indent}open Microsoft.Quantum.Intrinsic;\n`;
    qsharp += `${indent}open Microsoft.Quantum.Canon;\n`;
    qsharp += `${indent}open Microsoft.Quantum.Math;\n`;
    qsharp += `${indent}open Microsoft.Quantum.Convert;\n\n`;
    qsharp += `${indent}function SetBitValue(reg: Int, bit: Int, value: Bool): Int {\n`;
    qsharp += `${indent}    if(value) {\n${indent}        return reg ||| (1 <<< bit);\n${indent}    } else {\n${indent}        return reg &&& ~~~(1 <<< bit);\n${indent}    }\n${indent}}\n${indent}\n`;
  }

  if (exportAsGateName) {
    const args = [
      ...cloned.params,
      ...Array.from({ length: cloned.numQubits }, (_, i) => `${qubitLetter(i, cloned.numQubits)}: Qubit`)
    ].join(", ");
    qsharp += `${indent}operation ${exportAsGateName}${args ? `(${args})` : ""}`;
  } else {
    if (!decompose) {
      for (const usedName of cloned.usedGates()) {
        if (!cloned.basicGates[usedName] && circuit.customGates[usedName]) {
          const sub = new (Object.getPrototypeOf(circuit).constructor)();
          sub.load(circuit.customGates[usedName]);
          qsharp += exportToQSharp(sub, {
            comment: "", decompose: true, versionStr: options.versionStr,
            asJupyter: false, circuitName: null, indentDepth
          }, exportAsGateName);
        }
      }
    }
    qsharp += `${indent}operation ${operationName}()`;
  }

  indentDepth++;
  indent = getIndent(indentDepth);

  const cregNames = Object.keys(cloned.cregs);
  if (cregNames.length) {
    qsharp += ` : (${cregNames.map(() => "Int").join(", ")})`;
  } else {
    qsharp += " : Unit";
  }
  qsharp += " {\n";

  for (const cregName of cregNames) {
    qsharp += `${indent}mutable ${cregName} = 0;\n`;
  }

  const qregName = "qubits";
  if (!exportAsGateName) {
    qsharp += `${indent}using(${qregName} = Qubit[${cloned.numQubits}]) {\n`;
    indentDepth++;
    indent = getIndent(indentDepth);
  }

  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      let gateDef = cloned.getGateDef(gate.name);
      if (!gateDef) continue;

      let gateParams = gate.options?.params || {};
      if (gateDef.exportInfo?.qsharp?.replacement) {
        const rep = gateDef.exportInfo.qsharp.replacement;
        if (rep.params) gateParams = rep.params;
        gateDef = cloned.getGateDef(rep.name);
      }
      const qsharpInfo = gateDef?.exportInfo?.qsharp || null;
      const isControlledGate = !!(gateDef?.drawingInfo?.root && gate.name !== "cx" && gate.name !== "ccx");

      const paramString = (gateDef.params || [])
        .filter((pn) => gateParams[pn] !== undefined)
        .map((pn) => parseAndFormatExpr(gateParams[pn], { handler: mathToStringHandler }))
        .join(", ");

      if (gate.name === "measure") {
        if (gate.options?.creg) {
          const targetQ = exportAsGateName ? qubitLetter(gate.wires[0], cloned.numQubits) : `${qregName}[${gate.wires[0]}]`;
          qsharp += `${indent}set ${gate.options.creg.name} = SetBitValue(${gate.options.creg.name}, ${gate.options.creg.bit}, ResultAsBool(M(${targetQ})));\n`;
        } else {
          qsharp += `${indent}// Export to qsharp WARNING: missing destination register\n`;
        }
      } else {
        qsharp += indent;
        const cond = gate.options?.condition?.creg ? gate.options.condition : null;
        if (cond) {
          qsharp += `if(${cond.creg} == ${cond.value}) {\n`;
          indentDepth++;
          indent = getIndent(indentDepth);
          qsharp += indent;
        }
        qsharp += `${qsharpInfo ? qsharpInfo.name : gate.name}(`;
        let wireIdx = 0;
        if (isControlledGate) {
          qsharp += `[${exportAsGateName ? qubitLetter(gate.wires[0], cloned.numQubits) : `${qregName}[${gate.wires[0]}]`}], (`;
          wireIdx = 1;
        }
        if (paramString) qsharp += `${paramString}, `;
        qsharp += gate.wires.slice(wireIdx).map((w) => (exportAsGateName ? qubitLetter(w, cloned.numQubits) : `${qregName}[${w}]`)).join(", ");
        if (isControlledGate) qsharp += ")";
        qsharp += ");\n";
        if (cond) {
          indentDepth--;
          indent = getIndent(indentDepth);
          qsharp += `${indent}}\n`;
        }
      }
    }
  }

  if (!exportAsGateName) {
    qsharp += `${indent}ResetAll(${qregName});\n`;
    indentDepth--;
    indent = getIndent(indentDepth);
    qsharp += `${indent}}\n`;
  }
  if (cregNames.length) {
    qsharp += `${indent}return (${cregNames.join(", ")});\n`;
  }
  indentDepth--;
  indent = getIndent(indentDepth);
  qsharp += `${indent}}\n`;
  if (!exportAsGateName && !asJupyter) qsharp += "}\n";
  else if (exportAsGateName) qsharp += "\n";

  if (asJupyter) {
    return formatJupyterNotebook(qsharp, {
      displayName: "Q#",
      language: "qsharp",
      kernelName: "iqsharp",
      languageInfo: { name: "" },
      extraTailCells: [`%simulate ${operationName}`]
    });
  }
  return qsharp;
}

/**
 * AWS Braket Python exporter.
 */
export function exportToBraket(circuit, options = {}, exportAsGateName) {
  const decompose = options.decompose;
  const asJupyter = options.asJupyter;
  const shots = options.shots || 1024;
  const hybrid = options.hybrid !== undefined ? options.hybrid : !!circuit.options?.hybrid;
  let indentDepth = options.indentDepth || 0;

  const cloned = cloneDecomposedCircuit(circuit, decompose);
  const mathHandler = makePythonNumpyHandler(circuit, hybrid, true);
  let braket = "";
  let indent = getIndent(indentDepth);
  const usedGates = cloned.usedGates();

  let args = "";
  if (exportAsGateName) {
    args = [
      ...Array.from({ length: cloned.numQubits }, (_, i) => qubitLetter(i, cloned.numQubits)),
      ...cloned.params
    ].join(", ");
  } else {
    braket += `${indent}import numpy as np\n${indent}from braket.devices import LocalSimulator\n${indent}from braket.circuits import Circuit\n${indent}from collections import Counter\n`;
    if (hybrid) braket += `${indent}from scipy.optimize import minimize\n`;
    braket += "\n";
    if (shots) braket += `${indent}shots = ${shots}\n\n`;

    const globalParams = circuit.options?.params || {};
    if (circuit.params.length) {
      for (const gp of circuit.params) {
        braket += `${gp} = ${parseAndFormatExpr(globalParams[gp], { handler: mathHandler })}\n`;
      }
      braket += "\n";
    }
    if (hybrid) {
      braket += `${indent}tolerance = ${circuit.options?.hybridOptions?.tolerance || "0.001"}\n\n`;
    }
  }

  let submoduleCount = 0;
  for (const usedName of usedGates) {
    const bg = cloned.basicGates[usedName];
    if (bg) {
      const bi = bg.exportInfo?.braket;
      if (!decompose && bi?.array) {
        if (bi.name === "unitary") {
          const pArgs = (bi.params || []).map((pn) => `${indent}p_${pn}`).join(", ");
          braket += `${indent}def ${usedName}_unitary(${pArgs}):\n`;
          braket += `${getIndent(indentDepth + 1)}return np.array(${bi.array});\n\n`;
        }
      }
    } else if (circuit.customGates[usedName]) {
      const sub = new (Object.getPrototypeOf(circuit).constructor)();
      sub.load(circuit.customGates[usedName]);
      braket += exportToBraket(sub, {
        comment: "", decompose: true, versionStr: options.versionStr,
        asJupyter: false, shots: null, hybrid: false, encoderDecoder: false, indentDepth
      }, usedName);
      submoduleCount++;
    }
  }

  if (exportAsGateName) {
    braket += `def ${exportAsGateName}${args ? `(${args})` : ""}:\n`;
    indentDepth++;
    indent = getIndent(indentDepth);
  } else if (hybrid) {
    braket += "def objective_function(params):\n";
    indentDepth++;
    indent = getIndent(indentDepth);
  }

  braket += `${indent}circuit = Circuit()\n`;
  if (!exportAsGateName && submoduleCount) {
    braket += "\n";
    for (const usedName of usedGates) {
      if (!cloned.basicGates[usedName] && circuit.customGates[usedName]) {
        braket += `${indent}circuit.register_subroutine(${usedName})\n`;
      }
    }
    braket += "\n";
  }

  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      const gateDef = cloned.getGateDef(gate.name);
      const bi = gateDef?.exportInfo?.braket || null;
      if (!bi && !cloned.customGates[gate.name]) {
        braket += `${indent}# Unsupported gate "${gate.name}".\n`;
        continue;
      }

      let gateParams = gate.options?.params || {};
      let paramDef = gateDef?.params || [];
      let gateName = gate.name;
      let isUnitary = false;
      if (bi) {
        if (bi.params) {
          if (Array.isArray(bi.params)) {
            paramDef = bi.params;
          } else {
            gateParams = bi.params;
            paramDef = Object.keys(gateParams);
          }
        }
        if (bi.name === "unitary") isUnitary = true;
        else gateName = bi.name;
      }

      const paramString = paramDef
        .filter((pn) => gateParams[pn] !== undefined)
        .map((pn) => parseAndFormatExpr(gateParams[pn], { handler: mathHandler }))
        .join(", ");

      const wireList = gate.wires.map((w) => (exportAsGateName ? qubitLetter(w, cloned.numQubits) : String(w))).join(", ");
      if (isUnitary) {
        braket += `${indent}circuit.unitary(matrix=${gateName}_unitary(${paramString}), targets=[${wireList}])\n`;
      } else {
        braket += `${indent}circuit.${gateName}(${wireList}${paramString ? `, ${paramString}` : ""})\n`;
      }
    }
  }

  if (exportAsGateName) braket += `${indent}return circuit`;
  braket += "\n\n";

  if (!exportAsGateName) {
    braket += `${indent}local_sim = LocalSimulator()\n`;
    braket += `${indent}result = local_sim.run(circuit, shots=shots).result()\n`;
    braket += `${indent}counts = Counter({ "".join(reversed(k)): v for k, v in result.measurement_counts.items() })\n\n`;
    if (hybrid) {
      const cf = circuit.options?.hybridOptions?.costFunction?.python || "";
      braket += `${indent}# CALCULATE COST HERE\n`;
      braket += adjustIndentation(cf.trim() ? cf : "cost = 0", indent);
      braket += `\n${indent}return cost\n`;
      const opt = circuit.options?.hybridOptions?.optimizer || "Powell";
      braket += `\nparams = np.array([${circuit.params.join(", ")}])\n\n`;
      braket += `minimum = minimize(objective_function, params, method="${opt}", tol=tolerance)\n`;
      braket += 'print("cost:", minimum.fun, "params:", minimum.x)\n';
    } else {
      braket += `${indent}print(counts)`;
    }
  }

  if (asJupyter) return formatJupyterNotebook(braket);
  return braket;
}
