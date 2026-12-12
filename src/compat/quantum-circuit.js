/**
 * Public `QuantumCircuit` API backed by our independent adaptive
 * Statevector & Density Matrix engines (JS TypedArray, WebAssembly, WASM SIMD, Workers, WebGPU).
 */

import { createBasicGates, getRawGateMatrix2D, resolveGateNumericParams } from "../ir/gate-definitions.js";
import { compileCircuitToIR } from "../ir/circuit-ir.js";
import { optimizeIR } from "../ir/statevector-optimizer.js";
import { optimizeDensityMatrixIR } from "../ir/density-matrix-optimizer.js";
import { StateBuffer } from "../memory/state-buffer.js";
import { detectCapabilities, refineHostCapabilitiesAsync } from "../memory/capability-probe.js";
import { selectBackend, createSyncExecutor, ensureBackendReadyAsync } from "../backends/backend-selector.js";
import { applyOpOnViewJS, warmUpWasmAsync } from "../kernels/wasm-backend.js";
import { applyResetQubit, applyX } from "../kernels/statevector-kernels.js";
import {
  applyDMResetQubit,
  applyDMProjectiveMeasure,
  applyDMNonSelectiveMeasure,
  computeDMDiagonalProbabilities,
  sampleDMOutcomeIndex,
  sampleDMMultishotHistogram,
  computeDMTrace,
  computeDMPurity,
  partialTraceDM1Q,
  computeDMBlochAngles,
  computeDMTopStates
} from "../kernels/density-matrix-kernels.js";
import {
  computeDMExpectationValue,
  computeDMStateFidelity,
  computeDMVonNeumannEntropy,
  computeDMReducedMatrix
} from "../sampling/density-matrix-metrics.js";
import { executeTrajectorySampling, applyReadoutErrorsToBits } from "../workers/trajectory-runner.js";
import {
  createRng,
  computeMarginalProbabilities,
  sampleSingleOutcomeIndex,
  basisIndexToBitArray,
  sampleMultishotHistogram,
  partialTrace1Q,
  computeBlochAngles,
  computeTopStates
} from "../sampling/statevector-measurement.js";
import {
  ComplexValue,
  isComplexValue,
  toComplex,
  complexAdd,
  complexSub,
  complexMul,
  complexDiv,
  complexPow,
  evalMathString,
  parseMathString,
  substituteParamsInExpr
} from "../math/safe-expr.js";
import {
  roundFloat,
  roundComplex,
  formatFloat,
  formatComplex2,
  multiplySquareMatrices,
  isIdentityMatrix,
  isUnitaryMatrix,
  isHermitianMatrix,
  matrixDiff,
  matrix2DToFlat,
  eulerAnglesZYZ
} from "../math/complex-matrix.js";
import { createLazyStateProxy } from "./state-proxy.js";
import { importQASM } from "../parsers/qasm-parser.js";
import { importQuil } from "../parsers/quil-parser.js";
import { importQobj } from "../parsers/qobj-parser.js";
import { importIonq } from "../parsers/ionq-parser.js";
import { importRaw, exportRaw } from "../parsers/raw-serializer.js";
import { applyGateExportMetadata } from "../exporters/gate-metadata.js";
import {
  exportToQASM,
  exportToQuil,
  exportJavaScript,
  exportToQiskit,
  exportToCudaQ,
  exportToQuEST,
  exportToPyquil,
  exportToAQASM,
  exportToCirq,
  exportToTFQ,
  exportToQSharp,
  exportToBraket
} from "../exporters/code-exporters.js";
import {
  exportToIonq,
  exportQuirk,
  exportToQobj,
  exportToGenerator,
  getDefaultSVGThemes,
  getValidSVGTheme,
  exportToSVG
} from "../exporters/json-svg-exporters.js";
import {
  ValidationError,
  UnsupportedOperationError,
  MemoryLimitError,
  NumericalValidationError,
  ExecutionTimeoutError
} from "../errors.js";

let asyncWorkerExecutorFactory = null;
let asyncWebGPUExecutorFactory = null;

export function registerAsyncBackends({ workerExecutor = null, webgpuExecutor = null }) {
  if (workerExecutor) asyncWorkerExecutorFactory = workerExecutor;
  if (webgpuExecutor) asyncWebGPUExecutorFactory = webgpuExecutor;
}

function binStr(n, len) {
  return n.toString(2).padStart(len, "0");
}

function reverseBitwise(n, len) {
  let out = 0;
  for (let b = 0; b < len; b++) {
    if (n & (1 << b)) out |= (1 << (len - 1 - b));
  }
  return out;
}

function generateGrayCode(numBits) {
  if (numBits <= 0) {
    throw new ValidationError("Cannot generate the gray code for less than 1 bit.");
  }
  const result = [0];
  for (let i = 0; i < numBits; i++) {
    const addBit = 1 << i;
    for (let j = result.length - 1; j >= 0; j--) {
      result.push(result[j] + addBit);
    }
  }
  return result.map((dec) => binStr(dec, numBits));
}

let sharedBasicGatesTemplate = null;
function getSharedBasicGates() {
  if (!sharedBasicGatesTemplate) {
    sharedBasicGatesTemplate = applyGateExportMetadata(createBasicGates());
  }
  return { ...sharedBasicGatesTemplate };
}

export class QuantumCircuit {
  /**
   * @param {number} [numQubits=1]
   */
  constructor(numQubits) {
    this.basicGates = getSharedBasicGates();
    this._stateBuffer = new StateBuffer();
    this._stateProxy = createLazyStateProxy(this);
    this._customStateDict = null;
    this._engineOptions = {
      method: "statevector",
      backend: "auto",
      precision: "float64",
      maxQubits: 26,
      maxMemoryBytes: undefined,
      fusion: true,
      fusionThreshold: 12,
      fusionMaxQubits: 4,
      parallelThreshold: 16,
      noiseModel: null,
      trajectories: 1024,
      seed: undefined
    };
    this._lastMethod = "statevector";
    this._trajectoryResult = null;
    this._rng = createRng(undefined);
    this.init(numQubits);
  }

  /**
   * Configure persistent simulation engine defaults on this circuit instance.
   * Defaults: `{ method: "statevector", backend: "auto", precision: "float64", maxQubits: 26, fusion: true, fusionThreshold: 12, fusionMaxQubits: 4, parallelThreshold: 16 }`.
   * When `method === "density_matrix"` and `maxQubits` is not overridden, the effective limit defaults to `13`.
   * @param {object} [opts]
   * @returns {QuantumCircuit}
   */
  setEngineOptions(opts = {}) {
    const prevMethod = this._engineOptions.method;
    Object.assign(this._engineOptions, opts);
    if (opts.method === "density_matrix" && prevMethod !== "density_matrix" && !("maxQubits" in opts) && this._engineOptions.maxQubits === 26) {
      this._engineOptions.maxQubits = 13;
    } else if (opts.method === "statevector" && prevMethod === "density_matrix" && !("maxQubits" in opts) && this._engineOptions.maxQubits === 13) {
      this._engineOptions.maxQubits = 26;
    }
    if ("seed" in opts) {
      this._rng = createRng(opts.seed);
    }
    return this;
  }

  setNoiseModel(noiseModel) {
    this._engineOptions.noiseModel = noiseModel || null;
    return this;
  }

  static async ready() {
    await warmUpWasmAsync();
    return refineHostCapabilitiesAsync();
  }

  static capabilities() {
    return detectCapabilities();
  }

  get state() {
    if (this._customStateDict !== null) return this._customStateDict;
    return this._stateProxy;
  }

  set state(val) {
    if (val === this._stateProxy) {
      this._customStateDict = null;
      return;
    }
    if (val && typeof val === "object") {
      const keys = Object.keys(val);
      if (keys.length === 0) {
        this._customStateDict = null;
        if (this._stateBuffer && this._stateBuffer.view) {
          this._stateBuffer.view.fill(0);
        }
        return;
      }
      this._ensureStateAllocated();
      const view = this._stateBuffer.refreshView();
      view.fill(0);
      let bits = 0;
      for (const k of keys) {
        const idx = parseInt(k, 10);
        if (!Number.isInteger(idx) || idx < 0 || idx >= this._stateBuffer.numAmplitudes) {
          throw new ValidationError(`Invalid state amplitude index "${k}" for ${this.numQubits}-qubit circuit.`);
        }
        const raw = val[k];
        const c = typeof raw === "number" ? { re: raw, im: 0 }
          : isComplexValue(raw) ? raw
          : Array.isArray(raw) && raw.length === 2 ? { re: Number(raw[0]), im: Number(raw[1]) }
          : typeof raw === "string" ? toComplex(evalMathString(raw))
          : { re: 0, im: 0 };
        if (!Number.isFinite(c.re) || !Number.isFinite(c.im)) {
          throw new NumericalValidationError(`Non-finite initial amplitude at index ${k}.`);
        }
        view[idx * 2] = c.re;
        view[idx * 2 + 1] = c.im;
        if (c.re !== 0 || c.im !== 0) bits |= idx;
      }
      this.stateBits = bits;
      this._customStateDict = null;
    } else {
      this._customStateDict = null;
    }
  }

  getStatevectorView() {
    if (this._lastMethod === "density_matrix" || this._stateBuffer?.isDensityMatrix) {
      throw new ValidationError(
        "Statevector view is unavailable in density_matrix mode; use getDensityMatrixView() or densityMatrix()."
      );
    }
    return this._stateBuffer ? this._stateBuffer.refreshView() : null;
  }

  getDensityMatrixView() {
    if (this._stateBuffer?.isDensityMatrix) {
      return this._stateBuffer.refreshView();
    }
    return null;
  }

  dispose() {
    if (this._stateBuffer) {
      this._stateBuffer.dispose();
    }
    this.collapsed = [];
    this.prob = [];
  }

  defaultHybridOptions() {
    return {
      optimizer: "Powell",
      tolerance: 0.001,
      costFunction: { python: "", javascript: "" }
    };
  }

  defaultEncoderDecoderOptions() {
    return {
      functionName: "",
      inputEncoding: {
        type: "custom",
        customFunction: {
          python: 'def custom_encoder(input_data_row, input_encoding):\n    qasm = ""\n    qasm += "OPENQASM 2.0;\\n"\n    qasm += "include \\"qelib1.inc\\";\\n"\n\n    # ...\n\n    return qasm\n',
          javascript: 'function customEncoder(inputDataRow, inputEncoding) {\n    let qasm = "";\n    qasm += "OPENQASM 2.0;\\n";\n    qasm += "include \\"qelib1.inc\\";\\n";\n    \n    // ...\n    \n    return qasm;\n}\n'
        },
        qubitOffset: 0,
        colDefs: []
      },
      outputDecoding: {
        type: "custom",
        customFunction: {
          python: "def custom_decoder(counts, output_decoding):\n    output_data_row = {}\n\n    # ...\n    \n    return output_data_row\n",
          javascript: "function customDecoder(counts, outputDecoding) {\n    outputDataRow = {};\n    \n    // ...\n    \n    return outputDataRow;\n}\n"
        },
        qubitOffset: 0,
        colDefs: []
      },
      data: []
    };
  }

  init(numQubits, options = {}) {
    if (numQubits !== undefined && numQubits !== null) {
      if (typeof numQubits !== "number" || !Number.isInteger(numQubits) || numQubits < 0) {
        throw new ValidationError(`Invalid numQubits: ${numQubits}. Expected non-negative integer.`);
      }
    }
    this.numQubits = numQubits || 1;
    this.gates = [];
    this.partitionMap = [];
    this.partitionCount = 0;
    this.partitionInfo = {};
    this.params = [];
    this.options = {
      params: {},
      hybrid: false,
      hybridOptions: this.defaultHybridOptions(),
      encoderDecoder: false,
      encoderDecoderOptions: this.defaultEncoderDecoderOptions()
    };
    if (!options.keepCustomGates) {
      this.customGates = {};
    }
    this.cregs = {};
    this.collapsed = [];
    this.prob = [];
    this.measureResetsQubit = false;
    this.reverseBitOrder = false;
    this.lastRunArguments = { initialValues: null, options: null };
    this.clear();
  }

  clearGates() {
    this.gates = [];
    for (let i = 0; i < this.numQubits; i++) {
      this.gates.push([]);
    }
  }

  clear() {
    this.clearGates();
    this.initState();
  }

  _ensureStateAllocated(precision = this._engineOptions.precision, storageMode = "arraybuffer") {
    const sb = this._stateBuffer;
    if (
      sb.numQubits === this.numQubits &&
      sb.precision === precision &&
      sb.view &&
      (storageMode === "arraybuffer" || sb.storageType === storageMode)
    ) {
      return sb.refreshView();
    }
    const limits = {
      maxQubits: this._engineOptions.maxQubits,
      maxMemoryBytes: this._engineOptions.maxMemoryBytes
    };
    return sb.allocate(this.numQubits, precision, storageMode, limits);
  }

  resetState() {
    this._customStateDict = null;
    this.stateBits = 0;
    this.partitionCache = {};

    for (const creg of Object.keys(this.cregs)) {
      const len = this.cregs[creg].length || 0;
      this.cregs[creg] = new Array(len).fill(0);
    }

    this.collapsed = [];
    this.prob = [];
    this.stats = { duration: 0 };

    if (this._stateBuffer && this._stateBuffer.view) {
      this._stateBuffer.refreshView().fill(0);
    }
  }

  initState() {
    this.resetState();
    this._trajectoryResult = null;
    if (this._engineOptions.method === "density_matrix") {
      if (this.numQubits <= 8) {
        this._stateBuffer.allocateDensityMatrix(this.numQubits, this._engineOptions.precision || "float64", "arraybuffer", {
          maxQubits: this._engineOptions.maxQubits,
          maxMemoryBytes: this._engineOptions.maxMemoryBytes
        });
        this._stateBuffer.initDensityBasisState(0);
      } else {
        this._stateBuffer.dispose();
      }
      return;
    }
    // Defer huge buffers for >16 qubits until run(), or allocate lightweight small buffers immediately
    if (this.numQubits <= 16) {
      this._ensureStateAllocated(this._engineOptions.precision || "float64", "arraybuffer");
      this._stateBuffer.initBasisState(0);
    } else if (this._stateBuffer.view && !this._stateBuffer.isDensityMatrix && this._stateBuffer.numQubits === this.numQubits) {
      this._stateBuffer.initBasisState(0);
    } else {
      // Lightweight lazy |0> representation for unexecuted large circuits
      this._stateBuffer.dispose();
    }
  }

  _syncBufferReady(precision = null, storageMode = "arraybuffer") {
    const isDM = this._lastMethod === "density_matrix" || this._engineOptions.method === "density_matrix" || this._stateBuffer?.isDensityMatrix;
    if (isDM) {
      const resolvedPrecision = precision || (this._stateBuffer.view ? this._stateBuffer.precision : (this._engineOptions.precision || "float64"));
      const dmMaxQ = this._engineOptions.method === "density_matrix" ? this._engineOptions.maxQubits : 13;
      if (
        !this._stateBuffer.view ||
        !this._stateBuffer.isDensityMatrix ||
        this._stateBuffer.logicalQubits !== this.numQubits ||
        (precision !== null && this._stateBuffer.precision !== resolvedPrecision) ||
        (storageMode !== "arraybuffer" && this._stateBuffer.storageType !== storageMode)
      ) {
        this._stateBuffer.allocateDensityMatrix(this.numQubits, resolvedPrecision, storageMode, {
          maxQubits: dmMaxQ,
          maxMemoryBytes: this._engineOptions.maxMemoryBytes
        });
        this._stateBuffer.initDensityBasisState(0);
      }
      return this._stateBuffer.refreshView();
    }
    const resolvedPrecision = precision || (this._stateBuffer.view ? this._stateBuffer.precision : (this._engineOptions.precision || "float64"));
    const wasEmpty = !this._stateBuffer.view || this._stateBuffer.isDensityMatrix || this._stateBuffer.numQubits !== this.numQubits;
    if (wasEmpty) {
      this._ensureStateAllocated(resolvedPrecision, storageMode);
      this._stateBuffer.initBasisState(0);
    } else if (
      (precision !== null && this._stateBuffer.precision !== resolvedPrecision) ||
      (storageMode !== "arraybuffer" && this._stateBuffer.storageType !== storageMode)
    ) {
      // Copy existing state into required precision / WASM / shared memory
      const oldView = this._stateBuffer.refreshView();
      const snapshot = new Float64Array(oldView);
      const targetMode = storageMode !== "arraybuffer" ? storageMode : (this._stateBuffer.storageType === "none" ? "arraybuffer" : this._stateBuffer.storageType);
      this._stateBuffer.allocate(this.numQubits, resolvedPrecision, targetMode, this._engineOptions);
      const newView = this._stateBuffer.refreshView();
      newView.set(snapshot);
    }
    return this._stateBuffer.refreshView();
  }

