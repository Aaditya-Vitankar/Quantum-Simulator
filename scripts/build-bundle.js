/**
 * Zero-dependency browser & CJS bundle generator.
 * Traverses the static ESM dependency graph starting at `src/index.js`, transforms
 * modules into scope-isolated factory functions, and emits:
 *   - dist/quantum-simulator.js (ESM bundle)
 *   - dist/quantum-simulator.umd.js (UMD / browser global + CommonJS + AMD bundle)
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SRC_DIR = path.join(ROOT, "src");
const DIST_DIR = path.join(ROOT, "dist");

function collectModules(entryPath) {
  const visited = new Set();
  const ordered = [];

  function visit(absPath) {
    const norm = path.resolve(absPath);
    if (visited.has(norm)) return;
    visited.add(norm);

    const src = fs.readFileSync(norm, "utf8");
    const importRegex = /^(?:import|export)\s+(?:[\s\S]*?from\s+)?["'](\.[^"']+)["']\s*;/gm;
    let m;
    while ((m = importRegex.exec(src)) !== null) {
      const target = path.resolve(path.dirname(norm), m[1]);
      visit(target);
    }
    ordered.push(norm);
  }

  visit(entryPath);
  return ordered;
}

function transformModuleToFactory(absPath, allModulesSet) {
  const relId = path.relative(SRC_DIR, absPath).replace(/\\/g, "/");
  let code = fs.readFileSync(absPath, "utf8");

  const resolveDep = (spec) => {
    const resolved = path.resolve(path.dirname(absPath), spec);
    if (!allModulesSet.has(resolved)) {
      throw new Error(`Unresolved local module ${spec} from ${relId}`);
    }
    return path.relative(SRC_DIR, resolved).replace(/\\/g, "/");
  };

  // Transform top-level static imports (at column 0)
  code = code.replace(
    /^import\s+\*\s+as\s+([A-Za-z_$][\w$]*)\s+from\s+["']([^"']+)["']\s*;/gm,
    (_, ns, spec) => `const ${ns} = __req(${JSON.stringify(resolveDep(spec))});`
  );

  code = code.replace(
    /^import\s+([A-Za-z_$][\w$]*)\s*,\s*\{([\s\S]*?)\}\s+from\s+["']([^"']+)["']\s*;/gm,
    (_, defName, named, spec) => {
      const id = JSON.stringify(resolveDep(spec));
      const cleanNamed = named.replace(/\s+as\s+/g, ": ");
      return `const ${defName} = __req(${id}).default; const {${cleanNamed}} = __req(${id});`;
    }
  );

  code = code.replace(
    /^import\s+\{([\s\S]*?)\}\s+from\s+["']([^"']+)["']\s*;/gm,
    (_, named, spec) => {
      const cleanNamed = named.replace(/\s+as\s+/g, ": ");
      return `const {${cleanNamed}} = __req(${JSON.stringify(resolveDep(spec))});`;
    }
  );

  code = code.replace(
    /^import\s+([A-Za-z_$][\w$]*)\s+from\s+["']([^"']+)["']\s*;/gm,
    (_, defName, spec) => `const ${defName} = __req(${JSON.stringify(resolveDep(spec))}).default;`
  );

  // Transform exports at column 0
  code = code.replace(
    /^export\s+\*\s+from\s+["']([^"']+)["']\s*;/gm,
    (_, spec) => `Object.assign(exports, __req(${JSON.stringify(resolveDep(spec))}));`
  );

  const postExports = [];

  code = code.replace(
    /^export\s+async\s+function\s+([A-Za-z_$][\w$]*)/gm,
    (_, name) => {
      postExports.push(`exports.${name} = ${name};`);
      return `async function ${name}`;
    }
  );

  code = code.replace(
    /^export\s+function\s+([A-Za-z_$][\w$]*)/gm,
    (_, name) => {
      postExports.push(`exports.${name} = ${name};`);
      return `function ${name}`;
    }
  );

  code = code.replace(
    /^export\s+class\s+([A-Za-z_$][\w$]*)/gm,
    (_, name) => {
      postExports.push(`exports.${name} = ${name};`);
      return `class ${name}`;
    }
  );

  code = code.replace(
    /^export\s+(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/gm,
    (_, name) => {
      postExports.push(`exports.${name} = ${name};`);
      return `const ${name} =`;
    }
  );

  code = code.replace(
    /^export\s+\{([\s\S]*?)\}\s*;/gm,
    (_, list) => {
      const items = list.split(",").map((s) => s.trim()).filter(Boolean);
      return items.map((item) => {
        const asMatch = /^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/.exec(item);
        if (asMatch) return `exports.${asMatch[2]} = ${asMatch[1]};`;
        return `exports.${item} = ${item};`;
      }).join("\n");
    }
  );

  code = code.replace(
    /^export\s+default\s+/gm,
    () => `exports.default = `
  );

  if (postExports.length) {
    code += `\n${postExports.join("\n")}\n`;
  }

  return `${JSON.stringify(relId)}: function(exports, __req) {\n${code}\n}`;
}

function buildCoreRuntime(modules) {
  const modSet = new Set(modules);
  const factories = modules.map((m) => transformModuleToFactory(m, modSet));
  return `
const __factories = {
${factories.join(",\n")}
};
const __cache = Object.create(null);
function __req(id) {
  if (__cache[id]) return __cache[id];
  const fn = __factories[id];
  if (!fn) throw new Error("Unknown bundled module: " + id);
  const exp = {};
  __cache[id] = exp;
  fn(exp, __req);
  return exp;
}
const __entry = __req("index.js");
`;
}

function main() {
  fs.mkdirSync(DIST_DIR, { recursive: true });
  const entry = path.join(SRC_DIR, "index.js");
  const modules = collectModules(entry);
  const core = buildCoreRuntime(modules);

  // Check exported names from index + errors so ESM bundle exposes explicit static named exports
  const esmBundle = `/**
 * Quantum Statevector & Density Matrix Simulator — Browser/Node ESM Bundle
 * Zero runtime dependencies. Built automatically by scripts/build-bundle.js.
 */
