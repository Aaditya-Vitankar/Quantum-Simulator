/**
 * Deterministic Circuit & Noise Descriptor Generator for Dual-Track Benchmarks.
 * Uses Mulberry32 PRNG and emits canonical JSON descriptors consumed identically
 * by both our simulators (Node/Browser) and Qiskit Aer (Python) without transpiler skew.
 */

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Compute SupermarQ-aligned structural characterization vector for a gate list.
 */
export function computeSupermarqFeatures(numQubits, gates) {
  const twoQGates = gates.filter((g) => g.wires.length >= 2 && g.name !== "measure" && g.name !== "reset");
  const measGates = gates.filter((g) => g.name === "measure");
  const edgeSet = new Set();
  for (const g of twoQGates) {
    for (let i = 0; i < g.wires.length; i++) {
      for (let j = i + 1; j < g.wires.length; j++) {
        const a = Math.min(g.wires[i], g.wires[j]);
        const b = Math.max(g.wires[i], g.wires[j]);
        edgeSet.add(`${a}-${b}`);
      }
    }
  }
  const maxEdges = numQubits > 1 ? (numQubits * (numQubits - 1)) / 2 : 1;
  return {
    gateCount: gates.length,
    twoQRatio: gates.length ? Number((twoQGates.length / gates.length).toFixed(4)) : 0,
    communicationRatio: Number((edgeSet.size / maxEdges).toFixed(4)),
    measurementRatio: gates.length ? Number((measGates.length / gates.length).toFixed(4)) : 0
  };
}

export function buildBrickwallAnsatz(numQubits, layers = 8, seed = 0x1001) {
  const rand = mulberry32(seed ^ (numQubits << 8) ^ layers);
  const gates = [];
  for (let l = 0; l < layers; l++) {
    for (let q = 0; q < numQubits; q++) {
      gates.push({ name: "ry", wires: [q], params: { theta: Number((0.2 + rand() * 2.5).toFixed(6)) } });
      gates.push({ name: "rz", wires: [q], params: { phi: Number((0.1 + rand() * 2.5).toFixed(6)) } });
    }
    for (let q = l & 1; q + 1 < numQubits; q += 2) {
      gates.push({ name: "cx", wires: [q, q + 1] });
    }
    if (layers <= 4 && numQubits >= 3) {
      for (let q = (l + 1) & 1; q + 1 < numQubits; q += 2) {
        gates.push({ name: "cx", wires: [q, q + 1] });
      }
    }
  }
  return { name: "brickwall_ansatz", numQubits, gates, supermarq: computeSupermarqFeatures(numQubits, gates) };
}

export function buildRandomizedCircuit(numQubits, numGates, seed = 0x5EED0000) {
  const rand = mulberry32((seed ^ (numQubits << 12) ^ numGates) >>> 0);
  const g1 = ["h", "x", "y", "z", "s", "t", "rx", "ry", "rz"];
  const gates = [];
  for (let i = 0; i < numGates; i++) {
    if (numQubits >= 2 && rand() < 0.30) {
      const a = Math.floor(rand() * numQubits);
      let b = Math.floor(rand() * (numQubits - 1));
      if (b >= a) b++;
      gates.push({ name: rand() < 0.7 ? "cx" : "cz", wires: [a, b] });
    } else {
      const g = g1[Math.floor(rand() * g1.length)];
      const q = Math.floor(rand() * numQubits);
      const angle = Number((0.15 + rand() * Math.PI).toFixed(6));
      if (g === "rx" || g === "ry") gates.push({ name: g, wires: [q], params: { theta: angle } });
      else if (g === "rz") gates.push({ name: g, wires: [q], params: { phi: angle } });
      else gates.push({ name: g, wires: [q] });
    }
  }
  return { name: "random_native", numQubits, gates, supermarq: computeSupermarqFeatures(numQubits, gates) };
}

export function buildProductCircuit(numQubits, layers = 6, seed = 0x2002) {
  const rand = mulberry32(seed ^ numQubits);
  const gates = [];
  for (let l = 0; l < layers; l++) {
    for (let q = 0; q < numQubits; q++) {
      gates.push({ name: "ry", wires: [q], params: { theta: Number((0.3 + rand() * 1.9).toFixed(6)) } });
      gates.push({ name: "rz", wires: [q], params: { phi: Number((0.2 + rand() * 1.9).toFixed(6)) } });
    }
  }
  return { name: "product", numQubits, gates, supermarq: computeSupermarqFeatures(numQubits, gates) };
}

export function buildGHZ(numQubits) {
  const gates = [{ name: "h", wires: [0] }];
  for (let i = 0; i + 1 < numQubits; i++) gates.push({ name: "cx", wires: [i, i + 1] });
  return { name: "ghz", numQubits, gates, supermarq: computeSupermarqFeatures(numQubits, gates) };
}

export function buildWState(numQubits) {
  const gates = [{ name: "x", wires: [numQubits - 1] }];
  for (let k = numQubits - 1; k >= 1; k--) {
    const theta = 2 * Math.acos(Math.sqrt(1 / (k + 1)));
    // Controlled-RY(theta) decomposed cleanly into ry(theta/2), cx, ry(-theta/2), cx
    gates.push({ name: "ry", wires: [k - 1], params: { theta: Number((theta * 0.5).toFixed(8)) } });
    gates.push({ name: "cx", wires: [k, k - 1] });
    gates.push({ name: "ry", wires: [k - 1], params: { theta: Number((-theta * 0.5).toFixed(8)) } });
    gates.push({ name: "cx", wires: [k, k - 1] });
    gates.push({ name: "cx", wires: [k - 1, k] });
  }
  return { name: "wstate", numQubits, gates, supermarq: computeSupermarqFeatures(numQubits, gates) };
}