  formatComplex(complex, options) {
    if (typeof complex === "number") return formatComplex2(complex, 0, options);
    const c = toComplex(complex);
    return formatComplex2(c.re, c.im, options);
  }

  multiplySquareMatrices(m1, m2) { return multiplySquareMatrices(m1, m2); }
  isIdentityMatrix(m, precision) { return isIdentityMatrix(m, precision); }
  isUnitaryMatrix(U, precision) { return isUnitaryMatrix(U, precision); }
  isHermitianMatrix(H, precision) { return isHermitianMatrix(H, precision); }
  matrixDiff(m1, m2) { return matrixDiff(m1, m2); }
  parseMathString(str) { return parseMathString(str); }
  evalMathString(str, vars) { return evalMathString(str, vars); }
  eulerAnglesZYZ(M) { return eulerAnglesZYZ(M); }

  parseMatrix(M, vars) {
    const A = typeof M === "string" ? evalMathString(M, vars) : M;
    return A.map((row) => {
      if (Array.isArray(row)) {
        return row.map((val) => (typeof val === "string" ? evalMathString(val, vars) : val));
      }
      return typeof row === "string" ? evalMathString(row, vars) : row;
    });
  }

  matrixHasComplexElement(M) {
    const isComplexObj = (cell) => Boolean(
      cell && typeof cell === "object" &&
      ((cell.mathjs === "Complex") || (cell.type === "Complex") || isComplexValue(cell))
    );
    for (const row of M) {
      if (Array.isArray(row)) {
        if (row.some(isComplexObj)) return true;
      } else if (isComplexObj(row)) {
        return true;
      }
    }
    return false;
  }

  matrixZeroImagToReal(M) {
    const isZeroImagObj = (cell) => Boolean(
      cell && typeof cell === "object" &&
      ((cell.mathjs === "Complex") || (cell.type === "Complex") || isComplexValue(cell)) &&
      (cell.im === 0 || !cell.im)
    );
    for (let r = 0; r < M.length; r++) {
      const row = M[r];
      if (Array.isArray(row)) {
        for (let c = 0; c < row.length; c++) {
          if (isZeroImagObj(row[c])) row[c] = row[c].re;
        }
      } else if (isZeroImagObj(row)) {
        M[r] = row.re;
      }
    }
    return M;
  }

  stringifyMatrix(M, options = {}) {
    const A = M?.toArray ? M.toArray() : M;
    const opts = options || {};
    const forceComplex = opts.fixedWidth ? this.matrixHasComplexElement(A) : false;

    const formatCell = (el) => {
      if (el && typeof el === "object" && ((el.mathjs === "Complex") || (el.type === "Complex") || isComplexValue(el))) {
        return formatComplex2(el.re, el.im, opts);
      }
      if (typeof el === "string") {
        return opts.csv ? `"${el}"` : el;
      }
      return forceComplex ? formatComplex2(el, 0, opts) : formatFloat(el, opts);
    };

    let str = opts.csv ? "" : "[";
    A.forEach((row, rowIndex) => {
      if (!opts.csv) {
        if (rowIndex > 0) str += ",";
        str += opts.minify ? " " : "\n  ";
      } else if (rowIndex > 0) {
        str += "\n";
      }
      if (Array.isArray(row)) {
        const inner = row.map(formatCell).join(opts.csv ? "," : ", ");
        str += opts.csv ? inner : `[${inner}]`;
      } else {
        str += formatCell(row);
      }
    });
    if (!opts.csv) {
      if (A.length) str += opts.minify ? " " : "\n";
      str += "]";
    }
    return str;
  }

  matrixRe(U) {
    return U.map((row) => Array.isArray(row)
      ? row.map((c) => (c && typeof c === "object" ? c.re : c))
      : (row && typeof row === "object" ? row.re : row));
  }

  matrixIm(U) {
    return U.map((row) => Array.isArray(row)
      ? row.map((c) => (c && typeof c === "object" ? (c.im || 0) : 0))
      : (row && typeof row === "object" ? (row.im || 0) : 0));
  }

  matrixAbs(U) {
    const absCell = (c) => (c && typeof c === "object" ? Math.hypot(c.re, c.im || 0) : Math.abs(c));
    return U.map((row) => (Array.isArray(row) ? row.map(absCell) : absCell(row)));
  }

  matrixArg(U) {
    const argCell = (c) => (c && typeof c === "object" ? Math.atan2(c.im || 0, c.re) : (c < 0 ? Math.PI : 0));
    return U.map((row) => (Array.isArray(row) ? row.map(argCell) : argCell(row)));
  }

  eigenvalues2x2(A) {
    const M = this.parseMatrix(A);
    const x = complexAdd(M[0][0], M[1][1]);
    const diff = complexSub(M[0][0], M[1][1]);
    const disc = complexAdd(complexMul(4, complexMul(M[0][1], M[1][0])), complexPow(diff, 2));
    const sq = complexPow(disc, 0.5);
    return [complexDiv(complexAdd(x, sq), 2), complexDiv(complexSub(x, sq), 2)];
  }

  numAmplitudes(onlyPossible) {
    const total = Math.pow(2, this.numQubits);
    if (!onlyPossible) return total;
    if (!this._stateBuffer || !this._stateBuffer.view) return 1; // |0>
    const view = this._stateBuffer.refreshView();
    let count = 0;
    for (let i = 0; i < this._stateBuffer.numAmplitudes; i++) {
      const r = roundFloat(view[i * 2], 14);
      const im = roundFloat(view[i * 2 + 1], 14);
      if (r || im) count++;
    }
    return count;
  }

  numCols() {
    return this.gates.length && this.gates[0] ? this.gates[0].length : 0;
  }

  numGates(decompose) {
    let target = this;
    if (decompose) {
      target = new QuantumCircuit();
      target.load(this.save(true));
    }
    let count = 0;
    const cols = target.numCols();
    for (let col = 0; col < cols; col++) {
      for (let wire = 0; wire < target.numQubits; wire++) {
        const g = target.getGateAt(col, wire);
        if (g && g.connector === 0) count++;
      }
    }
    return count;
  }

  isEmptyCell(col, wire) {
    if (this.gates[wire] && this.gates[wire][col]) return false;
    for (let w = 0; w < this.numQubits; w++) {
      const raw = this.gates[w]?.[col];
      if (!raw) continue;
      if (
        raw.name === "measure" ||
        (raw.options && raw.options.condition && raw.options.condition.creg)
      ) {
        return false;
      }
      if (raw.connector === 0) {
        let minW = w;
        let maxW = w;
        for (let w2 = 0; w2 < this.numQubits; w2++) {
          const c = this.gates[w2]?.[col];
          if (c && c.id === raw.id) {
            if (w2 < minW) minW = w2;
            if (w2 > maxW) maxW = w2;
          }
        }
        if (minW < wire && maxW > wire) return false;
      }
    }
    return true;
  }

  isEmptyPlace(col, wires, usingCregs) {
    let minWire = Math.min(...wires);
    let maxWire = Math.max(...wires);
    if (usingCregs && this.numQubits - 1 > maxWire) {
      maxWire = this.numQubits - 1;
    }
    for (let wire = minWire; wire <= maxWire; wire++) {
      if (!this.isEmptyCell(col, wire)) return false;
    }
    return true;
  }

  lastNonEmptyPlace(wires, usingCregs) {
    let col = this.numCols();
    let minWire = Math.min(...wires);
    let maxWire = Math.max(...wires);
    if (usingCregs && this.numQubits - 1 > maxWire) {
      maxWire = this.numQubits - 1;
    }
    while (col--) {
      for (let wire = minWire; wire <= maxWire; wire++) {
        if (!this.isEmptyCell(col, wire)) return col;
      }
    }
    return -1;
  }

  insertColumn(colIndex = 0) {
    for (let i = 0; i < this.numQubits; i++) {
      this.gates[i].splice(colIndex, 0, null);
    }
  }

  randomString(len = 17) {
    let charset = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
    let text = charset.charAt(Math.floor(Math.random() * charset.length));
    charset += "0123456789";
    for (let i = 0; i < len; i++) {
      text += charset.charAt(Math.floor(Math.random() * charset.length));
    }
    return text;
  }

  addGate(gateName, column, wires, options) {
    if (typeof gateName !== "string" || !gateName.length) {
      throw new ValidationError(`Invalid gate name: "${gateName}".`);
    }
    const wireList = Array.isArray(wires) ? wires.slice(0) : [wires];
    if (!wireList.length) {
      throw new ValidationError(`Gate "${gateName}" requires at least one wire index.`);
    }
    for (const w of wireList) {
      if (typeof w !== "number" || !Number.isInteger(w) || w < 0) {
        throw new ValidationError(`Invalid qubit wire index "${w}" for gate "${gateName}".`);
      }
    }
    if (new Set(wireList).size !== wireList.length) {
      throw new ValidationError(`Gate "${gateName}" has duplicate qubit wire indices.`);
    }
    const bg = this.basicGates[gateName];
    if (bg) {
      const expected = gateName === "measure" || gateName === "reset"
        ? 1
        : (bg.matrix && bg.matrix.length ? Math.round(Math.log2(bg.matrix.length)) : 0);
      if (expected > 0 && wireList.length !== expected) {
        throw new ValidationError(`Gate "${gateName}" expects ${expected} wire(s), got ${wireList.length}.`);
      }
    }
    if (typeof column !== "number" || !Number.isInteger(column)) {
      throw new ValidationError(`Invalid column index "${column}".`);
    }

    if (column < 0) {
      const usesCreg = gateName === "measure" || Boolean(options && options.condition && options.condition.creg);
      column = this.lastNonEmptyPlace(wireList, usesCreg) + 1;
    }

    const id = this.randomString();
    for (let connector = 0; connector < wireList.length; connector++) {
      const wire = wireList[connector];
      if (wire + 1 > this.numQubits) {
        this.numQubits = wire + 1;
      }
      while (this.gates.length < this.numQubits) {
        this.gates.push([]);
      }
      const neededCols = Math.max(this.numCols(), column + 1);
      for (let i = 0; i < this.gates.length; i++) {
        while (this.gates[i].length < neededCols) {
          this.gates[i].push(null);
        }
      }

      const gate = {
        id,
        name: gateName,
        connector,
        options: options || {}
      };

      if (options && options.creg && options.creg.name && options.creg.bit !== undefined) {
        let cregBit = parseInt(options.creg.bit || 0, 10);
        if (Number.isNaN(cregBit)) cregBit = 0;
        const existingCreg = this.cregs[options.creg.name] || [];
        const currentValue = existingCreg.length > cregBit ? existingCreg[cregBit] : 0;
        this.setCregBit(options.creg.name, cregBit, currentValue);
      }

      this.gates[wire][column] = gate;
    }
    return id;
  }

  appendGate(gateName, wires, options) {
    return this.addGate(gateName, -1, wires, options);
  }

  insertGate(gateName, column, wires, options) {
    const wireList = Array.isArray(wires) ? wires.slice(0) : [wires];
    const usesCreg = Boolean(gateName === "measure" || (options && options.condition && options.condition.creg));
    if (column < 0) {
      column = this.lastNonEmptyPlace(wireList, usesCreg) + 1;
    }
    for (const wire of wireList) {
      if (wire + 1 > this.numQubits) this.numQubits = wire + 1;
      while (this.gates.length < this.numQubits) this.gates.push([]);
      const neededCols = Math.max(this.numCols(), column + 1);
      for (let i = 0; i < this.gates.length; i++) {
        while (this.gates[i].length < neededCols) this.gates[i].push(null);
      }
    }
    if (!this.isEmptyPlace(column, wireList, usesCreg)) {
      this.insertColumn(column);
    }
    return gateName ? this.addGate(gateName, column, wireList, options) : null;
  }

  insertSpace(column, wires) {
    return this.insertGate(null, column, wires, null);
  }

  removeGateAt(column, wire) {
    if (!this.gates[wire]) return;
    const gate = this.gates[wire][column];
    if (!gate) return;
    const id = gate.id;
    for (let w = 0; w < this.gates.length; w++) {
      const cell = this.gates[w][column];
      if (cell && cell.id === id) this.gates[w][column] = null;
    }
  }

  removeGate(gateId) {
    const pos = this.getGatePosById(gateId);
    if (pos && pos.col >= 0 && pos.wires.length) {
      this.removeGateAt(pos.col, pos.wires[0]);
    }
  }

  addMeasure(wire, creg, cbit) {
    this.addGate("measure", -1, wire, { creg: { name: creg, bit: cbit } });
  }

  appendCircuit(circuit) {
    const colOffset = this.numCols();
    const numCols = circuit.numCols();
    for (let col = 0; col < numCols; col++) {
      for (let wire = 0; wire < circuit.numQubits; wire++) {
        const gate = circuit.getGateAt(col, wire);
        if (gate && gate.connector === 0) {
          if (!this.basicGates[gate.name] && circuit.customGates[gate.name]) {
            this.registerGate(gate.name, circuit.customGates[gate.name]);
          }
          this.addGate(gate.name, col + colOffset, gate.wires, gate.options);
        }
      }
    }
  }

  removeTrailingColumns() {
    for (let col = this.numCols() - 1; col >= 0; col--) {
      for (let w = 0; w < this.numQubits; w++) {
        if (this.gates[w][col]) return;
      }
      for (let w = 0; w < this.numQubits; w++) this.gates[w].pop();
    }
  }

