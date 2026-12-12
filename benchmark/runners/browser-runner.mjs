/**
 * Cross-Browser Benchmark & Main-Thread Telemetry Runner (`BROW-01`).
 * Measures Chrome, Edge, and Firefox across COOP/COEP (wasm-threads + WebGPU)
 * and non-isolated fallback (wasm-simd), including Main-Thread Blocking Time (TBT).
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const RESULTS_DIR = path.join(ROOT, "benchmark/results");

function findBrowserBin(envVar, candidates) {
  if (process.env[envVar] && fs.existsSync(process.env[envVar])) return process.env[envVar];
  return candidates.find((p) => fs.existsSync(p)) || candidates[0];
}

const BROWSER_CANDIDATES = [
  { name: "Chrome", bin: findBrowserBin("CHROME_BIN", ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"]), kind: "chromium" },
  { name: "Edge", bin: findBrowserBin("EDGE_BIN", ["C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe", "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"]), kind: "chromium" },
  { name: "Firefox", bin: findBrowserBin("FIREFOX_BIN", ["C:\\Program Files\\Mozilla Firefox\\firefox.exe", "C:\\Program Files (x86)\\Mozilla Firefox\\firefox.exe", "/usr/bin/firefox"]), kind: "firefox" },
];

function buildBenchHtml(tag, isolated) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>Bench v2</title></head><body>
<script type="module">
import QuantumCircuit, { NoiseModel, depolarizingError, thermalRelaxationError, warmUpWasmAsync } from "/dist/quantum-simulator.js";

const out = { tag: ${JSON.stringify(tag)}, isolated: ${isolated}, userAgent: navigator.userAgent, metrics: {}, ok: false };

async function measureBlocking(fn) {
  let maxGap = 0;
  let last = performance.now();
  let active = true;
  const tick = () => {
    const now = performance.now();
    const gap = now - last;
    if (gap > maxGap) maxGap = gap;
    last = now;
    if (active) setTimeout(tick, 4);
  };
  setTimeout(tick, 4);
  const t0 = performance.now();
  await fn();
  const wallMs = performance.now() - t0;
  active = false;
  return { wallMs: Number(wallMs.toFixed(2)), maxMainThreadGapMs: Number(maxGap.toFixed(2)) };
}

(async () => {
  try {
    const tReady0 = performance.now();
    const caps = await QuantumCircuit.ready();
    await warmUpWasmAsync();
    out.metrics.coldStartupMs = Number((performance.now() - tReady0).toFixed(2));
    out.caps = caps;

    // 1. SV n=11 (wasm-simd)
    const c11 = new QuantumCircuit(11);
    for (let l = 0; l < 6; l++) {
      for (let q = 0; q < 11; q++) c11.addGate("ry", -1, q, { params: { theta: 0.4 } });
      for (let q = 0; q + 1 < 11; q += 2) c11.addGate("cx", -1, [q, q + 1]);
    }
    await c11.runAsync(null, { backend: "wasm-simd" });
    const t11 = await measureBlocking(() => c11.runAsync(null, { backend: "wasm-simd" }));
    out.metrics.sv11_simd = t11;
    c11.dispose();

    // 2. SV n=18 (auto -> wasm-threads if isolated else wasm-simd)
    const c18 = new QuantumCircuit(18);
    for (let l = 0; l < 4; l++) {
      for (let q = 0; q < 18; q++) c18.addGate("ry", -1, q, { params: { theta: 0.3 } });
      for (let q = 0; q + 1 < 18; q += 2) c18.addGate("cx", -1, [q, q + 1]);
    }
    await c18.runAsync(null, { backend: "auto" });
    const t18Async = await measureBlocking(() => c18.runAsync(null, { backend: "auto" }));
    out.metrics.sv18_async = { ...t18Async, backend: c18.stats.backend };
    c18.dispose();

    // 3. DM n=9 noisy ansatz (auto)
    const nm = new NoiseModel();
    nm.addAllQubitQuantumError(thermalRelaxationError(50e-6, 70e-6, 50e-9), ["ry", "rz"]);
    nm.addAllQubitQuantumError(depolarizingError(0.01, 2), ["cx"]);
    const dm9 = new QuantumCircuit(9);
    dm9.setEngineOptions({ method: "density_matrix", precision: "float64" });
    dm9.setNoiseModel(nm);
    for (let l = 0; l < 3; l++) {
      for (let q = 0; q < 9; q++) dm9.addGate("ry", -1, q, { params: { theta: 0.5 } });
      for (let q = 0; q + 1 < 9; q++) dm9.addGate("cx", -1, [q, q + 1]);
    }
    await dm9.runAsync();
    const tDm9 = await measureBlocking(() => dm9.runAsync());
    out.metrics.dm9_async = { ...tDm9, backend: dm9.stats.backend };
    dm9.dispose();

    // 4. WebGPU f32 SV n=18 + DM n=9 if available
    if (caps.webgpuAvailable) {
      try {
        const g18 = new QuantumCircuit(18);
        for (let l = 0; l < 4; l++) {
          for (let q = 0; q < 18; q++) g18.addGate("ry", -1, q, { params: { theta: 0.3 } });
          for (let q = 0; q + 1 < 18; q += 2) g18.addGate("cx", -1, [q, q + 1]);
        }
        await g18.runAsync(null, { backend: "webgpu", precision: "float32" });
        out.metrics.sv18_webgpu = await measureBlocking(() => g18.runAsync(null, { backend: "webgpu", precision: "float32" }));
        g18.dispose();
      } catch (e) { out.metrics.sv18_webgpu_err = e.message; }
    }

    out.ok = true;
  } catch (err) {
    out.error = err && err.stack ? err.stack : String(err);
  }
  await fetch("/report", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(out) });
})();
</script></body></html>`;
}

async function main() {
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  const waiters = new Map();
  const server = http.createServer((req, res) => {
    const urlPath = req.url.split("?")[0];
    if (req.method === "POST" && urlPath === "/report") {
      let body = "";
      req.on("data", (c) => (body += c));
      req.on("end", () => {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end("{}");
        try {
          const parsed = JSON.parse(body);
          const cb = waiters.get(parsed.tag);
          if (cb) { waiters.delete(parsed.tag); cb(parsed); }
        } catch { /* ignore */ }
      });
      return;
    }
    if (urlPath === "/coop.html" || urlPath === "/fallback.html") {
      const qs = new URL(req.url, "http://127.0.0.1").searchParams;
      const isolated = urlPath === "/coop.html";
      const headers = { "Content-Type": "text/html; charset=utf-8" };
      if (isolated) {
        headers["Cross-Origin-Opener-Policy"] = "same-origin";
        headers["Cross-Origin-Embedder-Policy"] = "require-corp";
      }
      res.writeHead(200, headers);
      res.end(buildBenchHtml(qs.get("tag") || "bench", isolated));
      return;
    }
    if (urlPath.startsWith("/dist/")) {
      const fp = path.join(ROOT, urlPath.slice(1));
      if (fs.existsSync(fp)) {
        res.writeHead(200, { "Content-Type": "application/javascript; charset=utf-8", "Cross-Origin-Resource-Policy": "same-origin" });
        fs.createReadStream(fp).pipe(res);
        return;
      }
    }
    res.writeHead(404); res.end();
  });

  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  const rows = [];

  for (const b of BROWSER_CANDIDATES) {
    if (!fs.existsSync(b.bin)) continue;
    for (const mode of ["coop", "fallback"]) {
      const tag = `${b.name}-${mode}`;
      const url = `http://127.0.0.1:${port}/${mode}.html?tag=${tag}`;
      const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), `qsim-b2-${tag}-`));
      const args = b.kind === "chromium"
        ? ["--headless=new", "--no-first-run", "--no-default-browser-check", `--user-data-dir=${profileDir}`, "--enable-unsafe-webgpu", url]
        : ["-headless", "-no-remote", "-profile", profileDir, "-url", url];

      let proc = null;
      try {
        proc = spawn(b.bin, args, { stdio: "ignore", windowsHide: true });
        const rep = await new Promise((resolve, reject) => {
          const t = setTimeout(() => { waiters.delete(tag); reject(new Error(`${tag} timeout`)); }, 25000);
          waiters.set(tag, (data) => { clearTimeout(t); resolve(data); });
        });
        rows.push(JSON.stringify({ caseId: "BROW-01", track: "browser", browser: b.name, mode, ...rep, status: rep.ok ? "PASS" : "FAIL" }));
        console.log(`Browser ${b.name} (${mode}): ok=${rep.ok}, sv18=${JSON.stringify(rep.metrics.sv18_async)}, dm9=${JSON.stringify(rep.metrics.dm9_async)}`);
      } catch (e) {
        rows.push(JSON.stringify({ caseId: "BROW-01", track: "browser", browser: b.name, mode, status: "ERROR", error: e.message }));
        console.log(`Browser ${b.name} (${mode}) skipped/error: ${e.message}`);
      } finally {
        try { if (proc) proc.kill("SIGKILL"); } catch { /* ignore */ }
        setTimeout(() => { try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ } }, 300);
      }
    }
  }

  server.close();
  fs.writeFileSync(path.join(RESULTS_DIR, "browser.ndjson"), rows.join("\n") + "\n");
}

main().catch((err) => { console.error(err); process.exit(1); });
