"use strict";

let mod;
try {
  mod = require("./index.js");
} catch (err) {
  if (err && (err.code === "ERR_REQUIRE_ESM" || err.code === "MODULE_NOT_FOUND")) {
    mod = require("../dist/quantum-simulator.umd.cjs");
  } else {
    throw err;
  }
}

const QuantumCircuit = mod.default || mod.QuantumCircuit || mod;

for (const key of Object.keys(mod)) {
  if (key !== "default" && !(key in QuantumCircuit)) {
    QuantumCircuit[key] = mod[key];
  }
}
QuantumCircuit.default = QuantumCircuit;

module.exports = QuantumCircuit;
