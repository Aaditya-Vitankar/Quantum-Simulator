/**
 * Zero-copy lazy Proxy implementing QuantumCircuit's dictionary-shaped `this.state`
 * directly on top of the engine's contiguous TypedArray / WebAssembly.Memory buffer.
 * Avoids allocating 2^n JS objects while staying 100% compatible with:
 *   - circuit.state[i] / circuit.state["i"]
 *   - for (const k in circuit.state) / Object.keys(circuit.state)
 *   - direct assignment `circuit.state[i] = ...`
 */

import { ComplexValue, isComplexValue, evalMathString } from "../math/safe-expr.js";

const AMP_ZERO_TOL = 1e-15;

function toComplexParts(val) {
  if (typeof val === "number") return [val, 0];
  if (isComplexValue(val)) return [val.re, val.im];
  if (Array.isArray(val) && val.length === 2) return [Number(val[0]), Number(val[1])];
  if (typeof val === "string") {
    const ev = evalMathString(val);
    return typeof ev === "number" ? [ev, 0] : [ev.re, ev.im];
  }
  return [0, 0];
}

export function createLazyStateProxy(circuit) {
  const target = {};

  function getView() {
    return circuit._stateBuffer ? circuit._stateBuffer.refreshView() : null;
  }

  function isNonZero(view, idx) {
    const off = idx * 2;
    return Math.abs(view[off]) > AMP_ZERO_TOL || Math.abs(view[off + 1]) > AMP_ZERO_TOL;
  }

  function listActiveKeys() {
    const view = getView();
    if (!view) return [];
    const N = circuit._stateBuffer.numAmplitudes;
    const keys = [];
    for (let i = 0; i < N; i++) {
      if (isNonZero(view, i)) keys.push(String(i));
    }
    return keys;
  }

  return new Proxy(target, {
    get(_t, prop) {
      if (typeof prop === "symbol") return undefined;
      if (prop === "toJSON") {
        return () => {
          const obj = {};
          for (const k of listActiveKeys()) {
            const c = this.get(_t, k);
            obj[k] = { mathjs: "Complex", re: c.re, im: c.im };
          }
          return obj;
        };
      }
      const idx = Number(prop);
      const view = getView();
      if (!view || !Number.isInteger(idx) || idx < 0 || idx >= circuit._stateBuffer.numAmplitudes) {
        return undefined;
      }
      if (!isNonZero(view, idx)) return undefined;
      return new ComplexValue(view[idx * 2], view[idx * 2 + 1]);
    },

    set(_t, prop, value) {
      if (typeof prop === "symbol") return true;
      const idx = Number(prop);
      if (!Number.isInteger(idx) || idx < 0) return false;
      circuit._ensureStateAllocated();
      const view = getView();
      if (!view || idx >= circuit._stateBuffer.numAmplitudes) return false;
      const [re, im] = toComplexParts(value);
      view[idx * 2] = re;
      view[idx * 2 + 1] = im;
      return true;
    },

    has(_t, prop) {
      if (typeof prop === "symbol") return false;
      const idx = Number(prop);
      const view = getView();
      if (!view || !Number.isInteger(idx) || idx < 0 || idx >= circuit._stateBuffer.numAmplitudes) {
        return false;
      }
      return isNonZero(view, idx);
    },

    deleteProperty(_t, prop) {
      const idx = Number(prop);
      const view = getView();
      if (view && Number.isInteger(idx) && idx >= 0 && idx < circuit._stateBuffer.numAmplitudes) {
        view[idx * 2] = 0;
        view[idx * 2 + 1] = 0;
      }
      return true;
    },

    ownKeys() {
      return listActiveKeys();
    },

    getOwnPropertyDescriptor(_t, prop) {
      const idx = Number(prop);
      const view = getView();
      if (!view || !Number.isInteger(idx) || idx < 0 || idx >= circuit._stateBuffer.numAmplitudes) {
        return undefined;
      }
      if (!isNonZero(view, idx)) return undefined;
      return {
        enumerable: true,
        configurable: true,
        writable: true,
        value: new ComplexValue(view[idx * 2], view[idx * 2 + 1])
      };
    }
  });
}
