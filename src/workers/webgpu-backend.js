/**
 * Optional WebGPU Compute Shader Execution Backend (Statevector & vectorized float32 Density Matrix).
 * Batches unitary 1-qubit and 2-qubit gate operations into dynamic-uniform GPU command buffers
 * over complex64 (`array<vec2<f32>>`) storage buffers and falls back gracefully when unavailable.
 */

import { applyOpOnViewJS } from "../kernels/wasm-backend.js";
import { applyResetQubit } from "../kernels/statevector-kernels.js";
import { CapabilityError, ExecutionTimeoutError } from "../errors.js";

const SQRT1_2 = Math.SQRT1_2;
const WORKGROUP_SIZE = 256;
const MAX_BATCH_OPS = 2048;

const WGSL_1Q = /* wgsl */ `
struct Gate1QUniform {
  q : u32,
  halfN : u32,
  stride : u32,
  loMask : u32,
  u00 : vec2<f32>,
  u01 : vec2<f32>,
  u10 : vec2<f32>,
  u11 : vec2<f32>,
};

@group(0) @binding(0) var<storage, read_write> state : array<vec2<f32>>;
@group(0) @binding(1) var<uniform> g1 : Gate1QUniform;

fn cmul(a : vec2<f32>, b : vec2<f32>) -> vec2<f32> {
  return vec2<f32>(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
}

@compute @workgroup_size(${WORKGROUP_SIZE})
fn apply1q(@builtin(global_invocation_id) gid : vec3<u32>, @builtin(num_workgroups) nwg : vec3<u32>) {
  let k = gid.x + gid.y * (nwg.x * ${WORKGROUP_SIZE}u);
  if (k >= g1.halfN) { return; }
  let hiMask = ~g1.loMask;
  let i0 = ((k & hiMask) << 1u) | (k & g1.loMask);
  let i1 = i0 | g1.stride;
  let a0 = state[i0];
  let a1 = state[i1];
  state[i0] = cmul(g1.u00, a0) + cmul(g1.u01, a1);
  state[i1] = cmul(g1.u10, a0) + cmul(g1.u11, a1);
}
`;

const WGSL_2Q = /* wgsl */ `
struct Gate2QUniform {
  q0 : u32,
  q1 : u32,
  qtrN : u32,
  loMask : u32,
  midMask : u32,
  hiMask : u32,
  m0 : u32,
  m1 : u32,
  mat : array<vec4<f32>, 8>,
};

@group(0) @binding(0) var<storage, read_write> state2 : array<vec2<f32>>;
@group(0) @binding(1) var<uniform> g2 : Gate2QUniform;

fn cmul(a : vec2<f32>, b : vec2<f32>) -> vec2<f32> {
  return vec2<f32>(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x);
}

fn getM(idx : u32) -> vec2<f32> {
  let v = g2.mat[idx >> 1u];
  if ((idx & 1u) == 0u) {
    return v.xy;
  }
  return v.zw;
}

@compute @workgroup_size(${WORKGROUP_SIZE})
fn apply2q(@builtin(global_invocation_id) gid : vec3<u32>, @builtin(num_workgroups) nwg : vec3<u32>) {
  let k = gid.x + gid.y * (nwg.x * ${WORKGROUP_SIZE}u);
  if (k >= g2.qtrN) { return; }
  let base = ((k & g2.hiMask) << 2u) | ((k & g2.midMask) << 1u) | (k & g2.loMask);
  let i0 = base;
  let i1 = base | g2.m0;
  let i2 = base | g2.m1;
  let i3 = base | g2.m0 | g2.m1;
  let a0 = state2[i0];
  let a1 = state2[i1];
  let a2 = state2[i2];
  let a3 = state2[i3];

  state2[i0] = cmul(getM(0u), a0) + cmul(getM(1u), a1) + cmul(getM(2u), a2) + cmul(getM(3u), a3);
  state2[i1] = cmul(getM(4u), a0) + cmul(getM(5u), a1) + cmul(getM(6u), a2) + cmul(getM(7u), a3);
  state2[i2] = cmul(getM(8u), a0) + cmul(getM(9u), a1) + cmul(getM(10u), a2) + cmul(getM(11u), a3);
  state2[i3] = cmul(getM(12u), a0) + cmul(getM(13u), a1) + cmul(getM(14u), a2) + cmul(getM(15u), a3);
}
`;

