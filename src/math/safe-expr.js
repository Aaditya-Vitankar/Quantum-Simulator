/**
 * Safe recursive-descent math expression parser and evaluator.
 * Supports real and complex expressions (including `i` / `j`, `pi`, `e`,
 * `+`, `-`, `*`, `/`, `^`, trig/log/exp/sqrt, and matrix literals `[...]`)
 * without eval() or dynamic code generation.
 */

import { ValidationError } from "../errors.js";

const MAX_EXPR_LENGTH = 4096;
const MAX_AST_DEPTH = 64;

const CONSTANTS = Object.freeze({
  pi: Math.PI,
  PI: Math.PI,
  e: Math.E,
  E: Math.E,
  tau: 2 * Math.PI,
  phi: (1 + Math.sqrt(5)) / 2
});

const BUILTIN_FUNCTIONS = Object.freeze({
  sin: 1,
  cos: 1,
  tan: 1,
  asin: 1,
  acos: 1,
  atan: 1,
  atan2: 2,
  sinh: 1,
  cosh: 1,
  tanh: 1,
  exp: 1,
  ln: 1,
  log: 1,
  log2: 1,
  log10: 1,
  sqrt: 1,
  abs: 1,
  pow: 2,
  round: 1,
  floor: 1,
  ceil: 1,
  min: -1,
  max: -1,
  re: 1,
  im: 1,
  arg: 1,
  conj: 1
});

export class ComplexValue {
  /**
   * @param {number} re
   * @param {number} im
   */
  constructor(re = 0, im = 0) {
    this.re = re;
    this.im = im;
  }

  get mathjs() {
    return "Complex";
  }

  abs() {
    return Math.hypot(this.re, this.im);
  }

  arg() {
    return Math.atan2(this.im, this.re);
  }

  conjugate() {
    return new ComplexValue(this.re, -this.im);
  }

  clone() {
    return new ComplexValue(this.re, this.im);
  }

  add(other) {
    return toComplex(complexAdd(this, other));
  }

  sub(other) {
    return toComplex(complexSub(this, other));
  }

  mul(other) {
    return toComplex(complexMul(this, other));
  }

  div(other) {
    return toComplex(complexDiv(this, other));
  }

  neg() {
    return new ComplexValue(-this.re, -this.im);
  }

  inverse() {
    return toComplex(complexDiv(1, this));
  }

  sqrt() {
    return toComplex(complexSqrt(this));
  }

  toPolar() {
    return { r: this.abs(), phi: this.arg() };
  }

  equals(other) {
    if (other === null || other === undefined) return false;
    if (typeof other === "number") return this.re === other && this.im === 0;
    if (isComplexValue(other)) return this.re === other.re && this.im === other.im;
    return false;
  }

  toString() {
    const r = this.re;
    const i = this.im;
    if (i === 0) return String(r);
    if (r === 0) return i === 1 ? "i" : i === -1 ? "-i" : `${i}i`;
    return `${r}${i >= 0 ? " + " : " - "}${Math.abs(i) === 1 ? "" : Math.abs(i)}i`;
  }
}

export function isComplexValue(v) {
  return v !== null && typeof v === "object" && typeof v.re === "number" && typeof v.im === "number";
}

export function toComplex(v) {
  if (isComplexValue(v)) return v;
  if (typeof v === "number") return new ComplexValue(v, 0);
  throw new ValidationError(`Expected numeric or complex value, got ${typeof v}.`);
}

export function complexAdd(a, b) {
  if (typeof a === "number" && typeof b === "number") return a + b;
  const ca = toComplex(a);
  const cb = toComplex(b);
  return new ComplexValue(ca.re + cb.re, ca.im + cb.im);
}

export function complexSub(a, b) {
  if (typeof a === "number" && typeof b === "number") return a - b;
  const ca = toComplex(a);
  const cb = toComplex(b);
  return new ComplexValue(ca.re - cb.re, ca.im - cb.im);
}

export function complexMul(a, b) {
  if (typeof a === "number" && typeof b === "number") return a * b;
  const ca = toComplex(a);
  const cb = toComplex(b);
  return new ComplexValue(ca.re * cb.re - ca.im * cb.im, ca.re * cb.im + ca.im * cb.re);
}

