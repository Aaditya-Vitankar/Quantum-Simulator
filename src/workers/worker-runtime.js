/**
 * Multi-threaded WebAssembly SIMD Execution Runtime (Statevector & Density Matrix Simulators).
 * Shares StateBuffer's WebAssembly.Memory (SharedArrayBuffer) across Web Workers / Node worker_threads
 * and executes batches of unitary, superoperator, and noise IR operations with lockstep Atomics barriers.
 */

import { WASM_BASE64 } from "../kernels/wasm-bytes.js";
import { applyOpOnViewJS } from "../kernels/wasm-backend.js";
import { applyResetQubit } from "../kernels/statevector-kernels.js";
import { WASM_HEADER_BYTES } from "../memory/state-buffer.js";
import { detectCapabilities } from "../memory/capability-probe.js";
import { CapabilityError, ExecutionTimeoutError } from "../errors.js";

const HDR_PREEXP_FLAG_BYTE = 13824;

const PARALLEL_KINDS = new Set([
  "x", "y", "z", "s", "sdg", "phase1q", "h", "rx", "ry", "rz", "u2x2",
  "cx", "cz", "cp", "swap", "xx", "yy", "zz", "sub0110",
  "ccx", "cswap", "mcx", "cu2x2", "diagn", "matn",
  "dm_depolarize1q", "dm_reset", "dm_depolarize2q", "dm_cx_depol2q", "dm_cp2q",
  "dm_swap2q", "dm_fused_cx_2q", "dm_zero_init"
]);

function canRunInWasmWorker(op, numQubits, _precision) {
  if (op.kind === "nop" || op.kind === "barrier") return true;
  if (!PARALLEL_KINDS.has(op.kind)) return false;
  if ((op.kind === "mcx" || op.kind === "cu2x2") && op.allQubits.length > 30) return false;
  if ((op.kind === "ccx" || op.kind === "cswap") && numQubits < 3) return false;
  if (op.kind === "diagn" && op.qubits.length > 5) return false;
  if (op.kind === "matn" && op.qubits.length > 4) return false;
  return true;
}

/**
 * Self-contained worker entrypoint compatible with Browser Web Workers and Node worker_threads.
 */