  removeLeadingColumns() {
    let emptyCount = 0;
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) {
      let empty = true;
      for (let w = 0; w < this.numQubits; w++) {
        if (this.gates[w][col]) { empty = false; break; }
      }
      if (!empty) break;
      emptyCount++;
    }
    for (let i = 0; i < emptyCount; i++) {
      for (let w = 0; w < this.numQubits; w++) this.gates[w].shift();
    }
  }

  removeTrailingRows() {
    const cols = this.numCols();
    for (let w = this.numQubits - 1; w >= 0; w--) {
      for (let col = 0; col < cols; col++) {
        if (this.gates[w][col]) return;
      }
      this.gates.pop();
      this.numQubits--;
    }
  }

  removeQubit(wire) {
    if (!this.gates[wire]) return;
    this.resetState();
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) this.removeGateAt(col, wire);
    for (let w = wire + 1; w < this.numQubits; w++) {
      this.gates[w - 1] = this.gates[w];
    }
    this.gates.pop();
    this.numQubits--;
  }

  flipVertically() {
    this.resetState();
    const cols = this.numCols();
    const last = this.numQubits - 1;
    for (let w = 0; w < this.numQubits / 2; w++) {
      for (let col = 0; col < cols; col++) {
        const tmp = this.gates[w][col];
        this.gates[w][col] = this.gates[last - w][col];
        this.gates[last - w][col] = tmp;
      }
    }
  }

  flipHorizontally() {
    this.resetState();
    const cols = this.numCols();
    const last = cols - 1;
    for (let w = 0; w < this.numQubits; w++) {
      for (let col = 0; col < cols / 2; col++) {
        const tmp = this.gates[w][col];
        this.gates[w][col] = this.gates[w][last - col];
        this.gates[w][last - col] = tmp;
      }
    }
  }

  getGateDef(name) {
    return this.basicGates[name] || this.customGates[name];
  }

  getRawGate(gate, gateOptions, globalOptions) {
    const rawGlobals = globalOptions?.params || this.options?.params || {};
    const globalVars = {};
    for (const [k, v] of Object.entries(rawGlobals)) {
      globalVars[k] = evalMathString(v);
    }

    for (const [name, def] of Object.entries(this.basicGates)) {
      if (def === gate) {
        return getRawGateMatrix2D(name, def, gateOptions, globalVars);
      }
    }

    // Fallback expression evaluation for user-defined matrix gates
    const params = gateOptions?.params || {};
    const vars = {};
    (gate.params || []).forEach((pName, idx) => {
      const raw = Array.isArray(params) ? params[idx] : params[pName];
      vars[pName] = evalMathString(raw, globalVars);
    });
    return gate.matrix.map((row) => row.map((item) => (typeof item === "string" ? evalMathString(item, vars) : item)));
  }

  applyTransform(U, qubits) {
    if (!Array.isArray(U) || !U.length) {
      throw new ValidationError("applyTransform requires a non-empty unitary matrix.");
    }
    if (!Array.isArray(qubits) || !qubits.length) {
      throw new ValidationError("applyTransform requires target qubits array.");
    }
    const flatMSB = matrix2DToFlat(U);
    const mapped = qubits.map((w) => {
      if (!Number.isInteger(w) || w < 0 || w >= this.numQubits) {
        throw new ValidationError(`Invalid qubit index ${w} in applyTransform.`);
      }
      return this.reverseBitOrder ? (this.numQubits - 1) - w : w;
    });
    const lsbQubits = mapped.reverse();
    const view = this._syncBufferReady(null, "arraybuffer");
    applyOpOnViewJS({ kind: "matn", qubits: lsbQubits, mat: flatMSB }, view, this.numQubits);
    this.collapsed = [];
    this.prob = [];
  }

  resetQubit(wire, value = 0) {
    if (!Number.isInteger(wire) || wire < 0 || wire >= this.numQubits) {
      throw new ValidationError(`Invalid qubit index ${wire} in resetQubit.`);
    }
    const view = this._syncBufferReady(null, "arraybuffer");
    const q = this.reverseBitOrder ? (this.numQubits - 1) - wire : wire;
    applyResetQubit(view, this.numQubits, q, value ? 1 : 0);
    this.collapsed = [];
    this.prob = [];
  }

  applyGate(gateName, column, wires, options = {}) {
    const wireList = Array.isArray(wires) ? wires : [wires];
    if (gateName === "measure") {
      if (!options || !options.creg) {
        throw new ValidationError('Error: "measure" gate requires destination.');
      }
      const value = this.measure(wireList[0], options.creg.name, options.creg.bit);
      let doReset = this.measureResetsQubit;
      if (!doReset && column >= 0) {
        for (let col = column; col < this.numCols() && !doReset; col++) {
          const fromRow = col === column ? wireList[0] : 0;
          for (let row = fromRow; row < this.numQubits; row++) {
            const g = this.gates[row]?.[col];
            if (g && g.name !== "measure") { doReset = true; break; }
          }
        }
      }
      if (doReset) this.resetQubit(wireList[0], value);
      return;
    }
    if (gateName === "reset") {
      this.resetQubit(wireList[0], 0);
      return;
    }
    if (gateName === "barrier") return;

    const gate = this.basicGates[gateName];
    if (!gate) {
      throw new UnsupportedOperationError(`Unknown gate "${gateName}".`);
    }
    const rawGate = this.getRawGate(gate, options);
    this.applyTransform(rawGate, wireList);
  }

  transformMatrix(totalQubits, U, targetQubits, endianness) {
    const targets = targetQubits.slice(0);
    const reverseBits = !endianness ? !this.reverseBitOrder : endianness === "big";
    if (reverseBits) {
      for (let i = 0; i < targets.length; i++) targets[i] = (totalQubits - 1) - targets[i];
    }
    targets.reverse();

    const unused = [];
    for (let i = 0; i < totalQubits; i++) {
      if (!targets.includes(i)) unused.push(i);
    }
    const unusedSpace = 1 << unused.length;
    const getElMask = (el) => {
      let res = 0;
      targets.forEach((qubit, idx) => { if (el & (1 << idx)) res |= (1 << qubit); });
      return res;
    };
    let incMask = 0;
    targets.forEach((q) => { incMask |= (1 << q); });
    incMask += 1;
    let notMask = 0;
    unused.forEach((q) => { notMask |= (1 << q); });

    const dim = 1 << totalQubits;
    const T = Array.from({ length: dim }, () => new Array(dim).fill(0));
    const counterMask = getElMask(0);

    for (let elrow = 0; elrow < U.length; elrow++) {
      const rowmask = getElMask(elrow);
      for (let elcol = 0; elcol < U[elrow].length; elcol++) {
        const colmask = getElMask(elcol);
        const uval = U[elrow][elcol];
        if (uval && (typeof uval !== "object" || uval.re || uval.im)) {
          let toothless = counterMask;
          let counter = unusedSpace;
          let col = colmask;
          while (counter--) {
            const row = toothless | rowmask;
            T[row][col] = uval;
            toothless = (toothless + incMask) & notMask;
            col = toothless | colmask;
          }
        }
      }
    }
    return T;
  }

  circuitMatrix(endianness) {
    const decomposed = new QuantumCircuit();
    decomposed.load(this.save(true));
    if (decomposed.gotClassicalControl()) return [];

    let matrix = [];
    for (let col = decomposed.numCols() - 1; col >= 0; col--) {
      for (let wire = decomposed.numQubits - 1; wire >= 0; wire--) {
        const gate = decomposed.getGateAt(col, wire);
        if (gate && gate.connector === 0) {
          const gateDef = decomposed.basicGates[gate.name];
          if (!gateDef) throw new UnsupportedOperationError(`Unknown gate "${gate.name}"`);
          if (gateDef.matrix && gateDef.matrix.length) {
            const rawGate = decomposed.getRawGate(gateDef, gate.options);
            const U = decomposed.transformMatrix(decomposed.numQubits, rawGate, gate.wires, endianness);
            matrix = !matrix.length ? U : this.multiplySquareMatrices(matrix, U);
          }
        }
      }
    }
    return matrix;
  }

  setCombinedState(combineList) {
    let totalQubits = 0;
    for (const item of combineList) {
      for (const dest of item.wires) {
        if (dest + 1 > totalQubits) totalQubits = dest + 1;
      }
    }
    const bitMaps = combineList.map((item) =>
      item.wires.map((dest, src) => ({
        and: 1 << ((totalQubits - 1) - dest),
        or: 1 << ((item.circuit.numQubits - 1) - src)
      }))
    );
    const n3 = 1 << totalQubits;
    if (this.numQubits < totalQubits) {
      this.numQubits = totalQubits;
      while (this.gates.length < this.numQubits) this.gates.push(new Array(this.numCols()).fill(null));
    }
    this.resetState();
    const view = this._ensureStateAllocated(this._engineOptions.precision || "float64", "arraybuffer");
    view.fill(0);

    for (let a3 = 0; a3 < n3; a3++) {
      let accR = 1;
      let accI = 0;
      let valid = true;
      for (let idx = 0; idx < combineList.length; idx++) {
        const map = bitMaps[idx];
        let a1 = 0;
        for (const m of map) {
          if (a3 & m.and) a1 |= m.or;
        }
        const itemC = combineList[idx].circuit;
        const s1 = itemC.state[a1];
        if (!s1) { valid = false; break; }
        const c1 = toComplex(s1);
        const nr = accR * c1.re - accI * c1.im;
        const ni = accR * c1.im + accI * c1.re;
        accR = nr; accI = ni;
      }
      if (valid && (accR || accI)) {
        view[a3 * 2] = accR;
        view[a3 * 2 + 1] = accI;
      }
    }
  }

  _setCombinedState(c1, c2, options = {}) {
    const wireMap = options.wireMap || {
      c1: Array.from({ length: c1.numQubits }, (_, i) => i),
      c2: Array.from({ length: c2.numQubits }, (_, i) => i + c1.numQubits)
    };
    const combineList = [
      { circuit: c1, wires: wireMap.c1 },
      { circuit: c2, wires: wireMap.c2 }
    ];
    let q3 = 0;
    for (const w of wireMap.c1) if (w + 1 > q3) q3 = w + 1;
    for (const w of wireMap.c2) if (w + 1 > q3) q3 = w + 1;
    const used = new Set([...wireMap.c1, ...wireMap.c2]);
    const unusedWires = [];
    for (let i = 0; i < q3; i++) {
      if (!used.has(i)) unusedWires.push(i);
    }
    if (unusedWires.length) {
      combineList.push({ circuit: new QuantumCircuit(unusedWires.length), wires: unusedWires });
    }
    this.setCombinedState(combineList);
  }

  appendQubits(numQubits) {
    const c = new QuantumCircuit(numQubits);
    const oldN = this.numQubits;
    this.setCombinedState([
      { circuit: this, wires: Array.from({ length: oldN }, (_, i) => i) },
      { circuit: c, wires: Array.from({ length: numQubits }, (_, i) => oldN + i) }
    ]);
  }

  /**
   * Prepare initial statevector or density matrix in `stateBuffer` from `initialValues` and `options`.
   */
  _initializeRunState(initialValues, options, precision, storageMode, method = "statevector") {
    const prevLastMethod = this._lastMethod;
    this._lastMethod = method;
    if (!options.continue) {
      this.resetState();
      this.stats.duration = 0;
    }

    let view;
    if (method === "density_matrix") {
      const dmMaxQ = options.maxQubits ?? (this._engineOptions.method === "density_matrix" ? this._engineOptions.maxQubits : 13);
      view = this._stateBuffer.allocateDensityMatrix(this.numQubits, precision, storageMode, {
        maxQubits: dmMaxQ,
        maxMemoryBytes: options.maxMemoryBytes ?? this._engineOptions.maxMemoryBytes
      });
      if (!options.continue || prevLastMethod !== "density_matrix") {
        this._stateBuffer.initDensityBasisState(0);
      }

      if (options.initialDensityMatrix) {
        const dim = 1 << this.numQubits;
        const src = options.initialDensityMatrix;
        view.fill(0);
        if (src instanceof Float64Array || src instanceof Float32Array) {
          if (src.length !== dim * dim * 2) {
            throw new ValidationError(`initialDensityMatrix typed length must be ${dim * dim * 2}.`);
          }
          view.set(src);
        } else if (Array.isArray(src) && src.length === dim) {
          for (let r = 0; r < dim; r++) {
            for (let c = 0; c < dim; c++) {
              const cell = src[r][c];
              let re = 0, im = 0;
              if (typeof cell === "number") re = cell;
              else if (isComplexValue(cell)) { re = cell.re; im = cell.im; }
              else if (Array.isArray(cell) && cell.length === 2) { re = Number(cell[0]); im = Number(cell[1]); }
              if (!Number.isFinite(re) || !Number.isFinite(im)) throw new NumericalValidationError("Non-finite density matrix entry.");
              const off = (r | (c << this.numQubits)) * 2;
              view[off] = re;
              view[off + 1] = im;
            }
          }
        } else {
          throw new ValidationError("options.initialDensityMatrix must be a 2^n x 2^n Array or interleaved TypedArray.");
        }
        const tr = computeDMTrace(view, this.numQubits);
        if (!Number.isFinite(tr) || Math.abs(tr - 1) > 1e-6) {
          throw new NumericalValidationError(`Invalid initialDensityMatrix trace (${tr}). Must equal 1.`);
        }
        return;
      }

      if (options.initialState) {
        const dim = 1 << this.numQubits;
        const psi = new Float64Array(dim * 2);
        const src = options.initialState;
        if (ArrayBuffer.isView(src) && src.length === dim * 2) psi.set(src);
        else if (Array.isArray(src) || ArrayBuffer.isView(src)) {
          for (let i = 0; i < Math.min(dim, src.length); i++) {
            const raw = src[i];
            if (typeof raw === "number") psi[i * 2] = raw;
            else if (isComplexValue(raw)) { psi[i * 2] = raw.re; psi[i * 2 + 1] = raw.im; }
            else if (Array.isArray(raw) && raw.length === 2) { psi[i * 2] = Number(raw[0]); psi[i * 2 + 1] = Number(raw[1]); }
          }
        } else {
          throw new ValidationError("Unsupported initialState for density_matrix.");
        }
        let norm = 0;
        for (let i = 0; i < psi.length; i++) norm += psi[i] * psi[i];
        if (!Number.isFinite(norm) || norm <= 0) throw new NumericalValidationError("Invalid initialState norm.");
        view.fill(0);
        for (let r = 0; r < dim; r++) {
          const pr = psi[r * 2], pi = psi[r * 2 + 1];
          if (pr === 0 && pi === 0) continue;
          for (let c = 0; c < dim; c++) {
            const cr = psi[c * 2], ci = -psi[c * 2 + 1];
            if (cr === 0 && ci === 0) continue;
            const off = (r | (c << this.numQubits)) * 2;
            view[off] = pr * cr - pi * ci;
            view[off + 1] = pr * ci + pi * cr;
          }
        }
        return;
      }

      if (!options.continue) {
        let basisIdx = 0;
        if (initialValues) {
          if (!Array.isArray(initialValues)) throw new ValidationError("initialValues must be an array of 0/1 values.");
          for (let wire = 0; wire < this.numQubits; wire++) {
            if (initialValues[wire]) {
              const bit = this.reverseBitOrder ? (this.numQubits - 1) - wire : wire;
              basisIdx += Math.pow(2, bit);
            }
          }
        }
        this._stateBuffer.initDensityBasisState(basisIdx);
      }
      return;
    }

    if (!options.continue) {
      this.initState();
      this.stats.duration = 0;
    }

    view = this._syncBufferReady(precision, storageMode);

    if (options.initialState) {
      view.fill(0);
      if (Array.isArray(options.initialState) || ArrayBuffer.isView(options.initialState)) {
        const len = options.initialState.length;
        const maxLen = this._stateBuffer.numAmplitudes;
        const isTypedInterleaved = ArrayBuffer.isView(options.initialState);
        if ((!isTypedInterleaved && len > maxLen) || (isTypedInterleaved && len > maxLen * 2)) {
          throw new ValidationError(
            `initialState length ${len} exceeds statevector dimension ${isTypedInterleaved ? maxLen * 2 : maxLen} for ${this.numQubits} qubits.`
          );
        }
        if (isTypedInterleaved && len === maxLen * 2) {
          for (let i = 0; i < len; i++) {
            const v = options.initialState[i];
            if (!Number.isFinite(v)) throw new NumericalValidationError(`Non-finite value in initialState at index ${i}.`);
            view[i] = v;
          }
        } else {
          for (let i = 0; i < len; i++) {
            const raw = options.initialState[i];
            let re = 0, im = 0;
            if (typeof raw === "number") re = raw;
            else if (Array.isArray(raw) && raw.length === 2) { re = Number(raw[0]); im = Number(raw[1]); }
            else if (typeof raw === "string") {
              const ev = evalMathString(raw);
              if (typeof ev === "number") re = ev; else { re = ev.re; im = ev.im; }
            } else if (isComplexValue(raw)) { re = raw.re; im = raw.im; }
            else throw new ValidationError(`Invalid amplitude at initialState[${i}].`);
            if (!Number.isFinite(re) || !Number.isFinite(im)) {
              throw new NumericalValidationError(`Non-finite initial amplitude at index ${i}.`);
            }
            view[i * 2] = re;
            view[i * 2 + 1] = im;
          }
        }
      } else if (typeof options.initialState === "object") {
        this.state = options.initialState;
      } else {
        throw new ValidationError("options.initialState must be an Array, TypedArray, or state dictionary.");
      }

      // Verify state normalization when explicitly provided
      let norm = 0;
      for (let i = 0; i < view.length; i++) norm += view[i] * view[i];
      if (!Number.isFinite(norm) || norm <= 0) {
        throw new NumericalValidationError(`Invalid initialState norm (${norm}). Statevector must be normalized.`);
      }
    } else if (!options.continue) {
      if (initialValues) {
        if (!Array.isArray(initialValues)) {
          throw new ValidationError("initialValues must be an array of 0/1 values.");
        }
        let basisIdx = 0;
        for (let wire = 0; wire < this.numQubits; wire++) {
          if (initialValues[wire]) {
            const bit = this.reverseBitOrder ? (this.numQubits - 1) - wire : wire;
            basisIdx += Math.pow(2, bit);
          }
        }
        this._stateBuffer.initBasisState(basisIdx);
      } else {
        this._stateBuffer.initBasisState(0);
      }
      return;
    }

    if (initialValues && (options.continue || options.initialState)) {
      for (let wire = 0; wire < this.numQubits; wire++) {
        if (initialValues[wire]) {
          const bit = this.reverseBitOrder ? (this.numQubits - 1) - wire : wire;
          applyX(this._stateBuffer.refreshView(), this.numQubits, bit);
        }
      }
    }
  }

  _executeOpsSync(irOps, executor, options) {
    const hasCallbacks = Boolean(options.onGate || options.onColumn);
    const timeoutMs = typeof options.timeoutMs === "number" ? options.timeoutMs : 0;
    const signal = options.signal || null;
    const startWall = performance.now();
    let gateCounter = 0;
    let lastCol = -1;

    for (let idx = 0; idx < irOps.length; idx++) {
      if (signal && signal.aborted) {
        throw new ExecutionTimeoutError("Circuit execution aborted by AbortSignal.");
      }
      if (timeoutMs > 0 && (idx & 15) === 0 && (performance.now() - startWall) > timeoutMs) {
        throw new ExecutionTimeoutError(`Circuit execution exceeded timeout of ${timeoutMs}ms.`);
      }

      const op = irOps[idx];

      if (hasCallbacks && op.col >= 0 && op.col !== lastCol) {
        if (lastCol >= 0 && options.onColumn) options.onColumn(lastCol);
        lastCol = op.col;
      }

      let executeOp = true;
      if (op.condition && op.condition.creg) {
        executeOp = this.getCregValue(op.condition.creg) === op.condition.value;
      }

      if (executeOp) {
        if (op.kind === "measure") {
          const val = this.measure(op.wire, op.creg, op.cbit);
          if (this._lastMethod === "density_matrix") {
            const pArr = computeDMDiagonalProbabilities(this._stateBuffer.refreshView(), this.numQubits, this.reverseBitOrder);
            const pOutcome = val === 1 ? pArr[op.wire] : 1 - pArr[op.wire];
            if (pOutcome > 0) {
              applyDMProjectiveMeasure(this._stateBuffer.refreshView(), this.numQubits, op.q, val, pOutcome);
            }
            if (op.doReset && val === 1) {
              applyDMResetQubit(this._stateBuffer.refreshView(), this.numQubits, op.q);
            }
            this.collapsed = [];
            this.prob = [];
          } else if (op.doReset) {
            applyResetQubit(this._stateBuffer.refreshView(), this.numQubits, op.q, val);
            this.collapsed = [];
            this.prob = [];
          }
        } else if (op.kind === "dm_reset") {
          applyDMResetQubit(this._stateBuffer.refreshView(), this.numQubits, op.q);
          this.collapsed = [];
          this.prob = [];
        } else if (op.kind === "reset") {
          applyResetQubit(this._stateBuffer.refreshView(), this.numQubits, op.q, 0);
          this.collapsed = [];
          this.prob = [];
        } else if (op.kind !== "nop" && op.kind !== "barrier") {
          executor.applyOp(op, this._stateBuffer);
          this.collapsed = [];
          this.prob = [];
        }
      }

      if (hasCallbacks && op.col >= 0) {
        gateCounter++;
        if (options.onGate) options.onGate(op.col, op.wire, gateCounter);
      }
    }

    if (hasCallbacks && lastCol >= 0 && options.onColumn) {
      options.onColumn(lastCol);
    }
  }

  /**
   * Synchronous circuit execution (`js`, `wasm`, `wasm-simd`).
   * For multi-threaded `wasm-threads` or `webgpu`, use `runAsync()`.
   */
  run(initialValues, options = {}) {
    this.lastRunArguments = { initialValues, options };
    options = options || {};

    if (options.strictMode !== undefined) {
      this.measureResetsQubit = !!options.strictMode;
    }
    if (options.seed !== undefined) {
      this._engineOptions.seed = options.seed;
      this._rng = createRng(options.seed);
    } else if (this._engineOptions.seed !== undefined) {
      this._rng = createRng(this._engineOptions.seed);
    }

    const method = options.method || this._engineOptions.method || "statevector";
    const noiseModel = options.noiseModel !== undefined ? options.noiseModel : this._engineOptions.noiseModel;
    const precision = options.precision || this._engineOptions.precision || "float64";
    const requestedBackend = options.backend || this._engineOptions.backend || "auto";
    const hasCallbacks = Boolean(options.onGate || options.onColumn);

    const rawIR = compileCircuitToIR(this, options);

    if (method === "statevector_trajectory") {
      const startDate = new Date();
      const t0 = performance.now();
      const shots = options.trajectories ?? options.shots ?? this._engineOptions.trajectories ?? this._engineOptions.shots ?? 1024;
      const rng = this._rng || (this._rng = createRng(this._engineOptions.seed));
      let initBasis = 0;
      if (Array.isArray(initialValues)) {
        for (let w = 0; w < this.numQubits; w++) {
          if (initialValues[w]) initBasis += Math.pow(2, this.reverseBitOrder ? (this.numQubits - 1) - w : w);
        }
      }
      const traj = executeTrajectorySampling({
        rawIR,
        numQubits: this.numQubits,
        noiseModel,
        shots,
        precision,
        maxQubits: options.maxQubits ?? this._engineOptions.maxQubits,
        rng,
        reverseBitOrder: this.reverseBitOrder,
        initialBasisIndex: initBasis
      });
      this._trajectoryResult = traj;
      this._lastMethod = "statevector_trajectory";
      this.prob = traj.probabilities;
      const t1 = performance.now();
      this.stats = {
        duration: Math.round((t1 - t0) * 1000) / 1000,
        start: startDate,
        end: new Date(),
        backend: "js-trajectory",
        backendReason: "statevector-trajectory",
        originalOps: rawIR.length,
        optimizedOps: rawIR.length,
        memoryBytes: Math.pow(2, this.numQubits) * (precision === "float64" ? 16 : 8)
      };
      return;
    }

    const isDM = method === "density_matrix";
    const irOps = isDM
      ? optimizeDensityMatrixIR(rawIR, this.numQubits, noiseModel, {
          fusion: options.fusion !== undefined ? options.fusion : this._engineOptions.fusion,
          fusionThreshold: options.fusionThreshold ?? this._engineOptions.fusionThreshold,
          fusionMaxQubits: options.fusionMaxQubits ?? this._engineOptions.fusionMaxQubits,
          preserveCallbacks: hasCallbacks
        })
      : optimizeIR(rawIR, this.numQubits, {
          fusion: options.fusion !== undefined ? options.fusion : this._engineOptions.fusion,
          fusionThreshold: options.fusionThreshold ?? this._engineOptions.fusionThreshold,
          fusionMaxQubits: options.fusionMaxQubits ?? this._engineOptions.fusionMaxQubits,
          preserveCallbacks: hasCallbacks
        });

    const effectiveQubits = isDM ? 2 * this.numQubits : this.numQubits;
    const selection = selectBackend({
      numQubits: effectiveQubits,
      opCount: irOps.length,
      isAsync: false,
      precision,
      requestedBackend,
      parallelThreshold: options.parallelThreshold ?? this._engineOptions.parallelThreshold
    });

    const startDate = new Date();
    const t0 = performance.now();

    const parallelZeroDM = (
      isDM &&
      selection.backend === "wasm-threads" &&
      effectiveQubits >= 22 &&
      initialValues === undefined &&
      !options.initialState &&
      !this._initialState
    );
    if (parallelZeroDM) {
      this._stateBuffer.allocateDensityMatrix(this.numQubits, precision, selection.storageMode);
      this.prob = [];
      this.collapsed = [];
      for (const name of Object.keys(this.cregs)) {
        if (Array.isArray(this.cregs[name])) this.cregs[name].fill(0);
      }
      this.stats = { ...this.stats, duration: 0 };
      irOps.unshift({ kind: "dm_zero_init" });
    } else {
      this._initializeRunState(initialValues, options, precision, selection.storageMode, method);
    }
    this.stats.start = startDate;
    const executor = createSyncExecutor(selection.backend);
    this._executeOpsSync(irOps, executor, options);

    const t1 = performance.now();
    this.stats.end = new Date();
    this.stats.duration += Math.round((t1 - t0) * 1000) / 1000;
    this.stats.backend = selection.backend;
    this.stats.backendReason = selection.reason;
    this.stats.originalOps = rawIR.length;
    this.stats.optimizedOps = irOps.length;
    this.stats.memoryBytes = this._stateBuffer.numAmplitudes * (precision === "float64" ? 16 : 8);

    // Cache compiled IR for fast dynamic multishot re-execution
    this._lastCompiledIR = irOps;
    this._lastExecutor = executor;
    this._lastPrecision = precision;
    this._lastStorageMode = selection.storageMode;
    this._lastMethod = method;
  }

  /**
   * Asynchronous circuit execution unlocking Web Workers (wasm-threads) and WebGPU backends.
   */
  async runAsync(initialValues, options = {}) {
    this.lastRunArguments = { initialValues, options };
    options = options || {};

    if (options.strictMode !== undefined) {
      this.measureResetsQubit = !!options.strictMode;
    }
    if (options.seed !== undefined) {
      this._engineOptions.seed = options.seed;
      this._rng = createRng(options.seed);
    } else if (this._engineOptions.seed !== undefined) {
      this._rng = createRng(this._engineOptions.seed);
    }

    await refineHostCapabilitiesAsync();
    const method = options.method || this._engineOptions.method || "statevector";
    const noiseModel = options.noiseModel !== undefined ? options.noiseModel : this._engineOptions.noiseModel;
    const precision = options.precision || this._engineOptions.precision || "float64";
    const requestedBackend = options.backend || this._engineOptions.backend || "auto";
    const hasCallbacks = Boolean(options.onGate || options.onColumn);

    if (method === "statevector_trajectory") {
      this.run(initialValues, options);
      return;
    }

    const rawIR = compileCircuitToIR(this, options);
    const isDM = method === "density_matrix";
    const effectiveQubits = isDM ? 2 * this.numQubits : this.numQubits;
    const caps = detectCapabilities();
    const mayUseWebGPU = Boolean(asyncWebGPUExecutorFactory) && (
      requestedBackend === "webgpu" ||
      (requestedBackend === "auto" && precision === "float32" && caps.webgpuAvailable && effectiveQubits >= 22)
    );
    const defaultFusionMaxQ = mayUseWebGPU ? Math.min(2, this._engineOptions.fusionMaxQubits) : this._engineOptions.fusionMaxQubits;
    const irOps = isDM
      ? optimizeDensityMatrixIR(rawIR, this.numQubits, noiseModel, {
          fusion: options.fusion !== undefined ? options.fusion : this._engineOptions.fusion,
          fusionThreshold: options.fusionThreshold ?? this._engineOptions.fusionThreshold,
          fusionMaxQubits: options.fusionMaxQubits ?? defaultFusionMaxQ,
          allowCustomDMKernels: !mayUseWebGPU,
          preserveCallbacks: hasCallbacks
        })
      : optimizeIR(rawIR, this.numQubits, {
          fusion: options.fusion !== undefined ? options.fusion : this._engineOptions.fusion,
          fusionThreshold: options.fusionThreshold ?? this._engineOptions.fusionThreshold,
          fusionMaxQubits: options.fusionMaxQubits ?? defaultFusionMaxQ,
          maxDiagQubits: mayUseWebGPU ? 2 : undefined,
          preserveCallbacks: hasCallbacks
        });

    const selection = selectBackend({
      numQubits: effectiveQubits,
      opCount: irOps.length,
      isAsync: true,
      precision,
      requestedBackend,
      parallelThreshold: options.parallelThreshold ?? this._engineOptions.parallelThreshold,
      hasWorkerPool: Boolean(asyncWorkerExecutorFactory),
      hasWebGPUExecutor: Boolean(asyncWebGPUExecutorFactory)
    });

    await ensureBackendReadyAsync(selection.backend);

    const startDate = new Date();
    const t0 = performance.now();

    const parallelZeroDM = (
      isDM &&
      selection.backend === "wasm-threads" &&
      effectiveQubits >= 22 &&
      initialValues === undefined &&
      !options.initialState &&
      !this._initialState
    );
    if (parallelZeroDM) {
      this._stateBuffer.allocateDensityMatrix(this.numQubits, precision, selection.storageMode);
      this.prob = [];
      this.collapsed = [];
      for (const name of Object.keys(this.cregs)) {
        if (Array.isArray(this.cregs[name])) this.cregs[name].fill(0);
      }
      this.stats = { ...this.stats, duration: 0 };
      irOps.unshift({ kind: "dm_zero_init" });
    } else {
      this._initializeRunState(initialValues, options, precision, selection.storageMode, method);
    }
    this.stats.start = startDate;

    if (selection.backend === "webgpu" && asyncWebGPUExecutorFactory) {
      const gpuExec = await asyncWebGPUExecutorFactory();
      await gpuExec.executeCircuit(irOps, this._stateBuffer, options, this);
    } else if (selection.backend === "wasm-threads" && asyncWorkerExecutorFactory) {
      const workerExec = await asyncWorkerExecutorFactory();
      await workerExec.executeCircuit(irOps, this._stateBuffer, options, this);
    } else {
      const executor = createSyncExecutor(selection.backend);
      this._executeOpsSync(irOps, executor, options);
      this._lastExecutor = executor;
    }

    const t1 = performance.now();
    this.stats.end = new Date();
    this.stats.duration += Math.round((t1 - t0) * 1000) / 1000;
    this.stats.backend = selection.backend;
    this.stats.backendReason = selection.reason;
    this.stats.originalOps = rawIR.length;
    this.stats.optimizedOps = irOps.length;
    this.stats.memoryBytes = this._stateBuffer.numAmplitudes * (precision === "float64" ? 16 : 8);
    this._lastCompiledIR = irOps;
    this._lastPrecision = precision;
    this._lastStorageMode = selection.storageMode;
    this._lastMethod = method;
  }

  continue() {
    this.run(null, { continue: true });
  }

  stateAsArray(onlyPossible, skipItems = 0, blockSize, reverseBits) {
    const numAmplitudes = this.numAmplitudes();
    const view = this._syncBufferReady(null, "arraybuffer");
    const effectiveBlock = blockSize || (onlyPossible ? this.numAmplitudes(true) : numAmplitudes);
    const out = [];
    let count = 0;

    for (let i = 0; i < numAmplitudes; i++) {
      const ampIndex = reverseBits ? reverseBitwise(i, this.numQubits) : i;
      const re = roundFloat(view[ampIndex * 2], 14);
      const im = roundFloat(view[ampIndex * 2 + 1], 14);
      const amplitude = new ComplexValue(re, im);

      if (!onlyPossible || re || im) {
        if (count >= skipItems) {
          const indexBinStr = i.toString(2).padStart(this.numQubits, "0");
          const amplitudeStr = this.formatComplex(amplitude, { fixedWidth: true, decimalPlaces: 8, iotaChar: "i" });
          const magnitude = re * re + im * im;
          const chance = magnitude * 100;
          const chanceStr = chance.toFixed(5);
          const phase = Math.atan2(im, re);
          const phaseStr = phase.toFixed(5);
          out.push({ index: i, indexBinStr, amplitude, amplitudeStr, magnitude, chance, chanceStr, phase, phaseStr });
        }
        count++;
        if (out.length === effectiveBlock) return out;
      }
    }
    return out;
  }

  stateAsSimpleArray(reverseBits) {
    const numAmplitudes = this.numAmplitudes();
    const view = this._syncBufferReady(null, "arraybuffer");
    const out = new Array(numAmplitudes);
    for (let i = 0; i < numAmplitudes; i++) {
      const ampIndex = reverseBits ? reverseBitwise(i, this.numQubits) : i;
      out[i] = new ComplexValue(roundFloat(view[ampIndex * 2], 14), roundFloat(view[ampIndex * 2 + 1], 14));
    }
    return out;
  }

  stateAsString(onlyPossible) {
    const numAmplitudes = this.numAmplitudes();
    const view = this._syncBufferReady(null, "arraybuffer");
    let s = "";
    for (let i = 0; i < numAmplitudes; i++) {
      const re = roundFloat(view[i * 2], 14);
      const im = roundFloat(view[i * 2 + 1], 14);
      if (!onlyPossible || re || im) {
        const c = new ComplexValue(re, im);
        const m = (re * re + im * im) * 100;
        const bin = i.toString(2).padStart(this.numQubits, "0");
        const perc = m.toFixed(5).padStart(9, " ");
        s += `${this.formatComplex(c, { fixedWidth: true, decimalPlaces: 8, iotaChar: "i" })}|${bin}>\t${perc}%\n`;
      }
    }
    return s;
  }

  print(onlyPossible) {
    console.log(this.stateAsString(onlyPossible));
  }

  gotClassicalControl() {
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) {
      for (let wire = 0; wire < this.numQubits; wire++) {
        const g = this.gates[wire][col];
        if (g && g.connector === 0 && g.options?.condition?.creg) return true;
      }
    }
    return false;
  }

  gotMeasurement() {
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) {
      for (let wire = 0; wire < this.numQubits; wire++) {
        const g = this.gates[wire][col];
        if (g && g.connector === 0 && g.name === "measure") return true;
      }
    }
    return false;
  }

  gotMidCircuitMeasurement() {
    let seenMeasure = false;
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) {
      for (let wire = 0; wire < this.numQubits; wire++) {
        const g = this.gates[wire][col];
        if (g && g.connector === 0) {
          if (g.name === "measure") seenMeasure = true;
          else if (seenMeasure) return true;
        }
      }
    }
    return false;
  }

  // ---- Classical Registers ----
  cregCount() { return Object.keys(this.cregs).length; }
  getCregs() {
    const res = {};
    for (const creg of Object.keys(this.cregs)) res[creg] = this.getCregValue(creg);
    return res;
  }
  cregsAsString() {
    let s = "reg\tbin\tdec\n";
    for (const creg of Object.keys(this.cregs)) {
      const value = this.getCregValue(creg);
      const len = this.cregs[creg]?.length || 1;
      s += `${creg}\t${value.toString(2).padStart(len, "0")}\t${value}\n`;
    }
    return s;
  }
  createCreg(creg, len) {
    this.cregs[creg] = new Array(len || 1).fill(0);
  }
  removeCreg(creg) {
    const cols = this.numCols();
    const removeIds = [];
    for (let col = 0; col < cols; col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.gates[w][col];
        if (g && g.options) {
          if (g.options.creg?.name === creg && !removeIds.includes(g.id)) removeIds.push(g.id);
          if (g.options.condition?.creg === creg) delete g.options.condition;
        }
      }
    }
    delete this.cregs[creg];
    for (const id of removeIds) this.removeGate(id);
  }
  renameCreg(oldName, newName) {
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.gates[w][col];
        if (g && g.options) {
          if (g.options.creg?.name === oldName) g.options.creg.name = newName;
          if (g.options.condition?.creg === oldName) g.options.condition.creg = newName;
        }
      }
    }
    this.cregs[newName] = (this.cregs[oldName] || []).slice(0);
    delete this.cregs[oldName];
  }
  minCregSize(creg) {
    let largestBit = 0;
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.gates[w][col];
        if (g && g.options) {
          if (g.options.creg?.name === creg) {
            const tb = parseInt(g.options.creg.bit || 0, 10) || 0;
            if (tb > largestBit) largestBit = tb;
          }
          if (g.options.condition?.creg === creg) {
            const lb = g.options.condition.value > 0 ? Math.floor(Math.log2(g.options.condition.value)) : 0;
            if (lb > largestBit) largestBit = lb;
          }
        }
      }
    }
    return largestBit + 1;
  }
  resizeCreg(creg, size) {
    if (size < this.minCregSize(creg)) return;
    while (this.cregs[creg].length < size) this.cregs[creg].push(0);
    while (this.cregs[creg].length > size) this.cregs[creg].pop();
  }
  getCreg(creg) { return this.cregs[creg]; }
  setCregBit(creg, cbit, value) {
    const bit = parseInt(cbit, 10);
    if (Number.isNaN(bit) || bit < 0) {
      throw new ValidationError(`Error: invalid "cbit" argument to "setCregBit" method: expected "integer" got "${typeof cbit}".`);
    }
    if (!this.cregs[creg]) this.cregs[creg] = [];
    while (bit >= this.cregs[creg].length) this.cregs[creg].push(0);
    this.cregs[creg][bit] = value ? 1 : 0;
  }
  getCregBit(creg, cbit) {
    if (!this.cregs[creg]) throw new ValidationError(`Error: "getCregBit": unknown register "${creg}".`);
    const bit = parseInt(cbit, 10);
    if (Number.isNaN(bit) || bit < 0 || bit >= this.cregs[creg].length) {
      throw new ValidationError(`Error: "getCregBit": bit "${cbit}" not found.`);
    }
    return this.cregs[creg][bit];
  }
  cregBase(creg) {
    if (!this.cregs[creg]) throw new ValidationError(`Error: "getCregBit": unknown register "${creg}".`);
    let base = 0;
    for (const regName of Object.keys(this.cregs)) {
      if (regName === creg) return base;
      base += this.cregs[regName].length;
    }
    return base;
  }
  cregTotalBits() {
    let bits = 0;
    for (const regName of Object.keys(this.cregs)) bits += this.cregs[regName].length;
    return bits;
  }
  getCregValue(creg) {
    if (!this.cregs[creg]) throw new ValidationError(`Error: "getCregBit": unknown register "${creg}".`);
    let val = 0;
    const arr = this.cregs[creg];
    for (let i = 0; i < arr.length; i++) {
      if (arr[i]) val += Math.pow(2, i);
    }
    return val;
  }

  // ---- Measurements, Probabilities & Analysis ----
  measureAll(forceSampling) {
    if (this.collapsed && this.collapsed.length === this.numQubits && !forceSampling) {
      return this.collapsed;
    }
    const view = this._syncBufferReady(null, "arraybuffer");
    const rng = this._rng || (this._rng = createRng(this._engineOptions.seed));
    const outcomeIdx = this._lastMethod === "density_matrix"
      ? sampleDMOutcomeIndex(view, this.numQubits, rng)
      : sampleSingleOutcomeIndex(view, this.numQubits, rng);
    this.collapsed = basisIndexToBitArray(outcomeIdx, this.numQubits, this.reverseBitOrder);
    return this.collapsed;
  }

  measure(wire, creg, cbit, forceSampling) {
    if (!Number.isInteger(wire) || wire < 0 || wire >= this.numQubits) {
      throw new ValidationError(`Invalid qubit wire index "${wire}" in measure.`);
    }
    if (forceSampling || !this.collapsed || this.collapsed.length !== this.numQubits) {
      this.measureAll(forceSampling);
    }
    const val = this.collapsed[wire];
    if (creg && cbit !== undefined) {
      this.setCregBit(creg, cbit, val);
    }
    return val;
  }

  measureAllMultishot(shots, forceRerun, options = {}) {
    if (shots === undefined || shots === null) shots = 1;
    if (typeof shots !== "number" || !Number.isInteger(shots) || shots < 1) {
      throw new ValidationError(`Invalid shot count "${shots}". Expected positive integer >= 1.`);
    }
    if (!forceRerun) {
      forceRerun = this.measureResetsQubit || this.gotClassicalControl() || this.gotMidCircuitMeasurement();
    }

    if (options && options.seed !== undefined) {
      this._rng = createRng(options.seed);
    } else if (this._engineOptions.seed !== undefined) {
      this._rng = createRng(this._engineOptions.seed);
    }
    const rng = this._rng || (this._rng = createRng(this._engineOptions.seed));

    if (this._lastMethod === "statevector_trajectory" && this._trajectoryResult) {
      return { ...this._trajectoryResult.counts };
    }

    let counts;
    if (forceRerun) {
      counts = {};
      const iv = this.lastRunArguments.initialValues;
      const opts = this.lastRunArguments.options || {};
      // Reuse compiled IR & allocated buffer across shots!
      if (!this._lastCompiledIR) {
        this.run(iv, opts);
      }
      const irOps = this._lastCompiledIR;
      const executor = this._lastExecutor || createSyncExecutor("js");
      const precision = this._lastPrecision || this._engineOptions.precision || "float64";
      const storageMode = this._lastStorageMode || "arraybuffer";
      const runMethod = this._lastMethod || "statevector";

      for (let s = 0; s < shots; s++) {
        const bitStr = this.measureAll(true).slice().reverse().join("");
        counts[bitStr] = (counts[bitStr] || 0) + 1;
        if (s < shots - 1) {
          this._initializeRunState(iv, opts, precision, storageMode, runMethod);
          this._executeOpsSync(irOps, executor, opts);
        }
      }
    } else {
      const view = this._syncBufferReady(null, "arraybuffer");
      counts = this._lastMethod === "density_matrix"
        ? sampleDMMultishotHistogram(view, this.numQubits, shots, rng)
        : sampleMultishotHistogram(view, this.numQubits, shots, rng);
    }

    const noiseModel = (this.lastRunArguments?.options?.noiseModel !== undefined ? this.lastRunArguments.options.noiseModel : this._engineOptions.noiseModel);
    if (noiseModel && typeof noiseModel.hasReadoutErrors === "function" && noiseModel.hasReadoutErrors()) {
      const roErrors = noiseModel.getReadoutErrors(this.numQubits);
      const nQ = this.numQubits;
      if (nQ <= 30) {
        const activeRO = [];
        for (let q = 0; q < nQ; q++) {
          const err = roErrors[q];
          if (err && err.matrix && (err.matrix[0] < 1 || err.matrix[2] > 0)) {
            activeRO.push({ bitMask: 1 << q, p00: err.matrix[0], p01: err.matrix[2] });
          }
        }
        if (activeRO.length === 0) return counts;
        const useTyped = nQ <= 16;
        const arrCounts = useTyped ? new Int32Array(1 << nQ) : null;
        const mapCounts = useTyped ? null : new Map();
        for (const [bitStr, cnt] of Object.entries(counts)) {
          const baseMask = parseInt(bitStr, 2) | 0;
          for (let s = 0; s < cnt; s++) {
            let m = baseMask;
            for (let k = 0; k < activeRO.length; k++) {
              const ro = activeRO[k];
              if ((m & ro.bitMask) === 0) {
                if (rng() >= ro.p00) m |= ro.bitMask;
              } else {
                if (rng() < ro.p01) m &= ~ro.bitMask;
              }
            }
            if (useTyped) arrCounts[m]++;
            else mapCounts.set(m, (mapCounts.get(m) || 0) + 1);
          }
        }
        const noisyCounts = {};
        if (useTyped) {
          for (let m = 0; m < arrCounts.length; m++) {
            const c = arrCounts[m];
            if (c > 0) noisyCounts[m.toString(2).padStart(nQ, "0")] = c;
          }
        } else {
          for (const [m, c] of mapCounts.entries()) {
            noisyCounts[m.toString(2).padStart(nQ, "0")] = c;
          }
        }
        return noisyCounts;
      }
      const noisyCounts = {};
      for (const [bitStr, cnt] of Object.entries(counts)) {
        const baseBits = bitStr.split("").reverse().map((ch) => (ch === "1" ? 1 : 0));
        for (let s = 0; s < cnt; s++) {
          const b = baseBits.slice(0);
          applyReadoutErrorsToBits(b, roErrors, rng);
          const outKey = b.reverse().join("");
          noisyCounts[outKey] = (noisyCounts[outKey] || 0) + 1;
        }
      }
      return noisyCounts;
    }

    return counts;
  }

  probabilities() {
    if (this._lastMethod === "statevector_trajectory" && this._trajectoryResult) {
      this.prob = this._trajectoryResult.probabilities.slice(0);
      return this.prob;
    }
    const view = this._syncBufferReady(null, "arraybuffer");
    this.prob = this._lastMethod === "density_matrix"
      ? computeDMDiagonalProbabilities(view, this.numQubits, this.reverseBitOrder)
      : computeMarginalProbabilities(view, this.numQubits, this.reverseBitOrder);
    return this.prob;
  }

  probability(wire) {
    if (!Number.isInteger(wire) || wire < 0 || wire >= this.numQubits) {
      throw new ValidationError(`Invalid qubit wire index "${wire}" in probability.`);
    }
    if (!this.prob || this.prob.length !== this.numQubits) {
      this.probabilities();
    }
    return this.prob[wire];
  }

  densityMatrix() {
    const numAmplitudes = this.numAmplitudes();
    if (this.numQubits > 12) {
      throw new MemoryLimitError(
        `Refusing to materialize ${numAmplitudes}x${numAmplitudes} density matrix for ${this.numQubits} qubits.`
      );
    }
    const view = this._syncBufferReady(null, "arraybuffer");
    if (this._lastMethod === "density_matrix" || this._stateBuffer?.isDensityMatrix) {
      const density = new Array(numAmplitudes);
      for (let row = 0; row < numAmplitudes; row++) {
        const r = new Array(numAmplitudes);
        for (let col = 0; col < numAmplitudes; col++) {
          const off = (row | (col << this.numQubits)) * 2;
          r[col] = new ComplexValue(view[off], view[off + 1]);
        }
        density[row] = r;
      }
      return density;
    }
    const density = new Array(numAmplitudes);
    for (let row = 0; row < numAmplitudes; row++) {
      const rr = view[row * 2];
      const ri = view[row * 2 + 1];
      const r = new Array(numAmplitudes);
      for (let col = 0; col < numAmplitudes; col++) {
        const cr = view[col * 2];
        const ci = -view[col * 2 + 1];
        r[col] = new ComplexValue(rr * cr - ri * ci, rr * ci + ri * cr);
      }
      density[row] = r;
    }
    return density;
  }

  partialTrace(qubit) {
    const view = this._syncBufferReady(null, "arraybuffer");
    if (Array.isArray(qubit)) {
      if (this._lastMethod === "density_matrix" || this._stateBuffer?.isDensityMatrix) {
        return computeDMReducedMatrix(view, this.numQubits, qubit, this.reverseBitOrder);
      }
      throw new ValidationError("Multi-qubit partialTrace array requires density_matrix mode.");
    }
    if (!Number.isInteger(qubit) || qubit < 0 || qubit >= this.numQubits) {
      throw new ValidationError(`Invalid qubit index ${qubit} in partialTrace.`);
    }
    return (this._lastMethod === "density_matrix" || this._stateBuffer?.isDensityMatrix)
      ? partialTraceDM1Q(view, this.numQubits, qubit, this.reverseBitOrder)
      : partialTrace1Q(view, this.numQubits, qubit, this.reverseBitOrder);
  }

  angles() {
    const view = this._syncBufferReady(null, "arraybuffer");
    return (this._lastMethod === "density_matrix" || this._stateBuffer?.isDensityMatrix)
      ? computeDMBlochAngles(view, this.numQubits, this.reverseBitOrder)
      : computeBlochAngles(view, this.numQubits, this.reverseBitOrder);
  }

  /**
   * Extract the top `limit` highest-probability non-zero basis states in a single O(2^n log K) pass.
   * @param {number} [limit=1024]
   * @param {boolean} [reverseBits]
   */
  topStates(limit = 1024, reverseBits) {
    const view = this._syncBufferReady(null, "arraybuffer");
    const rev = reverseBits !== undefined ? Boolean(reverseBits) : this.reverseBitOrder;
    return (this._lastMethod === "density_matrix" || this._stateBuffer?.isDensityMatrix)
      ? computeDMTopStates(view, this.numQubits, limit, rev)
      : computeTopStates(view, this.numQubits, limit, rev);
  }

  /**
   * Single-call readout helper returning top basis states, per-qubit probabilities, and Bloch vectors.
   * @param {object} [options]
   * @param {number} [options.topK=1024]
   * @param {boolean} [options.reverseBits]
   */
  getReadoutSummary(options = {}) {
    const view = this._syncBufferReady(null, "arraybuffer");
    const topK = options.topK ?? 1024;
    const rev = options.reverseBits !== undefined ? Boolean(options.reverseBits) : this.reverseBitOrder;
    const isDM = this._lastMethod === "density_matrix" || this._stateBuffer?.isDensityMatrix;
    const probabilities = isDM
      ? computeDMDiagonalProbabilities(view, this.numQubits, rev)
      : computeMarginalProbabilities(view, this.numQubits, rev);
    this.prob = probabilities;
    const angles = isDM
      ? computeDMBlochAngles(view, this.numQubits, rev)
      : computeBlochAngles(view, this.numQubits, rev);
    const topStates = isDM
      ? computeDMTopStates(view, this.numQubits, topK, rev)
      : computeTopStates(view, this.numQubits, topK, rev);
    return { topStates, probabilities, angles };
  }

  trace() {
    const view = this._syncBufferReady(null, "arraybuffer");
    if (this._lastMethod === "density_matrix" || this._stateBuffer?.isDensityMatrix) {
      return computeDMTrace(view, this.numQubits);
    }
    let norm = 0;
    for (let i = 0; i < view.length; i++) norm += view[i] * view[i];
    return norm;
  }

  purity() {
    if (this._lastMethod === "density_matrix" || this._stateBuffer?.isDensityMatrix) {
      const mode = this._stateBuffer?.storageMode;
      if (mode === "wasm" || mode === "wasm-shared") {
        const exec = createSyncExecutor("wasm-simd");
        if (exec) return exec.norm(this._stateBuffer);
      }
      const view = this._syncBufferReady(null, "arraybuffer");
      return computeDMPurity(view, this.numQubits);
    }
    const view = this._syncBufferReady(null, "arraybuffer");
    let norm = 0;
    for (let i = 0; i < view.length; i++) norm += view[i] * view[i];
    return norm * norm;
  }

  entropy(base = 2) {
    const view = this._syncBufferReady(null, "arraybuffer");
    if (this._lastMethod === "density_matrix" || this._stateBuffer?.isDensityMatrix) {
      return computeDMVonNeumannEntropy(view, this.numQubits, base);
    }
    return 0; // Pure state has zero von Neumann entropy
  }

  expectationValue(observable) {
    const view = this._syncBufferReady(null, "arraybuffer");
    if (this._lastMethod === "density_matrix" || this._stateBuffer?.isDensityMatrix) {
      return computeDMExpectationValue(view, this.numQubits, observable, this.reverseBitOrder);
    }
    // Statevector pure expectation: construct local bra-ket or build DM for small n
    const N = 1 << this.numQubits;
    if (typeof observable === "string") {
      // O(2^n) Pauli expectation <psi|P|psi>
      let xMask = 0, zMask = 0, yCount = 0;
      for (let w = 0; w < this.numQubits; w++) {
        const ch = observable[this.numQubits - 1 - w];
        const bit = this.reverseBitOrder ? (this.numQubits - 1) - w : w;
        if (ch === "X") xMask |= (1 << bit);
        else if (ch === "Y") { xMask |= (1 << bit); zMask |= (1 << bit); yCount++; }
        else if (ch === "Z") zMask |= (1 << bit);
        else if (ch !== "I") throw new ValidationError(`Invalid Pauli character "${ch}".`);
      }
      let sr = 0, si = 0;
      for (let r = 0; r < N; r++) {
        const c = r ^ xMask;
        let bits = r & zMask, parity = 0;
        while (bits) { parity ^= 1; bits &= bits - 1; }
        const sgn = parity ? -1 : 1;
        const rr = view[r * 2], ri = -view[r * 2 + 1];
        const cr = view[c * 2], ci = view[c * 2 + 1];
        sr += sgn * (rr * cr - ri * ci);
        si += sgn * (rr * ci + ri * cr);
      }
      const mod = yCount & 3;
      if (mod === 1) return -si;
      if (mod === 2) return -sr;
      if (mod === 3) return si;
      return sr;
    }
    throw new ValidationError("General matrix/sum expectationValue() requires density_matrix mode or a Pauli string.");
  }

  stateFidelity(target) {
    const view = this._syncBufferReady(null, "arraybuffer");
    if (this._lastMethod === "density_matrix" || this._stateBuffer?.isDensityMatrix) {
      return computeDMStateFidelity(view, this.numQubits, target);
    }
    const N = 1 << this.numQubits;
    if (Array.isArray(target) || ArrayBuffer.isView(target)) {
      let ovR = 0, ovI = 0;
      const isInterleaved = (target instanceof Float64Array || target instanceof Float32Array) && target.length === 2 * N;
      for (let i = 0; i < N; i++) {
        const vr = view[i * 2], vi = view[i * 2 + 1];
        let tr = 0, ti = 0;
        if (isInterleaved) { tr = target[i * 2]; ti = target[i * 2 + 1]; }
        else {
          const el = target[i];
          if (typeof el === "number") tr = el;
          else if (isComplexValue(el)) { tr = el.re; ti = el.im; }
        }
        ovR += tr * vr + ti * vi;
        ovI += tr * vi - ti * vr;
      }
      return ovR * ovR + ovI * ovI;
    }
    throw new ValidationError("stateFidelity target must be a statevector (or density matrix in density_matrix mode).");
  }

  getBipartiteState(q1, q2) {
    const view = this._syncBufferReady(null, "arraybuffer");
    const N = Math.pow(2, this.numQubits);
    const bipartite = {};
    let count = 0;
    for (let i = 0; i < N; i++) {
      const r = view[i * 2], im = view[i * 2 + 1];
      if (!r && !im) continue;
      const idx = ((i & (1 << q1)) ? 1 : 0) | ((i & (1 << q2)) ? 2 : 0);
      const cur = new ComplexValue(r, im);
      if (bipartite[idx]) {
        const rawSum = complexAdd(bipartite[idx], cur);
        const abs = Math.hypot(Math.hypot(bipartite[idx].re, bipartite[idx].im), Math.hypot(cur.re, cur.im));
        const arg = rawSum.arg();
        bipartite[idx] = new ComplexValue(abs * Math.cos(arg), abs * Math.sin(arg));
      } else {
        bipartite[idx] = cur;
      }
      count++;
    }
    if (!count) bipartite["0"] = new ComplexValue(1, 0);
    return bipartite;
  }

  chanceMap() {
    const map = {};
    for (let s = 0; s < this.numQubits; s++) {
      map[s] = {};
      for (let d = 0; d < this.numQubits; d++) {
        map[s][d] = d === s ? null : {};
      }
    }
    for (let s = 0; s < this.numQubits; s++) {
      for (let d = s + 1; d < this.numQubits; d++) {
        const circ = new QuantumCircuit(2);
        circ.state = this.getBipartiteState(s, d);
        const radius = Math.abs(circ.angles()[0].radius);
        const concurence = roundFloat(1 - radius * radius, 7);
        map[s][d].entangled = concurence > 0;
        map[s][d].concurence = concurence;
        map[s][d].concurencePercent = roundFloat(concurence * 100, 2);
        map[d][s].entangled = concurence > 0;
        map[d][s].concurence = concurence;
        map[d][s].concurencePercent = roundFloat(concurence * 100, 2);
      }
    }
    return map;
  }

  // ---- Gate Inspection, Parameters, Decomposition & Multi-Controlled Helpers ----
  getGatePosById(gateId) {
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.getGateAt(col, w);
        if (g && g.id === gateId) return { wires: g.wires, col };
      }
    }
    return { wires: [], col: -1 };
  }

  getGateById(gateId) {
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.getGateAt(col, w);
        if (g && g.id === gateId) return g;
      }
    }
    return null;
  }

  getGateBefore(column, wire) {
    for (let col = column - 1; col >= 0; col--) {
      const g = this.getGateAt(col, wire);
      if (g) return g;
    }
    return null;
  }

  getGateAt(column, wire) {
    const raw = this.gates[wire]?.[column];
    if (!raw) return null;
    const gate = JSON.parse(JSON.stringify(raw));
    gate.column = column;
    gate.wires = [];
    for (let w = 0; w < this.gates.length; w++) {
      const c = this.gates[w][column];
      if (c && c.id === gate.id) gate.wires[c.connector] = w;
    }
    return gate;
  }

  getGatesAtColumn(column) {
    const gates = [];
    for (let w = 0; w < this.gates.length; w++) {
      const g = this.getGateAt(column, w);
      if (g && g.connector === 0) gates.push(g);
    }
    return gates;
  }

  getControllableGatesAtColumn(column) {
    return this.getGatesAtColumn(column).filter((g) => this.isControllableGate(g.name));
  }

  countParameterizedGates() {
    let count = 0;
    for (let col = 0; col < this.numCols(); col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.getGateAt(col, w);
        if (g && g.connector === 0 && g.options?.params && Object.keys(g.options.params).length) {
          count++;
        }
      }
    }
    return count;
  }

  findGlobalParams() {
    const res = { globalParams: [], cells: [] };
    for (let col = 0; col < this.numCols(); col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.getGateAt(col, w);
        if (g && g.connector === 0 && g.options?.params) {
          let added = false;
          for (const val of Object.values(g.options.params)) {
            if (typeof val === "string") {
              const vars = parseMathString(val).freeVariables;
              if (vars.length) {
                for (const v of vars) {
                  if (!res.globalParams.includes(v)) res.globalParams.push(v);
                }
                if (!added) {
                  res.cells.push([col, Math.max(...g.wires)]);
                  added = true;
                }
              }
            }
          }
        }
      }
    }
    return res;
  }

  getGlobalParams() { return this.findGlobalParams().globalParams; }
  gotGlobalParams() { return this.getGlobalParams().length > 0; }
  updateGlobalParams() {
    this.params = this.getGlobalParams();
    this.options = this.options || {};
    this.options.params = this.options.params || {};
    for (const p of this.params) {
      if (this.options.params[p] === undefined) this.options.params[p] = 0;
    }
    for (const k of Object.keys(this.options.params)) {
      if (!this.params.includes(k)) delete this.options.params[k];
    }
    return this.params;
  }

  isGateParamsGlobal(gate) {
    if (!gate.options?.params) return false;
    for (const v of Object.values(gate.options.params)) {
      if (typeof v !== "string" || parseMathString(v).freeVariables.length === 0) return false;
    }
    return true;
  }

  makeGateParamsGlobal(gate) {
    const globalParams = this.getGlobalParams();
    if (!gate.options?.params) return;
    for (const [pName, val] of Object.entries(gate.options.params)) {
      const isGlobal = typeof val === "string" && parseMathString(val).freeVariables.length > 0;
      if (!isGlobal) {
        let idx = 0;
        while (globalParams.includes(`var${idx}`)) idx++;
        const vName = `var${idx}`;
        globalParams.push(vName);
        for (const w of gate.wires) {
          this.gates[w][gate.column].options.params[pName] = vName;
        }
        this.params.push(vName);
        this.options.params[vName] = val;
      }
    }
  }

  makeAllParamsGlobal() {
    for (let col = 0; col < this.numCols(); col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.getGateAt(col, w);
        if (g && g.connector === 0) this.makeGateParamsGlobal(g);
      }
    }
  }

  save(decompose = false, lightweight = false) {
    this.updateGlobalParams();
    const data = {
      numQubits: this.numQubits,
      params: JSON.parse(JSON.stringify(this.params)),
      options: JSON.parse(JSON.stringify(this.options)),
      gates: JSON.parse(JSON.stringify(this.gates)),
      customGates: JSON.parse(JSON.stringify(this.customGates)),
      cregs: JSON.parse(JSON.stringify(this.cregs))
    };
    const res = decompose ? this.decompose(data) : data;
    if (lightweight) {
      if (res.gates) {
        res.gates.forEach((row) => row?.forEach((c) => { if (c?.id) delete c.id; }));
      }
      if (res.customGates) {
        for (const cg of Object.values(res.customGates)) {
          cg?.gates?.forEach((row) => row?.forEach((c) => { if (c?.id) delete c.id; }));
        }
      }
    }
    return res;
  }

  load(obj) {
    if (!obj || typeof obj !== "object") {
      throw new ValidationError("Invalid circuit object passed to load().");
    }
    this.numQubits = obj.numQubits || 1;
    this.clear();
    this.params = JSON.parse(JSON.stringify(obj.params || []));
    this.options = JSON.parse(JSON.stringify(obj.options || {}));
    this.gates = JSON.parse(JSON.stringify(obj.gates || []));
    this.customGates = JSON.parse(JSON.stringify(obj.customGates || {}));
    this.cregs = JSON.parse(JSON.stringify(obj.cregs || {}));

    this.options.params = this.options.params || {};
    this.options.hybrid = this.options.hybrid || false;
    if (!this.options.hybridOptions) this.options.hybridOptions = this.defaultHybridOptions();
    this.options.encoderDecoder = this.options.encoderDecoder || false;
    if (!this.options.encoderDecoderOptions) this.options.encoderDecoderOptions = this.defaultEncoderDecoderOptions();
  }

  decompose(obj) {
    if (!obj.gates || !obj.gates.length) return obj;
    this.updateGlobalParams();
    const injectArray = (a1, a2, pos) => a1.slice(0, pos).concat(a2).concat(a1.slice(pos));

    for (let col = 0; col < obj.gates[0].length; col++) {
      for (let wire = 0; wire < obj.numQubits; wire++) {
        const gate = obj.gates[wire][col];
        if (gate && gate.connector === 0 && !this.basicGates[gate.name]) {
          const custom = obj.customGates[gate.name];
          if (!custom) continue;
          const tmp = new QuantumCircuit();
          if (custom._fastMCInfo && (!custom.gates?.[0]?.length)) {
            const mcInfo = this.decodeMultiControlledGateName(gate.name);
            const k = mcInfo ? mcInfo.numCtrlQubits : custom._fastMCInfo.ctrlPolarity.length;
            if (k > 14) {
              throw new MemoryLimitError(
                `Refusing to decompose ${k}-controlled gate "${gate.name}" into 2^${k} elementary gates.`
              );
            }
            const expanded = custom._fastMCInfo.kind === "mcu1"
              ? this.MCU1Circuit(mcInfo ? mcInfo.ctrlQubits : custom._fastMCInfo.ctrlPolarity)
              : this.MCXCircuit(mcInfo ? mcInfo.ctrlQubits : custom._fastMCInfo.ctrlPolarity);
            tmp.load(expanded.save(true));
          } else {
            tmp.load(custom);
          }
          if (tmp.params.length && gate.options?.params) {
            const gp = gate.options.params;
            for (let cc = 0; cc < (tmp.gates[0]?.length || 0); cc++) {
              for (let ww = 0; ww < tmp.numQubits; ww++) {
                const gg = tmp.gates[ww][cc];
                if (gg && gg.connector === 0 && gg.options?.params) {
                  for (const dp of Object.keys(gg.options.params)) {
                    gg.options.params[dp] = substituteParamsInExpr(gg.options.params[dp], gp);
                  }
                }
              }
            }
          }
          if (gate.options?.condition) {
            for (let cc = 0; cc < (tmp.gates[0]?.length || 0); cc++) {
              for (let ww = 0; ww < tmp.numQubits; ww++) {
                const gg = tmp.gates[ww][cc];
                if (gg) { gg.options = gg.options || {}; gg.options.condition = gate.options.condition; }
              }
            }
          }
          const decomposed = tmp.save(true);
          if (!decomposed.gates[0].length) {
            for (let tq = 0; tq < decomposed.gates.length; tq++) decomposed.gates[tq].push(null);
          }
          const empty = new Array(decomposed.gates[0].length - 1).fill(null);
          for (let w = 0; w < obj.numQubits; w++) {
            const g = obj.gates[w][col];
            if (g && g.id === gate.id) {
              obj.gates[w].splice(col, 1);
              const ins = JSON.parse(JSON.stringify(decomposed.gates[g.connector]));
              ins.forEach((cell) => { if (cell) cell.id = `${cell.id}_${gate.id}`; });
              obj.gates[w] = injectArray(obj.gates[w], ins, col);
            } else {
              obj.gates[w] = injectArray(obj.gates[w], empty, col + 1);
            }
          }
        }
      }
    }
    obj.customGates = {};
    return obj;
  }

  decomposeGateAt(column, wire) {
    const gate = this.getGateAt(column, wire);
    if (!gate || !this.customGates[gate.name]) return;
    const obj = new QuantumCircuit();
    obj.load(this.save());
    for (let c = 0; c < (obj.gates[0]?.length || 0); c++) {
      for (let r = 0; r < obj.numQubits; r++) {
        const g = obj.gates[r][c];
        if (g && g.id !== gate.id) obj.removeGateAt(c, r);
      }
    }
    const circuit = new QuantumCircuit();
    circuit.load(obj.save(true));
    circuit.removeLeadingColumns();
    circuit.removeTrailingColumns();
    for (let i = 0; i < (circuit.gates[0]?.length || 1) - 1; i++) this.insertSpace(column + i, gate.wires);
    this.removeGate(gate.id);
    let destCol = column;
    for (let c = 0; c < (circuit.gates[0]?.length || 0); c++) {
      for (const g of circuit.getGatesAtColumn(c)) {
        this.addGate(g.name, destCol, g.wires, g.options);
      }
      destCol++;
    }
    return circuit;
  }

  removeMeasurementAndClassicalControl() {
    for (let col = 0; col < this.numCols(); col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.gates[w][col];
        if (g?.name === "measure") this.gates[w][col] = null;
        else if (g?.options?.condition) delete g.options.condition;
      }
    }
    this.cregs = {};
  }

  validCustomGateName(baseName) {
    let idx = 0;
    let name = baseName;
    while (this.basicGates[name] || this.customGates[name]) { idx++; name = `${baseName}_${idx}`; }
    return name;
  }

  convertToCustomGate(gateName, decompose, addToCircuit) {
    const tmp = new QuantumCircuit();
    tmp.load(this.save(decompose));
    tmp.removeMeasurementAndClassicalControl();
    tmp.removeLeadingColumns();
    tmp.removeTrailingColumns();
    const gName = this.validCustomGateName(gateName || "custom");
    this.registerGate(gName, tmp);
    if (addToCircuit) {
      const wires = Array.from({ length: tmp.numQubits }, (_, i) => i);
      this.clear();
      this.appendGate(gName, wires);
    }
    return gName;
  }

  splitIntoBlocks(blockSize, options = {}) {
    const blocks = [];
    let prevCondition = "{}";
    let prevIsUnitary = true;
    let currentBlock = null;

    const decomposed = new QuantumCircuit();
    decomposed.load(this.save(true));
    const numCols = decomposed.numCols();

    for (let column = 0; column < numCols; column++) {
      for (let wire = 0; wire < decomposed.numQubits; wire++) {
        const gate = decomposed.getGateAt(column, wire);
        if (!gate || gate.connector !== 0 || decomposed.gates[wire][column]?.addedToBlock) continue;
        const gateDef = this.basicGates[gate.name];
        const currentCondition = gate.options?.condition ? JSON.stringify(gate.options.condition) : "{}";
        const currentIsUnitary = Boolean(gateDef?.matrix?.length);

        const newWires = currentBlock ? [...currentBlock.wires] : [];
        for (const w of gate.wires) {
          if (!newWires.includes(w)) newWires.push(w);
        }

        if (!blocks.length || currentCondition !== prevCondition || !currentIsUnitary || !prevIsUnitary || newWires.length > blockSize) {
          currentBlock = { wires: gate.wires, gates: [gate] };
          blocks.push(currentBlock);
          if (gate.options?.condition) currentBlock.condition = gate.options.condition;
        } else {
          currentBlock.wires = newWires;
          currentBlock.gates.push(gate);
        }

        for (const ww of gate.wires) decomposed.gates[ww][column].addedToBlock = true;
        prevCondition = currentCondition;
        prevIsUnitary = currentIsUnitary;

        if (!options.verticalOnly) {
          let extColumn = column + 1;
          let extWires = [...currentBlock.wires].sort((a, b) => a - b);
          while (extColumn < numCols && extWires.length) {
            let extWire = extWires[0];
            while (extWires.length && extWire <= extWires[extWires.length - 1]) {
              const rawCell = decomposed.gates[extWire]?.[extColumn];
              const extGate = decomposed.getGateAt(extColumn, extWire);
              if (extGate && !rawCell?.addedToBlock) {
                const extGateDef = this.basicGates[extGate.name];
                const extCondition = extGate.options?.condition ? JSON.stringify(extGate.options.condition) : "{}";
                const extIsUnitary = Boolean(extGateDef?.matrix?.length);
                let gateValid = extIsUnitary && extCondition === currentCondition && extGate.wires.every((w) => extWires.includes(w));

                if (gateValid) {
                  currentBlock.gates.push(extGate);
                  for (const ww of extGate.wires) decomposed.gates[ww][extColumn].addedToBlock = true;
                } else {
                  extWires = extWires.filter((ew) => !extGate.wires.includes(ew));
                }
              }
              if (extWires.length) {
                let nextWire = extWires[extWires.length - 1] + 1;
                for (let idx = extWires.length - 1; idx >= 0; idx--) {
                  if (extWires[idx] > extWire) nextWire = extWires[idx];
                }
                extWire = nextWire;
              }
            }
            extColumn++;
          }
        }
      }
    }

    const circuit = new QuantumCircuit();
    let blockCounter = 0;
    for (const block of blocks) {
      let isBlock = false;
      if (block.wires.length <= blockSize || !!options.flexibleBlockSize) {
        isBlock = block.gates.some((g) => Boolean(this.basicGates[g.name]?.matrix?.length));
      }
      if (isBlock) {
        blockCounter++;
        const customGate = new QuantumCircuit();
        for (const gate of block.gates) {
          if (gate.options?.condition) delete gate.options.condition;
          const mappedWires = gate.wires.map((w) => block.wires.indexOf(w));
          gate.wires = mappedWires;
          customGate.appendGate(gate.name, mappedWires, gate.options);
        }
        const customGateName = `block${blockCounter}`;
        circuit.registerGate(customGateName, customGate);
        const cgOpts = block.condition ? { condition: block.condition } : {};
        circuit.appendGate(customGateName, block.wires, cgOpts);
      } else {
        for (const gate of block.gates) {
          circuit.appendGate(gate.name, gate.wires, gate.options);
        }
      }
    }
    this.load(circuit.save(false));
  }

  clearPartitions() {
    this.partitionMap = [];
    this.partitionCount = 0;
    this.partitionInfo = {};
    const numCols = this.numCols();
    for (let wire = 0; wire < this.numQubits; wire++) {
      this.partitionMap.push(new Array(numCols).fill(-1));
    }
  }

  createPartitions() {
    this.clearPartitions();
    const wirePartitions = new Array(this.numQubits).fill(-1);
    let partitionCounter = 0;
    const numCols = this.numCols();

    for (let column = 0; column < numCols; column++) {
      for (let wire = 0; wire < this.numQubits; wire++) {
        const gate = this.getGateAt(column, wire);
        if (gate?.wires) {
          const prevPartitions = [];
          for (const wr of gate.wires) {
            const p = wirePartitions[wr];
            if (!prevPartitions.includes(p)) prevPartitions.push(p);
          }
          const partition = (prevPartitions.length !== 1 || prevPartitions[0] === -1) ? partitionCounter++ : prevPartitions[0];
          for (const wr of gate.wires) {
            const oldPartition = wirePartitions[wr];
            if (oldPartition === -1) {
              wirePartitions[wr] = partition;
            } else {
              for (let i = 0; i < this.numQubits; i++) {
                if (wirePartitions[i] === oldPartition) wirePartitions[i] = partition;
              }
            }
          }
        }
      }
      for (let wire = 0; wire < this.numQubits; wire++) {
        this.partitionMap[wire][column] = wirePartitions[wire];
      }
    }
    this.partitionCount = partitionCounter;
    for (let partition = 0; partition < partitionCounter; partition++) {
      this.partitionInfo[partition] = this.partitionBounds(partition);
    }
  }

  printPartitions() {
    const numCols = this.numCols();
    for (let wire = 0; wire < this.numQubits; wire++) {
      let row = "";
      for (let column = 0; column < numCols; column++) {
        let part = this.partitionMap[wire][column];
        if (part === -1) part = " ";
        part = String(part) + (this.getGateAt(column, wire) ? "*" : " ");
        row += part.padStart(4, " ");
      }
      console.log(`q${String(wire).padStart(2, "0")}${row}`);
    }
  }

  partitionBounds(partitionIndex) {
    const bounds = {
      wire: { top: -1, bottom: -1 },
      column: { left: -1, right: -1 },
      wireMap: {},
      parents: {}
    };
    let found = false;
    const numCols = this.numCols();
    for (let column = 0; column < numCols; column++) {
      for (let wire = 0; wire < this.numQubits; wire++) {
        if (this.partitionMap[wire][column] === partitionIndex) {
          found = true;
          if (bounds.wire.top < 0) bounds.wire.top = wire;
          if (bounds.wire.bottom < wire) bounds.wire.bottom = wire;
          if (bounds.column.left < 0) bounds.column.left = column;
          if (bounds.column.right < column) bounds.column.right = column;
        }
      }
    }
    if (!found) return null;

    let partitionWire = 0;
    for (let wire = bounds.wire.top; wire <= bounds.wire.bottom; wire++) {
      if (this.partitionMap[wire][bounds.column.left] === partitionIndex) {
        bounds.wireMap[wire] = partitionWire++;
      }
    }
    bounds.numQubits = partitionWire;

    if (bounds.column.left > 0) {
      for (const wireStr of Object.keys(bounds.wireMap)) {
        const parentPartition = this.partitionMap[wireStr][bounds.column.left - 1];
        if (parentPartition >= 0) {
          if (!bounds.parents[parentPartition]) bounds.parents[parentPartition] = { links: [] };
          const parentBounds = this.partitionInfo[parentPartition];
          for (const pwire of Object.keys(parentBounds.wireMap)) {
            if (pwire === wireStr) bounds.parents[parentPartition].links.push(bounds.wireMap[wireStr]);
          }
        }
      }
    }
    return bounds;
  }

  partitionCircuit(partitionIndex) {
    const bounds = this.partitionInfo[partitionIndex];
    if (!bounds) return null;

    const combineList = [];
    let usedWires = [];
    for (const parentPartition of Object.keys(bounds.parents)) {
      const links = bounds.parents[parentPartition].links;
      combineList.push({ circuit: this.partitionCache[parentPartition], wires: links });
      usedWires = usedWires.concat(links);
    }

    const circuit = new QuantumCircuit();
    if (combineList.length > 0) {
      if (bounds.numQubits > usedWires.length) {
        const freeWires = [];
        for (let i = 0; i < bounds.numQubits; i++) {
          if (!usedWires.includes(i)) freeWires.push(i);
        }
        combineList.push({ circuit: new QuantumCircuit(bounds.numQubits - usedWires.length), wires: freeWires });
      }
      circuit.setCombinedState(combineList);
    }

    for (let column = bounds.column.left; column <= bounds.column.right; column++) {
      for (let wire = bounds.wire.top; wire <= bounds.wire.bottom; wire++) {
        if (this.partitionMap[wire][column] === partitionIndex) {
          const gate = this.getGateAt(column, wire);
          if (gate && gate.connector === 0) {
            const gateWires = gate.wires.map((wr) => bounds.wireMap[wr]);
            circuit.addGate(gate.name, column - bounds.column.left, gateWires, gate.options);
          }
        }
      }
    }
    return circuit;
  }

  getDepth(decompose) {
    const target = decompose ? (() => { const c = new QuantumCircuit(); c.load(this.save(true)); return c; })() : this;
    let depth = 0;
    const wireDepths = new Array(target.numQubits).fill(0);
    for (let col = 0; col < target.numCols(); col++) {
      for (let w = 0; w < target.numQubits; w++) {
        const g = target.getGateAt(col, w);
        if (g && g.connector === 0) {
          let curMax = 0;
          for (const gw of g.wires) if (wireDepths[gw] > curMax) curMax = wireDepths[gw];
          const nd = curMax + 1;
          for (const gw of g.wires) wireDepths[gw] = nd;
          if (nd > depth) depth = nd;
        }
      }
    }
    return depth;
  }

  usedGates(options = {}) {
    const d = new QuantumCircuit();
    d.load(this.save(true));
    const used = [];
    for (let col = 0; col < d.numCols(); col++) {
      for (let w = 0; w < d.numQubits; w++) {
        const g = d.gates[w][col];
        if (g && !used.includes(g.name)) {
          const bg = d.basicGates[g.name];
          if (!options.unitariesOnly || (bg && bg.matrix && bg.matrix.length)) used.push(g.name);
        }
      }
    }
    if (!options.noCustomGates) {
      for (const cg of Object.keys(this.customGates)) if (!used.includes(cg)) used.push(cg);
    }
    return used;
  }

  countOps(obj = this, options = {}) {
    const ops = {};
    for (let w = 0; w < obj.gates.length; w++) {
      for (let c = 0; c < obj.gates[w].length; c++) {
        const g = obj.gates[w][c];
        if (g && g.connector === 0) {
          if (this.basicGates[g.name]) ops[g.name] = (ops[g.name] || 0) + 1;
          else if (this.customGates[g.name]) {
            ops[g.name] = (ops[g.name] || 0) + 1;
            if (!options.shallow) {
              for (const [sn, sv] of Object.entries(this.countOps(this.customGates[g.name], options))) {
                ops[sn] = (ops[sn] || 0) + sv;
              }
            }
          }
        }
      }
    }
    return ops;
  }

  getCouplingMap(options = {}) {
    const d = new QuantumCircuit();
    d.load(this.save(true));
    const seen = new Set();
    const map = [];
    for (let w = 0; w < d.numQubits; w++) {
      for (let col = 0; col < d.numCols(); col++) {
        const g = d.getGateAt(col, w);
        if (g && g.connector === 0) {
          const bg = d.basicGates[g.name];
          if (options.unitariesOnly && (!bg || !bg.matrix || !bg.matrix.length)) continue;
          const key = JSON.stringify(g.wires);
          if (!seen.has(key)) { seen.add(key); map.push(g.wires); }
        }
      }
    }
    return map;
  }

  registerGate(name, obj) {
    this.customGates[name] = obj instanceof QuantumCircuit ? obj.save() : obj;
    if (this.isMultiControlledGate(name)) {
      const mcInfo = this.decodeMultiControlledGateName(name);
      if (mcInfo && mcInfo.numCtrlQubits !== this.customGates[name].numQubits - 1) {
        mcInfo.numCtrlQubits = this.customGates[name].numQubits - 1;
        const ctrlQubits = [];
        for (let i = 0; i < mcInfo.numCtrlQubits; i++) {
          ctrlQubits.push(mcInfo.ctrlQubits[i] === undefined ? true : mcInfo.ctrlQubits[i]);
        }
        mcInfo.ctrlQubits = ctrlQubits;
      }
      const rootGate = mcInfo && this.basicGates[mcInfo.rootName];
      if (rootGate?.drawingInfo?.connectors) {
        this.customGates[name].drawingInfo = this.customGates[name].drawingInfo || {};
        this.customGates[name].drawingInfo.connectors = [
          ...mcInfo.ctrlQubits.map((c) => (c ? "dot" : "ndot")),
          rootGate.drawingInfo.connectors[rootGate.drawingInfo.connectors.length - 1]
        ];
        this.customGates[name].drawingInfo.root = rootGate.drawingInfo.root;
      }
    }
  }

  grayCodeChain(numCtrlQubits, gateName, gateOptions) {
    const qControls = Array.from({ length: numCtrlQubits }, (_, i) => i);
    const qTarget = numCtrlQubits;
    const gray = generateGrayCode(numCtrlQubits);
    let lastPattern = null;
    const rules = [];
    for (const pattern of gray) {
      const lmPos = pattern.indexOf("1");
      if (lmPos < 0) continue;
      if (!lastPattern) lastPattern = pattern;
      let pos = -1;
      for (let i = 0; i < pattern.length; i++) if (pattern[i] !== lastPattern[i]) { pos = i; break; }
      if (pos >= 0) {
        if (pos !== lmPos) rules.push({ gateName: "cx", wires: [qControls[pos], qControls[lmPos]], options: null });
        else {
          const ones = [];
          for (let i = 0; i < pattern.length; i++) if (pattern[i] === "1") ones.push(i);
          for (let idx = 1; idx < ones.length; idx++) rules.push({ gateName: "cx", wires: [qControls[ones[idx]], qControls[lmPos]], options: null });
        }
      }
      let onesCount = 0;
      for (const ch of pattern) if (ch === "1") onesCount++;
      if (onesCount % 2 === 0) {
        const inv = gateOptions ? JSON.parse(JSON.stringify(gateOptions)) : null;
        if (inv?.params) {
          for (const k of Object.keys(inv.params)) {
            inv.params[k] = typeof inv.params[k] === "number" ? -inv.params[k] : `-(${inv.params[k]})`;
          }
        }
        rules.push({ gateName, wires: [qControls[lmPos], qTarget], options: inv });
      } else {
        rules.push({ gateName, wires: [qControls[lmPos], qTarget], options: gateOptions });
      }
      lastPattern = pattern;
    }
    return rules;
  }

  MCU1Circuit(ctrlQubits) {
    let numCtrlQubits = 0;
    const invertControls = [];
    if (typeof ctrlQubits === "number") numCtrlQubits = ctrlQubits;
    else {
      numCtrlQubits = ctrlQubits.length || 0;
      for (let i = 0; i < numCtrlQubits; i++) {
        if (!ctrlQubits[i] || (typeof ctrlQubits[i] === "number" && ctrlQubits[i] < 0)) invertControls.push(i);
      }
    }
    if (numCtrlQubits === 0) throw new ValidationError("Cannot create multi-controlled gate with zero control qubits.");
    const gateOptions = { params: { lambda: `lambda / ${Math.pow(2, numCtrlQubits - 1)}` } };
    const qc = new QuantumCircuit();
    const addX = () => invertControls.forEach((w) => qc.appendGate("x", w));
    if (numCtrlQubits === 1) {
      addX(); qc.appendGate("cu1", [0, 1], gateOptions); addX();
      return qc;
    }
    addX();
    for (const r of this.grayCodeChain(numCtrlQubits, "cu1", gateOptions)) qc.appendGate(r.gateName, r.wires, r.options);
    addX();
    return qc;
  }

  MCXCircuit(ctrlQubits) {
    let numCtrlQubits = 0;
    const invertControls = [];
    if (typeof ctrlQubits === "number") numCtrlQubits = ctrlQubits;
    else {
      numCtrlQubits = ctrlQubits.length || 0;
      for (let i = 0; i < numCtrlQubits; i++) {
        if (!ctrlQubits[i] || (typeof ctrlQubits[i] === "number" && ctrlQubits[i] < 0)) invertControls.push(i);
      }
    }
    if (numCtrlQubits === 0) throw new ValidationError("Cannot create multi-controlled gate with zero control qubits.");
    const qc = new QuantumCircuit();
    const addX = () => invertControls.forEach((w) => qc.appendGate("x", w));
    if (numCtrlQubits === 1) { addX(); qc.appendGate("cx", [0, 1]); addX(); return qc; }
    if (numCtrlQubits === 2) { addX(); qc.appendGate("ccx", [0, 1, 2]); addX(); return qc; }
    const mcu1 = qc.MCU1Circuit(numCtrlQubits);
    const mcu1name = `mcu1_${numCtrlQubits}`;
    const mcu1wires = Array.from({ length: numCtrlQubits + 1 }, (_, i) => i);
    qc.registerGate(mcu1name, mcu1);
    addX();
    qc.appendGate("h", numCtrlQubits);
    qc.appendGate(mcu1name, mcu1wires, { params: { lambda: "pi" } });
    addX();
    qc.appendGate("h", numCtrlQubits);
    return qc;
  }

  registerMCXGate(ctrlQubits) {
    const gateName = this.multiControlledGateName("mcx", ctrlQubits);
    const mcInfo = this.decodeMultiControlledGateName(gateName);
    let ctrlMask = 0;
    const ctrlPolarity = mcInfo.ctrlQubits.map((c, i) => {
      if (c) ctrlMask += Math.pow(2, i);
      return Boolean(c);
    });
    const numCtrlQubits = mcInfo.numCtrlQubits;
    const saved = numCtrlQubits <= 8
      ? this.MCXCircuit(ctrlQubits).save(true)
      : {
          numQubits: numCtrlQubits + 1,
          params: [],
          options: {},
          gates: Array.from({ length: numCtrlQubits + 1 }, () => []),
          customGates: {},
          cregs: {}
        };
    saved._fastMCInfo = { kind: "mcx", ctrlPolarity, ctrlMask };
    this.registerGate(gateName, saved);
    return gateName;
  }

  registerMCU1Gate(ctrlQubits) {
    const gateName = this.multiControlledGateName("mcu1", ctrlQubits);
    const mcInfo = this.decodeMultiControlledGateName(gateName);
    let ctrlMask = 0;
    const ctrlPolarity = mcInfo.ctrlQubits.map((c, i) => {
      if (c) ctrlMask += Math.pow(2, i);
      return Boolean(c);
    });
    const numCtrlQubits = mcInfo.numCtrlQubits;
    const saved = numCtrlQubits <= 8
      ? this.MCU1Circuit(ctrlQubits).save(true)
      : {
          numQubits: numCtrlQubits + 1,
          params: ["lambda"],
          options: {},
          gates: Array.from({ length: numCtrlQubits + 1 }, () => []),
          customGates: {},
          cregs: {}
        };
    saved._fastMCInfo = { kind: "mcu1", ctrlPolarity, ctrlMask };
    this.registerGate(gateName, saved);
    return gateName;
  }

  registerMultiControlledGate(rootName, ctrlQubits) {
    if (rootName === "cx") return this.registerMCXGate(ctrlQubits);
    if (rootName === "cu1") return this.registerMCU1Gate(ctrlQubits);
    return "";
  }

  getOrRegisterMultiControlledEquivalent(gateName, inverseControl) {
    const gateDef = this.basicGates[gateName];
    if (gateDef) {
      if (gateDef.drawingInfo && (gateName === "x" || gateName === "u1" || gateDef.drawingInfo.root === "x" || gateDef.drawingInfo.root === "u1")) {
        if (!this.basicGates[`c${gateName}`] || inverseControl) {
          const rootName = `c${gateDef.drawingInfo.root || gateName}`;
          const numCtrlQubits = Math.round(Math.log2(gateDef.matrix.length));
          const ctrlQubits = new Array(numCtrlQubits - 1).fill(true);
          ctrlQubits.unshift(!inverseControl);
          return this.registerMultiControlledGate(rootName, ctrlQubits);
        }
        return `c${gateName}`;
      }
      for (const [gn, tmpDef] of Object.entries(this.basicGates)) {
        if (tmpDef?.drawingInfo?.root === gateName && !inverseControl) return gn;
      }
      return null;
    }
    if (this.customGates[gateName]) {
      const mcInfo = this.decodeMultiControlledGateName(gateName);
      if (!mcInfo || !mcInfo.numCtrlQubits) return null;
      if (mcInfo.rootName === "cx" || mcInfo.rootName === "cu1") {
        mcInfo.ctrlQubits.unshift(!inverseControl);
        return this.registerMultiControlledGate(mcInfo.rootName, mcInfo.ctrlQubits);
      }
    }
    return null;
  }

  removeUnusedMultiControlledGates() {
    const ops = this.countOps(null, { shallow: false });
    for (const gn of Object.keys(this.customGates)) {
      if (!ops[gn] && this.isMultiControlledGate(gn)) delete this.customGates[gn];
    }
  }

  decodeMultiControlledGateName(gateName) {
    if (!gateName) return null;
    const splitted = gateName.split("_");
    const name = splitted[0];
    if (name !== "mcx" && name !== "mcu1") return null;
    const rootName = name === "mcx" ? "cx" : "cu1";
    if (splitted.length === 1) return { name, rootName, numCtrlQubits: 1, ctrlQubits: [true] };
    const count = parseInt(splitted[1], 10);
    if (Number.isNaN(count) || count < 1 || String(count) !== splitted[1]) return null;
    if (splitted.length >= 3) {
      const mask = splitted[2];
      const ctrlQubits = [];
      for (let i = 0; i < count; i++) {
        ctrlQubits.push(mask[i] === "1");
      }
      return { name, rootName, numCtrlQubits: count, ctrlQubits };
    }
    return { name, rootName, numCtrlQubits: count, ctrlQubits: new Array(count).fill(true) };
  }

  multiControlledGateName(namePrefix, ctrlQubits) {
    if (typeof ctrlQubits === "number") return `${namePrefix}_${ctrlQubits}`;
    let hasInverted = false;
    let suffix = "";
    for (const c of ctrlQubits) {
      if (!c || (typeof c === "number" && c < 0)) { hasInverted = true; suffix += "0"; }
      else suffix += "1";
    }
    return hasInverted ? `${namePrefix}_${ctrlQubits.length}_${suffix}` : `${namePrefix}_${ctrlQubits.length}`;
  }

  isMultiControlledGate(gateName) {
    const info = this.decodeMultiControlledGateName(gateName);
    return Boolean(info && info.numCtrlQubits);
  }

  isControllableGate(gateName) {
    const gateDef = this.basicGates[gateName];
    if (gateDef) {
      if (gateName === "x" || gateName === "u1" || gateDef.drawingInfo?.root === "x" || gateDef.drawingInfo?.root === "u1") return true;
      for (const tmp of Object.values(this.basicGates)) {
        if (tmp?.drawingInfo?.root === gateName) return true;
      }
      return false;
    }
    return this.isMultiControlledGate(gateName);
  }

  randomCircuit(numQubits, numGates, options = {}) {
    this.init(numQubits);
    const gates = options.useGates?.length ? options.useGates.slice(0) : Object.keys(this.basicGates);
    const drop = (name) => { const idx = gates.indexOf(name); if (idx >= 0) gates.splice(idx, 1); };
    if (options.noMeasure) drop("measure");
    if (options.noReset) drop("reset");
    drop("barrier");

    const cregBits = this.numQubits;
    if (gates.includes("measure") && !this.cregTotalBits()) this.createCreg("c", cregBits);

    let count = 0;
    while (count < numGates) {
      const gateName = gates[Math.floor(Math.random() * gates.length)];
      const gateDef = this.basicGates[gateName];
      const gateQubits = gateDef.matrix?.length ? Math.round(Math.log2(gateDef.matrix.length)) : 1;
      if (gateQubits <= this.numQubits) {
        const pool = Array.from({ length: this.numQubits }, (_, i) => i);
        const wires = [];
        for (let i = 0; i < gateQubits; i++) {
          wires.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
        }
        const opt = {};
        if (gateDef.params?.length) {
          opt.params = {};
          for (const p of gateDef.params) opt.params[p] = roundFloat(Math.random() * 2 * Math.PI, 4);
        }
        if (gateName === "measure") opt.creg = { name: "c", bit: wires[0] };
        else if (!options.noClassicControl && Math.random() < 0.05 && this.cregTotalBits()) {
          opt.condition = { creg: "c", value: Math.floor(Math.random() * Math.pow(2, cregBits)) };
        }
        this.appendGate(gateName, wires, opt);
        count++;
      }
    }
  }

  randomUnitary(numQubits = 1) {
    const circ = new QuantumCircuit();
    circ.randomCircuit(numQubits, numQubits * 8, { useGates: ["rx", "rz", "cz"], noMeasure: true, noReset: true, noClassicControl: true });
    return circ.circuitMatrix();
  }

  // ---- Importers & Exporters ----
  importQASM(input, errorCallback, compatibilityMode) {
    importQASM(this, input, errorCallback, compatibilityMode);
  }
  exportToQASM(options = {}, exportAsGateName, circuitReplacement, insideSubmodule) {
    return exportToQASM(this, options, exportAsGateName, circuitReplacement, insideSubmodule);
  }
  exportQASM(comment, decompose, exportAsGateName, circuitReplacement, compatibilityMode, insideSubmodule) {
    return exportToQASM(this, { comment, decompose, compatibilityMode }, exportAsGateName, circuitReplacement, insideSubmodule);
  }
  importQuil(quil, errorCallback, options, qubitNames, renamedGates, lineOffset) {
    importQuil(this, quil, errorCallback, options, qubitNames, renamedGates, lineOffset);
  }
  exportToQuil(options = {}, exportAsGateName) {
    return exportToQuil(this, options, exportAsGateName);
  }
  exportQuil(comment, decompose, exportAsGateName, versionStr) {
    return exportToQuil(this, { comment, decompose, versionStr }, exportAsGateName);
  }
  importQobj(qobj, errorCallback) {
    importQobj(this, qobj, errorCallback);
  }
  exportToQobj(options = {}, circuitReplacement) {
    return exportToQobj(this, options, circuitReplacement);
  }
  exportQobj(circuitName, experimentName, numShots, circuitReplacement) {
    return exportToQobj(this, { circuitName, experimentName, numShots }, circuitReplacement);
  }
  importIonq(data, errorCallback) {
    importIonq(this, data, errorCallback);
  }
  exportToIonq(options = {}, circuitReplacement) {
    return exportToIonq(this, options, circuitReplacement);
  }
  importRaw(data, errorCallback) {
    importRaw(this, data, errorCallback);
  }
  exportRaw() {
    return exportRaw(this);
  }
  exportQuirk() {
    return exportQuirk(this);
  }
  exportToGenerator(options = {}) {
    return exportToGenerator(this, options);
  }
  exportJavaScript(comment, decompose, exportAsGateName, asJupyter) {
    return exportJavaScript(this, comment, decompose, exportAsGateName, asJupyter);
  }
  exportToQiskit(options = {}, exportAsGateName, circuitReplacement, insideSubmodule) {
    return exportToQiskit(this, options, exportAsGateName, circuitReplacement, insideSubmodule);
  }
  exportQiskit(comment, decompose, exportAsGateName, versionStr, providerName, backendName, asJupyter, shots, circuitReplacement, insideSubmodule, hybrid, encoderDecoder) {
    return exportToQiskit(this, { comment, decompose, versionStr, providerName, backendName, asJupyter, shots, hybrid, encoderDecoder }, exportAsGateName, circuitReplacement, insideSubmodule);
  }
  exportToCudaQ(options = {}, exportAsGateName, circuitReplacement, insideSubmodule) {
    return exportToCudaQ(this, options, exportAsGateName, circuitReplacement, insideSubmodule);
  }
  exportCudaQ(comment, decompose, exportAsGateName, versionStr, providerName, backendName, asJupyter, shots, circuitReplacement, insideSubmodule, hybrid, encoderDecoder) {
    return exportToCudaQ(this, { comment, decompose, versionStr, providerName, backendName, asJupyter, shots, hybrid, encoderDecoder }, exportAsGateName, circuitReplacement, insideSubmodule);
  }
  exportToQuEST(options = {}, exportAsGateName, definedFunc) {
    return exportToQuEST(this, options, exportAsGateName, definedFunc);
  }
  exportQuEST(comment, decompose, exportAsGateName, definedFunc) {
    return exportToQuEST(this, { comment, decompose }, exportAsGateName, definedFunc);
  }
  exportToPyquil(options = {}, exportAsGateName) {
    return exportToPyquil(this, options, exportAsGateName);
  }
  exportPyquil(comment, decompose, exportAsGateName, versionStr, lattice, asQVM, asJupyter, shots, hybrid, encoderDecoder) {
    return exportToPyquil(this, { comment, decompose, versionStr, lattice, asQVM, asJupyter, shots, hybrid, encoderDecoder }, exportAsGateName);
  }
  exportToAQASM(options = {}, isExportPyAQASM, exportAsGateName, indentDepth) {
    return exportToAQASM(this, options, isExportPyAQASM, exportAsGateName, indentDepth);
  }
  exportAQASM(comment, decompose, isExportPyAQASM, exportAsGateName, asJupyter, shots, hybrid, encoderDecoder, indentDepth) {
    return exportToAQASM(this, { comment, decompose, asJupyter, shots, hybrid, encoderDecoder }, isExportPyAQASM, exportAsGateName, indentDepth);
  }
  exportToPyAQASM(options = {}, exportAsGateName) {
    return exportToAQASM(this, options, true, exportAsGateName);
  }
  exportPyAQASM(comment, decompose, exportAsGateName, asJupyter, shots, hybrid, encoderDecoder) {
    return exportToAQASM(this, { comment, decompose, asJupyter, shots, hybrid, encoderDecoder }, true, exportAsGateName);
  }
  exportToCirq(options = {}, exportAsGateName) {
    return exportToCirq(this, options, exportAsGateName);
  }
  exportCirq(comment, decompose, exportAsGateName, versionStr, asJupyter, shots, exportTfq) {
    return exportToCirq(this, { comment, decompose, versionStr, asJupyter, shots, exportTfq }, exportAsGateName);
  }
  exportToTFQ(options = {}, exportAsGateName) {
    return exportToTFQ(this, options, exportAsGateName);
  }
  exportTFQ(comment, decompose, exportAsGateName, versionStr, asJupyter, shots) {
    return exportToTFQ(this, { comment, decompose, versionStr, asJupyter, shots }, exportAsGateName);
  }
  exportToQSharp(options = {}, exportAsGateName) {
    return exportToQSharp(this, options, exportAsGateName);
  }
  exportQSharp(comment, decompose, exportAsGateName, versionStr, asJupyter, circuitName, indentDepth) {
    return exportToQSharp(this, { comment, decompose, versionStr, asJupyter, circuitName, indentDepth }, exportAsGateName);
  }
  exportToBraket(options = {}, exportAsGateName) {
    return exportToBraket(this, options, exportAsGateName);
  }
  exportBraket(comment, decompose, exportAsGateName, versionStr, asJupyter, shots, hybrid, encoderDecoder, indentDepth) {
    return exportToBraket(this, { comment, decompose, versionStr, asJupyter, shots, hybrid, encoderDecoder, indentDepth }, exportAsGateName);
  }
  getDefaultSVGThemes() {
    return getDefaultSVGThemes();
  }
  getValidSVGTheme(theme) {
    return getValidSVGTheme(theme);
  }
  exportToSVG(options, darkMode, themeName, customThemes) {
    return exportToSVG(this, options, darkMode, themeName, customThemes);
  }
  exportSVG(embedded, options) {
    const newOptions = { ...(options || {}), embedded: !!embedded };
    return exportToSVG(this, newOptions, false, "default", null);
  }
}

export default QuantumCircuit;