${core}
export const QuantumCircuit = __entry.QuantumCircuit;
export const NoiseModel = __entry.NoiseModel;
export const QuantumError = __entry.QuantumError;
export const ReadoutError = __entry.ReadoutError;
export const pauliError = __entry.pauliError;
export const depolarizingError = __entry.depolarizingError;
export const bitFlipError = __entry.bitFlipError;
export const phaseFlipError = __entry.phaseFlipError;
export const bitPhaseFlipError = __entry.bitPhaseFlipError;
export const amplitudeDampingError = __entry.amplitudeDampingError;
export const phaseDampingError = __entry.phaseDampingError;
export const thermalRelaxationError = __entry.thermalRelaxationError;
export const resetError = __entry.resetError;
export const coherentUnitaryError = __entry.coherentUnitaryError;
export const detectCapabilities = __entry.detectCapabilities;
export const refineHostCapabilitiesAsync = __entry.refineHostCapabilitiesAsync;
export const estimateStatevectorMemory = __entry.estimateStatevectorMemory;
export const estimateDensityMatrixMemory = __entry.estimateDensityMatrixMemory;
export const StateBuffer = __entry.StateBuffer;
export const warmUpWasmAsync = __entry.warmUpWasmAsync;
export const errors = __entry.errors;
export const QuantumSimulatorError = __entry.QuantumSimulatorError;
export const ValidationError = __entry.ValidationError;
export const UnsupportedOperationError = __entry.UnsupportedOperationError;
export const MemoryLimitError = __entry.MemoryLimitError;
export const NumericalValidationError = __entry.NumericalValidationError;
export const ExecutionTimeoutError = __entry.ExecutionTimeoutError;
export const CapabilityError = __entry.CapabilityError;
export default QuantumCircuit;
`;

  const umdBundle = `/**
 * Quantum Statevector & Density Matrix Simulator — Universal UMD Bundle (Browser global / AMD / CommonJS)
 * Zero runtime dependencies. Exposes global \`QuantumCircuit\` cleanly across browsers, workers, AMD, and CommonJS.
 */
(function(root, factory) {
  if (typeof define === "function" && define.amd) {
    define([], factory);
  } else if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.QuantumCircuit = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : (typeof self !== "undefined" ? self : this), function() {
${core}
  const QC = __entry.default || __entry.QuantumCircuit;
  for (const key of Object.keys(__entry)) {
    if (key !== "default" && !(key in QC)) {
      QC[key] = __entry[key];
    }
  }
  QC.default = QC;
  return QC;
});
`;

  const esmPath = path.join(DIST_DIR, "quantum-simulator.js");
  const umdPath = path.join(DIST_DIR, "quantum-simulator.umd.js");
  const umdCjsPath = path.join(DIST_DIR, "quantum-simulator.umd.cjs");
  fs.writeFileSync(esmPath, esmBundle, "utf8");
  fs.writeFileSync(umdPath, umdBundle, "utf8");
  fs.writeFileSync(umdCjsPath, umdBundle, "utf8");

  console.log(`Bundled ${modules.length} modules:`);
  console.log(`  - ${esmPath} (${(Buffer.byteLength(esmBundle) / 1024).toFixed(1)} KiB)`);
  console.log(`  - ${umdPath} (${(Buffer.byteLength(umdBundle) / 1024).toFixed(1)} KiB)`);
  console.log(`  - ${umdCjsPath} (${(Buffer.byteLength(umdBundle) / 1024).toFixed(1)} KiB)`);
}

main();
