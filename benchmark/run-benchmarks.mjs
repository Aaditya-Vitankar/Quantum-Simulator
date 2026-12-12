/**
 * Unified Dual-Track Benchmark Orchestrator.
 * Runs:
 *   1. Node suite (SV, DM, Stress, Throughput) -> benchmark/results/node.ndjson
 *   2. Optional Qiskit Aer Python reference runner -> benchmark/results/aer.ndjson
 *   3. Optional Browser telemetry runner           -> benchmark/results/browser.ndjson
 *   4. Report + SVG chart aggregator               -> benchmark/reports/report.md
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function runStep(cmd, args, label) {
  console.log(`\n=== [${label}] ===`);
  const res = spawnSync(cmd, args, { cwd: ROOT, stdio: "inherit" });
  if (res.status !== 0) {
    console.warn(`[WARN] ${label} exited with code ${res.status}`);
  }
  return res.status === 0;
}

const args = new Set(process.argv.slice(2));
const skipBrowser = args.has("--no-browser");
const skipAer = args.has("--no-aer");
const pythonBin = process.env.AER_PYTHON || "C:\\Users\\Aaditya\\anaconda3\\envs\\qiskit_qcom\\python.exe";

runStep("node", ["benchmark/runners/node-runner.mjs"], "Node Dual-Track Benchmark Runner");

if (!skipAer && fs.existsSync(pythonBin)) {
  runStep(pythonBin, ["-u", "benchmark/runners/aer-runner.py"], "Qiskit Aer Reference Runner");
} else if (!skipAer) {
  console.log(`\n=== [Qiskit Aer skipped: ${pythonBin} not found (set AER_PYTHON)] ===`);
}

if (!skipBrowser) {
  runStep("node", ["benchmark/runners/browser-runner.mjs"], "Browser Telemetry Runner");
}

runStep("node", ["benchmark/reports/generate-report.mjs"], "Report & SVG Aggregator");