export function buildQFT(numQubits) {
  const gates = [];
  for (let j = 0; j < numQubits; j++) {
    gates.push({ name: "h", wires: [j] });
    for (let k = j + 1; k < numQubits; k++) {
      gates.push({ name: "cu1", wires: [k, j], params: { lambda: Number((Math.PI / (1 << (k - j))).toFixed(10)) } });
    }
  }
  for (let i = 0; i < (numQubits >> 1); i++) {
    gates.push({ name: "swap", wires: [i, numQubits - 1 - i] });
  }
  return { name: "qft", numQubits, gates, supermarq: computeSupermarqFeatures(numQubits, gates) };
}

export function buildGrover(numQubits, iterations = 2) {
  const gates = [];
  for (let q = 0; q < numQubits; q++) gates.push({ name: "h", wires: [q] });
  for (let it = 0; it < iterations; it++) {
    // Phase oracle on |11..1> using H + MCX + H
    gates.push({ name: "h", wires: [numQubits - 1] });
    if (numQubits >= 2) {
      const wires = Array.from({ length: numQubits }, (_, i) => i);
      gates.push({ name: "mcx", wires });
    } else {
      gates.push({ name: "x", wires: [0] });
    }
    gates.push({ name: "h", wires: [numQubits - 1] });
    // Diffusion
    for (let q = 0; q < numQubits; q++) { gates.push({ name: "h", wires: [q] }); gates.push({ name: "x", wires: [q] }); }
    gates.push({ name: "h", wires: [numQubits - 1] });
    if (numQubits >= 2) {
      const wires = Array.from({ length: numQubits }, (_, i) => i);
      gates.push({ name: "mcx", wires });
    } else {
      gates.push({ name: "x", wires: [0] });
    }
    gates.push({ name: "h", wires: [numQubits - 1] });
    for (let q = 0; q < numQubits; q++) { gates.push({ name: "x", wires: [q] }); gates.push({ name: "h", wires: [q] }); }
  }
  return { name: "grover", numQubits, gates, supermarq: computeSupermarqFeatures(numQubits, gates) };
}

export function buildQAOA(numQubits, pLayers = 2, seed = 0x3003) {
  const rand = mulberry32(seed ^ numQubits);
  const gates = [];
  for (let q = 0; q < numQubits; q++) gates.push({ name: "h", wires: [q] });
  // Deterministic 3-regular-like sparse graph edges (ring + chord)
  const edges = [];
  for (let q = 0; q < numQubits; q++) edges.push([q, (q + 1) % numQubits]);
  for (let q = 0; q + 2 < numQubits; q += 2) edges.push([q, (q + (numQubits >> 1)) % numQubits]);
  for (let p = 0; p < pLayers; p++) {
    const gamma = Number((0.4 + 0.3 * p + rand() * 0.2).toFixed(6));
    const beta = Number((0.3 + 0.2 * p + rand() * 0.2).toFixed(6));
    for (const [u, v] of edges) {
      if (u === v) continue;
      gates.push({ name: "cx", wires: [u, v] });
      gates.push({ name: "rz", wires: [v], params: { phi: gamma } });
      gates.push({ name: "cx", wires: [u, v] });
    }
    for (let q = 0; q < numQubits; q++) {
      gates.push({ name: "rx", wires: [q], params: { theta: 2 * beta } });
    }
  }
  return { name: "qaoa", numQubits, gates, supermarq: computeSupermarqFeatures(numQubits, gates) };
}

export function buildEchoCircuit(numQubits, halfDepth = 50, seed = 0x4004) {
  const fwd = buildRandomizedCircuit(numQubits, halfDepth, seed).gates;
  const rev = [];
  for (let i = fwd.length - 1; i >= 0; i--) {
    const g = fwd[i];
    if (g.name === "s") rev.push({ name: "sdg", wires: g.wires });
    else if (g.name === "t") rev.push({ name: "tdg", wires: g.wires });
    else if (g.name === "rx" || g.name === "ry") rev.push({ name: g.name, wires: g.wires, params: { theta: -g.params.theta } });
    else if (g.name === "rz") rev.push({ name: "rz", wires: g.wires, params: { phi: -g.params.phi } });
    else rev.push({ name: g.name, wires: g.wires, params: g.params });
  }
  const gates = fwd.concat(rev);
  return { name: "echo_identity", numQubits, gates, supermarq: computeSupermarqFeatures(numQubits, gates) };
}

export function buildDynamicCircuit(numQubits, midMeasures = 5, seed = 0x5005) {
  const rand = mulberry32(seed ^ midMeasures);
  const gates = [];
  for (let q = 0; q < numQubits; q++) gates.push({ name: "h", wires: [q] });
  for (let m = 0; m < midMeasures; m++) {
    const q = m % numQubits;
    const tgt = (q + 1) % numQubits;
    gates.push({ name: "cx", wires: [q, tgt] });
    gates.push({ name: "measure", wires: [q], creg: "c", cbit: 0 });
    gates.push({ name: "x", wires: [tgt], condition: { creg: "c", value: 1 } });
    gates.push({ name: "reset", wires: [q] });
    gates.push({ name: "ry", wires: [q], params: { theta: Number((0.4 + rand()).toFixed(6)) } });
  }
  return { name: "dynamic", numQubits, gates, supermarq: computeSupermarqFeatures(numQubits, gates) };
}