const WORKER_SCRIPT = `
"use strict";
let port = (typeof self !== "undefined" && typeof self.postMessage === "function") ? self : null;
const isNode = typeof self === "undefined";
const HDR_MAT_BYTES = 0;
const HDR_SORTED_Q_BYTES = 4096;
const HDR_OFFSETS_BYTES = 4224;
const HDR_PREEXP_FLAG_BYTES = 13824;
const HDR_THREAD_SCRATCH_BYTES = 13840;
const DATA_PTR = ${WASM_HEADER_BYTES};

function decodeBase64(b64) {
  if (typeof Buffer !== "undefined") return new Uint8Array(Buffer.from(b64, "base64"));
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let workerId = 0;
let numWorkers = 1;
let wasmMod = null;
let wasmMem = null;
let wasmInst = null;
let syncI32 = null;
let cachedBuf = null;
let hdrF64 = null;
let hdrI32 = null;
let preexpI32 = null;

function ensureBound(mem) {
  if (wasmInst && wasmMem === mem) {
    if (cachedBuf !== mem.buffer) {
      cachedBuf = mem.buffer;
      hdrF64 = new Float64Array(cachedBuf, HDR_MAT_BYTES, 512);
      hdrI32 = new Int32Array(cachedBuf, HDR_SORTED_Q_BYTES, 96);
      preexpI32 = new Int32Array(cachedBuf, HDR_PREEXP_FLAG_BYTES, 1);
    }
    return;
  }
  wasmMem = mem;
  wasmInst = new WebAssembly.Instance(wasmMod, { env: { memory: mem } });
  cachedBuf = mem.buffer;
  hdrF64 = new Float64Array(cachedBuf, HDR_MAT_BYTES, 512);
  hdrI32 = new Int32Array(cachedBuf, HDR_SORTED_Q_BYTES, 96);
  preexpI32 = new Int32Array(cachedBuf, HDR_PREEXP_FLAG_BYTES, 1);
}

function writeSorted(qubits) {
  const sorted = qubits.slice(0).sort((a, b) => a - b);
  for (let i = 0; i < sorted.length; i++) hdrI32[i] = sorted[i];
}

function writeSortedAndOffsets(qubits) {
  const k = qubits.length;
  const sorted = qubits.slice(0).sort((a, b) => a - b);
  for (let i = 0; i < k; i++) hdrI32[i] = sorted[i];
  const offBase = (HDR_OFFSETS_BYTES - HDR_SORTED_Q_BYTES) >> 2;
  hdrI32[offBase] = 0;
  for (let bit = 0; bit < k; bit++) {
    const half = 1 << bit;
    const qMask = 1 << qubits[bit];
    for (let j = 0; j < half; j++) {
      hdrI32[offBase + half + j] = hdrI32[offBase + j] | qMask;
    }
  }
}

function getFullK(op, n) {
  switch (op.kind) {
    case "nop":
    case "barrier":
      return 0;
    case "x": case "y": case "z": case "s": case "sdg": case "phase1q":
    case "h": case "rx": case "ry": case "rz": case "u2x2":
      return 1 << (n - 1);
    case "cx": case "cz": case "cp": case "swap":
    case "xx": case "yy": case "zz": case "sub0110":
    case "dm_depolarize1q": case "dm_reset":
      return 1 << (n - 2);
    case "ccx":
    case "cswap":
      return 1 << (n - 3);
    case "mcx":
    case "cu2x2":
      return 1 << (n - op.allQubits.length);
    case "dm_depolarize2q":
    case "dm_cx_depol2q":
    case "dm_cp2q":
    case "dm_swap2q":
    case "dm_fused_cx_2q":
      return 1 << (n - 4);
    case "dm_zero_init":
      return 1 << n;
    case "diagn":
    case "matn":
      return 1 << (n - op.qubits.length);
    default:
      return 0;
  }
}

function prepareHeader(op, ex, precision) {
  const expandFn = precision === "float64" ? ex.expand_mat_f64 : ex.expand_mat_f32;
  switch (op.kind) {
    case "u2x2":
    case "sub0110":
      hdrF64.set(op.mat, 0);
      break;
    case "ccx":
      writeSorted([op.c0, op.c1, op.tgt]);
      break;
    case "cswap":
      writeSorted([op.ctrl, op.q0, op.q1]);
      break;
    case "mcx":
      writeSorted(op.allQubits);
      break;
    case "cu2x2":
      hdrF64.set(op.mat, 0);
      writeSorted(op.allQubits);
      break;
    case "diagn":
      hdrF64.set(op.diag, 0);
      writeSortedAndOffsets(op.qubits);
      if (expandFn) expandFn(1 << op.qubits.length);
      break;
    case "matn":
      hdrF64.set(op.mat, 0);
      if (op.qubits.length === 2) {
        if (expandFn) expandFn(16);
      } else {
        writeSortedAndOffsets(op.qubits);
        if (expandFn) expandFn(1 << (op.qubits.length * 2));
      }
      break;
    case "dm_fused_cx_2q":
      if (op.sC) hdrF64.set(op.sC, 0);
      if (op.sT) hdrF64.set(op.sT, 32);
      if (expandFn) expandFn(32);
      break;
  }
}

function computeRange(op, fullK, id, totalW) {
  if (fullK <= 0) return [0, 0];
  let activeW = totalW;
  let minPerWorker = 4096;
  if (op.kind === "matn" && op.qubits.length >= 3) minPerWorker = 256;
  else if (
    op.kind === "matn" || op.kind === "diagn" ||
    op.kind === "dm_fused_cx_2q" || op.kind === "dm_cx_depol2q" ||
    op.kind === "dm_depolarize2q" || op.kind === "cu2x2" ||
    op.kind === "mcx" || op.kind === "ccx" || op.kind === "cswap"
  ) {
    minPerWorker = 1024;
  }
  if (fullK < 256) activeW = 1;
  else activeW = Math.max(1, Math.min(totalW, Math.floor(fullK / minPerWorker) || 1));

  if (id >= activeW) return [0, 0];
  if (activeW === 1) return [0, fullK];

  const rawChunk = Math.ceil(fullK / activeW);
  const alignedChunk = (rawChunk + 63) & ~63;
  const startK = id * alignedChunk;
  if (startK >= fullK) return [0, 0];
  const endK = Math.min(fullK, startK + alignedChunk);
  return [startK, endK];
}

function execSlice(op, ex, precision, startK, endK) {
  if (startK >= endK) return;
  const isF64 = precision === "float64";

  switch (op.kind) {
    case "x": (isF64 ? ex.apply_x_f64 : ex.apply_x_f32)(DATA_PTR, op.q, startK, endK); return;
    case "y": (isF64 ? ex.apply_y_f64 : ex.apply_y_f32)(DATA_PTR, op.q, startK, endK); return;
    case "z": (isF64 ? ex.apply_z_f64 : ex.apply_z_f32)(DATA_PTR, op.q, startK, endK); return;
    case "s": (isF64 ? ex.apply_phase_f64 : ex.apply_phase_f32)(DATA_PTR, op.q, 0, 1, startK, endK); return;
    case "sdg": (isF64 ? ex.apply_phase_f64 : ex.apply_phase_f32)(DATA_PTR, op.q, 0, -1, startK, endK); return;
    case "phase1q": (isF64 ? ex.apply_phase_f64 : ex.apply_phase_f32)(DATA_PTR, op.q, op.cosL, op.sinL, startK, endK); return;
    case "h": (isF64 ? ex.apply_h_f64 : ex.apply_h_f32)(DATA_PTR, op.q, startK, endK); return;
    case "rx": (isF64 ? ex.apply_rx_f64 : ex.apply_rx_f32)(DATA_PTR, op.q, op.c, op.s, startK, endK); return;
    case "ry": (isF64 ? ex.apply_ry_f64 : ex.apply_ry_f32)(DATA_PTR, op.q, op.c, op.s, startK, endK); return;
    case "rz": (isF64 ? ex.apply_rz_f64 : ex.apply_rz_f32)(DATA_PTR, op.q, op.c, op.s, startK, endK); return;
    case "u2x2": (isF64 ? ex.apply_u2x2_f64 : ex.apply_u2x2_f32)(DATA_PTR, op.q, startK, endK); return;
    case "cx": (isF64 ? ex.apply_cx_f64 : ex.apply_cx_f32)(DATA_PTR, op.ctrl, op.tgt, startK, endK); return;
    case "cz": (isF64 ? ex.apply_cz_f64 : ex.apply_cz_f32)(DATA_PTR, op.q0, op.q1, startK, endK); return;
    case "cp": (isF64 ? ex.apply_cp_f64 : ex.apply_cp_f32)(DATA_PTR, op.q0, op.q1, op.cosL, op.sinL, startK, endK); return;
    case "swap": (isF64 ? ex.apply_swap_f64 : ex.apply_swap_f32)(DATA_PTR, op.q0, op.q1, startK, endK); return;
    case "xx": (isF64 ? ex.apply_xx_f64 : ex.apply_xx_f32)(DATA_PTR, op.q0, op.q1, op.theta, startK, endK); return;
    case "yy": (isF64 ? ex.apply_yy_f64 : ex.apply_yy_f32)(DATA_PTR, op.q0, op.q1, op.theta, startK, endK); return;
    case "zz": (isF64 ? ex.apply_zz_f64 : ex.apply_zz_f32)(DATA_PTR, op.q0, op.q1, op.theta, startK, endK); return;
    case "sub0110": (isF64 ? ex.apply_sub0110_f64 : ex.apply_sub0110_f32)(DATA_PTR, HDR_PTR, op.q0, op.q1, startK, endK); return;
    case "ccx": (isF64 ? ex.apply_mcx_f64 : ex.apply_mcx_f32)(DATA_PTR, 3, (1 << op.c0) | (1 << op.c1), 1 << op.tgt, startK, endK); return;
    case "cswap": (isF64 ? ex.apply_cswap_f64 : ex.apply_cswap_f32)(DATA_PTR, 1 << op.q0, 1 << op.q1, 1 << op.ctrl, startK, endK); return;
    case "mcx": (isF64 ? ex.apply_mcx_f64 : ex.apply_mcx_f32)(DATA_PTR, op.allQubits.length, op.onesMask, 1 << op.tgt, startK, endK); return;
    case "cu2x2": (isF64 ? ex.apply_controlled_u2x2_f64 : ex.apply_controlled_u2x2_f32)(DATA_PTR, op.allQubits.length, op.onesMask, 1 << op.tgt, startK, endK); return;
    case "diagn": (isF64 ? ex.apply_diag_n_f64 : ex.apply_diag_n_f32)(DATA_PTR, op.qubits.length, startK, endK); return;
    case "matn":
      if (op.qubits.length === 2) {
        (isF64 ? ex.apply_mat_2q_f64 : ex.apply_mat_2q_f32)(DATA_PTR, op.qubits[0], op.qubits[1], startK, endK);
      } else {
        const scratchPtr = HDR_THREAD_SCRATCH_BYTES + workerId * 512;
        (isF64 ? ex.apply_mat_n_f64 : ex.apply_mat_n_f32)(DATA_PTR, op.qubits.length, scratchPtr, startK, endK);
      }
      return;
    case "dm_depolarize1q": {
      const p = op.p;
      (isF64 ? ex.dm_depolarize1q_f64 : ex.dm_depolarize1q_f32)(
        DATA_PTR, op.q, op.qCol, 1 - p * 0.5, p * 0.5, 1 - p, startK, endK
      );
      return;
    }
    case "dm_reset":
      (isF64 ? ex.dm_reset1q_f64 : ex.dm_reset1q_f32)(DATA_PTR, op.q, op.qCol, startK, endK);
      return;
    case "dm_depolarize2q": {
      const p = op.p;
      (isF64 ? ex.dm_depolarize2q_f64 : ex.dm_depolarize2q_f32)(
        DATA_PTR, op.q0, op.q1, op.q0Col, op.q1Col, 1 - p, 0.25 * p, startK, endK
      );
      return;
    }
    case "dm_cx_depol2q": {
      const p = op.p || 0;
      (isF64 ? ex.dm_cx_depol2q_f64 : ex.dm_cx_depol2q_f32)(
        DATA_PTR, op.ctrl, op.tgt, op.ctrlCol, op.tgtCol, 1 - p, 0.25 * p, p !== 0 ? 1 : 0, startK, endK
      );
      return;
    }
    case "dm_cp2q":
      (isF64 ? ex.dm_cp2q_f64 : ex.dm_cp2q_f32)(
        DATA_PTR, op.q0, op.q1, op.q0Col, op.q1Col, op.cosL, op.sinL, startK, endK
      );
      return;
    case "dm_swap2q":
      (isF64 ? ex.dm_swap2q_f64 : ex.dm_swap2q_f32)(
        DATA_PTR, op.q0, op.q1, op.q0Col, op.q1Col, startK, endK
      );
      return;
    case "dm_fused_cx_2q": {
      const p = op.p || 0;
      const flags = (op.sC ? 1 : 0) | (op.sT ? 2 : 0) | (p !== 0 ? 4 : 0);
      const scratchPtr = HDR_THREAD_SCRATCH_BYTES + workerId * 512;
      (isF64 ? ex.dm_fused_cx_2q_f64 : ex.dm_fused_cx_2q_f32)(
        DATA_PTR, op.ctrl, op.tgt, op.ctrlCol, op.tgtCol,
        1 - p, 0.25 * p, flags, scratchPtr, startK, endK
      );
      return;
    }
    case "dm_zero_init":
      (isF64 ? ex.dm_zero_init_f64 : ex.dm_zero_init_f32)(DATA_PTR, startK, endK);
      return;
  }
}

function handleMessage(msg) {
  if (msg.type === "init") {
    workerId = msg.workerId;
    numWorkers = msg.numWorkers;
    syncI32 = new Int32Array(msg.syncSAB);
    if (msg.wasmModule instanceof WebAssembly.Module) {
      wasmMod = msg.wasmModule;
    } else {
      wasmMod = new WebAssembly.Module(decodeBase64(msg.wasmBase64));
    }
    port.postMessage({ type: "ready", workerId });
    return;
  }

  if (msg.type === "runBatch") {
    try {
      ensureBound(msg.wasmMemory);
      const ex = wasmInst.exports;
      const ops = msg.ops;
      const n = msg.numQubits;
      const precision = msg.precision;

      if (workerId === 0) {
        Atomics.store(preexpI32, 0, 1);
      }

      for (let i = 0; i < ops.length; i++) {
        if (Atomics.load(syncI32, 2) !== 0) break;
        const op = ops[i];
        const stepVal = i + 1;

        if (workerId === 0) {
          prepareHeader(op, ex, precision);
          Atomics.store(syncI32, 1, stepVal);
          Atomics.notify(syncI32, 1);
        } else {
          let cur = Atomics.load(syncI32, 1);
          for (let spin = 0; spin < 400 && cur < stepVal && Atomics.load(syncI32, 2) === 0; spin++) {
            cur = Atomics.load(syncI32, 1);
          }
          while ((cur = Atomics.load(syncI32, 1)) < stepVal && Atomics.load(syncI32, 2) === 0) {
            Atomics.wait(syncI32, 1, cur);
          }
          if (Atomics.load(syncI32, 2) !== 0) break;
        }

        const fullK = getFullK(op, n);
        const range = computeRange(op, fullK, workerId, numWorkers);
        execSlice(op, ex, precision, range[0], range[1]);

        const targetDone = (i + 1) * numWorkers;
        const prev = Atomics.add(syncI32, 0, 1);
        if (workerId === 0) {
          let curDone = Atomics.load(syncI32, 0);
          for (let spin = 0; spin < 400 && curDone < targetDone && Atomics.load(syncI32, 2) === 0; spin++) {
            curDone = Atomics.load(syncI32, 0);
          }
          while ((curDone = Atomics.load(syncI32, 0)) < targetDone && Atomics.load(syncI32, 2) === 0) {
            Atomics.wait(syncI32, 0, curDone);
          }
        } else if (prev + 1 === targetDone) {
          Atomics.notify(syncI32, 0);
        }
      }

      if (workerId === 0) {
        Atomics.store(preexpI32, 0, 0);
        port.postMessage({ type: "batchDone", batchId: msg.batchId, aborted: Atomics.load(syncI32, 2) !== 0 });
      }
    } catch (err) {
      if (workerId === 0) {
        Atomics.store(preexpI32, 0, 0);
      }
      Atomics.store(syncI32, 2, 1);
      Atomics.notify(syncI32, 0);
      Atomics.notify(syncI32, 1);
      port.postMessage({ type: "batchError", batchId: msg.batchId, message: err && err.message ? err.message : String(err) });
    }
  }
}

if (!isNode && port) {
  port.onmessage = (e) => handleMessage(e.data);
} else if (typeof require === "function") {
  port = require("worker_threads").parentPort;
  port.on("message", handleMessage);
} else {
  import("node:worker_threads").then((m) => {
    port = m.parentPort;
    port.on("message", handleMessage);
  });
}
`;