export function complexDiv(a, b) {
  if (typeof a === "number" && typeof b === "number") {
    if (b === 0) throw new ValidationError("Division by zero in parameter expression.");
    return a / b;
  }
  const ca = toComplex(a);
  const cb = toComplex(b);
  const denom = cb.re * cb.re + cb.im * cb.im;
  if (denom === 0) throw new ValidationError("Division by zero in complex expression.");
  return new ComplexValue(
    (ca.re * cb.re + ca.im * cb.im) / denom,
    (ca.im * cb.re - ca.re * cb.im) / denom
  );
}

export function complexPow(a, b) {
  if (typeof a === "number" && typeof b === "number") {
    if (a < 0 && !Number.isInteger(b)) {
      const r = Math.pow(-a, b);
      const theta = Math.PI * b;
      return new ComplexValue(r * Math.cos(theta), r * Math.sin(theta));
    }
    return Math.pow(a, b);
  }
  const ca = toComplex(a);
  const cb = toComplex(b);
  if (ca.re === 0 && ca.im === 0) {
    if (cb.re === 0 && cb.im === 0) return 1;
    return 0;
  }
  const r = Math.hypot(ca.re, ca.im);
  const theta = Math.atan2(ca.im, ca.re);
  const lnR = Math.log(r);
  const mag = Math.exp(cb.re * lnR - cb.im * theta);
  const angle = cb.im * lnR + cb.re * theta;
  return new ComplexValue(mag * Math.cos(angle), mag * Math.sin(angle));
}

function complexExp(v) {
  if (typeof v === "number") return Math.exp(v);
  const c = toComplex(v);
  const r = Math.exp(c.re);
  return new ComplexValue(r * Math.cos(c.im), r * Math.sin(c.im));
}

function complexSqrt(v) {
  if (typeof v === "number") {
    if (v >= 0) return Math.sqrt(v);
    return new ComplexValue(0, Math.sqrt(-v));
  }
  const c = toComplex(v);
  const r = Math.hypot(c.re, c.im);
  const re = Math.sqrt((r + c.re) * 0.5);
  const imSign = c.im < 0 ? -1 : 1;
  const im = Math.sqrt(Math.max(0, (r - c.re) * 0.5)) * imSign;
  return new ComplexValue(re, im);
}

function complexTrig(fn, v) {
  if (typeof v === "number") return Math[fn](v);
  const c = toComplex(v);
  const x = c.re;
  const y = c.im;
  if (fn === "sin") {
    return new ComplexValue(Math.sin(x) * Math.cosh(y), Math.cos(x) * Math.sinh(y));
  }
  if (fn === "cos") {
    return new ComplexValue(Math.cos(x) * Math.cosh(y), -Math.sin(x) * Math.sinh(y));
  }
  if (fn === "tan") {
    return complexDiv(complexTrig("sin", c), complexTrig("cos", c));
  }
  throw new ValidationError(`Unsupported complex function "${fn}".`);
}

/**
 * Tokenize a math expression string safely.
 * Supports implicit multiplication like `2i`, `2pi`, `2(x)` to mirror mathjs.
 */
