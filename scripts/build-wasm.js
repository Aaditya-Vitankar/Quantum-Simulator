/**
 * Build script that generates WebAssembly Text (WAT) kernels for:
 *   1. simd: v128 SIMD kernels with unshared memory
 *   2. simdThreads: v128 SIMD kernels with shared memory (Web Workers + SharedArrayBuffer)
 *   3. scalar: baseline non-SIMD kernels (fallback for runtimes without WASM SIMD)
 * Compiles via `wabt` and writes compact base64-encoded binaries into `src/kernels/wasm-bytes.js`.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import wabtFactory from "wabt";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const HDR_MAT = 0;
const HDR_SORTED_Q = 4096;
const HDR_OFFSETS = 4224;
const HDR_SCRATCH = 4480;
const HDR_EXP_MAT = 5632;
const HDR_PREEXP_FLAG = 13824;

/**
 * Generate WAT source parameterized by `simd` and `shared`.
 */
function buildWat({ simd, shared }) {
  const memDecl = shared
    ? `(import "env" "memory" (memory 1 65536 shared))`
    : `(import "env" "memory" (memory 1))`;

  // Helper: complex mul of v128 $a=[ar,ai] with pre-expanded $urr=[ur,ur], $uii=[-ui,ui]
  const simdCMulPre = (aVar, aSwVar, urrExpr, uiiExpr) => `
    (f64x2.add
      (f64x2.mul ${aVar} ${urrExpr})
      (f64x2.mul ${aSwVar} ${uiiExpr}))`;

  // Helper: complex mul of v128 f32x4 $a=[r0,i0,r1,i1] with $urr=[ur,ur,ur,ur], $uii=[-ui,ui,-ui,ui]
  const simdCMulF32Pre = (aVar, aSwVar, urrExpr, uiiExpr) => `
    (f32x4.add
      (f32x4.mul ${aVar} ${urrExpr})
      (f32x4.mul ${aSwVar} ${uiiExpr}))`;

  const F32_SW_MASK = "4 5 6 7 0 1 2 3 12 13 14 15 8 9 10 11";

  // Helper: inline f64 complex mul in scalar mode storing into $outR, $outI
  const scalarCMul = (ar, ai, ur, ui, outR, outI) => `
    (local.set ${outR} (f64.sub (f64.mul ${ar} ${ur}) (f64.mul ${ai} ${ui})))
    (local.set ${outI} (f64.add (f64.mul ${ar} ${ui}) (f64.mul ${ai} ${ur})))`;

  // Index0 helper function used by multi-qubit and multi-controlled kernels
  const helperFns = `
  (func $index0_sorted (param $m i32) (param $k i32) (result i32)
    (local $j i32)
    (local $q i32)
    (local $low i32)
    (local $mask i32)
    (local.set $j (i32.const 0))
    (block $done
      (loop $loop
        (br_if $done (i32.ge_u (local.get $j) (local.get $m)))
        (local.set $q (i32.load (i32.add (i32.const ${HDR_SORTED_Q}) (i32.shl (local.get $j) (i32.const 2)))))
        (local.set $mask (i32.sub (i32.shl (i32.const 1) (local.get $q)) (i32.const 1)))
        (local.set $low (i32.and (local.get $k) (local.get $mask)))
        (local.set $k
          (i32.or
            (i32.shl (i32.shr_u (local.get $k) (local.get $q)) (i32.add (local.get $q) (i32.const 1)))
            (local.get $low)))
        (local.set $j (i32.add (local.get $j) (i32.const 1)))
        (br $loop)
      )
    )
    (local.get $k)
  )
  `;

  // 1Q block-chunked loop scaffold
  function gen1QKernel(name, extraParams, initCode, q0Body, genBody) {
    return `
  (func (export "${name}") (param $dataPtr i32) (param $q i32) ${extraParams} (param $startK i32) (param $endK i32)
    (local $stride i32)
    (local $strideBytes i32)
    (local $loMask i32)
    (local $hiMask i32)
    (local $k i32)
    (local $rem i32)
    (local $chunk i32)
    (local $i0 i32)
    (local $p0 i32)
    (local $p1 i32)
    (local $pEnd i32)
    ${initCode.locals || ""}
    ${initCode.body || ""}
    (if (i32.eqz (local.get $q))
      (then
        (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (local.get $startK) (i32.const 5))))
        (local.set $pEnd (i32.add (local.get $dataPtr) (i32.shl (local.get $endK) (i32.const 5))))
        (block $q0_done
          (loop $q0_loop
            (br_if $q0_done (i32.ge_u (local.get $p0) (local.get $pEnd)))
            ${q0Body}
            (local.set $p0 (i32.add (local.get $p0) (i32.const 32)))
            (br $q0_loop)
          )
        )
        (return)
      )
    )
    (local.set $stride (i32.shl (i32.const 1) (local.get $q)))
    (local.set $strideBytes (i32.shl (local.get $stride) (i32.const 4)))
    (local.set $loMask (i32.sub (local.get $stride) (i32.const 1)))
    (local.set $hiMask (i32.xor (i32.const -1) (local.get $loMask)))
    (local.set $k (local.get $startK))
    (block $outer_done
      (loop $outer_loop
        (br_if $outer_done (i32.ge_u (local.get $k) (local.get $endK)))
        (local.set $rem (i32.sub (local.get $stride) (i32.and (local.get $k) (local.get $loMask))))
        (local.set $chunk (i32.sub (local.get $endK) (local.get $k)))
        (if (i32.lt_u (local.get $rem) (local.get $chunk))
          (then (local.set $chunk (local.get $rem)))
        )
        (local.set $i0
          (i32.or
            (i32.shl (i32.and (local.get $k) (local.get $hiMask)) (i32.const 1))
            (i32.and (local.get $k) (local.get $loMask))))
        (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (local.get $i0) (i32.const 4))))
        (local.set $p1 (i32.add (local.get $p0) (local.get $strideBytes)))
        (local.set $pEnd (i32.add (local.get $p0) (i32.shl (local.get $chunk) (i32.const 4))))
        (block $in_done
          (loop $in_loop
            (br_if $in_done (i32.ge_u (local.get $p0) (local.get $pEnd)))
            ${genBody}
            (local.set $p0 (i32.add (local.get $p0) (i32.const 16)))
            (local.set $p1 (i32.add (local.get $p1) (i32.const 16)))
            (br $in_loop)
          )
        )
        (local.set $k (i32.add (local.get $k) (local.get $chunk)))
        (br $outer_loop)
      )
    )
  )`;
  }

  // 2-qubit lo/hi index pair scaffold
  function gen2QKernel(name, extraParams, initCode, body) {
    return `
  (func (export "${name}") (param $dataPtr i32) (param $q0 i32) (param $q1 i32) ${extraParams} (param $startK i32) (param $endK i32)
    (local $qLo i32)
    (local $qHi i32)
    (local $loMask i32)
    (local $midMask i32)
    (local $hiMask i32)
    (local $m0 i32)
    (local $m1 i32)
    (local $k i32)
    (local $base i32)
    (local $p0 i32)
    (local $p1 i32)
    ${initCode.locals || ""}
    ${initCode.body || ""}
    (if (i32.lt_u (local.get $q0) (local.get $q1))
      (then (local.set $qLo (local.get $q0)) (local.set $qHi (local.get $q1)))
      (else (local.set $qLo (local.get $q1)) (local.set $qHi (local.get $q0)))
    )
    (local.set $loMask (i32.sub (i32.shl (i32.const 1) (local.get $qLo)) (i32.const 1)))
    (local.set $midMask (i32.xor (i32.sub (i32.shl (i32.const 1) (i32.sub (local.get $qHi) (i32.const 1))) (i32.const 1)) (local.get $loMask)))
    (local.set $hiMask (i32.xor (i32.const -1) (i32.sub (i32.shl (i32.const 1) (i32.sub (local.get $qHi) (i32.const 1))) (i32.const 1))))
    (local.set $m0 (i32.shl (i32.const 1) (local.get $q0)))
    (local.set $m1 (i32.shl (i32.const 1) (local.get $q1)))
    (local.set $k (local.get $startK))
    (block $done
      (loop $loop
        (br_if $done (i32.ge_u (local.get $k) (local.get $endK)))
        (local.set $base
          (i32.or
            (i32.or
              (i32.shl (i32.and (local.get $k) (local.get $hiMask)) (i32.const 2))
              (i32.shl (i32.and (local.get $k) (local.get $midMask)) (i32.const 1)))
            (i32.and (local.get $k) (local.get $loMask))))
        ${body}
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $loop)
      )
    )
  )`;
  }

  // 1Q block-chunked f32x4 (complex64: 8B/amp, 2 amps per v128 for q>=1) loop scaffold
  function gen1QKernelF32(name, extraParams, initCode, q0Body, simdBody, tailBody) {
    return `
  (func (export "${name}") (param $dataPtr i32) (param $q i32) ${extraParams} (param $startK i32) (param $endK i32)
    (local $stride i32)
    (local $strideBytes i32)
    (local $loMask i32)
    (local $hiMask i32)
    (local $k i32)
    (local $rem i32)
    (local $chunk i32)
    (local $i0 i32)
    (local $p0 i32)
    (local $p1 i32)
    (local $pEnd i32)
    ${initCode.locals || ""}
    ${initCode.body || ""}
    (if (i32.eqz (local.get $q))
      (then
        (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (local.get $startK) (i32.const 4))))
        (local.set $pEnd (i32.add (local.get $dataPtr) (i32.shl (local.get $endK) (i32.const 4))))
        (block $q0_done
          (loop $q0_loop
            (br_if $q0_done (i32.ge_u (local.get $p0) (local.get $pEnd)))
            ${q0Body}
            (local.set $p0 (i32.add (local.get $p0) (i32.const 16)))
            (br $q0_loop)
          )
        )
        (return)
      )
    )
    (local.set $stride (i32.shl (i32.const 1) (local.get $q)))
    (local.set $strideBytes (i32.shl (local.get $stride) (i32.const 3)))
    (local.set $loMask (i32.sub (local.get $stride) (i32.const 1)))
    (local.set $hiMask (i32.xor (i32.const -1) (local.get $loMask)))
    (local.set $k (local.get $startK))
    (block $outer_done
      (loop $outer_loop
        (br_if $outer_done (i32.ge_u (local.get $k) (local.get $endK)))
        (local.set $rem (i32.sub (local.get $stride) (i32.and (local.get $k) (local.get $loMask))))
        (local.set $chunk (i32.sub (local.get $endK) (local.get $k)))
        (if (i32.lt_u (local.get $rem) (local.get $chunk))
          (then (local.set $chunk (local.get $rem)))
        )
        (local.set $i0
          (i32.or
            (i32.shl (i32.and (local.get $k) (local.get $hiMask)) (i32.const 1))
            (i32.and (local.get $k) (local.get $loMask))))
        (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (local.get $i0) (i32.const 3))))
        (local.set $p1 (i32.add (local.get $p0) (local.get $strideBytes)))
        (local.set $pEnd (i32.add (local.get $p0) (i32.shl (local.get $chunk) (i32.const 3))))
        (block $in_done
          (loop $in_loop
            (br_if $in_done (i32.gt_u (i32.add (local.get $p0) (i32.const 16)) (local.get $pEnd)))
            ${simdBody}
            (local.set $p0 (i32.add (local.get $p0) (i32.const 16)))
            (local.set $p1 (i32.add (local.get $p1) (i32.const 16)))
            (br $in_loop)
          )
        )
        (block $tail_done
          (loop $tail_loop
            (br_if $tail_done (i32.ge_u (local.get $p0) (local.get $pEnd)))
            ${tailBody}
            (local.set $p0 (i32.add (local.get $p0) (i32.const 8)))
            (local.set $p1 (i32.add (local.get $p1) (i32.const 8)))
            (br $tail_loop)
          )
        )
        (local.set $k (i32.add (local.get $k) (local.get $chunk)))
        (br $outer_loop)
      )
    )
  )`;
  }

  // ---- Build SIMD or Scalar Kernel Bodies ----
  const f64Kernels = simd ? `
  ${gen1QKernel("apply_x_f64", "",
    { locals: "(local $a0 v128) (local $a1 v128)" },
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load offset=16 (local.get $p0)))
      (v128.store (local.get $p0) (local.get $a1))
      (v128.store offset=16 (local.get $p0) (local.get $a0))
    `,
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load (local.get $p1)))
      (v128.store (local.get $p0) (local.get $a1))
      (v128.store (local.get $p1) (local.get $a0))
    `
  )}

  ${gen1QKernel("apply_y_f64", "",
    {
      locals: "(local $a0 v128) (local $a1 v128) (local $s0 v128) (local $s1 v128)",
      body: `
        (local.set $s0 (v128.const f64x2 1.0 -1.0))
        (local.set $s1 (v128.const f64x2 -1.0 1.0))
      `
    },
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load offset=16 (local.get $p0)))
      (v128.store (local.get $p0) (f64x2.mul (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a1) (local.get $a1)) (local.get $s0)))
      (v128.store offset=16 (local.get $p0) (f64x2.mul (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a0) (local.get $a0)) (local.get $s1)))
    `,
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load (local.get $p1)))
      (v128.store (local.get $p0) (f64x2.mul (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a1) (local.get $a1)) (local.get $s0)))
      (v128.store (local.get $p1) (f64x2.mul (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a0) (local.get $a0)) (local.get $s1)))
    `
  )}

  ${gen1QKernel("apply_z_f64", "",
    {},
    `
      (v128.store offset=16 (local.get $p0) (f64x2.neg (v128.load offset=16 (local.get $p0))))
    `,
    `
      (v128.store (local.get $p1) (f64x2.neg (v128.load (local.get $p1))))
    `
  )}

  ${gen1QKernel("apply_phase_f64", "(param $cosL f64) (param $sinL f64)",
    {
      locals: "(local $a1 v128) (local $sw v128) (local $urr v128) (local $uii v128)",
      body: `
        (local.set $urr (f64x2.splat (local.get $cosL)))
        (local.set $uii (f64x2.replace_lane 0 (f64x2.splat (local.get $sinL)) (f64.neg (local.get $sinL))))
      `
    },
    `
      (local.set $a1 (v128.load offset=16 (local.get $p0)))
      (local.set $sw (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a1) (local.get $a1)))
      (v128.store offset=16 (local.get $p0) ${simdCMulPre("(local.get $a1)", "(local.get $sw)", "(local.get $urr)", "(local.get $uii)")})
    `,
    `
      (local.set $a1 (v128.load (local.get $p1)))
      (local.set $sw (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a1) (local.get $a1)))
      (v128.store (local.get $p1) ${simdCMulPre("(local.get $a1)", "(local.get $sw)", "(local.get $urr)", "(local.get $uii)")})
    `
  )}

  ${gen1QKernel("apply_h_f64", "",
    {
      locals: "(local $a0 v128) (local $a1 v128) (local $invS2 v128)",
      body: `(local.set $invS2 (v128.const f64x2 ${Math.SQRT1_2} ${Math.SQRT1_2}))`
    },
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load offset=16 (local.get $p0)))
      (v128.store (local.get $p0) (f64x2.mul (f64x2.add (local.get $a0) (local.get $a1)) (local.get $invS2)))
      (v128.store offset=16 (local.get $p0) (f64x2.mul (f64x2.sub (local.get $a0) (local.get $a1)) (local.get $invS2)))
    `,
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load (local.get $p1)))
      (v128.store (local.get $p0) (f64x2.mul (f64x2.add (local.get $a0) (local.get $a1)) (local.get $invS2)))
      (v128.store (local.get $p1) (f64x2.mul (f64x2.sub (local.get $a0) (local.get $a1)) (local.get $invS2)))
    `
  )}

  ${gen1QKernel("apply_rx_f64", "(param $c f64) (param $s f64)",
    {
      locals: "(local $a0 v128) (local $a1 v128) (local $cv v128) (local $sv v128)",
      body: `
        (local.set $cv (f64x2.splat (local.get $c)))
        (local.set $sv (f64x2.replace_lane 1 (f64x2.splat (local.get $s)) (f64.neg (local.get $s))))
      `
    },
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load offset=16 (local.get $p0)))
      (v128.store (local.get $p0)
        (f64x2.add (f64x2.mul (local.get $a0) (local.get $cv))
          (f64x2.mul (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a1) (local.get $a1)) (local.get $sv))))
      (v128.store offset=16 (local.get $p0)
        (f64x2.add (f64x2.mul (local.get $a1) (local.get $cv))
          (f64x2.mul (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a0) (local.get $a0)) (local.get $sv))))
    `,
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load (local.get $p1)))
      (v128.store (local.get $p0)
        (f64x2.add (f64x2.mul (local.get $a0) (local.get $cv))
          (f64x2.mul (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a1) (local.get $a1)) (local.get $sv))))
      (v128.store (local.get $p1)
        (f64x2.add (f64x2.mul (local.get $a1) (local.get $cv))
          (f64x2.mul (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a0) (local.get $a0)) (local.get $sv))))
    `
  )}

  ${gen1QKernel("apply_ry_f64", "(param $c f64) (param $s f64)",
    {
      locals: "(local $a0 v128) (local $a1 v128) (local $cv v128) (local $sv v128)",
      body: `
        (local.set $cv (f64x2.splat (local.get $c)))
        (local.set $sv (f64x2.splat (local.get $s)))
      `
    },
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load offset=16 (local.get $p0)))
      (v128.store (local.get $p0)
        (f64x2.sub (f64x2.mul (local.get $a0) (local.get $cv)) (f64x2.mul (local.get $a1) (local.get $sv))))
      (v128.store offset=16 (local.get $p0)
        (f64x2.add (f64x2.mul (local.get $a0) (local.get $sv)) (f64x2.mul (local.get $a1) (local.get $cv))))
    `,
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load (local.get $p1)))
      (v128.store (local.get $p0)
        (f64x2.sub (f64x2.mul (local.get $a0) (local.get $cv)) (f64x2.mul (local.get $a1) (local.get $sv))))
      (v128.store (local.get $p1)
        (f64x2.add (f64x2.mul (local.get $a0) (local.get $sv)) (f64x2.mul (local.get $a1) (local.get $cv))))
    `
  )}

  ${gen1QKernel("apply_rz_f64", "(param $c f64) (param $s f64)",
    {
      locals: "(local $a0 v128) (local $a1 v128) (local $cv v128) (local $s0 v128) (local $s1 v128)",
      body: `
        (local.set $cv (f64x2.splat (local.get $c)))
        (local.set $s0 (f64x2.replace_lane 1 (f64x2.splat (local.get $s)) (f64.neg (local.get $s))))
        (local.set $s1 (f64x2.replace_lane 0 (f64x2.splat (local.get $s)) (f64.neg (local.get $s))))
      `
    },
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load offset=16 (local.get $p0)))
      (v128.store (local.get $p0)
        (f64x2.add (f64x2.mul (local.get $a0) (local.get $cv))
          (f64x2.mul (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a0) (local.get $a0)) (local.get $s0))))
      (v128.store offset=16 (local.get $p0)
        (f64x2.add (f64x2.mul (local.get $a1) (local.get $cv))
          (f64x2.mul (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a1) (local.get $a1)) (local.get $s1))))
    `,
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load (local.get $p1)))
      (v128.store (local.get $p0)
        (f64x2.add (f64x2.mul (local.get $a0) (local.get $cv))
          (f64x2.mul (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a0) (local.get $a0)) (local.get $s0))))
      (v128.store (local.get $p1)
        (f64x2.add (f64x2.mul (local.get $a1) (local.get $cv))
          (f64x2.mul (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a1) (local.get $a1)) (local.get $s1))))
    `
  )}

  ${gen1QKernel("apply_u2x2_f64", "",
    {
      locals: "(local $a0 v128) (local $a1 v128) (local $s0 v128) (local $s1 v128) (local $u00r v128) (local $u00i v128) (local $u01r v128) (local $u01i v128) (local $u10r v128) (local $u10i v128) (local $u11r v128) (local $u11i v128)",
      body: `
        (local.set $u00r (f64x2.splat (f64.load (i32.const ${HDR_MAT}))))
        (local.set $u00i (f64x2.replace_lane 0 (f64x2.splat (f64.load offset=8 (i32.const ${HDR_MAT}))) (f64.neg (f64.load offset=8 (i32.const ${HDR_MAT})))))
        (local.set $u01r (f64x2.splat (f64.load offset=16 (i32.const ${HDR_MAT}))))
        (local.set $u01i (f64x2.replace_lane 0 (f64x2.splat (f64.load offset=24 (i32.const ${HDR_MAT}))) (f64.neg (f64.load offset=24 (i32.const ${HDR_MAT})))))
        (local.set $u10r (f64x2.splat (f64.load offset=32 (i32.const ${HDR_MAT}))))
        (local.set $u10i (f64x2.replace_lane 0 (f64x2.splat (f64.load offset=40 (i32.const ${HDR_MAT}))) (f64.neg (f64.load offset=40 (i32.const ${HDR_MAT})))))
        (local.set $u11r (f64x2.splat (f64.load offset=48 (i32.const ${HDR_MAT}))))
        (local.set $u11i (f64x2.replace_lane 0 (f64x2.splat (f64.load offset=56 (i32.const ${HDR_MAT}))) (f64.neg (f64.load offset=56 (i32.const ${HDR_MAT})))))
      `
    },
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load offset=16 (local.get $p0)))
      (local.set $s0 (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a0) (local.get $a0)))
      (local.set $s1 (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a1) (local.get $a1)))
      (v128.store (local.get $p0)
        (f64x2.add
          ${simdCMulPre("(local.get $a0)", "(local.get $s0)", "(local.get $u00r)", "(local.get $u00i)")}
          ${simdCMulPre("(local.get $a1)", "(local.get $s1)", "(local.get $u01r)", "(local.get $u01i)")}))
      (v128.store offset=16 (local.get $p0)
        (f64x2.add
          ${simdCMulPre("(local.get $a0)", "(local.get $s0)", "(local.get $u10r)", "(local.get $u10i)")}
          ${simdCMulPre("(local.get $a1)", "(local.get $s1)", "(local.get $u11r)", "(local.get $u11i)")}))
    `,
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load (local.get $p1)))
      (local.set $s0 (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a0) (local.get $a0)))
      (local.set $s1 (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a1) (local.get $a1)))
      (v128.store (local.get $p0)
        (f64x2.add
          ${simdCMulPre("(local.get $a0)", "(local.get $s0)", "(local.get $u00r)", "(local.get $u00i)")}
          ${simdCMulPre("(local.get $a1)", "(local.get $s1)", "(local.get $u01r)", "(local.get $u01i)")}))
      (v128.store (local.get $p1)
        (f64x2.add
          ${simdCMulPre("(local.get $a0)", "(local.get $s0)", "(local.get $u10r)", "(local.get $u10i)")}
          ${simdCMulPre("(local.get $a1)", "(local.get $s1)", "(local.get $u11r)", "(local.get $u11i)")}))
    `
  )}

  ${gen2QKernel("apply_swap_f64", "",
    { locals: "(local $a0 v128) (local $a1 v128)" },
    `
      (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $m0)) (i32.const 4))))
      (local.set $p1 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $m1)) (i32.const 4))))
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load (local.get $p1)))
      (v128.store (local.get $p0) (local.get $a1))
      (v128.store (local.get $p1) (local.get $a0))
    `
  )}

  ${gen2QKernel("apply_cx_f64", "",
    { locals: "(local $a0 v128) (local $a1 v128)" },
    `
      (local.set $base (i32.or (local.get $base) (local.get $m0)))
      (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (local.get $base) (i32.const 4))))
      (local.set $p1 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $m1)) (i32.const 4))))
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load (local.get $p1)))
      (v128.store (local.get $p0) (local.get $a1))
      (v128.store (local.get $p1) (local.get $a0))
    `
  )}

  ${gen2QKernel("apply_cz_f64", "",
    {},
    `
      (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (i32.or (local.get $m0) (local.get $m1))) (i32.const 4))))
      (v128.store (local.get $p0) (f64x2.neg (v128.load (local.get $p0))))
    `
  )}

  ${gen2QKernel("apply_cp_f64", "(param $cosL f64) (param $sinL f64)",
    {
      locals: "(local $a v128) (local $sw v128) (local $urr v128) (local $uii v128)",
      body: `
        (local.set $urr (f64x2.splat (local.get $cosL)))
        (local.set $uii (f64x2.replace_lane 0 (f64x2.splat (local.get $sinL)) (f64.neg (local.get $sinL))))
      `
    },
    `
      (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (i32.or (local.get $m0) (local.get $m1))) (i32.const 4))))
      (local.set $a (v128.load (local.get $p0)))
      (local.set $sw (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a) (local.get $a)))
      (v128.store (local.get $p0) ${simdCMulPre("(local.get $a)", "(local.get $sw)", "(local.get $urr)", "(local.get $uii)")})
    `
  )}

  (func (export "apply_mcx_f64") (param $dataPtr i32) (param $totalQ i32) (param $onesMask i32) (param $tgtMask i32) (param $startK i32) (param $endK i32)
    (local $k i32)
    (local $base i32)
    (local $p0 i32)
    (local $p1 i32)
    (local $a0 v128)
    (local $a1 v128)
    (local.set $k (local.get $startK))
    (block $done
      (loop $loop
        (br_if $done (i32.ge_u (local.get $k) (local.get $endK)))
        (local.set $base (i32.or (call $index0_sorted (local.get $totalQ) (local.get $k)) (local.get $onesMask)))
        (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (local.get $base) (i32.const 4))))
        (local.set $p1 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $tgtMask)) (i32.const 4))))
        (local.set $a0 (v128.load (local.get $p0)))
        (local.set $a1 (v128.load (local.get $p1)))
        (v128.store (local.get $p0) (local.get $a1))
        (v128.store (local.get $p1) (local.get $a0))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $loop)
      )
    )
  )

  (func (export "apply_cswap_f64") (param $dataPtr i32) (param $m0 i32) (param $m1 i32) (param $onesMask i32) (param $startK i32) (param $endK i32)
    (local $k i32)
    (local $base i32)
    (local $p0 i32)
    (local $p1 i32)
    (local $a0 v128)
    (local $a1 v128)
    (local.set $k (local.get $startK))
    (block $done
      (loop $loop
        (br_if $done (i32.ge_u (local.get $k) (local.get $endK)))
        (local.set $base (i32.or (call $index0_sorted (i32.const 3) (local.get $k)) (local.get $onesMask)))
        (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $m0)) (i32.const 4))))
        (local.set $p1 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $m1)) (i32.const 4))))
        (local.set $a0 (v128.load (local.get $p0)))
        (local.set $a1 (v128.load (local.get $p1)))
        (v128.store (local.get $p0) (local.get $a1))
        (v128.store (local.get $p1) (local.get $a0))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $loop)
      )
    )
  )

  (func (export "apply_controlled_u2x2_f64") (param $dataPtr i32) (param $totalQ i32) (param $onesMask i32) (param $tgtMask i32) (param $startK i32) (param $endK i32)
    (local $k i32)
    (local $base i32)
    (local $p0 i32)
    (local $p1 i32)
    (local $a0 v128) (local $a1 v128) (local $s0 v128) (local $s1 v128)
    (local $u00r v128) (local $u00i v128) (local $u01r v128) (local $u01i v128)
    (local $u10r v128) (local $u10i v128) (local $u11r v128) (local $u11i v128)
    (local.set $u00r (f64x2.splat (f64.load (i32.const ${HDR_MAT}))))
    (local.set $u00i (f64x2.replace_lane 0 (f64x2.splat (f64.load offset=8 (i32.const ${HDR_MAT}))) (f64.neg (f64.load offset=8 (i32.const ${HDR_MAT})))))
    (local.set $u01r (f64x2.splat (f64.load offset=16 (i32.const ${HDR_MAT}))))
    (local.set $u01i (f64x2.replace_lane 0 (f64x2.splat (f64.load offset=24 (i32.const ${HDR_MAT}))) (f64.neg (f64.load offset=24 (i32.const ${HDR_MAT})))))
    (local.set $u10r (f64x2.splat (f64.load offset=32 (i32.const ${HDR_MAT}))))
    (local.set $u10i (f64x2.replace_lane 0 (f64x2.splat (f64.load offset=40 (i32.const ${HDR_MAT}))) (f64.neg (f64.load offset=40 (i32.const ${HDR_MAT})))))
    (local.set $u11r (f64x2.splat (f64.load offset=48 (i32.const ${HDR_MAT}))))
    (local.set $u11i (f64x2.replace_lane 0 (f64x2.splat (f64.load offset=56 (i32.const ${HDR_MAT}))) (f64.neg (f64.load offset=56 (i32.const ${HDR_MAT})))))
    (local.set $k (local.get $startK))
    (block $done
      (loop $loop
        (br_if $done (i32.ge_u (local.get $k) (local.get $endK)))
        (local.set $base (i32.or (call $index0_sorted (local.get $totalQ) (local.get $k)) (local.get $onesMask)))
        (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (local.get $base) (i32.const 4))))
        (local.set $p1 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $tgtMask)) (i32.const 4))))
        (local.set $a0 (v128.load (local.get $p0)))
        (local.set $a1 (v128.load (local.get $p1)))
        (local.set $s0 (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a0) (local.get $a0)))
        (local.set $s1 (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a1) (local.get $a1)))
        (v128.store (local.get $p0)
          (f64x2.add
            ${simdCMulPre("(local.get $a0)", "(local.get $s0)", "(local.get $u00r)", "(local.get $u00i)")}
            ${simdCMulPre("(local.get $a1)", "(local.get $s1)", "(local.get $u01r)", "(local.get $u01i)")}))
        (v128.store (local.get $p1)
          (f64x2.add
            ${simdCMulPre("(local.get $a0)", "(local.get $s0)", "(local.get $u10r)", "(local.get $u10i)")}
            ${simdCMulPre("(local.get $a1)", "(local.get $s1)", "(local.get $u11r)", "(local.get $u11i)")}))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $loop)
      )
    )
  )

  ;; General N-qubit diagonal matrix (up to k=5 -> 32 elements)
  (func (export "apply_diag_n_f64") (param $dataPtr i32) (param $kQubits i32) (param $startK i32) (param $endK i32)
    (local $dim i32)
    (local $m i32)
    (local $s i32)
    (local $base i32)
    (local $p i32)
    (local $off i32)
    (local $expPtr i32)
    (local $im f64)
    (local $a v128)
    (local $sw v128)
    (local.set $dim (i32.shl (i32.const 1) (local.get $kQubits)))
    ;; Pre-expand diag[m] into HDR_EXP_MAT as [dr, dr, -di, di] (32 bytes per entry) unless already done by coordinator/leader
    (if (i32.eqz (i32.load (i32.const ${HDR_PREEXP_FLAG})))
      (then
        (local.set $m (i32.const 0))
        (block $exp_done
          (loop $exp_loop
            (br_if $exp_done (i32.ge_u (local.get $m) (local.get $dim)))
            (local.set $p (i32.add (i32.const ${HDR_MAT}) (i32.shl (local.get $m) (i32.const 4))))
            (local.set $expPtr (i32.add (i32.const ${HDR_EXP_MAT}) (i32.shl (local.get $m) (i32.const 5))))
            (local.set $im (f64.load offset=8 (local.get $p)))
            (v128.store (local.get $expPtr) (f64x2.splat (f64.load (local.get $p))))
            (v128.store offset=16 (local.get $expPtr) (f64x2.replace_lane 0 (f64x2.splat (local.get $im)) (f64.neg (local.get $im))))
            (local.set $m (i32.add (local.get $m) (i32.const 1)))
            (br $exp_loop)
          )
        )
      )
    )
    (local.set $s (local.get $startK))
    (block $done
      (loop $loop
        (br_if $done (i32.ge_u (local.get $s) (local.get $endK)))
        (local.set $base (call $index0_sorted (local.get $kQubits) (local.get $s)))
        (local.set $m (i32.const 0))
        (block $mdone
          (loop $mloop
            (br_if $mdone (i32.ge_u (local.get $m) (local.get $dim)))
            (local.set $off (i32.load (i32.add (i32.const ${HDR_OFFSETS}) (i32.shl (local.get $m) (i32.const 2)))))
            (local.set $p (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $off)) (i32.const 4))))
            (local.set $expPtr (i32.add (i32.const ${HDR_EXP_MAT}) (i32.shl (local.get $m) (i32.const 5))))
            (local.set $a (v128.load (local.get $p)))
            (local.set $sw (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a) (local.get $a)))
            (v128.store (local.get $p) ${simdCMulPre("(local.get $a)", "(local.get $sw)", "(v128.load (local.get $expPtr))", "(v128.load offset=16 (local.get $expPtr))")})
            (local.set $m (i32.add (local.get $m) (i32.const 1)))
            (br $mloop)
          )
        )
        (local.set $s (i32.add (local.get $s) (i32.const 1)))
        (br $loop)
      )
    )
  )

  ;; General N-qubit unitary matrix (up to k=4 -> dim=16, 256 entries)
  ;; Note: uses thread-local WASM locals & stack? Notice HDR_SCRATCH is shared if threads share memory!
  ;; So for thread-safety on shared memory, threads pass a scratchPtr OR use per-worker scratch offset!
  (func (export "apply_mat_n_f64") (param $dataPtr i32) (param $kQubits i32) (param $scratchPtr i32) (param $startK i32) (param $endK i32)
    (local $dim i32)
    (local $entries i32)
    (local $s i32)
    (local $r i32)
    (local $c i32)
    (local $base i32)
    (local $p i32)
    (local $expPtr i32)
    (local $scrPtr i32)
    (local $im f64)
    (local $a v128)
    (local $acc v128)
    (local.set $dim (i32.shl (i32.const 1) (local.get $kQubits)))
    (local.set $entries (i32.mul (local.get $dim) (local.get $dim)))
    ;; Expand mat into HDR_EXP_MAT unless pre-expanded by leader before barrier
    (if (i32.eqz (i32.load (i32.const ${HDR_PREEXP_FLAG})))
      (then
        (local.set $r (i32.const 0))
        (block $exp_done
          (loop $exp_loop
            (br_if $exp_done (i32.ge_u (local.get $r) (local.get $entries)))
            (local.set $p (i32.add (i32.const ${HDR_MAT}) (i32.shl (local.get $r) (i32.const 4))))
            (local.set $expPtr (i32.add (i32.const ${HDR_EXP_MAT}) (i32.shl (local.get $r) (i32.const 5))))
            (local.set $im (f64.load offset=8 (local.get $p)))
            (v128.store (local.get $expPtr) (f64x2.splat (f64.load (local.get $p))))
            (v128.store offset=16 (local.get $expPtr) (f64x2.replace_lane 0 (f64x2.splat (local.get $im)) (f64.neg (local.get $im))))
            (local.set $r (i32.add (local.get $r) (i32.const 1)))
            (br $exp_loop)
          )
        )
      )
    )
    (local.set $s (local.get $startK))
    (block $done
      (loop $loop
        (br_if $done (i32.ge_u (local.get $s) (local.get $endK)))
        (local.set $base (call $index0_sorted (local.get $kQubits) (local.get $s)))
        ;; Load dim amplitudes and pre-shuffle into scratchPtr: [a_c, a_c_sw] (32 bytes per c)
        (local.set $c (i32.const 0))
        (block $ld_done
          (loop $ld_loop
            (br_if $ld_done (i32.ge_u (local.get $c) (local.get $dim)))
            (local.set $p (i32.add (local.get $dataPtr)
              (i32.shl (i32.or (local.get $base) (i32.load (i32.add (i32.const ${HDR_OFFSETS}) (i32.shl (local.get $c) (i32.const 2))))) (i32.const 4))))
            (local.set $scrPtr (i32.add (local.get $scratchPtr) (i32.shl (local.get $c) (i32.const 5))))
            (local.set $a (v128.load (local.get $p)))
            (v128.store (local.get $scrPtr) (local.get $a))
            (v128.store offset=16 (local.get $scrPtr) (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a) (local.get $a)))
            (local.set $c (i32.add (local.get $c) (i32.const 1)))
            (br $ld_loop)
          )
        )
        ;; Matrix-vector multiply
        (local.set $r (i32.const 0))
        (block $row_done
          (loop $row_loop
            (br_if $row_done (i32.ge_u (local.get $r) (local.get $dim)))
            (local.set $acc (v128.const f64x2 0.0 0.0))
            (local.set $expPtr (i32.add (i32.const ${HDR_EXP_MAT}) (i32.shl (i32.mul (local.get $r) (local.get $dim)) (i32.const 5))))
            (local.set $c (i32.const 0))
            (block $col_done
              (loop $col_loop
                (br_if $col_done (i32.ge_u (local.get $c) (local.get $dim)))
                (local.set $scrPtr (i32.add (local.get $scratchPtr) (i32.shl (local.get $c) (i32.const 5))))
                (local.set $acc (f64x2.add (local.get $acc)
                  ${simdCMulPre("(v128.load (local.get $scrPtr))", "(v128.load offset=16 (local.get $scrPtr))", "(v128.load (local.get $expPtr))", "(v128.load offset=16 (local.get $expPtr))")}))
                (local.set $expPtr (i32.add (local.get $expPtr) (i32.const 32)))
                (local.set $c (i32.add (local.get $c) (i32.const 1)))
                (br $col_loop)
              )
            )
            (local.set $p (i32.add (local.get $dataPtr)
              (i32.shl (i32.or (local.get $base) (i32.load (i32.add (i32.const ${HDR_OFFSETS}) (i32.shl (local.get $r) (i32.const 2))))) (i32.const 4))))
            (v128.store (local.get $p) (local.get $acc))
            (local.set $r (i32.add (local.get $r) (i32.const 1)))
            (br $row_loop)
          )
        )
        (local.set $s (i32.add (local.get $s) (i32.const 1)))
        (br $loop)
      )
    )
  )

  ;; Sum |amp|^2 across index range [startIdx, endIdx)
  (func (export "sum_prob_range_f64") (param $dataPtr i32) (param $startIdx i32) (param $endIdx i32) (result f64)
    (local $p i32)
    (local $pEnd i32)
    (local $acc v128)
    (local $a v128)
    (local.set $acc (v128.const f64x2 0.0 0.0))
    (local.set $p (i32.add (local.get $dataPtr) (i32.shl (local.get $startIdx) (i32.const 4))))
    (local.set $pEnd (i32.add (local.get $dataPtr) (i32.shl (local.get $endIdx) (i32.const 4))))
    (block $done
      (loop $loop
        (br_if $done (i32.ge_u (local.get $p) (local.get $pEnd)))
        (local.set $a (v128.load (local.get $p)))
        (local.set $acc (f64x2.add (local.get $acc) (f64x2.mul (local.get $a) (local.get $a))))
        (local.set $p (i32.add (local.get $p) (i32.const 16)))
        (br $loop)
      )
    )
    (f64.add (f64x2.extract_lane 0 (local.get $acc)) (f64x2.extract_lane 1 (local.get $acc)))
  )

  ;; Compute marginal probability P(q == 1) across pair range [startK, endK)
  (func (export "qubit_prob1_f64") (param $dataPtr i32) (param $q i32) (param $startK i32) (param $endK i32) (result f64)
    (local $stride i32)
    (local $strideBytes i32)
    (local $loMask i32)
    (local $hiMask i32)
    (local $k i32)
    (local $rem i32)
    (local $chunk i32)
    (local $i0 i32)
    (local $p1 i32)
    (local $pEnd i32)
    (local $acc v128)
    (local $a v128)
    (local.set $acc (v128.const f64x2 0.0 0.0))
    (local.set $stride (i32.shl (i32.const 1) (local.get $q)))
    (local.set $strideBytes (i32.shl (local.get $stride) (i32.const 4)))
    (local.set $loMask (i32.sub (local.get $stride) (i32.const 1)))
    (local.set $hiMask (i32.xor (i32.const -1) (local.get $loMask)))
    (local.set $k (local.get $startK))
    (block $outer_done
      (loop $outer_loop
        (br_if $outer_done (i32.ge_u (local.get $k) (local.get $endK)))
        (local.set $rem (i32.sub (local.get $stride) (i32.and (local.get $k) (local.get $loMask))))
        (local.set $chunk (i32.sub (local.get $endK) (local.get $k)))
        (if (i32.lt_u (local.get $rem) (local.get $chunk))
          (then (local.set $chunk (local.get $rem)))
        )
        (local.set $i0
          (i32.or
            (i32.shl (i32.and (local.get $k) (local.get $hiMask)) (i32.const 1))
            (i32.and (local.get $k) (local.get $loMask))))
        (local.set $p1 (i32.add (i32.add (local.get $dataPtr) (i32.shl (local.get $i0) (i32.const 4))) (local.get $strideBytes)))
        (local.set $pEnd (i32.add (local.get $p1) (i32.shl (local.get $chunk) (i32.const 4))))
        (block $in_done
          (loop $in_loop
            (br_if $in_done (i32.ge_u (local.get $p1) (local.get $pEnd)))
            (local.set $a (v128.load (local.get $p1)))
            (local.set $acc (f64x2.add (local.get $acc) (f64x2.mul (local.get $a) (local.get $a))))
            (local.set $p1 (i32.add (local.get $p1) (i32.const 16)))
            (br $in_loop)
          )
        )
        (local.set $k (i32.add (local.get $k) (local.get $chunk)))
        (br $outer_loop)
      )
    )
    (f64.add (f64x2.extract_lane 0 (local.get $acc)) (f64x2.extract_lane 1 (local.get $acc)))
  )

  (func (export "scale_range_f64") (param $dataPtr i32) (param $scale f64) (param $startIdx i32) (param $endIdx i32)
    (local $p i32)
    (local $pEnd i32)
    (local $sv v128)
    (local.set $sv (f64x2.splat (local.get $scale)))
    (local.set $p (i32.add (local.get $dataPtr) (i32.shl (local.get $startIdx) (i32.const 4))))
    (local.set $pEnd (i32.add (local.get $dataPtr) (i32.shl (local.get $endIdx) (i32.const 4))))
    (block $done
      (loop $loop
        (br_if $done (i32.ge_u (local.get $p) (local.get $pEnd)))
        (v128.store (local.get $p) (f64x2.mul (v128.load (local.get $p)) (local.get $sv)))
        (local.set $p (i32.add (local.get $p) (i32.const 16)))
        (br $loop)
      )
    )
  )
  ` : `
  ;; Scalar (non-SIMD) fallback WASM kernels
  ${gen1QKernel("apply_x_f64", "",
    { locals: "(local $r0 f64) (local $i0s f64)" },
    `
      (local.set $r0 (f64.load (local.get $p0)))
      (local.set $i0s (f64.load offset=8 (local.get $p0)))
      (f64.store (local.get $p0) (f64.load offset=16 (local.get $p0)))
      (f64.store offset=8 (local.get $p0) (f64.load offset=24 (local.get $p0)))
      (f64.store offset=16 (local.get $p0) (local.get $r0))
      (f64.store offset=24 (local.get $p0) (local.get $i0s))
    `,
    `
      (local.set $r0 (f64.load (local.get $p0)))
      (local.set $i0s (f64.load offset=8 (local.get $p0)))
      (f64.store (local.get $p0) (f64.load (local.get $p1)))
      (f64.store offset=8 (local.get $p0) (f64.load offset=8 (local.get $p1)))
      (f64.store (local.get $p1) (local.get $r0))
      (f64.store offset=8 (local.get $p1) (local.get $i0s))
    `
  )}

  ${gen1QKernel("apply_z_f64", "",
    {},
    `
      (f64.store offset=16 (local.get $p0) (f64.neg (f64.load offset=16 (local.get $p0))))
      (f64.store offset=24 (local.get $p0) (f64.neg (f64.load offset=24 (local.get $p0))))
    `,
    `
      (f64.store (local.get $p1) (f64.neg (f64.load (local.get $p1))))
      (f64.store offset=8 (local.get $p1) (f64.neg (f64.load offset=8 (local.get $p1))))
    `
  )}

  ${gen1QKernel("apply_h_f64", "",
    { locals: "(local $r0 f64) (local $i0s f64) (local $r1 f64) (local $i1s f64) (local $inv f64)", body: `(local.set $inv (f64.const ${Math.SQRT1_2}))` },
    `
      (local.set $r0 (f64.load (local.get $p0)))
      (local.set $i0s (f64.load offset=8 (local.get $p0)))
      (local.set $r1 (f64.load offset=16 (local.get $p0)))
      (local.set $i1s (f64.load offset=24 (local.get $p0)))
      (f64.store (local.get $p0) (f64.mul (f64.add (local.get $r0) (local.get $r1)) (local.get $inv)))
      (f64.store offset=8 (local.get $p0) (f64.mul (f64.add (local.get $i0s) (local.get $i1s)) (local.get $inv)))
      (f64.store offset=16 (local.get $p0) (f64.mul (f64.sub (local.get $r0) (local.get $r1)) (local.get $inv)))
      (f64.store offset=24 (local.get $p0) (f64.mul (f64.sub (local.get $i0s) (local.get $i1s)) (local.get $inv)))
    `,
    `
      (local.set $r0 (f64.load (local.get $p0)))
      (local.set $i0s (f64.load offset=8 (local.get $p0)))
      (local.set $r1 (f64.load (local.get $p1)))
      (local.set $i1s (f64.load offset=8 (local.get $p1)))
      (f64.store (local.get $p0) (f64.mul (f64.add (local.get $r0) (local.get $r1)) (local.get $inv)))
      (f64.store offset=8 (local.get $p0) (f64.mul (f64.add (local.get $i0s) (local.get $i1s)) (local.get $inv)))
      (f64.store (local.get $p1) (f64.mul (f64.sub (local.get $r0) (local.get $r1)) (local.get $inv)))
      (f64.store offset=8 (local.get $p1) (f64.mul (f64.sub (local.get $i0s) (local.get $i1s)) (local.get $inv)))
    `
  )}

  ${gen1QKernel("apply_phase_f64", "(param $cosL f64) (param $sinL f64)",
    { locals: "(local $r1 f64) (local $i1s f64)" },
    `
      (local.set $r1 (f64.load offset=16 (local.get $p0)))
      (local.set $i1s (f64.load offset=24 (local.get $p0)))
      (f64.store offset=16 (local.get $p0) (f64.sub (f64.mul (local.get $r1) (local.get $cosL)) (f64.mul (local.get $i1s) (local.get $sinL))))
      (f64.store offset=24 (local.get $p0) (f64.add (f64.mul (local.get $r1) (local.get $sinL)) (f64.mul (local.get $i1s) (local.get $cosL))))
    `,
    `
      (local.set $r1 (f64.load (local.get $p1)))
      (local.set $i1s (f64.load offset=8 (local.get $p1)))
      (f64.store (local.get $p1) (f64.sub (f64.mul (local.get $r1) (local.get $cosL)) (f64.mul (local.get $i1s) (local.get $sinL))))
      (f64.store offset=8 (local.get $p1) (f64.add (f64.mul (local.get $r1) (local.get $sinL)) (f64.mul (local.get $i1s) (local.get $cosL))))
    `
  )}

  ${gen1QKernel("apply_u2x2_f64", "",
    {
      locals: "(local $r0 f64) (local $i0s f64) (local $r1 f64) (local $i1s f64) (local $u00r f64) (local $u00i f64) (local $u01r f64) (local $u01i f64) (local $u10r f64) (local $u10i f64) (local $u11r f64) (local $u11i f64) (local $tr f64) (local $ti f64) (local $ar f64) (local $ai f64)",
      body: `
        (local.set $u00r (f64.load (i32.const ${HDR_MAT})))
        (local.set $u00i (f64.load offset=8 (i32.const ${HDR_MAT})))
        (local.set $u01r (f64.load offset=16 (i32.const ${HDR_MAT})))
        (local.set $u01i (f64.load offset=24 (i32.const ${HDR_MAT})))
        (local.set $u10r (f64.load offset=32 (i32.const ${HDR_MAT})))
        (local.set $u10i (f64.load offset=40 (i32.const ${HDR_MAT})))
        (local.set $u11r (f64.load offset=48 (i32.const ${HDR_MAT})))
        (local.set $u11i (f64.load offset=56 (i32.const ${HDR_MAT})))
      `
    },
    `
      (local.set $r0 (f64.load (local.get $p0)))
      (local.set $i0s (f64.load offset=8 (local.get $p0)))
      (local.set $r1 (f64.load offset=16 (local.get $p0)))
      (local.set $i1s (f64.load offset=24 (local.get $p0)))
      ${scalarCMul("(local.get $r0)", "(local.get $i0s)", "(local.get $u00r)", "(local.get $u00i)", "$tr", "$ti")}
      ${scalarCMul("(local.get $r1)", "(local.get $i1s)", "(local.get $u01r)", "(local.get $u01i)", "$ar", "$ai")}
      (f64.store (local.get $p0) (f64.add (local.get $tr) (local.get $ar)))
      (f64.store offset=8 (local.get $p0) (f64.add (local.get $ti) (local.get $ai)))
      ${scalarCMul("(local.get $r0)", "(local.get $i0s)", "(local.get $u10r)", "(local.get $u10i)", "$tr", "$ti")}
      ${scalarCMul("(local.get $r1)", "(local.get $i1s)", "(local.get $u11r)", "(local.get $u11i)", "$ar", "$ai")}
      (f64.store offset=16 (local.get $p0) (f64.add (local.get $tr) (local.get $ar)))
      (f64.store offset=24 (local.get $p0) (f64.add (local.get $ti) (local.get $ai)))
    `,
    `
      (local.set $r0 (f64.load (local.get $p0)))
      (local.set $i0s (f64.load offset=8 (local.get $p0)))
      (local.set $r1 (f64.load (local.get $p1)))
      (local.set $i1s (f64.load offset=8 (local.get $p1)))
      ${scalarCMul("(local.get $r0)", "(local.get $i0s)", "(local.get $u00r)", "(local.get $u00i)", "$tr", "$ti")}
      ${scalarCMul("(local.get $r1)", "(local.get $i1s)", "(local.get $u01r)", "(local.get $u01i)", "$ar", "$ai")}
      (f64.store (local.get $p0) (f64.add (local.get $tr) (local.get $ar)))
      (f64.store offset=8 (local.get $p0) (f64.add (local.get $ti) (local.get $ai)))
      ${scalarCMul("(local.get $r0)", "(local.get $i0s)", "(local.get $u10r)", "(local.get $u10i)", "$tr", "$ti")}
      ${scalarCMul("(local.get $r1)", "(local.get $i1s)", "(local.get $u11r)", "(local.get $u11i)", "$ar", "$ai")}
      (f64.store (local.get $p1) (f64.add (local.get $tr) (local.get $ar)))
      (f64.store offset=8 (local.get $p1) (f64.add (local.get $ti) (local.get $ai)))
    `
  )}

  ${gen2QKernel("apply_cx_f64", "",
    { locals: "(local $r0 f64) (local $i0s f64)" },
    `
      (local.set $base (i32.or (local.get $base) (local.get $m0)))
      (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (local.get $base) (i32.const 4))))
      (local.set $p1 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $m1)) (i32.const 4))))
      (local.set $r0 (f64.load (local.get $p0)))
      (local.set $i0s (f64.load offset=8 (local.get $p0)))
      (f64.store (local.get $p0) (f64.load (local.get $p1)))
      (f64.store offset=8 (local.get $p0) (f64.load offset=8 (local.get $p1)))
      (f64.store (local.get $p1) (local.get $r0))
      (f64.store offset=8 (local.get $p1) (local.get $i0s))
    `
  )}

  ${gen2QKernel("apply_cp_f64", "(param $cosL f64) (param $sinL f64)",
    { locals: "(local $r f64) (local $im f64)" },
    `
      (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (i32.or (local.get $m0) (local.get $m1))) (i32.const 4))))
      (local.set $r (f64.load (local.get $p0)))
      (local.set $im (f64.load offset=8 (local.get $p0)))
      (f64.store (local.get $p0) (f64.sub (f64.mul (local.get $r) (local.get $cosL)) (f64.mul (local.get $im) (local.get $sinL))))
      (f64.store offset=8 (local.get $p0) (f64.add (f64.mul (local.get $r) (local.get $sinL)) (f64.mul (local.get $im) (local.get $cosL))))
    `
  )}

  (func (export "apply_cswap_f64") (param $dataPtr i32) (param $m0 i32) (param $m1 i32) (param $onesMask i32) (param $startK i32) (param $endK i32)
    (local $k i32) (local $base i32) (local $p0 i32) (local $p1 i32) (local $r0 f64) (local $i0s f64)
    (local.set $k (local.get $startK))
    (block $done
      (loop $loop
        (br_if $done (i32.ge_u (local.get $k) (local.get $endK)))
        (local.set $base (i32.or (call $index0_sorted (i32.const 3) (local.get $k)) (local.get $onesMask)))
        (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $m0)) (i32.const 4))))
        (local.set $p1 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $m1)) (i32.const 4))))
        (local.set $r0 (f64.load (local.get $p0)))
        (local.set $i0s (f64.load offset=8 (local.get $p0)))
        (f64.store (local.get $p0) (f64.load (local.get $p1)))
        (f64.store offset=8 (local.get $p0) (f64.load offset=8 (local.get $p1)))
        (f64.store (local.get $p1) (local.get $r0))
        (f64.store offset=8 (local.get $p1) (local.get $i0s))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $loop)
      )
    )
  )

  (func (export "sum_prob_range_f64") (param $dataPtr i32) (param $startIdx i32) (param $endIdx i32) (result f64)
    (local $p i32) (local $pEnd i32) (local $acc f64) (local $r f64) (local $im f64)
    (local.set $acc (f64.const 0.0))
    (local.set $p (i32.add (local.get $dataPtr) (i32.shl (local.get $startIdx) (i32.const 4))))
    (local.set $pEnd (i32.add (local.get $dataPtr) (i32.shl (local.get $endIdx) (i32.const 4))))
    (block $done
      (loop $loop
        (br_if $done (i32.ge_u (local.get $p) (local.get $pEnd)))
        (local.set $r (f64.load (local.get $p)))
        (local.set $im (f64.load offset=8 (local.get $p)))
        (local.set $acc (f64.add (local.get $acc) (f64.add (f64.mul (local.get $r) (local.get $r)) (f64.mul (local.get $im) (local.get $im)))))
        (local.set $p (i32.add (local.get $p) (i32.const 16)))
        (br $loop)
      )
    )
    (local.get $acc)
  )
  `;

  const f32Q0SwapMask = "12 13 14 15 8 9 10 11 4 5 6 7 0 1 2 3";
  const matRow2qF32 = (r) => `
    (f32x4.add
      (f32x4.add
        ${simdCMulF32Pre("(local.get $a0)", "(local.get $s0)", `(v128.load offset=${HDR_EXP_MAT + (r * 4 + 0) * 32} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + (r * 4 + 0) * 32 + 16} (i32.const 0))`)}
        ${simdCMulF32Pre("(local.get $a1)", "(local.get $s1)", `(v128.load offset=${HDR_EXP_MAT + (r * 4 + 1) * 32} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + (r * 4 + 1) * 32 + 16} (i32.const 0))`)})
      (f32x4.add
        ${simdCMulF32Pre("(local.get $a2)", "(local.get $s2)", `(v128.load offset=${HDR_EXP_MAT + (r * 4 + 2) * 32} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + (r * 4 + 2) * 32 + 16} (i32.const 0))`)}
        ${simdCMulF32Pre("(local.get $a3)", "(local.get $s3)", `(v128.load offset=${HDR_EXP_MAT + (r * 4 + 3) * 32} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + (r * 4 + 3) * 32 + 16} (i32.const 0))`)}))`;

  // f32x4 (complex64) SIMD kernels processing 2 complex amplitudes per v128 for q >= 1!
  const f32Kernels = simd ? `
  ${gen1QKernelF32("apply_x_f32", "",
    { locals: "(local $a0 v128) (local $a1 v128) (local $t64 i64)" },
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (v128.store (local.get $p0) (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a0) (local.get $a0)))
    `,
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load (local.get $p1)))
      (v128.store (local.get $p0) (local.get $a1))
      (v128.store (local.get $p1) (local.get $a0))
    `,
    `
      (local.set $t64 (i64.load (local.get $p0)))
      (i64.store (local.get $p0) (i64.load (local.get $p1)))
      (i64.store (local.get $p1) (local.get $t64))
    `
  )}

  ${gen1QKernelF32("apply_y_f32", "",
    {
      locals: "(local $a0 v128) (local $a1 v128) (local $s0 v128) (local $s1 v128) (local $sQ0 v128) (local $r0 f32) (local $i0s f32) (local $r1 f32) (local $i1s f32)",
      body: `
        (local.set $s0 (v128.const f32x4 1.0 -1.0 1.0 -1.0))
        (local.set $s1 (v128.const f32x4 -1.0 1.0 -1.0 1.0))
        (local.set $sQ0 (v128.const f32x4 1.0 -1.0 -1.0 1.0))
      `
    },
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (v128.store (local.get $p0) (f32x4.mul (i8x16.shuffle ${f32Q0SwapMask} (local.get $a0) (local.get $a0)) (local.get $sQ0)))
    `,
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load (local.get $p1)))
      (v128.store (local.get $p0) (f32x4.mul (i8x16.shuffle ${F32_SW_MASK} (local.get $a1) (local.get $a1)) (local.get $s0)))
      (v128.store (local.get $p1) (f32x4.mul (i8x16.shuffle ${F32_SW_MASK} (local.get $a0) (local.get $a0)) (local.get $s1)))
    `,
    `
      (local.set $r0 (f32.load (local.get $p0)))
      (local.set $i0s (f32.load offset=4 (local.get $p0)))
      (local.set $r1 (f32.load (local.get $p1)))
      (local.set $i1s (f32.load offset=4 (local.get $p1)))
      (f32.store (local.get $p0) (local.get $i1s))
      (f32.store offset=4 (local.get $p0) (f32.neg (local.get $r1)))
      (f32.store (local.get $p1) (f32.neg (local.get $i0s)))
      (f32.store offset=4 (local.get $p1) (local.get $r0))
    `
  )}

  ${gen1QKernelF32("apply_z_f32", "",
    {
      locals: "(local $zq0 v128)",
      body: `(local.set $zq0 (v128.const f32x4 1.0 1.0 -1.0 -1.0))`
    },
    `
      (v128.store (local.get $p0) (f32x4.mul (v128.load (local.get $p0)) (local.get $zq0)))
    `,
    `
      (v128.store (local.get $p1) (f32x4.neg (v128.load (local.get $p1))))
    `,
    `
      (f32.store (local.get $p1) (f32.neg (f32.load (local.get $p1))))
      (f32.store offset=4 (local.get $p1) (f32.neg (f32.load offset=4 (local.get $p1))))
    `
  )}

  ${gen1QKernelF32("apply_phase_f32", "(param $cosL f64) (param $sinL f64)",
    {
      locals: "(local $c f32) (local $s f32) (local $urr v128) (local $uii v128) (local $a1 v128) (local $sw v128) (local $r1 f32) (local $i1s f32)",
      body: `
        (local.set $c (f32.demote_f64 (local.get $cosL)))
        (local.set $s (f32.demote_f64 (local.get $sinL)))
        (local.set $urr (f32x4.splat (local.get $c)))
        (local.set $uii (f32x4.replace_lane 2 (f32x4.replace_lane 0 (f32x4.splat (local.get $s)) (f32.neg (local.get $s))) (f32.neg (local.get $s))))
      `
    },
    `
      (local.set $r1 (f32.load offset=8 (local.get $p0)))
      (local.set $i1s (f32.load offset=12 (local.get $p0)))
      (f32.store offset=8 (local.get $p0) (f32.sub (f32.mul (local.get $r1) (local.get $c)) (f32.mul (local.get $i1s) (local.get $s))))
      (f32.store offset=12 (local.get $p0) (f32.add (f32.mul (local.get $r1) (local.get $s)) (f32.mul (local.get $i1s) (local.get $c))))
    `,
    `
      (local.set $a1 (v128.load (local.get $p1)))
      (local.set $sw (i8x16.shuffle ${F32_SW_MASK} (local.get $a1) (local.get $a1)))
      (v128.store (local.get $p1) ${simdCMulF32Pre("(local.get $a1)", "(local.get $sw)", "(local.get $urr)", "(local.get $uii)")})
    `,
    `
      (local.set $r1 (f32.load (local.get $p1)))
      (local.set $i1s (f32.load offset=4 (local.get $p1)))
      (f32.store (local.get $p1) (f32.sub (f32.mul (local.get $r1) (local.get $c)) (f32.mul (local.get $i1s) (local.get $s))))
      (f32.store offset=4 (local.get $p1) (f32.add (f32.mul (local.get $r1) (local.get $s)) (f32.mul (local.get $i1s) (local.get $c))))
    `
  )}

  ${gen1QKernelF32("apply_rx_f32", "(param $c f64) (param $s f64)",
    {
      locals: "(local $cf f32) (local $sf f32) (local $cv v128) (local $sv v128) (local $a0 v128) (local $a1 v128) (local $r0 f32) (local $i0s f32) (local $r1 f32) (local $i1s f32)",
      body: `
        (local.set $cf (f32.demote_f64 (local.get $c)))
        (local.set $sf (f32.demote_f64 (local.get $s)))
        (local.set $cv (f32x4.splat (local.get $cf)))
        (local.set $sv (f32x4.replace_lane 3 (f32x4.replace_lane 1 (f32x4.splat (local.get $sf)) (f32.neg (local.get $sf))) (f32.neg (local.get $sf))))
      `
    },
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (v128.store (local.get $p0)
        (f32x4.add (f32x4.mul (local.get $a0) (local.get $cv))
          (f32x4.mul (i8x16.shuffle ${f32Q0SwapMask} (local.get $a0) (local.get $a0)) (local.get $sv))))
    `,
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load (local.get $p1)))
      (v128.store (local.get $p0)
        (f32x4.add (f32x4.mul (local.get $a0) (local.get $cv))
          (f32x4.mul (i8x16.shuffle ${F32_SW_MASK} (local.get $a1) (local.get $a1)) (local.get $sv))))
      (v128.store (local.get $p1)
        (f32x4.add (f32x4.mul (local.get $a1) (local.get $cv))
          (f32x4.mul (i8x16.shuffle ${F32_SW_MASK} (local.get $a0) (local.get $a0)) (local.get $sv))))
    `,
    `
      (local.set $r0 (f32.load (local.get $p0)))
      (local.set $i0s (f32.load offset=4 (local.get $p0)))
      (local.set $r1 (f32.load (local.get $p1)))
      (local.set $i1s (f32.load offset=4 (local.get $p1)))
      (f32.store (local.get $p0) (f32.add (f32.mul (local.get $cf) (local.get $r0)) (f32.mul (local.get $sf) (local.get $i1s))))
      (f32.store offset=4 (local.get $p0) (f32.sub (f32.mul (local.get $cf) (local.get $i0s)) (f32.mul (local.get $sf) (local.get $r1))))
      (f32.store (local.get $p1) (f32.add (f32.mul (local.get $cf) (local.get $r1)) (f32.mul (local.get $sf) (local.get $i0s))))
      (f32.store offset=4 (local.get $p1) (f32.sub (f32.mul (local.get $cf) (local.get $i1s)) (f32.mul (local.get $sf) (local.get $r0))))
    `
  )}

  ${gen1QKernelF32("apply_ry_f32", "(param $c f64) (param $s f64)",
    {
      locals: "(local $cf f32) (local $sf f32) (local $cv v128) (local $sv v128) (local $sQ0 v128) (local $a0 v128) (local $a1 v128) (local $r0 f32) (local $i0s f32) (local $r1 f32) (local $i1s f32)",
      body: `
        (local.set $cf (f32.demote_f64 (local.get $c)))
        (local.set $sf (f32.demote_f64 (local.get $s)))
        (local.set $cv (f32x4.splat (local.get $cf)))
        (local.set $sv (f32x4.splat (local.get $sf)))
        (local.set $sQ0 (f32x4.replace_lane 1 (f32x4.replace_lane 0 (local.get $sv) (f32.neg (local.get $sf))) (f32.neg (local.get $sf))))
      `
    },
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (v128.store (local.get $p0)
        (f32x4.add (f32x4.mul (local.get $a0) (local.get $cv))
          (f32x4.mul (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a0) (local.get $a0)) (local.get $sQ0))))
    `,
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load (local.get $p1)))
      (v128.store (local.get $p0) (f32x4.sub (f32x4.mul (local.get $a0) (local.get $cv)) (f32x4.mul (local.get $a1) (local.get $sv))))
      (v128.store (local.get $p1) (f32x4.add (f32x4.mul (local.get $a0) (local.get $sv)) (f32x4.mul (local.get $a1) (local.get $cv))))
    `,
    `
      (local.set $r0 (f32.load (local.get $p0)))
      (local.set $i0s (f32.load offset=4 (local.get $p0)))
      (local.set $r1 (f32.load (local.get $p1)))
      (local.set $i1s (f32.load offset=4 (local.get $p1)))
      (f32.store (local.get $p0) (f32.sub (f32.mul (local.get $cf) (local.get $r0)) (f32.mul (local.get $sf) (local.get $r1))))
      (f32.store offset=4 (local.get $p0) (f32.sub (f32.mul (local.get $cf) (local.get $i0s)) (f32.mul (local.get $sf) (local.get $i1s))))
      (f32.store (local.get $p1) (f32.add (f32.mul (local.get $sf) (local.get $r0)) (f32.mul (local.get $cf) (local.get $r1))))
      (f32.store offset=4 (local.get $p1) (f32.add (f32.mul (local.get $sf) (local.get $i0s)) (f32.mul (local.get $cf) (local.get $i1s))))
    `
  )}

  ${gen1QKernelF32("apply_rz_f32", "(param $c f64) (param $s f64)",
    {
      locals: "(local $cf f32) (local $sf f32) (local $cv v128) (local $s0 v128) (local $s1 v128) (local $sQ0 v128) (local $a0 v128) (local $a1 v128) (local $r0 f32) (local $i0s f32) (local $r1 f32) (local $i1s f32)",
      body: `
        (local.set $cf (f32.demote_f64 (local.get $c)))
        (local.set $sf (f32.demote_f64 (local.get $s)))
        (local.set $cv (f32x4.splat (local.get $cf)))
        (local.set $s0 (f32x4.replace_lane 3 (f32x4.replace_lane 1 (f32x4.splat (local.get $sf)) (f32.neg (local.get $sf))) (f32.neg (local.get $sf))))
        (local.set $s1 (f32x4.replace_lane 2 (f32x4.replace_lane 0 (f32x4.splat (local.get $sf)) (f32.neg (local.get $sf))) (f32.neg (local.get $sf))))
        (local.set $sQ0 (f32x4.replace_lane 2 (f32x4.replace_lane 1 (f32x4.splat (local.get $sf)) (f32.neg (local.get $sf))) (f32.neg (local.get $sf))))
      `
    },
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (v128.store (local.get $p0)
        (f32x4.add (f32x4.mul (local.get $a0) (local.get $cv))
          (f32x4.mul (i8x16.shuffle ${F32_SW_MASK} (local.get $a0) (local.get $a0)) (local.get $sQ0))))
    `,
    `
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load (local.get $p1)))
      (v128.store (local.get $p0)
        (f32x4.add (f32x4.mul (local.get $a0) (local.get $cv))
          (f32x4.mul (i8x16.shuffle ${F32_SW_MASK} (local.get $a0) (local.get $a0)) (local.get $s0))))
      (v128.store (local.get $p1)
        (f32x4.add (f32x4.mul (local.get $a1) (local.get $cv))
          (f32x4.mul (i8x16.shuffle ${F32_SW_MASK} (local.get $a1) (local.get $a1)) (local.get $s1))))
    `,
    `
      (local.set $r0 (f32.load (local.get $p0)))
      (local.set $i0s (f32.load offset=4 (local.get $p0)))
      (local.set $r1 (f32.load (local.get $p1)))
      (local.set $i1s (f32.load offset=4 (local.get $p1)))
      (f32.store (local.get $p0) (f32.add (f32.mul (local.get $cf) (local.get $r0)) (f32.mul (local.get $sf) (local.get $i0s))))
      (f32.store offset=4 (local.get $p0) (f32.sub (f32.mul (local.get $cf) (local.get $i0s)) (f32.mul (local.get $sf) (local.get $r0))))
      (f32.store (local.get $p1) (f32.sub (f32.mul (local.get $cf) (local.get $r1)) (f32.mul (local.get $sf) (local.get $i1s))))
      (f32.store offset=4 (local.get $p1) (f32.add (f32.mul (local.get $cf) (local.get $i1s)) (f32.mul (local.get $sf) (local.get $r1))))
    `
  )}

  (func (export "apply_h_f32") (param $dataPtr i32) (param $q i32) (param $startK i32) (param $endK i32)
    (local $stride i32) (local $strideBytes i32) (local $loMask i32) (local $hiMask i32)
    (local $k i32) (local $rem i32) (local $chunk i32) (local $i0 i32) (local $p0 i32) (local $p1 i32) (local $pEnd i32)
    (local $invS2 v128) (local $a0 v128) (local $a1 v128)
    (local $inv f32) (local $r0 f32) (local $i0s f32) (local $r1 f32) (local $i1s f32)
    (local.set $invS2 (v128.const f32x4 ${Math.SQRT1_2} ${Math.SQRT1_2} ${Math.SQRT1_2} ${Math.SQRT1_2}))
    (local.set $inv (f32.const ${Math.SQRT1_2}))
    (if (i32.eqz (local.get $q))
      (then
        (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (local.get $startK) (i32.const 4))))
        (local.set $pEnd (i32.add (local.get $dataPtr) (i32.shl (local.get $endK) (i32.const 4))))
        (block $q0_done
          (loop $q0_loop
            (br_if $q0_done (i32.ge_u (local.get $p0) (local.get $pEnd)))
            (local.set $r0 (f32.load (local.get $p0)))
            (local.set $i0s (f32.load offset=4 (local.get $p0)))
            (local.set $r1 (f32.load offset=8 (local.get $p0)))
            (local.set $i1s (f32.load offset=12 (local.get $p0)))
            (f32.store (local.get $p0) (f32.mul (f32.add (local.get $r0) (local.get $r1)) (local.get $inv)))
            (f32.store offset=4 (local.get $p0) (f32.mul (f32.add (local.get $i0s) (local.get $i1s)) (local.get $inv)))
            (f32.store offset=8 (local.get $p0) (f32.mul (f32.sub (local.get $r0) (local.get $r1)) (local.get $inv)))
            (f32.store offset=12 (local.get $p0) (f32.mul (f32.sub (local.get $i0s) (local.get $i1s)) (local.get $inv)))
            (local.set $p0 (i32.add (local.get $p0) (i32.const 16)))
            (br $q0_loop)
          )
        )
        (return)
      )
    )
    (local.set $stride (i32.shl (i32.const 1) (local.get $q)))
    (local.set $strideBytes (i32.shl (local.get $stride) (i32.const 3)))
    (local.set $loMask (i32.sub (local.get $stride) (i32.const 1)))
    (local.set $hiMask (i32.xor (i32.const -1) (local.get $loMask)))
    (local.set $k (local.get $startK))
    (block $outer_done
      (loop $outer_loop
        (br_if $outer_done (i32.ge_u (local.get $k) (local.get $endK)))
        (local.set $rem (i32.sub (local.get $stride) (i32.and (local.get $k) (local.get $loMask))))
        (local.set $chunk (i32.sub (local.get $endK) (local.get $k)))
        (if (i32.lt_u (local.get $rem) (local.get $chunk))
          (then (local.set $chunk (local.get $rem)))
        )
        (local.set $i0 (i32.or (i32.shl (i32.and (local.get $k) (local.get $hiMask)) (i32.const 1)) (i32.and (local.get $k) (local.get $loMask))))
        (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (local.get $i0) (i32.const 3))))
        (local.set $p1 (i32.add (local.get $p0) (local.get $strideBytes)))
        (local.set $pEnd (i32.add (local.get $p0) (i32.shl (local.get $chunk) (i32.const 3))))
        (block $in_done
          (loop $in_loop
            (br_if $in_done (i32.gt_u (i32.add (local.get $p0) (i32.const 16)) (local.get $pEnd)))
            (local.set $a0 (v128.load (local.get $p0)))
            (local.set $a1 (v128.load (local.get $p1)))
            (v128.store (local.get $p0) (f32x4.mul (f32x4.add (local.get $a0) (local.get $a1)) (local.get $invS2)))
            (v128.store (local.get $p1) (f32x4.mul (f32x4.sub (local.get $a0) (local.get $a1)) (local.get $invS2)))
            (local.set $p0 (i32.add (local.get $p0) (i32.const 16)))
            (local.set $p1 (i32.add (local.get $p1) (i32.const 16)))
            (br $in_loop)
          )
        )
        (block $tail_done
          (loop $tail_loop
            (br_if $tail_done (i32.ge_u (local.get $p0) (local.get $pEnd)))
            (local.set $r0 (f32.load (local.get $p0)))
            (local.set $i0s (f32.load offset=4 (local.get $p0)))
            (local.set $r1 (f32.load (local.get $p1)))
            (local.set $i1s (f32.load offset=4 (local.get $p1)))
            (f32.store (local.get $p0) (f32.mul (f32.add (local.get $r0) (local.get $r1)) (local.get $inv)))
            (f32.store offset=4 (local.get $p0) (f32.mul (f32.add (local.get $i0s) (local.get $i1s)) (local.get $inv)))
            (f32.store (local.get $p1) (f32.mul (f32.sub (local.get $r0) (local.get $r1)) (local.get $inv)))
            (f32.store offset=4 (local.get $p1) (f32.mul (f32.sub (local.get $i0s) (local.get $i1s)) (local.get $inv)))
            (local.set $p0 (i32.add (local.get $p0) (i32.const 8)))
            (local.set $p1 (i32.add (local.get $p1) (i32.const 8)))
            (br $tail_loop)
          )
        )
        (local.set $k (i32.add (local.get $k) (local.get $chunk)))
        (br $outer_loop)
      )
    )
  )

  (func (export "apply_u2x2_f32") (param $dataPtr i32) (param $q i32) (param $startK i32) (param $endK i32)
    (local $stride i32) (local $strideBytes i32) (local $loMask i32) (local $hiMask i32)
    (local $k i32) (local $rem i32) (local $chunk i32) (local $i0 i32) (local $p0 i32) (local $p1 i32) (local $pEnd i32)
    (local $u00r f32) (local $u00i f32) (local $u01r f32) (local $u01i f32)
    (local $u10r f32) (local $u10i f32) (local $u11r f32) (local $u11i f32)
    (local $v00r v128) (local $v00i v128) (local $v01r v128) (local $v01i v128)
    (local $v10r v128) (local $v10i v128) (local $v11r v128) (local $v11i v128)
    (local $a0 v128) (local $a1 v128) (local $s0 v128) (local $s1 v128)
    (local $r0 f32) (local $i0s f32) (local $r1 f32) (local $i1s f32)
    (local.set $u00r (f32.demote_f64 (f64.load (i32.const ${HDR_MAT}))))
    (local.set $u00i (f32.demote_f64 (f64.load offset=8 (i32.const ${HDR_MAT}))))
    (local.set $u01r (f32.demote_f64 (f64.load offset=16 (i32.const ${HDR_MAT}))))
    (local.set $u01i (f32.demote_f64 (f64.load offset=24 (i32.const ${HDR_MAT}))))
    (local.set $u10r (f32.demote_f64 (f64.load offset=32 (i32.const ${HDR_MAT}))))
    (local.set $u10i (f32.demote_f64 (f64.load offset=40 (i32.const ${HDR_MAT}))))
    (local.set $u11r (f32.demote_f64 (f64.load offset=48 (i32.const ${HDR_MAT}))))
    (local.set $u11i (f32.demote_f64 (f64.load offset=56 (i32.const ${HDR_MAT}))))
    (if (i32.eqz (local.get $q))
      (then
        (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (local.get $startK) (i32.const 4))))
        (local.set $pEnd (i32.add (local.get $dataPtr) (i32.shl (local.get $endK) (i32.const 4))))
        (block $q0_done
          (loop $q0_loop
            (br_if $q0_done (i32.ge_u (local.get $p0) (local.get $pEnd)))
            (local.set $r0 (f32.load (local.get $p0)))
            (local.set $i0s (f32.load offset=4 (local.get $p0)))
            (local.set $r1 (f32.load offset=8 (local.get $p0)))
            (local.set $i1s (f32.load offset=12 (local.get $p0)))
            (f32.store (local.get $p0) (f32.add (f32.sub (f32.mul (local.get $u00r) (local.get $r0)) (f32.mul (local.get $u00i) (local.get $i0s))) (f32.sub (f32.mul (local.get $u01r) (local.get $r1)) (f32.mul (local.get $u01i) (local.get $i1s)))))
            (f32.store offset=4 (local.get $p0) (f32.add (f32.add (f32.mul (local.get $u00r) (local.get $i0s)) (f32.mul (local.get $u00i) (local.get $r0))) (f32.add (f32.mul (local.get $u01r) (local.get $i1s)) (f32.mul (local.get $u01i) (local.get $r1)))))
            (f32.store offset=8 (local.get $p0) (f32.add (f32.sub (f32.mul (local.get $u10r) (local.get $r0)) (f32.mul (local.get $u10i) (local.get $i0s))) (f32.sub (f32.mul (local.get $u11r) (local.get $r1)) (f32.mul (local.get $u11i) (local.get $i1s)))))
            (f32.store offset=12 (local.get $p0) (f32.add (f32.add (f32.mul (local.get $u10r) (local.get $i0s)) (f32.mul (local.get $u10i) (local.get $r0))) (f32.add (f32.mul (local.get $u11r) (local.get $i1s)) (f32.mul (local.get $u11i) (local.get $r1)))))
            (local.set $p0 (i32.add (local.get $p0) (i32.const 16)))
            (br $q0_loop)
          )
        )
        (return)
      )
    )
    ;; q >= 1: 2 amplitudes per v128 ([r0, i0, r1, i1]) -> [-ui, +ui, -ui, +ui]
    (local.set $v00r (f32x4.splat (local.get $u00r)))
    (local.set $v00i (f32x4.replace_lane 2 (f32x4.replace_lane 0 (f32x4.splat (local.get $u00i)) (f32.neg (local.get $u00i))) (f32.neg (local.get $u00i))))
    (local.set $v01r (f32x4.splat (local.get $u01r)))
    (local.set $v01i (f32x4.replace_lane 2 (f32x4.replace_lane 0 (f32x4.splat (local.get $u01i)) (f32.neg (local.get $u01i))) (f32.neg (local.get $u01i))))
    (local.set $v10r (f32x4.splat (local.get $u10r)))
    (local.set $v10i (f32x4.replace_lane 2 (f32x4.replace_lane 0 (f32x4.splat (local.get $u10i)) (f32.neg (local.get $u10i))) (f32.neg (local.get $u10i))))
    (local.set $v11r (f32x4.splat (local.get $u11r)))
    (local.set $v11i (f32x4.replace_lane 2 (f32x4.replace_lane 0 (f32x4.splat (local.get $u11i)) (f32.neg (local.get $u11i))) (f32.neg (local.get $u11i))))
    (local.set $stride (i32.shl (i32.const 1) (local.get $q)))
    (local.set $strideBytes (i32.shl (local.get $stride) (i32.const 3)))
    (local.set $loMask (i32.sub (local.get $stride) (i32.const 1)))
    (local.set $hiMask (i32.xor (i32.const -1) (local.get $loMask)))
    (local.set $k (local.get $startK))
    (block $outer_done
      (loop $outer_loop
        (br_if $outer_done (i32.ge_u (local.get $k) (local.get $endK)))
        (local.set $rem (i32.sub (local.get $stride) (i32.and (local.get $k) (local.get $loMask))))
        (local.set $chunk (i32.sub (local.get $endK) (local.get $k)))
        (if (i32.lt_u (local.get $rem) (local.get $chunk))
          (then (local.set $chunk (local.get $rem)))
        )
        (local.set $i0 (i32.or (i32.shl (i32.and (local.get $k) (local.get $hiMask)) (i32.const 1)) (i32.and (local.get $k) (local.get $loMask))))
        (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (local.get $i0) (i32.const 3))))
        (local.set $p1 (i32.add (local.get $p0) (local.get $strideBytes)))
        (local.set $pEnd (i32.add (local.get $p0) (i32.shl (local.get $chunk) (i32.const 3))))
        ;; SIMD 2-amplitude loop when aligned to pairs (which holds for full chunks when q>=1)
        (block $in_done
          (loop $in_loop
            (br_if $in_done (i32.gt_u (i32.add (local.get $p0) (i32.const 16)) (local.get $pEnd)))
            (local.set $a0 (v128.load (local.get $p0)))
            (local.set $a1 (v128.load (local.get $p1)))
            (local.set $s0 (i8x16.shuffle 4 5 6 7 0 1 2 3 12 13 14 15 8 9 10 11 (local.get $a0) (local.get $a0)))
            (local.set $s1 (i8x16.shuffle 4 5 6 7 0 1 2 3 12 13 14 15 8 9 10 11 (local.get $a1) (local.get $a1)))
            (v128.store (local.get $p0)
              (f32x4.add
                (f32x4.add (f32x4.mul (local.get $a0) (local.get $v00r)) (f32x4.mul (local.get $s0) (local.get $v00i)))
                (f32x4.add (f32x4.mul (local.get $a1) (local.get $v01r)) (f32x4.mul (local.get $s1) (local.get $v01i)))))
            (v128.store (local.get $p1)
              (f32x4.add
                (f32x4.add (f32x4.mul (local.get $a0) (local.get $v10r)) (f32x4.mul (local.get $s0) (local.get $v10i)))
                (f32x4.add (f32x4.mul (local.get $a1) (local.get $v11r)) (f32x4.mul (local.get $s1) (local.get $v11i)))))
            (local.set $p0 (i32.add (local.get $p0) (i32.const 16)))
            (local.set $p1 (i32.add (local.get $p1) (i32.const 16)))
            (br $in_loop)
          )
        )
        ;; Scalar tail if odd boundary
        (block $tail_done
          (loop $tail_loop
            (br_if $tail_done (i32.ge_u (local.get $p0) (local.get $pEnd)))
            (local.set $r0 (f32.load (local.get $p0)))
            (local.set $i0s (f32.load offset=4 (local.get $p0)))
            (local.set $r1 (f32.load (local.get $p1)))
            (local.set $i1s (f32.load offset=4 (local.get $p1)))
            (f32.store (local.get $p0) (f32.add (f32.sub (f32.mul (local.get $u00r) (local.get $r0)) (f32.mul (local.get $u00i) (local.get $i0s))) (f32.sub (f32.mul (local.get $u01r) (local.get $r1)) (f32.mul (local.get $u01i) (local.get $i1s)))))
            (f32.store offset=4 (local.get $p0) (f32.add (f32.add (f32.mul (local.get $u00r) (local.get $i0s)) (f32.mul (local.get $u00i) (local.get $r0))) (f32.add (f32.mul (local.get $u01r) (local.get $i1s)) (f32.mul (local.get $u01i) (local.get $r1)))))
            (f32.store (local.get $p1) (f32.add (f32.sub (f32.mul (local.get $u10r) (local.get $r0)) (f32.mul (local.get $u10i) (local.get $i0s))) (f32.sub (f32.mul (local.get $u11r) (local.get $r1)) (f32.mul (local.get $u11i) (local.get $i1s)))))
            (f32.store offset=4 (local.get $p1) (f32.add (f32.add (f32.mul (local.get $u10r) (local.get $i0s)) (f32.mul (local.get $u10i) (local.get $r0))) (f32.add (f32.mul (local.get $u11r) (local.get $i1s)) (f32.mul (local.get $u11i) (local.get $r1)))))
            (local.set $p0 (i32.add (local.get $p0) (i32.const 8)))
            (local.set $p1 (i32.add (local.get $p1) (i32.const 8)))
            (br $tail_loop)
          )
        )
        (local.set $k (i32.add (local.get $k) (local.get $chunk)))
        (br $outer_loop)
      )
    )
  )
  ` : "";

  const extraSimdKernels = simd ? `
  (func (export "expand_mat_f64") (param $entries i32)
    (local $r i32) (local $p0 i32) (local $ep i32) (local $im f64)
    (local.set $r (i32.const 0))
    (block $ex_done
      (loop $ex_loop
        (br_if $ex_done (i32.ge_u (local.get $r) (local.get $entries)))
        (local.set $p0 (i32.add (i32.const ${HDR_MAT}) (i32.shl (local.get $r) (i32.const 4))))
        (local.set $ep (i32.add (i32.const ${HDR_EXP_MAT}) (i32.shl (local.get $r) (i32.const 5))))
        (local.set $im (f64.load offset=8 (local.get $p0)))
        (v128.store (local.get $ep) (f64x2.splat (f64.load (local.get $p0))))
        (v128.store offset=16 (local.get $ep) (f64x2.replace_lane 0 (f64x2.splat (local.get $im)) (f64.neg (local.get $im))))
        (local.set $r (i32.add (local.get $r) (i32.const 1)))
        (br $ex_loop)
      )
    )
  )

  ;; Register-only 2-qubit (4x4) unitary kernel in f64x2 (zero scratch load/store overhead)
  ${gen2QKernel("apply_mat_2q_f64", "",
    {
      locals: "(local $p2 i32) (local $p3 i32) (local $a0 v128) (local $a1 v128) (local $a2 v128) (local $a3 v128) (local $s0 v128) (local $s1 v128) (local $s2 v128) (local $s3 v128) (local $r i32) (local $ep i32) (local $im f64)",
      body: `
        (if (i32.eqz (i32.load (i32.const ${HDR_PREEXP_FLAG})))
          (then
            (local.set $r (i32.const 0))
            (block $ex_done
              (loop $ex_loop
                (br_if $ex_done (i32.ge_u (local.get $r) (i32.const 16)))
                (local.set $p0 (i32.add (i32.const ${HDR_MAT}) (i32.shl (local.get $r) (i32.const 4))))
                (local.set $ep (i32.add (i32.const ${HDR_EXP_MAT}) (i32.shl (local.get $r) (i32.const 5))))
                (local.set $im (f64.load offset=8 (local.get $p0)))
                (v128.store (local.get $ep) (f64x2.splat (f64.load (local.get $p0))))
                (v128.store offset=16 (local.get $ep) (f64x2.replace_lane 0 (f64x2.splat (local.get $im)) (f64.neg (local.get $im))))
                (local.set $r (i32.add (local.get $r) (i32.const 1)))
                (br $ex_loop)
              )
            )
          )
        )
      `
    },
    `
      (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (local.get $base) (i32.const 4))))
      (local.set $p1 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $m0)) (i32.const 4))))
      (local.set $p2 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $m1)) (i32.const 4))))
      (local.set $p3 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (i32.or (local.get $m0) (local.get $m1))) (i32.const 4))))
      (local.set $a0 (v128.load (local.get $p0)))
      (local.set $a1 (v128.load (local.get $p1)))
      (local.set $a2 (v128.load (local.get $p2)))
      (local.set $a3 (v128.load (local.get $p3)))
      (local.set $s0 (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a0) (local.get $a0)))
      (local.set $s1 (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a1) (local.get $a1)))
      (local.set $s2 (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a2) (local.get $a2)))
      (local.set $s3 (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $a3) (local.get $a3)))
      (v128.store (local.get $p0)
        (f64x2.add
          (f64x2.add
            ${simdCMulPre("(local.get $a0)", "(local.get $s0)", `(v128.load offset=${HDR_EXP_MAT} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + 16} (i32.const 0))`)}
            ${simdCMulPre("(local.get $a1)", "(local.get $s1)", `(v128.load offset=${HDR_EXP_MAT + 32} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + 48} (i32.const 0))`)})
          (f64x2.add
            ${simdCMulPre("(local.get $a2)", "(local.get $s2)", `(v128.load offset=${HDR_EXP_MAT + 64} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + 80} (i32.const 0))`)}
            ${simdCMulPre("(local.get $a3)", "(local.get $s3)", `(v128.load offset=${HDR_EXP_MAT + 96} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + 112} (i32.const 0))`)})))
      (v128.store (local.get $p1)
        (f64x2.add
          (f64x2.add
            ${simdCMulPre("(local.get $a0)", "(local.get $s0)", `(v128.load offset=${HDR_EXP_MAT + 128} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + 144} (i32.const 0))`)}
            ${simdCMulPre("(local.get $a1)", "(local.get $s1)", `(v128.load offset=${HDR_EXP_MAT + 160} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + 176} (i32.const 0))`)})
          (f64x2.add
            ${simdCMulPre("(local.get $a2)", "(local.get $s2)", `(v128.load offset=${HDR_EXP_MAT + 192} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + 208} (i32.const 0))`)}
            ${simdCMulPre("(local.get $a3)", "(local.get $s3)", `(v128.load offset=${HDR_EXP_MAT + 224} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + 240} (i32.const 0))`)})))
      (v128.store (local.get $p2)
        (f64x2.add
          (f64x2.add
            ${simdCMulPre("(local.get $a0)", "(local.get $s0)", `(v128.load offset=${HDR_EXP_MAT + 256} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + 272} (i32.const 0))`)}
            ${simdCMulPre("(local.get $a1)", "(local.get $s1)", `(v128.load offset=${HDR_EXP_MAT + 288} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + 304} (i32.const 0))`)})
          (f64x2.add
            ${simdCMulPre("(local.get $a2)", "(local.get $s2)", `(v128.load offset=${HDR_EXP_MAT + 320} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + 336} (i32.const 0))`)}
            ${simdCMulPre("(local.get $a3)", "(local.get $s3)", `(v128.load offset=${HDR_EXP_MAT + 352} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + 368} (i32.const 0))`)})))
      (v128.store (local.get $p3)
        (f64x2.add
          (f64x2.add
            ${simdCMulPre("(local.get $a0)", "(local.get $s0)", `(v128.load offset=${HDR_EXP_MAT + 384} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + 400} (i32.const 0))`)}
            ${simdCMulPre("(local.get $a1)", "(local.get $s1)", `(v128.load offset=${HDR_EXP_MAT + 416} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + 432} (i32.const 0))`)})
          (f64x2.add
            ${simdCMulPre("(local.get $a2)", "(local.get $s2)", `(v128.load offset=${HDR_EXP_MAT + 448} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + 464} (i32.const 0))`)}
            ${simdCMulPre("(local.get $a3)", "(local.get $s3)", `(v128.load offset=${HDR_EXP_MAT + 480} (i32.const 0))`, `(v128.load offset=${HDR_EXP_MAT + 496} (i32.const 0))`)})))
    `
  )}

  (func $expand_mat_f32_fn (param $entries i32)
    (local $r i32) (local $p0 i32) (local $ep i32) (local $rf f32) (local $imf f32)
    (local.set $r (i32.const 0))
    (block $ex_done
      (loop $ex_loop
        (br_if $ex_done (i32.ge_u (local.get $r) (local.get $entries)))
        (local.set $p0 (i32.add (i32.const ${HDR_MAT}) (i32.shl (local.get $r) (i32.const 4))))
        (local.set $ep (i32.add (i32.const ${HDR_EXP_MAT}) (i32.shl (local.get $r) (i32.const 5))))
        (local.set $rf (f32.demote_f64 (f64.load (local.get $p0))))
        (local.set $imf (f32.demote_f64 (f64.load offset=8 (local.get $p0))))
        (v128.store (local.get $ep) (f32x4.splat (local.get $rf)))
        (v128.store offset=16 (local.get $ep) (f32x4.replace_lane 2 (f32x4.replace_lane 0 (f32x4.splat (local.get $imf)) (f32.neg (local.get $imf))) (f32.neg (local.get $imf))))
        (local.set $r (i32.add (local.get $r) (i32.const 1)))
        (br $ex_loop)
      )
    )
  )

  (func (export "expand_mat_f32") (param $entries i32)
    (call $expand_mat_f32_fn (local.get $entries))
  )

  ${gen2QKernel("apply_swap_f32", "",
    { locals: "(local $t64 i64)" },
    `
      (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $m0)) (i32.const 3))))
      (local.set $p1 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $m1)) (i32.const 3))))
      (local.set $t64 (i64.load (local.get $p0)))
      (i64.store (local.get $p0) (i64.load (local.get $p1)))
      (i64.store (local.get $p1) (local.get $t64))
    `
  )}

  ${gen2QKernel("apply_cx_f32", "",
    { locals: "(local $t64 i64)" },
    `
      (local.set $base (i32.or (local.get $base) (local.get $m0)))
      (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (local.get $base) (i32.const 3))))
      (local.set $p1 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $m1)) (i32.const 3))))
      (local.set $t64 (i64.load (local.get $p0)))
      (i64.store (local.get $p0) (i64.load (local.get $p1)))
      (i64.store (local.get $p1) (local.get $t64))
    `
  )}

  ${gen2QKernel("apply_cp_f32", "(param $cosL f64) (param $sinL f64)",
    {
      locals: "(local $c f32) (local $s f32) (local $r f32) (local $im f32)",
      body: `(local.set $c (f32.demote_f64 (local.get $cosL))) (local.set $s (f32.demote_f64 (local.get $sinL)))`
    },
    `
      (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (i32.or (local.get $m0) (local.get $m1))) (i32.const 3))))
      (local.set $r (f32.load (local.get $p0)))
      (local.set $im (f32.load offset=4 (local.get $p0)))
      (f32.store (local.get $p0) (f32.sub (f32.mul (local.get $r) (local.get $c)) (f32.mul (local.get $im) (local.get $s))))
      (f32.store offset=4 (local.get $p0) (f32.add (f32.mul (local.get $r) (local.get $s)) (f32.mul (local.get $im) (local.get $c))))
    `
  )}

  ${gen2QKernel("apply_cz_f32", "",
    {},
    `
      (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (i32.or (local.get $m0) (local.get $m1))) (i32.const 3))))
      (f32.store (local.get $p0) (f32.neg (f32.load (local.get $p0))))
      (f32.store offset=4 (local.get $p0) (f32.neg (f32.load offset=4 (local.get $p0))))
    `
  )}

  (func (export "apply_cswap_f32") (param $dataPtr i32) (param $m0 i32) (param $m1 i32) (param $onesMask i32) (param $startK i32) (param $endK i32)
    (local $k i32) (local $base i32) (local $p0 i32) (local $p1 i32) (local $t64 i64)
    (local.set $k (local.get $startK))
    (block $done
      (loop $loop
        (br_if $done (i32.ge_u (local.get $k) (local.get $endK)))
        (local.set $base (i32.or (call $index0_sorted (i32.const 3) (local.get $k)) (local.get $onesMask)))
        (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $m0)) (i32.const 3))))
        (local.set $p1 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $m1)) (i32.const 3))))
        (local.set $t64 (i64.load (local.get $p0)))
        (i64.store (local.get $p0) (i64.load (local.get $p1)))
        (i64.store (local.get $p1) (local.get $t64))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $loop)
      )
    )
  )

  (func (export "apply_mcx_f32") (param $dataPtr i32) (param $totalQ i32) (param $onesMask i32) (param $tgtMask i32) (param $startK i32) (param $endK i32)
    (local $k i32) (local $base i32) (local $p0 i32) (local $p1 i32) (local $t64 i64)
    (local.set $k (local.get $startK))
    (block $done
      (loop $loop
        (br_if $done (i32.ge_u (local.get $k) (local.get $endK)))
        (local.set $base (i32.or (call $index0_sorted (local.get $totalQ) (local.get $k)) (local.get $onesMask)))
        (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (local.get $base) (i32.const 3))))
        (local.set $p1 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $tgtMask)) (i32.const 3))))
        (local.set $t64 (i64.load (local.get $p0)))
        (i64.store (local.get $p0) (i64.load (local.get $p1)))
        (i64.store (local.get $p1) (local.get $t64))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $loop)
      )
    )
  )

  (func (export "apply_controlled_u2x2_f32") (param $dataPtr i32) (param $totalQ i32) (param $onesMask i32) (param $tgtMask i32) (param $startK i32) (param $endK i32)
    (local $k i32) (local $base i32) (local $p0 i32) (local $p1 i32)
    (local $u00r f32) (local $u00i f32) (local $u01r f32) (local $u01i f32)
    (local $u10r f32) (local $u10i f32) (local $u11r f32) (local $u11i f32)
    (local $r0 f32) (local $i0s f32) (local $r1 f32) (local $i1s f32)
    (local.set $u00r (f32.demote_f64 (f64.load (i32.const ${HDR_MAT}))))
    (local.set $u00i (f32.demote_f64 (f64.load offset=8 (i32.const ${HDR_MAT}))))
    (local.set $u01r (f32.demote_f64 (f64.load offset=16 (i32.const ${HDR_MAT}))))
    (local.set $u01i (f32.demote_f64 (f64.load offset=24 (i32.const ${HDR_MAT}))))
    (local.set $u10r (f32.demote_f64 (f64.load offset=32 (i32.const ${HDR_MAT}))))
    (local.set $u10i (f32.demote_f64 (f64.load offset=40 (i32.const ${HDR_MAT}))))
    (local.set $u11r (f32.demote_f64 (f64.load offset=48 (i32.const ${HDR_MAT}))))
    (local.set $u11i (f32.demote_f64 (f64.load offset=56 (i32.const ${HDR_MAT}))))
    (local.set $k (local.get $startK))
    (block $done
      (loop $loop
        (br_if $done (i32.ge_u (local.get $k) (local.get $endK)))
        (local.set $base (i32.or (call $index0_sorted (local.get $totalQ) (local.get $k)) (local.get $onesMask)))
        (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (local.get $base) (i32.const 3))))
        (local.set $p1 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $tgtMask)) (i32.const 3))))
        (local.set $r0 (f32.load (local.get $p0)))
        (local.set $i0s (f32.load offset=4 (local.get $p0)))
        (local.set $r1 (f32.load (local.get $p1)))
        (local.set $i1s (f32.load offset=4 (local.get $p1)))
        (f32.store (local.get $p0) (f32.add (f32.sub (f32.mul (local.get $u00r) (local.get $r0)) (f32.mul (local.get $u00i) (local.get $i0s))) (f32.sub (f32.mul (local.get $u01r) (local.get $r1)) (f32.mul (local.get $u01i) (local.get $i1s)))))
        (f32.store offset=4 (local.get $p0) (f32.add (f32.add (f32.mul (local.get $u00r) (local.get $i0s)) (f32.mul (local.get $u00i) (local.get $r0))) (f32.add (f32.mul (local.get $u01r) (local.get $i1s)) (f32.mul (local.get $u01i) (local.get $r1)))))
        (f32.store (local.get $p1) (f32.add (f32.sub (f32.mul (local.get $u10r) (local.get $r0)) (f32.mul (local.get $u10i) (local.get $i0s))) (f32.sub (f32.mul (local.get $u11r) (local.get $r1)) (f32.mul (local.get $u11i) (local.get $i1s)))))
        (f32.store offset=4 (local.get $p1) (f32.add (f32.add (f32.mul (local.get $u10r) (local.get $i0s)) (f32.mul (local.get $u10i) (local.get $r0))) (f32.add (f32.mul (local.get $u11r) (local.get $i1s)) (f32.mul (local.get $u11i) (local.get $r1)))))
        (local.set $k (i32.add (local.get $k) (i32.const 1)))
        (br $loop)
      )
    )
  )

  ;; Register-only 2-qubit (4x4) unitary kernel in f32x4 (pairs k & k+1 when qLo >= 1)
  (func (export "apply_mat_2q_f32") (param $dataPtr i32) (param $q0 i32) (param $q1 i32) (param $startK i32) (param $endK i32)
    (local $qLo i32) (local $qHi i32) (local $loMask i32) (local $midMask i32) (local $hiMask i32)
    (local $m0 i32) (local $m1 i32) (local $k i32) (local $base i32)
    (local $p0 i32) (local $p1 i32) (local $p2 i32) (local $p3 i32)
    (local $a0 v128) (local $a1 v128) (local $a2 v128) (local $a3 v128)
    (local $s0 v128) (local $s1 v128) (local $s2 v128) (local $s3 v128)
    (local $canPair i32) (local $paired i32)
    (if (i32.eqz (i32.load (i32.const ${HDR_PREEXP_FLAG})))
      (then (call $expand_mat_f32_fn (i32.const 16)))
    )
    (if (i32.lt_u (local.get $q0) (local.get $q1))
      (then (local.set $qLo (local.get $q0)) (local.set $qHi (local.get $q1)))
      (else (local.set $qLo (local.get $q1)) (local.set $qHi (local.get $q0)))
    )
    (local.set $loMask (i32.sub (i32.shl (i32.const 1) (local.get $qLo)) (i32.const 1)))
    (local.set $midMask (i32.xor (i32.sub (i32.shl (i32.const 1) (i32.sub (local.get $qHi) (i32.const 1))) (i32.const 1)) (local.get $loMask)))
    (local.set $hiMask (i32.xor (i32.const -1) (i32.sub (i32.shl (i32.const 1) (i32.sub (local.get $qHi) (i32.const 1))) (i32.const 1))))
    (local.set $m0 (i32.shl (i32.const 1) (local.get $q0)))
    (local.set $m1 (i32.shl (i32.const 1) (local.get $q1)))
    (local.set $canPair (i32.gt_u (local.get $qLo) (i32.const 0)))
    (local.set $k (local.get $startK))
    (block $done
      (loop $loop
        (br_if $done (i32.ge_u (local.get $k) (local.get $endK)))
        (local.set $base
          (i32.or
            (i32.or
              (i32.shl (i32.and (local.get $k) (local.get $hiMask)) (i32.const 2))
              (i32.shl (i32.and (local.get $k) (local.get $midMask)) (i32.const 1)))
            (i32.and (local.get $k) (local.get $loMask))))
        (local.set $p0 (i32.add (local.get $dataPtr) (i32.shl (local.get $base) (i32.const 3))))
        (local.set $p1 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $m0)) (i32.const 3))))
        (local.set $p2 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $m1)) (i32.const 3))))
        (local.set $p3 (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (i32.or (local.get $m0) (local.get $m1))) (i32.const 3))))
        (local.set $paired
          (i32.and (local.get $canPair)
            (i32.and (i32.eqz (i32.and (local.get $k) (i32.const 1))) (i32.lt_u (i32.add (local.get $k) (i32.const 1)) (local.get $endK)))))
        (if (local.get $paired)
          (then
            (local.set $a0 (v128.load (local.get $p0)))
            (local.set $a1 (v128.load (local.get $p1)))
            (local.set $a2 (v128.load (local.get $p2)))
            (local.set $a3 (v128.load (local.get $p3)))
            (local.set $s0 (i8x16.shuffle ${F32_SW_MASK} (local.get $a0) (local.get $a0)))
            (local.set $s1 (i8x16.shuffle ${F32_SW_MASK} (local.get $a1) (local.get $a1)))
            (local.set $s2 (i8x16.shuffle ${F32_SW_MASK} (local.get $a2) (local.get $a2)))
            (local.set $s3 (i8x16.shuffle ${F32_SW_MASK} (local.get $a3) (local.get $a3)))
            (v128.store (local.get $p0) ${matRow2qF32(0)})
            (v128.store (local.get $p1) ${matRow2qF32(1)})
            (v128.store (local.get $p2) ${matRow2qF32(2)})
            (v128.store (local.get $p3) ${matRow2qF32(3)})
            (local.set $k (i32.add (local.get $k) (i32.const 2)))
          )
          (else
            (local.set $a0 (v128.load64_zero (local.get $p0)))
            (local.set $a1 (v128.load64_zero (local.get $p1)))
            (local.set $a2 (v128.load64_zero (local.get $p2)))
            (local.set $a3 (v128.load64_zero (local.get $p3)))
            (local.set $s0 (i8x16.shuffle ${F32_SW_MASK} (local.get $a0) (local.get $a0)))
            (local.set $s1 (i8x16.shuffle ${F32_SW_MASK} (local.get $a1) (local.get $a1)))
            (local.set $s2 (i8x16.shuffle ${F32_SW_MASK} (local.get $a2) (local.get $a2)))
            (local.set $s3 (i8x16.shuffle ${F32_SW_MASK} (local.get $a3) (local.get $a3)))
            (i64.store (local.get $p0) (i64x2.extract_lane 0 ${matRow2qF32(0)}))
            (i64.store (local.get $p1) (i64x2.extract_lane 0 ${matRow2qF32(1)}))
            (i64.store (local.get $p2) (i64x2.extract_lane 0 ${matRow2qF32(2)}))
            (i64.store (local.get $p3) (i64x2.extract_lane 0 ${matRow2qF32(3)}))
            (local.set $k (i32.add (local.get $k) (i32.const 1)))
          )
        )
        (br $loop)
      )
    )
  )

  ;; General N-qubit diagonal matrix in f32x4 (pairs s & s+1 when sortedQ[0] >= 1)
  (func (export "apply_diag_n_f32") (param $dataPtr i32) (param $kQubits i32) (param $startK i32) (param $endK i32)
    (local $dim i32) (local $m i32) (local $s i32) (local $base i32) (local $p i32)
    (local $off i32) (local $expPtr i32) (local $canPair i32) (local $paired i32) (local $a v128) (local $sw v128)
    (local.set $dim (i32.shl (i32.const 1) (local.get $kQubits)))
    (if (i32.eqz (i32.load (i32.const ${HDR_PREEXP_FLAG})))
      (then (call $expand_mat_f32_fn (local.get $dim)))
    )
    (local.set $canPair (i32.gt_u (i32.load (i32.const ${HDR_SORTED_Q})) (i32.const 0)))
    (local.set $s (local.get $startK))
    (block $done
      (loop $loop
        (br_if $done (i32.ge_u (local.get $s) (local.get $endK)))
        (local.set $base (call $index0_sorted (local.get $kQubits) (local.get $s)))
        (local.set $paired
          (i32.and (local.get $canPair)
            (i32.and (i32.eqz (i32.and (local.get $s) (i32.const 1))) (i32.lt_u (i32.add (local.get $s) (i32.const 1)) (local.get $endK)))))
        (local.set $m (i32.const 0))
        (if (local.get $paired)
          (then
            (block $mdone_p
              (loop $mloop_p
                (br_if $mdone_p (i32.ge_u (local.get $m) (local.get $dim)))
                (local.set $off (i32.load (i32.add (i32.const ${HDR_OFFSETS}) (i32.shl (local.get $m) (i32.const 2)))))
                (local.set $p (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $off)) (i32.const 3))))
                (local.set $expPtr (i32.add (i32.const ${HDR_EXP_MAT}) (i32.shl (local.get $m) (i32.const 5))))
                (local.set $a (v128.load (local.get $p)))
                (local.set $sw (i8x16.shuffle ${F32_SW_MASK} (local.get $a) (local.get $a)))
                (v128.store (local.get $p) ${simdCMulF32Pre("(local.get $a)", "(local.get $sw)", "(v128.load (local.get $expPtr))", "(v128.load offset=16 (local.get $expPtr))")})
                (local.set $m (i32.add (local.get $m) (i32.const 1)))
                (br $mloop_p)
              )
            )
            (local.set $s (i32.add (local.get $s) (i32.const 2)))
          )
          (else
            (block $mdone_s
              (loop $mloop_s
                (br_if $mdone_s (i32.ge_u (local.get $m) (local.get $dim)))
                (local.set $off (i32.load (i32.add (i32.const ${HDR_OFFSETS}) (i32.shl (local.get $m) (i32.const 2)))))
                (local.set $p (i32.add (local.get $dataPtr) (i32.shl (i32.or (local.get $base) (local.get $off)) (i32.const 3))))
                (local.set $expPtr (i32.add (i32.const ${HDR_EXP_MAT}) (i32.shl (local.get $m) (i32.const 5))))
                (local.set $a (v128.load64_zero (local.get $p)))
                (local.set $sw (i8x16.shuffle ${F32_SW_MASK} (local.get $a) (local.get $a)))
                (i64.store (local.get $p) (i64x2.extract_lane 0 ${simdCMulF32Pre("(local.get $a)", "(local.get $sw)", "(v128.load (local.get $expPtr))", "(v128.load offset=16 (local.get $expPtr))")}))
                (local.set $m (i32.add (local.get $m) (i32.const 1)))
                (br $mloop_s)
              )
            )
            (local.set $s (i32.add (local.get $s) (i32.const 1)))
          )
        )
        (br $loop)
      )
    )
  )

  ;; General N-qubit unitary matrix in f32x4 (up to k=4 -> dim=16, 256 entries; pairs s & s+1 when sortedQ[0] >= 1)
  (func (export "apply_mat_n_f32") (param $dataPtr i32) (param $kQubits i32) (param $scratchPtr i32) (param $startK i32) (param $endK i32)
    (local $dim i32) (local $entries i32) (local $s i32) (local $r i32) (local $c i32) (local $base i32)
    (local $p i32) (local $expPtr i32) (local $scrPtr i32) (local $canPair i32) (local $paired i32)
    (local $a v128) (local $acc v128)
    (local.set $dim (i32.shl (i32.const 1) (local.get $kQubits)))
    (local.set $entries (i32.mul (local.get $dim) (local.get $dim)))
    (if (i32.eqz (i32.load (i32.const ${HDR_PREEXP_FLAG})))
      (then (call $expand_mat_f32_fn (local.get $entries)))
    )
    (local.set $canPair (i32.gt_u (i32.load (i32.const ${HDR_SORTED_Q})) (i32.const 0)))
    (local.set $s (local.get $startK))
    (block $done
      (loop $loop
        (br_if $done (i32.ge_u (local.get $s) (local.get $endK)))
        (local.set $base (call $index0_sorted (local.get $kQubits) (local.get $s)))
        (local.set $paired
          (i32.and (local.get $canPair)
            (i32.and (i32.eqz (i32.and (local.get $s) (i32.const 1))) (i32.lt_u (i32.add (local.get $s) (i32.const 1)) (local.get $endK)))))
        (local.set $c (i32.const 0))
        (block $ld_done
          (loop $ld_loop
            (br_if $ld_done (i32.ge_u (local.get $c) (local.get $dim)))
            (local.set $p (i32.add (local.get $dataPtr)
              (i32.shl (i32.or (local.get $base) (i32.load (i32.add (i32.const ${HDR_OFFSETS}) (i32.shl (local.get $c) (i32.const 2))))) (i32.const 3))))
            (local.set $scrPtr (i32.add (local.get $scratchPtr) (i32.shl (local.get $c) (i32.const 5))))
            (if (local.get $paired)
              (then (local.set $a (v128.load (local.get $p))))
              (else (local.set $a (v128.load64_zero (local.get $p))))
            )
            (v128.store (local.get $scrPtr) (local.get $a))
            (v128.store offset=16 (local.get $scrPtr) (i8x16.shuffle ${F32_SW_MASK} (local.get $a) (local.get $a)))
            (local.set $c (i32.add (local.get $c) (i32.const 1)))
            (br $ld_loop)
          )
        )
        (local.set $r (i32.const 0))
        (block $row_done
          (loop $row_loop
            (br_if $row_done (i32.ge_u (local.get $r) (local.get $dim)))
            (local.set $acc (v128.const f32x4 0.0 0.0 0.0 0.0))
            (local.set $expPtr (i32.add (i32.const ${HDR_EXP_MAT}) (i32.shl (i32.mul (local.get $r) (local.get $dim)) (i32.const 5))))
            (local.set $c (i32.const 0))
            (block $col_done
              (loop $col_loop
                (br_if $col_done (i32.ge_u (local.get $c) (local.get $dim)))
                (local.set $scrPtr (i32.add (local.get $scratchPtr) (i32.shl (local.get $c) (i32.const 5))))
                (local.set $acc (f32x4.add (local.get $acc)
                  ${simdCMulF32Pre("(v128.load (local.get $scrPtr))", "(v128.load offset=16 (local.get $scrPtr))", "(v128.load (local.get $expPtr))", "(v128.load offset=16 (local.get $expPtr))")}))
                (local.set $expPtr (i32.add (local.get $expPtr) (i32.const 32)))
                (local.set $c (i32.add (local.get $c) (i32.const 1)))
                (br $col_loop)
              )
            )
            (local.set $p (i32.add (local.get $dataPtr)
              (i32.shl (i32.or (local.get $base) (i32.load (i32.add (i32.const ${HDR_OFFSETS}) (i32.shl (local.get $r) (i32.const 2))))) (i32.const 3))))
            (if (local.get $paired)
              (then (v128.store (local.get $p) (local.get $acc)))
              (else (i64.store (local.get $p) (i64x2.extract_lane 0 (local.get $acc))))
            )
            (local.set $r (i32.add (local.get $r) (i32.const 1)))
            (br $row_loop)
          )
        )
        (if (local.get $paired)
          (then (local.set $s (i32.add (local.get $s) (i32.const 2))))
          (else (local.set $s (i32.add (local.get $s) (i32.const 1))))
        )
        (br $loop)
      )
    )
  )

  (func (export "sum_prob_range_f32") (param $dataPtr i32) (param $startIdx i32) (param $endIdx i32) (result f64)
    (local $p i32) (local $pEnd i32) (local $accV v128) (local $sq v128) (local $acc f64) (local $r f64) (local $im f64)
    (local.set $accV (v128.const f64x2 0.0 0.0))
    (local.set $p (i32.add (local.get $dataPtr) (i32.shl (local.get $startIdx) (i32.const 3))))
    (local.set $pEnd (i32.add (local.get $dataPtr) (i32.shl (local.get $endIdx) (i32.const 3))))
    (block $done
      (loop $loop
        (br_if $done (i32.gt_u (i32.add (local.get $p) (i32.const 16)) (local.get $pEnd)))
        (local.set $sq (v128.load (local.get $p)))
        (local.set $sq (f32x4.mul (local.get $sq) (local.get $sq)))
        (local.set $accV (f64x2.add (local.get $accV) (f64x2.promote_low_f32x4 (local.get $sq))))
        (local.set $accV (f64x2.add (local.get $accV) (f64x2.promote_low_f32x4 (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $sq) (local.get $sq)))))
        (local.set $p (i32.add (local.get $p) (i32.const 16)))
        (br $loop)
      )
    )
    (local.set $acc (f64.add (f64x2.extract_lane 0 (local.get $accV)) (f64x2.extract_lane 1 (local.get $accV))))
    (block $tdone
      (loop $tloop
        (br_if $tdone (i32.ge_u (local.get $p) (local.get $pEnd)))
        (local.set $r (f64.promote_f32 (f32.load (local.get $p))))
        (local.set $im (f64.promote_f32 (f32.load offset=4 (local.get $p))))
        (local.set $acc (f64.add (local.get $acc) (f64.add (f64.mul (local.get $r) (local.get $r)) (f64.mul (local.get $im) (local.get $im)))))
        (local.set $p (i32.add (local.get $p) (i32.const 8)))
        (br $tloop)
      )
    )
    (local.get $acc)
  )

  (func (export "qubit_prob1_f32") (param $dataPtr i32) (param $q i32) (param $startK i32) (param $endK i32) (result f64)
    (local $stride i32) (local $strideBytes i32) (local $loMask i32) (local $hiMask i32)
    (local $k i32) (local $rem i32) (local $chunk i32) (local $i0 i32) (local $p1 i32) (local $pEnd i32)
    (local $accV v128) (local $sq v128) (local $acc f64) (local $r f64) (local $im f64)
    (local.set $accV (v128.const f64x2 0.0 0.0))
    (local.set $acc (f64.const 0.0))
    (local.set $stride (i32.shl (i32.const 1) (local.get $q)))
    (local.set $strideBytes (i32.shl (local.get $stride) (i32.const 3)))
    (local.set $loMask (i32.sub (local.get $stride) (i32.const 1)))
    (local.set $hiMask (i32.xor (i32.const -1) (local.get $loMask)))
    (local.set $k (local.get $startK))
    (block $outer_done
      (loop $outer_loop
        (br_if $outer_done (i32.ge_u (local.get $k) (local.get $endK)))
        (local.set $rem (i32.sub (local.get $stride) (i32.and (local.get $k) (local.get $loMask))))
        (local.set $chunk (i32.sub (local.get $endK) (local.get $k)))
        (if (i32.lt_u (local.get $rem) (local.get $chunk))
          (then (local.set $chunk (local.get $rem)))
        )
        (local.set $i0 (i32.or (i32.shl (i32.and (local.get $k) (local.get $hiMask)) (i32.const 1)) (i32.and (local.get $k) (local.get $loMask))))
        (local.set $p1 (i32.add (i32.add (local.get $dataPtr) (i32.shl (local.get $i0) (i32.const 3))) (local.get $strideBytes)))
        (local.set $pEnd (i32.add (local.get $p1) (i32.shl (local.get $chunk) (i32.const 3))))
        (block $in_done
          (loop $in_loop
            (br_if $in_done (i32.gt_u (i32.add (local.get $p1) (i32.const 16)) (local.get $pEnd)))
            (local.set $sq (v128.load (local.get $p1)))
            (local.set $sq (f32x4.mul (local.get $sq) (local.get $sq)))
            (local.set $accV (f64x2.add (local.get $accV) (f64x2.promote_low_f32x4 (local.get $sq))))
            (local.set $accV (f64x2.add (local.get $accV) (f64x2.promote_low_f32x4 (i8x16.shuffle 8 9 10 11 12 13 14 15 0 1 2 3 4 5 6 7 (local.get $sq) (local.get $sq)))))
            (local.set $p1 (i32.add (local.get $p1) (i32.const 16)))
            (br $in_loop)
          )
        )
        (block $tdone
          (loop $tloop
            (br_if $tdone (i32.ge_u (local.get $p1) (local.get $pEnd)))
            (local.set $r (f64.promote_f32 (f32.load (local.get $p1))))
            (local.set $im (f64.promote_f32 (f32.load offset=4 (local.get $p1))))
            (local.set $acc (f64.add (local.get $acc) (f64.add (f64.mul (local.get $r) (local.get $r)) (f64.mul (local.get $im) (local.get $im)))))
            (local.set $p1 (i32.add (local.get $p1) (i32.const 8)))
            (br $tloop)
          )
        )
        (local.set $k (i32.add (local.get $k) (local.get $chunk)))
        (br $outer_loop)
      )
    )
    (f64.add (local.get $acc) (f64.add (f64x2.extract_lane 0 (local.get $accV)) (f64x2.extract_lane 1 (local.get $accV))))
  )

  (func (export "scale_range_f32") (param $dataPtr i32) (param $scale f64) (param $startIdx i32) (param $endIdx i32)
    (local $p i32) (local $pEnd i32) (local $sv v128) (local $sf f32)
    (local.set $sf (f32.demote_f64 (local.get $scale)))
    (local.set $sv (f32x4.splat (local.get $sf)))
    (local.set $p (i32.add (local.get $dataPtr) (i32.shl (local.get $startIdx) (i32.const 3))))
    (local.set $pEnd (i32.add (local.get $dataPtr) (i32.shl (local.get $endIdx) (i32.const 3))))
    (block $done
      (loop $loop
        (br_if $done (i32.gt_u (i32.add (local.get $p) (i32.const 16)) (local.get $pEnd)))
        (v128.store (local.get $p) (f32x4.mul (v128.load (local.get $p)) (local.get $sv)))
        (local.set $p (i32.add (local.get $p) (i32.const 16)))
        (br $loop)
      )
    )
    (block $tdone
      (loop $tloop
        (br_if $tdone (i32.ge_u (local.get $p) (local.get $pEnd)))
        (f32.store (local.get $p) (f32.mul (f32.load (local.get $p)) (local.get $sf)))
        (f32.store offset=4 (local.get $p) (f32.mul (f32.load offset=4 (local.get $p)) (local.get $sf)))
        (local.set $p (i32.add (local.get $p) (i32.const 8)))
        (br $tloop)
      )
    )
  )
  ` : "";

  return `(module
  ${memDecl}
  ${helperFns}
  ${f64Kernels}
  ${f32Kernels}
  ${extraSimdKernels}
)`;
}

async function main() {
  const wabt = await wabtFactory();

  const variants = [
    { key: "simd", simd: true, shared: false, features: { simd: true, threads: false } },
    { key: "simdThreads", simd: true, shared: true, features: { simd: true, threads: true } },
    { key: "scalar", simd: false, shared: false, features: { simd: false, threads: false } }
  ];

  const outMap = {};
  for (const v of variants) {
    const wat = buildWat(v);
    const mod = wabt.parseWat(`${v.key}.wat`, wat, v.features);
    mod.validate(v.features);
    const { buffer } = mod.toBinary({ write_debug_names: false });
    mod.destroy();
    const b64 = Buffer.from(buffer).toString("base64");
    outMap[v.key] = b64;
    console.log(`Built WASM [${v.key}]: ${buffer.byteLength} bytes (base64 ${b64.length} chars)`);
  }

  const outJs = `/**
 * Auto-generated precompiled WebAssembly statevector kernel binaries.
 * Built by scripts/build-wasm.js via wabt. Zero runtime dependencies.
 */

export const WASM_BASE64 = Object.freeze({
  simd: "${outMap.simd}",
  simdThreads: "${outMap.simdThreads}",
  scalar: "${outMap.scalar}"
});

export function decodeBase64(b64) {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(b64, "base64"));
  }
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}
`;

  const outPath = path.join(ROOT, "src", "kernels", "wasm-bytes.js");
  fs.writeFileSync(outPath, outJs, "utf8");
  console.log("Wrote", outPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