function opToGpuDescriptor(op) {
  switch (op.kind) {
    case "x": return { type: 1, q: op.q, mat: [0, 0, 1, 0, 1, 0, 0, 0] };
    case "y": return { type: 1, q: op.q, mat: [0, 0, 0, -1, 0, 1, 0, 0] };
    case "z": return { type: 1, q: op.q, mat: [1, 0, 0, 0, 0, 0, -1, 0] };
    case "s": return { type: 1, q: op.q, mat: [1, 0, 0, 0, 0, 0, 0, 1] };
    case "sdg": return { type: 1, q: op.q, mat: [1, 0, 0, 0, 0, 0, 0, -1] };
    case "phase1q": return { type: 1, q: op.q, mat: [1, 0, 0, 0, 0, 0, op.cosL, op.sinL] };
    case "h": return { type: 1, q: op.q, mat: [SQRT1_2, 0, SQRT1_2, 0, SQRT1_2, 0, -SQRT1_2, 0] };
    case "rx": return { type: 1, q: op.q, mat: [op.c, 0, 0, -op.s, 0, -op.s, op.c, 0] };
    case "ry": return { type: 1, q: op.q, mat: [op.c, 0, -op.s, 0, op.s, 0, op.c, 0] };
    case "rz": return { type: 1, q: op.q, mat: [op.c, -op.s, 0, 0, 0, 0, op.c, op.s] };
    case "u2x2": return { type: 1, q: op.q, mat: op.mat };
    case "cx": {
      const m = new Float32Array(32);
      m[0] = 1; m[14] = 1; m[20] = 1; m[26] = 1;
      return { type: 2, q0: op.ctrl, q1: op.tgt, mat: m };
    }
    case "cz": {
      const m = new Float32Array(32);
      m[0] = 1; m[10] = 1; m[20] = 1; m[30] = -1;
      return { type: 2, q0: op.q0, q1: op.q1, mat: m };
    }
    case "cp": {
      const m = new Float32Array(32);
      m[0] = 1; m[10] = 1; m[20] = 1; m[30] = op.cosL; m[31] = op.sinL;
      return { type: 2, q0: op.q0, q1: op.q1, mat: m };
    }
    case "swap": {
      const m = new Float32Array(32);
      m[0] = 1; m[12] = 1; m[18] = 1; m[30] = 1;
      return { type: 2, q0: op.q0, q1: op.q1, mat: m };
    }
    case "cu2x2": {
      if (op.ctrls.length !== 1) return null;
      const m = new Float32Array(32);
      m[0] = 1; // 00 -> 00
      m[20] = 1; // 10 -> 10
      // 01 (idx 1) and 11 (idx 3) receive op.mat
      m[1 * 8 + 2] = op.mat[0]; m[1 * 8 + 3] = op.mat[1];
      m[1 * 8 + 6] = op.mat[2]; m[1 * 8 + 7] = op.mat[3];
      m[3 * 8 + 2] = op.mat[4]; m[3 * 8 + 3] = op.mat[5];
      m[3 * 8 + 6] = op.mat[6]; m[3 * 8 + 7] = op.mat[7];
      return { type: 2, q0: op.ctrls[0], q1: op.tgt, mat: m };
    }
    case "diagn":
      if (op.qubits.length === 1) {
        return {
          type: 1,
          q: op.qubits[0],
          mat: [op.diag[0], op.diag[1], 0, 0, 0, 0, op.diag[2], op.diag[3]]
        };
      }
      if (op.qubits.length === 2) {
        const m = new Float32Array(32);
        // op.diag uses bit 0 = op.qubits[0], bit 1 = op.qubits[1], matching WGSL_2Q i0..i3
        m[0] = op.diag[0]; m[1] = op.diag[1];
        m[10] = op.diag[2]; m[11] = op.diag[3];
        m[20] = op.diag[4]; m[21] = op.diag[5];
        m[30] = op.diag[6]; m[31] = op.diag[7];
        return { type: 2, q0: op.qubits[0], q1: op.qubits[1], mat: m };
      }
      return null;
    case "matn":
      if (op.qubits.length === 2) {
        return { type: 2, q0: op.qubits[0], q1: op.qubits[1], mat: op.mat };
      }
      return null;
    default:
      return null;
  }
}