function tokenize(src) {
  const tokens = [];
  let i = 0;
  const n = src.length;

  while (i < n) {
    const ch = src.charCodeAt(i);
    if (ch === 32 || ch === 9 || ch === 10 || ch === 13) {
      i++;
      continue;
    }

    // Number literal
    if ((ch >= 48 && ch <= 57) || (ch === 46 && i + 1 < n && src.charCodeAt(i + 1) >= 48 && src.charCodeAt(i + 1) <= 57)) {
      const start = i;
      while (i < n && src.charCodeAt(i) >= 48 && src.charCodeAt(i) <= 57) i++;
      if (i < n && src.charCodeAt(i) === 46) {
        i++;
        while (i < n && src.charCodeAt(i) >= 48 && src.charCodeAt(i) <= 57) i++;
      }
      if (i < n && (src[i] === "e" || src[i] === "E")) {
        const expPos = i;
        i++;
        if (i < n && (src[i] === "+" || src[i] === "-")) i++;
        const digitStart = i;
        while (i < n && src.charCodeAt(i) >= 48 && src.charCodeAt(i) <= 57) i++;
        if (i === digitStart) {
          i = expPos; // backtrack: e was constant Euler's number
        }
      }
      const numVal = Number(src.slice(start, i));
      if (!Number.isFinite(numVal)) {
        throw new ValidationError(`Invalid numeric literal "${src.slice(start, i)}".`);
      }
      tokens.push({ type: "num", value: numVal });
      continue;
    }

    // Identifier
    if ((ch >= 65 && ch <= 90) || (ch >= 97 && ch <= 122) || ch === 95) {
      const start = i;
      i++;
      while (i < n) {
        const c = src.charCodeAt(i);
        if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122) || (c >= 48 && c <= 57) || c === 95) {
          i++;
        } else {
          break;
        }
      }
      const ident = src.slice(start, i);
      if (ident === "__proto__" || ident === "constructor" || ident === "prototype") {
        throw new ValidationError(`Forbidden identifier "${ident}" in expression.`);
      }
      tokens.push({ type: "id", value: ident });
      continue;
    }

    if ("+-*/^(),[]".includes(src[i])) {
      tokens.push({ type: "op", value: src[i] });
      i++;
      continue;
    }

    throw new ValidationError(`Unexpected character "${src[i]}" in math expression.`);
  }

  // Insert implicit multiplication tokens where mathjs allows:
  // num followed by id | '(' ; ')' followed by id | num | '('
  const expanded = [];
  for (let k = 0; k < tokens.length; k++) {
    const cur = tokens[k];
    expanded.push(cur);
    if (k + 1 < tokens.length) {
      const next = tokens[k + 1];
      const curIsVal = cur.type === "num" || (cur.type === "op" && cur.value === ")");
      const nextStartsFactor = next.type === "id" || next.type === "num" || (next.type === "op" && next.value === "(");
      if (curIsVal && nextStartsFactor) {
        expanded.push({ type: "op", value: "*" });
      }
    }
  }

  return expanded;
}