let nodeWorkerModPromise = null;
function loadNodeWorkerThreads() {
  if (!nodeWorkerModPromise && typeof process !== "undefined" && process.versions?.node) {
    const spec = "node:" + "worker_threads";
    nodeWorkerModPromise = import(spec);
  }
  return nodeWorkerModPromise;
}

/**
 * Pool of reusable WASM-SIMD shared-memory worker threads.
 */
export class WorkerPoolExecutor {
  constructor(numWorkers) {
    const caps = detectCapabilities();
    const defaultWorkers = Math.max(1, Math.min(caps.logicalCores || 4, 16));
    this.numWorkers = numWorkers || defaultWorkers;
    this.workers = [];
    this.isNode = typeof Worker === "undefined";
    this.blobUrl = null;
    this.syncSAB = new SharedArrayBuffer(64);
    this.syncI32 = new Int32Array(this.syncSAB);
    this.initialized = false;
    this.initPromise = null;
    this.nextBatchId = 1;
    this.pending = new Map();
    this.wasmModule = null;
  }

  async ensureInitialized() {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const caps = detectCapabilities();
      if (!caps.hasMultithreading) {
        throw new CapabilityError("SharedArrayBuffer + Workers multithreading is not available in this runtime.");
      }

      // Decode & precompile WASM module once cleanly so worker[0..W-1] share or instantiate swiftly
      const b64 = WASM_BASE64.simdThreads;
      const bin = typeof Buffer !== "undefined"
        ? new Uint8Array(Buffer.from(b64, "base64"))
        : Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      try {
        this.wasmModule = await WebAssembly.compile(bin);
      } catch {
        this.wasmModule = null;
      }

      let NodeWorkerCtor = null;
      if (this.isNode) {
        const mod = await loadNodeWorkerThreads();
        NodeWorkerCtor = mod.Worker;
      } else if (typeof Worker === "function" && typeof Blob === "function" && typeof URL?.createObjectURL === "function") {
        const blob = new Blob([WORKER_SCRIPT], { type: "text/javascript" });
        this.blobUrl = URL.createObjectURL(blob);
      } else {
        throw new CapabilityError("No Web Worker or worker_threads constructor available.");
      }

      const readyPromises = [];
      for (let i = 0; i < this.numWorkers; i++) {
        const worker = this.isNode
          ? new NodeWorkerCtor(WORKER_SCRIPT, { eval: true })
          : new Worker(this.blobUrl);

        const p = new Promise((resolve, reject) => {
          const onMsg = (msg) => {
            if (msg.type === "ready") {
              resolve();
            } else if (msg.type === "batchDone") {
              const entry = this.pending.get(msg.batchId);
              if (entry) {
                this.pending.delete(msg.batchId);
                entry.resolve(msg);
              }
            } else if (msg.type === "batchError") {
              const entry = this.pending.get(msg.batchId);
              if (entry) {
                this.pending.delete(msg.batchId);
                entry.reject(new Error(msg.message));
              }
            }
          };

          if (this.isNode) {
            worker.on("message", onMsg);
            worker.on("error", (err) => {
              for (const entry of this.pending.values()) entry.reject(err);
              this.pending.clear();
              reject(err);
            });
          } else {
            worker.onmessage = (e) => onMsg(e.data);
            worker.onerror = (e) => {
              const err = new Error(e.message || "Worker runtime error");
              for (const entry of this.pending.values()) entry.reject(err);
              this.pending.clear();
              reject(err);
            };
          }
        });

        readyPromises.push(p);
        this.workers.push(worker);
        worker.postMessage({
          type: "init",
          workerId: i,
          numWorkers: this.numWorkers,
          syncSAB: this.syncSAB,
          wasmModule: this.wasmModule,
          wasmBase64: this.wasmModule ? null : b64
        });
      }

      await Promise.all(readyPromises);
      if (this.isNode) {
        for (const w of this.workers) {
          if (typeof w.unref === "function") w.unref();
        }
      }
      this.initialized = true;
    })();

    return this.initPromise;
  }

  async runBatch(ops, stateBuffer, options = {}) {
    if (!ops.length) return;
    await this.ensureInitialized();

    Atomics.store(this.syncI32, 0, 0);
    Atomics.store(this.syncI32, 1, 0);
    Atomics.store(this.syncI32, 2, 0);

    const batchId = this.nextBatchId++;
    const timeoutMs = typeof options.timeoutMs === "number" ? options.timeoutMs : 0;
    const signal = options.signal || null;

    if (signal && signal.aborted) {
      throw new ExecutionTimeoutError("Circuit execution aborted by AbortSignal.");
    }

    const donePromise = new Promise((resolve, reject) => {
      this.pending.set(batchId, { resolve, reject });
    });

    const onAbort = () => {
      Atomics.store(this.syncI32, 2, 1);
      Atomics.notify(this.syncI32, 0);
      Atomics.notify(this.syncI32, 1);
    };
    if (signal) signal.addEventListener("abort", onAbort, { once: true });

    let timer = null;
    if (timeoutMs > 0) {
      timer = setTimeout(onAbort, timeoutMs);
    }

    const payload = {
      type: "runBatch",
      batchId,
      ops,
      wasmMemory: stateBuffer.wasmMemory,
      numQubits: stateBuffer.numQubits,
      precision: stateBuffer.precision
    };
    if (this.isNode && this.workers[0] && typeof this.workers[0].ref === "function") {
      this.workers[0].ref();
    }
    for (let i = 0; i < this.workers.length; i++) {
      this.workers[i].postMessage(payload);
    }

    try {
      const res = await donePromise;
      if (res && res.aborted) {
        if (signal && signal.aborted) {
          throw new ExecutionTimeoutError("Circuit execution aborted by AbortSignal.");
        }
        throw new ExecutionTimeoutError(`Circuit execution exceeded timeout of ${timeoutMs}ms.`);
      }
    } finally {
      if (this.isNode && this.workers[0] && typeof this.workers[0].unref === "function") {
        this.workers[0].unref();
      }
      if (timer) clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", onAbort);
      const hdrPre = new Int32Array(stateBuffer.wasmMemory.buffer, HDR_PREEXP_FLAG_BYTE, 1);
      Atomics.store(hdrPre, 0, 0);
    }
  }

  /**
   * Execute an entire IR sequence over StateBuffer, splitting cleanly around measurements, resets, callbacks, and JS fallbacks.
   */
  async executeCircuit(irOps, stateBuffer, options = {}, circuit = null) {
    await this.ensureInitialized();

    const hasCallbacks = Boolean(options.onGate || options.onColumn);
    const timeoutMs = typeof options.timeoutMs === "number" ? options.timeoutMs : 0;
    const signal = options.signal || null;
    const startWall = performance.now();
    const numQubits = stateBuffer.numQubits;
    const precision = stateBuffer.precision;

    let batch = [];
    let gateCounter = 0;
    let lastCol = -1;

    const flushBatch = async () => {
      if (!batch.length) return;
      const elapsed = performance.now() - startWall;
      const remainingTimeout = timeoutMs > 0 ? Math.max(1, timeoutMs - elapsed) : 0;
      await this.runBatch(batch, stateBuffer, { timeoutMs: remainingTimeout, signal });
      batch = [];
      if (circuit) {
        circuit.collapsed = [];
        circuit.prob = [];
      }
    };

    for (let idx = 0; idx < irOps.length; idx++) {
      if (signal && signal.aborted) {
        throw new ExecutionTimeoutError("Circuit execution aborted by AbortSignal.");
      }
      if (timeoutMs > 0 && (performance.now() - startWall) > timeoutMs) {
        throw new ExecutionTimeoutError(`Circuit execution exceeded timeout of ${timeoutMs}ms.`);
      }

      const op = irOps[idx];

      if (hasCallbacks) {
        await flushBatch();
        if (op.col >= 0 && op.col !== lastCol) {
          if (lastCol >= 0 && options.onColumn) options.onColumn(lastCol);
          lastCol = op.col;
        }
      }

      const needsMainThread = Boolean(op.condition && op.condition.creg) ||
        op.kind === "measure" ||
        op.kind === "reset" ||
        !canRunInWasmWorker(op, numQubits, precision);

      if (needsMainThread) {
        await flushBatch();
        let executeOp = true;
        if (op.condition && op.condition.creg) {
          executeOp = circuit ? circuit.getCregValue(op.condition.creg) === op.condition.value : false;
        }
        if (executeOp) {
          if (op.kind === "measure") {
            const val = circuit.measure(op.wire, op.creg, op.cbit);
            if (op.doReset) {
              applyResetQubit(stateBuffer.refreshView(), numQubits, op.q, val);
              circuit.collapsed = [];
              circuit.prob = [];
            }
          } else if (op.kind === "reset") {
            applyResetQubit(stateBuffer.refreshView(), numQubits, op.q, 0);
            if (circuit) {
              circuit.collapsed = [];
              circuit.prob = [];
            }
          } else if (op.kind !== "nop" && op.kind !== "barrier") {
            applyOpOnViewJS(op, stateBuffer.refreshView(), numQubits);
            if (circuit) {
              circuit.collapsed = [];
              circuit.prob = [];
            }
          }
        }
      } else if (op.kind !== "nop" && op.kind !== "barrier") {
        batch.push(op);
        if (batch.length >= 2000) {
          await flushBatch();
        }
      }

      if (hasCallbacks && op.col >= 0) {
        await flushBatch();
        gateCounter++;
        if (options.onGate) options.onGate(op.col, op.wire, gateCounter);
      }
    }

    await flushBatch();
    if (hasCallbacks && lastCol >= 0 && options.onColumn) {
      options.onColumn(lastCol);
    }
  }

  terminate() {
    Atomics.store(this.syncI32, 2, 1);
    Atomics.notify(this.syncI32, 0);
    Atomics.notify(this.syncI32, 1);
    for (const w of this.workers) {
      try { w.terminate(); } catch { /* ignore */ }
    }
    this.workers = [];
    if (this.blobUrl && typeof URL?.revokeObjectURL === "function") {
      try { URL.revokeObjectURL(this.blobUrl); } catch { /* ignore */ }
      this.blobUrl = null;
    }
    this.initialized = false;
    this.initPromise = null;
  }
}

let sharedPool = null;

/**
 * Return singleton reusable WorkerPoolExecutor (created lazily).
 * @param {number} [numWorkers]
 * @returns {Promise<WorkerPoolExecutor>}
 */
export async function createWorkerExecutor(numWorkers) {
  if (!sharedPool || (numWorkers && sharedPool.numWorkers !== numWorkers)) {
    if (sharedPool && numWorkers && sharedPool.numWorkers !== numWorkers) {
      sharedPool.terminate();
    }
    sharedPool = new WorkerPoolExecutor(numWorkers);
  }
  await sharedPool.ensureInitialized();
  return sharedPool;
}

export function disposeWorkerPool() {
  if (sharedPool) {
    sharedPool.terminate();
    sharedPool = null;
  }
}
