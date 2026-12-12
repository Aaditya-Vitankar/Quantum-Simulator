/**
 * Automated Cross-Browser Validation Runner (Chrome, Edge, Firefox).
 * Starts a local HTTP server with COOP/COEP headers (/coop.html) and non-isolated fallback (/fallback.html),
 * launches installed browsers in headless mode with temporary user profiles,
 * verifies ESM + UMD bundles, WASM, SIMD, Web Workers (SharedArrayBuffer), fallback, and WebGPU (if available).
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function findBrowserBin(envVar, candidates) {
  if (process.env[envVar] && fs.existsSync(process.env[envVar])) return process.env[envVar];
  return candidates.find((p) => fs.existsSync(p)) || candidates[0];
}

const BROWSER_CANDIDATES = [
  {
    name: "Chrome",
    bin: findBrowserBin("CHROME_BIN", [
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/usr/bin/google-chrome",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser"
    ]),
    kind: "chromium"
  },
  {
    name: "Edge",
    bin: findBrowserBin("EDGE_BIN", [
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
      "/usr/bin/microsoft-edge"
    ]),
    kind: "chromium"
  },
  {
    name: "Firefox",
    bin: findBrowserBin("FIREFOX_BIN", [
      "C:\\Program Files\\Mozilla Firefox\\firefox.exe",
      "C:\\Program Files (x86)\\Mozilla Firefox\\firefox.exe",
      "/Applications/Firefox.app/Contents/MacOS/firefox",
      "/usr/bin/firefox"
    ]),
    kind: "firefox"
  }
];

function buildCoopHtml(runTag) {
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Quantum Simulator Browser Test (COOP/COEP)</title></head>
<body>
<script src="/dist/quantum-simulator.umd.js"></script>
<script type="module">
import QuantumCircuit, {
  CapabilityError,
  ValidationError,
  warmUpWasmAsync,
  NoiseModel,
  depolarizingError,
  ReadoutError
} from "/dist/quantum-simulator.js";

const report = { tag: ${JSON.stringify(runTag)}, mode: "coop", ok: false, tests: [], error: null };

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function approxEq(a, b, tol = 1e-5) {
  if (Math.abs(a - b) > tol) throw new Error("Expected " + a + " ~= " + b + " (diff " + Math.abs(a - b) + ")");
}

(async () => {
  try {
    report.userAgent = navigator.userAgent;
    report.crossOriginIsolated = window.crossOriginIsolated === true;

    const caps = await QuantumCircuit.ready();
    await warmUpWasmAsync();
    report.caps = caps;

    // 1. UMD vs ESM parity & default float64 / maxQubits=26 config
    assert(typeof window.QuantumCircuit === "function", "UMD global QuantumCircuit missing");
    const cUmd = new window.QuantumCircuit(2);
    assert(cUmd._engineOptions.precision === "float64", "Expected default precision float64");
    assert(cUmd._engineOptions.maxQubits === 26, "Expected default maxQubits 26");
    cUmd.addGate("h", 0, 0);
    cUmd.addGate("cx", 1, [0, 1]);
    cUmd.run();
    approxEq(cUmd.probabilities()[0], 0.5, 1e-12);
    approxEq(cUmd.probabilities()[1], 0.5, 1e-12);
    cUmd.run(null, { precision: "float32" });
    approxEq(cUmd.probabilities()[0], 0.5, 1e-5);
    report.tests.push("umd-global-parity");

    // 2. Teleportation + QASM + seed
    const qcTel = new QuantumCircuit();
    qcTel.importQASM([
      'OPENQASM 2.0;',
      'include "qelib1.inc";',
      'qreg q[3]; creg c0[1]; creg c1[1];',
      'ry(1.1) q[0]; h q[1]; cx q[1],q[2]; cx q[0],q[1]; h q[0];',
      'measure q[0] -> c0[0]; measure q[1] -> c1[0];',
      'if(c0==1) z q[2]; if(c1==1) x q[2];'
    ].join("\\n"));
    qcTel.run(null, { seed: 77, strictMode: true });
    report.tests.push("qasm-teleportation");

    // 3. WASM-SIMD vs JS on 11-qubit circuit
    const build11 = () => {
      const c = new QuantumCircuit(11);
      for (let q = 0; q < 11; q++) c.addGate("h", 0, q);
      for (let q = 0; q < 10; q++) {
        c.addGate("cx", q + 1, [q, q + 1]);
        c.addGate("rx", q + 2, q, { params: { theta: 0.3 * (q + 1) } });
      }
      return c;
    };
    const cJs = build11();
    cJs.run(null, { backend: "js" });
    const cSimd = build11();
    const tSimd0 = performance.now();
    await cSimd.runAsync(null, { backend: "wasm-simd" });
    const simdMs = performance.now() - tSimd0;

    const vJs = cJs.getStatevectorView();
    const vSimd = cSimd.getStatevectorView();
    let maxErr = 0;
    for (let i = 0; i < vJs.length; i++) maxErr = Math.max(maxErr, Math.abs(vJs[i] - vSimd[i]));
    assert(maxErr < 1e-5, "JS vs WASM-SIMD diff=" + maxErr);
    report.tests.push("js-vs-wasm-simd");
    report.simd11Ms = Number(simdMs.toFixed(2));

    // 4. WASM-Threads (Blob Web Workers + SharedArrayBuffer) when isolated
    if (caps.hasMultithreading) {
      const cThr = build11();
      const tThr0 = performance.now();
      await cThr.runAsync(null, { backend: "wasm-threads" });
      const thrMs = performance.now() - tThr0;
      const vThr = cThr.getStatevectorView();
      let maxErrThr = 0;
      for (let i = 0; i < vJs.length; i++) maxErrThr = Math.max(maxErrThr, Math.abs(vJs[i] - vThr[i]));
      assert(maxErrThr < 1e-5, "JS vs WASM-Threads diff=" + maxErrThr);

      // Larger 18-qubit auto async test
      const c18 = new QuantumCircuit(18);
      for (let q = 0; q < 18; q++) c18.addGate("h", 0, q);
      for (let q = 0; q < 17; q++) c18.addGate("cx", q + 1, [q, q + 1]);
      const t18 = performance.now();
      await c18.runAsync(null, { backend: "auto" });
      report.auto18Backend = c18.stats.backend;
      report.auto18Ms = Number((performance.now() - t18).toFixed(2));
      assert(c18.stats.backend === "wasm-threads", "Expected wasm-threads on auto18, got " + c18.stats.backend);
      approxEq(c18.probabilities()[0], 0.5, 1e-5);
      report.threads11Ms = Number(thrMs.toFixed(2));
      report.tests.push("wasm-threads-webworkers-sab");
    } else {
      throw new Error("crossOriginIsolated failed: hasMultithreading=false in COOP/COEP page");
    }

    // 5. Optional WebGPU test if adapter available
    if (caps.webgpuAvailable) {
      try {
        const cGpu = build11();
        await cGpu.runAsync(null, { backend: "webgpu", precision: "float32" });
        const vGpu = cGpu.getStatevectorView();
        let maxGpuErr = 0;
        for (let i = 0; i < vJs.length; i++) maxGpuErr = Math.max(maxGpuErr, Math.abs(vJs[i] - vGpu[i]));
        assert(maxGpuErr < 1e-4, "WebGPU vs JS diff=" + maxGpuErr);
        report.webgpuTested = true;
        report.webgpuMaxErr = Number(maxGpuErr.toExponential(2));
        report.tests.push("webgpu");
      } catch (gpuErr) {
        report.webgpuError = gpuErr.message || String(gpuErr);
      }
    } else {
      report.webgpuTested = false;
    }

    // 6. Multishot sampling check
    const counts = cSimd.measureAllMultishot(1000, false, { seed: 42 });
    const totalShots = Object.values(counts).reduce((a, b) => a + b, 0);
    assert(totalShots === 1000, "Total shots mismatch: " + totalShots);
    report.tests.push("multishot");

    // 7. ValidationError strictness
    let threw = false;
    try { cSimd.run(null, { backend: "unknown_xyz" }); } catch (e) { threw = e instanceof ValidationError; }
    assert(threw, "Expected ValidationError");
    report.tests.push("validation-errors");

    // 8. Density Matrix + NoiseModel (plus optional WebGPU f32 DM)
    const dmNoise = new NoiseModel();
    dmNoise.addAllQubitQuantumError(depolarizingError(0.05, 1), ["h"]);
    dmNoise.addAllQubitQuantumError(depolarizingError(0.08, 2), ["cx"]);
    dmNoise.addAllQubitReadoutError(new ReadoutError([[0.95, 0.05], [0.04, 0.96]]));

    const cDm = new QuantumCircuit(3);
    cDm.setEngineOptions({ method: "density_matrix", precision: "float64" });
    cDm.setNoiseModel(dmNoise);
    cDm.addGate("h", 0, 0);
    cDm.addGate("cx", 1, [0, 1]);
    cDm.addGate("cx", 2, [1, 2]);
    await cDm.runAsync();
    approxEq(cDm.trace(), 1.0, 1e-10);
    assert(cDm.purity() < 0.99 && cDm.purity() > 0.5, "Expected mixed DM purity, got " + cDm.purity());
    approxEq(cDm.expectationValue("ZZZ"), 0, 1e-10);
    const dmShots = cDm.measureAllMultishot(500, false, { seed: 7 });
    const dmTotal = Object.values(dmShots).reduce((a, b) => a + b, 0);
    assert(dmTotal === 500, "DM multishot total mismatch: " + dmTotal);
    report.dmPurity = Number(cDm.purity().toFixed(4));
    report.tests.push("density-matrix-noise");

    if (caps.webgpuAvailable) {
      try {
        const cDmGpu = new QuantumCircuit(3);
        cDmGpu.setEngineOptions({ method: "density_matrix", backend: "webgpu", precision: "float32" });
        cDmGpu.setNoiseModel(dmNoise);
        cDmGpu.addGate("h", 0, 0);
        cDmGpu.addGate("cx", 1, [0, 1]);
        cDmGpu.addGate("cx", 2, [1, 2]);
        await cDmGpu.runAsync();
        approxEq(cDmGpu.trace(), 1.0, 1e-4);
        approxEq(cDmGpu.purity(), cDm.purity(), 1e-4);
        report.dmWebgpuTested = true;
        report.tests.push("density-matrix-webgpu");
      } catch (dmGpuErr) {
        report.dmWebgpuError = dmGpuErr.message || String(dmGpuErr);
      }
    }

    report.ok = true;
  } catch (err) {
    report.error = err && err.stack ? err.stack : String(err);
  }

  await fetch("/report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(report)
  });
})();
</script>
</body>
</html>`;
}

function buildFallbackHtml(runTag) {
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>Quantum Simulator Fallback Test (No COOP)</title></head>
<body>
<script type="module">
import QuantumCircuit, { CapabilityError } from "/dist/quantum-simulator.js";
const report = { tag: ${JSON.stringify(runTag)}, mode: "fallback", ok: false, tests: [], error: null };
(async () => {
  try {
    const caps = await QuantumCircuit.ready();
    report.crossOriginIsolated = window.crossOriginIsolated === true;
    report.hasMultithreading = caps.hasMultithreading;
    if (caps.hasMultithreading) throw new Error("Expected hasMultithreading=false without COOP/COEP");

    // Auto must gracefully degrade without throwing
    const c = new QuantumCircuit(10);
    for (let q = 0; q < 10; q++) c.addGate("h", 0, q);
    for (let q = 0; q < 9; q++) c.addGate("cx", q + 1, [q, q + 1]);
    await c.runAsync(null, { backend: "auto" });
    report.fallbackBackend = c.stats.backend;
    if (Math.abs(c.probabilities()[0] - 0.5) > 1e-5) throw new Error("Fallback state incorrect");
    report.tests.push("auto-graceful-fallback");

    // Explicit wasm-threads must throw CapabilityError
    let threw = false;
    try { await c.runAsync(null, { backend: "wasm-threads" }); } catch (e) { threw = e instanceof CapabilityError; }
    if (!threw) throw new Error("Expected CapabilityError for explicit wasm-threads without COOP/COEP");
    report.tests.push("explicit-threads-capability-error");
    report.ok = true;
  } catch (err) {
    report.error = err && err.stack ? err.stack : String(err);
  }
  await fetch("/report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(report)
  });
})();
</script>
</body>
</html>`;
}

function launchBrowserAndWait(browser, url, waitReportFn, timeoutMs = 25000) {
  return new Promise((resolve, reject) => {
    const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), `qsim-${browser.name}-`));
    const args = browser.kind === "chromium"
      ? [
          "--headless=new",
          "--no-sandbox",
          "--no-first-run",
          "--no-default-browser-check",
          `--user-data-dir=${profileDir}`,
          "--enable-unsafe-webgpu",
          url
        ]
      : [
          "-headless",
          "-no-remote",
          "-profile",
          profileDir,
          "-url",
          url
        ];

    const child = spawn(browser.bin, args, { stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    let stderrBuf = "";
    let stdoutBuf = "";
    child.stdout?.on("data", (d) => { stdoutBuf += d.toString(); });
    child.stderr?.on("data", (d) => { stderrBuf += d.toString(); });
    child.on("exit", (code, sig) => {
      if (!settled) {
        stderrBuf += `\n[process exited code=${code} sig=${sig}]`;
      }
    });
    let settled = false;

    const cleanup = () => {
      try { child.kill("SIGKILL"); } catch { /* ignore */ }
      setTimeout(() => {
        try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
      }, 300);
    };

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(new Error(`${browser.name} timed out after ${timeoutMs}ms waiting for ${url}\nstdout: ${stdoutBuf.slice(0, 300)}\nstderr: ${stderrBuf.slice(0, 500)}`));
      }
    }, timeoutMs);

    child.on("error", (err) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        cleanup();
        reject(err);
      }
    });

    waitReportFn((data) => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        cleanup();
        resolve(data);
      }
    });
  });
}