class ExprParser {
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
    this.depth = 0;
  }

  peek() {
    return this.tokens[this.pos] || null;
  }

  consume() {
    return this.tokens[this.pos++] || null;
  }

  parse() {
    const node = this.parseAddSub();
    if (this.pos < this.tokens.length) {
      const tok = this.tokens[this.pos];
      throw new ValidationError(`Unexpected token "${tok.value}" in math expression.`);
    }
    return node;
  }

  enter() {
    if (++this.depth > MAX_AST_DEPTH) {
      throw new ValidationError(`Math expression exceeds maximum nesting depth of ${MAX_AST_DEPTH}.`);
    }
  }

  leave() {
    this.depth--;
  }

  parseAddSub() {
    let left = this.parseMulDiv();
    while (this.pos < this.tokens.length) {
      const tok = this.peek();
      if (tok && tok.type === "op" && (tok.value === "+" || tok.value === "-")) {
        this.consume();
        const right = this.parseMulDiv();
        left = { type: "bin", op: tok.value, left, right };
      } else {
        break;
      }
    }
    return left;
  }

  parseMulDiv() {
    let left = this.parseUnary();
    while (this.pos < this.tokens.length) {
      const tok = this.peek();
      if (tok && tok.type === "op" && (tok.value === "*" || tok.value === "/")) {
        this.consume();
        const right = this.parseUnary();
        left = { type: "bin", op: tok.value, left, right };
      } else {
        break;
      }
    }
    return left;
  }

  parseUnary() {
    const tok = this.peek();
    if (tok && tok.type === "op" && (tok.value === "+" || tok.value === "-")) {
      this.consume();
      this.enter();
      const arg = this.parseUnary();
      this.leave();
      return tok.value === "+" ? arg : { type: "neg", arg };
    }
    return this.parsePow();
  }

  parsePow() {
    const base = this.parsePrimary();
    const tok = this.peek();
    if (tok && tok.type === "op" && tok.value === "^") {
      this.consume();
      this.enter();
      const exp = this.parseUnary();
      this.leave();
      return { type: "bin", op: "^", left: base, right: exp };
    }
    return base;
  }

  parsePrimary() {
    const tok = this.peek();
    if (!tok) {
      throw new ValidationError("Unexpected end of math expression.");
    }

    if (tok.type === "num") {
      this.consume();
      return { type: "num", value: tok.value };
    }

    if (tok.type === "id") {
      this.consume();
      const next = this.peek();
      if (next && next.type === "op" && next.value === "(") {
        this.consume();
        this.enter();
        const args = [];
        if (!(this.peek() && this.peek().type === "op" && this.peek().value === ")")) {
          while (true) {
            args.push(this.parseAddSub());
            const sep = this.peek();
            if (sep && sep.type === "op" && sep.value === ",") {
              this.consume();
            } else {
              break;
            }
          }
        }
        const close = this.consume();
        this.leave();
        if (!close || close.type !== "op" || close.value !== ")") {
          throw new ValidationError(`Missing closing ")" for function call "${tok.value}".`);
        }
        return { type: "call", name: tok.value, args };
      }
      return { type: "sym", name: tok.value };
    }

    if (tok.type === "op" && tok.value === "(") {
      this.consume();
      this.enter();
      const inner = this.parseAddSub();
      const close = this.consume();
      this.leave();
      if (!close || close.type !== "op" || close.value !== ")") {
        throw new ValidationError('Missing closing ")" in math expression.');
      }
      return inner;
    }

    if (tok.type === "op" && tok.value === "[") {
      this.consume();
      this.enter();
      const items = [];
      if (!(this.peek() && this.peek().type === "op" && this.peek().value === "]")) {
        while (true) {
          items.push(this.parseAddSub());
          const sep = this.peek();
          if (sep && sep.type === "op" && sep.value === ",") {
            this.consume();
          } else {
            break;
          }
        }
      }
      const close = this.consume();
      this.leave();
      if (!close || close.type !== "op" || close.value !== "]") {
        throw new ValidationError('Missing closing "]" in matrix expression.');
      }
      return { type: "arr", items };
    }

    throw new ValidationError(`Unexpected token "${tok.value}" in math expression.`);
  }
}

const AST_CACHE = new Map();

/**
 * Parse and cache an AST for a math expression string.
 * @param {string} exprStr
 */
export function parseExpression(exprStr) {
  if (typeof exprStr !== "string") {
    throw new ValidationError(`Expected string math expression, got ${typeof exprStr}.`);
  }
  const cleaned = exprStr.replace(/[\t\n\r]/g, "").trim();
  if (!cleaned.length) {
    throw new ValidationError("Empty math expression.");
  }
  if (cleaned.length > MAX_EXPR_LENGTH) {
    throw new ValidationError(`Math expression length ${cleaned.length} exceeds limit of ${MAX_EXPR_LENGTH}.`);
  }

  let cached = AST_CACHE.get(cleaned);
  if (cached) return cached;

  const tokens = tokenize(cleaned);
  const ast = new ExprParser(tokens).parse();

  if (AST_CACHE.size > 4096) {
    AST_CACHE.clear();
  }
  AST_CACHE.set(cleaned, ast);
  return ast;
}

/**
 * Collect free variable symbols referenced in an expression string.
 * @param {string} str
 * @returns {{ expression: string, variables: string[], freeVariables: string[], node: object }}
 */
export function parseMathString(str) {
  const ast = parseExpression(str);
  const variables = [];
  const freeVariables = [];

  function walk(node) {
    if (!node) return;
    switch (node.type) {
      case "sym": {
        const name = node.name === "j" ? "i" : node.name;
        if (!variables.includes(name)) variables.push(name);
        if (name !== "i" && !Object.hasOwn(CONSTANTS, name) && !freeVariables.includes(name)) {
          freeVariables.push(name);
        }
        break;
      }
      case "neg":
        walk(node.arg);
        break;
      case "bin":
        walk(node.left);
        walk(node.right);
        break;
      case "call":
        for (const a of node.args) walk(a);
        break;
      case "arr":
        for (const it of node.items) walk(it);
        break;
      default:
        break;
    }
  }

  walk(ast);

  return {
    expression: astToString(ast),
    variables,
    freeVariables,
    node: ast
  };
}