function computeDispatchDims(totalWorkItems, maxPerDim = 65535) {
  const groups = Math.ceil(totalWorkItems / WORKGROUP_SIZE);
  if (groups <= maxPerDim) return [groups, 1];
  const gx = maxPerDim;
  const gy = Math.ceil(groups / gx);
  return [gx, gy];
}

export class WebGPUExecutor {
  constructor() {
    this.device = null;
    this.initPromise = null;
    this.pipe1q = null;
    this.pipe2q = null;
    this.bgl1q = null;
    this.bgl2q = null;
    this.uniformAlign = 256;
    this.uniformBuf1q = null;
    this.uniformBuf2q = null;
    this.stateGpuBuf = null;
    this.readbackGpuBuf = null;
    this.stateCapBytes = 0;
  }

  async ensureInitialized() {
    if (this.device) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      if (typeof navigator === "undefined" || !navigator.gpu) {
        throw new CapabilityError("WebGPU (navigator.gpu) is not supported in this runtime.");
      }
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
      if (!adapter) {
        throw new CapabilityError("No compatible WebGPU adapter found.");
      }
      const requiredLimits = {};
      if (adapter.limits?.maxStorageBufferBindingSize) {
        requiredLimits.maxStorageBufferBindingSize = adapter.limits.maxStorageBufferBindingSize;
      }
      if (adapter.limits?.maxBufferSize) {
        requiredLimits.maxBufferSize = adapter.limits.maxBufferSize;
      }
      this.device = await adapter.requestDevice({ requiredLimits });
      this.uniformAlign = Math.max(256, this.device.limits?.minUniformBufferOffsetAlignment || 256);

      const mod1q = this.device.createShaderModule({ code: WGSL_1Q });
      const mod2q = this.device.createShaderModule({ code: WGSL_2Q });

      this.bgl1q = this.device.createBindGroupLayout({
        entries: [
          { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
          { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: 48 } }
        ]
      });
      this.bgl2q = this.device.createBindGroupLayout({
        entries: [
          { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
          { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "uniform", hasDynamicOffset: true, minBindingSize: 160 } }
        ]
      });

      this.pipe1q = this.device.createComputePipeline({
        layout: this.device.createPipelineLayout({ bindGroupLayouts: [this.bgl1q] }),
        compute: { module: mod1q, entryPoint: "apply1q" }
      });
      this.pipe2q = this.device.createComputePipeline({
        layout: this.device.createPipelineLayout({ bindGroupLayouts: [this.bgl2q] }),
        compute: { module: mod2q, entryPoint: "apply2q" }
      });

      this.uniformBuf1q = this.device.createBuffer({
        size: MAX_BATCH_OPS * this.uniformAlign,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
      });
      this.uniformBuf2q = this.device.createBuffer({
        size: MAX_BATCH_OPS * this.uniformAlign,
        usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST
      });
    })();

    return this.initPromise;
  }

  _ensureStateBuffers(byteLength) {
    if (this.stateGpuBuf && this.stateCapBytes >= byteLength) return;
    if (this.stateGpuBuf) this.stateGpuBuf.destroy();
    if (this.readbackGpuBuf) this.readbackGpuBuf.destroy();
    this.stateGpuBuf = this.device.createBuffer({
      size: byteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC
    });
    this.readbackGpuBuf = this.device.createBuffer({
      size: byteLength,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST
    });
    this.stateCapBytes = byteLength;
  }

  async _runGpuBatch(descs, numQubits, stateBuffer) {
    if (!descs.length) return;
    const N = 1 << numQubits;
    const gpuBytes = N * 8; // complex64 = vec2<f32> = 8 bytes
    const maxBinding = this.device.limits?.maxStorageBufferBindingSize || 134217728;
    if (gpuBytes > maxBinding) {
      throw new CapabilityError(`WebGPU buffer ${gpuBytes} bytes exceeds maxStorageBufferBindingSize=${maxBinding}.`);
    }

    this._ensureStateBuffers(gpuBytes);

    // Upload CPU state -> GPU storage buffer (converting f64 -> f32 if needed)
    const cpuView = stateBuffer.refreshView();
    if (stateBuffer.precision === "float32") {
      this.device.queue.writeBuffer(this.stateGpuBuf, 0, cpuView.buffer, cpuView.byteOffset, gpuBytes);
    } else {
      const f32Tmp = new Float32Array(N * 2);
      for (let i = 0; i < N * 2; i++) f32Tmp[i] = cpuView[i];
      this.device.queue.writeBuffer(this.stateGpuBuf, 0, f32Tmp);
    }

    const bg1 = this.device.createBindGroup({
      layout: this.bgl1q,
      entries: [
        { binding: 0, resource: { buffer: this.stateGpuBuf, size: gpuBytes } },
        { binding: 1, resource: { buffer: this.uniformBuf1q, size: 48 } }
      ]
    });
    const bg2 = this.device.createBindGroup({
      layout: this.bgl2q,
      entries: [
        { binding: 0, resource: { buffer: this.stateGpuBuf, size: gpuBytes } },
        { binding: 1, resource: { buffer: this.uniformBuf2q, size: 160 } }
      ]
    });

    const align = this.uniformAlign;
    const u1Buf = new ArrayBuffer(MAX_BATCH_OPS * align);
    const u2Buf = new ArrayBuffer(MAX_BATCH_OPS * align);
    const u1U32 = new Uint32Array(u1Buf);
    const u1F32 = new Float32Array(u1Buf);
    const u2U32 = new Uint32Array(u2Buf);
    const u2F32 = new Float32Array(u2Buf);

    let offset = 0;
    while (offset < descs.length) {
      const chunkEnd = Math.min(descs.length, offset + MAX_BATCH_OPS);
      let c1 = 0;
      let c2 = 0;

      const encoder = this.device.createCommandEncoder();
      const maxDim = this.device.limits?.maxComputeWorkgroupsPerDimension || 65535;
      const halfN = N >>> 1;
      const qtrN = numQubits >= 2 ? (N >>> 2) : 0;

      for (let idx = offset; idx < chunkEnd; idx++) {
        const d = descs[idx];
        const pass = encoder.beginComputePass();
        if (d.type === 1) {
          const base = (c1 * align) >>> 2;
          const stride = 1 << d.q;
          u1U32[base + 0] = d.q;
          u1U32[base + 1] = halfN;
          u1U32[base + 2] = stride;
          u1U32[base + 3] = stride - 1;
          for (let j = 0; j < 8; j++) u1F32[base + 4 + j] = d.mat[j];
          pass.setPipeline(this.pipe1q);
          pass.setBindGroup(0, bg1, [c1 * align]);
          const [gx, gy] = computeDispatchDims(halfN, maxDim);
          pass.dispatchWorkgroups(gx, gy);
          c1++;
        } else {
          const base = (c2 * align) >>> 2;
          const qLo = Math.min(d.q0, d.q1);
          const qHi = Math.max(d.q0, d.q1);
          const loMask = (1 << qLo) - 1;
          const hiSub = (1 << (qHi - 1)) - 1;
          u2U32[base + 0] = d.q0;
          u2U32[base + 1] = d.q1;
          u2U32[base + 2] = qtrN;
          u2U32[base + 3] = loMask;
          u2U32[base + 4] = hiSub ^ loMask;
          u2U32[base + 5] = (~hiSub) >>> 0;
          u2U32[base + 6] = 1 << d.q0;
          u2U32[base + 7] = 1 << d.q1;
          for (let j = 0; j < 32; j++) u2F32[base + 8 + j] = d.mat[j];
          pass.setPipeline(this.pipe2q);
          pass.setBindGroup(0, bg2, [c2 * align]);
          const [gx, gy] = computeDispatchDims(qtrN, maxDim);
          pass.dispatchWorkgroups(gx, gy);
          c2++;
        }
        pass.end();
      }

      if (c1 > 0) this.device.queue.writeBuffer(this.uniformBuf1q, 0, u1Buf, 0, c1 * align);
      if (c2 > 0) this.device.queue.writeBuffer(this.uniformBuf2q, 0, u2Buf, 0, c2 * align);

      if (chunkEnd === descs.length) {
        encoder.copyBufferToBuffer(this.stateGpuBuf, 0, this.readbackGpuBuf, 0, gpuBytes);
      }
      this.device.queue.submit([encoder.finish()]);
      offset = chunkEnd;
    }

    await this.readbackGpuBuf.mapAsync(GPUMapMode.READ, 0, gpuBytes);
    const mapped = new Float32Array(this.readbackGpuBuf.getMappedRange(0, gpuBytes));
    const dest = stateBuffer.refreshView();
    if (stateBuffer.precision === "float32") {
      dest.set(mapped);
    } else {
      for (let i = 0; i < N * 2; i++) dest[i] = mapped[i];
    }
    this.readbackGpuBuf.unmap();
  }

  async executeCircuit(irOps, stateBuffer, options = {}, circuit = null) {
    await this.ensureInitialized();

    const hasCallbacks = Boolean(options.onGate || options.onColumn);
    const timeoutMs = typeof options.timeoutMs === "number" ? options.timeoutMs : 0;
    const signal = options.signal || null;
    const startWall = performance.now();
    const numQubits = stateBuffer.numQubits;

    let batch = [];
    let gateCounter = 0;
    let lastCol = -1;

    const flush = async () => {
      if (!batch.length) return;
      await this._runGpuBatch(batch, numQubits, stateBuffer);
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
        await flush();
        if (op.col >= 0 && op.col !== lastCol) {
          if (lastCol >= 0 && options.onColumn) options.onColumn(lastCol);
          lastCol = op.col;
        }
      }

      const desc = (op.condition && op.condition.creg) || op.kind === "measure" || op.kind === "reset"
        ? null
        : opToGpuDescriptor(op);

      if (!desc) {
        await flush();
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
      } else {
        batch.push(desc);
      }

      if (hasCallbacks && op.col >= 0) {
        await flush();
        gateCounter++;
        if (options.onGate) options.onGate(op.col, op.wire, gateCounter);
      }
    }

    await flush();
    if (hasCallbacks && lastCol >= 0 && options.onColumn) {
      options.onColumn(lastCol);
    }
  }

  dispose() {
    if (this.uniformBuf1q) this.uniformBuf1q.destroy();
    if (this.uniformBuf2q) this.uniformBuf2q.destroy();
    if (this.stateGpuBuf) this.stateGpuBuf.destroy();
    if (this.readbackGpuBuf) this.readbackGpuBuf.destroy();
    this.uniformBuf1q = null;
    this.uniformBuf2q = null;
    this.stateGpuBuf = null;
    this.readbackGpuBuf = null;
    if (this.device && typeof this.device.destroy === "function") {
      try { this.device.destroy(); } catch { /* ignore */ }
    }
    this.device = null;
    this.initPromise = null;
  }
}

let sharedGpuExecutor = null;

export async function createWebGPUExecutor() {
  if (!sharedGpuExecutor) {
    sharedGpuExecutor = new WebGPUExecutor();
  }
  await sharedGpuExecutor.ensureInitialized();
  return sharedGpuExecutor;
}