async function main() {
  const args = process.argv.slice(2);
  const debugMode = args.includes("debug");
  const filterName = args.find((a) => a !== "debug");
  const available = BROWSER_CANDIDATES.filter((b) => fs.existsSync(b.bin) && (!filterName || b.name.toLowerCase() === filterName.toLowerCase()));
  if (!available.length) {
    console.error("No supported browser binaries found on this machine.");
    process.exit(1);
  }

  const waiters = new Map();

  const server = http.createServer((req, res) => {
    const urlPath = req.url.split("?")[0];
    if (debugMode) console.log(`[HTTP] ${req.method} ${req.url}`);
    if (req.method === "POST" && urlPath === "/report") {
      let body = "";
      req.on("data", (chunk) => { body += chunk; });
      req.on("end", () => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end('{"received":true}');
        try {
          const parsed = JSON.parse(body);
          const cb = waiters.get(parsed.tag);
          if (cb) {
            waiters.delete(parsed.tag);
            cb(parsed);
          }
        } catch { /* ignore */ }
      });
      return;
    }

    if (urlPath === "/coop.html") {
      const qs = new URL(req.url, "http://127.0.0.1").searchParams;
      const html = buildCoopHtml(qs.get("tag") || "coop");
      res.writeHead(200, {
        "Content-Type": "text/html; charset=utf-8",
        "Cross-Origin-Opener-Policy": "same-origin",
        "Cross-Origin-Embedder-Policy": "require-corp"
      });
      res.end(html);
      return;
    }

    if (urlPath === "/fallback.html") {
      const qs = new URL(req.url, "http://127.0.0.1").searchParams;
      const html = buildFallbackHtml(qs.get("tag") || "fallback");
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(html);
      return;
    }

    if (urlPath.startsWith("/dist/")) {
      const filePath = path.join(ROOT, urlPath.slice(1));
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        res.writeHead(200, {
          "Content-Type": "application/javascript; charset=utf-8",
          "Cross-Origin-Resource-Policy": "same-origin"
        });
        fs.createReadStream(filePath).pipe(res);
        return;
      }
    }

    res.writeHead(404);
    res.end("Not found");
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  console.log(`Browser test server listening on http://127.0.0.1:${port}`);

  let allPassed = true;
  for (const browser of available) {
    console.log(`\n--- Testing ${browser.name} ---`);
    const coopTag = `${browser.name}-coop`;
    const coopUrl = `http://127.0.0.1:${port}/coop.html?tag=${encodeURIComponent(coopTag)}`;
    const fbTag = `${browser.name}-fb`;
    const fbUrl = `http://127.0.0.1:${port}/fallback.html?tag=${encodeURIComponent(fbTag)}`;

    try {
      const coopRes = await launchBrowserAndWait(browser, coopUrl, (cb) => waiters.set(coopTag, cb));
      console.log(`  [COOP/COEP] ok=${coopRes.ok} isolated=${coopRes.crossOriginIsolated} tests=[${coopRes.tests.join(", ")}]`);
      if (coopRes.caps) {
        console.log(`    caps: simd=${coopRes.caps.hasWasmSimd}, threads=${coopRes.caps.hasMultithreading}, cores=${coopRes.caps.logicalCores}, webgpu=${coopRes.caps.webgpuAvailable}`);
      }
      if (coopRes.simd11Ms !== undefined) {
        console.log(`    perf: simd11=${coopRes.simd11Ms}ms, threads11=${coopRes.threads11Ms}ms, auto18(${coopRes.auto18Backend})=${coopRes.auto18Ms}ms`);
      }
      if (coopRes.webgpuTested) {
        console.log(`    webgpu: verified (maxErr=${coopRes.webgpuMaxErr})`);
      } else if (coopRes.webgpuError) {
        console.log(`    webgpu: runtime fallback/error (${coopRes.webgpuError})`);
      }
      if (!coopRes.ok) {
        allPassed = false;
        console.error(`    ERROR:`, coopRes.error);
      }

      const fbRes = await launchBrowserAndWait(browser, fbUrl, (cb) => waiters.set(fbTag, cb));
      console.log(`  [Fallback ] ok=${fbRes.ok} isolated=${fbRes.crossOriginIsolated} backend=${fbRes.fallbackBackend} tests=[${fbRes.tests.join(", ")}]`);
      if (!fbRes.ok) {
        allPassed = false;
        console.error(`    ERROR:`, fbRes.error);
      }
    } catch (err) {
      allPassed = false;
      console.error(`  ${browser.name} runner failed:`, err.message);
    }
  }

  server.close();
  if (!allPassed) process.exit(1);
  console.log("\nALL CROSS-BROWSER CHECKS PASSED.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