function astToString(node) {
  switch (node.type) {
    case "num": return String(node.value);
    case "sym": return node.name === "j" ? "i" : node.name;
    case "neg": return `-(${astToString(node.arg)})`;
    case "bin": return `(${astToString(node.left)} ${node.op} ${astToString(node.right)})`;
    case "call": return `${node.name}(${node.args.map(astToString).join(", ")})`;
    case "arr": return `[${node.items.map(astToString).join(", ")}]`;
    default: return "";
  }
}

function evalNode(node, vars) {
  switch (node.type) {
    case "num":
      return node.value;

    case "sym": {
      const name = node.name === "j" ? "i" : node.name;
      if (vars && Object.hasOwn(vars, name) && vars[name] !== undefined) {
        const v = vars[name];
        if (typeof v === "string") return evalMathString(v, vars);
        return v;
      }
      if (name === "i") return new ComplexValue(0, 1);
      if (Object.hasOwn(CONSTANTS, name)) return CONSTANTS[name];
      throw new ValidationError(`Undefined symbol "${name}" in math expression.`);
    }

    case "neg": {
      const v = evalNode(node.arg, vars);
      if (typeof v === "number") return -v;
      const c = toComplex(v);
      return new ComplexValue(-c.re, -c.im);
    }

    case "bin": {
      const l = evalNode(node.left, vars);
      const r = evalNode(node.right, vars);
      switch (node.op) {
        case "+": return complexAdd(l, r);
        case "-": return complexSub(l, r);
        case "*": return complexMul(l, r);
        case "/": return complexDiv(l, r);
        case "^": return complexPow(l, r);
        default: throw new ValidationError(`Unknown binary operator "${node.op}".`);
      }
    }

    case "call": {
      const fn = node.name;
      if (!Object.hasOwn(BUILTIN_FUNCTIONS, fn)) {
        throw new ValidationError(`Unsupported function "${fn}" in math expression.`);
      }
      const arity = BUILTIN_FUNCTIONS[fn];
      if (arity >= 0 && node.args.length !== arity) {
        throw new ValidationError(`Function "${fn}" expects ${arity} argument(s), got ${node.args.length}.`);
      }
      if (arity < 0 && node.args.length === 0) {
        throw new ValidationError(`Function "${fn}" expects at least 1 argument.`);
      }
      const args = node.args.map((a) => evalNode(a, vars));
      switch (fn) {
        case "sin":
        case "cos":
        case "tan":
          return complexTrig(fn, args[0]);
        case "asin":
        case "acos":
        case "atan":
        case "sinh":
        case "cosh":
        case "tanh":
        case "floor":
        case "ceil":
          if (typeof args[0] !== "number") {
            throw new ValidationError(`Function "${fn}" requires a real argument.`);
          }
          return Math[fn](args[0]);
        case "atan2":
          if (typeof args[0] !== "number" || typeof args[1] !== "number") {
            throw new ValidationError('Function "atan2" requires real arguments.');
          }
          return Math.atan2(args[0], args[1]);
        case "exp":
          return complexExp(args[0]);
        case "ln":
        case "log":
          if (typeof args[0] === "number" && args[0] > 0) return Math.log(args[0]);
          {
            const c = toComplex(args[0]);
            const r = Math.hypot(c.re, c.im);
            if (r === 0) throw new ValidationError("Logarithm of zero is undefined.");
            return new ComplexValue(Math.log(r), Math.atan2(c.im, c.re));
          }
        case "log2":
          if (typeof args[0] !== "number" || args[0] <= 0) throw new ValidationError("Invalid argument to log2.");
          return Math.log2(args[0]);
        case "log10":
          if (typeof args[0] !== "number" || args[0] <= 0) throw new ValidationError("Invalid argument to log10.");
          return Math.log10(args[0]);
        case "sqrt":
          return complexSqrt(args[0]);
        case "abs":
          return typeof args[0] === "number" ? Math.abs(args[0]) : toComplex(args[0]).abs();
        case "pow":
          return complexPow(args[0], args[1]);
        case "round": {
          const val = args[0];
          if (typeof val === "number") return Math.round(val);
          const c = toComplex(val);
          return new ComplexValue(Math.round(c.re), Math.round(c.im));
        }
        case "min":
          return Math.min(...args);
        case "max":
          return Math.max(...args);
        case "re":
          return typeof args[0] === "number" ? args[0] : toComplex(args[0]).re;
        case "im":
          return typeof args[0] === "number" ? 0 : toComplex(args[0]).im;
        case "arg":
          return typeof args[0] === "number" ? (args[0] < 0 ? Math.PI : 0) : toComplex(args[0]).arg();
        case "conj":
          return typeof args[0] === "number" ? args[0] : toComplex(args[0]).conjugate();
        default:
          throw new ValidationError(`Unknown function "${fn}".`);
      }
    }

    case "arr":
      return node.items.map((it) => evalNode(it, vars));

    default:
      throw new ValidationError("Invalid AST node in math expression.");
  }
}

/**
 * Evaluate a parameter value (number, complex object, or math expression string).
 * @param {number|string|ComplexValue} expr
 * @param {Record<string, number|string|ComplexValue>} [vars]
 * @returns {number|ComplexValue|Array}
 */
export function evalMathString(expr, vars = {}) {
  if (typeof expr === "number") {
    if (!Number.isFinite(expr)) {
      throw new ValidationError(`Non-finite numeric parameter: ${expr}.`);
    }
    return expr;
  }
  if (isComplexValue(expr)) {
    if (!Number.isFinite(expr.re) || !Number.isFinite(expr.im)) {
      throw new ValidationError("Non-finite complex parameter.");
    }
    return new ComplexValue(expr.re, expr.im);
  }
  if (typeof expr !== "string") {
    throw new ValidationError(`Invalid parameter value of type ${typeof expr}.`);
  }
  const ast = parseExpression(expr);
  const res = evalNode(ast, vars);
  if (typeof res === "number" && !Number.isFinite(res)) {
    throw new ValidationError(`Expression "${expr}" evaluated to non-finite value ${res}.`);
  }
  if (isComplexValue(res)) {
    if (!Number.isFinite(res.re) || !Number.isFinite(res.im)) {
      throw new ValidationError(`Expression "${expr}" evaluated to non-finite complex value.`);
    }
    if (res.im === 0) return res.re;
  }
  return res;
}

/**
 * Evaluate a real numeric angle parameter strictly.
 * @param {number|string} expr
 * @param {Record<string, number|string>} [vars]
 * @returns {number}
 */
export function evalRealParam(expr, vars = {}) {
  const val = evalMathString(expr, vars);
  if (typeof val === "number") {
    if (!Number.isFinite(val)) {
      throw new ValidationError(`Parameter evaluated to non-finite number: ${val}.`);
    }
    return val;
  }
  if (isComplexValue(val) && Math.abs(val.im) < 1e-15) {
    return val.re;
  }
  throw new ValidationError(`Expected real scalar parameter, got complex value ${val.toString()}.`);
}

/**
 * Substitute variable names inside a symbolic expression string (used for custom gate expansion).
 * @param {string|number} expr
 * @param {Record<string, string|number>} substitutions
 * @returns {string|number}
 */
export function substituteParamsInExpr(expr, substitutions) {
  if (typeof expr === "number") return expr;
  if (!substitutions || typeof expr !== "string") return expr;
  const ast = parseExpression(expr);

  function sub(node) {
    switch (node.type) {
      case "num": return String(node.value);
      case "sym": {
        const name = node.name === "j" ? "i" : node.name;
        if (Object.hasOwn(substitutions, name) && substitutions[name] !== undefined) {
          return `(${substitutions[name]})`;
        }
        return name;
      }
      case "neg": return `-(${sub(node.arg)})`;
      case "bin": return `(${sub(node.left)} ${node.op} ${sub(node.right)})`;
      case "call": return `${node.name}(${node.args.map(sub).join(", ")})`;
      case "arr": return `[${node.items.map(sub).join(", ")}]`;
      default: return "";
    }
  }

  return sub(ast);
}
