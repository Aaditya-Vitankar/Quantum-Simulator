/**
 * Quantum Statevector Simulator — Browser/Node ESM Bundle
 * Zero runtime dependencies. Built automatically by scripts/build-bundle.js.
 */

const __factories = {
"errors.js": function(exports, __req) {
/**
 * Typed error hierarchy for predictable validation, memory, capability, and execution error handling.
 */

class QuantumSimulatorError extends Error {
  /**
   * @param {string} message
   * @param {string} [code]
   * @param {Record<string, unknown>} [details]
   */
  constructor(message, code = "ERR_QUANTUM_SIMULATOR", details = undefined) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    if (details !== undefined) {
      this.details = details;
    }
  }
}

class ValidationError extends QuantumSimulatorError {
  constructor(message, details = undefined) {
    super(message, "ERR_VALIDATION", details);
  }
}

class UnsupportedOperationError extends QuantumSimulatorError {
  constructor(message, details = undefined) {
    super(message, "ERR_UNSUPPORTED_OPERATION", details);
  }
}

class MemoryLimitError extends QuantumSimulatorError {
  constructor(message, details = undefined) {
    super(message, "ERR_MEMORY_LIMIT", details);
  }
}

class NumericalValidationError extends QuantumSimulatorError {
  constructor(message, details = undefined) {
    super(message, "ERR_NUMERICAL_VALIDATION", details);
  }
}

class ExecutionTimeoutError extends QuantumSimulatorError {
  constructor(message, details = undefined) {
    super(message, "ERR_EXECUTION_TIMEOUT", details);
  }
}

class CapabilityError extends QuantumSimulatorError {
  constructor(message, details = undefined) {
    super(message, "ERR_CAPABILITY", details);
  }
}

exports.QuantumSimulatorError = QuantumSimulatorError;
exports.ValidationError = ValidationError;
exports.UnsupportedOperationError = UnsupportedOperationError;
exports.MemoryLimitError = MemoryLimitError;
exports.NumericalValidationError = NumericalValidationError;
exports.ExecutionTimeoutError = ExecutionTimeoutError;
exports.CapabilityError = CapabilityError;

},
"math/safe-expr.js": function(exports, __req) {
/**
 * Safe recursive-descent math expression parser and evaluator.
 * Supports real and complex expressions (including `i` / `j`, `pi`, `e`,
 * `+`, `-`, `*`, `/`, `^`, trig/log/exp/sqrt, and matrix literals `[...]`)
 * without eval() or dynamic code generation.
 */

const { ValidationError } = __req("errors.js");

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

class ComplexValue {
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

function isComplexValue(v) {
  return v !== null && typeof v === "object" && typeof v.re === "number" && typeof v.im === "number";
}

function toComplex(v) {
  if (isComplexValue(v)) return v;
  if (typeof v === "number") return new ComplexValue(v, 0);
  throw new ValidationError(`Expected numeric or complex value, got ${typeof v}.`);
}

function complexAdd(a, b) {
  if (typeof a === "number" && typeof b === "number") return a + b;
  const ca = toComplex(a);
  const cb = toComplex(b);
  return new ComplexValue(ca.re + cb.re, ca.im + cb.im);
}

function complexSub(a, b) {
  if (typeof a === "number" && typeof b === "number") return a - b;
  const ca = toComplex(a);
  const cb = toComplex(b);
  return new ComplexValue(ca.re - cb.re, ca.im - cb.im);
}

function complexMul(a, b) {
  if (typeof a === "number" && typeof b === "number") return a * b;
  const ca = toComplex(a);
  const cb = toComplex(b);
  return new ComplexValue(ca.re * cb.re - ca.im * cb.im, ca.re * cb.im + ca.im * cb.re);
}

function complexDiv(a, b) {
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

function complexPow(a, b) {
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
function parseExpression(exprStr) {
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
function parseMathString(str) {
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
function evalMathString(expr, vars = {}) {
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
function evalRealParam(expr, vars = {}) {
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
function substituteParamsInExpr(expr, substitutions) {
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

exports.isComplexValue = isComplexValue;
exports.toComplex = toComplex;
exports.complexAdd = complexAdd;
exports.complexSub = complexSub;
exports.complexMul = complexMul;
exports.complexDiv = complexDiv;
exports.complexPow = complexPow;
exports.parseExpression = parseExpression;
exports.parseMathString = parseMathString;
exports.evalMathString = evalMathString;
exports.evalRealParam = evalRealParam;
exports.substituteParamsInExpr = substituteParamsInExpr;
exports.ComplexValue = ComplexValue;

},
"ir/gate-definitions.js": function(exports, __req) {
/**
 * Built-in `QuantumCircuit` gate definitions (55 gates & instructions),
 * fast analytical matrix evaluators, and multi-language alias tables.
 */

const { ComplexValue, evalRealParam } = __req("math/safe-expr.js");
const { ValidationError } = __req("errors.js");

const SQRT1_2 = Math.SQRT1_2;

function createBasicGates() {
  return {
    id: {
      description: "Single qubit identity gate",
      qubits: 1,
      matrix: [[1, 0], [0, 1]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "ID" },
      exportInfo: {
        qiskit: { name: "id" },
        quil: { name: "I" },
        qasm: { name: "id" },
        quirk: { name: "…", controlQubits: 0, targetQubits: 1 }
      },
      paramDetails: {}
    },
    x: {
      description: 'Pauli X (PI rotation over X-axis) aka "NOT" gate',
      qubits: 1,
      matrix: [[0, 1], [1, 0]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "X" },
      exportInfo: {
        quil: { name: "X" },
        ionq: { names: ["x", "not"] },
        quirk: { name: "X", controlQubits: 0, targetQubits: 1 }
      },
      paramDetails: {}
    },
    y: {
      description: "Pauli Y (PI rotation over Y-axis)",
      qubits: 1,
      matrix: [[0, "-i"], ["i", 0]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "Y" },
      exportInfo: {
        quil: { name: "Y" },
        ionq: { name: "y" },
        quirk: { name: "Y", controlQubits: 0, targetQubits: 1 }
      },
      paramDetails: {}
    },
    z: {
      description: "Pauli Z (PI rotation over Z-axis)",
      qubits: 1,
      matrix: [[1, 0], [0, -1]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "Z" },
      exportInfo: {
        quil: { name: "Z" },
        ionq: { name: "z" },
        quirk: { name: "Z", controlQubits: 0, targetQubits: 1 }
      },
      paramDetails: {}
    },
    h: {
      description: "Hadamard gate",
      qubits: 1,
      matrix: [["1 / sqrt(2)", "1 / sqrt(2)"], ["1 / sqrt(2)", "-1 / sqrt(2)"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "H" },
      exportInfo: {
        quil: { name: "H" },
        ionq: { name: "h" },
        quirk: { name: "H", controlQubits: 0, targetQubits: 1 }
      },
      paramDetails: {}
    },
    srn: {
      description: "Square root of NOT",
      qubits: 1,
      matrix: [["0.5+0.5i", "0.5-0.5i"], ["0.5-0.5i", "0.5+0.5i"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "√X" },
      exportInfo: {
        qiskit: { name: "sx" },
        quil: { name: "srn" },
        ionq: { name: "v" }
      },
      paramDetails: {}
    },
    srndg: {
      description: "Inverse square root of NOT",
      qubits: 1,
      matrix: [["0.5-0.5i", "0.5+0.5i"], ["0.5+0.5i", "0.5-0.5i"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "√X†" },
      exportInfo: {
        qiskit: { name: "sxdg" },
        quil: { name: "srndg" },
        ionq: { name: "vi" }
      },
      paramDetails: {}
    },
    r2: {
      description: "PI/2 phase shift (same as S gate)",
      qubits: 1,
      matrix: [[1, 0], [0, "exp(i * pi / 2)"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "R2" },
      exportInfo: { qasm: { replacement: [{ name: "s", params: {} }] } },
      paramDetails: {}
    },
    r4: {
      description: "PI/4 phase shift (same as T gate)",
      qubits: 1,
      matrix: [[1, 0], [0, "exp(i * pi / 4)"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "R4" },
      exportInfo: { qasm: { replacement: [{ name: "t", params: {} }] } },
      paramDetails: {}
    },
    r8: {
      description: "PI/8 phase shift",
      qubits: 1,
      matrix: [[1, 0], [0, "exp(i * pi / 8)"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "R8" },
      exportInfo: {},
      paramDetails: {}
    },
    rx: {
      description: "Rotation around X-axis",
      qubits: 1,
      matrix: [["cos(theta / 2)", "-i * sin(theta / 2)"], ["-i * sin(theta / 2)", "cos(theta / 2)"]],
      params: ["theta"],
      drawingInfo: { connectors: ["box"], label: "RX" },
      exportInfo: { quil: { name: "RX", params: ["theta"] }, ionq: { name: "rx", paramsKey: "rotation" } },
      paramDetails: { theta: { range: "4*pi" } }
    },
    ry: {
      description: "Rotation around Y-axis",
      qubits: 1,
      matrix: [["cos(theta / 2)", "-1 * sin(theta / 2)"], ["sin(theta / 2)", "cos(theta / 2)"]],
      params: ["theta"],
      drawingInfo: { connectors: ["box"], label: "RY" },
      exportInfo: { quil: { name: "RY", params: ["theta"] }, ionq: { name: "ry", paramsKey: "rotation" } },
      paramDetails: { theta: { range: "4*pi" } }
    },
    rz: {
      description: "Rotation around Z-axis",
      qubits: 1,
      matrix: [["cos(phi / 2) - i * sin(phi / 2)", 0], [0, "cos(phi / 2) + i * sin(phi / 2)"]],
      params: ["phi"],
      drawingInfo: { connectors: ["box"], label: "RZ" },
      exportInfo: { quil: { name: "RZ", params: ["phi"] }, ionq: { name: "rz", paramsKey: "rotation" } },
      paramDetails: { phi: { range: "4*pi" } }
    },
    u1: {
      description: "Phase shift gate",
      qubits: 1,
      matrix: [[1, 0], [0, "exp(i * lambda)"]],
      params: ["lambda"],
      drawingInfo: { connectors: ["box"], label: "U1" },
      exportInfo: { qiskit: { name: "p" }, quil: { name: "PHASE", params: ["lambda"] } },
      paramDetails: { lambda: { range: "2*pi" } }
    },
    u2: {
      description: "Single qubit U2 gate",
      qubits: 1,
      matrix: [["1 / sqrt(2)", "-exp(i * lambda) * 1 / sqrt(2)"], ["exp(i * phi) * 1 / sqrt(2)", "exp(i * lambda + i * phi) * 1 / sqrt(2)"]],
      params: ["phi", "lambda"],
      drawingInfo: { connectors: ["box"], label: "U2" },
      exportInfo: { quil: { name: "u2", params: ["phi", "lambda"] } },
      paramDetails: { phi: { range: "2*pi" }, lambda: { range: "2*pi" } }
    },
    u3: {
      description: "Generic single-qubit rotation gate",
      qubits: 1,
      matrix: [["cos(theta/2)", "-exp(i * lambda) * sin(theta / 2)"], ["exp(i * phi) * sin(theta / 2)", "exp(i * lambda + i * phi) * cos(theta / 2)"]],
      params: ["theta", "phi", "lambda"],
      drawingInfo: { connectors: ["box"], label: "U3" },
      exportInfo: { qiskit: { name: "u" }, quil: { name: "u3", params: ["theta", "phi", "lambda"] } },
      paramDetails: { theta: { range: "4*pi" }, phi: { range: "2*pi" }, lambda: { range: "2*pi" } }
    },
    s: {
      description: "PI/2 phase gate",
      qubits: 1,
      matrix: [[1, 0], [0, "i"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "S" },
      exportInfo: { quil: { name: "S" }, ionq: { name: "s" } },
      paramDetails: {}
    },
    t: {
      description: "PI/4 phase gate",
      qubits: 1,
      matrix: [[1, 0], [0, "exp(i * pi / 4)"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "T" },
      exportInfo: { quil: { name: "T" }, ionq: { name: "t" } },
      paramDetails: {}
    },
    sdg: {
      description: "Conjugate transpose of S gate",
      qubits: 1,
      matrix: [[1, 0], [0, "-i"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "S†" },
      exportInfo: { ionq: { name: "si" } },
      paramDetails: {}
    },
    tdg: {
      description: "Conjugate transpose of T gate",
      qubits: 1,
      matrix: [[1, 0], [0, "exp(-i * pi / 4)"]],
      params: [],
      drawingInfo: { connectors: ["box"], label: "T†" },
      exportInfo: { ionq: { name: "ti" } },
      paramDetails: {}
    },
    gpi: {
      description: "IonQ GPI gate",
      qubits: 1,
      matrix: [[0, "exp(-i*phi)"], ["exp(i*phi)", 0]],
      params: ["phi"],
      drawingInfo: { connectors: ["box"], label: "GPI" },
      exportInfo: { quil: { name: "gpi", params: ["phi"] }, ionq: { name: "gpi", paramsKey: "phase" } },
      paramDetails: { phi: { range: "2*pi" } }
    },
    gpi2: {
      description: "IonQ GPI2 gate",
      qubits: 1,
      matrix: [["1/sqrt(2)", "(-i*exp(-i*phi))/sqrt(2)"], ["(-i*exp(i*phi))/sqrt(2)", "1/sqrt(2)"]],
      params: ["phi"],
      drawingInfo: { connectors: ["box"], label: "GPI2" },
      exportInfo: { quil: { name: "gpi2", params: ["phi"] }, ionq: { name: "gpi2", paramsKey: "phase" } },
      paramDetails: { phi: { range: "2*pi" } }
    },
    vz: {
      description: "Virtual Z gate",
      qubits: 1,
      matrix: [["exp(-i*theta/2)", 0], [0, "exp(i*theta/2)"]],
      params: ["theta"],
      drawingInfo: { connectors: ["box"], label: "VZ" },
      exportInfo: { quil: { name: "vz", params: ["theta"] }, ionq: { name: "vz", paramsKey: "phase" } },
      paramDetails: { theta: { range: "4*pi" } }
    },
    cx: {
      description: "Controlled NOT (CNOT)",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 0, 1], [0, 0, 1, 0]],
      params: [],
      drawingInfo: { connectors: ["dot", "not"], root: "x", label: "CX" },
      exportInfo: { quil: { name: "CNOT" }, ionq: { name: "cnot" } },
      paramDetails: {}
    },
    cy: {
      description: "Controlled Y",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 0, "-i"], [0, 0, "i", 0]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "y", label: "Y" },
      exportInfo: { quil: { name: "cy" } },
      paramDetails: {}
    },
    cz: {
      description: "Controlled Z",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, -1]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "z", label: "Z" },
      exportInfo: { quil: { name: "CZ" } },
      paramDetails: {}
    },
    ch: {
      description: "Controlled Hadamard",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, "1 / sqrt(2)", "1 / sqrt(2)"], [0, 0, "1 / sqrt(2)", "-1 / sqrt(2)"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "h", label: "H" },
      exportInfo: { quil: { name: "ch" } },
      paramDetails: {}
    },
    csrn: {
      description: "Controlled square root of NOT",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, "0.5+0.5i", "0.5-0.5i"], [0, 0, "0.5-0.5i", "0.5+0.5i"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "srn", label: "√X" },
      exportInfo: { qasm: { name: "csx" }, qiskit: { name: "csx" }, quil: { name: "csrn" } },
      paramDetails: {}
    },
    swap: {
      description: "Swaps two qubits",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 0, 0, 1]],
      params: [],
      drawingInfo: { connectors: ["x", "x"], label: "SWAP" },
      exportInfo: { quil: { name: "SWAP" }, ionq: { name: "swap" } },
      paramDetails: {}
    },
    srswap: {
      description: "Square root of SWAP",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, "0.5 * (1 + i)", "0.5 * (1 - i)", 0], [0, "0.5 * (1 - i)", "0.5 * (1 + i)", 0], [0, 0, 0, 1]],
      params: [],
      drawingInfo: { connectors: ["box", "box"], label: "√SWAP" },
      exportInfo: { quil: { name: "srswap" } },
      paramDetails: {}
    },
    iswap: {
      description: "iSWAP gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 0, "0+i", 0], [0, "0+i", 0, 0], [0, 0, 0, 1]],
      params: [],
      drawingInfo: { connectors: ["box", "box"], label: "iSWAP" },
      exportInfo: { quil: { name: "ISWAP" } },
      paramDetails: {}
    },
    xx: {
      description: "Ising XX coupling gate",
      qubits: 2,
      matrix: [["cos(theta/2)", 0, 0, "-i*sin(theta/2)"], [0, "cos(theta/2)", "-i*sin(theta/2)", 0], [0, "-i*sin(theta/2)", "cos(theta/2)", 0], ["-i*sin(theta/2)", 0, 0, "cos(theta/2)"]],
      params: ["theta"],
      drawingInfo: { connectors: ["box", "box"], label: "XX" },
      exportInfo: { qasm: { name: "rxx" }, qiskit: { name: "rxx" }, quil: { name: "xx", params: ["theta"] }, ionq: { name: "xx", paramsKey: "phase" } },
      paramDetails: { theta: { range: "2*pi" } }
    },
    yy: {
      description: "Ising YY coupling gate",
      qubits: 2,
      matrix: [["cos(theta/2)", 0, 0, "i*sin(theta/2)"], [0, "cos(theta/2)", "-i*sin(theta/2)", 0], [0, "-i*sin(theta/2)", "cos(theta/2)", 0], ["i*sin(theta/2)", 0, 0, "cos(theta/2)"]],
      params: ["theta"],
      drawingInfo: { connectors: ["box", "box"], label: "YY" },
      exportInfo: { qasm: { name: "ryy" }, qiskit: { name: "ryy" }, quil: { name: "yy", params: ["theta"] }, ionq: { name: "yy", paramsKey: "phase" } },
      paramDetails: { theta: { range: "2*pi" } }
    },
    zz: {
      description: "Ising ZZ coupling gate",
      qubits: 2,
      matrix: [["exp(-i * theta / 2)", 0, 0, 0], [0, "exp(i * theta / 2)", 0, 0], [0, 0, "exp(i * theta / 2)", 0], [0, 0, 0, "exp(-i * theta / 2)"]],
      params: ["theta"],
      drawingInfo: { connectors: ["box", "box"], label: "ZZ" },
      exportInfo: { qasm: { name: "rzz" }, qiskit: { name: "rzz" }, quil: { name: "zz", params: ["theta"] }, ionq: { name: "zz", paramsKey: "phase" } },
      paramDetails: { theta: { range: "4*pi" } }
    },
    xy: {
      description: "XY interaction gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, "cos(phi / 2)", "i * sin(phi / 2)", 0], [0, "i * sin(phi / 2)", "cos(phi / 2)", 0], [0, 0, 0, 1]],
      params: ["phi"],
      drawingInfo: { connectors: ["box", "box"], label: "XY" },
      exportInfo: { quil: { name: "XY", params: ["phi"] } },
      paramDetails: { phi: { range: "4*pi" } }
    },
    ms: {
      description: "Mølmer-Sørensen gate",
      qubits: 2,
      matrix: [
        ["1/sqrt(2)", 0, 0, "(-i*exp(-i*(phi0+phi1)))/sqrt(2)"],
        [0, "1/sqrt(2)", "(-i*exp(-i*(phi0-phi1)))/sqrt(2)", 0],
        [0, "(-i*exp(i*(phi0-phi1)))/sqrt(2)", "1/sqrt(2)", 0],
        ["(-i*exp(i*(phi0+phi1)))/sqrt(2)", 0, 0, "1/sqrt(2)"]
      ],
      params: ["phi0", "phi1"],
      drawingInfo: { connectors: ["box", "box"], label: "MS" },
      exportInfo: { qasm: { name: "ms" }, qiskit: { name: "ms" }, quil: { name: "ms", params: ["phi0", "phi1"] }, ionq: { name: "ms", paramsKey: "phases" } },
      paramDetails: { phi0: { range: "2*pi" }, phi1: { range: "2*pi" } }
    },
    cr2: {
      description: "Controlled PI/2 phase shift",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, "exp(i * pi / 2)"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "r2", label: "R2" },
      exportInfo: {},
      paramDetails: {}
    },
    cr4: {
      description: "Controlled PI/4 phase shift",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, "exp(i * pi / 4)"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "r4", label: "R4" },
      exportInfo: {},
      paramDetails: {}
    },
    cr8: {
      description: "Controlled PI/8 phase shift",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, "exp(i * pi / 8)"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "r8", label: "R8" },
      exportInfo: {},
      paramDetails: {}
    },
    crx: {
      description: "Controlled X rotation",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, "cos(theta / 2)", "-i * sin(theta / 2)"], [0, 0, "-i * sin(theta / 2)", "cos(theta / 2)"]],
      params: ["theta"],
      drawingInfo: { connectors: ["dot", "box"], root: "rx", label: "RX" },
      exportInfo: { quil: { name: "crx", params: ["theta"] } },
      paramDetails: { theta: { range: "4*pi" } }
    },
    cry: {
      description: "Controlled Y rotation",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, "cos(theta / 2)", "-1 * sin(theta / 2)"], [0, 0, "sin(theta / 2)", "cos(theta / 2)"]],
      params: ["theta"],
      drawingInfo: { connectors: ["dot", "box"], root: "ry", label: "RY" },
      exportInfo: { quil: { name: "cry", params: ["theta"] } },
      paramDetails: { theta: { range: "4*pi" } }
    },
    crz: {
      description: "Controlled Z rotation",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, "cos(phi / 2) - i * sin(phi / 2)", 0], [0, 0, 0, "cos(phi / 2) + i * sin(phi / 2)"]],
      params: ["phi"],
      drawingInfo: { connectors: ["dot", "box"], root: "rz", label: "RZ" },
      exportInfo: { quil: { name: "crz", params: ["phi"] } },
      paramDetails: { phi: { range: "4*pi" } }
    },
    cu1: {
      description: "Controlled U1 gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, "exp(i * lambda)"]],
      params: ["lambda"],
      drawingInfo: { connectors: ["dot", "box"], root: "u1", label: "U1" },
      exportInfo: { qiskit: { name: "cp" }, quil: { name: "CPHASE", params: ["lambda"] } },
      paramDetails: { lambda: { range: "2*pi" } }
    },
    cu2: {
      description: "Controlled U2 gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, "1 / sqrt(2)", "-exp(i * lambda) * 1 / sqrt(2)"], [0, 0, "exp(i * phi) * 1 / sqrt(2)", "exp(i * lambda + i * phi) * 1 / sqrt(2)"]],
      params: ["phi", "lambda"],
      drawingInfo: { connectors: ["dot", "box"], root: "u2", label: "U2" },
      exportInfo: { quil: { name: "cu2", params: ["phi", "lambda"] } },
      paramDetails: { phi: { range: "2*pi" }, lambda: { range: "2*pi" } }
    },
    cu3: {
      description: "Controlled U3 gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, "cos(theta/2)", "-exp(i * lambda) * sin(theta / 2)"], [0, 0, "exp(i * phi) * sin(theta / 2)", "exp(i * lambda + i * phi) * cos(theta / 2)"]],
      params: ["theta", "phi", "lambda"],
      drawingInfo: { connectors: ["dot", "box"], root: "u3", label: "U3" },
      exportInfo: { qiskit: { name: "cu" }, quil: { name: "cu3", params: ["theta", "phi", "lambda"] } },
      paramDetails: { theta: { range: "4*pi" }, phi: { range: "2*pi" }, lambda: { range: "2*pi" } }
    },
    cs: {
      description: "Controlled S gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, "i"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "s", label: "S" },
      exportInfo: {},
      paramDetails: {}
    },
    ct: {
      description: "Controlled T gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, "exp(i * pi / 4)"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "t", label: "T" },
      exportInfo: {},
      paramDetails: {}
    },
    csdg: {
      description: "Controlled S dagger gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, "-i"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "sdg", label: "S†" },
      exportInfo: {},
      paramDetails: {}
    },
    ctdg: {
      description: "Controlled T dagger gate",
      qubits: 2,
      matrix: [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, "exp(-i * pi / 4)"]],
      params: [],
      drawingInfo: { connectors: ["dot", "box"], root: "tdg", label: "T†" },
      exportInfo: {},
      paramDetails: {}
    },
    ccx: {
      description: "Toffoli (CCNOT)",
      qubits: 3,
      matrix: [
        [1, 0, 0, 0, 0, 0, 0, 0],
        [0, 1, 0, 0, 0, 0, 0, 0],
        [0, 0, 1, 0, 0, 0, 0, 0],
        [0, 0, 0, 1, 0, 0, 0, 0],
        [0, 0, 0, 0, 1, 0, 0, 0],
        [0, 0, 0, 0, 0, 1, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 1],
        [0, 0, 0, 0, 0, 0, 1, 0]
      ],
      params: [],
      drawingInfo: { connectors: ["dot", "dot", "not"], root: "cx", label: "CCX" },
      exportInfo: { quil: { name: "CCNOT" } },
      paramDetails: {}
    },
    cswap: {
      description: "Fredkin (Controlled SWAP)",
      qubits: 3,
      matrix: [
        [1, 0, 0, 0, 0, 0, 0, 0],
        [0, 1, 0, 0, 0, 0, 0, 0],
        [0, 0, 1, 0, 0, 0, 0, 0],
        [0, 0, 0, 1, 0, 0, 0, 0],
        [0, 0, 0, 0, 1, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 1, 0],
        [0, 0, 0, 0, 0, 1, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 1]
      ],
      params: [],
      drawingInfo: { connectors: ["dot", "x", "x"], root: "swap", label: "CSWAP" },
      exportInfo: { quil: { name: "CSWAP" }, pyquil: { name: "CSWAP" } },
      paramDetails: {}
    },
    csrswap: {
      description: "Controlled square root of SWAP",
      qubits: 3,
      matrix: [
        [1, 0, 0, 0, 0, 0, 0, 0],
        [0, 1, 0, 0, 0, 0, 0, 0],
        [0, 0, 1, 0, 0, 0, 0, 0],
        [0, 0, 0, 1, 0, 0, 0, 0],
        [0, 0, 0, 0, 1, 0, 0, 0],
        [0, 0, 0, 0, 0, "0.5 * (1 + i)", "0.5 * (1 - i)", 0],
        [0, 0, 0, 0, 0, "0.5 * (1 - i)", "0.5 * (1 + i)", 0],
        [0, 0, 0, 0, 0, 0, 0, 1]
      ],
      params: [],
      drawingInfo: { connectors: ["dot", "box", "box"], root: "srswap", label: "√SWAP" },
      exportInfo: { quil: { name: "csrswap" } },
      paramDetails: {}
    },
    reset: {
      description: "Resets qubit to |0>",
      qubits: 1,
      matrix: [],
      params: [],
      drawingInfo: { connectors: ["box"], label: "|0>" },
      exportInfo: { quil: { name: "RESET" } },
      paramDetails: {}
    },
    measure: {
      description: "Measures qubit into classical bit",
      qubits: 1,
      matrix: [],
      params: [],
      drawingInfo: { connectors: ["box"], label: "M" },
      exportInfo: { quil: { name: "MEASURE" } },
      paramDetails: {}
    },
    barrier: {
      description: "Optimization barrier",
      qubits: 1,
      matrix: [],
      params: [],
      drawingInfo: { connectors: ["barrier"], label: "" },
      exportInfo: { quil: { name: "FENCE" } },
      paramDetails: {}
    }
  };
}

const BASIC_GATES = createBasicGates();

const QASM_GATE_ALIASES = Object.freeze({
  CX: "cx",
  U: "u3",
  u: "u3",
  p: "u1",
  cp: "cu1",
  cu: "cu3",
  sx: "srn",
  sxdg: "srndg",
  csx: "csrn",
  rxx: "xx",
  ryy: "yy",
  rzz: "zz",
  iden: "id"
});

const QUIL_GATE_ALIASES = Object.freeze({
  I: "id",
  X: "x",
  Y: "y",
  Z: "z",
  H: "h",
  S: "s",
  T: "t",
  RX: "rx",
  RY: "ry",
  RZ: "rz",
  PHASE: "u1",
  CNOT: "cx",
  CZ: "cz",
  SWAP: "swap",
  ISWAP: "iswap",
  XY: "xy",
  CPHASE: "cu1",
  CCNOT: "ccx",
  CSWAP: "cswap",
  RESET: "reset",
  MEASURE: "measure",
  FENCE: "barrier",
  FENCEALL: "barrier"
});

const IONQ_GATE_ALIASES = Object.freeze({
  x: "x",
  not: "x",
  y: "y",
  z: "z",
  h: "h",
  v: "srn",
  vi: "srndg",
  rx: "rx",
  ry: "ry",
  rz: "rz",
  s: "s",
  t: "t",
  si: "sdg",
  ti: "tdg",
  gpi: "gpi",
  gpi2: "gpi2",
  vz: "vz",
  cnot: "cx",
  swap: "swap",
  xx: "xx",
  yy: "yy",
  zz: "zz",
  ms: "ms"
});

/**
 * Evaluate numeric parameters for a gate given gate.options.params and globalParams.
 * @param {object} gateDef
 * @param {object} gateOptions
 * @param {Record<string, number>} globalVars
 * @returns {number[]}
 */
function resolveGateNumericParams(gateDef, gateOptions, globalVars = {}) {
  const paramNames = gateDef.params || [];
  if (!paramNames.length) return [];
  const rawParams = (gateOptions && gateOptions.params) || {};
  const out = new Array(paramNames.length);
  for (let i = 0; i < paramNames.length; i++) {
    const pName = paramNames[i];
    let rawVal;
    if (Array.isArray(rawParams)) {
      rawVal = i < rawParams.length ? rawParams[i] : undefined;
    } else {
      rawVal = rawParams[pName];
    }
    if (rawVal === undefined || rawVal === null) {
      throw new ValidationError(`Missing parameter "${pName}" for gate.`);
    }
    out[i] = evalRealParam(rawVal, globalVars);
  }
  return out;
}

/**
 * Compute a 2x2 unitary matrix directly in flat interleaved Float64Array [u00r,u00i, u01r,u01i, u10r,u10i, u11r,u11i]
 * (row-major). Avoids string evaluation completely for all built-in 1-qubit & controlled-1-qubit gates.
 */
function eval1QMatrixFlat(gateName, p) {
  switch (gateName) {
    case "id": return new Float64Array([1, 0, 0, 0, 0, 0, 1, 0]);
    case "x": return new Float64Array([0, 0, 1, 0, 1, 0, 0, 0]);
    case "y": return new Float64Array([0, 0, 0, -1, 0, 1, 0, 0]);
    case "z": return new Float64Array([1, 0, 0, 0, 0, 0, -1, 0]);
    case "h": return new Float64Array([SQRT1_2, 0, SQRT1_2, 0, SQRT1_2, 0, -SQRT1_2, 0]);
    case "srn": return new Float64Array([0.5, 0.5, 0.5, -0.5, 0.5, -0.5, 0.5, 0.5]);
    case "srndg": return new Float64Array([0.5, -0.5, 0.5, 0.5, 0.5, 0.5, 0.5, -0.5]);
    case "s":
    case "r2": return new Float64Array([1, 0, 0, 0, 0, 0, 0, 1]);
    case "sdg": return new Float64Array([1, 0, 0, 0, 0, 0, 0, -1]);
    case "t":
    case "r4": return new Float64Array([1, 0, 0, 0, 0, 0, SQRT1_2, SQRT1_2]);
    case "tdg": return new Float64Array([1, 0, 0, 0, 0, 0, SQRT1_2, -SQRT1_2]);
    case "r8": {
      const a = Math.PI / 8;
      return new Float64Array([1, 0, 0, 0, 0, 0, Math.cos(a), Math.sin(a)]);
    }
    case "rx": {
      const h = p[0] * 0.5;
      const c = Math.cos(h);
      const s = Math.sin(h);
      return new Float64Array([c, 0, 0, -s, 0, -s, c, 0]);
    }
    case "ry": {
      const h = p[0] * 0.5;
      const c = Math.cos(h);
      const s = Math.sin(h);
      return new Float64Array([c, 0, -s, 0, s, 0, c, 0]);
    }
    case "rz":
    case "vz": {
      const h = p[0] * 0.5;
      const c = Math.cos(h);
      const s = Math.sin(h);
      return new Float64Array([c, -s, 0, 0, 0, 0, c, s]);
    }
    case "u1": {
      const lam = p[0];
      return new Float64Array([1, 0, 0, 0, 0, 0, Math.cos(lam), Math.sin(lam)]);
    }
    case "u2": {
      const phi = p[0];
      const lam = p[1];
      const cl = Math.cos(lam) * SQRT1_2;
      const sl = Math.sin(lam) * SQRT1_2;
      const cp = Math.cos(phi) * SQRT1_2;
      const sp = Math.sin(phi) * SQRT1_2;
      const cpl = Math.cos(phi + lam) * SQRT1_2;
      const spl = Math.sin(phi + lam) * SQRT1_2;
      return new Float64Array([SQRT1_2, 0, -cl, -sl, cp, sp, cpl, spl]);
    }
    case "u3": {
      const h = p[0] * 0.5;
      const phi = p[1];
      const lam = p[2];
      const ct = Math.cos(h);
      const st = Math.sin(h);
      const cl = Math.cos(lam);
      const sl = Math.sin(lam);
      const cp = Math.cos(phi);
      const sp = Math.sin(phi);
      const cpl = Math.cos(phi + lam);
      const spl = Math.sin(phi + lam);
      return new Float64Array([
        ct, 0,
        -cl * st, -sl * st,
        cp * st, sp * st,
        cpl * ct, spl * ct
      ]);
    }
    case "gpi": {
      const c = Math.cos(p[0]);
      const s = Math.sin(p[0]);
      return new Float64Array([0, 0, c, -s, c, s, 0, 0]);
    }
    case "gpi2": {
      const c = Math.cos(p[0]);
      const s = Math.sin(p[0]);
      // (-i * (c - i*s)) / sqrt2 = (-s - i*c) / sqrt2
      // (-i * (c + i*s)) / sqrt2 = (s - i*c) / sqrt2
      return new Float64Array([
        SQRT1_2, 0,
        -s * SQRT1_2, -c * SQRT1_2,
        s * SQRT1_2, -c * SQRT1_2,
        SQRT1_2, 0
      ]);
    }
    default:
      return null;
  }
}

/**
 * Evaluate a built-in gate matrix into 2D compatibility form (`number | ComplexValue` entries)
 * using fast analytical evaluation when possible.
 */
function getRawGateMatrix2D(gateName, gateDef, gateOptions, globalVars = {}) {
  const params = resolveGateNumericParams(gateDef, gateOptions, globalVars);

  const flat1 = eval1QMatrixFlat(gateName, params);
  if (flat1) {
    return flatTo2D(flat1, 2);
  }

  // Fast paths for controlled 1-qubit gates
  if (gateName.startsWith("c") && gateName.length > 1) {
    const baseName = gateName.slice(1);
    const sub = eval1QMatrixFlat(baseName, params);
    if (sub) {
      return [
        [1, 0, 0, 0],
        [0, 1, 0, 0],
        [0, 0, toCompatCell(sub[0], sub[1]), toCompatCell(sub[2], sub[3])],
        [0, 0, toCompatCell(sub[4], sub[5]), toCompatCell(sub[6], sub[7])]
      ];
    }
  }

  if (gateName === "swap") {
    return [[1, 0, 0, 0], [0, 0, 1, 0], [0, 1, 0, 0], [0, 0, 0, 1]];
  }
  if (gateName === "srswap") {
    return [
      [1, 0, 0, 0],
      [0, new ComplexValue(0.5, 0.5), new ComplexValue(0.5, -0.5), 0],
      [0, new ComplexValue(0.5, -0.5), new ComplexValue(0.5, 0.5), 0],
      [0, 0, 0, 1]
    ];
  }
  if (gateName === "iswap") {
    return [
      [1, 0, 0, 0],
      [0, 0, new ComplexValue(0, 1), 0],
      [0, new ComplexValue(0, 1), 0, 0],
      [0, 0, 0, 1]
    ];
  }
  if (gateName === "xx") {
    const h = params[0] * 0.5;
    const c = Math.cos(h);
    const s = Math.sin(h);
    const mis = new ComplexValue(0, -s);
    return [[c, 0, 0, mis], [0, c, mis, 0], [0, mis, c, 0], [mis, 0, 0, c]];
  }
  if (gateName === "yy") {
    const h = params[0] * 0.5;
    const c = Math.cos(h);
    const s = Math.sin(h);
    const pis = new ComplexValue(0, s);
    const mis = new ComplexValue(0, -s);
    return [[c, 0, 0, pis], [0, c, mis, 0], [0, mis, c, 0], [pis, 0, 0, c]];
  }
  if (gateName === "zz") {
    const h = params[0] * 0.5;
    const c = Math.cos(h);
    const s = Math.sin(h);
    const em = new ComplexValue(c, -s);
    const ep = new ComplexValue(c, s);
    return [[em, 0, 0, 0], [0, ep, 0, 0], [0, 0, ep, 0], [0, 0, 0, em]];
  }
  if (gateName === "xy") {
    const h = params[0] * 0.5;
    const c = Math.cos(h);
    const s = Math.sin(h);
    const pis = new ComplexValue(0, s);
    return [[1, 0, 0, 0], [0, c, pis, 0], [0, pis, c, 0], [0, 0, 0, 1]];
  }
  if (gateName === "ms") {
    const p0 = params[0];
    const p1 = params[1];
    const a = p0 + p1;
    const b = p0 - p1;
    // -i * exp(-i*x) / sqrt2 = (-sin(x) - i*cos(x)) * SQRT1_2
    // -i * exp(+i*x) / sqrt2 = (sin(x) - i*cos(x)) * SQRT1_2
    const m03 = new ComplexValue(-Math.sin(a) * SQRT1_2, -Math.cos(a) * SQRT1_2);
    const m12 = new ComplexValue(-Math.sin(b) * SQRT1_2, -Math.cos(b) * SQRT1_2);
    const m21 = new ComplexValue(Math.sin(b) * SQRT1_2, -Math.cos(b) * SQRT1_2);
    const m30 = new ComplexValue(Math.sin(a) * SQRT1_2, -Math.cos(a) * SQRT1_2);
    return [
      [SQRT1_2, 0, 0, m03],
      [0, SQRT1_2, m12, 0],
      [0, m21, SQRT1_2, 0],
      [m30, 0, 0, SQRT1_2]
    ];
  }
  if (gateName === "ccx" || gateName === "cswap" || gateName === "csrswap") {
    const M = gateDef.matrix;
    const out = new Array(8);
    for (let r = 0; r < 8; r++) {
      const row = new Array(8);
      for (let c = 0; c < 8; c++) {
        const cell = M[r][c];
        if (typeof cell === "number") row[c] = cell;
        else if (cell === "0.5 * (1 + i)") row[c] = new ComplexValue(0.5, 0.5);
        else row[c] = new ComplexValue(0.5, -0.5);
      }
      out[r] = row;
    }
    return out;
  }

  return null;
}

function toCompatCell(re, im) {
  if (im === 0) return re;
  return new ComplexValue(re, im);
}

function flatTo2D(flat, dim) {
  const out = new Array(dim);
  for (let r = 0; r < dim; r++) {
    const row = new Array(dim);
    for (let c = 0; c < dim; c++) {
      const idx = (r * dim + c) * 2;
      row[c] = toCompatCell(flat[idx], flat[idx + 1]);
    }
    out[r] = row;
  }
  return out;
}

exports.createBasicGates = createBasicGates;
exports.resolveGateNumericParams = resolveGateNumericParams;
exports.eval1QMatrixFlat = eval1QMatrixFlat;
exports.getRawGateMatrix2D = getRawGateMatrix2D;
exports.BASIC_GATES = BASIC_GATES;
exports.QASM_GATE_ALIASES = QASM_GATE_ALIASES;
exports.QUIL_GATE_ALIASES = QUIL_GATE_ALIASES;
exports.IONQ_GATE_ALIASES = IONQ_GATE_ALIASES;

},
"math/complex-matrix.js": function(exports, __req) {
/**
 * Complex number helpers and dense square matrix utilities.
 * Matrices in compatibility methods use 2D arrays of numbers or ComplexValue objects,
 * while internal kernels consume flat interleaved Float64Array buffers.
 */

const { ComplexValue, isComplexValue, toComplex, complexAdd, complexMul } = __req("math/safe-expr.js");
const { ValidationError } = __req("errors.js");

function roundFloat(value, decimals = 14) {
  if (!decimals) return value;
  const factor = Math.pow(10, decimals);
  const rounded = Math.round((value + Number.EPSILON * (value >= 0 ? 1 : -1)) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function roundComplex(val, decimals = 14) {
  if (typeof val === "number") return roundFloat(val, decimals);
  const c = toComplex(val);
  return new ComplexValue(roundFloat(c.re, decimals), roundFloat(c.im, decimals));
}

function formatFloat(f, options = {}) {
  let val = f;
  if (options.decimalPlaces) {
    val = roundFloat(val, options.decimalPlaces);
  }
  let s = options.fixedWidth ? val.toFixed(options.decimalPlaces || 14) : String(val);
  let plusChar = options.plusChar;
  if (options.fixedWidth && !plusChar) plusChar = " ";
  if (plusChar && val >= 0) s = plusChar + s;
  return s;
}

function formatComplex2(re, im, options = {}) {
  const sre = formatFloat(re, options);
  const opt = { ...options, plusChar: "+" };
  const sim = formatFloat(im, opt);
  let output = sre + sim + (options.iotaChar || "i");
  if (options.complexInBraces) output = `(${output})`;
  return output;
}

function multiplySquareMatrices(m1, m2) {
  const len = m1.length;
  const res = new Array(len);
  for (let r = 0; r < len; r++) {
    const row = new Array(len);
    for (let c = 0; c < len; c++) {
      let acc = 0;
      for (let k = 0; k < len; k++) {
        const a = m1[r][k];
        const b = m2[k][c];
        if (a && b) {
          const prod = complexMul(a, b);
          acc = acc ? complexAdd(acc, prod) : prod;
        }
      }
      row[c] = acc;
    }
    res[r] = row;
  }
  return res;
}

/**
 * Convert a 2D matrix of numbers / ComplexValues (MSB-first row-major as in QuantumCircuit)
 * into a flat interleaved Float64Array [re, im, re, im, ...] in row-major order.
 * @param {Array<Array<number|ComplexValue>>} M
 * @returns {Float64Array}
 */
function matrix2DToFlat(M) {
  const dim = M.length;
  const out = new Float64Array(dim * dim * 2);
  for (let r = 0; r < dim; r++) {
    const row = M[r];
    if (!Array.isArray(row) || row.length !== dim) {
      throw new ValidationError(`Expected ${dim}x${dim} square matrix.`);
    }
    for (let c = 0; c < dim; c++) {
      const val = row[c];
      const off = (r * dim + c) * 2;
      if (typeof val === "number") {
        if (!Number.isFinite(val)) throw new ValidationError("Non-finite matrix entry.");
        out[off] = val;
        out[off + 1] = 0;
      } else if (isComplexValue(val)) {
        if (!Number.isFinite(val.re) || !Number.isFinite(val.im)) {
          throw new ValidationError("Non-finite complex matrix entry.");
        }
        out[off] = val.re;
        out[off + 1] = val.im;
      } else if (val === 0 || val === undefined || val === null) {
        out[off] = 0;
        out[off + 1] = 0;
      } else {
        throw new ValidationError(`Invalid matrix entry of type ${typeof val}.`);
      }
    }
  }
  return out;
}

/**
 * Permute qubit order of a 2^k x 2^k flat matrix from MSB-first (`wires[0]` = MSB)
 * to LSB-first (`wires[0]` = bit 0) or vice versa (involution for pure bit-reversal!).
 * @param {Float64Array} flat
 * @param {number} k
 * @returns {Float64Array}
 */
function reverseMatrixQubits(flat, k) {
  if (k <= 1) return flat;
  const dim = 1 << k;
  const out = new Float64Array(dim * dim * 2);
  const rev = new Int32Array(dim);
  for (let i = 0; i < dim; i++) {
    let r = 0;
    for (let b = 0; b < k; b++) {
      if (i & (1 << b)) r |= (1 << (k - 1 - b));
    }
    rev[i] = r;
  }
  for (let r = 0; r < dim; r++) {
    const rr = rev[r];
    for (let c = 0; c < dim; c++) {
      const cc = rev[c];
      const src = (r * dim + c) * 2;
      const dst = (rr * dim + cc) * 2;
      out[dst] = flat[src];
      out[dst + 1] = flat[src + 1];
    }
  }
  return out;
}

/**
 * Multiply two flat row-major interleaved 2^k x 2^k matrices: C = A * B.
 */
function multiplyFlatMatrices(A, B, dim) {
  const C = new Float64Array(dim * dim * 2);
  for (let r = 0; r < dim; r++) {
    const rOff = r * dim;
    for (let k = 0; k < dim; k++) {
      const aOff = (rOff + k) * 2;
      const ar = A[aOff];
      const ai = A[aOff + 1];
      if (ar === 0 && ai === 0) continue;
      const kOff = k * dim;
      for (let c = 0; c < dim; c++) {
        const bOff = (kOff + c) * 2;
        const br = B[bOff];
        const bi = B[bOff + 1];
        const cOff = (rOff + c) * 2;
        C[cOff] += ar * br - ai * bi;
        C[cOff + 1] += ar * bi + ai * br;
      }
    }
  }
  return C;
}

function isIdentityMatrix(m, precision = 12) {
  const tol = Math.pow(10, -precision);
  for (let r = 0; r < m.length; r++) {
    for (let c = 0; c < m[r].length; c++) {
      const v = toComplex(m[r][c]);
      const target = r === c ? 1 : 0;
      if (Math.abs(v.re - target) > tol || Math.abs(v.im) > tol) {
        return false;
      }
    }
  }
  return true;
}

function isUnitaryMatrix(U, precision = 12) {
  if (!Array.isArray(U) || U.length === 0) return false;
  const n = U.length;
  const tol = Math.pow(10, -precision);
  for (let i = 0; i < n; i++) {
    if (!Array.isArray(U[i]) || U[i].length !== n) return false;
  }
  // Check U * U^\dagger == I directly without allocating conjugate transpose matrix
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      let sumRe = 0;
      let sumIm = 0;
      for (let k = 0; k < n; k++) {
        const a = toComplex(U[r][k]);
        const b = toComplex(U[c][k]);
        // a * conj(b)
        sumRe += a.re * b.re + a.im * b.im;
        sumIm += a.im * b.re - a.re * b.im;
      }
      const target = r === c ? 1 : 0;
      if (Math.abs(sumRe - target) > tol || Math.abs(sumIm) > tol) {
        return false;
      }
    }
  }
  return true;
}

function isHermitianMatrix(H, precision = 12) {
  if (!Array.isArray(H) || H.length === 0) return false;
  const n = H.length;
  const tol = Math.pow(10, -precision);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const a = toComplex(H[r][c]);
      const b = toComplex(H[c][r]);
      if (Math.abs(a.re - b.re) > tol || Math.abs(a.im + b.im) > tol) {
        return false;
      }
    }
  }
  return true;
}

function matrixDiff(m1, m2) {
  let diff = 0;
  for (let r = 0; r < m1.length; r++) {
    for (let c = 0; c < m1[r].length; c++) {
      const a = toComplex(m1[r][c] || 0);
      const b = toComplex(m2[r][c] || 0);
      diff += Math.hypot(a.re - b.re, a.im - b.im);
    }
  }
  return diff;
}

function eulerAnglesZYZ(U) {
  const u00 = toComplex(U[0][0]);
  const u01 = toComplex(U[0][1]);
  const u10 = toComplex(U[1][0]);
  const u11 = toComplex(U[1][1]);
  // det = u00*u11 - u01*u10
  const det = new ComplexValue(
    (u00.re * u11.re - u00.im * u11.im) - (u01.re * u10.re - u01.im * u10.im),
    (u00.re * u11.im + u00.im * u11.re) - (u01.re * u10.im + u01.im * u10.re)
  );
  const detMag = det.abs();
  const detArg = det.arg();
  const scale = detMag > 0 ? 1 / Math.sqrt(detMag) : 1;
  const phase = 0.5 * detArg;
  const cPhase = new ComplexValue(scale * Math.cos(-phase), scale * Math.sin(-phase));
  const s00 = complexMul(cPhase, u00);
  const s10 = complexMul(cPhase, u10);
  const s11 = complexMul(cPhase, u11);
  const theta = 2 * Math.atan2(s10.abs(), s00.abs());
  const phiPlusLam = s11.arg();
  const phiMinusLam = s10.arg();
  return {
    theta,
    phi: phiPlusLam + phiMinusLam,
    lambda: phiPlusLam - phiMinusLam,
    phase
  };
}

exports.roundFloat = roundFloat;
exports.roundComplex = roundComplex;
exports.formatFloat = formatFloat;
exports.formatComplex2 = formatComplex2;
exports.multiplySquareMatrices = multiplySquareMatrices;
exports.matrix2DToFlat = matrix2DToFlat;
exports.reverseMatrixQubits = reverseMatrixQubits;
exports.multiplyFlatMatrices = multiplyFlatMatrices;
exports.isIdentityMatrix = isIdentityMatrix;
exports.isUnitaryMatrix = isUnitaryMatrix;
exports.isHermitianMatrix = isHermitianMatrix;
exports.matrixDiff = matrixDiff;
exports.eulerAnglesZYZ = eulerAnglesZYZ;

},
"ir/circuit-ir.js": function(exports, __req) {
/**
 * Flat Circuit Intermediate Representation (IR) and zero-serialization compiler
 * from QuantumCircuit gate grid directly to optimized kernel operations.
 */

const { eval1QMatrixFlat, resolveGateNumericParams } = __req("ir/gate-definitions.js");
const { evalMathString, substituteParamsInExpr } = __req("math/safe-expr.js");
const { matrix2DToFlat, reverseMatrixQubits } = __req("math/complex-matrix.js");
const { UnsupportedOperationError, ValidationError } = __req("errors.js");

const SQRT1_2 = Math.SQRT1_2;

/**
 * Convert a 2x2 row-major matrix into a 4x4 controlled row-major matrix or extract 2x2 directly.
 */
function evalGateToIR(gateName, gateDef, wires, options, globalVars, reverseBitOrder, numQubits) {
  const mapWire = (w) => {
    if (!Number.isInteger(w) || w < 0 || w >= numQubits) {
      throw new ValidationError(`Invalid qubit index ${w} for ${numQubits}-qubit circuit.`);
    }
    return reverseBitOrder ? (numQubits - 1) - w : w;
  };

  if (gateName === "barrier") {
    return { kind: "barrier", qubits: wires.map(mapWire) };
  }

  if (gateName === "reset") {
    if (wires.length !== 1) {
      throw new ValidationError(`"reset" gate expects 1 qubit, got ${wires.length}.`);
    }
    return { kind: "reset", q: mapWire(wires[0]), qubits: [mapWire(wires[0])] };
  }

  if (gateName === "measure") {
    if (wires.length !== 1) {
      throw new ValidationError(`"measure" gate expects 1 qubit, got ${wires.length}.`);
    }
    if (!options || !options.creg || !options.creg.name || options.creg.bit === undefined) {
      throw new ValidationError('Error: "measure" gate requires destination.');
    }
    const cbit = parseInt(options.creg.bit, 10);
    if (!Number.isInteger(cbit) || cbit < 0) {
      throw new ValidationError(`Invalid classical bit index "${options.creg.bit}".`);
    }
    const q = mapWire(wires[0]);
    return {
      kind: "measure",
      q,
      wire: wires[0],
      qubits: [q],
      creg: String(options.creg.name),
      cbit
    };
  }

  const expectedQubits = gateDef.qubits || (gateDef.matrix ? Math.round(Math.log2(gateDef.matrix.length)) : 1);
  if (wires.length !== expectedQubits) {
    throw new ValidationError(`Gate "${gateName}" expects ${expectedQubits} qubit(s), got ${wires.length}.`);
  }

  // Ensure distinct wires for multi-qubit gates
  if (expectedQubits > 1) {
    for (let i = 0; i < wires.length; i++) {
      for (let j = i + 1; j < wires.length; j++) {
        if (wires[i] === wires[j]) {
          throw new ValidationError(`Gate "${gateName}" has duplicate qubit index ${wires[i]}.`);
        }
      }
    }
  }

  const p = resolveGateNumericParams(gateDef, options, globalVars);
  const mq = wires.map(mapWire);

  // Single-qubit specialized lowering
  switch (gateName) {
    case "id":
      return { kind: "nop", qubits: [mq[0]] };
    case "x":
      return { kind: "x", q: mq[0], qubits: [mq[0]] };
    case "y":
      return { kind: "y", q: mq[0], qubits: [mq[0]] };
    case "z":
      return { kind: "z", q: mq[0], qubits: [mq[0]] };
    case "h":
      return { kind: "h", q: mq[0], qubits: [mq[0]] };
    case "s":
    case "r2":
      return { kind: "s", q: mq[0], qubits: [mq[0]] };
    case "sdg":
      return { kind: "sdg", q: mq[0], qubits: [mq[0]] };
    case "t":
    case "r4":
      return { kind: "phase1q", q: mq[0], qubits: [mq[0]], cosL: SQRT1_2, sinL: SQRT1_2 };
    case "tdg":
      return { kind: "phase1q", q: mq[0], qubits: [mq[0]], cosL: SQRT1_2, sinL: -SQRT1_2 };
    case "r8": {
      const a = Math.PI / 8;
      return { kind: "phase1q", q: mq[0], qubits: [mq[0]], cosL: Math.cos(a), sinL: Math.sin(a) };
    }
    case "u1": {
      const lam = p[0];
      return { kind: "phase1q", q: mq[0], qubits: [mq[0]], cosL: Math.cos(lam), sinL: Math.sin(lam) };
    }
    case "rx": {
      const h = p[0] * 0.5;
      return { kind: "rx", q: mq[0], qubits: [mq[0]], c: Math.cos(h), s: Math.sin(h) };
    }
    case "ry": {
      const h = p[0] * 0.5;
      return { kind: "ry", q: mq[0], qubits: [mq[0]], c: Math.cos(h), s: Math.sin(h) };
    }
    case "rz":
    case "vz": {
      const h = p[0] * 0.5;
      return { kind: "rz", q: mq[0], qubits: [mq[0]], c: Math.cos(h), s: Math.sin(h) };
    }
    case "srn":
    case "srndg":
    case "u2":
    case "u3":
    case "gpi":
    case "gpi2": {
      const mat = eval1QMatrixFlat(gateName, p);
      return { kind: "u2x2", q: mq[0], qubits: [mq[0]], mat };
    }

    // Two-qubit specialized lowering
    case "cx":
      return { kind: "cx", ctrl: mq[0], tgt: mq[1], qubits: [mq[0], mq[1]] };
    case "cz":
      return { kind: "cz", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]] };
    case "swap":
      return { kind: "swap", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]] };
    case "cs":
    case "cr2":
      return { kind: "cp", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], cosL: 0, sinL: 1 };
    case "csdg":
      return { kind: "cp", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], cosL: 0, sinL: -1 };
    case "ct":
    case "cr4":
      return { kind: "cp", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], cosL: SQRT1_2, sinL: SQRT1_2 };
    case "ctdg":
      return { kind: "cp", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], cosL: SQRT1_2, sinL: -SQRT1_2 };
    case "cr8": {
      const a = Math.PI / 8;
      return { kind: "cp", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], cosL: Math.cos(a), sinL: Math.sin(a) };
    }
    case "cu1": {
      const lam = p[0];
      return { kind: "cp", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], cosL: Math.cos(lam), sinL: Math.sin(lam) };
    }
    case "cy":
    case "ch":
    case "csrn":
    case "crx":
    case "cry":
    case "crz":
    case "cu2":
    case "cu3": {
      const subName = gateName.slice(1);
      const mat = eval1QMatrixFlat(subName, p);
      return {
        kind: "cu2x2",
        ctrls: [mq[0]],
        tgt: mq[1],
        allQubits: [mq[0], mq[1]],
        onesMask: 1 << mq[0],
        qubits: [mq[0], mq[1]],
        mat
      };
    }
    case "iswap":
      return {
        kind: "sub0110",
        q0: mq[0],
        q1: mq[1],
        qubits: [mq[0], mq[1]],
        mat: new Float64Array([0, 0, 0, 1, 0, 1, 0, 0])
      };
    case "srswap":
      return {
        kind: "sub0110",
        q0: mq[0],
        q1: mq[1],
        qubits: [mq[0], mq[1]],
        mat: new Float64Array([0.5, 0.5, 0.5, -0.5, 0.5, -0.5, 0.5, 0.5])
      };
    case "xy": {
      const h = p[0] * 0.5;
      const c = Math.cos(h);
      const s = Math.sin(h);
      return {
        kind: "sub0110",
        q0: mq[0],
        q1: mq[1],
        qubits: [mq[0], mq[1]],
        mat: new Float64Array([c, 0, 0, s, 0, s, c, 0])
      };
    }
    case "xx": {
      const h = p[0] * 0.5;
      return { kind: "xx", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], c: Math.cos(h), s: Math.sin(h) };
    }
    case "yy": {
      const h = p[0] * 0.5;
      return { kind: "yy", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], c: Math.cos(h), s: Math.sin(h) };
    }
    case "zz": {
      const h = p[0] * 0.5;
      return { kind: "zz", q0: mq[0], q1: mq[1], qubits: [mq[0], mq[1]], c: Math.cos(h), s: Math.sin(h) };
    }
    case "ms": {
      const p0 = p[0], p1 = p[1];
      const a = p0 + p1, b = p0 - p1;
      const msFlatMSB = new Float64Array([
        SQRT1_2, 0, 0, 0, 0, 0, -Math.sin(a) * SQRT1_2, -Math.cos(a) * SQRT1_2,
        0, 0, SQRT1_2, 0, -Math.sin(b) * SQRT1_2, -Math.cos(b) * SQRT1_2, 0, 0,
        0, 0, Math.sin(b) * SQRT1_2, -Math.cos(b) * SQRT1_2, SQRT1_2, 0, 0, 0,
        Math.sin(a) * SQRT1_2, -Math.cos(a) * SQRT1_2, 0, 0, 0, 0, SQRT1_2, 0
      ]);
      // Convert wires[0]=MSB -> LSB-first [mq[1], mq[0]]
      return { kind: "matn", qubits: [mq[1], mq[0]], mat: msFlatMSB };
    }

    // Three-qubit specialized lowering
    case "ccx":
      return { kind: "ccx", c0: mq[0], c1: mq[1], tgt: mq[2], qubits: [mq[0], mq[1], mq[2]] };
    case "cswap":
      return { kind: "cswap", ctrl: mq[0], q0: mq[1], q1: mq[2], qubits: [mq[0], mq[1], mq[2]] };
    case "csrswap": {
      const matMSB = new Float64Array(64 * 2);
      for (let i = 0; i < 8; i++) {
        if (i === 5) {
          matMSB[(5 * 8 + 5) * 2] = 0.5; matMSB[(5 * 8 + 5) * 2 + 1] = 0.5;
          matMSB[(5 * 8 + 6) * 2] = 0.5; matMSB[(5 * 8 + 6) * 2 + 1] = -0.5;
        } else if (i === 6) {
          matMSB[(6 * 8 + 5) * 2] = 0.5; matMSB[(6 * 8 + 5) * 2 + 1] = -0.5;
          matMSB[(6 * 8 + 6) * 2] = 0.5; matMSB[(6 * 8 + 6) * 2 + 1] = 0.5;
        } else {
          matMSB[(i * 8 + i) * 2] = 1;
        }
      }
      return { kind: "matn", qubits: [mq[2], mq[1], mq[0]], mat: matMSB };
    }

    default: {
      // Custom-registered matrix gate
      if (gateDef.matrix && gateDef.matrix.length) {
        const flatMSB = matrix2DToFlat(gateDef.matrix);
        const lsbQubits = mq.slice(0).reverse();
        return { kind: "matn", qubits: lsbQubits, mat: flatMSB };
      }
      throw new UnsupportedOperationError(`Unsupported gate "${gateName}".`);
    }
  }
}

/**
 * Resolve global circuit parameters into numeric scalars.
 */
function evaluateGlobalParams(rawGlobalParams) {
  const out = {};
  if (!rawGlobalParams) return out;
  for (const key of Object.keys(rawGlobalParams)) {
    const val = rawGlobalParams[key];
    if (val !== undefined && val !== null) {
      out[key] = evalMathString(val, out);
    }
  }
  return out;
}

/**
 * Compile a QuantumCircuit gate grid directly into a flat sequence of IR operations
 * (expanding custom gates in-memory with zero JSON round-tripping).
 */
function compileCircuitToIR(circuit, options = {}) {
  const numQubits = circuit.numQubits;
  const reverseBitOrder = !!circuit.reverseBitOrder;
  const globalVars = evaluateGlobalParams(circuit.options && circuit.options.params);

  // Check if any non-measure gate follows a measure (mid-circuit measurement rule)
  const numCols = circuit.numCols();
  const hasNonMeasureAfter = computeHasNonMeasureAfter(circuit.gates, numQubits, numCols);

  const ops = [];
  const basicGates = circuit.basicGates;
  const customGates = circuit.customGates || {};

  function emitGate(gateName, wires, gateOptions, col, wire, topLevel, paramScope) {
    const cond = gateOptions && gateOptions.condition && gateOptions.condition.creg
      ? { creg: gateOptions.condition.creg, value: gateOptions.condition.value }
      : null;

    // Fast path for auto-generated multi-controlled gates (`mcx_*` / `mcu1_*`) when unmodified
    const customDef = customGates[gateName];
    if (!basicGates[gateName] && customDef) {
      if (customDef._fastMCInfo && (customDef._fastMCInfo.kind === "mcx" || customDef._fastMCInfo.kind === "mcu1")) {
        const info = customDef._fastMCInfo;
        const mapW = (w) => {
          if (!Number.isInteger(w) || w < 0 || w >= numQubits) {
            throw new ValidationError(`Invalid qubit index ${w} for "${gateName}" in ${numQubits}-qubit circuit.`);
          }
          return reverseBitOrder ? (numQubits - 1) - w : w;
        };
        const ctrls = [];
        let onesMask = 0;
        for (let i = 0; i < info.ctrlPolarity.length; i++) {
          const mw = mapW(wires[i]);
          ctrls.push(mw);
          if (info.ctrlPolarity[i]) onesMask |= (1 << mw);
        }
        const tgt = mapW(wires[wires.length - 1]);
        const allQubits = ctrls.concat([tgt]);
        if (info.kind === "mcx") {
          ops.push({
            kind: "mcx",
            ctrls,
            tgt,
            allQubits,
            onesMask,
            ctrlValMask: info.ctrlMask,
            qubits: allQubits,
            condition: cond,
            col: topLevel ? col : -1,
            wire: topLevel ? wire : -1
          });
        } else {
          const customVars = { ...globalVars, ...paramScope };
          const pObj = (gateOptions && gateOptions.params) || {};
          const rawLam = pObj.lambda !== undefined ? pObj.lambda : (Array.isArray(pObj) ? pObj[0] : 0);
          const lamStr = typeof rawLam === "string" ? substituteParamsInExpr(rawLam, paramScope) : rawLam;
          const lam = evalMathString(lamStr ?? 0, customVars);
          ops.push({
            kind: "cu2x2",
            ctrls,
            tgt,
            allQubits,
            onesMask,
            ctrlValMask: info.ctrlMask,
            qubits: allQubits,
            mat: new Float64Array([1, 0, 0, 0, 0, 0, Math.cos(lam), Math.sin(lam)]),
            condition: cond,
            col: topLevel ? col : -1,
            wire: topLevel ? wire : -1
          });
        }
        return;
      }

      // Custom matrix-defined gate (registered via registerGate(name, { matrix, params }))
      if (customDef.matrix && Array.isArray(customDef.matrix) && customDef.matrix.length && (!customDef.gates || !customDef.gates.length)) {
        const customVars = { ...globalVars, ...paramScope };
        const pObj = (gateOptions && gateOptions.params) || {};
        if (Array.isArray(customDef.params)) {
          for (let i = 0; i < customDef.params.length; i++) {
            const pName = customDef.params[i];
            const raw = Array.isArray(pObj) ? pObj[i] : pObj[pName];
            if (raw !== undefined) {
              customVars[pName] = evalMathString(typeof raw === "string" ? substituteParamsInExpr(raw, paramScope) : raw, customVars);
            }
          }
        }
        const evaledMatrix = customDef.matrix.map((row) =>
          row.map((cell) => (typeof cell === "string" ? evalMathString(cell, customVars) : cell))
        );
        const flatMSB = matrix2DToFlat(evaledMatrix);
        const mapW = (w) => {
          if (!Number.isInteger(w) || w < 0 || w >= numQubits) {
            throw new ValidationError(`Invalid qubit index ${w} for "${gateName}" in ${numQubits}-qubit circuit.`);
          }
          return reverseBitOrder ? (numQubits - 1) - w : w;
        };
        const mq = wires.map(mapW);
        const expectedQ = Math.round(Math.log2(evaledMatrix.length));
        if (mq.length !== expectedQ) {
          throw new ValidationError(`Gate "${gateName}" expects ${expectedQ} qubit(s), got ${mq.length}.`);
        }
        if (expectedQ === 1) {
          ops.push({
            kind: "u2x2",
            q: mq[0],
            qubits: [mq[0]],
            mat: flatMSB,
            condition: cond,
            col: topLevel ? col : -1,
            wire: topLevel ? wire : -1
          });
        } else {
          ops.push({
            kind: "matn",
            qubits: mq.slice(0).reverse(),
            mat: flatMSB,
            condition: cond,
            col: topLevel ? col : -1,
            wire: topLevel ? wire : -1
          });
        }
        return;
      }

      // Expand custom gate circuit inline
      const subGates = customDef.gates || [];
      const subNumQubits = customDef.numQubits || subGates.length;
      const subCols = subGates.length && subGates[0] ? subGates[0].length : 0;
      const subParamNames = customDef.params || [];
      const subScope = { ...paramScope };
      const parentParams = (gateOptions && gateOptions.params) || {};
      for (const pName of subParamNames) {
        if (parentParams[pName] !== undefined) {
          subScope[pName] = typeof parentParams[pName] === "string"
            ? substituteParamsInExpr(parentParams[pName], paramScope)
            : parentParams[pName];
        }
      }

      for (let sc = 0; sc < subCols; sc++) {
        for (let sw = 0; sw < subNumQubits; sw++) {
          const sg = subGates[sw][sc];
          if (!sg || sg.connector !== 0) continue;
          const sgWires = [];
          for (let ww = 0; ww < subNumQubits; ww++) {
            const cell = subGates[ww][sc];
            if (cell && cell.id === sg.id) {
              sgWires[cell.connector] = wires[ww];
            }
          }
          const mergedOpts = { ...(sg.options || {}) };
          if (sg.options && sg.options.params) {
            const resolvedParams = {};
            for (const [k, v] of Object.entries(sg.options.params)) {
              resolvedParams[k] = typeof v === "string" ? substituteParamsInExpr(v, subScope) : v;
            }
            mergedOpts.params = resolvedParams;
          }
          if (cond) mergedOpts.condition = cond;
          emitGate(sg.name, sgWires, mergedOpts, col, wire, false, subScope);
        }
      }
      return;
    }

    const gateDef = basicGates[gateName];
    if (!gateDef) {
      throw new UnsupportedOperationError(`Unknown gate "${gateName}".`);
    }

    const op = evalGateToIR(gateName, gateDef, wires, gateOptions, { ...globalVars, ...paramScope }, reverseBitOrder, numQubits);
    op.condition = cond;
    op.col = topLevel ? col : -1;
    op.wire = topLevel ? wire : -1;

    if (op.kind === "measure") {
      op.doReset = !!options.strictMode || !!circuit.measureResetsQubit ||
        (topLevel && hasNonMeasureAfter[col * numQubits + wire]);
    }
    ops.push(op);
  }

  for (let col = 0; col < numCols; col++) {
    for (let wire = 0; wire < numQubits; wire++) {
      const cell = circuit.gates[wire][col];
      if (!cell || cell.connector !== 0) continue;
      const wires = [];
      const id = cell.id;
      for (let w = 0; w < numQubits; w++) {
        const c = circuit.gates[w][col];
        if (c && c.id === id) {
          wires[c.connector] = w;
        }
      }
      emitGate(cell.name, wires, cell.options || {}, col, wire, true, {});
    }
  }

  return ops;
}

function computeHasNonMeasureAfter(gates, numQubits, numCols) {
  const table = new Uint8Array(numCols * numQubits);
  let seenNonMeasure = false;
  for (let col = numCols - 1; col >= 0; col--) {
    for (let row = numQubits - 1; row >= 0; row--) {
      table[col * numQubits + row] = seenNonMeasure ? 1 : 0;
      const g = gates[row][col];
      if (g && g.name !== "measure") {
        seenNonMeasure = true;
      }
    }
  }
  return table;
}

exports.evaluateGlobalParams = evaluateGlobalParams;
exports.compileCircuitToIR = compileCircuitToIR;

},
"kernels/wasm-bytes.js": function(exports, __req) {
/**
 * Auto-generated precompiled WebAssembly statevector kernel binaries.
 * Built by scripts/build-wasm.js via wabt. Zero runtime dependencies.
 */

const WASM_BASE64 = Object.freeze({
  simd: "AGFzbQEAAAABTApgAn9/AX9gBH9/f38AYAZ/f3x8f38AYAV/f39/fwBgB39/f3x8f38AYAZ/f39/f38AYAN/f38BfGAEf39/fwF8YAR/fH9/AGABfwACDwEDZW52Bm1lbW9yeQIAAQMxMAABAQECAQICAgEDAwMEBQUFAQMGBwgBAQECAgICAQEJAwkJAwMEAwUFBQMBAwYHCAeNBi4LYXBwbHlfeF9mNjQAAQthcHBseV95X2Y2NAACC2FwcGx5X3pfZjY0AAMPYXBwbHlfcGhhc2VfZjY0AAQLYXBwbHlfaF9mNjQABQxhcHBseV9yeF9mNjQABgxhcHBseV9yeV9mNjQABwxhcHBseV9yel9mNjQACA5hcHBseV91MngyX2Y2NAAJDmFwcGx5X3N3YXBfZjY0AAoMYXBwbHlfY3hfZjY0AAsMYXBwbHlfY3pfZjY0AAwMYXBwbHlfY3BfZjY0AA0NYXBwbHlfbWN4X2Y2NAAOD2FwcGx5X2Nzd2FwX2Y2NAAPGWFwcGx5X2NvbnRyb2xsZWRfdTJ4Ml9mNjQAEBBhcHBseV9kaWFnX25fZjY0ABEPYXBwbHlfbWF0X25fZjY0ABISc3VtX3Byb2JfcmFuZ2VfZjY0ABMPcXViaXRfcHJvYjFfZjY0ABQPc2NhbGVfcmFuZ2VfZjY0ABULYXBwbHlfeF9mMzIAFgthcHBseV95X2YzMgAXC2FwcGx5X3pfZjMyABgPYXBwbHlfcGhhc2VfZjMyABkMYXBwbHlfcnhfZjMyABoMYXBwbHlfcnlfZjMyABsMYXBwbHlfcnpfZjMyABwLYXBwbHlfaF9mMzIAHQ5hcHBseV91MngyX2YzMgAeDmV4cGFuZF9tYXRfZjY0AB8QYXBwbHlfbWF0XzJxX2Y2NAAgDmV4cGFuZF9tYXRfZjMyACIOYXBwbHlfc3dhcF9mMzIAIwxhcHBseV9jeF9mMzIAJAxhcHBseV9jcF9mMzIAJQxhcHBseV9jel9mMzIAJg9hcHBseV9jc3dhcF9mMzIAJw1hcHBseV9tY3hfZjMyACgZYXBwbHlfY29udHJvbGxlZF91MngyX2YzMgApEGFwcGx5X21hdF8ycV9mMzIAKhBhcHBseV9kaWFnX25fZjMyACsPYXBwbHlfbWF0X25fZjMyACwSc3VtX3Byb2JfcmFuZ2VfZjMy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IA0gC3JBBHRqIRAgACANIAogC3JyQQR0aiERIA79AAQAIRIgD/0ABAAhEyAQ/QAEACEUIBH9AAQAIRUgEiAS/Q0ICQoLDA0ODwABAgMEBQYHIRYgEyAT/Q0ICQoLDA0ODwABAgMEBQYHIRcgFCAU/Q0ICQoLDA0ODwABAgMEBQYHIRggFSAV/Q0ICQoLDA0ODwABAgMEBQYHIRkgDiASQQD9AASALP3yASAWQQD9AASQLP3yAf3wASATQQD9AASgLP3yASAXQQD9AASwLP3yAf3wAf3wASAUQQD9AATALP3yASAYQQD9AATQLP3yAf3wASAVQQD9AATgLP3yASAZQQD9AATwLP3yAf3wAf3wAf3wAf0LBAAgDyASQQD9AASALf3yASAWQQD9AASQLf3yAf3wASATQQD9AASgLf3yASAXQQD9AASwLf3yAf3wAf3wASAUQQD9AATALf3yASAYQQD9AATQLf3yAf3wASAVQQD9AATgLf3yASAZQQD9AATwLf3yAf3wAf3wAf3wAf0LBAAgECASQQD9AASALv3yASAWQQD9AASQLv3yAf3wASATQQD9AASgLv3yASAXQQD9AASwLv3yAf3wAf3wASAUQQD9AATALv3yASAYQQD9AATQLv3yAf3wASAVQQD9AATgLv3yASAZQQD9AATwLv3yAf3wAf3wAf3wAf0LBAAgESASQQD9AASAL/3yASAWQQD9AASQL/3yAf3wASATQQD9AASgL/3yASAXQQD9AASwL/3yAf3wAf3wASAUQQD9AATAL/3yASAYQQD9AATQL/3yAf3wASAVQQD9AATgL/3yASAZQQD9AATwL/3yAf3wAf3wAf3wAf0LBAAgDEEBaiEMDAALCwtlAgN/An1BACEBAkADQCABIABPDQFBACABQQR0aiECQYAsIAFBBXRqIQMgAisDALYhBCACKwMItiEFIAMgBP0T/QsEACADIAX9EyAFjP0gACAFjP0gAv0LBBAgAUEBaiEBDAALCwsGACAAECELvAECC38BfiABIAJJBEAgASEFIAIhBgUgAiEFIAEhBgtBASAFdEEBayEHQQEgBkEBa3RBAWsgB3MhCEF/QQEgBkEBa3RBAWtzIQlBASABdCEKQQEgAnQhCyADIQwCQANAIAwgBE8NASAMIAlxQQJ0IAwgCHFBAXRyIAwgB3FyIQ0gACAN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",
  simdThreads: "AGFzbQEAAAABTApgAn9/AX9gBH9/f38AYAZ/f3x8f38AYAV/f39/fwBgB39/f3x8f38AYAZ/f39/f38AYAN/f38BfGAEf39/fwF8YAR/fH9/AGABfwACEgEDZW52Bm1lbW9yeQIDAYCABAMxMAABAQECAQICAgEDAwMEBQUFAQMGBwgBAQECAgICAQEJAwkJAwMEAwUFBQMBAwYHCAeNBi4LYXBwbHlfeF9mNjQAAQthcHBseV95X2Y2NAACC2FwcGx5X3pfZjY0AAMPYXBwbHlfcGhhc2VfZjY0AAQLYXBwbHlfaF9mNjQABQxhcHBseV9yeF9mNjQABgxhcHBseV9yeV9mNjQABwxhcHBseV9yel9mNjQACA5hcHBseV91MngyX2Y2NAAJDmFwcGx5X3N3YXBfZjY0AAoMYXBwbHlfY3hfZjY0AAsMYXBwbHlfY3pfZjY0AAwMYXBwbHlfY3BfZjY0AA0NYXBwbHlfbWN4X2Y2NAAOD2FwcGx5X2Nzd2FwX2Y2NAAPGWFwcGx5X2NvbnRyb2xsZWRfdTJ4Ml9mNjQAEBBhcHBseV9kaWFnX25fZjY0ABEPYXBwbHlfbWF0X25fZjY0ABISc3VtX3Byb2JfcmFuZ2VfZjY0ABMPcXViaXRfcHJvYjFfZjY0ABQPc2NhbGVfcmFuZ2VfZjY0ABULYXBwbHlfeF9mMzIAFgthcHBseV95X2YzMgAXC2FwcGx5X3pfZjMyABgPYXBwbHlfcGhhc2VfZjMyABkMYXBwbHlfcnhfZjMyABoMYXBwbHlfcnlfZjMyABsMYXBwbHlfcnpfZjMyABwLYXBwbHlfaF9mMzIAHQ5hcHBseV91MngyX2YzMgAeDmV4cGFuZF9tYXRfZjY0AB8QYXBwbHlfbWF0XzJxX2Y2NAAgDmV4cGFuZF9tYXRfZjMyACIOYXBwbHlfc3dhcF9mMzIAIwxhcHBseV9jeF9mMzIAJAxhcHBseV9jcF9mMzIAJQxhcHBseV9jel9mMzIAJg9hcHBseV9jc3dhcF9mMzIAJw1hcHBseV9tY3hfZjMyACgZYXBwbHlfY29udHJvbGxlZF91MngyX2YzMgApEGFwcGx5X21hdF8ycV9mMzIAKhBhcHBseV9kaWFnX25fZjMyACsPYXBwbHlfbWF0X25fZjMyACwSc3VtX3Byb2JfcmFuZ2Vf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DyAAIA0gC3JBBHRqIRAgACANIAogC3JyQQR0aiERIA79AAQAIRIgD/0ABAAhEyAQ/QAEACEUIBH9AAQAIRUgEiAS/Q0ICQoLDA0ODwABAgMEBQYHIRYgEyAT/Q0ICQoLDA0ODwABAgMEBQYHIRcgFCAU/Q0ICQoLDA0ODwABAgMEBQYHIRggFSAV/Q0ICQoLDA0ODwABAgMEBQYHIRkgDiASQQD9AASALP3yASAWQQD9AASQLP3yAf3wASATQQD9AASgLP3yASAXQQD9AASwLP3yAf3wAf3wASAUQQD9AATALP3yASAYQQD9AATQLP3yAf3wASAVQQD9AATgLP3yASAZQQD9AATwLP3yAf3wAf3wAf3wAf0LBAAgDyASQQD9AASALf3yASAWQQD9AASQLf3yAf3wASATQQD9AASgLf3yASAXQQD9AASwLf3yAf3wAf3wASAUQQD9AATALf3yASAYQQD9AATQLf3yAf3wASAVQQD9AATgLf3yASAZQQD9AATwLf3yAf3wAf3wAf3wAf0LBAAgECASQQD9AASALv3yASAWQQD9AASQLv3yAf3wASATQQD9AASgLv3yASAXQQD9AASwLv3yAf3wAf3wASAUQQD9AATALv3yASAYQQD9AATQLv3yAf3wASAVQQD9AATgLv3yASAZQQD9AATwLv3yAf3wAf3wAf3wAf0LBAAgESASQQD9AASAL/3yASAWQQD9AASQL/3yAf3wASATQQD9AASgL/3yASAXQQD9AASwL/3yAf3wAf3wASAUQQD9AATAL/3yASAYQQD9AATQL/3yAf3wASAVQQD9AATgL/3yASAZQQD9AATwL/3yAf3wAf3wAf3wAf0LBAAgDEEBaiEMDAALCwtlAgN/An1BACEBAkADQCABIABPDQFBACABQQR0aiECQYAsIAFBBXRqIQMgAisDALYhBCACKwMItiEFIAMgBP0T/QsEACADIAX9EyAFjP0gACAFjP0gAv0LBBAgAUEBaiEBDAALCwsGACAAECELvAECC38BfiABIAJJBEAgASEFIAIhBgUgAiEFIAEhBgtBASAFdEEBayEHQQEgBkEBa3RBAWsgB3MhCEF/QQEgBkEBa3RBAWtzIQlBASABdCEKQQEgAnQhCyADIQwCQANAIAwgBE8NASAMIAlxQQJ0IAwgCHFBAXRyIAwgB3FyIQ0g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",
  scalar: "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"
});

function decodeBase64(b64) {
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

exports.decodeBase64 = decodeBase64;
exports.WASM_BASE64 = WASM_BASE64;

},
"memory/capability-probe.js": function(exports, __req) {
/**
 * Hardware and browser runtime capability detection.
 * Operates safely across browsers, Web Workers, and Node.js without static Node imports.
 */

const MINIMAL_WASM = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);

// Minimal WASM module containing one v128.const instruction
const MINIMAL_SIMD_WASM = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  0x01, 0x05, 0x01, 0x60, 0x00, 0x01, 0x7b,
  0x03, 0x02, 0x01, 0x00,
  0x0a, 0x16, 0x01, 0x14, 0x00, 0xfd, 0x0c,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0x0b
]);

// Minimal WASM module declaring shared memory (1..1 page)
const MINIMAL_THREADS_WASM = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  0x05, 0x04, 0x01, 0x03, 0x01, 0x01
]);

let cachedCapabilities = null;

function isNodeEnvironment() {
  return typeof process !== "undefined" && !!process.versions && !!process.versions.node && typeof window === "undefined";
}

function getNavigatorSafe() {
  return typeof navigator !== "undefined" ? navigator : null;
}

function detectCores() {
  const nav = getNavigatorSafe();
  if (nav && typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency > 0) {
    return nav.hardwareConcurrency;
  }
  return 1;
}

function detectDeviceMemoryBytes() {
  const nav = getNavigatorSafe();
  if (nav && typeof nav.deviceMemory === "number" && nav.deviceMemory > 0) {
    // navigator.deviceMemory is bucketed in GB (e.g., 0.25 .. 8+)
    return nav.deviceMemory * 1024 * 1024 * 1024;
  }
  return 2 * 1024 * 1024 * 1024; // Conservative 2 GiB default when unreported
}

function detectWasmSimd() {
  if (typeof WebAssembly !== "object" || typeof WebAssembly.validate !== "function") {
    return false;
  }
  try {
    return WebAssembly.validate(MINIMAL_SIMD_WASM);
  } catch {
    return false;
  }
}

function detectSharedWasmMemory() {
  if (typeof SharedArrayBuffer === "undefined") return false;
  if (typeof Atomics === "undefined") return false;
  if (typeof globalThis !== "undefined" && "crossOriginIsolated" in globalThis && !isNodeEnvironment()) {
    if (!globalThis.crossOriginIsolated) return false;
  }
  if (typeof WebAssembly !== "object" || typeof WebAssembly.validate !== "function") {
    return false;
  }
  try {
    if (!WebAssembly.validate(MINIMAL_THREADS_WASM)) return false;
    const mem = new WebAssembly.Memory({ initial: 1, maximum: 1, shared: true });
    return mem.buffer instanceof SharedArrayBuffer;
  } catch {
    return false;
  }
}

/**
 * Detect synchronous runtime capabilities.
 * @returns {object}
 */
function detectCapabilities() {
  if (cachedCapabilities) return cachedCapabilities;

  const isNode = isNodeEnvironment();
  const nav = getNavigatorSafe();
  const hasWasm = typeof WebAssembly === "object" && typeof WebAssembly.validate === "function" && WebAssembly.validate(MINIMAL_WASM);
  const hasWasmSimd = hasWasm && detectWasmSimd();
  const hasSharedMemory = detectSharedWasmMemory();
  const hasWorkers = isNode || (typeof Worker === "function" && typeof Blob === "function" && typeof URL === "function" && typeof URL.createObjectURL === "function");
  const hasMultithreading = hasWasm && hasSharedMemory && hasWorkers;
  const hasWebGPU = !!(nav && typeof nav.gpu === "object" && nav.gpu !== null && typeof nav.gpu.requestAdapter === "function");

  let logicalCores = detectCores();
  let totalSystemMemoryBytes = detectDeviceMemoryBytes();
  let platform = isNode ? process.platform : (nav?.platform || "browser");

  // Browser wasm32 memory cap is typically 2 GiB - 4 GiB; conservative 1.5 GiB safe cap unless Node reports more
  const defaultSafeCap = isNode ? 4 * 1024 * 1024 * 1024 : Math.min(2 * 1024 * 1024 * 1024, Math.floor(totalSystemMemoryBytes * 0.5));

  cachedCapabilities = {
    environment: isNode ? "node" : "browser",
    platform,
    hasWasm,
    hasWasmSimd,
    hasSharedMemory,
    hasWorkers,
    hasMultithreading,
    hasWebGPU,
    logicalCores,
    totalSystemMemoryBytes,
    maxSafeMemoryBytes: Math.max(256 * 1024 * 1024, defaultSafeCap),
    wasmMaxMemoryBytes: 2 * 1024 * 1024 * 1024, // 32-bit wasm safe ceiling (32768 pages)
    webgpuChecked: false,
    webgpuAvailable: false,
    webgpuLimits: null
  };

  return cachedCapabilities;
}

/**
 * Refine Node.js host CPU/RAM details asynchronously without top-level Node module imports.
 */
async function refineHostCapabilitiesAsync() {
  const caps = detectCapabilities();
  if (caps.environment === "node") {
    try {
      const os = await import("node:os");
      const cpus = os.cpus();
      if (cpus && cpus.length) {
        caps.logicalCores = cpus.length;
        caps.cpuModel = cpus[0].model;
      }
      const totalMem = os.totalmem();
      if (totalMem > 0) {
        caps.totalSystemMemoryBytes = totalMem;
        caps.maxSafeMemoryBytes = Math.min(8 * 1024 * 1024 * 1024, Math.floor(totalMem * 0.5));
      }
    } catch {
      // Ignore if restricted
    }
  }
  if (caps.hasWebGPU && !caps.webgpuChecked) {
    caps.webgpuChecked = true;
    try {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: "high-performance" });
      if (adapter) {
        caps.webgpuAvailable = true;
        caps.webgpuLimits = {
          maxBufferSize: adapter.limits?.maxBufferSize || 268435456,
          maxStorageBufferBindingSize: adapter.limits?.maxStorageBufferBindingSize || 134217728,
          maxComputeWorkgroupSizeX: adapter.limits?.maxComputeWorkgroupSizeX || 256
        };
      }
    } catch {
      caps.webgpuAvailable = false;
    }
  }
  return caps;
}

function resetCapabilitiesCache() {
  cachedCapabilities = null;
}

exports.refineHostCapabilitiesAsync = refineHostCapabilitiesAsync;
exports.isNodeEnvironment = isNodeEnvironment;
exports.detectCapabilities = detectCapabilities;
exports.resetCapabilitiesCache = resetCapabilitiesCache;

},
"memory/state-buffer.js": function(exports, __req) {
/**
 * Statevector memory estimation, aligned buffer management, reuse pooling, and safety checks.
 */

const { MemoryLimitError, ValidationError } = __req("errors.js");
const { detectCapabilities } = __req("memory/capability-probe.js");

const WASM_PAGE_BYTES = 65536;
const WASM_HEADER_BYTES = 32768; // Reserve 32 KiB header for matrices, expanded SIMD pairs, offsets & per-worker scratch

/**
 * Compute required memory in bytes for a statevector of `numQubits` at `precision`.
 * Uses floating-point powers of 2 so n >= 30 never overflows 32-bit bitshifts.
 * @param {number} numQubits
 * @param {"float32"|"float64"} [precision="float64"]
 * @returns {{ numAmplitudes: number, bytesPerAmplitude: number, totalBytes: number }}
 */
function estimateStatevectorMemory(numQubits, precision = "float64") {
  if (!Number.isInteger(numQubits) || numQubits < 0) {
    throw new ValidationError(`Invalid qubit count: ${numQubits}. Expected non-negative integer.`);
  }
  if (precision !== "float64" && precision !== "float32") {
    throw new ValidationError(`Unsupported precision "${precision}". Expected "float32" or "float64".`);
  }
  if (numQubits > 50) {
    throw new MemoryLimitError(`Requested ${numQubits} qubits exceeds practical classical statevector memory limits.`);
  }
  const bytesPerAmplitude = precision === "float64" ? 16 : 8;
  const numAmplitudes = Math.pow(2, numQubits);
  const totalBytes = numAmplitudes * bytesPerAmplitude;
  return { numAmplitudes, bytesPerAmplitude, totalBytes };
}

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GiB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(2)} KiB`;
  return `${bytes} B`;
}

/**
 * Manages a reusable, aligned interleaved typed array statevector buffer,
 * backed either by standard ArrayBuffer, SharedArrayBuffer, or WebAssembly.Memory.
 */
class StateBuffer {
  constructor() {
    this.numQubits = 0;
    this.numAmplitudes = 0;
    this.precision = "float64";
    this.storageType = "none"; // "arraybuffer" | "wasm" | "wasm-shared"
    this.wasmMemory = null;
    this.dataOffsetBytes = 0;
    this.view = null; // Float32Array | Float64Array covering exactly 2 * numAmplitudes floats
    this.capacityBytes = 0;
  }

  /**
   * Ensure the buffer holds at least `numQubits` amplitudes of `precision` using `mode`.
   * Reuses existing underlying storage whenever compatible and large enough.
   * @param {number} numQubits
   * @param {"float32"|"float64"} [precision="float64"]
   * @param {"arraybuffer"|"wasm"|"wasm-shared"} [mode="arraybuffer"]
   * @param {object} [limits]
   */
  allocate(numQubits, precision = "float64", mode = "arraybuffer", limits = {}) {
    const est = estimateStatevectorMemory(numQubits, precision);
    const caps = detectCapabilities();

    const maxQubits = typeof limits.maxQubits === "number" ? limits.maxQubits : 26;
    if (numQubits > maxQubits) {
      throw new MemoryLimitError(
        `Circuit requires ${numQubits} qubits (${formatBytes(est.totalBytes)}), exceeding configured maxQubits=${maxQubits}.`,
        { numQubits, requiredBytes: est.totalBytes, maxQubits }
      );
    }

    const maxMemoryBytes = typeof limits.maxMemoryBytes === "number"
      ? limits.maxMemoryBytes
      : caps.maxSafeMemoryBytes;

    if (est.totalBytes > maxMemoryBytes) {
      throw new MemoryLimitError(
        `Statevector for ${numQubits} qubits (${precision}) requires ${formatBytes(est.totalBytes)}, exceeding safe memory limit of ${formatBytes(maxMemoryBytes)}.`,
        { numQubits, precision, requiredBytes: est.totalBytes, maxMemoryBytes }
      );
    }

    if ((mode === "wasm" || mode === "wasm-shared") && est.totalBytes + WASM_HEADER_BYTES > caps.wasmMaxMemoryBytes) {
      throw new MemoryLimitError(
        `Statevector for ${numQubits} qubits (${formatBytes(est.totalBytes)}) exceeds 32-bit WebAssembly linear memory limit (${formatBytes(caps.wasmMaxMemoryBytes)}).`,
        { numQubits, requiredBytes: est.totalBytes }
      );
    }

    // Reuse existing buffer if compatible and sufficient capacity
    const floatCount = est.numAmplitudes * 2;
    const TypedArrayCtor = precision === "float64" ? Float64Array : Float32Array;

    if (mode === "arraybuffer" && this.storageType === "arraybuffer" && this.view && this.view.buffer.byteLength >= est.totalBytes) {
      if (this.precision === precision && this.view.length === floatCount) {
        this.numQubits = numQubits;
        this.numAmplitudes = est.numAmplitudes;
        return this.view;
      }
      this.view = new TypedArrayCtor(this.view.buffer, 0, floatCount);
      this.numQubits = numQubits;
      this.numAmplitudes = est.numAmplitudes;
      this.precision = precision;
      return this.view;
    }

    if ((mode === "wasm" || mode === "wasm-shared") && this.storageType === mode && this.wasmMemory) {
      const neededTotal = WASM_HEADER_BYTES + est.totalBytes;
      if (this.wasmMemory.buffer.byteLength < neededTotal) {
        const extraPages = Math.ceil((neededTotal - this.wasmMemory.buffer.byteLength) / WASM_PAGE_BYTES);
        try {
          this.wasmMemory.grow(extraPages);
        } catch (err) {
          throw new MemoryLimitError(
            `Failed to grow WebAssembly memory to ${formatBytes(neededTotal)} for ${numQubits} qubits: ${err.message}`,
            { numQubits, requiredBytes: neededTotal }
          );
        }
      }
      this.dataOffsetBytes = WASM_HEADER_BYTES;
      this.view = new TypedArrayCtor(this.wasmMemory.buffer, WASM_HEADER_BYTES, floatCount);
      this.numQubits = numQubits;
      this.numAmplitudes = est.numAmplitudes;
      this.precision = precision;
      this.capacityBytes = this.wasmMemory.buffer.byteLength;
      return this.view;
    }

    // Fresh allocation
    this.dispose();

    try {
      if (mode === "wasm" || mode === "wasm-shared") {
        const totalBytes = WASM_HEADER_BYTES + est.totalBytes;
        const pages = Math.max(1, Math.ceil(totalBytes / WASM_PAGE_BYTES));
        const shared = mode === "wasm-shared";
        const preferredMaxPages = Math.min(32768, Math.max(pages, 16384)); // up to 1-2 GiB virtual cap
        let mem;
        try {
          mem = new WebAssembly.Memory({ initial: pages, maximum: preferredMaxPages, shared });
        } catch {
          // Fallback to exact page maximum if platform restricts virtual address reservation
          mem = new WebAssembly.Memory({ initial: pages, maximum: pages, shared });
        }
        this.wasmMemory = mem;
        this.storageType = mode;
        this.dataOffsetBytes = WASM_HEADER_BYTES;
        this.view = new TypedArrayCtor(this.wasmMemory.buffer, WASM_HEADER_BYTES, floatCount);
        this.capacityBytes = this.wasmMemory.buffer.byteLength;
      } else {
        const buf = new ArrayBuffer(est.totalBytes);
        this.storageType = "arraybuffer";
        this.dataOffsetBytes = 0;
        this.view = new TypedArrayCtor(buf, 0, floatCount);
        this.capacityBytes = est.totalBytes;
      }
    } catch (err) {
      this.dispose();
      throw new MemoryLimitError(
        `Memory allocation failed for ${numQubits} qubits (${formatBytes(est.totalBytes)}): ${err.message}`,
        { numQubits, requiredBytes: est.totalBytes }
      );
    }

    this.numQubits = numQubits;
    this.numAmplitudes = est.numAmplitudes;
    this.precision = precision;
    return this.view;
  }

  /**
   * Ensure the view stays synced after WebAssembly.Memory.grow().
   */
  refreshView() {
    if ((this.storageType === "wasm" || this.storageType === "wasm-shared") && this.wasmMemory) {
      const floatCount = this.numAmplitudes * 2;
      const TypedArrayCtor = this.precision === "float64" ? Float64Array : Float32Array;
      if (!this.view || this.view.buffer !== this.wasmMemory.buffer) {
        this.view = new TypedArrayCtor(this.wasmMemory.buffer, this.dataOffsetBytes, floatCount);
      }
    }
    return this.view;
  }

  /**
   * Initialize statevector to |basisIndex> (default |0...0>).
   * @param {number} [basisIndex=0]
   */
  initBasisState(basisIndex = 0) {
    const view = this.refreshView();
    if (!view) return;
    view.fill(0);
    if (basisIndex >= 0 && basisIndex < this.numAmplitudes) {
      view[basisIndex * 2] = 1;
    }
  }

  /**
   * Release references to allocated memory so GC can reclaim large arrays immediately.
   */
  dispose() {
    this.view = null;
    this.wasmMemory = null;
    this.storageType = "none";
    this.dataOffsetBytes = 0;
    this.capacityBytes = 0;
    this.numQubits = 0;
    this.numAmplitudes = 0;
  }
}

exports.estimateStatevectorMemory = estimateStatevectorMemory;
exports.StateBuffer = StateBuffer;
exports.WASM_PAGE_BYTES = WASM_PAGE_BYTES;
exports.WASM_HEADER_BYTES = WASM_HEADER_BYTES;

},
"kernels/js-kernels.js": function(exports, __req) {
/**
 * High-performance in-place JavaScript TypedArray statevector kernels.
 * Operates on interleaved Float64Array / Float32Array [re0, im0, re1, im1, ...]
 * using little-endian qubit indexing (wire 0 = LSB bit 0).
 * Zero per-gate heap allocations inside hot loops.
 */

const SQRT1_2 = Math.SQRT1_2;

// Pre-allocated scratch buffers for multi-qubit generic matrix kernels (up to k = 6 -> 64 amps)
const MAX_MULTI_QUBITS = 6;
const SCRATCH_INDS = new Int32Array(1 << MAX_MULTI_QUBITS);
const SCRATCH_CACHE = new Float64Array((1 << MAX_MULTI_QUBITS) * 2);
const SCRATCH_OFFSETS = new Int32Array(1 << MAX_MULTI_QUBITS);

/**
 * Compute base statevector index with zero bits inserted at `sortedQubits` positions.
 * Equivalent to Qiskit Aer's index0(). Valid up to n <= 30 (safe 31-bit signed int ops).
 */
function index0Sorted(sortedQubits, k) {
  let retval = k;
  for (let j = 0; j < sortedQubits.length; j++) {
    const q = sortedQubits[j];
    const lowMask = (1 << q) - 1;
    const lowbits = retval & lowMask;
    retval = ((retval >> q) << (q + 1)) | lowbits;
  }
  return retval;
}

function sortAscCopy(arr) {
  const sorted = arr.slice(0);
  sorted.sort((a, b) => a - b);
  return sorted;
}

/**
 * Pauli-X gate: swap amplitude pairs (a0, a1). Zero FLOPs.
 */
function applyX(buf, numQubits, q) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  if (q === 0) {
    const len = N * 2;
    for (let i = 0; i < len; i += 4) {
      const r0 = buf[i];
      const i0 = buf[i + 1];
      buf[i] = buf[i + 2];
      buf[i + 1] = buf[i + 3];
      buf[i + 2] = r0;
      buf[i + 3] = i0;
    }
    return;
  }

  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p0 = j * 2;
      const p1 = (j + stride) * 2;
      const r0 = buf[p0];
      const i0 = buf[p0 + 1];
      buf[p0] = buf[p1];
      buf[p0 + 1] = buf[p1 + 1];
      buf[p1] = r0;
      buf[p1 + 1] = i0;
    }
  }
}

/**
 * Pauli-Y gate: (a0, a1) -> (-i * a1, i * a0) = ((im1, -re1), (-im0, re0)). Zero multiplies.
 */
function applyY(buf, numQubits, q) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  if (q === 0) {
    const len = N * 2;
    for (let i = 0; i < len; i += 4) {
      const r0 = buf[i];
      const i0 = buf[i + 1];
      const r1 = buf[i + 2];
      const i1 = buf[i + 3];
      buf[i] = i1;
      buf[i + 1] = -r1;
      buf[i + 2] = -i0;
      buf[i + 3] = r0;
    }
    return;
  }

  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p0 = j * 2;
      const p1 = (j + stride) * 2;
      const r0 = buf[p0];
      const i0 = buf[p0 + 1];
      const r1 = buf[p1];
      const i1 = buf[p1 + 1];
      buf[p0] = i1;
      buf[p0 + 1] = -r1;
      buf[p1] = -i0;
      buf[p1 + 1] = r0;
    }
  }
}

/**
 * Pauli-Z gate: negate amplitudes where bit q == 1 (only half of statevector touched).
 */
function applyZ(buf, numQubits, q) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  if (q === 0) {
    const len = N * 2;
    for (let i = 2; i < len; i += 4) {
      buf[i] = -buf[i];
      buf[i + 1] = -buf[i + 1];
    }
    return;
  }

  for (let base = stride; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p = j * 2;
      buf[p] = -buf[p];
      buf[p + 1] = -buf[p + 1];
    }
  }
}

/**
 * S (sign=+1) or Sdg (sign=-1): multiply bit q == 1 by +/-i. Zero multiplies.
 */
function applyS(buf, numQubits, q, sign = 1) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  if (sign >= 0) {
    for (let base = stride; base < N; base += step) {
      const end = base + stride;
      for (let j = base; j < end; j++) {
        const p = j * 2;
        const r = buf[p];
        buf[p] = -buf[p + 1];
        buf[p + 1] = r;
      }
    }
  } else {
    for (let base = stride; base < N; base += step) {
      const end = base + stride;
      for (let j = base; j < end; j++) {
        const p = j * 2;
        const r = buf[p];
        buf[p] = buf[p + 1];
        buf[p + 1] = -r;
      }
    }
  }
}

/**
 * Diagonal phase gate [[1, 0], [0, cos + i*sin]] (U1, T, Tdg, R2, R4, R8).
 */
function applyPhase1Q(buf, numQubits, q, cosL, sinL) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  for (let base = stride; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p = j * 2;
      const r = buf[p];
      const im = buf[p + 1];
      buf[p] = r * cosL - im * sinL;
      buf[p + 1] = r * sinL + im * cosL;
    }
  }
}

/**
 * Hadamard gate: 4 real muls + 4 real adds per pair.
 */
function applyH(buf, numQubits, q) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  if (q === 0) {
    const len = N * 2;
    for (let i = 0; i < len; i += 4) {
      const r0 = buf[i];
      const i0 = buf[i + 1];
      const r1 = buf[i + 2];
      const i1 = buf[i + 3];
      buf[i] = (r0 + r1) * SQRT1_2;
      buf[i + 1] = (i0 + i1) * SQRT1_2;
      buf[i + 2] = (r0 - r1) * SQRT1_2;
      buf[i + 3] = (i0 - i1) * SQRT1_2;
    }
    return;
  }

  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p0 = j * 2;
      const p1 = (j + stride) * 2;
      const r0 = buf[p0];
      const i0 = buf[p0 + 1];
      const r1 = buf[p1];
      const i1 = buf[p1 + 1];
      buf[p0] = (r0 + r1) * SQRT1_2;
      buf[p0 + 1] = (i0 + i1) * SQRT1_2;
      buf[p1] = (r0 - r1) * SQRT1_2;
      buf[p1 + 1] = (i0 - i1) * SQRT1_2;
    }
  }
}

/**
 * RX(theta): [[c, -is], [-is, c]] where c = cos(theta/2), s = sin(theta/2).
 */
function applyRX(buf, numQubits, q, c, s) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p0 = j * 2;
      const p1 = (j + stride) * 2;
      const r0 = buf[p0];
      const i0 = buf[p0 + 1];
      const r1 = buf[p1];
      const i1 = buf[p1 + 1];
      buf[p0] = c * r0 + s * i1;
      buf[p0 + 1] = c * i0 - s * r1;
      buf[p1] = c * r1 + s * i0;
      buf[p1 + 1] = c * i1 - s * r0;
    }
  }
}

/**
 * RY(theta): [[c, -s], [s, c]] (purely real matrix).
 */
function applyRY(buf, numQubits, q, c, s) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p0 = j * 2;
      const p1 = (j + stride) * 2;
      const r0 = buf[p0];
      const i0 = buf[p0 + 1];
      const r1 = buf[p1];
      const i1 = buf[p1 + 1];
      buf[p0] = c * r0 - s * r1;
      buf[p0 + 1] = c * i0 - s * i1;
      buf[p1] = s * r0 + c * r1;
      buf[p1 + 1] = s * i0 + c * i1;
    }
  }
}

/**
 * RZ(phi) / VZ(theta): [[c - is, 0], [0, c + is]].
 */
function applyRZ(buf, numQubits, q, c, s) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p0 = j * 2;
      const p1 = (j + stride) * 2;
      const r0 = buf[p0];
      const i0 = buf[p0 + 1];
      const r1 = buf[p1];
      const i1 = buf[p1 + 1];
      // (c - is)*(r0 + i*i0) = (c*r0 + s*i0) + i*(c*i0 - s*r0)
      buf[p0] = c * r0 + s * i0;
      buf[p0 + 1] = c * i0 - s * r0;
      // (c + is)*(r1 + i*i1) = (c*r1 - s*i1) + i*(c*i1 + s*r1)
      buf[p1] = c * r1 - s * i1;
      buf[p1 + 1] = c * i1 + s * r1;
    }
  }
}

/**
 * General single-qubit 2x2 unitary matrix kernel.
 */
function apply1QMatrix(buf, numQubits, q, m) {
  const u00r = m[0], u00i = m[1], u01r = m[2], u01i = m[3];
  const u10r = m[4], u10i = m[5], u11r = m[6], u11i = m[7];

  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  if (q === 0) {
    const len = N * 2;
    for (let i = 0; i < len; i += 4) {
      const r0 = buf[i];
      const i0 = buf[i + 1];
      const r1 = buf[i + 2];
      const i1 = buf[i + 3];
      buf[i] = (u00r * r0 - u00i * i0) + (u01r * r1 - u01i * i1);
      buf[i + 1] = (u00r * i0 + u00i * r0) + (u01r * i1 + u01i * r1);
      buf[i + 2] = (u10r * r0 - u10i * i0) + (u11r * r1 - u11i * i1);
      buf[i + 3] = (u10r * i0 + u10i * r0) + (u11r * i1 + u11i * r1);
    }
    return;
  }

  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p0 = j * 2;
      const p1 = (j + stride) * 2;
      const r0 = buf[p0];
      const i0 = buf[p0 + 1];
      const r1 = buf[p1];
      const i1 = buf[p1 + 1];
      buf[p0] = (u00r * r0 - u00i * i0) + (u01r * r1 - u01i * i1);
      buf[p0 + 1] = (u00r * i0 + u00i * r0) + (u01r * i1 + u01i * r1);
      buf[p1] = (u10r * r0 - u10i * i0) + (u11r * r1 - u11i * i1);
      buf[p1 + 1] = (u10r * i0 + u10i * r0) + (u11r * i1 + u11i * r1);
    }
  }
}

/**
 * CNOT / CX: swaps pairs on `tgt` only when `ctrl` == 1 (touches 2^(n-1) states).
 */
function applyCX(buf, numQubits, ctrl, tgt) {
  const cMask = 1 << ctrl;
  const tMask = 1 << tgt;
  const qLo = ctrl < tgt ? ctrl : tgt;
  const qHi = ctrl < tgt ? tgt : ctrl;
  const loMask = (1 << qLo) - 1;
  const midMask = ((1 << (qHi - 1)) - 1) ^ loMask;
  const hiMask = ~((1 << (qHi - 1)) - 1);
  const subCount = 1 << (numQubits - 2);

  for (let k = 0; k < subCount; k++) {
    const base = ((k & hiMask) << 2) | ((k & midMask) << 1) | (k & loMask) | cMask;
    const p0 = base * 2;
    const p1 = (base | tMask) * 2;
    const r0 = buf[p0];
    const i0 = buf[p0 + 1];
    buf[p0] = buf[p1];
    buf[p0 + 1] = buf[p1 + 1];
    buf[p1] = r0;
    buf[p1 + 1] = i0;
  }
}

/**
 * CZ: negates amplitudes where both q0 == 1 and q1 == 1 (touches 2^(n-2) states).
 */
function applyCZ(buf, numQubits, q0, q1) {
  const bothMask = (1 << q0) | (1 << q1);
  const qLo = q0 < q1 ? q0 : q1;
  const qHi = q0 < q1 ? q1 : q0;
  const loMask = (1 << qLo) - 1;
  const midMask = ((1 << (qHi - 1)) - 1) ^ loMask;
  const hiMask = ~((1 << (qHi - 1)) - 1);
  const subCount = 1 << (numQubits - 2);

  for (let k = 0; k < subCount; k++) {
    const idx = ((k & hiMask) << 2) | ((k & midMask) << 1) | (k & loMask) | bothMask;
    const p = idx * 2;
    buf[p] = -buf[p];
    buf[p + 1] = -buf[p + 1];
  }
}

/**
 * Controlled phase (CU1, CP, CS, CT, CSdg, CTdg, CR2, CR4, CR8):
 * multiplies amplitudes where both q0 == 1 and q1 == 1 by cosL + i*sinL.
 */
function applyCP(buf, numQubits, q0, q1, cosL, sinL) {
  const bothMask = (1 << q0) | (1 << q1);
  const qLo = q0 < q1 ? q0 : q1;
  const qHi = q0 < q1 ? q1 : q0;
  const loMask = (1 << qLo) - 1;
  const midMask = ((1 << (qHi - 1)) - 1) ^ loMask;
  const hiMask = ~((1 << (qHi - 1)) - 1);
  const subCount = 1 << (numQubits - 2);

  for (let k = 0; k < subCount; k++) {
    const idx = ((k & hiMask) << 2) | ((k & midMask) << 1) | (k & loMask) | bothMask;
    const p = idx * 2;
    const r = buf[p];
    const im = buf[p + 1];
    buf[p] = r * cosL - im * sinL;
    buf[p + 1] = r * sinL + im * cosL;
  }
}

/**
 * SWAP(q0, q1): swaps |01> and |10> amplitudes (touches only 0.5 * 2^n amplitudes).
 */
function applySwap(buf, numQubits, q0, q1) {
  if (q0 === q1) return;
  const m0 = 1 << q0;
  const m1 = 1 << q1;
  const qLo = q0 < q1 ? q0 : q1;
  const qHi = q0 < q1 ? q1 : q0;
  const loMask = (1 << qLo) - 1;
  const midMask = ((1 << (qHi - 1)) - 1) ^ loMask;
  const hiMask = ~((1 << (qHi - 1)) - 1);
  const subCount = 1 << (numQubits - 2);

  for (let k = 0; k < subCount; k++) {
    const base = ((k & hiMask) << 2) | ((k & midMask) << 1) | (k & loMask);
    const p0 = (base | m0) * 2;
    const p1 = (base | m1) * 2;
    const r0 = buf[p0];
    const i0 = buf[p0 + 1];
    buf[p0] = buf[p1];
    buf[p0 + 1] = buf[p1 + 1];
    buf[p1] = r0;
    buf[p1 + 1] = i0;
  }
}

/**
 * Toffoli (CCX): swaps `tgt` pairs when `c0 == 1 && c1 == 1` (touches 2^(n-3) pairs).
 */
function applyCCX(buf, numQubits, c0, c1, tgt) {
  const ctrlMask = (1 << c0) | (1 << c1);
  const tMask = 1 << tgt;
  const sorted = sortAscCopy([c0, c1, tgt]);
  const subCount = 1 << (numQubits - 3);

  for (let k = 0; k < subCount; k++) {
    const idx0 = index0Sorted(sorted, k) | ctrlMask;
    const p0 = idx0 * 2;
    const p1 = (idx0 | tMask) * 2;
    const r0 = buf[p0];
    const i0 = buf[p0 + 1];
    buf[p0] = buf[p1];
    buf[p0 + 1] = buf[p1 + 1];
    buf[p1] = r0;
    buf[p1 + 1] = i0;
  }
}

/**
 * Fredkin (CSWAP): swaps q0 <-> q1 when ctrl == 1 (touches 2^(n-3) pairs).
 */
function applyCSwap(buf, numQubits, ctrl, q0, q1) {
  const cMask = 1 << ctrl;
  const m0 = 1 << q0;
  const m1 = 1 << q1;
  const sorted = sortAscCopy([ctrl, q0, q1]);
  const subCount = 1 << (numQubits - 3);

  for (let k = 0; k < subCount; k++) {
    const base = index0Sorted(sorted, k) | cMask;
    const p0 = (base | m0) * 2;
    const p1 = (base | m1) * 2;
    const r0 = buf[p0];
    const i0 = buf[p0 + 1];
    buf[p0] = buf[p1];
    buf[p0 + 1] = buf[p1 + 1];
    buf[p1] = r0;
    buf[p1 + 1] = i0;
  }
}

/**
 * Multi-controlled X (arbitrary number of control qubits, with optional active-0 controls via ctrlMask).
 */
function applyMCX(buf, numQubits, ctrls, tgt, ctrlValMask = -1) {
  const all = ctrls.concat([tgt]);
  const sorted = sortAscCopy(all);
  let onesMask = 0;
  for (let i = 0; i < ctrls.length; i++) {
    if (ctrlValMask < 0 || (ctrlValMask & (1 << i))) {
      onesMask |= 1 << ctrls[i];
    }
  }
  const tMask = 1 << tgt;
  const subCount = 1 << (numQubits - all.length);

  for (let k = 0; k < subCount; k++) {
    const base = index0Sorted(sorted, k) | onesMask;
    const p0 = base * 2;
    const p1 = (base | tMask) * 2;
    const r0 = buf[p0];
    const i0 = buf[p0 + 1];
    buf[p0] = buf[p1];
    buf[p0 + 1] = buf[p1 + 1];
    buf[p1] = r0;
    buf[p1 + 1] = i0;
  }
}

/**
 * Multi-controlled arbitrary 1-qubit 2x2 unitary.
 */
function applyControlled1Q(buf, numQubits, ctrls, tgt, m, ctrlValMask = -1) {
  const u00r = m[0], u00i = m[1], u01r = m[2], u01i = m[3];
  const u10r = m[4], u10i = m[5], u11r = m[6], u11i = m[7];

  const all = ctrls.concat([tgt]);
  const sorted = sortAscCopy(all);
  let onesMask = 0;
  for (let i = 0; i < ctrls.length; i++) {
    if (ctrlValMask < 0 || (ctrlValMask & (1 << i))) {
      onesMask |= 1 << ctrls[i];
    }
  }
  const tMask = 1 << tgt;
  const subCount = 1 << (numQubits - all.length);

  for (let k = 0; k < subCount; k++) {
    const base = index0Sorted(sorted, k) | onesMask;
    const p0 = base * 2;
    const p1 = (base | tMask) * 2;
    const r0 = buf[p0];
    const i0 = buf[p0 + 1];
    const r1 = buf[p1];
    const i1 = buf[p1 + 1];
    buf[p0] = (u00r * r0 - u00i * i0) + (u01r * r1 - u01i * i1);
    buf[p0 + 1] = (u00r * i0 + u00i * r0) + (u01r * i1 + u01i * r1);
    buf[p1] = (u10r * r0 - u10i * i0) + (u11r * r1 - u11i * i1);
    buf[p1 + 1] = (u10r * i0 + u10i * r0) + (u11r * i1 + u11i * r1);
  }
}

/**
 * Ising XX(theta) specialized butterfly kernel: mixes (00, 11) and (01, 10) separately.
 */
function applyXX(buf, numQubits, q0, q1, c, s) {
  const m0 = 1 << q0;
  const m1 = 1 << q1;
  const m01 = m0 | m1;
  const qLo = q0 < q1 ? q0 : q1;
  const qHi = q0 < q1 ? q1 : q0;
  const loMask = (1 << qLo) - 1;
  const midMask = ((1 << (qHi - 1)) - 1) ^ loMask;
  const hiMask = ~((1 << (qHi - 1)) - 1);
  const subCount = 1 << (numQubits - 2);

  for (let k = 0; k < subCount; k++) {
    const b00 = ((k & hiMask) << 2) | ((k & midMask) << 1) | (k & loMask);
    const p00 = b00 * 2;
    const p01 = (b00 | m0) * 2;
    const p10 = (b00 | m1) * 2;
    const p11 = (b00 | m01) * 2;

    // Pair (00, 11): [[c, -is], [-is, c]]
    const r00 = buf[p00], i00 = buf[p00 + 1];
    const r11 = buf[p11], i11 = buf[p11 + 1];
    buf[p00] = c * r00 + s * i11;
    buf[p00 + 1] = c * i00 - s * r11;
    buf[p11] = c * r11 + s * i00;
    buf[p11 + 1] = c * i11 - s * r00;

    // Pair (01, 10): [[c, -is], [-is, c]]
    const r01 = buf[p01], i01 = buf[p01 + 1];
    const r10 = buf[p10], i10 = buf[p10 + 1];
    buf[p01] = c * r01 + s * i10;
    buf[p01 + 1] = c * i01 - s * r10;
    buf[p10] = c * r10 + s * i01;
    buf[p10 + 1] = c * i10 - s * r01;
  }
}

/**
 * Ising YY(theta) specialized butterfly kernel:
 * (00, 11) uses [[c, +is], [+is, c]], (01, 10) uses [[c, -is], [-is, c]].
 */
function applyYY(buf, numQubits, q0, q1, c, s) {
  const m0 = 1 << q0;
  const m1 = 1 << q1;
  const m01 = m0 | m1;
  const qLo = q0 < q1 ? q0 : q1;
  const qHi = q0 < q1 ? q1 : q0;
  const loMask = (1 << qLo) - 1;
  const midMask = ((1 << (qHi - 1)) - 1) ^ loMask;
  const hiMask = ~((1 << (qHi - 1)) - 1);
  const subCount = 1 << (numQubits - 2);

  for (let k = 0; k < subCount; k++) {
    const b00 = ((k & hiMask) << 2) | ((k & midMask) << 1) | (k & loMask);
    const p00 = b00 * 2;
    const p01 = (b00 | m0) * 2;
    const p10 = (b00 | m1) * 2;
    const p11 = (b00 | m01) * 2;

    // Pair (00, 11): [[c, +is], [+is, c]] -> (c*r00 - s*i11) + i*(c*i00 + s*r11)
    const r00 = buf[p00], i00 = buf[p00 + 1];
    const r11 = buf[p11], i11 = buf[p11 + 1];
    buf[p00] = c * r00 - s * i11;
    buf[p00 + 1] = c * i00 + s * r11;
    buf[p11] = c * r11 - s * i00;
    buf[p11 + 1] = c * i11 + s * r00;

    // Pair (01, 10): [[c, -is], [-is, c]]
    const r01 = buf[p01], i01 = buf[p01 + 1];
    const r10 = buf[p10], i10 = buf[p10 + 1];
    buf[p01] = c * r01 + s * i10;
    buf[p01 + 1] = c * i01 - s * r10;
    buf[p10] = c * r10 + s * i01;
    buf[p10 + 1] = c * i10 - s * r01;
  }
}

/**
 * Ising ZZ(theta) diagonal kernel: 00,11 -> e^{-i*theta/2}, 01,10 -> e^{+i*theta/2}.
 */
function applyZZ(buf, numQubits, q0, q1, c, s) {
  const m0 = 1 << q0;
  const m1 = 1 << q1;
  const m01 = m0 | m1;
  const qLo = q0 < q1 ? q0 : q1;
  const qHi = q0 < q1 ? q1 : q0;
  const loMask = (1 << qLo) - 1;
  const midMask = ((1 << (qHi - 1)) - 1) ^ loMask;
  const hiMask = ~((1 << (qHi - 1)) - 1);
  const subCount = 1 << (numQubits - 2);

  for (let k = 0; k < subCount; k++) {
    const b00 = ((k & hiMask) << 2) | ((k & midMask) << 1) | (k & loMask);
    const p00 = b00 * 2;
    const p01 = (b00 | m0) * 2;
    const p10 = (b00 | m1) * 2;
    const p11 = (b00 | m01) * 2;

    // 00 & 11: multiply by (c - i*s)
    const r00 = buf[p00], i00 = buf[p00 + 1];
    buf[p00] = c * r00 + s * i00;
    buf[p00 + 1] = c * i00 - s * r00;

    const r11 = buf[p11], i11 = buf[p11 + 1];
    buf[p11] = c * r11 + s * i11;
    buf[p11 + 1] = c * i11 - s * r11;

    // 01 & 10: multiply by (c + i*s)
    const r01 = buf[p01], i01 = buf[p01 + 1];
    buf[p01] = c * r01 - s * i01;
    buf[p01 + 1] = c * i01 + s * r01;

    const r10 = buf[p10], i10 = buf[p10 + 1];
    buf[p10] = c * r10 - s * i10;
    buf[p10 + 1] = c * i10 + s * r10;
  }
}

/**
 * iSWAP / XY / srSWAP subspace kernel operating ONLY on (01, 10) pairs (2x2 matrix m2x2).
 */
function applySubspace0110(buf, numQubits, q0, q1, m) {
  const u00r = m[0], u00i = m[1], u01r = m[2], u01i = m[3];
  const u10r = m[4], u10i = m[5], u11r = m[6], u11i = m[7];

  const m0 = 1 << q0;
  const m1 = 1 << q1;
  const qLo = q0 < q1 ? q0 : q1;
  const qHi = q0 < q1 ? q1 : q0;
  const loMask = (1 << qLo) - 1;
  const midMask = ((1 << (qHi - 1)) - 1) ^ loMask;
  const hiMask = ~((1 << (qHi - 1)) - 1);
  const subCount = 1 << (numQubits - 2);

  for (let k = 0; k < subCount; k++) {
    const b00 = ((k & hiMask) << 2) | ((k & midMask) << 1) | (k & loMask);
    const p01 = (b00 | m0) * 2;
    const p10 = (b00 | m1) * 2;
    const r0 = buf[p01], i0 = buf[p01 + 1];
    const r1 = buf[p10], i1 = buf[p10 + 1];
    buf[p01] = (u00r * r0 - u00i * i0) + (u01r * r1 - u01i * i1);
    buf[p01 + 1] = (u00r * i0 + u00i * r0) + (u01r * i1 + u01i * r1);
    buf[p10] = (u10r * r0 - u10i * i0) + (u11r * r1 - u11i * i1);
    buf[p10 + 1] = (u10r * i0 + u10i * r0) + (u11r * i1 + u11i * r1);
  }
}

/**
 * Multi-qubit diagonal matrix kernel.
 * `qubits` is LSB-first (qubits[i] corresponds to bit i of `diagFlat` index).
 */
function applyDiagonalN(buf, numQubits, qubits, diagFlat) {
  const k = qubits.length;
  if (k === 1) {
    const q = qubits[0];
    const d0r = diagFlat[0], d0i = diagFlat[1];
    const d1r = diagFlat[2], d1i = diagFlat[3];
    const N = 1 << numQubits;
    const stride = 1 << q;
    const step = stride * 2;
    for (let base = 0; base < N; base += step) {
      const end = base + stride;
      for (let j = base; j < end; j++) {
        const p0 = j * 2;
        const p1 = (j + stride) * 2;
        const r0 = buf[p0], i0 = buf[p0 + 1];
        const r1 = buf[p1], i1 = buf[p1 + 1];
        buf[p0] = d0r * r0 - d0i * i0;
        buf[p0 + 1] = d0r * i0 + d0i * r0;
        buf[p1] = d1r * r1 - d1i * i1;
        buf[p1 + 1] = d1r * i1 + d1i * r1;
      }
    }
    return;
  }

  const dim = 1 << k;
  const sorted = sortAscCopy(qubits);
  const offsets = k <= MAX_MULTI_QUBITS ? SCRATCH_OFFSETS : new Int32Array(dim);
  offsets[0] = 0;
  for (let bit = 0; bit < k; bit++) {
    const half = 1 << bit;
    const qBitMask = 1 << qubits[bit];
    for (let j = 0; j < half; j++) {
      offsets[half + j] = offsets[j] | qBitMask;
    }
  }

  const subCount = 1 << (numQubits - k);
  for (let s = 0; s < subCount; s++) {
    const base = index0Sorted(sorted, s);
    for (let m = 0; m < dim; m++) {
      const dOff = m * 2;
      const dr = diagFlat[dOff];
      const di = diagFlat[dOff + 1];
      if (dr === 1 && di === 0) continue;
      const p = (base | offsets[m]) * 2;
      const r = buf[p];
      const im = buf[p + 1];
      buf[p] = dr * r - di * im;
      buf[p + 1] = dr * im + di * r;
    }
  }
}

/**
 * General N-qubit dense unitary kernel (row-major `matFlat`, LSB-first `qubits`).
 * Uses preallocated scratch arrays when qubits.length <= 6.
 */
function applyMatrixN(buf, numQubits, qubits, matFlat) {
  const k = qubits.length;
  if (k === 1) {
    apply1QMatrix(buf, numQubits, qubits[0], matFlat);
    return;
  }

  const dim = 1 << k;
  const sorted = sortAscCopy(qubits);
  const offsets = k <= MAX_MULTI_QUBITS ? SCRATCH_OFFSETS : new Int32Array(dim);
  const inds = k <= MAX_MULTI_QUBITS ? SCRATCH_INDS : new Int32Array(dim);
  const cache = k <= MAX_MULTI_QUBITS ? SCRATCH_CACHE : new Float64Array(dim * 2);

  offsets[0] = 0;
  for (let bit = 0; bit < k; bit++) {
    const half = 1 << bit;
    const qBitMask = 1 << qubits[bit];
    for (let j = 0; j < half; j++) {
      offsets[half + j] = offsets[j] | qBitMask;
    }
  }

  // Specialized unrolled 2-qubit (4x4) path with register variables
  if (k === 2) {
    const o0 = offsets[0], o1 = offsets[1], o2 = offsets[2], o3 = offsets[3];
    const subCount = 1 << (numQubits - 2);
    for (let s = 0; s < subCount; s++) {
      const base = index0Sorted(sorted, s);
      const p0 = (base | o0) * 2;
      const p1 = (base | o1) * 2;
      const p2 = (base | o2) * 2;
      const p3 = (base | o3) * 2;

      const x0r = buf[p0], x0i = buf[p0 + 1];
      const x1r = buf[p1], x1i = buf[p1 + 1];
      const x2r = buf[p2], x2i = buf[p2 + 1];
      const x3r = buf[p3], x3i = buf[p3 + 1];

      // Row 0
      buf[p0] =
        (matFlat[0] * x0r - matFlat[1] * x0i) + (matFlat[2] * x1r - matFlat[3] * x1i) +
        (matFlat[4] * x2r - matFlat[5] * x2i) + (matFlat[6] * x3r - matFlat[7] * x3i);
      buf[p0 + 1] =
        (matFlat[0] * x0i + matFlat[1] * x0r) + (matFlat[2] * x1i + matFlat[3] * x1r) +
        (matFlat[4] * x2i + matFlat[5] * x2r) + (matFlat[6] * x3i + matFlat[7] * x3r);

      // Row 1
      buf[p1] =
        (matFlat[8] * x0r - matFlat[9] * x0i) + (matFlat[10] * x1r - matFlat[11] * x1i) +
        (matFlat[12] * x2r - matFlat[13] * x2i) + (matFlat[14] * x3r - matFlat[15] * x3i);
      buf[p1 + 1] =
        (matFlat[8] * x0i + matFlat[9] * x0r) + (matFlat[10] * x1i + matFlat[11] * x1r) +
        (matFlat[12] * x2i + matFlat[13] * x2r) + (matFlat[14] * x3i + matFlat[15] * x3r);

      // Row 2
      buf[p2] =
        (matFlat[16] * x0r - matFlat[17] * x0i) + (matFlat[18] * x1r - matFlat[19] * x1i) +
        (matFlat[20] * x2r - matFlat[21] * x2i) + (matFlat[22] * x3r - matFlat[23] * x3i);
      buf[p2 + 1] =
        (matFlat[16] * x0i + matFlat[17] * x0r) + (matFlat[18] * x1i + matFlat[19] * x1r) +
        (matFlat[20] * x2i + matFlat[21] * x2r) + (matFlat[22] * x3i + matFlat[23] * x3r);

      // Row 3
      buf[p3] =
        (matFlat[24] * x0r - matFlat[25] * x0i) + (matFlat[26] * x1r - matFlat[27] * x1i) +
        (matFlat[28] * x2r - matFlat[29] * x2i) + (matFlat[30] * x3r - matFlat[31] * x3i);
      buf[p3 + 1] =
        (matFlat[24] * x0i + matFlat[25] * x0r) + (matFlat[26] * x1i + matFlat[27] * x1r) +
        (matFlat[28] * x2i + matFlat[29] * x2r) + (matFlat[30] * x3i + matFlat[31] * x3r);
    }
    return;
  }

  const subCount = 1 << (numQubits - k);
  for (let s = 0; s < subCount; s++) {
    const base = index0Sorted(sorted, s);
    for (let i = 0; i < dim; i++) {
      const p = (base | offsets[i]) * 2;
      inds[i] = p;
      const cOff = i * 2;
      cache[cOff] = buf[p];
      cache[cOff + 1] = buf[p + 1];
    }
    for (let r = 0; r < dim; r++) {
      let sumR = 0;
      let sumI = 0;
      const rowBase = r * dim * 2;
      for (let c = 0; c < dim; c++) {
        const mOff = rowBase + (c << 1);
        const mr = matFlat[mOff];
        const mi = matFlat[mOff + 1];
        if (mr === 0 && mi === 0) continue;
        const cOff = c * 2;
        const xr = cache[cOff];
        const xi = cache[cOff + 1];
        sumR += mr * xr - mi * xi;
        sumI += mr * xi + mi * xr;
      }
      const p = inds[r];
      buf[p] = sumR;
      buf[p + 1] = sumI;
    }
  }
}

/**
 * Reset qubit `q` to |targetVal> (0 or 1), collapsing & renormalizing in-place.
 * If probability of targetVal is 0, swaps the state to targetVal directly (matching QuantumCircuit.resetQubit).
 */
function applyResetQubit(buf, numQubits, q, targetVal = 0) {
  const N = 1 << numQubits;
  const stride = 1 << q;
  const step = stride * 2;

  let prob = 0;
  const startBase = targetVal ? stride : 0;
  for (let base = startBase; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p = j * 2;
      const r = buf[p];
      const im = buf[p + 1];
      prob += r * r + im * im;
    }
  }

  if (Math.abs(prob - 1) <= 1e-14) {
    // Already collapsed to targetVal; zero out opposite branch for numerical cleanliness
    const otherBase = targetVal ? 0 : stride;
    for (let base = otherBase; base < N; base += step) {
      const end = base + stride;
      for (let j = base; j < end; j++) {
        const p = j * 2;
        buf[p] = 0;
        buf[p + 1] = 0;
      }
    }
    return;
  }

  if (prob <= 1e-14) {
    // Zero probability in targetVal: move amplitudes from !targetVal -> targetVal
    for (let base = 0; base < N; base += step) {
      const end = base + stride;
      for (let j = base; j < end; j++) {
        const p0 = j * 2;
        const p1 = (j + stride) * 2;
        if (targetVal) {
          buf[p1] = buf[p0];
          buf[p1 + 1] = buf[p0 + 1];
          buf[p0] = 0;
          buf[p0 + 1] = 0;
        } else {
          buf[p0] = buf[p1];
          buf[p0 + 1] = buf[p1 + 1];
          buf[p1] = 0;
          buf[p1 + 1] = 0;
        }
      }
    }
    return;
  }

  const invNorm = 1 / Math.sqrt(prob);
  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const pKeep = (targetVal ? (j + stride) : j) * 2;
      const pZero = (targetVal ? j : (j + stride)) * 2;
      buf[pKeep] *= invNorm;
      buf[pKeep + 1] *= invNorm;
      buf[pZero] = 0;
      buf[pZero + 1] = 0;
    }
  }
}

exports.applyX = applyX;
exports.applyY = applyY;
exports.applyZ = applyZ;
exports.applyS = applyS;
exports.applyPhase1Q = applyPhase1Q;
exports.applyH = applyH;
exports.applyRX = applyRX;
exports.applyRY = applyRY;
exports.applyRZ = applyRZ;
exports.apply1QMatrix = apply1QMatrix;
exports.applyCX = applyCX;
exports.applyCZ = applyCZ;
exports.applyCP = applyCP;
exports.applySwap = applySwap;
exports.applyCCX = applyCCX;
exports.applyCSwap = applyCSwap;
exports.applyMCX = applyMCX;
exports.applyControlled1Q = applyControlled1Q;
exports.applyXX = applyXX;
exports.applyYY = applyYY;
exports.applyZZ = applyZZ;
exports.applySubspace0110 = applySubspace0110;
exports.applyDiagonalN = applyDiagonalN;
exports.applyMatrixN = applyMatrixN;
exports.applyResetQubit = applyResetQubit;

},
"kernels/wasm-backend.js": function(exports, __req) {
/**
 * WebAssembly & WebAssembly SIMD execution backend.
 * Binds precompiled WASM modules directly to StateBuffer's linear WebAssembly.Memory
 * with zero array copying between JS and WASM.
 */

const { WASM_BASE64, decodeBase64 } = __req("kernels/wasm-bytes.js");
const { WASM_HEADER_BYTES } = __req("memory/state-buffer.js");
const { detectCapabilities } = __req("memory/capability-probe.js");
const jsKernels = __req("kernels/js-kernels.js");

const HDR_MAT_BYTES = 0;
const HDR_SORTED_Q_BYTES = 4096;
const HDR_OFFSETS_BYTES = 4224;
const HDR_SCRATCH_BYTES = 4480;

const compiledModules = {
  simd: null,
  simdThreads: null,
  scalar: null
};

const compilePromises = {
  simd: null,
  simdThreads: null,
  scalar: null
};

/**
 * Compile a WASM variant asynchronously (works in all browsers regardless of module byte size).
 * @param {"simd"|"simdThreads"|"scalar"} variant
 * @returns {Promise<WebAssembly.Module|null>}
 */
async function compileWasmVariantAsync(variant) {
  if (compiledModules[variant]) return compiledModules[variant];
  if (compilePromises[variant]) return compilePromises[variant];

  const caps = detectCapabilities();
  if (!caps.hasWasm) return null;
  if ((variant === "simd" || variant === "simdThreads") && !caps.hasWasmSimd) return null;
  if (variant === "simdThreads" && !caps.hasSharedMemory) return null;

  compilePromises[variant] = (async () => {
    try {
      const bytes = decodeBase64(WASM_BASE64[variant]);
      const mod = await WebAssembly.compile(bytes);
      compiledModules[variant] = mod;
      return mod;
    } catch {
      return null;
    }
  })();

  return compilePromises[variant];
}

/**
 * Attempt synchronous compilation of a WASM variant.
 * Returns null gracefully if the browser main thread disallows synchronous compilation > 4 KB.
 * @param {"simd"|"simdThreads"|"scalar"} variant
 * @returns {WebAssembly.Module|null}
 */
function getOrCompileWasmSync(variant) {
  if (compiledModules[variant]) return compiledModules[variant];
  const caps = detectCapabilities();
  if (!caps.hasWasm) return null;
  if ((variant === "simd" || variant === "simdThreads") && !caps.hasWasmSimd) return null;
  if (variant === "simdThreads" && !caps.hasSharedMemory) return null;

  try {
    const bytes = decodeBase64(WASM_BASE64[variant]);
    const mod = new WebAssembly.Module(bytes);
    compiledModules[variant] = mod;
    return mod;
  } catch {
    // Trigger background async compile so subsequent synchronous runs have it ready
    compileWasmVariantAsync(variant);
    return null;
  }
}

async function warmUpWasmAsync() {
  const caps = detectCapabilities();
  const tasks = [];
  if (caps.hasWasmSimd) tasks.push(compileWasmVariantAsync("simd"));
  if (caps.hasMultithreading) tasks.push(compileWasmVariantAsync("simdThreads"));
  if (caps.hasWasm && !caps.hasWasmSimd) tasks.push(compileWasmVariantAsync("scalar"));
  await Promise.all(tasks);
}

// Kick off non-blocking background compilation in browser environments immediately
if (typeof WebAssembly === "object" && typeof WebAssembly.compile === "function") {
  const caps = detectCapabilities();
  if (caps.hasWasmSimd) compileWasmVariantAsync("simd");
  else if (caps.hasWasm) compileWasmVariantAsync("scalar");
}

/**
 * Stateful WASM instance bound to a specific WebAssembly.Memory.
 */
class WasmExecutor {
  /**
   * @param {"simd"|"simdThreads"|"scalar"} variant
   */
  constructor(variant = "simd") {
    this.variant = variant;
    this.module = null;
    this.instance = null;
    this.boundMemory = null;
    this.cachedBuffer = null;
    this.hdrF64 = null;
    this.hdrI32 = null;
  }

  ensureInstance(wasmMemory) {
    if (!this.module) {
      this.module = getOrCompileWasmSync(this.variant);
      if (!this.module) return false;
    }
    if (this.instance && this.boundMemory === wasmMemory) {
      return true;
    }
    this.instance = new WebAssembly.Instance(this.module, { env: { memory: wasmMemory } });
    this.boundMemory = wasmMemory;
    this.cachedBuffer = null;
    return true;
  }

  _syncHeaderViews(wasmMemory) {
    if (this.cachedBuffer !== wasmMemory.buffer) {
      this.cachedBuffer = wasmMemory.buffer;
      this.hdrF64 = new Float64Array(this.cachedBuffer, HDR_MAT_BYTES, 512);
      this.hdrI32 = new Int32Array(this.cachedBuffer, HDR_SORTED_Q_BYTES, 96); // covers sortedQubits (32) + offsets (64)
    }
  }

  _writeSortedAndOffsets(qubits) {
    const k = qubits.length;
    const sorted = qubits.slice(0).sort((a, b) => a - b);
    const hdrI32 = this.hdrI32;
    for (let i = 0; i < k; i++) {
      hdrI32[i] = sorted[i];
    }
    const offBase = (HDR_OFFSETS_BYTES - HDR_SORTED_Q_BYTES) >> 2;
    hdrI32[offBase] = 0;
    for (let bit = 0; bit < k; bit++) {
      const half = 1 << bit;
      const qMask = 1 << qubits[bit];
      for (let j = 0; j < half; j++) {
        hdrI32[offBase + half + j] = hdrI32[offBase + j] | qMask;
      }
    }
  }

  _writeSorted(qubits) {
    const sorted = qubits.slice(0).sort((a, b) => a - b);
    for (let i = 0; i < sorted.length; i++) {
      this.hdrI32[i] = sorted[i];
    }
  }

  /**
   * Execute a single compiled operation on StateBuffer using WASM exports (or JS fallback).
   * Supports both float64 and float32 uniformly through identical dispatch logic.
   * @param {object} op
   * @param {import("../memory/state-buffer.js").StateBuffer} stateBuffer
   */
  applyOp(op, stateBuffer) {
    const n = stateBuffer.numQubits;
    const isF64 = stateBuffer.precision === "float64";
    const view = stateBuffer.refreshView();

    if (!this.ensureInstance(stateBuffer.wasmMemory)) {
      return applyOpOnViewJS(op, view, n);
    }
    this._syncHeaderViews(stateBuffer.wasmMemory);
    const ex = this.instance.exports;
    const dataPtr = WASM_HEADER_BYTES;
    const halfN = 1 << (n - 1);
    const qtrN = n >= 2 ? (1 << (n - 2)) : 0;

    switch (op.kind) {
      case "x": {
        const fn = isF64 ? ex.apply_x_f64 : ex.apply_x_f32;
        if (fn) { fn(dataPtr, op.q, 0, halfN); return; }
        break;
      }
      case "y": {
        const fn = isF64 ? ex.apply_y_f64 : ex.apply_y_f32;
        if (fn) { fn(dataPtr, op.q, 0, halfN); return; }
        break;
      }
      case "z": {
        const fn = isF64 ? ex.apply_z_f64 : ex.apply_z_f32;
        if (fn) { fn(dataPtr, op.q, 0, halfN); return; }
        break;
      }
      case "h": {
        const fn = isF64 ? ex.apply_h_f64 : ex.apply_h_f32;
        if (fn) { fn(dataPtr, op.q, 0, halfN); return; }
        break;
      }
      case "s":
      case "sdg":
      case "phase1q": {
        const fn = isF64 ? ex.apply_phase_f64 : ex.apply_phase_f32;
        if (fn) {
          const cosL = op.kind === "phase1q" ? op.cosL : 0;
          const sinL = op.kind === "phase1q" ? op.sinL : (op.kind === "s" ? 1 : -1);
          fn(dataPtr, op.q, cosL, sinL, 0, halfN);
          return;
        }
        break;
      }
      case "rx": {
        const fn = isF64 ? ex.apply_rx_f64 : ex.apply_rx_f32;
        if (fn) { fn(dataPtr, op.q, op.c, op.s, 0, halfN); return; }
        break;
      }
      case "ry": {
        const fn = isF64 ? ex.apply_ry_f64 : ex.apply_ry_f32;
        if (fn) { fn(dataPtr, op.q, op.c, op.s, 0, halfN); return; }
        break;
      }
      case "rz": {
        const fn = isF64 ? ex.apply_rz_f64 : ex.apply_rz_f32;
        if (fn) { fn(dataPtr, op.q, op.c, op.s, 0, halfN); return; }
        break;
      }
      case "u2x2": {
        const fn = isF64 ? ex.apply_u2x2_f64 : ex.apply_u2x2_f32;
        if (fn) { this.hdrF64.set(op.mat, 0); fn(dataPtr, op.q, 0, halfN); return; }
        break;
      }
      case "cx": {
        const fn = isF64 ? ex.apply_cx_f64 : ex.apply_cx_f32;
        if (fn) { fn(dataPtr, op.ctrl, op.tgt, 0, qtrN); return; }
        break;
      }
      case "cp": {
        const fn = isF64 ? ex.apply_cp_f64 : ex.apply_cp_f32;
        if (fn) { fn(dataPtr, op.q0, op.q1, op.cosL, op.sinL, 0, qtrN); return; }
        break;
      }
      case "cz": {
        const fn = isF64 ? ex.apply_cz_f64 : ex.apply_cz_f32;
        if (fn) { fn(dataPtr, op.q0, op.q1, 0, qtrN); return; }
        break;
      }
      case "swap": {
        const fn = isF64 ? ex.apply_swap_f64 : ex.apply_swap_f32;
        if (fn) { fn(dataPtr, op.q0, op.q1, 0, qtrN); return; }
        break;
      }
      case "ccx": {
        const fn = isF64 ? ex.apply_mcx_f64 : ex.apply_mcx_f32;
        if (fn && n >= 3) {
          this._writeSorted([op.c0, op.c1, op.tgt]);
          fn(dataPtr, 3, (1 << op.c0) | (1 << op.c1), 1 << op.tgt, 0, 1 << (n - 3));
          return;
        }
        break;
      }
      case "cswap": {
        const fn = isF64 ? ex.apply_cswap_f64 : ex.apply_cswap_f32;
        if (fn && n >= 3) {
          this._writeSorted([op.ctrl, op.q0, op.q1]);
          fn(dataPtr, 1 << op.q0, 1 << op.q1, 1 << op.ctrl, 0, 1 << (n - 3));
          return;
        }
        break;
      }
      case "mcx": {
        const fn = isF64 ? ex.apply_mcx_f64 : ex.apply_mcx_f32;
        if (fn && op.allQubits.length <= 30) {
          this._writeSorted(op.allQubits);
          fn(dataPtr, op.allQubits.length, op.onesMask, 1 << op.tgt, 0, 1 << (n - op.allQubits.length));
          return;
        }
        break;
      }
      case "cu2x2": {
        const fn = isF64 ? ex.apply_controlled_u2x2_f64 : ex.apply_controlled_u2x2_f32;
        if (fn && op.allQubits.length <= 30) {
          this.hdrF64.set(op.mat, 0);
          this._writeSorted(op.allQubits);
          fn(dataPtr, op.allQubits.length, op.onesMask, 1 << op.tgt, 0, 1 << (n - op.allQubits.length));
          return;
        }
        break;
      }
      case "diagn": {
        const fn = isF64 ? ex.apply_diag_n_f64 : ex.apply_diag_n_f32;
        if (fn && op.qubits.length <= 5) {
          this.hdrF64.set(op.diag, 0);
          this._writeSortedAndOffsets(op.qubits);
          fn(dataPtr, op.qubits.length, 0, 1 << (n - op.qubits.length));
          return;
        }
        break;
      }
      case "matn": {
        const fn2 = isF64 ? ex.apply_mat_2q_f64 : ex.apply_mat_2q_f32;
        if (op.qubits.length === 2 && fn2) {
          this.hdrF64.set(op.mat, 0);
          fn2(dataPtr, op.qubits[0], op.qubits[1], 0, qtrN);
          return;
        }
        const fnN = isF64 ? ex.apply_mat_n_f64 : ex.apply_mat_n_f32;
        if (fnN && op.qubits.length <= 4) {
          this.hdrF64.set(op.mat, 0);
          this._writeSortedAndOffsets(op.qubits);
          fnN(dataPtr, op.qubits.length, HDR_SCRATCH_BYTES, 0, 1 << (n - op.qubits.length));
          return;
        }
        break;
      }
      default:
        break;
    }

    // Fallback to JS kernel on the exact same memory view
    applyOpOnViewJS(op, view, n);
  }

  /**
   * Compute marginal probability P(q == 1) using WASM SIMD if available.
   */
  qubitProb1(stateBuffer, q) {
    const n = stateBuffer.numQubits;
    const isF64 = stateBuffer.precision === "float64";
    const view = stateBuffer.refreshView();
    if (this.ensureInstance(stateBuffer.wasmMemory)) {
      const ex = this.instance.exports;
      const fn = isF64 ? ex.qubit_prob1_f64 : ex.qubit_prob1_f32;
      if (fn) {
        return fn(WASM_HEADER_BYTES, q, 0, 1 << (n - 1));
      }
    }
    const N = 1 << n;
    const stride = 1 << q;
    const step = stride << 1;
    let p = 0;
    for (let base = stride; base < N; base += step) {
      const end = base + stride;
      for (let j = base; j < end; j++) {
        const idx = j * 2;
        const r = view[idx];
        const im = view[idx + 1];
        p += r * r + im * im;
      }
    }
    return p;
  }

  /**
   * Compute total norm sum |amp|^2 using WASM SIMD if available.
   */
  norm(stateBuffer) {
    const n = stateBuffer.numQubits;
    const isF64 = stateBuffer.precision === "float64";
    const view = stateBuffer.refreshView();
    const N = 1 << n;
    if (this.ensureInstance(stateBuffer.wasmMemory)) {
      const ex = this.instance.exports;
      const fn = isF64 ? ex.sum_prob_range_f64 : ex.sum_prob_range_f32;
      if (fn) {
        return fn(WASM_HEADER_BYTES, 0, N);
      }
    }
    let acc = 0;
    for (let i = 0; i < N * 2; i += 2) {
      const r = view[i];
      const im = view[i + 1];
      acc += r * r + im * im;
    }
    return acc;
  }
}

/**
 * Execute an IR gate op directly on a Float64Array / Float32Array view using JS kernels.
 */
function applyOpOnViewJS(op, view, numQubits) {
  switch (op.kind) {
    case "nop":
    case "barrier":
      return;
    case "x": jsKernels.applyX(view, numQubits, op.q); return;
    case "y": jsKernels.applyY(view, numQubits, op.q); return;
    case "z": jsKernels.applyZ(view, numQubits, op.q); return;
    case "s": jsKernels.applyS(view, numQubits, op.q, 1); return;
    case "sdg": jsKernels.applyS(view, numQubits, op.q, -1); return;
    case "phase1q": jsKernels.applyPhase1Q(view, numQubits, op.q, op.cosL, op.sinL); return;
    case "h": jsKernels.applyH(view, numQubits, op.q); return;
    case "rx": jsKernels.applyRX(view, numQubits, op.q, op.c, op.s); return;
    case "ry": jsKernels.applyRY(view, numQubits, op.q, op.c, op.s); return;
    case "rz": jsKernels.applyRZ(view, numQubits, op.q, op.c, op.s); return;
    case "u2x2": jsKernels.apply1QMatrix(view, numQubits, op.q, op.mat); return;
    case "cx": jsKernels.applyCX(view, numQubits, op.ctrl, op.tgt); return;
    case "cz": jsKernels.applyCZ(view, numQubits, op.q0, op.q1); return;
    case "cp": jsKernels.applyCP(view, numQubits, op.q0, op.q1, op.cosL, op.sinL); return;
    case "swap": jsKernels.applySwap(view, numQubits, op.q0, op.q1); return;
    case "ccx": jsKernels.applyCCX(view, numQubits, op.c0, op.c1, op.tgt); return;
    case "cswap": jsKernels.applyCSwap(view, numQubits, op.ctrl, op.q0, op.q1); return;
    case "mcx": jsKernels.applyMCX(view, numQubits, op.ctrls, op.tgt, op.ctrlValMask); return;
    case "cu2x2": jsKernels.applyControlled1Q(view, numQubits, op.ctrls, op.tgt, op.mat, op.ctrlValMask); return;
    case "xx": jsKernels.applyXX(view, numQubits, op.q0, op.q1, op.c, op.s); return;
    case "yy": jsKernels.applyYY(view, numQubits, op.q0, op.q1, op.c, op.s); return;
    case "zz": jsKernels.applyZZ(view, numQubits, op.q0, op.q1, op.c, op.s); return;
    case "sub0110": jsKernels.applySubspace0110(view, numQubits, op.q0, op.q1, op.mat); return;
    case "diagn": jsKernels.applyDiagonalN(view, numQubits, op.qubits, op.diag); return;
    case "matn": jsKernels.applyMatrixN(view, numQubits, op.qubits, op.mat); return;
    default:
      throw new Error(`Unsupported kernel op kind "${op.kind}".`);
  }
}

exports.compileWasmVariantAsync = compileWasmVariantAsync;
exports.warmUpWasmAsync = warmUpWasmAsync;
exports.getOrCompileWasmSync = getOrCompileWasmSync;
exports.applyOpOnViewJS = applyOpOnViewJS;
exports.WasmExecutor = WasmExecutor;

},
"ir/optimizer.js": function(exports, __req) {
/**
 * Circuit Optimization & Intelligent Gate Fusion Pass (inspired by Qiskit Aer).
 *
 * Optimizations preserve exact quantum circuit semantics and global phase:
 *   1. Dead-op removal (`nop`, `barrier` in pure unitary regions)
 *   2. Consecutive 1-qubit gate merging & exact identity cancellation
 *   3. Topological commuting-gate packing (`packCommutingOps`, up to `fusionMaxQubits = 4`)
 *   4. Diagonal gate fusion (`z`, `s`, `sdg`, `phase1q`, `rz`, `cz`, `cp`, `zz`, `diagn`)
 *   5. Cost-based multi-qubit unitary fusion (`matn`, 2..4 qubits) using dynamic programming when `numQubits >= fusionThreshold`
 */

const { applyOpOnViewJS } = __req("kernels/wasm-backend.js");
const { multiplyFlatMatrices } = __req("math/complex-matrix.js");

const SQRT1_2 = Math.SQRT1_2;

function isExactIdentity1Q(m, tol = 1e-13) {
  return (
    Math.abs(m[0] - 1) <= tol && Math.abs(m[1]) <= tol &&
    Math.abs(m[2]) <= tol && Math.abs(m[3]) <= tol &&
    Math.abs(m[4]) <= tol && Math.abs(m[5]) <= tol &&
    Math.abs(m[6] - 1) <= tol && Math.abs(m[7]) <= tol
  );
}

/**
 * Convert any 1-qubit IR op into a 2x2 interleaved Float64Array [u00, u01, u10, u11].
 */
function op1QToMatrix(op) {
  switch (op.kind) {
    case "x": return new Float64Array([0, 0, 1, 0, 1, 0, 0, 0]);
    case "y": return new Float64Array([0, 0, 0, -1, 0, 1, 0, 0]);
    case "z": return new Float64Array([1, 0, 0, 0, 0, 0, -1, 0]);
    case "h": return new Float64Array([SQRT1_2, 0, SQRT1_2, 0, SQRT1_2, 0, -SQRT1_2, 0]);
    case "s": return new Float64Array([1, 0, 0, 0, 0, 0, 0, 1]);
    case "sdg": return new Float64Array([1, 0, 0, 0, 0, 0, 0, -1]);
    case "phase1q": return new Float64Array([1, 0, 0, 0, 0, 0, op.cosL, op.sinL]);
    case "rx": return new Float64Array([op.c, 0, 0, -op.s, 0, -op.s, op.c, 0]);
    case "ry": return new Float64Array([op.c, 0, -op.s, 0, op.s, 0, op.c, 0]);
    case "rz": return new Float64Array([op.c, -op.s, 0, 0, 0, 0, op.c, op.s]);
    case "u2x2": return op.mat;
    default: return null;
  }
}

function isSingleQubitUnitary(op) {
  return !op.condition && (
    op.kind === "x" || op.kind === "y" || op.kind === "z" || op.kind === "h" ||
    op.kind === "s" || op.kind === "sdg" || op.kind === "phase1q" ||
    op.kind === "rx" || op.kind === "ry" || op.kind === "rz" || op.kind === "u2x2"
  );
}

function isDiagonalOp(op) {
  if (op.condition) return false;
  return (
    op.kind === "z" || op.kind === "s" || op.kind === "sdg" ||
    op.kind === "phase1q" || op.kind === "rz" ||
    op.kind === "cz" || op.kind === "cp" || op.kind === "zz" || op.kind === "diagn"
  );
}

function isFusableUnitary(op, maxFusedQubits) {
  if (op.condition) return false;
  if (op.kind === "measure" || op.kind === "reset" || op.kind === "barrier" || op.kind === "nop") {
    return false;
  }
  return op.qubits && op.qubits.length <= maxFusedQubits;
}

/**
 * Extract the diagonal vector (length 2^k * 2) for a diagonal op on remapped qubits `0..k-1`.
 */
function evalOpDiag(op, qubitMap, k) {
  const dim = 1 << k;
  const diag = new Float64Array(dim * 2);
  for (let i = 0; i < dim; i++) {
    diag[i * 2] = 1;
  }

  switch (op.kind) {
    case "z": {
      const bit = 1 << qubitMap.get(op.q);
      for (let i = 0; i < dim; i++) {
        if (i & bit) diag[i * 2] = -1;
      }
      return diag;
    }
    case "s":
    case "sdg": {
      const bit = 1 << qubitMap.get(op.q);
      const im = op.kind === "s" ? 1 : -1;
      for (let i = 0; i < dim; i++) {
        if (i & bit) { diag[i * 2] = 0; diag[i * 2 + 1] = im; }
      }
      return diag;
    }
    case "phase1q": {
      const bit = 1 << qubitMap.get(op.q);
      for (let i = 0; i < dim; i++) {
        if (i & bit) { diag[i * 2] = op.cosL; diag[i * 2 + 1] = op.sinL; }
      }
      return diag;
    }
    case "rz": {
      const bit = 1 << qubitMap.get(op.q);
      for (let i = 0; i < dim; i++) {
        diag[i * 2] = op.c;
        diag[i * 2 + 1] = (i & bit) ? op.s : -op.s;
      }
      return diag;
    }
    case "cz": {
      const m = (1 << qubitMap.get(op.q0)) | (1 << qubitMap.get(op.q1));
      for (let i = 0; i < dim; i++) {
        if ((i & m) === m) diag[i * 2] = -1;
      }
      return diag;
    }
    case "cp": {
      const m = (1 << qubitMap.get(op.q0)) | (1 << qubitMap.get(op.q1));
      for (let i = 0; i < dim; i++) {
        if ((i & m) === m) { diag[i * 2] = op.cosL; diag[i * 2 + 1] = op.sinL; }
      }
      return diag;
    }
    case "zz": {
      const b0 = 1 << qubitMap.get(op.q0);
      const b1 = 1 << qubitMap.get(op.q1);
      for (let i = 0; i < dim; i++) {
        const same = (((i & b0) !== 0) === ((i & b1) !== 0));
        diag[i * 2] = op.c;
        diag[i * 2 + 1] = same ? -op.s : op.s;
      }
      return diag;
    }
    case "diagn": {
      const mapped = op.qubits.map((q) => qubitMap.get(q));
      for (let i = 0; i < dim; i++) {
        let idx = 0;
        for (let b = 0; b < mapped.length; b++) {
          if (i & (1 << mapped[b])) idx |= (1 << b);
        }
        diag[i * 2] = op.diag[idx * 2];
        diag[i * 2 + 1] = op.diag[idx * 2 + 1];
      }
      return diag;
    }
    default:
      return null;
  }
}

/**
 * Fuse a list of diagonal ops into a single `diagn` op.
 */
function fuseDiagonalOps(opsList) {
  const qSet = new Set();
  for (const op of opsList) {
    for (const q of op.qubits) qSet.add(q);
  }
  const qubits = Array.from(qSet).sort((a, b) => a - b);
  const k = qubits.length;
  const dim = 1 << k;
  const qMap = new Map();
  qubits.forEach((q, idx) => qMap.set(q, idx));

  const diag = new Float64Array(dim * 2);
  for (let i = 0; i < dim; i++) diag[i * 2] = 1;

  for (const op of opsList) {
    const d = evalOpDiag(op, qMap, k);
    for (let i = 0; i < dim; i++) {
      const off = i * 2;
      const ar = diag[off], ai = diag[off + 1];
      const br = d[off], bi = d[off + 1];
      diag[off] = ar * br - ai * bi;
      diag[off + 1] = ar * bi + ai * br;
    }
  }

  return { kind: "diagn", qubits, diag };
}

/**
 * Fuse an arbitrary sequence of unitary ops on <= 4 qubits into a single `matn` (or `u2x2`) op
 * by evolving the 2^k columns of the identity matrix using our exact JS kernels.
 */
function fuseUnitaryOps(opsList) {
  const qSet = new Set();
  for (const op of opsList) {
    for (const q of op.qubits) qSet.add(q);
  }
  const qubits = Array.from(qSet).sort((a, b) => a - b);
  const k = qubits.length;
  const dim = 1 << k;
  const qMap = new Map();
  qubits.forEach((q, idx) => qMap.set(q, idx));

  // Column j of U is U |j>. Start each column vector |j>, apply ops in order, write row-major matrix.
  const colVec = new Float64Array(dim * 2);
  const mat = new Float64Array(dim * dim * 2);

  // Remap ops to 0..k-1
  const remappedOps = opsList.map((op) => remapOp(op, qMap));

  for (let col = 0; col < dim; col++) {
    colVec.fill(0);
    colVec[col * 2] = 1;
    for (const rOp of remappedOps) {
      applyOpOnViewJS(rOp, colVec, k);
    }
    for (let row = 0; row < dim; row++) {
      const dst = (row * dim + col) * 2;
      const src = row * 2;
      mat[dst] = colVec[src];
      mat[dst + 1] = colVec[src + 1];
    }
  }

  if (k === 1) {
    return { kind: "u2x2", q: qubits[0], qubits, mat };
  }
  return { kind: "matn", qubits, mat };
}

function remapOp(op, qMap) {
  const m = (q) => qMap.get(q);
  switch (op.kind) {
    case "x":
    case "y":
    case "z":
    case "h":
    case "s":
    case "sdg":
    case "phase1q":
    case "rx":
    case "ry":
    case "rz":
    case "u2x2":
      return { ...op, q: m(op.q), qubits: [m(op.q)] };
    case "cx":
      return { ...op, ctrl: m(op.ctrl), tgt: m(op.tgt), qubits: [m(op.ctrl), m(op.tgt)] };
    case "cz":
    case "cp":
    case "swap":
    case "xx":
    case "yy":
    case "zz":
    case "sub0110":
      return { ...op, q0: m(op.q0), q1: m(op.q1), qubits: [m(op.q0), m(op.q1)] };
    case "ccx":
      return { ...op, c0: m(op.c0), c1: m(op.c1), tgt: m(op.tgt), qubits: [m(op.c0), m(op.c1), m(op.tgt)] };
    case "cswap":
      return { ...op, ctrl: m(op.ctrl), q0: m(op.q0), q1: m(op.q1), qubits: [m(op.ctrl), m(op.q0), m(op.q1)] };
    case "mcx":
    case "cu2x2": {
      const ctrls = op.ctrls.map(m);
      const tgt = m(op.tgt);
      let onesMask = 0;
      for (let i = 0; i < ctrls.length; i++) {
        if (op.ctrlValMask === undefined || op.ctrlValMask < 0 || (op.ctrlValMask & (1 << i))) {
          onesMask |= 1 << ctrls[i];
        }
      }
      return { ...op, ctrls, tgt, allQubits: ctrls.concat([tgt]), onesMask, qubits: ctrls.concat([tgt]) };
    }
    case "diagn":
    case "matn":
      return { ...op, qubits: op.qubits.map(m) };
    default:
      return op;
  }
}

/**
 * Pass 1: Merge consecutive single-qubit gates per wire inside a pure unitary segment.
 * Preserves topological dependencies across multi-qubit gates.
 */
function fuseSingleQubitRuns(ops, numQubits) {
  const pending1Q = new Array(numQubits).fill(null);
  const out = [];

  const flushQubit = (q) => {
    const p = pending1Q[q];
    if (!p) return;
    pending1Q[q] = null;
    if (p.count === 1) {
      out.push(p.firstOp);
    } else if (!isExactIdentity1Q(p.mat)) {
      out.push({ kind: "u2x2", q, qubits: [q], mat: p.mat });
    }
  };

  for (const op of ops) {
    if (op.kind === "nop" || op.kind === "barrier") continue;
    if (isSingleQubitUnitary(op)) {
      const q = op.q;
      const cur = pending1Q[q];
      const m = op1QToMatrix(op);
      if (!cur) {
        pending1Q[q] = { firstOp: op, mat: m, count: 1 };
      } else {
        // Order: op after cur -> U_new = M_op * M_cur
        cur.mat = multiplyFlatMatrices(m, cur.mat, 2);
        cur.count++;
      }
    } else {
      if (op.qubits) {
        for (const q of op.qubits) flushQubit(q);
      }
      out.push(op);
    }
  }

  for (let q = 0; q < numQubits; q++) flushQubit(q);
  return out;
}

/**
 * Pass 2: Merge commuting adjacent dense diagonal gates (rz, z, s, sdg, phase1q, zz)
 * up to `maxDiagQubits`. Leaves sparse 25%-touch controlled-phase (`cp`, `cz`) alone
 * unless at least one dense diagonal or >= 4 ops overlap on the exact same 2 qubits.
 */
function fuseDiagonalRuns(ops, maxDiagQubits = 3) {
  const out = [];
  let i = 0;
  while (i < ops.length) {
    const isDenseDiag = (op) =>
      op.kind === "rz" || op.kind === "zz" || op.kind === "diagn" ||
      op.kind === "z" || op.kind === "s" || op.kind === "sdg" || op.kind === "phase1q";

    if (!isDiagonalOp(ops[i]) || ops[i].qubits.length > maxDiagQubits) {
      out.push(ops[i]);
      i++;
      continue;
    }

    const run = [ops[i]];
    const qSet = new Set(ops[i].qubits);
    let denseCount = isDenseDiag(ops[i]) ? 1 : 0;
    let j = i + 1;
    while (j < ops.length && isDiagonalOp(ops[j])) {
      const added = [];
      for (const q of ops[j].qubits) {
        if (!qSet.has(q)) added.push(q);
      }
      if (qSet.size + added.length > maxDiagQubits) break;
      for (const q of added) qSet.add(q);
      if (isDenseDiag(ops[j])) denseCount++;
      run.push(ops[j]);
      j++;
    }

    // Only fuse into dense diagn when we eliminate >=2 full/dense passes (e.g. zz+rz) or >=4 ops on <=2 qubits
    const shouldFuse = run.length >= 2 && (denseCount >= 2 || (qSet.size <= 2 && run.length >= 3));
    if (!shouldFuse) {
      for (const r of run) out.push(r);
    } else {
      out.push(fuseDiagonalOps(run));
    }
    i = j;
  }
  return out;
}

/**
 * Pass 2b: Topological commuting-gate packer.
 * Reorders commuting unitary gates into contiguous <= `maxPackQubits`-qubit clusters
 * without ever violating causal DAG dependencies, enabling multi-qubit fusion on
 * circuits whose gates interleave across many qubits (e.g., random / QFT / ansatz).
 */
function packCommutingOps(ops, numQubits, maxPackQubits) {
  if (ops.length < 3 || maxPackQubits < 2) return ops;

  const buckets = [];
  const lastCluster = new Int32Array(numQubits).fill(-1);

  for (let i = 0; i < ops.length; i++) {
    const op = ops[i];
    const qList = op.qubits;
    if (!qList || qList.length === 0 || qList.length > maxPackQubits || op.condition) {
      const idx = buckets.length;
      buckets.push({ ops: [op], qSet: new Set(qList || []), sealed: true });
      if (qList) {
        for (let t = 0; t < qList.length; t++) lastCluster[qList[t]] = idx;
      }
      continue;
    }

    let maxIdx = -1;
    for (let t = 0; t < qList.length; t++) {
      const c = lastCluster[qList[t]];
      if (c > maxIdx) maxIdx = c;
    }

    if (maxIdx >= 0 && !buckets[maxIdx].sealed) {
      const target = buckets[maxIdx];
      let newQCount = target.qSet.size;
      for (let t = 0; t < qList.length; t++) {
        if (!target.qSet.has(qList[t])) newQCount++;
      }
      if (newQCount <= maxPackQubits) {
        target.ops.push(op);
        for (let t = 0; t < qList.length; t++) {
          target.qSet.add(qList[t]);
          lastCluster[qList[t]] = maxIdx;
        }
        continue;
      }
    }

    const idx = buckets.length;
    buckets.push({ ops: [op], qSet: new Set(qList), sealed: false });
    for (let t = 0; t < qList.length; t++) lastCluster[qList[t]] = idx;
  }

  const out = [];
  for (let b = 0; b < buckets.length; b++) {
    const list = buckets[b].ops;
    for (let k = 0; k < list.length; k++) out.push(list[k]);
  }
  return out;
}

/**
 * Pass 3: Qiskit Aer-style Cost-Based DP Fusion over unitary runs.
 * Calibrated for browser WASM SIMD + memory-bandwidth cost model:
 *   - Sparse controlled phase (`cp`, `cz`) touches 25% of statevector -> low cost 0.30
 *   - `cx` / `swap` touches 50% with zero FLOPs -> cost 0.55
 *   - Full 1Q unitary (`h`, `rx`, `ry`, `rz`, `u2x2`) touches 100% -> cost 1.00
 *   - Register-only fused 2Q (`apply_mat_2q`) -> cost 1.25 (wins whenever >=2 full/CX ops fuse!)
 */
function costBasedFusion(ops, maxFusedQubits = 4, costFactor = 1.8) {
  if (ops.length < 2) return ops;

  const estimateOpCost = (op) => {
    if (op.kind === "cp" || op.kind === "cz") return 0.30;
    if (op.kind === "cx" || op.kind === "swap") return 0.55;
    if (op.kind === "ccx" || op.kind === "cswap" || op.kind === "mcx") return 0.35;
    if (op.kind === "diagn") return 0.85;
    if (isSingleQubitUnitary(op)) return 1.0;
    return costFactor;
  };

  const fusedMatrixCost = (nQubits) => {
    switch (nQubits) {
      case 1: return 1.0;
      case 2: return 1.25;
      case 3: return 2.8;
      case 4: return 6.0;
      default: return Math.pow(costFactor, Math.max(1, nQubits - 1));
    }
  };

  const n = ops.length;
  const costs = new Float64Array(n);
  const fusionFrom = new Int32Array(n);
  const maxLookback = 48;

  costs[0] = estimateOpCost(ops[0]);
  fusionFrom[0] = 0;

  for (let i = 1; i < n; i++) {
    const singleCost = estimateOpCost(ops[i]);
    costs[i] = costs[i - 1] + singleCost;
    fusionFrom[i] = i;

    if (!isFusableUnitary(ops[i], maxFusedQubits)) continue;

    const qSet = new Set(ops[i].qubits);
    let allDiag = isDiagonalOp(ops[i]);
    let sparseCount = (ops[i].kind === "cp" || ops[i].kind === "cz") ? 1 : 0;
    const minJ = Math.max(0, i - maxLookback);

    for (let j = i - 1; j >= minJ; j--) {
      const opJ = ops[j];
      if (!isFusableUnitary(opJ, maxFusedQubits)) break;
      for (const q of opJ.qubits) qSet.add(q);
      if (qSet.size > maxFusedQubits) break;

      if (!isDiagonalOp(opJ)) allDiag = false;
      if (opJ.kind === "cp" || opJ.kind === "cz") sparseCount++;

      const sliceLen = i - j + 1;
      let blockCost;
      if (allDiag && sparseCount === sliceLen) {
        blockCost = sliceLen * 0.30 + 0.5;
      } else if (allDiag) {
        blockCost = 0.90;
      } else {
        blockCost = fusedMatrixCost(qSet.size);
      }

      const fusedCost = blockCost + (j > 0 ? costs[j - 1] : 0);
      if (fusedCost < costs[i]) {
        costs[i] = fusedCost;
        fusionFrom[i] = j;
      }
    }
  }

  const out = [];
  for (let i = n - 1; i >= 0;) {
    const start = fusionFrom[i];
    if (start === i) {
      out.push(ops[i]);
    } else {
      const slice = ops.slice(start, i + 1);
      if (slice.every(isDiagonalOp)) {
        out.push(fuseDiagonalOps(slice));
      } else {
        out.push(fuseUnitaryOps(slice));
      }
    }
    i = start - 1;
  }
  out.reverse();
  return out;
}

/**
 * Optimize a flat IR operation list while strictly preserving measurement, reset,
 * classical condition, and callback boundaries.
 * @param {object[]} ops
 * @param {number} numQubits
 * @param {object} [opts]
 */
function optimizeIR(ops, numQubits, opts = {}) {
  if (opts.fusion === false || opts.preserveCallbacks) {
    return ops.filter((op) => op.kind !== "nop" && op.kind !== "barrier");
  }

  const fusionThreshold = typeof opts.fusionThreshold === "number" ? opts.fusionThreshold : 10;
  const maxFusedQubits = typeof opts.fusionMaxQubits === "number" ? Math.min(4, Math.max(2, opts.fusionMaxQubits)) : 4;
  const maxDiagQubits = typeof opts.maxDiagQubits === "number" ? opts.maxDiagQubits : Math.min(4, maxFusedQubits + 1);
  const enableMultiFusion = numQubits >= fusionThreshold;

  const optimized = [];
  let segment = [];

  const flushSegment = () => {
    if (!segment.length) return;
    let cur = fuseSingleQubitRuns(segment, numQubits);
    if (enableMultiFusion && cur.length >= 2) {
      cur = packCommutingOps(cur, numQubits, Math.min(4, maxFusedQubits));
      cur = fuseSingleQubitRuns(cur, numQubits);
      cur = fuseDiagonalRuns(cur, maxDiagQubits);
      cur = costBasedFusion(cur, maxFusedQubits);
    }
    for (const op of cur) optimized.push(op);
    segment = [];
  };

  for (const op of ops) {
    if (op.kind === "nop" || op.kind === "barrier") continue;
    if (op.condition || op.kind === "measure" || op.kind === "reset") {
      flushSegment();
      optimized.push(op);
    } else {
      segment.push(op);
    }
  }
  flushSegment();

  return optimized;
}

exports.op1QToMatrix = op1QToMatrix;
exports.optimizeIR = optimizeIR;

},
"backends/backend-selector.js": function(exports, __req) {
/**
 * Adaptive Hardware-Aware Backend Selector.
 * Chooses optimal execution backend (`js`, `wasm`, `wasm-simd`, `wasm-threads`, `webgpu`)
 * based on detected runtime capabilities, circuit size, precision, and sync/async mode.
 */

const { detectCapabilities } = __req("memory/capability-probe.js");
const { WasmExecutor, applyOpOnViewJS, getOrCompileWasmSync, compileWasmVariantAsync } = __req("kernels/wasm-backend.js");
const { CapabilityError, ValidationError } = __req("errors.js");

const VALID_BACKENDS = Object.freeze([
  "auto",
  "js",
  "wasm",
  "wasm-simd",
  "wasm-threads",
  "webgpu"
]);

/**
 * Select the best backend for the given circuit parameters and capabilities.
 * @param {object} params
 * @param {number} params.numQubits
 * @param {number} params.opCount
 * @param {boolean} params.isAsync
 * @param {"float32"|"float64"} [params.precision="float64"]
 * @param {string} [params.requestedBackend="auto"]
 * @param {number} [params.parallelThreshold=16]
 * @param {boolean} [params.hasWorkerPool=false]
 * @param {boolean} [params.hasWebGPUExecutor=false]
 * @returns {{ backend: string, storageMode: "arraybuffer"|"wasm"|"wasm-shared", reason: string }}
 */
function selectBackend({
  numQubits,
  opCount = 0,
  isAsync = false,
  precision = "float64",
  requestedBackend = "auto",
  parallelThreshold = 16,
  hasWorkerPool = false,
  hasWebGPUExecutor = false
}) {
  if (!VALID_BACKENDS.includes(requestedBackend)) {
    throw new ValidationError(
      `Unsupported backend "${requestedBackend}". Valid choices: ${VALID_BACKENDS.join(", ")}.`
    );
  }
  if (precision !== "float64" && precision !== "float32") {
    throw new ValidationError(
      `Unsupported precision "${precision}". Valid choices: float64, float32.`
    );
  }

  const caps = detectCapabilities();

  if (requestedBackend === "js") {
    return { backend: "js", storageMode: "arraybuffer", reason: "explicit-js" };
  }

  if (requestedBackend === "wasm") {
    if (!caps.hasWasm) throw new CapabilityError("WebAssembly is not supported in this runtime.");
    if (!getOrCompileWasmSync("scalar") && !isAsync) {
      return { backend: "js", storageMode: "arraybuffer", reason: "wasm-sync-compile-fallback" };
    }
    return { backend: "wasm", storageMode: "wasm", reason: "explicit-wasm" };
  }

  if (requestedBackend === "wasm-simd") {
    if (!caps.hasWasmSimd) throw new CapabilityError("WebAssembly SIMD is not supported in this runtime.");
    return { backend: "wasm-simd", storageMode: "wasm", reason: "explicit-wasm-simd" };
  }

  if (requestedBackend === "wasm-threads") {
    if (!caps.hasMultithreading) {
      throw new CapabilityError("WebAssembly multithreading (SharedArrayBuffer + Workers) is not available.");
    }
    if (!isAsync) {
      throw new CapabilityError('Backend "wasm-threads" requires async execution via runAsync().');
    }
    return { backend: "wasm-threads", storageMode: "wasm-shared", reason: "explicit-wasm-threads" };
  }

  if (requestedBackend === "webgpu") {
    if (!caps.hasWebGPU || !hasWebGPUExecutor) {
      throw new CapabilityError("WebGPU is not available in this runtime.");
    }
    if (!isAsync) {
      throw new CapabilityError('Backend "webgpu" requires async execution via runAsync().');
    }
    return { backend: "webgpu", storageMode: "arraybuffer", reason: "explicit-webgpu" };
  }

  // ---- Adaptive automatic selection ("auto") ----
  // Small circuits (<= 7 qubits, <= 128 amplitudes): JS TypedArray avoids WASM/IPC call overhead
  if (numQubits <= 7) {
    return { backend: "js", storageMode: "arraybuffer", reason: "small-circuit-js" };
  }

  // Async WebGPU: beneficial for deep float32 workloads >= 16 qubits when GPU buffer limits accommodate
  if (isAsync && precision === "float32" && caps.webgpuAvailable && hasWebGPUExecutor && numQubits >= 16 && opCount >= 40) {
    const neededBytes = Math.pow(2, numQubits) * 8;
    const maxGpuBytes = caps.webgpuLimits?.maxStorageBufferBindingSize || 0;
    if (neededBytes <= maxGpuBytes) {
      return { backend: "webgpu", storageMode: "arraybuffer", reason: "adaptive-webgpu-f32" };
    }
  }

  // Async multi-threaded WASM SIMD over SharedArrayBuffer when statevector >= parallelThreshold and cores > 1
  if (isAsync && hasWorkerPool && caps.hasMultithreading && caps.logicalCores > 1 && numQubits >= parallelThreshold) {
    return { backend: "wasm-threads", storageMode: "wasm-shared", reason: "adaptive-wasm-threads" };
  }

  // Single-threaded WASM SIMD
  if (caps.hasWasmSimd) {
    if (isAsync || getOrCompileWasmSync("simd")) {
      return { backend: "wasm-simd", storageMode: "wasm", reason: "adaptive-wasm-simd" };
    }
  }

  // Baseline scalar WASM
  if (caps.hasWasm) {
    if (isAsync || getOrCompileWasmSync("scalar")) {
      return { backend: "wasm", storageMode: "wasm", reason: "adaptive-wasm-scalar" };
    }
  }

  return { backend: "js", storageMode: "arraybuffer", reason: "fallback-js" };
}

async function ensureBackendReadyAsync(backend) {
  if (backend === "wasm-simd") await compileWasmVariantAsync("simd");
  else if (backend === "wasm-threads") await compileWasmVariantAsync("simdThreads");
  else if (backend === "wasm") await compileWasmVariantAsync("scalar");
}

function createSyncExecutor(backend) {
  if (backend === "wasm-simd") return new WasmExecutor("simd");
  if (backend === "wasm") return new WasmExecutor("scalar");
  return {
    applyOp(op, stateBuffer) {
      applyOpOnViewJS(op, stateBuffer.refreshView(), stateBuffer.numQubits);
    }
  };
}

exports.ensureBackendReadyAsync = ensureBackendReadyAsync;
exports.selectBackend = selectBackend;
exports.createSyncExecutor = createSyncExecutor;
exports.VALID_BACKENDS = VALID_BACKENDS;

},
"sampling/measurement.js": function(exports, __req) {
/**
 * High-performance measurement, probability, state collapse, partial trace,
 * and O(2^n + shots log shots) single-pass shot sampling engine.
 */

const { ComplexValue } = __req("math/safe-expr.js");
const { roundFloat } = __req("math/complex-matrix.js");
const { NumericalValidationError, ValidationError } = __req("errors.js");

/**
 * Create a fast deterministic PRNG (Mulberry32) when a seed is provided,
 * otherwise return Math.random.
 * @param {number} [seed]
 * @returns {() => number}
 */
function createRng(seed) {
  if (seed === undefined || seed === null) return () => Math.random();
  let s = (Number(seed) >>> 0) || 1;
  return function mulberry32() {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Compute per-qubit marginal probability P(q_w = 1) in a single O(2^n) sweep.
 * @param {Float64Array|Float32Array} view
 * @param {number} numQubits
 * @param {boolean} [reverseBitOrder=false]
 * @returns {number[]}
 */
function computeMarginalProbabilities(view, numQubits, reverseBitOrder = false) {
  const N = Math.pow(2, numQubits);
  const probs = new Float64Array(numQubits);

  for (let i = 0; i < N; i++) {
    const pIdx = i * 2;
    const r = view[pIdx];
    const im = view[pIdx + 1];
    if (r === 0 && im === 0) continue;
    const p = r * r + im * im;
    if (!Number.isFinite(p)) {
      throw new NumericalValidationError(`Non-finite amplitude detected at basis index ${i}.`);
    }
    if (i < 0x80000000) {
      let bits = i;
      while (bits) {
        const lsb = bits & -bits;
        const bitPos = 31 - Math.clz32(lsb);
        const wire = reverseBitOrder ? (numQubits - 1) - bitPos : bitPos;
        probs[wire] += p;
        bits ^= lsb;
      }
    } else {
      for (let bitPos = 0; bitPos < numQubits; bitPos++) {
        if (Math.floor(i / Math.pow(2, bitPos)) % 2 === 1) {
          const wire = reverseBitOrder ? (numQubits - 1) - bitPos : bitPos;
          probs[wire] += p;
        }
      }
    }
  }

  const out = new Array(numQubits);
  for (let w = 0; w < numQubits; w++) {
    out[w] = roundFloat(probs[w], 14);
  }
  return out;
}

/**
 * Sample a single computational basis outcome index from the statevector in one O(2^n) pass.
 * @param {Float64Array|Float32Array} view
 * @param {number} numQubits
 * @param {() => number} [rng=Math.random]
 * @returns {number}
 */
function sampleSingleOutcomeIndex(view, numQubits, rng = Math.random) {
  const N = Math.pow(2, numQubits);
  const target = rng();
  let cdf = 0;
  let lastValid = -1;
  let maxP = -1;
  let maxIdx = 0;

  for (let i = 0; i < N; i++) {
    const pIdx = i * 2;
    const r = view[pIdx];
    const im = view[pIdx + 1];
    if (r === 0 && im === 0) continue;
    const p = r * r + im * im;
    if (!Number.isFinite(p)) {
      throw new NumericalValidationError(`Non-finite amplitude detected at basis index ${i}.`);
    }
    if (p > maxP) {
      maxP = p;
      maxIdx = i;
    }
    // Filter floating-point cancellation noise (~1e-32) so impossible basis states are never sampled even if rng() === 0
    if (p <= 1e-26) continue;
    lastValid = i;
    cdf += p;
    if (target < cdf || (target === 0 && lastValid >= 0)) {
      return i;
    }
  }
  return lastValid >= 0 ? lastValid : maxIdx;
}

/**
 * Convert a basis state index into per-wire collapsed bits matching QuantumCircuit.measureAll().
 */
function basisIndexToBitArray(idx, numQubits, reverseBitOrder = false) {
  const bits = new Array(numQubits);
  if (reverseBitOrder) {
    for (let wire = 0; wire < numQubits; wire++) {
      const bitPos = (numQubits - 1) - wire;
      bits[wire] = bitPos < 30 ? ((idx & (1 << bitPos)) ? 1 : 0) : (Math.floor(idx / Math.pow(2, bitPos)) & 1);
    }
  } else {
    for (let wire = 0; wire < numQubits; wire++) {
      bits[wire] = wire < 30 ? ((idx & (1 << wire)) ? 1 : 0) : (Math.floor(idx / Math.pow(2, wire)) & 1);
    }
  }
  return bits;
}

/**
 * Sample `shots` shots from a static statevector in a SINGLE O(2^n + shots log shots) pass
 * with zero O(2^n) auxiliary arrays.
 * Returns { [bitstring]: count } dictionary using MSB-first bitstrings matching QuantumCircuit.
 *
 * @param {Float64Array|Float32Array} view
 * @param {number} numQubits
 * @param {number} shots
 * @param {() => number} [rng=Math.random]
 * @returns {Record<string, number>}
 */
function sampleMultishotHistogram(view, numQubits, shots, rng = Math.random) {
  if (!Number.isInteger(shots) || shots < 1) {
    throw new ValidationError(`Invalid shot count: ${shots}. Expected positive integer >= 1.`);
  }

  const N = Math.pow(2, numQubits);
  const draws = new Float64Array(shots);
  for (let s = 0; s < shots; s++) {
    draws[s] = rng();
  }
  draws.sort();

  const counts = {};
  let sPtr = 0;
  let cdf = 0;
  let lastNonZero = 0;

  for (let i = 0; i < N && sPtr < shots; i++) {
    const pIdx = i * 2;
    const r = view[pIdx];
    const im = view[pIdx + 1];
    if (r === 0 && im === 0) continue;
    const p = r * r + im * im;
    if (!Number.isFinite(p)) {
      throw new NumericalValidationError(`Non-finite amplitude detected at basis index ${i}.`);
    }
    if (p <= 1e-26) continue;
    lastNonZero = i;
    cdf += p;
    if (draws[sPtr] < cdf || (draws[sPtr] === 0 && cdf > 0)) {
      let hitCount = 0;
      while (sPtr < shots && (draws[sPtr] < cdf || (draws[sPtr] === 0 && cdf > 0))) {
        hitCount++;
        sPtr++;
      }
      const key = i.toString(2).padStart(numQubits, "0");
      counts[key] = (counts[key] || 0) + hitCount;
    }
  }

  // Assign any remaining shots (e.g. due to floating-point sum slightly < 1) to lastNonZero
  if (sPtr < shots) {
    if (cdf <= 0) {
      throw new NumericalValidationError("Cannot sample from zero-norm statevector.");
    }
    const key = lastNonZero.toString(2).padStart(numQubits, "0");
    counts[key] = (counts[key] || 0) + (shots - sPtr);
  }

  return counts;
}

/**
 * Compute 2x2 reduced density matrix for a single qubit via one strided O(2^n) pass.
 * Returns [[rho00, rho01], [rho10, rho11]] with ComplexValue entries.
 */
function partialTrace1Q(view, numQubits, qubit, reverseBitOrder = false) {
  const qPos = reverseBitOrder ? (numQubits - 1) - qubit : qubit;
  const N = 1 << numQubits;
  const stride = 1 << qPos;
  const step = stride << 1;

  let rho00 = 0;
  let rho11 = 0;
  let rho01r = 0;
  let rho01i = 0;

  for (let base = 0; base < N; base += step) {
    const end = base + stride;
    for (let j = base; j < end; j++) {
      const p0 = j * 2;
      const p1 = (j + stride) * 2;
      const r0 = view[p0];
      const i0 = view[p0 + 1];
      const r1 = view[p1];
      const i1 = view[p1 + 1];
      if (r0 !== 0 || i0 !== 0) {
        rho00 += r0 * r0 + i0 * i0;
      }
      if (r1 !== 0 || i1 !== 0) {
        rho11 += r1 * r1 + i1 * i1;
        if (r0 !== 0 || i0 !== 0) {
          // a0 * conj(a1) = (r0 + i*i0)(r1 - i*i1)
          rho01r += r0 * r1 + i0 * i1;
          rho01i += i0 * r1 - r0 * i1;
        }
      }
    }
  }

  return [
    [new ComplexValue(rho00, 0), new ComplexValue(rho01r, rho01i)],
    [new ComplexValue(rho01r, -rho01i), new ComplexValue(rho11, 0)]
  ];
}

/**
 * Compute Bloch sphere angles & Cartesian coordinates for every qubit,
 * using cache-tiled single-pass reduction for low wires and sequential streaming for high wires.
 * Clamps maximally mixed qubits (radius < 1e-14) deterministically to theta = 0, phi = 0.
 */
function computeBlochAngles(view, numQubits, reverseBitOrder = false) {
  if (numQubits <= 0) return [];
  const N = Math.pow(2, numQubits);
  const r11 = new Float64Array(numQubits);
  const r01r = new Float64Array(numQubits);
  const r01i = new Float64Array(numQubits);
  let totalNorm2 = 0;

  // Cache-tiled single pass for marginal probabilities + off-diagonal coherences on low wires (qPos <= 11)
  const TILE_BITS = Math.min(numQubits, 12);
  const TILE_SIZE = 1 << TILE_BITS;

  for (let tileBase = 0; tileBase < N; tileBase += TILE_SIZE) {
    const tileEnd = Math.min(N, tileBase + TILE_SIZE);
    for (let i = tileBase; i < tileEnd; i++) {
      const pIdx = i * 2;
      const r = view[pIdx];
      const im = view[pIdx + 1];
      if (r === 0 && im === 0) continue;
      const p = r * r + im * im;
      totalNorm2 += p;
      if (i < 0x80000000) {
        let bits = i;
        while (bits) {
          const lsb = bits & -bits;
          const bitPos = 31 - Math.clz32(lsb);
          r11[bitPos] += p;
          bits ^= lsb;
        }
      } else {
        for (let bitPos = 0; bitPos < numQubits; bitPos++) {
          if (Math.floor(i / Math.pow(2, bitPos)) % 2 === 1) {
            r11[bitPos] += p;
          }
        }
      }
    }

    for (let qPos = 0; qPos < TILE_BITS; qPos++) {
      const stride = 1 << qPos;
      const step = stride << 1;
      let accR = 0;
      let accI = 0;
      for (let base = tileBase; base < tileEnd; base += step) {
        const end = base + stride;
        for (let j = base; j < end; j++) {
          const p0 = j * 2;
          const p1 = (j + stride) * 2;
          const r0 = view[p0];
          const i0 = view[p0 + 1];
          const r1 = view[p1];
          const i1 = view[p1 + 1];
          if ((r0 !== 0 || i0 !== 0) && (r1 !== 0 || i1 !== 0)) {
            accR += r0 * r1 + i0 * i1;
            accI += i0 * r1 - r0 * i1;
          }
        }
      }
      r01r[qPos] += accR;
      r01i[qPos] += accI;
    }
  }

  // Sequential streaming pass for high wires (qPos >= 12)
  for (let qPos = TILE_BITS; qPos < numQubits; qPos++) {
    const stride = Math.pow(2, qPos);
    const step = stride * 2;
    let accR = 0;
    let accI = 0;
    for (let base = 0; base < N; base += step) {
      const end = base + stride;
      for (let j = base; j < end; j++) {
        const p0 = j * 2;
        const p1 = (j + stride) * 2;
        const r0 = view[p0];
        const i0 = view[p0 + 1];
        const r1 = view[p1];
        const i1 = view[p1 + 1];
        if ((r0 !== 0 || i0 !== 0) && (r1 !== 0 || i1 !== 0)) {
          accR += r0 * r1 + i0 * i1;
          accI += i0 * r1 - r0 * i1;
        }
      }
    }
    r01r[qPos] = accR;
    r01i[qPos] = accI;
  }

  const result = new Array(numQubits);
  for (let wire = 0; wire < numQubits; wire++) {
    const qPos = reverseBitOrder ? (numQubits - 1) - wire : wire;
    const rho11 = r11[qPos];
    const rho00 = totalNorm2 - rho11;
    const x = 2 * r01r[qPos];
    const y = -2 * r01i[qPos];
    const z = rho00 - rho11;
    const radius = Math.sqrt(x * x + y * y + z * z);
    const isMixed = radius < 1e-14;
    const theta = isMixed ? 0 : Math.max(0, Math.PI / 2 - Math.atan2(z, Math.sqrt(y * y + x * x)));
    const phi = isMixed ? 0 : Math.atan2(y, x);
    result[wire] = {
      theta: roundFloat(theta, 12),
      phi: roundFloat(phi, 12),
      thetaDeg: roundFloat(theta * (180 / Math.PI), 7),
      phiDeg: roundFloat(phi * (180 / Math.PI), 7),
      radius: roundFloat(radius, 7),
      x: roundFloat(x, 12),
      y: roundFloat(y, 12),
      z: roundFloat(z, 12)
    };
  }
  return result;
}

/**
 * Extract the top `limit` highest-probability non-zero basis states in a single O(2^n log K) pass
 * without allocating 2^n JS objects.
 * @param {Float64Array|Float32Array} view
 * @param {number} numQubits
 * @param {number} [limit=1024]
 * @param {boolean} [reverseBitOrder=false]
 */
function computeTopStates(view, numQubits, limit = 1024, reverseBitOrder = false) {
  if (!Number.isInteger(limit) || limit < 1) {
    throw new ValidationError(`Invalid topStates limit: ${limit}. Expected positive integer.`);
  }
  const N = Math.pow(2, numQubits);
  const K = Math.min(limit, N);
  const heapP = new Float64Array(K);
  const heapIdx = new Float64Array(K);
  let heapLen = 0;

  const siftUp = (pos) => {
    const p = heapP[pos];
    const idx = heapIdx[pos];
    while (pos > 0) {
      const parent = (pos - 1) >> 1;
      if (heapP[parent] <= p) break;
      heapP[pos] = heapP[parent];
      heapIdx[pos] = heapIdx[parent];
      pos = parent;
    }
    heapP[pos] = p;
    heapIdx[pos] = idx;
  };

  const siftDown = (pos) => {
    const p = heapP[pos];
    const idx = heapIdx[pos];
    const half = heapLen >> 1;
    while (pos < half) {
      let child = (pos << 1) + 1;
      const right = child + 1;
      if (right < heapLen && heapP[right] < heapP[child]) child = right;
      if (p <= heapP[child]) break;
      heapP[pos] = heapP[child];
      heapIdx[pos] = heapIdx[child];
      pos = child;
    }
    heapP[pos] = p;
    heapIdx[pos] = idx;
  };

  const revMask = (idx) => {
    let out = 0;
    for (let b = 0; b < numQubits; b++) {
      if (idx & (1 << b)) out |= (1 << (numQubits - 1 - b));
    }
    return out;
  };

  for (let i = 0; i < N; i++) {
    const pIdx = i * 2;
    const r = view[pIdx];
    const im = view[pIdx + 1];
    if (r === 0 && im === 0) continue;
    const p = r * r + im * im;
    if (p === 0) continue;
    if (heapLen < K) {
      heapP[heapLen] = p;
      heapIdx[heapLen] = i;
      siftUp(heapLen++);
    } else if (p > heapP[0]) {
      heapP[0] = p;
      heapIdx[0] = i;
      siftDown(0);
    }
  }

  const out = new Array(heapLen);
  for (let j = 0; j < heapLen; j++) {
    const rawIdx = heapIdx[j];
    const displayIdx = reverseBitOrder ? revMask(rawIdx) : rawIdx;
    const re = roundFloat(view[rawIdx * 2], 14);
    const im = roundFloat(view[rawIdx * 2 + 1], 14);
    const p = heapP[j];
    out[j] = {
      index: displayIdx,
      indexBinStr: displayIdx.toString(2).padStart(numQubits, "0"),
      re,
      im,
      amplitude: new ComplexValue(re, im),
      probability: p,
      chance: p * 100,
      phase: Math.atan2(im, re)
    };
  }
  out.sort((a, b) => b.probability - a.probability || a.index - b.index);
  return out;
}

exports.createRng = createRng;
exports.computeMarginalProbabilities = computeMarginalProbabilities;
exports.sampleSingleOutcomeIndex = sampleSingleOutcomeIndex;
exports.basisIndexToBitArray = basisIndexToBitArray;
exports.sampleMultishotHistogram = sampleMultishotHistogram;
exports.partialTrace1Q = partialTrace1Q;
exports.computeBlochAngles = computeBlochAngles;
exports.computeTopStates = computeTopStates;

},
"compat/state-proxy.js": function(exports, __req) {
/**
 * Zero-copy lazy Proxy implementing QuantumCircuit's dictionary-shaped `this.state`
 * directly on top of the engine's contiguous TypedArray / WebAssembly.Memory buffer.
 * Avoids allocating 2^n JS objects while staying 100% compatible with:
 *   - circuit.state[i] / circuit.state["i"]
 *   - for (const k in circuit.state) / Object.keys(circuit.state)
 *   - direct assignment `circuit.state[i] = ...`
 */

const { ComplexValue, isComplexValue, evalMathString } = __req("math/safe-expr.js");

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

function createLazyStateProxy(circuit) {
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

exports.createLazyStateProxy = createLazyStateProxy;

},
"parsers/qasm-parser.js": function(exports, __req) {
/**
 * Safe, zero-dependency OpenQASM 2.0 lexer and recursive-descent parser.
 * Compatible with QuantumCircuit.importQASM(input, errorCallback, compatibilityMode).
 */

const { QASM_GATE_ALIASES } = __req("ir/gate-definitions.js");
const { UnsupportedOperationError, ValidationError } = __req("errors.js");

const MAX_QASM_BYTES = 16 * 1024 * 1024;
const KEYWORDS = new Set([
  "OPENQASM", "include", "qreg", "creg", "gate", "opaque",
  "if", "barrier", "measure", "reset"
]);

function tokenizeQASM(src) {
  const tokens = [];
  let i = 0;
  let line = 1;
  let col = 1;
  const n = src.length;

  const advance = (count = 1) => {
    for (let k = 0; k < count; k++) {
      if (src[i] === "\n") {
        line++;
        col = 1;
      } else {
        col++;
      }
      i++;
    }
  };

  while (i < n) {
    const ch = src[i];
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      advance(1);
      continue;
    }

    // Line comment //
    if (ch === "/" && src[i + 1] === "/") {
      while (i < n && src[i] !== "\n") advance(1);
      continue;
    }

    // Block comment /* ... */
    if (ch === "/" && src[i + 1] === "*") {
      advance(2);
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) advance(1);
      if (i < n) advance(2);
      continue;
    }

    const tokLine = line;
    const tokCol = col;

    // String literal
    if (ch === '"') {
      advance(1);
      const start = i;
      while (i < n && src[i] !== '"') {
        if (src[i] === "\n") break;
        advance(1);
      }
      const val = src.slice(start, i);
      if (src[i] === '"') advance(1);
      tokens.push({ type: "string", value: val, line: tokLine, col: tokCol });
      continue;
    }

    // Two-char punctuation -> and ==
    if (ch === "-" && src[i + 1] === ">") {
      advance(2);
      tokens.push({ type: "op", value: "->", line: tokLine, col: tokCol });
      continue;
    }
    if (ch === "=" && src[i + 1] === "=") {
      advance(2);
      tokens.push({ type: "op", value: "==", line: tokLine, col: tokCol });
      continue;
    }

    // Single-char delimiters & operators
    if (";,(){}[]+-*/^".includes(ch)) {
      advance(1);
      tokens.push({ type: "op", value: ch, line: tokLine, col: tokCol });
      continue;
    }

    // Number (int or real with optional scientific notation)
    if ((ch >= "0" && ch <= "9") || (ch === "." && i + 1 < n && src[i + 1] >= "0" && src[i + 1] <= "9")) {
      const start = i;
      let isReal = false;
      while (i < n && src[i] >= "0" && src[i] <= "9") advance(1);
      if (i < n && src[i] === ".") {
        isReal = true;
        advance(1);
        while (i < n && src[i] >= "0" && src[i] <= "9") advance(1);
      }
      if (i < n && (src[i] === "e" || src[i] === "E")) {
        isReal = true;
        advance(1);
        if (i < n && (src[i] === "+" || src[i] === "-")) advance(1);
        while (i < n && src[i] >= "0" && src[i] <= "9") advance(1);
      }
      tokens.push({ type: isReal ? "real" : "int", value: src.slice(start, i), line: tokLine, col: tokCol });
      continue;
    }

    // Identifier / keyword
    if ((ch >= "A" && ch <= "Z") || (ch >= "a" && ch <= "z") || ch === "_") {
      const start = i;
      advance(1);
      while (i < n) {
        const c = src[i];
        if ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z") || (c >= "0" && c <= "9") || c === "_") {
          advance(1);
        } else {
          break;
        }
      }
      const ident = src.slice(start, i);
      tokens.push({
        type: KEYWORDS.has(ident) ? "kw" : "id",
        value: ident,
        line: tokLine,
        col: tokCol
      });
      continue;
    }

    tokens.push({ type: "unknown", value: ch, line: tokLine, col: tokCol });
    advance(1);
  }

  return tokens;
}

function resolveGateName(circuit, rawName) {
  if (circuit.basicGates[rawName] || circuit.customGates[rawName]) return rawName;
  if (Object.hasOwn(QASM_GATE_ALIASES, rawName)) return QASM_GATE_ALIASES[rawName];
  for (const [name, def] of Object.entries(circuit.basicGates)) {
    if (def.exportInfo?.qasm?.name === rawName || def.exportInfo?.qiskit?.name === rawName) {
      return name;
    }
  }
  return null;
}

function importQASM(circuit, input, errorCallback, compatibilityMode = false) {
  circuit.init();

  if (typeof input !== "string") {
    const err = { msg: `Invalid QASM input: expected string, got ${typeof input}.`, line: 1, col: 1 };
    if (errorCallback) {
      errorCallback([err]);
      return;
    }
    throw new ValidationError(err.msg);
  }
  if (input.length > MAX_QASM_BYTES) {
    const err = { msg: `QASM input exceeds maximum allowed size (${MAX_QASM_BYTES} chars).`, line: 1, col: 1 };
    if (errorCallback) {
      errorCallback([err]);
      return;
    }
    throw new ValidationError(err.msg);
  }

  const tokens = tokenizeQASM(input);
  const errors = [];
  const qregMap = {};
  const cregMap = {};
  let pos = 0;

  const peek = (offset = 0) => tokens[pos + offset] || null;
  const consume = () => tokens[pos++] || null;

  const addError = (msg, tok) => {
    const fallback = tokens.length ? tokens[tokens.length - 1] : null;
    const tRef = tok || fallback;
    errors.push({ msg, line: tRef ? tRef.line : 1, col: tRef ? tRef.col : 1 });
  };

  const expectOp = (val) => {
    const t = peek();
    if (!t || t.type !== "op" || t.value !== val) {
      addError(`Expected "${val}"${t ? ` before "${t.value}"` : ""}.`, t);
      return false;
    }
    consume();
    return true;
  };

  const qregBase = (name) => {
    let base = 0;
    for (const r of Object.keys(qregMap)) {
      if (r === name) return base;
      base += qregMap[r];
    }
    return base;
  };

  const syncToSemicolon = () => {
    while (pos < tokens.length) {
      const t = consume();
      if (t.type === "op" && t.value === ";") break;
      if (t.type === "op" && t.value === "}") break;
    }
  };

  const parseIdList = () => {
    const ids = [];
    while (pos < tokens.length) {
      const t = peek();
      if (!t || (t.type !== "id" && t.type !== "kw")) break;
      ids.push(consume().value);
      if (peek()?.type === "op" && peek().value === ",") {
        consume();
      } else {
        break;
      }
    }
    return ids;
  };

  const parseAnyList = () => {
    const items = [];
    while (pos < tokens.length) {
      const t = peek();
      if (!t || (t.type !== "id" && t.type !== "kw")) break;
      const regTok = consume();
      if (peek()?.type === "op" && peek().value === "[") {
        consume();
        const idxTok = consume();
        if (!idxTok || idxTok.type !== "int") {
          addError(`Expected integer register index in "${regTok.value}[...]".`, idxTok || regTok);
          return null;
        }
        if (!expectOp("]")) return null;
        items.push({ reg: regTok.value, bit: parseInt(idxTok.value, 10), tok: regTok });
      } else {
        items.push({ reg: regTok.value, bit: -1, tok: regTok });
      }
      if (peek()?.type === "op" && peek().value === ",") {
        consume();
      } else {
        break;
      }
    }
    return items;
  };

  const parseArg = () => {
    const regTok = peek();
    if (!regTok || (regTok.type !== "id" && regTok.type !== "kw")) {
      addError("Expected register identifier.", regTok);
      return null;
    }
    consume();
    if (peek()?.type === "op" && peek().value === "[") {
      consume();
      const idxTok = consume();
      if (!idxTok || idxTok.type !== "int") {
        addError(`Expected integer index for "${regTok.value}".`, idxTok || regTok);
        return null;
      }
      if (!expectOp("]")) return null;
      return { reg: regTok.value, bit: parseInt(idxTok.value, 10), tok: regTok };
    }
    return { reg: regTok.value, bit: -1, tok: regTok };
  };

  // Capture raw balanced parenthesized parameter expressions (supports nested function calls like sin(pi/2))
  const parseExpListStrings = () => {
    if (peek()?.type !== "op" || peek().value !== "(") return null;
    consume(); // '('
    const exprs = [];
    if (peek()?.type === "op" && peek().value === ")") {
      consume();
      return exprs;
    }
    let depth = 0;
    let cur = "";
    while (pos < tokens.length) {
      const t = consume();
      if (t.type === "op" && t.value === "(") {
        depth++;
        cur += "(";
      } else if (t.type === "op" && t.value === ")") {
        if (depth === 0) {
          if (cur.trim().length) exprs.push(cur.trim());
          return exprs;
        }
        depth--;
        cur += ")";
      } else if (t.type === "op" && t.value === "," && depth === 0) {
        exprs.push(cur.trim());
        cur = "";
      } else {
        cur += t.value;
      }
    }
    addError('Missing closing ")" in parameter list.', peek());
    return exprs;
  };

  const parseQop = (targetCircuit, localQubits, condition, inGateBody) => {
    const first = peek();
    if (!first) return false;

    // barrier
    if (first.type === "kw" && first.value === "barrier") {
      consume();
      const args = parseAnyList();
      expectOp(";");
      if (!args || !args.length) return true;
      if (inGateBody) {
        const wires = args.map((a) => localQubits.indexOf(a.reg)).filter((w) => w >= 0);
        if (wires.length) targetCircuit.addGate("barrier", -1, wires, { params: {} });
        return true;
      }
      const wires = [];
      for (const a of args) {
        const len = qregMap[a.reg];
        if (!len) {
          addError(`Unknown quantum register "${a.reg}" in barrier.`, a.tok);
          return true;
        }
        const base = qregBase(a.reg);
        if (a.bit < 0) {
          for (let b = 0; b < len; b++) wires.push(base + b);
        } else {
          if (a.bit >= len) {
            addError(`Qubit index ${a.reg}[${a.bit}] out of bounds (size ${len}).`, a.tok);
            return true;
          }
          wires.push(base + a.bit);
        }
      }
      if (wires.length) {
        const destCol = targetCircuit.lastNonEmptyPlace(wires, false) + 1;
        for (const dw of wires) targetCircuit.addGate("barrier", destCol, dw);
      }
      return true;
    }

    // reset
    if (first.type === "kw" && first.value === "reset") {
      consume();
      const arg = parseArg();
      expectOp(";");
      if (!arg) return true;
      const len = qregMap[arg.reg];
      if (!len) {
        addError(`Unknown quantum register "${arg.reg}" in reset.`, arg.tok);
        return true;
      }
      const base = qregBase(arg.reg);
      if (arg.bit < 0) {
        for (let b = 0; b < len; b++) {
          targetCircuit.addGate("reset", -1, base + b, { condition: condition || {} });
        }
      } else {
        if (arg.bit >= len) {
          addError(`Qubit index ${arg.reg}[${arg.bit}] out of bounds.`, arg.tok);
          return true;
        }
        targetCircuit.addGate("reset", -1, base + arg.bit, { condition: condition || {} });
      }
      return true;
    }

    // measure
    if (first.type === "kw" && first.value === "measure") {
      consume();
      const qArg = parseArg();
      expectOp("->");
      const cArg = parseArg();
      expectOp(";");
      if (!qArg || !cArg) return true;
      const qLen = qregMap[qArg.reg];
      const cLen = cregMap[cArg.reg];
      if (!qLen) {
        addError(`Unknown quantum register "${qArg.reg}" in measure.`, qArg.tok);
        return true;
      }
      if (!cLen) {
        addError(`Unknown classical register "${cArg.reg}" in measure.`, cArg.tok);
        return true;
      }
      const qBase = qregBase(qArg.reg);
      if (qArg.bit < 0 && cArg.bit < 0) {
        if (qLen !== cLen) {
          addError(`Register sizes mismatch in measure "${qArg.reg}" (${qLen}) -> "${cArg.reg}" (${cLen}).`, qArg.tok);
          return true;
        }
        for (let x = 0; x < qLen; x++) {
          targetCircuit.addGate("measure", -1, qBase + x, { creg: { name: cArg.reg, bit: x }, condition: condition || {} });
        }
      } else if (qArg.bit >= 0 && cArg.bit >= 0) {
        if (qArg.bit >= qLen) {
          addError(`Qubit index ${qArg.reg}[${qArg.bit}] out of bounds (size ${qLen}).`, qArg.tok);
          return true;
        }
        if (cArg.bit >= cLen) {
          addError(`Classical bit index ${cArg.reg}[${cArg.bit}] out of bounds (size ${cLen}).`, cArg.tok);
          return true;
        }
        targetCircuit.addGate("measure", -1, qBase + qArg.bit, { creg: { name: cArg.reg, bit: cArg.bit }, condition: condition || {} });
      } else if (qArg.bit >= 0) {
        if (qArg.bit >= qLen) {
          addError(`Qubit index ${qArg.reg}[${qArg.bit}] out of bounds.`, qArg.tok);
          return true;
        }
        for (let x = 0; x < qLen && x < cLen; x++) {
          targetCircuit.addGate("measure", -1, qBase + qArg.bit, { creg: { name: cArg.reg, bit: x }, condition: condition || {} });
        }
      } else {
        if (cArg.bit >= cLen) {
          addError(`Classical bit index ${cArg.reg}[${cArg.bit}] out of bounds.`, cArg.tok);
          return true;
        }
        for (let x = 0; x < qLen; x++) {
          targetCircuit.addGate("measure", -1, qBase + x, { creg: { name: cArg.reg, bit: cArg.bit }, condition: condition || {} });
        }
      }
      return true;
    }

    // Gate invocation (uop): ID [(explist)] anylist ;
    if (first.type === "id" || (first.type === "kw" && (first.value === "U" || first.value === "CX"))) {
      const gateTok = consume();
      const rawName = gateTok.value;
      const exprs = parseExpListStrings();
      const args = parseAnyList();
      expectOp(";");

      const resolvedName = resolveGateName(circuit, rawName);
      if (!resolvedName) {
        addError(`Unknown or unsupported gate "${rawName}".`, gateTok);
        return true;
      }

      const gateDef = circuit.basicGates[resolvedName] || circuit.customGates[resolvedName];
      const expectedParams = gateDef.params || [];
      const providedParams = exprs || [];
      if (expectedParams.length !== providedParams.length) {
        addError(`Gate "${rawName}" expects ${expectedParams.length} parameter(s), got ${providedParams.length}.`, gateTok);
        return true;
      }

      const params = {};
      for (let i = 0; i < expectedParams.length; i++) {
        params[expectedParams[i]] = providedParams[i];
      }

      const gateOptions = { params, condition: condition || {} };

      if (!args || !args.length) {
        addError(`Missing qubit arguments for gate "${rawName}".`, gateTok);
        return true;
      }

      const expectedWires = gateDef.numQubits || gateDef.qubits || (gateDef.matrix ? Math.round(Math.log2(gateDef.matrix.length)) : 1);
      if (args.length !== expectedWires) {
        addError(`Gate "${rawName}" expects ${expectedWires} qubit argument(s), got ${args.length}.`, gateTok);
        return true;
      }

      if (inGateBody) {
        const wires = [];
        for (const a of args) {
          const idx = localQubits.indexOf(a.reg);
          if (idx < 0 || a.bit >= 0) {
            addError(`Invalid qubit argument "${a.reg}" inside gate "${rawName}" definition.`, a.tok);
            return true;
          }
          wires.push(idx);
        }
        const extCustom = circuit.customGates[resolvedName];
        if (extCustom) {
          targetCircuit.registerGate(resolvedName, JSON.parse(JSON.stringify(extCustom)));
        }
        targetCircuit.addGate(resolvedName, -1, wires, gateOptions);
        return true;
      }

      // Top-level qop: handle single-bit, whole-register broadcasting, and mixed args
      let broadcastLen = 1;
      for (const a of args) {
        const len = qregMap[a.reg];
        if (!len) {
          addError(`Unknown quantum register "${a.reg}".`, a.tok);
          return true;
        }
        if (a.bit < 0) {
          if (broadcastLen > 1 && len !== broadcastLen) {
            addError(`Mismatched register broadcast sizes (${broadcastLen} vs ${len}).`, a.tok);
            return true;
          }
          broadcastLen = len;
        } else if (a.bit >= len) {
          addError(`Qubit index ${a.reg}[${a.bit}] out of bounds (size ${len}).`, a.tok);
          return true;
        }
      }

      for (let step = 0; step < broadcastLen; step++) {
        const wires = args.map((a) => (a.bit < 0 ? step : a.bit) + qregBase(a.reg));
        targetCircuit.addGate(resolvedName, -1, wires, { params: { ...params }, condition: condition ? { ...condition } : {} });
      }
      return true;
    }

    return false;
  };

  while (pos < tokens.length) {
    const t = peek();
    if (!t) break;

    if (t.type === "unknown") {
      addError(`Unexpected character "${t.value}".`, t);
      consume();
      continue;
    }

    if (t.type === "kw" && t.value === "OPENQASM") {
      consume();
      const ver = consume();
      if (!ver || (ver.type !== "real" && ver.type !== "int")) {
        addError("Expected OpenQASM version number.", ver || t);
      }
      expectOp(";");
      continue;
    }

    if (t.type === "kw" && t.value === "include") {
      consume();
      const fileTok = consume();
      if (!fileTok || fileTok.type !== "string") {
        addError("Expected filename string after include.", fileTok || t);
      }
      expectOp(";");
      continue;
    }

    if (t.type === "kw" && (t.value === "qreg" || t.value === "creg")) {
      const kind = consume().value;
      const nameTok = consume();
      if (!nameTok || nameTok.type !== "id") {
        addError(`Expected identifier after ${kind}.`, nameTok || t);
        syncToSemicolon();
        continue;
      }
      if (!expectOp("[")) { syncToSemicolon(); continue; }
      const sizeTok = consume();
      if (!sizeTok || sizeTok.type !== "int") {
        addError(`Expected positive integer size for ${kind} "${nameTok.value}".`, sizeTok || nameTok);
        syncToSemicolon();
        continue;
      }
      const size = parseInt(sizeTok.value, 10);
      if (size <= 0) {
        addError(`Register "${nameTok.value}" size must be > 0.`, sizeTok);
        syncToSemicolon();
        continue;
      }
      if (!expectOp("]")) { syncToSemicolon(); continue; }
      expectOp(";");

      if (kind === "qreg") {
        if (Object.hasOwn(qregMap, nameTok.value)) {
          addError(`Duplicate qreg declaration "${nameTok.value}".`, nameTok);
        } else {
          qregMap[nameTok.value] = size;
          const newTotal = Object.values(qregMap).reduce((a, b) => a + b, 0);
          if (newTotal > circuit.numQubits) {
            circuit.numQubits = newTotal;
            while (circuit.gates.length < newTotal) {
              const cols = circuit.numCols();
              circuit.gates.push(new Array(cols).fill(null));
            }
          }
        }
      } else {
        if (Object.hasOwn(cregMap, nameTok.value)) {
          addError(`Duplicate creg declaration "${nameTok.value}".`, nameTok);
        } else {
          cregMap[nameTok.value] = size;
          circuit.createCreg(nameTok.value, size);
        }
      }
      continue;
    }

    if (t.type === "kw" && t.value === "opaque") {
      consume();
      const gTok = consume();
      if (peek()?.type === "op" && peek().value === "(") parseExpListStrings();
      parseIdList();
      expectOp(";");
      addError(`Unsupported opaque gate "${gTok ? gTok.value : ""}" without implementation.`, gTok || t);
      continue;
    }

    if (t.type === "kw" && t.value === "gate") {
      consume();
      const nameTok = consume();
      if (!nameTok || nameTok.type !== "id") {
        addError("Expected gate name in gate declaration.", nameTok || t);
        syncToSemicolon();
        continue;
      }
      let paramNames = [];
      if (peek()?.type === "op" && peek().value === "(") {
        consume();
        paramNames = parseIdList();
        expectOp(")");
      }
      const qubitArgs = parseIdList();
      if (!expectOp("{")) { syncToSemicolon(); continue; }

      const Proto = Object.getPrototypeOf(circuit);
      const customGate = new Proto.constructor(Math.max(1, qubitArgs.length));
      customGate.numQubits = qubitArgs.length;
      customGate.params = paramNames.slice(0);

      while (pos < tokens.length) {
        const cur = peek();
        if (!cur) {
          addError(`Unterminated gate "${nameTok.value}" declaration.`, nameTok);
          break;
        }
        if (cur.type === "op" && cur.value === "}") {
          consume();
          break;
        }
        if (!parseQop(customGate, qubitArgs, null, true)) {
          addError(`Unexpected token "${cur.value}" inside gate "${nameTok.value}".`, cur);
          consume();
        }
      }

      circuit.registerGate(nameTok.value, customGate.save(false));
      continue;
    }

    if (t.type === "kw" && t.value === "if") {
      consume();
      if (!expectOp("(")) { syncToSemicolon(); continue; }
      const regTok = consume();
      if (!regTok || regTok.type !== "id") {
        addError("Expected classical register name in if condition.", regTok || t);
        syncToSemicolon();
        continue;
      }
      if (!Object.hasOwn(cregMap, regTok.value)) {
        addError(`Unknown classical register "${regTok.value}" in if condition.`, regTok);
      }
      if (!expectOp("==")) { syncToSemicolon(); continue; }
      const valTok = consume();
      if (!valTok || valTok.type !== "int") {
        addError("Expected integer value in if condition.", valTok || t);
        syncToSemicolon();
        continue;
      }
      if (!expectOp(")")) { syncToSemicolon(); continue; }
      const cond = { creg: regTok.value, value: parseInt(valTok.value, 10) };
      if (!parseQop(circuit, null, cond, false)) {
        addError(`Expected quantum operation after if(${regTok.value}==${valTok.value}).`, peek() || t);
        syncToSemicolon();
      }
      continue;
    }

    if (!parseQop(circuit, null, null, false)) {
      addError(`Unexpected token "${t.value}".`, t);
      consume();
    }
  }

  if (errorCallback) {
    errorCallback(errors);
  } else if (errors.length > 0) {
    const firstErr = errors[0];
    if (firstErr.msg.startsWith("Unknown or unsupported") || firstErr.msg.startsWith("Unsupported")) {
      throw new UnsupportedOperationError(`QASM line ${firstErr.line}:${firstErr.col}: ${firstErr.msg}`);
    }
    throw new ValidationError(`QASM line ${firstErr.line}:${firstErr.col}: ${firstErr.msg}`);
  }
}

exports.importQASM = importQASM;

},
"parsers/quil-parser.js": function(exports, __req) {
/**
 * Quil parser compatible with QuantumCircuit.importQuil.
 */

const { QUIL_GATE_ALIASES } = __req("ir/gate-definitions.js");
const { UnsupportedOperationError, ValidationError } = __req("errors.js");

function findQuilGate(circuit, gateName) {
  if (circuit.customGates && circuit.customGates[gateName]) {
    return { name: gateName, customGate: circuit.customGates[gateName] };
  }
  if (Object.hasOwn(QUIL_GATE_ALIASES, gateName)) {
    const mapped = QUIL_GATE_ALIASES[gateName];
    return { name: mapped, gateDef: circuit.basicGates[mapped], quilDef: circuit.basicGates[mapped].exportInfo?.quil };
  }
  for (const [gname, gdef] of Object.entries(circuit.basicGates)) {
    const q = gdef.exportInfo?.quil;
    const pq = gdef.exportInfo?.pyquil;
    if (q && q.name === gateName) return { name: gname, gateDef: gdef, quilDef: q };
    if (pq && pq.name === gateName) return { name: gname, gateDef: gdef, quilDef: pq };
  }
  return null;
}

function reportOrThrow(errorCallback, errors, isUnsupported = false) {
  if (errorCallback) {
    errorCallback(errors);
    return;
  }
  const first = errors[0];
  if (isUnsupported) throw new UnsupportedOperationError(first.msg);
  throw new ValidationError(first.msg);
}

function importQuil(circuit, quil, errorCallback, options = {}, qubitNames = null, renamedGates = {}, lineOffset = 0) {
  circuit.init();

  if (typeof quil !== "string") {
    reportOrThrow(errorCallback, [{ msg: `Invalid Quil input: expected string, got ${typeof quil}.`, line: 0, col: 0 }]);
    return;
  }

  const lines = quil.split("\n");
  const commands = [];
  let multiline = false;

  lines.forEach((rawLine, lineIndex) => {
    let line = rawLine.split("#")[0];
    if (!line.trim().length) {
      multiline = false;
      return;
    }

    if (multiline && !/^\s/.test(rawLine)) {
      multiline = false;
    }

    line = line.trim();

    if (!multiline) {
      const clines = line.split(";").map((c) => c.trim()).filter(Boolean);
      for (const codeline of clines) {
        let tokens = codeline.split(/\s+/);
        let lastToken = tokens[tokens.length - 1];
        if (!lastToken || !lastToken.length) continue;

        if (lastToken.endsWith(":")) {
          multiline = true;
          tokens[tokens.length - 1] = lastToken.slice(0, -1);
          if (!tokens[tokens.length - 1].length) tokens.pop();
        }

        if (!tokens.length) continue;
        let type = "GATE";
        if (tokens[0] === "DEFGATE" || tokens[0] === "DEFCIRCUIT") {
          type = tokens.shift();
        }

        let name = tokens.join(" ");
        let params = [];
        const paramStart = name.indexOf("(");
        if (paramStart >= 0) {
          const paramEnd = name.indexOf(")");
          if (paramEnd > paramStart) {
            params = name.substring(paramStart + 1, paramEnd).split(",").map((par) => {
              let p = par.trim();
              while (p.startsWith("%")) p = p.slice(1);
              return p;
            });
            const tail = name.substring(paramEnd + 1).trim();
            tokens = tail.length ? tail.split(/\s+/) : [];
            name = name.substring(0, paramStart).trim();
          }
        } else {
          name = tokens.shift().trim();
        }

        const args = tokens.map((tok) => {
          if (qubitNames) {
            const qIndex = qubitNames.indexOf(tok);
            return qIndex >= 0 ? qIndex : tok;
          }
          return tok;
        });

        commands.push({ type, name, params, args, body: [], line: lineIndex, col: 0 });
      }
    } else {
      const clines = line.split(";").map((c) => c.trim()).filter(Boolean);
      for (const codeline of clines) {
        commands[commands.length - 1].body.push(codeline);
      }
    }
  });

  const unsupportedDefgates = new Set();

  for (const command of commands) {
    if (renamedGates[command.name]) {
      command.name = renamedGates[command.name];
    }

    if (command.type === "DEFGATE") {
      if (command.name === command.name.toUpperCase()) {
        const lower = command.name.toLowerCase();
        renamedGates[command.name] = lower;
        command.name = lower;
      }
      if (!findQuilGate(circuit, command.name)) {
        unsupportedDefgates.add(command.name);
      }
      continue;
    }

    if (command.type === "DEFCIRCUIT") {
      let cname = command.name;
      if (cname === cname.toUpperCase()) {
        const lower = cname.toLowerCase();
        renamedGates[cname] = lower;
        cname = lower;
      }
      const Proto = Object.getPrototypeOf(circuit);
      const subCircuit = new Proto.constructor();
      let subErr = null;
      subCircuit.importQuil(command.body.join("\n"), (errs) => { if (errs && errs.length) subErr = errs; }, options, command.args, renamedGates, command.line + 1);
      if (subErr) {
        reportOrThrow(errorCallback, subErr);
        return;
      }
      subCircuit.params = command.params.slice(0);
      circuit.registerGate(cname, subCircuit.save());
      continue;
    }

    if (command.name === "DECLARE") {
      if (command.args.length >= 2) {
        const regName = String(command.args[0]);
        const match = /^BIT\[(\d+)\]$/i.exec(String(command.args[1]));
        if (match) {
          circuit.createCreg(regName, parseInt(match[1], 10));
        }
      }
      continue;
    }

    if (command.name === "PRAGMA") {
      continue;
    }

    if (command.name === "FENCEALL") {
      const destCol = circuit.lastNonEmptyPlace([0, Math.max(0, circuit.numQubits - 1)], false) + 1;
      for (let w = 0; w < circuit.numQubits; w++) {
        circuit.addGate("barrier", destCol, w);
      }
      continue;
    }

    if (command.name === "FENCE") {
      const wires = command.args.map((a) => parseInt(a, 10));
      if (wires.some((w) => !Number.isInteger(w) || w < 0)) {
        reportOrThrow(errorCallback, [{ msg: "Invalid qubit index in FENCE.", line: lineOffset + command.line, col: command.col }]);
        return;
      }
      const destCol = circuit.lastNonEmptyPlace(wires, false) + 1;
      for (const w of wires) circuit.addGate("barrier", destCol, w);
      continue;
    }

    const unsupportedDirectives = new Set([
      "DEFFRAME", "DEFWAVEFORM", "PULSE", "SET-FREQUENCY", "SHIFT-FREQUENCY",
      "SET-PHASE", "SHIFT-PHASE", "SET-SCALE", "CAPTURE", "RAW-CAPTURE", "DELAY", "HALT"
    ]);
    if (unsupportedDirectives.has(command.name)) {
      reportOrThrow(errorCallback, [{
        msg: `Unsupported Quil instruction "${command.name}".`,
        line: lineOffset + command.line,
        col: command.col
      }], true);
      return;
    }

    const gateInfo = findQuilGate(circuit, command.name);
    if (!gateInfo) {
      reportOrThrow(errorCallback, [{
        msg: `Cannot recognize "${command.name}".`,
        line: lineOffset + command.line,
        col: command.col
      }], true);
      return;
    }

    const params = {};
    const gateDef = gateInfo.gateDef || gateInfo.customGate;
    if (gateInfo.gateDef) {
      const qParams = gateInfo.quilDef?.params || [];
      if (qParams.length !== command.params.length) {
        reportOrThrow(errorCallback, [{
          msg: `Invalid number of params. Expected ${qParams.length} got ${command.params.length}.`,
          line: lineOffset + command.line,
          col: command.col
        }]);
        return;
      }
      for (let i = 0; i < gateDef.params.length; i++) {
        const pName = gateDef.params[i];
        const pIdx = qParams.indexOf(pName);
        if (pIdx < 0 || pIdx >= command.params.length) {
          reportOrThrow(errorCallback, [{
            msg: `Internal error: QUIL definition for gate "${command.name}" is invalid.`,
            line: lineOffset + command.line,
            col: command.col
          }]);
          return;
        }
        params[pName] = command.params[pIdx];
      }
    } else {
      const cParams = gateDef.params || [];
      if (cParams.length !== command.params.length) {
        reportOrThrow(errorCallback, [{
          msg: `Invalid number of params. Expected ${cParams.length} got ${command.params.length}.`,
          line: lineOffset + command.line,
          col: command.col
        }]);
        return;
      }
      for (let i = 0; i < cParams.length; i++) {
        params[cParams[i]] = command.params[i];
      }
    }

    if (command.name === "MEASURE") {
      if (command.args.length !== 2) {
        reportOrThrow(errorCallback, [{
          msg: `Expecting 2 arguments (qubit and target register) but found ${command.args.length}.`,
          line: lineOffset + command.line,
          col: command.col
        }]);
        return;
      }
      const qIdx = parseInt(command.args[0], 10);
      if (!Number.isInteger(qIdx) || qIdx < 0) {
        reportOrThrow(errorCallback, [{ msg: `Invalid argument "${command.args[0]}"`, line: lineOffset + command.line, col: command.col }]);
        return;
      }
      const targetStr = String(command.args[1]);
      const match = /^([^\[\]]+)\[(\d+)\]$/.exec(targetStr);
      if (!match) {
        reportOrThrow(errorCallback, [{ msg: `Invalid measurement target "${targetStr}".`, line: lineOffset + command.line, col: command.col }]);
        return;
      }
      const creg = { name: match[1], bit: parseInt(match[2], 10) };
      circuit.appendGate(gateInfo.name, [qIdx], { params, creg });
      continue;
    }

    const qubitCount = gateDef.numQubits || gateDef.qubits || (gateDef.matrix?.length ? Math.round(Math.log2(gateDef.matrix.length)) : 1);
    if (command.args.length !== qubitCount) {
      reportOrThrow(errorCallback, [{
        msg: `Expecting ${qubitCount} arguments but found ${command.args.length}.`,
        line: lineOffset + command.line,
        col: command.col
      }]);
      return;
    }

    const args = [];
    for (const rawArg of command.args) {
      const argInt = parseInt(rawArg, 10);
      if (!Number.isInteger(argInt) || argInt < 0) {
        reportOrThrow(errorCallback, [{ msg: `Invalid argument "${rawArg}"`, line: lineOffset + command.line, col: command.col }]);
        return;
      }
      args.push(argInt);
    }

    circuit.appendGate(gateInfo.name, args, { params, creg: {} });
  }

  if (errorCallback) {
    errorCallback([]);
  }
}

exports.importQuil = importQuil;

},
"parsers/qobj-parser.js": function(exports, __req) {
/**
 * Qobj JSON importer compatible with QuantumCircuit.importQobj(qobj, errorCallback).
 */

const { UnsupportedOperationError, ValidationError } = __req("errors.js");

function fail(errorCallback, msg, isUnsupported = false) {
  if (errorCallback) {
    errorCallback([{ msg }]);
    return;
  }
  if (isUnsupported) throw new UnsupportedOperationError(msg);
  throw new ValidationError(msg);
}

function importQobj(circuit, qobj, errorCallback) {
  circuit.init();

  if (!qobj || !Array.isArray(qobj.experiments) || !qobj.experiments.length) {
    fail(errorCallback, "Invalid input file: no experiments found.");
    return;
  }

  const experiment = qobj.experiments[0];
  const header = experiment.header || {};
  const nQubits = parseInt(header.n_qubits || 0, 10);
  if (!Number.isInteger(nQubits) || nQubits < 0) {
    fail(errorCallback, `Invalid n_qubits in Qobj header: ${header.n_qubits}.`);
    return;
  }
  circuit.init(Math.max(1, nQubits));

  const cregData = {};
  if (Array.isArray(header.creg_sizes)) {
    let totalBits = 0;
    for (const cregDef of header.creg_sizes) {
      if (Array.isArray(cregDef) && cregDef.length > 1) {
        const cregName = String(cregDef[0]);
        const cregLen = parseInt(cregDef[1], 10);
        circuit.createCreg(cregName, cregLen);
        const cregMask = ((1 << (totalBits + cregLen)) - (1 << totalBits));
        cregData[cregName] = { mask: cregMask, offset: totalBits };
        totalBits += cregLen;
      }
    }
  }

  function conditionFromMaskAndValue(mask, value) {
    for (const [cregName, data] of Object.entries(cregData)) {
      if (data.mask === mask) {
        return { creg: cregName, value: value >> data.offset };
      }
    }
    return null;
  }

  function memoryToCreg(memory) {
    let totalBits = 0;
    for (const [cregName, creg] of Object.entries(circuit.cregs)) {
      if (totalBits + creg.length > memory) {
        return { name: cregName, bit: memory - totalBits };
      }
      totalBits += creg.length;
    }
    return null;
  }

  const instructions = experiment.instructions || [];
  const conditions = {};

  for (const inst of instructions) {
    if (!inst || typeof inst.name !== "string") {
      fail(errorCallback, "Malformed instruction in Qobj experiment.");
      return;
    }

    if (inst.name === "bfunc") {
      const cond = conditionFromMaskAndValue(parseInt(inst.mask, 16) || parseInt(inst.mask, 10), parseInt(inst.val, 16) || parseInt(inst.val, 10));
      // Also support exact decimal/hex parse like original parseInt(inst.mask)
      const condCompat = cond || conditionFromMaskAndValue(parseInt(inst.mask, 10), parseInt(inst.val, 10));
      if (!condCompat) {
        fail(errorCallback, "Invalid classical condition.");
        return;
      }
      conditions[inst.register] = condCompat;
      continue;
    }

    if (inst.name === "measure") {
      if (!Array.isArray(inst.qubits) || !Array.isArray(inst.memory) || inst.qubits.length !== inst.memory.length) {
        fail(errorCallback, "Invalid measurement instruction in Qobj.");
        return;
      }
      for (let qIndex = 0; qIndex < inst.qubits.length; qIndex++) {
        const qubit = inst.qubits[qIndex];
        const memory = inst.memory[qIndex];
        if (!Number.isInteger(qubit) || qubit < 0 || qubit >= circuit.numQubits) {
          fail(errorCallback, `Invalid qubit index ${qubit} in Qobj measure.`);
          return;
        }
        const creg = memoryToCreg(memory);
        if (!creg) {
          fail(errorCallback, "Invalid measurement destination.");
          return;
        }
        circuit.appendGate("measure", qubit, { creg });
      }
      continue;
    }

    if (inst.name === "barrier") {
      if (Array.isArray(inst.qubits) && inst.qubits.length) {
        const destCol = circuit.lastNonEmptyPlace(inst.qubits, false) + 1;
        for (const w of inst.qubits) circuit.addGate("barrier", destCol, w);
      }
      continue;
    }

    let gateName = inst.name;
    if (gateName === "iden") gateName = "id";
    if (gateName === "u") gateName = "u3";
    if (gateName === "p") gateName = "u1";
    if (gateName === "cp") gateName = "cu1";
    if (gateName === "cu") gateName = "cu3";
    if (gateName === "sx") gateName = "srn";
    if (gateName === "sxdg") gateName = "srndg";

    const gateDef = circuit.basicGates[gateName];
    if (!gateDef) {
      fail(errorCallback, `Unknown gate "${inst.name}".`, true);
      return;
    }

    const opts = { params: {}, condition: {} };
    if (gateDef.params && gateDef.params.length) {
      if (!inst.params || inst.params.length !== gateDef.params.length) {
        fail(errorCallback, `Invalid number of params for gate "${inst.name}".`);
        return;
      }
      for (let i = 0; i < gateDef.params.length; i++) {
        opts.params[gateDef.params[i]] = inst.params[i];
      }
    }

    if (inst.conditional !== undefined) {
      const cond = conditions[inst.conditional];
      if (!cond) {
        fail(errorCallback, "Invalid classical condition.");
        return;
      }
      opts.condition = cond;
    }

    if (!Array.isArray(inst.qubits)) {
      fail(errorCallback, `Invalid qubits list for gate "${inst.name}".`);
      return;
    }

    circuit.appendGate(gateName, inst.qubits, opts);
  }

  if (errorCallback) {
    errorCallback([]);
  }
}

exports.importQobj = importQobj;

},
"parsers/ionq-parser.js": function(exports, __req) {
/**
 * IonQ JSON circuit importer compatible with QuantumCircuit.importIonq(data, errorCallback).
 */

const { IONQ_GATE_ALIASES } = __req("ir/gate-definitions.js");
const { UnsupportedOperationError, ValidationError } = __req("errors.js");

function fail(errorCallback, msg, isUnsupported = false) {
  if (errorCallback) {
    errorCallback([{ msg, line: -1, col: -1 }]);
    return;
  }
  if (isUnsupported) throw new UnsupportedOperationError(msg);
  throw new ValidationError(msg);
}

function importIonq(circuit, data, errorCallback) {
  if (!data || typeof data !== "object" || !Array.isArray(data.circuit)) {
    circuit.init(1);
    fail(errorCallback, "Invalid file format.");
    return;
  }

  const numQubits = data.qubits || 1;
  circuit.init(numQubits);

  for (const ionqGate of data.circuit) {
    if (!ionqGate || typeof ionqGate.gate !== "string") {
      fail(errorCallback, 'Malformed IonQ gate entry without "gate" name.');
      return;
    }

    let internalName = null;
    if (circuit.customGates && circuit.customGates[ionqGate.gate]) {
      internalName = ionqGate.gate;
    } else if (Object.hasOwn(IONQ_GATE_ALIASES, ionqGate.gate)) {
      internalName = IONQ_GATE_ALIASES[ionqGate.gate];
    } else {
      for (const [gname, gdef] of Object.entries(circuit.basicGates)) {
        const info = gdef.exportInfo?.ionq;
        if (info && (info.name === ionqGate.gate || (info.names && info.names.includes(ionqGate.gate)))) {
          internalName = gname;
          break;
        }
      }
    }

    if (!internalName) {
      fail(errorCallback, `Unknown gate "${ionqGate.gate}"`, true);
      return;
    }

    const gateDef = circuit.basicGates[internalName] || circuit.customGates[internalName];
    const wires = [];
    if (ionqGate.control !== undefined) wires.push(ionqGate.control);
    if (Array.isArray(ionqGate.controls)) wires.push(...ionqGate.controls);
    if (ionqGate.target !== undefined) wires.push(ionqGate.target);
    if (Array.isArray(ionqGate.targets)) wires.push(...ionqGate.targets);

    const params = [];
    if (ionqGate.rotation !== undefined) params.push(ionqGate.rotation);
    if (ionqGate.phase !== undefined) params.push(ionqGate.phase);
    if (Array.isArray(ionqGate.phases)) params.push(...ionqGate.phases);

    const gateQubits = gateDef.qubits || gateDef.numQubits || (gateDef.matrix?.length ? Math.round(Math.log2(gateDef.matrix.length)) : 1);
    const gateParams = gateDef.params || [];

    if (wires.length !== gateQubits) {
      fail(errorCallback, `Gate "${ionqGate.gate}": invalid number of qubits. Expected ${gateQubits} but got ${wires.length}.`);
      return;
    }
    if (params.length !== gateParams.length) {
      fail(errorCallback, `Gate "${ionqGate.gate}": invalid number of params. Expected ${gateParams.length} but got ${params.length}.`);
      return;
    }

    const options = {};
    if (params.length) {
      options.params = {};
      gateParams.forEach((paramName, idx) => {
        options.params[paramName] = ionqGate.rotation !== undefined ? params[idx] : 2 * Math.PI * params[idx];
      });
    }

    circuit.appendGate(internalName, wires, options);
  }

  if (errorCallback) {
    errorCallback([]);
  }
}

exports.importIonq = importIonq;

},
"exporters/expr-format.js": function(exports, __req) {
/**
 * Pure-JS safe expression formatter and shared exporter utilities.
 * Mirrors mathjs AST serialization (`math.parse(s).toString({ handler, replaceVars })`)
 * and notebook / script / indentation formatting without external dependencies or eval().
 */

const CONST_PREC = {
  "+": 1,
  "-": 1,
  "*": 2,
  "/": 2,
  "u-": 3,
  "u+": 3,
  "^": 4
};

function tokenizeExpr(src) {
  const tokens = [];
  let i = 0;
  const n = src.length;
  while (i < n) {
    const ch = src[i];
    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
      i++;
      continue;
    }
    if ((ch >= "0" && ch <= "9") || (ch === "." && i + 1 < n && src[i + 1] >= "0" && src[i + 1] <= "9")) {
      const start = i;
      while (i < n && src[i] >= "0" && src[i] <= "9") i++;
      if (i < n && src[i] === ".") {
        i++;
        while (i < n && src[i] >= "0" && src[i] <= "9") i++;
      }
      if (i < n && (src[i] === "e" || src[i] === "E")) {
        const expPos = i;
        i++;
        if (i < n && (src[i] === "+" || src[i] === "-")) i++;
        const digitStart = i;
        while (i < n && src[i] >= "0" && src[i] <= "9") i++;
        if (i === digitStart) i = expPos;
      }
      const raw = src.slice(start, i);
      tokens.push({ type: "num", value: Number(raw), raw });
      continue;
    }
    if ((ch >= "A" && ch <= "Z") || (ch >= "a" && ch <= "z") || ch === "_") {
      const start = i;
      i++;
      while (i < n) {
        const c = src[i];
        if ((c >= "A" && c <= "Z") || (c >= "a" && c <= "z") || (c >= "0" && c <= "9") || c === "_") {
          i++;
        } else {
          break;
        }
      }
      tokens.push({ type: "ident", name: src.slice(start, i) });
      continue;
    }
    if ("+-*/^(),".includes(ch)) {
      tokens.push({ type: ch });
      i++;
      continue;
    }
    return null;
  }

  // Insert implicit multiplication matching mathjs (`2pi`, `2(x)`, `pi(x)`, `(a)(b)`)
  const out = [];
  for (let t = 0; t < tokens.length; t++) {
    const cur = tokens[t];
    if (out.length > 0) {
      const prev = out[out.length - 1];
      const prevEndsValue = prev.type === "num" || prev.type === "ident" || prev.type === ")";
      const curStartsValue = cur.type === "ident" || cur.type === "(";
      if (prevEndsValue && curStartsValue && !(prev.type === "ident" && cur.type === "(")) {
        out.push({ type: "*" });
      }
    }
    out.push(cur);
  }
  return out;
}

function parseTokensToAst(tokens) {
  let pos = 0;
  const peek = () => tokens[pos] || null;
  const consume = () => tokens[pos++];

  function parseAddSub() {
    let left = parseMulDiv();
    while (peek() && (peek().type === "+" || peek().type === "-")) {
      const op = consume().type;
      const right = parseMulDiv();
      left = { type: "bin", op, left, right };
    }
    return left;
  }

  function parseMulDiv() {
    let left = parseUnary();
    while (peek() && (peek().type === "*" || peek().type === "/")) {
      const op = consume().type;
      const right = parseUnary();
      left = { type: "bin", op, left, right };
    }
    return left;
  }

  function parseUnary() {
    if (peek() && (peek().type === "-" || peek().type === "+")) {
      const op = consume().type;
      const arg = parseUnary();
      return { type: "unary", op, arg };
    }
    return parsePow();
  }

  function parsePow() {
    const left = parsePrimary();
    if (peek() && peek().type === "^") {
      consume();
      const right = parseUnary();
      return { type: "bin", op: "^", left, right };
    }
    return left;
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) return { type: "const", value: 0, raw: "0" };
    if (tok.type === "num") {
      consume();
      return { type: "const", value: tok.value, raw: tok.raw };
    }
    if (tok.type === "ident") {
      consume();
      if (peek() && peek().type === "(") {
        consume();
        const args = [];
        if (peek() && peek().type !== ")") {
          args.push(parseAddSub());
          while (peek() && peek().type === ",") {
            consume();
            args.push(parseAddSub());
          }
        }
        if (peek() && peek().type === ")") consume();
        return { type: "call", name: tok.name, args };
      }
      return { type: "sym", name: tok.name };
    }
    if (tok.type === "(") {
      consume();
      const inner = parseAddSub();
      if (peek() && peek().type === ")") consume();
      return { type: "paren", inner };
    }
    consume();
    return { type: "raw", text: tok.type };
  }

  return parseAddSub();
}

function astToString(node, options, parentPrec = 0, isRightChild = false, parentOp = "") {
  const handler = options?.handler;
  if (!node) return "";

  if (node.type === "const") {
    if (handler) {
      const custom = handler({ isConstantNode: true, value: node.value }, options);
      if (custom !== undefined) return String(custom);
    }
    return String(node.value);
  }

  if (node.type === "sym") {
    if (handler) {
      const custom = handler({ isSymbolNode: true, name: node.name }, options);
      if (custom !== undefined) return String(custom);
    }
    if (options?.replaceVars && options.replaceVars[node.name] !== undefined) {
      return `(${options.replaceVars[node.name]})`;
    }
    return node.name;
  }

  if (node.type === "paren") {
    return `(${astToString(node.inner, options, 0, false, "")})`;
  }

  if (node.type === "call") {
    let fnStr = node.name;
    if (handler) {
      const custom = handler({ isSymbolNode: true, name: node.name }, options);
      if (custom !== undefined) fnStr = String(custom);
    }
    const argStrs = node.args.map((a) => astToString(a, options, 0, false, ""));
    return `${fnStr}(${argStrs.join(", ")})`;
  }

  if (node.type === "unary") {
    const p = CONST_PREC[`u${node.op}`];
    const inner = astToString(node.arg, options, p, false, `u${node.op}`);
    const out = `${node.op}${inner}`;
    return p < parentPrec ? `(${out})` : out;
  }

  if (node.type === "bin") {
    const p = CONST_PREC[node.op];
    const left = astToString(node.left, options, p, false, node.op);
    const rightPrec = node.op === "^" ? p : p + ((node.op === "-" || node.op === "/") ? 1 : 0);
    const right = astToString(node.right, options, rightPrec, true, node.op);
    const out = `${left} ${node.op} ${right}`;
    const needsParen =
      p < parentPrec ||
      (isRightChild && (parentOp === "-" || parentOp === "/") && p === parentPrec);
    return needsParen ? `(${out})` : out;
  }

  return node.text || "";
}

/**
 * Format a parameter number or expression string consistently with mathjs AST formatting.
 * @param {string|number} expr
 * @param {object} [options]
 * @returns {string}
 */
function parseAndFormatExpr(expr, options = {}) {
  if (expr === undefined || expr === null) return "";
  if (typeof expr === "number") {
    if (options.handler) {
      const custom = options.handler({ isConstantNode: true, value: expr }, options);
      if (custom !== undefined) return String(custom);
    }
    return String(expr);
  }
  const str = String(expr).trim();
  if (!str) return "";
  const tokens = tokenizeExpr(str);
  if (!tokens) return str;
  const ast = parseTokensToAst(tokens);
  return astToString(ast, options, 0, false, "");
}

function isPlainObject(item) {
  return Boolean(item && typeof item === "object" && !Array.isArray(item));
}

function deepMerge(target, source) {
  if (!isPlainObject(target) || !isPlainObject(source)) {
    return source;
  }
  const out = { ...target };
  for (const key of Object.keys(source)) {
    const targetVal = out[key];
    const sourceVal = source[key];
    if (isPlainObject(targetVal) && isPlainObject(sourceVal)) {
      out[key] = deepMerge(targetVal, sourceVal);
    } else {
      out[key] = sourceVal;
    }
  }
  return out;
}

function qubitLetter(n, max) {
  let maxN = max || n + 1;
  if (maxN > 0) maxN = maxN - 1;
  const maxLen = maxN.toString(26).length;
  const nStr = n.toString(26).padStart(maxLen, "0");
  let res = "";
  for (let i = 0; i < nStr.length; i++) {
    const code = nStr.charCodeAt(i);
    res += String.fromCharCode(code < 97 ? code + 49 : code + 10);
  }
  return res;
}

function getIndent(depth) {
  return "    ".repeat(Math.max(0, depth || 0));
}

function adjustIndentation(addStr, indent = "") {
  const cfLines = String(addStr || "").split("\n");
  let minIdent = -1;
  for (const cfLine of cfLines) {
    const tmpIdent = cfLine.search(/\S/);
    if (tmpIdent >= 0 && (minIdent < 0 || tmpIdent < minIdent)) {
      minIdent = tmpIdent;
    }
  }
  if (minIdent < 0) minIdent = 0;
  let addIdent = "";
  if (minIdent < indent.length) {
    addIdent = " ".repeat(indent.length - minIdent);
  }
  return cfLines.map((line) => addIdent + line + "\n").join("");
}

function formatCommentBlock(comment, prefix = "# ", extraIndent = "") {
  if (!comment) return "";
  const lines = String(comment).split("\n");
  let out = "";
  for (const line of lines) {
    out += extraIndent;
    const trimmedPrefix = prefix.trim();
    const alreadyHasPrefix =
      line.length >= trimmedPrefix.length && line.startsWith(trimmedPrefix);
    if (!alreadyHasPrefix) {
      out += prefix;
    }
    out += line + "\n";
  }
  return out;
}

function formatJupyterNotebook(sourceCode, options = {}) {
  const {
    displayName = "Python 3",
    language = "python",
    kernelName = "python3",
    packages = [],
    extraTailCells = []
  } = options;

  const notebook = {
    metadata: {
      kernelspec: {
        display_name: displayName,
        language,
        name: kernelName
      }
    },
    nbformat: 4,
    nbformat_minor: 0,
    cells: [
      {
        cell_type: "code",
        source: sourceCode,
        metadata: {},
        outputs: [],
        execution_count: null
      }
    ]
  };

  if (options.languageInfo) {
    notebook.metadata.language_info = options.languageInfo;
  }

  if (packages && packages.length) {
    const installCode = packages.map((pkg) => `!pip install ${pkg}`).join("\n");
    notebook.cells.unshift({
      cell_type: "code",
      source: installCode,
      metadata: {},
      outputs: [],
      execution_count: null
    });
  }

  for (const tail of extraTailCells) {
    notebook.cells.push({
      cell_type: "code",
      source: tail,
      metadata: {},
      outputs: [],
      execution_count: null
    });
  }

  return JSON.stringify(notebook);
}

function wrapPep723Script(code, packageList = []) {
  if (!packageList.length) return code;
  const deps = packageList.map((pkg) => `#     "${pkg}"`).join(",\n");
  return `# /// script\n# dependencies = [\n${deps}\n# ]\n# ///\n\n${code}`;
}

exports.parseAndFormatExpr = parseAndFormatExpr;
exports.isPlainObject = isPlainObject;
exports.deepMerge = deepMerge;
exports.qubitLetter = qubitLetter;
exports.getIndent = getIndent;
exports.adjustIndentation = adjustIndentation;
exports.formatCommentBlock = formatCommentBlock;
exports.formatJupyterNotebook = formatJupyterNotebook;
exports.wrapPep723Script = wrapPep723Script;

},
"exporters/code-exporters.js": function(exports, __req) {
/**
 * Framework & language code exporters for `QuantumCircuit`.
 * Pure zero-dependency ES module; never invokes external eval() or mutates gate metadata.
 */

const { evalMathString } = __req("math/safe-expr.js");
const {
  parseAndFormatExpr,
  qubitLetter,
  getIndent,
  adjustIndentation,
  formatCommentBlock,
  formatJupyterNotebook,
  wrapPep723Script
} = __req("exporters/expr-format.js");

function cloneDecomposedCircuit(circuit, decompose) {
  const Proto = Object.getPrototypeOf(circuit);
  const cloned = new Proto.constructor();
  cloned.load(circuit.save(!!decompose));
  return cloned;
}

function fixPythonReserved(s) {
  return String(s).replace(/\blambda\b/g, "_lambda");
}

function makePythonNumpyHandler(self, hybrid, paramsArrayExpr = true) {
  const numpys = new Set(["pi", "sin", "cos", "tan", "asin", "acos", "atan"]);
  return (node, opts) => {
    if (node.isSymbolNode) {
      if (numpys.has(node.name)) return `np.${node.name}`;
      let nodeName = node.name;
      if (opts?.replaceVars && opts.replaceVars[nodeName] !== undefined) {
        nodeName = opts.replaceVars[nodeName];
        if (self.params.includes(nodeName) && hybrid && paramsArrayExpr) {
          return `params[${self.params.indexOf(nodeName)}]`;
        }
        return nodeName;
      }
      if (self.params.includes(node.name) && hybrid && paramsArrayExpr) {
        return `params[${self.params.indexOf(node.name)}]`;
      }
    }
    return undefined;
  };
}

function makeGlobalParamSubstHandler(self, globalParams, prefixNpPi = false) {
  return (node, opts) => {
    if (node.isSymbolNode) {
      if (prefixNpPi && node.name === "pi") return "np.pi";
      let nodeName = node.name;
      if (opts?.replaceVars && opts.replaceVars[nodeName] !== undefined) {
        nodeName = opts.replaceVars[nodeName];
        if (self.params.includes(nodeName)) {
          return `(${globalParams[nodeName]})`;
        }
        return `(${nodeName})`;
      }
      if (self.params.includes(node.name)) {
        return String(globalParams[node.name]);
      }
    }
    return undefined;
  };
}

function formatEncoderDecoderDef(encoderDecoderOptions, indent, targetObj = {}) {
  const inputEncoding = encoderDecoderOptions.inputEncoding || {};
  const outputDecoding = encoderDecoderOptions.outputDecoding || {};
  let code = "";

  if (inputEncoding.type === "custom") {
    const customEncoder = inputEncoding.customFunction?.python ||
      "def custom_encoder(input_data_row, input_encoding):\n    pass\n";
    code += `${customEncoder}\n`;
  }
  if (outputDecoding.type === "custom") {
    const customDecoder = outputDecoding.customFunction?.python ||
      "def custom_decoder(counts, output_decoding):\n    pass\n";
    code += `${customDecoder}\n`;
  }

  const functionName = encoderDecoderOptions.functionName || "my_function";
  const argList = (inputEncoding.colDefs || []).map((c) => c.name).join(", ");
  code += `def ${functionName}(${argList}):\n`;

  const normalizeIoConfig = (cfg, fnToken) => {
    const copy = JSON.parse(JSON.stringify(cfg));
    if (copy.colDefs) {
      for (const colDef of copy.colDefs) {
        if (colDef.min) colDef.min = evalMathString(colDef.min);
        if (colDef.max) colDef.max = evalMathString(colDef.max);
      }
    }
    if (copy.data !== undefined) delete copy.data;
    if (copy.type === "custom") {
      copy.customFunction = { python: `$${fnToken}$` };
    } else if (copy.customFunction) {
      delete copy.customFunction;
    }
    return copy;
  };

  const inCopy = normalizeIoConfig(inputEncoding, "custom_encoder");
  const outCopy = normalizeIoConfig(outputDecoding, "custom_decoder");

  const inStr = `input_encoding = ${JSON.stringify(inCopy, null, 4)}`.replace('"$custom_encoder$"', "custom_encoder");
  const outStr = `output_decoding = ${JSON.stringify(outCopy, null, 4)}`.replace('"$custom_decoder$"', "custom_decoder");
  code += adjustIndentation(inStr, indent) + "\n";
  code += adjustIndentation(outStr, indent) + "\n";

  const colDefs = inputEncoding.colDefs || [];
  const inputRowInner = colDefs.map((c) => `"${c.name}": ${c.name}`).join(", ");
  targetObj.inputRowStr = colDefs.length ? `{ ${inputRowInner} }` : "{}";
  return code;
}

function buildInputRowDataExpr(inputEncoding) {
  const colDefs = inputEncoding.colDefs || [];
  if (!colDefs.length) return "{}";
  return `{ ${colDefs.map((c) => `"${c.name}": ${c.name}`).join(", ")} }`;
}

function expandEquivalentParams(gate, equivalent, handler) {
  const eqParams = {};
  if (!equivalent.params) return eqParams;
  const gateParams = {};
  if (gate.options?.params) {
    for (const [pn, pv] of Object.entries(gate.options.params)) {
      gateParams[pn] = parseAndFormatExpr(pv, { handler });
    }
  }
  for (const [epn, epv] of Object.entries(equivalent.params)) {
    eqParams[epn] = parseAndFormatExpr(epv, { handler, replaceVars: gateParams });
  }
  return eqParams;
}

/**
 * OpenQASM 2.0 exporter (`exportToQASM`).
 */
function exportToQASM(circuit, options = {}, exportAsGateName, circuitReplacement, insideSubmodule) {
  const comment = options.comment;
  const decompose = options.decompose;
  const compatibilityMode = options.compatibilityMode;
  const globalParams = circuit.options?.params || {};

  const mathToStringHandler = (node, opts) => {
    if (node.isSymbolNode) {
      let nodeName = node.name;
      if (opts?.replaceVars && opts.replaceVars[nodeName] !== undefined) {
        nodeName = opts.replaceVars[nodeName];
        if (!compatibilityMode && circuit.params.includes(nodeName)) {
          return `(${globalParams[nodeName]})`;
        }
        return `(${nodeName})`;
      }
      if (!compatibilityMode && circuit.params.includes(node.name)) {
        return String(globalParams[node.name]);
      }
    }
    return undefined;
  };

  const cloned = cloneDecomposedCircuit(circuit, decompose);
  const subIndent = (exportAsGateName || insideSubmodule) ? "  " : "";
  let qasm = formatCommentBlock(comment, "// ", subIndent);

  if (exportAsGateName) {
    qasm += `gate ${exportAsGateName}`;
    if (cloned.params?.length) {
      qasm += `(${cloned.params.join(", ")})`;
    }
    for (let i = 0; i < cloned.numQubits; i++) {
      qasm += i === 0 ? " " : ", ";
      qasm += qubitLetter(i, cloned.numQubits);
    }
    qasm += "\n{\n";
  } else if (!circuitReplacement) {
    qasm += "OPENQASM 2.0;\n";
    qasm += 'include "qelib1.inc";\n';
    qasm += `qreg q[${cloned.numQubits}];\n`;
    for (const [cregName, bits] of Object.entries(cloned.cregs)) {
      qasm += `creg ${cregName}[${bits.length || 1}];\n`;
    }
    if (!decompose) {
      for (const usedGateName of cloned.usedGates()) {
        if (!cloned.basicGates[usedGateName] && circuit.customGates[usedGateName]) {
          const customCircuit = new (Object.getPrototypeOf(circuit).constructor)();
          customCircuit.load(circuit.customGates[usedGateName]);
          qasm += exportToQASM(customCircuit, { comment: "", decompose: false, compatibilityMode }, usedGateName, false, false);
        }
      }
    }
  }

  const numCols = cloned.numCols();
  const Proto = Object.getPrototypeOf(circuit);
  for (let column = 0; column < numCols; column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      if (wire === 0 && gate.name === "barrier") {
        let spanEntire = true;
        for (let w = 1; w < cloned.numQubits; w++) {
          const g = cloned.getGateAt(column, w);
          if (!g || g.connector !== 0 || g.name !== "barrier") {
            spanEntire = false;
            break;
          }
        }
        if (spanEntire) {
          qasm += `${subIndent}barrier q;\n`;
          break;
        }
      }

      let qasmName = gate.name;
      let qasmReplacement = null;
      let qasmEquivalent = null;

      if (!compatibilityMode) {
        const gateDef = cloned.getGateDef(gate.name);
        const qInfo = gateDef?.exportInfo?.qasm;
        if (qInfo?.name) {
          qasmName = qInfo.name;
        } else if (qInfo?.replacement) {
          qasmReplacement = qInfo.replacement;
          const repCirc = new Proto.constructor();
          repCirc.cregs = JSON.parse(JSON.stringify(circuit.cregs));
          for (const rep of qasmReplacement) {
            const repParams = { ...(rep.params || {}) };
            if (gate.options?.params) {
              for (const pk of Object.keys(gate.options.params)) {
                if (Object.hasOwn(repParams, pk)) {
                  repParams[pk] = gate.options.params[pk];
                }
              }
            }
            const repCond = gate.options?.condition || {};
            repCirc.appendGate(rep.name, gate.wires, { params: repParams, condition: repCond });
          }
          qasm += "\n" + exportToQASM(repCirc, { comment: gate.name, decompose: false, compatibilityMode }, false, true, !!exportAsGateName || !!insideSubmodule) + "\n";
        } else if (qInfo?.equivalent) {
          qasmEquivalent = qInfo.equivalent;
          const eqCirc = new Proto.constructor();
          eqCirc.cregs = JSON.parse(JSON.stringify(circuit.cregs));
          for (const eq of qasmEquivalent) {
            const gateWires = eq.wires.length > 1 ? gate.wires : gate.wires[eq.wires[0]];
            const eqParams = expandEquivalentParams(gate, eq, mathToStringHandler);
            const eqCond = gate.options?.condition || {};
            eqCirc.appendGate(eq.name, gateWires, { params: eqParams, condition: eqCond });
          }
          qasm += "\n" + exportToQASM(eqCirc, { comment: gate.name, decompose: false, compatibilityMode }, "", true, !!exportAsGateName || !!insideSubmodule) + "\n";
        }
      }

      if (!qasmReplacement && !qasmEquivalent) {
        qasm += subIndent;
        if (gate.options?.condition?.creg) {
          qasm += `if(${gate.options.condition.creg}==${gate.options.condition.value}) `;
        }
      }

      if ((!qasmReplacement && !qasmEquivalent) || compatibilityMode) {
        const gateParams = gate.options?.params || {};
        qasm += compatibilityMode ? gate.name : qasmName;

        const gateDef = cloned.basicGates[gate.name] || cloned.customGates[gate.name];
        const paramDef = gateDef?.params || [];
        if (paramDef.length) {
          qasm += " (";
          paramDef.forEach((paramName, p) => {
            if (p > 0) qasm += ", ";
            let val = gateParams[paramName];
            if (!exportAsGateName && !insideSubmodule && !compatibilityMode && val !== undefined) {
              val = parseAndFormatExpr(val, { handler: mathToStringHandler });
            }
            qasm += val;
          });
          qasm += ")";
        }

        gate.wires.forEach((w, idx) => {
          if (idx > 0) qasm += ",";
          qasm += (exportAsGateName || insideSubmodule)
            ? ` ${qubitLetter(w, cloned.numQubits)}`
            : ` q[${w}]`;
        });

        if (gate.name === "measure" && gate.options?.creg) {
          qasm += ` -> ${gate.options.creg.name}[${gate.options.creg.bit}]`;
        }
        qasm += ";\n";
      }
    }
  }

  if (exportAsGateName) {
    qasm += "}\n\n";
  }
  return qasm;
}

/**
 * Rigetti Quil exporter (`exportToQuil`).
 */
function exportToQuil(circuit, options = {}, exportAsGateName) {
  const comment = options.comment;
  const decompose = true;
  let version = parseFloat(options.versionStr || "2.0");
  if (Number.isNaN(version)) version = 2.0;

  const cloned = cloneDecomposedCircuit(circuit, decompose);
  let quil = formatCommentBlock(comment, "# ");

  for (const usedGateName of cloned.usedGates()) {
    const defgate = cloned.basicGates[usedGateName]?.exportInfo?.quil?.defgate;
    if (defgate) {
      quil += defgate + "\n\n";
    }
  }

  const gotConditions = circuit.gotClassicalControl();
  const mathToStringHandler = (node) => {
    if (node.isSymbolNode && cloned.params.includes(node.name)) {
      return `%${node.name}`;
    }
    return undefined;
  };

  let indent = "";
  if (exportAsGateName) {
    const params = cloned.params.length ? `(${cloned.params.map((p) => `%${p}`).join(", ")})` : "";
    const args = Array.from({ length: cloned.numQubits }, (_, i) => `q${i}`).join(" ");
    quil += `DEFCIRCUIT ${exportAsGateName}${params ? ` ${params}` : ""}${args ? ` ${args}` : ""}:\n`;
    indent = "    ";
  } else {
    quil += "\n";
    if (version >= 2) {
      let totalBits = cloned.cregTotalBits();
      if (gotConditions) totalBits += 1;
      if (totalBits) {
        quil += `DECLARE ro BIT[${totalBits}]\n`;
      }
    }
    if (circuit.params.length) {
      quil += "\n";
      for (const globalParamName of circuit.params) {
        quil += `DECLARE ${globalParamName} REAL[1]\n`;
      }
      quil += "\n";
    }
  }

  let labelCounter = 1;
  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      let gateDef = cloned.getGateDef(gate.name);
      let gateParams = gate.options?.params || {};
      let quilInfo = null;
      if (!gateDef) continue;

      if (gateDef.exportInfo?.quil?.replacement) {
        const rep = gateDef.exportInfo.quil.replacement;
        if (rep.params) gateParams = rep.params;
        gateDef = cloned.getGateDef(rep.name);
      }
      quilInfo = gateDef?.exportInfo?.quil || null;

      let insideControl = false;
      if (gate.options?.condition?.creg) {
        insideControl = true;
        quil += "\n";
        const testBit = circuit.cregTotalBits();
        const condition = gate.options.condition;
        const conditionValue = condition.value || 0;
        const cregBase = circuit.cregBase(condition.creg);
        const regRef = (bit) => (version < 2 ? `[${bit}]` : `ro[${bit}]`);

        if (conditionValue === 0) {
          const cregSize = circuit.cregs[condition.creg].length;
          quil += `${indent}FALSE ${regRef(testBit)}\n`;
          for (let b = 0; b < cregSize; b++) {
            quil += `${indent}OR ${regRef(b + cregBase)} ${regRef(testBit)}\n`;
          }
          quil += `${indent}NOT ${regRef(testBit)}\n`;
          quil += `JUMP-WHEN @THEN${labelCounter} ${regRef(testBit)}\n`;
          quil += `JUMP @END${labelCounter + 1}\n`;
          quil += `LABEL @THEN${labelCounter}\n`;
        } else {
          const bitStr = conditionValue.toString(2).split("").reverse().map((b) => parseInt(b, 10));
          const ones = bitStr.reduce((acc, v, idx) => (v ? [...acc, idx] : acc), []);
          if (ones.length === 1) {
            quil += `JUMP-WHEN @THEN${labelCounter} ${regRef(ones[0] + cregBase)}\n`;
            quil += `JUMP @END${labelCounter + 1}\n`;
            quil += `LABEL @THEN${labelCounter}\n`;
          } else {
            quil += `${indent}FALSE ${regRef(testBit)}\n`;
            ones.forEach((bIdx, k) => {
              const opName = k === 0 ? "OR" : "AND";
              quil += `${indent}${opName} ${regRef(bIdx + cregBase)} ${regRef(testBit)}\n`;
            });
            quil += `JUMP-WHEN @THEN${labelCounter} ${regRef(testBit)}\n`;
            quil += `JUMP @END${labelCounter + 1}\n`;
            quil += `LABEL @THEN${labelCounter}\n`;
          }
        }
      }

      quil += indent + (quilInfo ? quilInfo.name : gate.name) + " ";
      let argCount = 0;
      const paramNames = quilInfo?.params?.length ? quilInfo.params : (gateDef?.params || []);
      if (paramNames.length) {
        quil += "(";
        for (const pName of paramNames) {
          if (argCount > 0) quil += ", ";
          if (gateParams[pName] !== undefined) {
            quil += parseAndFormatExpr(gateParams[pName], { handler: mathToStringHandler });
          }
          argCount++;
        }
        quil += ")";
      }

      for (const w of gate.wires) {
        if (argCount > 0) quil += " ";
        quil += exportAsGateName ? `q${w}` : String(w);
        argCount++;
      }

      if (gate.name === "measure" && gate.options?.creg) {
        const targetBit = parseInt(gate.options.creg.bit, 10) || 0;
        if (argCount > 0) quil += " ";
        const globalBit = targetBit + circuit.cregBase(gate.options.creg.name);
        quil += version < 2 ? `[${globalBit}]` : `ro[${globalBit}]`;
        argCount++;
      }

      quil += "\n";
      if (insideControl) {
        quil += `LABEL @END${labelCounter + 1}\n\n`;
        labelCounter += 2;
      }
    }
  }

  if (exportAsGateName) quil += "\n";
  return quil;
}

/**
 * JavaScript (quantum-circuit) exporter.
 */
function exportJavaScript(circuit, comment, decompose, exportAsGateName, asJupyter) {
  const target = decompose ? cloneDecomposedCircuit(circuit, true) : circuit;
  let js = formatCommentBlock(comment, "// ");
  let indent = "";
  let circuitVar = "circuit";

  if (exportAsGateName) {
    indent = "    ";
    circuitVar = "circ";
    js += `const ${exportAsGateName} = function() {\n`;
    js += `${indent}const ${circuitVar} = new QuantumCircuit(${target.numQubits});\n\n`;
    if (target.params?.length) {
      js += `${indent}${circuitVar}.params = ${JSON.stringify(target.params)}\n\n`;
    }
  } else {
    js += 'const QuantumCircuit = require("quantum-circuit");\n\n';
    js += `${indent}const ${circuitVar} = new QuantumCircuit(${target.numQubits});\n\n`;
    if (!decompose) {
      const added = [];
      for (const usedName of target.usedGates()) {
        if (!target.basicGates[usedName] && circuit.customGates[usedName]) {
          const sub = new (Object.getPrototypeOf(circuit).constructor)();
          sub.load(circuit.customGates[usedName]);
          js += exportJavaScript(sub, "", true, usedName);
          added.push(usedName);
        }
      }
      for (const name of added) {
        js += `${indent}${circuitVar}.registerGate("${name}", ${name}());\n`;
      }
      if (added.length) js += "\n";
    }
  }

  const cregEntries = Object.entries(circuit.cregs);
  for (const [cregName, bits] of cregEntries) {
    js += `${indent}${circuitVar}.createCreg("${cregName}", ${bits.length || 1});\n`;
  }
  if (cregEntries.length) js += "\n";

  for (let column = 0; column < target.numCols(); column++) {
    for (let wire = 0; wire < circuit.numQubits; wire++) {
      const gate = target.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      if (gate.name === "measure" && gate.options?.creg) {
        js += `${indent}${circuitVar}.addMeasure(${wire}, "${gate.options.creg.name}", ${gate.options.creg.bit});\n`;
      } else {
        const wiresStr = gate.wires.length === 1 ? String(gate.wires[0]) : `[${gate.wires.join(",")}]`;
        let optPart = "";
        if (gate.options) {
          const opt = {};
          for (const [k, v] of Object.entries(gate.options)) {
            if (!v) continue;
            if (typeof v === "object" && Object.keys(v).length === 0 && v.constructor === Object) continue;
            opt[k] = v;
          }
          optPart = `, ${JSON.stringify(opt)}`;
        }
        js += `${indent}${circuitVar}.appendGate("${gate.name}", ${wiresStr}${optPart});\n`;
      }
    }
  }

  if (exportAsGateName) {
    js += `\n${indent}return ${circuitVar};\n};\n\n`;
  } else {
    js += `\n${indent}${circuitVar}.run();\n\n`;
    js += `${indent}console.log("Probabilities:");\n`;
    js += `${indent}console.log(JSON.stringify(circuit.probabilities()));\n\n`;
    js += `${indent}console.log("Measure all:");\n`;
    js += `${indent}console.log(JSON.stringify(circuit.measureAll()));\n\n`;
    if (target.cregCount()) {
      js += `${indent}console.log("Classical registers:");\n`;
      js += `${indent}console.log(circuit.cregsAsString());\n\n`;
    }
  }

  if (asJupyter) {
    return formatJupyterNotebook(js, {
      displayName: "Javascript (Node.js)",
      language: "javascript",
      kernelName: "javascript",
      languageInfo: { file_extension: ".js", mimetype: "application/javascript", name: "javascript" }
    });
  }
  return js;
}

/**
 * IBM Qiskit Python exporter.
 */
function exportToQiskit(circuit, options = {}, exportAsGateName, circuitReplacement, insideSubmodule) {
  const comment = options.comment;
  const decompose = options.decompose;
  const providerName = options.providerName || "Aer";
  let backendName = options.backendName || "";
  const asJupyter = options.asJupyter;
  const shots = options.shots || 1024;
  const hybrid = options.hybrid !== undefined ? options.hybrid : !!circuit.options?.hybrid;
  const encoderDecoder = options.encoderDecoder !== undefined ? options.encoderDecoder : !!circuit.options?.encoderDecoder;

  const costFunction = circuit.options?.hybridOptions?.costFunction?.python || "";
  const encoderDecoderOptions = circuit.options?.encoderDecoderOptions || {};
  const inputEncoding = encoderDecoderOptions.inputEncoding || {};
  const outputDecoding = encoderDecoderOptions.outputDecoding || {};

  if (providerName === "Aer") {
    if (!backendName) {
      backendName = (hybrid && costFunction.includes("state")) ? "statevector_simulator" : "qasm_simulator";
    }
    if (backendName === "aer_simulator") backendName = "qasm_simulator";
    if (backendName === "aer_simulator_statevector") backendName = "statevector_simulator";
  } else if (providerName === "IONQ" && !backendName) {
    backendName = "ionq_simulator";
  } else if (providerName === "IQM" && !backendName) {
    backendName = "sirius";
  }

  let version = parseFloat(options.versionStr || "1.0");
  if (Number.isNaN(version)) version = 1;

  const packageList = [];
  const cloned = cloneDecomposedCircuit(circuit, decompose);
  let qiskit = formatCommentBlock(comment, "# ");
  const mathHandler = makePythonNumpyHandler(circuit, hybrid, true);

  let identation = "";
  let needTranspile = false;
  let isIonqNative = false;
  const Proto = Object.getPrototypeOf(circuit);

  if (exportAsGateName) {
    qiskit += `def ${exportAsGateName}(qc`;
    for (const p of (cloned.params || [])) qiskit += `, ${fixPythonReserved(p)}`;
    for (let i = 0; i < cloned.numQubits; i++) qiskit += `, ${qubitLetter(i, cloned.numQubits)}`;
    qiskit += "):\n";
  } else if (!circuitReplacement) {
    const usedGates = cloned.usedGates();
    qiskit += "from qiskit import QuantumCircuit, QuantumRegister, ClassicalRegister\n";
    packageList.push(version >= 1 ? "qiskit" : `qiskit==${version}`);

    if (providerName === "Aer") {
      if (version >= 1) {
        qiskit += "from qiskit_aer import AerSimulator\n";
        packageList.push("qiskit-aer");
      } else {
        qiskit += `from qiskit import execute, ${providerName}\n`;
      }
      if (hybrid && costFunction.includes("state") && backendName !== "statevector_simulator") {
        qiskit += "from qiskit_experiments.library import StateTomography\n";
      }
    } else if (providerName === "IBMQ") {
      qiskit += `from qiskit import execute, ${providerName}\nfrom qiskit.providers.ibmq import least_busy\n`;
      if (hybrid && costFunction.includes("state")) {
        qiskit += "from qiskit_experiments.library import StateTomography\n";
      }
      packageList.push("qiskit-ibmq-provider");
    } else if (providerName === "IONQ") {
      needTranspile = true;
      qiskit += "from qiskit_ionq import IonQProvider\n";
      if (hybrid && costFunction.includes("state")) {
        qiskit += "from qiskit_experiments.library import StateTomography\n";
      }
      packageList.push("qiskit-ionq");
    } else if (providerName === "IQM") {
      needTranspile = true;
      qiskit += "from iqm.qiskit_iqm import IQMProvider\n";
      if (hybrid && costFunction.includes("state")) {
        qiskit += "from qiskit_experiments.library import StateTomography\n";
      }
      packageList.push("iqm-client");
    }

    if (usedGates.includes("ms") || usedGates.includes("gpi") || usedGates.includes("gpi2")) {
      needTranspile = true;
      qiskit += "from qiskit_ionq import GPIGate, GPI2Gate, MSGate\n";
    }
    if (needTranspile) qiskit += "from qiskit import transpile\n";
    if (hybrid) {
      qiskit += "from scipy.optimize import minimize\nfrom collections import Counter\n";
      packageList.push("scipy");
    }
    if (encoderDecoder) {
      qiskit += "from quantastica.encoder_decoder import encode_input, decode_output\n";
      packageList.push("quantastica-encoder-decoder");
    }
    qiskit += "import numpy as np\n\n";
    packageList.push("numpy");

    if (providerName === "Aer") {
      qiskit += version >= 1
        ? 'backend = AerSimulator(method="statevector")\n\n'
        : `backend = Aer.get_backend("${backendName}")\n\n`;
    } else if (providerName === "IBMQ") {
      qiskit += 'IBMQ.load_account()\nprovider = IBMQ.get_provider(hub="ibm-q", group="open", project="main")\n';
      qiskit += backendName
        ? `backend = provider.get_backend("${backendName}")\n\n`
        : "backends = provider.backends()\nbackend = least_busy(backends)\n\n";
    } else if (providerName === "IONQ") {
      const ionqNative = new Set(["measure", "delay", "barrier", "reset", "snapshot", "ms", "gpi2", "gpi"]);
      isIonqNative = usedGates.every((g) => ionqNative.has(g));
      qiskit += "# Requires QISKIT_IONQ_API_TOKEN environment variable to be set\nprovider = IonQProvider()\n";
      qiskit += `backend = provider.get_backend("${backendName}"${isIonqNative ? ', gateset="native"' : ""})\n\n`;
    } else if (providerName === "IQM") {
      qiskit += `# Requires IQM_TOKEN environment variable to be set\niqm_server_url = "https://resonance.meetiqm.com"\nquantum_computer = "${backendName}"\nprovider = IQMProvider(iqm_server_url, quantum_computer=quantum_computer)\nbackend = provider.get_backend()\n\n\n`;
    }

    if (shots) qiskit += `shots = ${shots}\n\n`;

    const globalParams = circuit.options?.params || {};
    if (circuit.params.length) {
      for (const gp of circuit.params) {
        qiskit += `${gp} = ${parseAndFormatExpr(globalParams[gp], { handler: mathHandler })}\n`;
      }
      qiskit += "\n";
    }
    if (hybrid) {
      qiskit += `tolerance = ${circuit.options?.hybridOptions?.tolerance || "0.001"}\n\n`;
    }

    if (!decompose) {
      for (const usedName of usedGates) {
        if (!cloned.basicGates[usedName] && circuit.customGates[usedName]) {
          const sub = new Proto.constructor();
          sub.load(circuit.customGates[usedName]);
          qiskit += exportToQiskit(sub, {
            comment: "",
            decompose: true,
            versionStr: options.versionStr,
            providerName: "",
            backendName: false,
            asJupyter: false,
            shots: false,
            hybrid: null,
            encoderDecoder: false
          }, usedName, circuitReplacement, insideSubmodule);
        }
      }
    }

    if (hybrid) {
      identation = "  ";
      qiskit += "def objective_function(params):\n";
    }
    if (encoderDecoder) {
      identation = "  ";
      qiskit += formatEncoderDecoderDef(encoderDecoderOptions, identation);
    }

    qiskit += `${identation}qc = QuantumCircuit()\n\n`;
    qiskit += `${identation}q = QuantumRegister(${cloned.numQubits}, 'q')\n`;
    for (const [cregName, bits] of Object.entries(circuit.cregs)) {
      qiskit += `${identation}${cregName} = ClassicalRegister(${bits.length || 1}, '${cregName}')\n`;
    }
    qiskit += `\n${identation}qc.add_register(q)\n`;
    for (const cregName of Object.keys(circuit.cregs)) {
      qiskit += `${identation}qc.add_register(${cregName})\n`;
    }
    qiskit += "\n";

    if (encoderDecoder) {
      qiskit += `${identation}input_data_row = ${buildInputRowDataExpr(inputEncoding)}\n`;
      qiskit += `${identation}input_qasm = encode_input(input_data_row, input_encoding)\n`;
      qiskit += `${identation}input_qc = QuantumCircuit()\n`;
      qiskit += `${identation}input_qc = input_qc.from_qasm_str(input_qasm)\n`;
      qiskit += `${identation}qc = qc.compose(input_qc)\n`;
      qiskit += `${identation}qc.barrier()\n\n`;
    }
  }

  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < circuit.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      const cond = gate.options?.condition?.creg ? gate.options.condition : null;
      const gateDef = cloned.getGateDef(gate.name);
      const qkInfo = (!isIonqNative && gateDef?.exportInfo?.qiskit) ? gateDef.exportInfo.qiskit : null;
      let expanded = false;

      if (qkInfo?.replacement) {
        expanded = true;
        qiskit += `\n${identation}# ${gate.name}\n`;
        const repCirc = new Proto.constructor();
        for (const rep of qkInfo.replacement) {
          const repParams = { ...(rep.params || {}) };
          if (gate.options?.params) {
            for (const pk of Object.keys(gate.options.params)) {
              if (Object.hasOwn(repParams, pk)) repParams[pk] = gate.options.params[pk];
            }
          }
          repCirc.appendGate(rep.name, gate.wires, { params: repParams, condition: cond });
        }
        qiskit += adjustIndentation(
          exportToQiskit(repCirc, {
            comment: "", decompose: false, versionStr: false, providerName: false,
            backendName: false, asJupyter: false, shots: false, hybrid: null, encoderDecoder: false
          }, false, true, !!exportAsGateName || !!insideSubmodule),
          identation
        );
      } else if (qkInfo?.equivalent) {
        expanded = true;
        qiskit += `\n${identation}# ${gate.name}\n`;
        const eqCirc = new Proto.constructor();
        for (const eq of qkInfo.equivalent) {
          const gateWires = eq.wires.length > 1 ? gate.wires : gate.wires[eq.wires[0]];
          const eqParams = expandEquivalentParams(gate, eq);
          eqCirc.appendGate(eq.name, gateWires, { params: eqParams, condition: cond });
        }
        qiskit += adjustIndentation(
          exportToQiskit(eqCirc, {
            comment: "", decompose: false, versionStr: false, providerName: false,
            backendName: false, asJupyter: false, shots: false, hybrid: null, encoderDecoder: false
          }, false, true, !!exportAsGateName || !!insideSubmodule),
          identation
        );
      }

      if (expanded) continue;

      if (exportAsGateName || insideSubmodule || hybrid || encoderDecoder) {
        qiskit += "  ";
      }

      const gateParams = gate.options?.params || {};
      if (backendName === "statevector_simulator" && gate.name === "measure" && hybrid) {
        qiskit += "# ";
      }
      if (circuit.basicGates[gate.name]) {
        qiskit += "qc.";
      }

      let gateName = gateDef?.exportInfo?.qiskit?.name || gate.name;
      let qcAppend = false;
      let angleInTurns = false;
      if (gateName === "ms") {
        qcAppend = true;
        angleInTurns = true;
        gateName = "MSGate";
      } else if (gateName === "gpi" && isIonqNative) {
        qcAppend = true;
        angleInTurns = true;
        gateName = "GPIGate";
      } else if (gateName === "gpi2" && isIonqNative) {
        qcAppend = true;
        angleInTurns = true;
        gateName = "GPI2Gate";
      }

      if (qcAppend) qiskit += "append(";
      qiskit += `${gateName}(`;

      let argCount = 0;
      const ownDef = circuit.basicGates[gate.name] || circuit.customGates[gate.name];
      if (!circuit.basicGates[gate.name] && ownDef) {
        qiskit += "qc";
        argCount++;
      }
      const paramDef = ownDef?.params || [];
      for (const pName of paramDef) {
        if (argCount > 0) qiskit += ", ";
        if (gateParams[pName] !== undefined) {
          let valStr = parseAndFormatExpr(gateParams[pName], { handler: mathHandler });
          if (angleInTurns) valStr = `(${valStr}) / (2*np.pi)`;
          qiskit += fixPythonReserved(valStr);
        }
        argCount++;
      }
      if (gateName === "cu" && !gateParams.gamma && paramDef.length) {
        qiskit += ", 0";
        argCount++;
      }

      if (qcAppend) {
        if (argCount) qiskit += "), ";
        qiskit += "[" + gate.wires.map((w) => (exportAsGateName || insideSubmodule ? qubitLetter(w, cloned.numQubits) : w)).join(", ") + "]";
      } else {
        for (const w of gate.wires) {
          if (argCount > 0) qiskit += ", ";
          qiskit += (exportAsGateName || insideSubmodule) ? qubitLetter(w, cloned.numQubits) : `q[${w}]`;
          argCount++;
        }
      }

      if (gateName === "measure" && gate.options?.creg) {
        if (argCount > 0) qiskit += ", ";
        qiskit += `${gate.options.creg.name}[${gate.options.creg.bit}]`;
      }
      qiskit += ")";

      if (cond) {
        qiskit += `.c_if(${cond.creg}, ${cond.value})`;
      }
      qiskit += "\n";
    }
  }

  if (!circuitReplacement) {
    if (exportAsGateName) {
      qiskit += "\n";
    } else {
      qiskit += "\n";
      const execIndent = (hybrid || encoderDecoder) ? "  " : "";
      if (backendName === "statevector_simulator" && version >= 1) {
        qiskit += `${execIndent}qc.save_statevector()\n\n`;
      }
      if (encoderDecoder) {
        qiskit += `${execIndent}qc.measure_all(q)\n\n`;
      }
      if (needTranspile) {
        qiskit += `${execIndent}qc = transpile(qc, backend)\n`;
      }

      const appendPostExec = (provider) => {
        const useExecute = provider === "Aer" ? version < 1 : (provider !== "IONQ" && version < 1);
        let execBlock = useExecute
          ? `${execIndent}job = execute(qc, backend=backend${shots ? ", shots=shots" : ""})\n`
          : `${execIndent}job = backend.run(qc${shots ? ", shots=shots" : ""})\n`;
        execBlock += `${execIndent}job_result = job.result()\n`;

        if (hybrid) {
          if (provider === "Aer" && backendName === "statevector_simulator") {
            qiskit += execBlock + `${execIndent}state = job_result.get_statevector(qc).data\n\n`;
          } else if (costFunction.includes("state")) {
            qiskit += `${execIndent}qst = StateTomography(qc)\n`;
            qiskit += `${execIndent}qst_analysis = qst.run(backend).block_for_results()\n`;
            qiskit += `${execIndent}density = qst_analysis.analysis_results("state").value\n`;
            qiskit += `${execIndent}state = np.diag(density)\n\n`;
          } else {
            const cntExpr = provider === "IONQ" ? "job.get_counts()" : "job_result.get_counts(qc)";
            qiskit += execBlock + `${execIndent}counts = Counter(${cntExpr})\n\n`;
          }
          const cf = costFunction.trim() ? costFunction : "# CALCULATE COST HERE\ncost = 0";
          qiskit += adjustIndentation(cf, execIndent) + `\n${execIndent}return cost\n`;
        } else if (encoderDecoder) {
          qiskit += execBlock;
          qiskit += `${execIndent}counts = job_result.get_counts(qc)\n\n`;
          qiskit += `${execIndent}output_data_row = decode_output(counts, output_decoding, unpack_values=True)\n`;
          qiskit += `${execIndent}return output_data_row\n`;
        } else {
          qiskit += execBlock;
          const cntExpr = provider === "IONQ" ? "job.get_counts()" : "job_result.get_counts(qc)";
          qiskit += `${execIndent}print(${cntExpr})\n`;
        }
      };

      if (["Aer", "IBMQ", "IQM", "IONQ"].includes(providerName)) {
        appendPostExec(providerName);
      }

      if (hybrid) {
        const optimizer = circuit.options?.hybridOptions?.optimizer || "Powell";
        qiskit += `\nparams = np.array([${circuit.params.join(", ")}])\n\n`;
        qiskit += `minimum = minimize(objective_function, params, method="${optimizer}", tol=tolerance)\n`;
        qiskit += 'print("cost:", minimum.fun, "params:", minimum.x)\n';
      }
    }

    if (asJupyter) {
      return formatJupyterNotebook(qiskit, { packages: packageList });
    }
    qiskit = wrapPep723Script(qiskit, packageList);
  }

  return qiskit;
}

/**
 * NVIDIA CUDA-Q Python exporter.
 */
function exportToCudaQ(circuit, options = {}, exportAsGateName, circuitReplacement, insideSubmodule) {
  const comment = options.comment;
  const decompose = !!options.decompose;
  const providerName = options.providerName || "";
  const asJupyter = options.asJupyter;
  const shots = options.shots || 1024;
  const hybrid = options.hybrid !== undefined ? options.hybrid : !!circuit.options?.hybrid;
  const encoderDecoder = options.encoderDecoder !== undefined ? options.encoderDecoder : !!circuit.options?.encoderDecoder;

  const costFunction = circuit.options?.hybridOptions?.costFunction?.python || "";
  const encoderDecoderOptions = circuit.options?.encoderDecoderOptions || {};
  const inputEncoding = encoderDecoderOptions.inputEncoding || {};
  const stateVector = options.stateVector !== undefined
    ? options.stateVector
    : Boolean(hybrid && costFunction.includes("state"));

  const packageList = [];
  const cloned = cloneDecomposedCircuit(circuit, decompose);
  let cudaq = formatCommentBlock(comment, "# ");
  const mathHandler = makePythonNumpyHandler(circuit, hybrid, true);
  const Proto = Object.getPrototypeOf(circuit);

  let identation = "";
  if (exportAsGateName) {
    cudaq += `@cudaq.kernel\ndef ${exportAsGateName}(`;
    const sigArgs = [
      ...(cloned.params || []).map((p) => `${p}: float`),
      ...Array.from({ length: cloned.numQubits }, (_, i) => `q_${i}: cudaq.qubit`)
    ];
    cudaq += `${sigArgs.join(", ")}):\n`;
    identation = "  ";
  } else if (!circuitReplacement) {
    const usedGates = cloned.usedGates();
    cudaq += "import cudaq\n";
    packageList.push("cudaq");
    if (hybrid) {
      cudaq += "from scipy.optimize import minimize\nfrom collections import Counter\n";
      packageList.push("scipy");
    }
    if (encoderDecoder) {
      cudaq += "from quantastica.encoder_decoder import encode_input, decode_output\n";
      packageList.push("quantastica-encoder-decoder");
    }
    cudaq += "import numpy as np\n\n";
    packageList.push("numpy");

    let gotCustomOps = false;
    for (const g of usedGates) {
      const ci = cloned.basicGates[g]?.exportInfo?.cudaq;
      if (ci?.matrix) {
        cudaq += `cudaq.register_operation("${ci.name || g}", np.array(${ci.matrix}))\n`;
        gotCustomOps = true;
      }
    }
    if (gotCustomOps) cudaq += "\n";

    if (providerName) cudaq += `cudaq.set_target("${providerName}")\n\n`;
    if (shots) cudaq += `shots = ${shots}\n\n`;

    const globalParams = cloned.options?.params || {};
    if (cloned.params.length) {
      cudaq += "params = [\n";
      cloned.params.forEach((gp, idx) => {
        const comma = idx < cloned.params.length - 1 ? "," : "";
        const valStr = parseAndFormatExpr(String(globalParams[gp]), { handler: mathHandler });
        cudaq += `  ${valStr}${comma} # ${gp}\n`;
      });
      cudaq += "]\n\n";
    }
    if (hybrid) {
      cudaq += `tolerance = ${cloned.options?.hybridOptions?.tolerance || "0.001"}\n\n`;
    }
    if (!decompose) {
      for (const usedName of usedGates) {
        if (!cloned.basicGates[usedName] && circuit.customGates[usedName]) {
          const sub = new Proto.constructor();
          sub.load(circuit.customGates[usedName]);
          cudaq += exportToCudaQ(sub, {
            comment: "", decompose: true, versionStr: options.versionStr, providerName: "",
            backendName: false, asJupyter: false, shots: null, hybrid: null,
            encoderDecoder: false, commentOutUnknownGates: options.commentOutUnknownGates
          }, usedName, circuitReplacement, insideSubmodule);
        }
      }
    }
    if (encoderDecoder) {
      identation += "  ";
      cudaq += formatEncoderDecoderDef(encoderDecoderOptions, identation);
    }

    const kArgs = (!exportAsGateName && cloned.params?.length) ? "params: list[float]" : "";
    cudaq += `${identation}@cudaq.kernel\n${identation}def circuit(${kArgs}):\n`;
    identation += "  ";
    cudaq += `${identation}q = cudaq.qvector(${cloned.numQubits})\n`;
    if (encoderDecoder) {
      cudaq += `${identation}input_data_row = ${buildInputRowDataExpr(inputEncoding)}\n`;
      cudaq += `${identation}input_qasm = encode_input(input_data_row, input_encoding)\n`;
      cudaq += `${identation}# !!! CREATE KERNEL FROM QASM: NOT SUPPORTED YET.\n`;
    }
  }

  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      const cond = gate.options?.condition?.creg ? gate.options.condition : null;
      const gateDef = cloned.getGateDef(gate.name);
      const cqInfo = gateDef?.exportInfo?.cudaq;
      let expanded = false;

      if (cqInfo?.replacement) {
        expanded = true;
        cudaq += `\n${identation}# ${gate.name}\n`;
        const repCirc = new Proto.constructor();
        const reps = Array.isArray(cqInfo.replacement) ? cqInfo.replacement : [cqInfo.replacement];
        for (const rep of reps) {
          const repParams = { ...(rep.params || {}) };
          if (gate.options?.params) {
            for (const pk of Object.keys(gate.options.params)) {
              if (Object.hasOwn(repParams, pk)) repParams[pk] = gate.options.params[pk];
            }
          }
          repCirc.appendGate(rep.name, gate.wires, { params: repParams, condition: cond });
        }
        cudaq += adjustIndentation(
          exportToCudaQ(repCirc, {
            comment: "", decompose: false, versionStr: options.versionStr, providerName: "", backendName: "",
            asJupyter: false, shots: null, hybrid: false, encoderDecoder: false,
            commentOutUnknownGates: options.commentOutUnknownGates
          }, false, true, !!exportAsGateName || !!insideSubmodule),
          identation
        );
      } else if (cqInfo?.equivalent) {
        expanded = true;
        cudaq += `\n${identation}# ${gate.name}\n`;
        const eqCirc = new Proto.constructor();
        const eqs = Array.isArray(cqInfo.equivalent) ? cqInfo.equivalent : [cqInfo.equivalent];
        for (const eq of eqs) {
          const gateWires = eq.wires.length > 1 ? gate.wires : gate.wires[eq.wires[0]];
          const eqParams = expandEquivalentParams(gate, eq);
          eqCirc.appendGate(eq.name, gateWires, { params: eqParams, condition: cond });
        }
        cudaq += adjustIndentation(
          exportToCudaQ(eqCirc, {
            comment: "", decompose: false, versionStr: options.versionStr, providerName: "", backendName: "",
            asJupyter: false, shots: null, hybrid: false, encoderDecoder: false,
            commentOutUnknownGates: options.commentOutUnknownGates
          }, false, true, !!exportAsGateName || !!insideSubmodule),
          identation
        );
      }

      if (expanded) continue;

      if (cond) {
        cudaq += `${identation}if ${cond.creg}:\n  `;
      }
      cudaq += identation;

      if (gate.name === "measure") {
        if (stateVector && hybrid) cudaq += "# ";
        if (cloned.gotClassicalControl() && gate.options?.creg) {
          cudaq += `${gate.options.creg.name} = `;
        }
      }
      if (cloned.basicGates[gate.name] && !cqInfo && options.commentOutUnknownGates) {
        cudaq += "# ";
      }

      let gateName = gate.name;
      let controlWiresCount = 0;
      if (cqInfo?.name) {
        gateName = cqInfo.name;
        if (cqInfo.adjoint) gateName += ".adj";
        if (cqInfo.controlled) {
          gateName += ".ctrl";
          controlWiresCount = cqInfo.controlWiresCount || 1;
        }
      }

      cudaq += `${gateName}(`;
      let argCount = 0;
      const gateParams = gate.options?.params || {};
      const paramDef = gateDef?.params || [];
      for (const pName of paramDef) {
        if (argCount > 0) cudaq += ", ";
        if (gateParams[pName] !== undefined) {
          let valStr = parseAndFormatExpr(String(gateParams[pName]), { handler: mathHandler });
          if (!exportAsGateName) {
            const gIdx = cloned.params.indexOf(valStr);
            if (gIdx >= 0) valStr = `params[${gIdx}]`;
          }
          cudaq += valStr;
        }
        argCount++;
      }
      if (gateName === "cu" && !gateParams.gamma && paramDef.length) {
        cudaq += ", 0";
        argCount++;
      }

      gate.wires.forEach((w, wIdx) => {
        if (argCount > 0) cudaq += ", ";
        if (wIdx === 0 && controlWiresCount) cudaq += "[";
        cudaq += (exportAsGateName || insideSubmodule) ? `q_${w}` : `q[${w}]`;
        if (wIdx === controlWiresCount - 1 && controlWiresCount) cudaq += "]";
        argCount++;
      });

      if (gateName === "measure" && gate.options?.creg) {
        if (argCount > 0) cudaq += ", ";
        cudaq += `${gate.options.creg.name}[${gate.options.creg.bit}]`;
      }
      cudaq += ")\n";
    }
  }

  if (!circuitReplacement) {
    if (exportAsGateName) {
      cudaq += "\n";
    } else {
      cudaq += "\n";
      if (encoderDecoder) cudaq += `${identation}mz()\n\n`;
      const tailIndent = `${hybrid ? "  " : ""}${encoderDecoder ? "  " : ""}`;
      const paramArg = cloned.params?.length ? ", params" : "";
      const execBlock = stateVector
        ? `${tailIndent}state = cudaq.get_state(circuit${paramArg})\n`
        : `${tailIndent}counts = cudaq.sample(circuit${paramArg}${shots ? ", shots_count=shots" : ""})\n`;

      if (hybrid) {
        cudaq += `def objective_function(params):\n${execBlock}`;
        if (!stateVector) cudaq += `${tailIndent}counts = Counter(dict(counts.items()))\n`;
        const cf = costFunction.trim() ? costFunction : "# CALCULATE COST HERE\ncost = 0";
        cudaq += adjustIndentation(cf, tailIndent) + `\n${tailIndent}return cost\n`;
        const optimizer = cloned.options?.hybridOptions?.optimizer || "Powell";
        cudaq += `\nminimum = minimize(objective_function, params, method="${optimizer}", tol=tolerance)\n`;
        cudaq += 'print("cost:", minimum.fun, "params:", minimum.x)\n';
      } else if (encoderDecoder) {
        cudaq += execBlock;
        cudaq += `${tailIndent}output_data_row = decode_output(counts, output_decoding, unpack_values=True)\n`;
        cudaq += `${tailIndent}return output_data_row\n`;
      } else {
        cudaq += execBlock + `${tailIndent}print(counts)\n`;
      }
    }
    if (asJupyter) return formatJupyterNotebook(cudaq, { packages: packageList });
    cudaq = wrapPep723Script(cudaq, packageList);
  }
  return cudaq;
}

/**
 * QuEST C exporter.
 */
function exportToQuEST(circuit, options = {}, exportAsGateName, definedFunc = []) {
  const comment = options.comment;
  const decompose = options.decompose;
  const functions = ["unitary", "controlledUnitary"];
  const cloned = cloneDecomposedCircuit(circuit, decompose);
  let quest = formatCommentBlock(comment, "// ");

  for (let i = 0; i < circuit.numQubits; i++) {
    const row = circuit.gates[i] || [];
    for (const gate of row) {
      if (!gate || !circuit.basicGates[gate.name]) continue;
      const qi = circuit.basicGates[gate.name].exportInfo?.quest;
      if (qi && !definedFunc.includes(gate.name)) {
        if (functions.includes(qi.name) || qi.func) {
          definedFunc.push(gate.name);
        }
      }
    }
  }

  if (exportAsGateName) {
    quest += `Qureg ${exportAsGateName}(Qureg qubits`;
    for (let i = 0; i < cloned.numQubits; i++) quest += `, const int q${i}`;
    for (const p of (cloned.params || [])) quest += `, double ${p}`;
    quest += ") {\n";
  } else {
    quest += '#include <math.h>\n#include "QuEST.h"\n\n#ifndef M_PI\n#define M_PI 3.14159265\n#endif\n\n';
    const customQuEST = [];
    if (!decompose) {
      for (const usedName of cloned.usedGates()) {
        if (!cloned.basicGates[usedName] && circuit.customGates[usedName]) {
          const sub = new (Object.getPrototypeOf(circuit).constructor)();
          sub.load(circuit.customGates[usedName]);
          customQuEST.push(exportToQuEST(sub, { comment: "", decompose: false }, usedName, definedFunc));
        }
      }
    }

    for (const gateName of definedFunc) {
      const qi = circuit.basicGates[gateName]?.exportInfo?.quest;
      if (!qi) continue;
      if (qi.name === "unitary" || qi.name === "controlledUnitary") {
        const matrix = qi.matrix;
        const questParams = qi.params;
        quest += `void ${gateName}(Qureg qubits, const int ${qi.name === "controlledUnitary" ? "q1, const int q2" : "q"}`;
        if (questParams) {
          for (const qp of questParams) quest += `, double ${qp}`;
        }
        quest += ") {\n    ComplexMatrix2 u;\n";
        quest += `    u.r0c0 = (Complex) {.real=${matrix[0][0][0]}, .imag= ${matrix[0][0][1]}};\n`;
        quest += `    u.r0c1 = (Complex) {.real=${matrix[0][1][0]}, .imag= ${matrix[0][1][1]}};\n`;
        quest += `    u.r1c0 = (Complex) {.real=${matrix[1][0][0]}, .imag= ${matrix[1][0][1]}};\n`;
        quest += `    u.r1c1 = (Complex) {.real=${matrix[1][1][0]}, .imag= ${matrix[1][1][1]}};\n`;
        quest += `    ${qi.name}(qubits, ${qi.name === "controlledUnitary" ? "q1, q2" : "q"}, u);\n}\n\n`;
      } else if (qi.func) {
        quest += `${qi.func}\n\n`;
      }
    }

    for (const cq of customQuEST) quest += cq;
    quest += "int main(int argc, char *argv[]) {\n";
    quest += "    QuESTEnv env = createQuESTEnv();\n";
    quest += `    Qureg qubits = createQureg(${cloned.numQubits}, env);\n`;
    quest += `    int measured[${cloned.numQubits}];\n\n`;
  }

  quest += "\n";
  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < circuit.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      if (gate.options?.condition?.creg) {
        quest += `if(${gate.options.condition.creg}==${gate.options.condition.value}) {\n`;
      }

      const gateParams = gate.options?.params || {};
      const gateDef = circuit.basicGates[gate.name];
      if (gate.name === "measure") {
        quest += `    measured[${gate.wires[0]}] = measure(qubits, ${gate.wires[0]}`;
      } else if (gateDef) {
        const qInfo = gateDef.exportInfo.quest;
        const fnName = functions.includes(qInfo.name) ? gate.name : qInfo.name;
        quest += `    ${fnName}(qubits`;
        for (const w of gate.wires) quest += exportAsGateName ? `, q${w}` : `, ${w}`;
        if (qInfo.params) {
          if (qInfo.name === "compactUnitary") {
            quest += `, ${qInfo.params.alpha}, ${qInfo.params.beta}`;
          } else if ((qInfo.name === "phaseShift" || qInfo.name === "controlledPhaseShift") && qInfo.params.theta) {
            quest += `, ${qInfo.params.theta}`;
          }
        }
      } else {
        quest += `    qubits = ${gate.name}(qubits`;
        for (const w of gate.wires) quest += `, ${w}`;
      }

      const defObj = gateDef || circuit.customGates[gate.name];
      for (const pName of (defObj?.params || [])) {
        quest += `, ${gateParams[pName]}`;
      }
      quest += ");\n";

      if (gate.options?.condition?.creg) quest += "}\n";
    }
  }

  if (exportAsGateName) {
    quest += "\n    return qubits;\n}\n\n";
  } else {
    quest += "\n    destroyQureg(qubits, env);\n    destroyQuESTEnv(env);\n    return 0;\n}\n";
  }
  return quest;
}

/**
 * Rigetti PyQuil exporter.
 */
function exportToPyquil(circuit, options = {}, exportAsGateName) {
  const comment = options.comment;
  const decompose = options.decompose;
  const lattice = options.lattice;
  const asQVM = options.asQVM;
  const asJupyter = options.asJupyter;
  const shots = options.shots || 1024;
  const hybrid = options.hybrid !== undefined ? options.hybrid : !!circuit.options?.hybrid;

  let version = parseFloat(options.versionStr || "2.12");
  if (Number.isNaN(version)) version = 2.1;

  const packageList = [];
  const cloned = cloneDecomposedCircuit(circuit, decompose);
  const mathHandler = makePythonNumpyHandler(circuit, hybrid, true);

  const importGatesArr = [];
  const defParams = [];
  let defGates = "";
  let defRun = "";
  let defArrays = "";
  const usedGates = cloned.usedGates();
  const gotMeasurement = cloned.gotMeasurement();
  const defGateNames = [];
  const defCircNames = [];

  for (const usedName of usedGates) {
    const basicGate = cloned.basicGates[usedName];
    if (!basicGate) continue;
    const pq = basicGate.exportInfo?.pyquil;
    const ql = basicGate.exportInfo?.quil;
    if (pq?.array) {
      let paramList = "";
      if (pq.params) {
        paramList = `, [${pq.params.map((pn) => {
          const defLine = `p_${pn} = Parameter('${pn}')`;
          if (!defParams.includes(defLine)) defParams.push(defLine);
          return `p_${pn}`;
        }).join(", ")}]`;
      }
      defRun += `p.inst(${pq.name}_defgate)\n`;
      defArrays += `${pq.name}_array = np.array(${pq.array})\n`;
      defGates += `${pq.name}_defgate = DefGate('${pq.name}', ${pq.name}_array${paramList})\n`;
      defGates += `${pq.name} = ${pq.name}_defgate.get_constructor()\n`;
      defGateNames.push(pq.name);
    } else if (pq) {
      let importName = pq.name;
      if (pq.replacement) {
        const bg = cloned.basicGates[pq.replacement.name];
        importName = bg?.exportInfo?.pyquil?.name || bg?.exportInfo?.quil?.name || "";
      }
      if (importName) importGatesArr.push(importName);
    } else if (ql && !ql.defgate) {
      let importName = ql.name;
      if (ql.replacement) {
        const bg = cloned.basicGates[ql.replacement.name];
        importName = bg?.exportInfo?.pyquil?.name || bg?.exportInfo?.quil?.name || "";
      }
      if (importName) importGatesArr.push(importName);
    }
  }

  let importGates = importGatesArr.join(", ");
  const gotConditions = cloned.gotClassicalControl();
  if (gotConditions) {
    if (importGates) importGates += ", ";
    importGates += version < 2 ? "FALSE, NOT, OR, AND" : "MOVE, NOT, IOR, AND";
  }

  let importsForDefgate = "";
  if (defGates) {
    importsForDefgate = version < 2.12
      ? "from pyquil.parameters import Parameter, quil_sin, quil_cos, quil_sqrt, quil_exp, quil_cis\nfrom pyquil.quilbase import DefGate"
      : "from pyquil.quilatom import Parameter, quil_sin, quil_cos, quil_sqrt, quil_exp, quil_cis\nfrom pyquil.quilbase import DefGate";
  }

  let pyquil = formatCommentBlock(comment, "# ");
  let indent = "";
  if (exportAsGateName) {
    const args = [
      ...cloned.params,
      ...Array.from({ length: cloned.numQubits }, (_, i) => `q${i}`)
    ].join(", ");
    pyquil += `def ${exportAsGateName}${args ? `(${args})` : ""}:\n`;
    indent = "  ";
  } else {
    packageList.push("pyquil");
    pyquil += version < 2
      ? "from pyquil.api import QVMConnection\nfrom pyquil.quil import Program\n"
      : "from pyquil import Program, get_qc\n";
    if (importGates) pyquil += `from pyquil.gates import ${importGates}\n`;
    if (importsForDefgate) pyquil += `${importsForDefgate}\n`;
    pyquil += "from functools import reduce\n";
    if (hybrid) {
      pyquil += "from scipy.optimize import minimize\nfrom collections import Counter\n";
      packageList.push("scipy");
    }
    pyquil += "import numpy as np\n";
    packageList.push("numpy");

    if (shots) pyquil += `\nshots = ${shots}\n`;

    const globalParams = circuit.options?.params || {};
    if (circuit.params.length) {
      pyquil += "\n";
      for (const gp of circuit.params) {
        pyquil += `${gp} = ${parseAndFormatExpr(globalParams[gp], { handler: mathHandler })}\n`;
      }
      pyquil += "\n";
    }
    if (hybrid) {
      pyquil += `tolerance = ${circuit.options?.hybridOptions?.tolerance || "0.001"}\n\n`;
    }
    if (defGates) {
      if (defParams.length) pyquil += `\n${defParams.join("\n")}\n`;
      pyquil += `\n${defArrays}\n\n${defGates}\n`;
    }
    pyquil += "\n";

    if (!decompose) {
      for (const usedName of usedGates) {
        if (!cloned.basicGates[usedName] && circuit.customGates[usedName]) {
          const sub = new (Object.getPrototypeOf(circuit).constructor)();
          sub.load(circuit.customGates[usedName]);
          pyquil += exportToPyquil(sub, { comment: "", decompose: false, versionStr: options.versionStr }, usedName);
          defCircNames.push(usedName);
        }
      }
    }
  }

  if (hybrid) {
    indent += "  ";
    pyquil += "def objective_function(params):\n";
  }

  if (version >= 2 && !exportAsGateName) {
    pyquil += (asQVM || lattice)
      ? `${indent}p = Program('PRAGMA INITIAL_REWIRING "PARTIAL"')\n\n`
      : `${indent}p = Program()\n\n`;
    let totalBits = cloned.cregTotalBits();
    if (gotConditions) totalBits += 1;
    if (totalBits) {
      pyquil += `${indent}ro = p.declare('ro', memory_type='BIT', memory_size=${totalBits})\n\n`;
    }
  } else {
    pyquil += `${indent}p = Program()\n\n`;
  }

  if (defRun) pyquil += `${indent}${defRun}\n`;

  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      let gateDef = cloned.getGateDef(gate.name);
      if (!gateDef) {
        pyquil += `${indent}# Export to pyquil WARNING: unknown gate "${gate.name}".`;
        continue;
      }

      let gateParams = gate.options?.params || {};
      if (gateDef.exportInfo?.pyquil?.replacement) {
        const rep = gateDef.exportInfo.pyquil.replacement;
        if (rep.params) gateParams = rep.params;
        gateDef = cloned.getGateDef(rep.name);
      } else if (gateDef.exportInfo?.quil?.replacement) {
        const rep = gateDef.exportInfo.quil.replacement;
        if (rep.params) gateParams = rep.params;
        gateDef = cloned.getGateDef(rep.name);
      }
      const quilInfo = gateDef?.exportInfo?.pyquil || gateDef?.exportInfo?.quil || null;
      const isDefGate = defGateNames.includes(quilInfo ? quilInfo.name : gate.name);

      let insideControl = false;
      if (gate.options?.condition?.creg) {
        insideControl = true;
        pyquil += "\n";
        const testBit = circuit.cregTotalBits();
        const condition = gate.options.condition;
        const conditionValue = condition.value || 0;
        const cregBase = circuit.cregBase(condition.creg);
        const bitRef = (b) => (version < 2 ? String(b) : `ro[${b}]`);

        if (conditionValue === 0) {
          const cregSize = circuit.cregs[condition.creg].length;
          if (version < 2) {
            pyquil += `${indent}p.inst(FALSE(${testBit}))\n`;
            for (let b = 0; b < cregSize; b++) pyquil += `${indent}p.inst(OR(${b + cregBase}, ${testBit}))\n`;
            pyquil += `${indent}p.inst(NOT(${testBit}))\n`;
          } else {
            pyquil += `${indent}p.inst(MOVE(ro[${testBit}], 0))\n`;
            for (let b = 0; b < cregSize; b++) pyquil += `${indent}p.inst(IOR(ro[${testBit}], ro[${b + cregBase}]))\n`;
            pyquil += `${indent}p.inst(NOT(ro[${testBit}]))\n`;
          }
          pyquil += `${indent}p.if_then(${bitRef(testBit)}, Program(`;
        } else {
          const bitStr = conditionValue.toString(2).split("").reverse().map((b) => parseInt(b, 10));
          const ones = bitStr.reduce((acc, v, idx) => (v ? [...acc, idx] : acc), []);
          if (ones.length === 1) {
            pyquil += `${indent}p.if_then(${bitRef(ones[0] + cregBase)}, Program(`;
          } else {
            if (version < 2) {
              pyquil += `${indent}p.inst(FALSE(${testBit}))\n`;
              ones.forEach((bIdx, k) => {
                pyquil += `${indent}p.inst(${k === 0 ? "OR" : "AND"}(${bIdx + cregBase}, ${testBit}))\n`;
              });
            } else {
              pyquil += `${indent}p.inst(MOVE(ro[${testBit}], 0))\n`;
              ones.forEach((bIdx, k) => {
                pyquil += `${indent}p.inst(${k === 0 ? "IOR" : "AND"}(ro[${testBit}], ro[${bIdx + cregBase}]))\n`;
              });
            }
            pyquil += `${indent}p.if_then(${bitRef(testBit)}, Program(`;
          }
        }
      } else {
        pyquil += `${indent}p.inst(`;
      }

      pyquil += quilInfo ? quilInfo.name : gate.name;
      let gotOpenBrace = false;
      const paramNames = quilInfo?.params?.length ? quilInfo.params : (gateDef?.params || []);
      if (paramNames.length) {
        pyquil += "(";
        gotOpenBrace = true;
        paramNames.forEach((pn, pIdx) => {
          if (pIdx > 0) pyquil += ", ";
          if (gateParams[pn] !== undefined) {
            pyquil += parseAndFormatExpr(gateParams[pn], { handler: mathHandler });
          }
        });
        pyquil += (version < 2 || isDefGate) ? ")" : ", ";
      }

      if (gate.wires.length) {
        if (version < 2 || !gotOpenBrace || isDefGate) {
          pyquil += "(";
        }
        let argCount = 0;
        for (const w of gate.wires) {
          if (argCount > 0) pyquil += ", ";
          pyquil += exportAsGateName ? `q${w}` : String(w);
          argCount++;
        }
        if (gate.name === "measure" && gate.options?.creg) {
          const targetBit = parseInt(gate.options.creg.bit, 10) || 0;
          const globalBit = targetBit + circuit.cregBase(gate.options.creg.name);
          if (argCount > 0) pyquil += ", ";
          pyquil += version < 2 ? String(globalBit) : `ro[${globalBit}]`;
        }
        pyquil += ")";
      }

      pyquil += ")";
      if (insideControl) pyquil += ")\n";
      pyquil += "\n";
    }
  }

  if (exportAsGateName) {
    pyquil += `${indent}return p\n\n`;
  } else {
    pyquil += "\n";
    const appendHybridCost = () => {
      const cf = circuit.options?.hybridOptions?.costFunction?.python || "";
      pyquil += `\n${indent}# CALCULATE COST HERE\n`;
      pyquil += adjustIndentation(cf.trim() ? cf : "cost = 0", indent);
      pyquil += `\n${indent}return cost\n`;
    };

    if (version < 2) {
      pyquil += `${indent}qvm = QVMConnection()\n`;
      if (hybrid) appendHybridCost();
      else pyquil += `${indent}print(qvm.run(p))\n`;
    } else {
      if (shots) pyquil += `${indent}p.wrap_in_numshots_loop(shots)\n\n`;
      const latticeName = lattice || (version < 2.1 ? `${circuit.numQubits}q-generic-qvm` : `${circuit.numQubits}q-qvm`);
      pyquil += `${indent}qc = get_qc('${latticeName}'${lattice ? `, as_qvm=${asQVM ? "True" : "False"}` : ""})\n`;
      if (lattice) {
        pyquil += `${indent}ep = qc.compile(p)\n`;
        if (gotMeasurement) {
          pyquil += `${indent}results_list = qc.run(ep).readout_data.get("ro")\n`;
          pyquil += `${indent}results = list(map(lambda arr: reduce(lambda x, y: str(x) + str(y), arr[::-1], ""), results_list))\n`;
          if (hybrid) {
            pyquil += `${indent}counts = Counter(dict(zip(results,[results.count(i) for i in results])))\n`;
            appendHybridCost();
          } else {
            pyquil += `${indent}counts = dict(zip(results,[results.count(i) for i in results]))\n${indent}print(counts)\n`;
          }
        } else if (hybrid) {
          pyquil += `${indent}counts = Counter(dict(zip(results,[results.count(i) for i in results])))\n`;
          appendHybridCost();
        } else {
          pyquil += `${indent}print(qc.run(ep).readout_data.get("ro"))\n`;
        }
      } else {
        pyquil += `${indent}results_list = qc.run(p).readout_data.get("ro")\n`;
        pyquil += `${indent}results = list(map(lambda arr: reduce(lambda x, y: str(x) + str(y), arr[::-1], ""), results_list))\n`;
        if (hybrid) {
          pyquil += `${indent}counts = Counter(dict(zip(results,[results.count(i) for i in results])))\n`;
          appendHybridCost();
        } else if (gotMeasurement) {
          pyquil += `${indent}counts = dict(zip(results,[results.count(i) for i in results]))\n${indent}print(counts)\n`;
        } else {
          pyquil += `${indent}print(results)\n`;
        }
      }
    }

    if (hybrid) {
      const opt = circuit.options?.hybridOptions?.optimizer || "Powell";
      pyquil += `\nparams = np.array([${circuit.params.join(", ")}])\n\n`;
      pyquil += `minimum = minimize(objective_function, params, method="${opt}", tol=tolerance)\n`;
      pyquil += 'print("cost:", minimum.fun, "params:", minimum.x)\n';
    }
  }

  if (asJupyter) return formatJupyterNotebook(pyquil, { packages: packageList });
  return wrapPep723Script(pyquil, packageList);
}

/**
 * Atos myQLM / AQASM & PyAQASM exporter.
 */
function exportToAQASM(circuit, options = {}, isExportPyAQASM, exportAsGateName, indentDepth = 0) {
  const decompose = options.decompose;
  const asJupyter = options.asJupyter;
  const shots = options.shots || 1024;
  const hybrid = isExportPyAQASM
    ? (options.hybrid !== undefined ? options.hybrid : !!circuit.options?.hybrid)
    : false;

  const cloned = cloneDecomposedCircuit(circuit, !!decompose);
  const tempCircuit = cloneDecomposedCircuit(circuit, !!decompose);
  const globalParams = circuit.options?.params || {};
  const mathHandler = makeGlobalParamSubstHandler(circuit, globalParams, true);

  if (!isExportPyAQASM && !decompose) {
    const gatesToAdd = [];
    for (let column = tempCircuit.numCols() - 1; column >= 0; column--) {
      for (let wire = 0; wire < tempCircuit.numQubits; wire++) {
        const gate = tempCircuit.gates[wire]?.[column];
        if (gate && gate.connector === 0 && !tempCircuit.basicGates[gate.name]) {
          const decSub = tempCircuit.decomposeGateAt(column, wire);
          for (let dc = 0; dc < decSub.numCols(); dc++) {
            for (let dw = 0; dw < decSub.numQubits; dw++) {
              const sg = decSub.getGateAt(dc, dw);
              if (sg && sg.connector === 0) gatesToAdd.push(sg);
            }
          }
          for (const row of cloned.gates) {
            for (const gRem of row) {
              if (gRem && gRem.name === gate.name) cloned.removeGate(gRem.id);
            }
          }
        }
      }
    }
    for (const gAdd of gatesToAdd) {
      cloned.insertGate(gAdd.name, gAdd.column, gAdd.wires, gAdd.options);
    }
  }

  let aqasm = "";
  let depth = indentDepth || 0;
  let indent = getIndent(depth);
  const usedGates = cloned.usedGates();
  let submoduleCount = 0;
  let args = "";

  if (!isExportPyAQASM) {
    aqasm += `${indent}BEGIN\n${indent}qubits ${cloned.numQubits}\n`;
    if (cloned.cregs) {
      let cregLength = 0;
      for (const bits of Object.values(cloned.cregs)) cregLength += bits.length;
      aqasm += `${indent}cbits ${cregLength}\n`;
    }
  } else if (exportAsGateName) {
    args = [
      ...cloned.params,
      ...Array.from({ length: cloned.numQubits }, (_, i) => qubitLetter(i, cloned.numQubits))
    ].join(", ");
  } else {
    aqasm += `${indent}from qat.lang.AQASM import *\n`;
    aqasm += `${indent}from qat.qpus import get_default_qpu\n`;
    aqasm += `${indent}from collections import Counter\n`;
    if (hybrid) aqasm += `${indent}from scipy.optimize import minimize\n`;
    aqasm += `${indent}import numpy as np\n\n`;

    let unsupportedDefs = "";
    for (const usedName of usedGates) {
      const bg = cloned.basicGates[usedName];
      if (bg) {
        if (!decompose && bg.exportInfo?.aqasm?.array) {
          const ua = bg.exportInfo.aqasm;
          const gateUnitary = `${usedName}_gate`;
          const pStr = (ua.params || []).map((pn) => `${indent}p_${pn}`).join(", ");
          aqasm += `${indent}def ${gateUnitary}(${pStr}):\n${getIndent(depth + 1)}return np.array(${ua.array})\n\n`;
          const floatTypes = (ua.params || []).map(() => "float").join(", ");
          const arity = bg.matrix ? Math.round(Math.log2(bg.matrix.length)) : 1;
          unsupportedDefs += `${usedName} = AbstractGate("${usedName}", [${floatTypes}], matrix_generator=${gateUnitary}, arity=${arity})\n`;
        }
      } else if (circuit.customGates[usedName]) {
        const sub = new (Object.getPrototypeOf(circuit).constructor)();
        sub.load(circuit.customGates[usedName]);
        aqasm += exportToAQASM(sub, { comment: "", decompose: true, asJupyter: false, shots: null, hybrid: false }, isExportPyAQASM, usedName, depth);
        submoduleCount++;
      }
    }
    aqasm += unsupportedDefs + "\n";
    if (shots) aqasm += `${indent}shots = ${shots}\n\n`;
    aqasm += `${indent}program = Program()\n${indent}qubits_reg = program.qalloc(${cloned.numQubits})\n`;
    for (const [cregName, bits] of Object.entries(cloned.cregs)) {
      aqasm += `${indent}${cregName} = program.calloc(${bits.length})\n`;
    }
    aqasm += "\n";
    if (circuit.params.length) {
      for (const gp of circuit.params) {
        aqasm += `${gp} = ${parseAndFormatExpr(globalParams[gp], { handler: mathHandler })}\n`;
      }
      aqasm += "\n";
    }
    if (hybrid) {
      aqasm += `${indent}tolerance = ${circuit.options?.hybridOptions?.tolerance || "0.001"}\n\n`;
    }
  }

  if (exportAsGateName) {
    aqasm += `def ${exportAsGateName}${args ? `(${args})` : ""}:\n`;
    depth++;
    indent = getIndent(depth);
    aqasm += `${indent}circuit = QRoutine()\n`;
  } else if (hybrid) {
    aqasm += "def objective_function(params):\n";
    depth++;
    indent = getIndent(depth);
  }

  if (!exportAsGateName && submoduleCount) {
    aqasm += "\n";
    for (const usedName of usedGates) {
      if (!cloned.basicGates[usedName] && circuit.customGates[usedName]) {
        aqasm += `${indent}${usedName}(`;
      }
    }
  }

  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      const gateDef = cloned.getGateDef(gate.name);
      const gateParams = gate.options?.params || {};
      let name = "";

      if (gate.name === "measure") name = isExportPyAQASM ? "program.measure" : "MEAS";
      if (gate.name === "reset") name = isExportPyAQASM ? "program.reset" : "RESET";

      const ai = gateDef?.exportInfo?.aqasm;
      if (ai?.name) {
        let baseName = ai.name;
        if (gateDef.params?.length) {
          for (const param of gateDef.params) {
            const pVal = parseAndFormatExpr(gateParams[param], { handler: mathHandler });
            baseName = `${ai.name}${isExportPyAQASM ? `(${pVal})` : `[${pVal}]`}`;
          }
        }
        if (ai.controlled && ai.dagger) {
          name += isExportPyAQASM ? `${baseName}.dag().ctrl()` : `CTRL(DAG(${baseName}))`;
        } else if (ai.controlled) {
          name += isExportPyAQASM ? `${baseName}.ctrl()` : `CTRL(${baseName})`;
        } else if (ai.dagger) {
          name += isExportPyAQASM ? `${baseName}.dag()` : `DAG(${baseName})`;
        } else {
          name += baseName;
        }
      } else if (ai?.matrix) {
        if (!isExportPyAQASM) {
          const rows = ai.matrix.map((row) => {
            const cells = row.map((el) => {
              let expr = String(el);
              if (ai.params) {
                for (const pn of ai.params) {
                  if (expr.includes(pn) && gateParams[pn] !== undefined) {
                    expr = expr.replace(pn, gateParams[pn]);
                  }
                }
              }
              const val = evalMathString(expr, globalParams);
              const re = typeof val === "object" ? val.re : val;
              const im = typeof val === "object" ? val.im : 0;
              return `(${re}, ${im})`;
            });
            return `[${cells.join(" ")}]`;
          });
          name = `[${rows.join(" ")}]`;
        } else {
          const pVals = (gateDef.params || []).map((pn) => parseAndFormatExpr(gateParams[pn], { handler: mathHandler }));
          name += `${gate.name}(${pVals.join(", ")})`;
        }
      }

      aqasm += indent + name + (isExportPyAQASM ? "(" : " ");
      aqasm += gate.wires.map((w) => {
        if (!isExportPyAQASM) return `q[${w}]`;
        return exportAsGateName ? qubitLetter(w, cloned.numQubits) : `qubits_reg[${w}]`;
      }).join(", ");

      if (gate.options?.creg) {
        aqasm += `, ${gate.options.creg.name}[${gate.options.creg.bit}]`;
      }
      if (isExportPyAQASM) aqasm += ")";
      aqasm += "\n";
    }
  }

  if (exportAsGateName) {
    aqasm += `${indent}return circuit\n\n`;
  }
  if (!isExportPyAQASM) {
    aqasm += "END";
  } else if (!exportAsGateName) {
    aqasm += `${indent}\n`;
    aqasm += `${indent}circuit = program.to_circ()\n`;
    aqasm += `${indent}job = circuit.to_job(nbshots=shots, aggregate_data=False)\n`;
    aqasm += `${indent}qpu = get_default_qpu()\n`;
    aqasm += `${indent}job_result = qpu.submit(job)\n`;
    aqasm += `${indent}counts = Counter()\n\n`;
    aqasm += `${indent}for state in job_result:\n`;
    aqasm += `${indent}    string_state = str(state.state)\n`;
    aqasm += `${indent}    string_state = string_state[string_state.find('|') + 1: string_state.find('>')]\n`;
    aqasm += `${indent}    string_state = string_state[::-1]\n`;
    aqasm += `${indent}    counts[string_state] += 1\n\n`;

    if (hybrid) {
      const cf = circuit.options?.hybridOptions?.costFunction?.python || "";
      aqasm += `${indent}# CALCULATE COST HERE\n`;
      aqasm += adjustIndentation(cf.trim() ? cf : "cost = 0", indent);
      aqasm += `\n${indent}return cost\n`;
      const opt = circuit.options?.hybridOptions?.optimizer || "Powell";
      aqasm += `\nparams = np.array([${circuit.params.join(", ")}])\n\n`;
      aqasm += `minimum = minimize(objective_function, params, method="${opt}", tol=tolerance)\n`;
      aqasm += 'print("cost:", minimum.fun, "params:", minimum.x)\n';
    } else {
      aqasm += `${indent}print(counts)`;
    }
  }

  if (asJupyter && isExportPyAQASM) {
    return formatJupyterNotebook(aqasm);
  }
  return aqasm;
}

/**
 * Google Cirq exporter.
 */
function exportToCirq(circuit, options = {}, exportAsGateName) {
  const comment = options.comment;
  const decompose = options.decompose;
  const asJupyter = options.asJupyter;
  const shots = options.shots !== undefined ? options.shots : 1024;
  const exportTfq = options.exportTfq;
  const platform = exportTfq ? "TFQ" : "cirq";

  let version = parseFloat(options.versionStr || "0.7");
  if (Number.isNaN(version)) version = 0.7;

  const packageList = [];
  const cloned = cloneDecomposedCircuit(circuit, decompose);
  let cirq = formatCommentBlock(comment, "# ");
  const mathHandler = makePythonNumpyHandler(circuit, false, false);
  let indent = "";

  if (exportAsGateName) {
    const args = [
      ...cloned.params,
      ...Array.from({ length: cloned.numQubits }, (_, i) => qubitLetter(i, cloned.numQubits))
    ].join(", ");
    cirq += `def ${exportAsGateName}${args ? `(${args})` : ""}:\n    return [\n`;
    indent = "        ";
  } else {
    if (exportTfq) {
      cirq += "import tensorflow_quantum as tfq\n";
      packageList.push("tensorflow", "tensorflow-quantum");
    }
    cirq += "import cirq\nimport numpy as np\nfrom functools import reduce\n\n";
    packageList.push("cirq", "numpy");

    const globalParams = circuit.options?.params || {};
    if (circuit.params.length) {
      for (const gp of circuit.params) {
        cirq += `${gp} = ${parseAndFormatExpr(globalParams[gp], { handler: mathHandler })}\n`;
      }
      cirq += "\n";
    }

    const usedGates = cloned.usedGates();
    if (!decompose) {
      for (const usedName of usedGates) {
        if (!cloned.basicGates[usedName] && circuit.customGates[usedName]) {
          const sub = new (Object.getPrototypeOf(circuit).constructor)();
          sub.load(circuit.customGates[usedName]);
          cirq += exportToCirq(sub, { comment: "", decompose: true, versionStr: options.versionStr }, usedName);
        }
      }
    }

    let defGates = "";
    for (const usedName of usedGates) {
      const bg = cloned.basicGates[usedName];
      if (!bg?.exportInfo?.cirq) continue;
      let ci = bg.exportInfo.cirq;
      let isReplaced = false;
      if (ci.replacement) {
        ci = cloned.getGateDef(ci.replacement.name)?.exportInfo?.cirq;
        isReplaced = true;
      }
      if (ci?.array && !exportTfq) {
        const defName = isReplaced ? ci.name : usedName;
        if (!defGates.includes(defName)) {
          const pArgs = (ci.params || []).map((pn) => `p_${pn}`).join(", ");
          defGates += `def ${defName}(${pArgs}):\n`;
          if (bg.matrix?.length) {
            if (version < 0.7) {
              if (bg.matrix.length === 2) defGates += `    return cirq.SingleQubitMatrixGate(np.array(${ci.array}))\n`;
              else if (bg.matrix.length === 4) defGates += `    return cirq.TwoQubitMatrixGate(np.array(${ci.array}))\n`;
              else defGates += `    # Export to ${platform} WARNING: Cannot define ${bg.matrix.length} x ${bg.matrix.length} matrix gate\n`;
            } else {
              defGates += `    return cirq.MatrixGate(np.array(${ci.array}))\n`;
            }
          }
          defGates += "\n";
        }
      }
    }
    cirq += defGates;

    cirq += exportTfq
      ? `q = cirq.GridQubit.rect(1, ${cloned.numQubits})\n\n`
      : `q = [cirq.NamedQubit('q' + str(i)) for i in range(${cloned.numQubits})]\n\n`;
    cirq += version < 0.7 ? "circuit = cirq.Circuit.from_ops(\n" : "circuit = cirq.Circuit(\n";
    indent = "    ";
  }

  const numCols = cloned.numCols();
  let gateCounter = 0;
  let multishotKeys = "";
  let noTfqSupport = false;

  for (let column = 0; column < numCols; column++) {
    for (let wire = 0; wire < circuit.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      if (gateCounter > 0) {
        cirq += ",";
        if (exportTfq && noTfqSupport) {
          cirq += `${indent}# Export to TFQ WARNING: Gate not yet supported by Tensorflow Quantum`;
        }
        cirq += "\n";
      }

      let gateDef = cloned.getGateDef(gate.name);
      let gateParams = gate.options?.params || {};
      let cirqInfo = null;
      let isControlledGate = false;
      const isBasicGate = !!cloned.basicGates[gate.name];

      if (!gateDef) {
        cirq += `${indent}# Export to ${platform} WARNING: unknown gate "${gate.name}".`;
        continue;
      }

      if (gateDef.exportInfo?.cirq) {
        noTfqSupport = !!gateDef.exportInfo.cirq.notTfqSupported;
        if (gateDef.exportInfo.cirq.replacement) {
          const rep = gateDef.exportInfo.cirq.replacement;
          if (rep.params) gateParams = rep.params;
          isControlledGate = rep.type === "controlled";
          noTfqSupport = !!rep.notTfqSupported;
          gateDef = cloned.getGateDef(rep.name);
        }
        cirqInfo = gateDef?.exportInfo?.cirq || null;
      }

      gateCounter++;
      if (gate.options?.condition?.creg) {
        cirq += `${indent}# Export to ${platform} WARNING: classical control not implemented yet.\n`;
      }

      const paramDef = gate.name === "yy" ? [] : (gateDef?.params || []);
      let paramString = "";
      if (paramDef.length) {
        const vals = paramDef.map((pn) => {
          let expr = gateParams[pn];
          if (expr === undefined && gate.options?.params) {
            const firstKey = Object.keys(gate.options.params)[0];
            expr = gate.options.params[firstKey];
          }
          return expr !== undefined ? parseAndFormatExpr(expr, { handler: mathHandler }) : "";
        });
        paramString = `(${vals.join(", ")}${isBasicGate ? ")" : ", "}`;
      }

      if (cirqInfo) {
        const addBraces = cirqInfo.name.includes("**");
        const targetName = (exportTfq && cirqInfo.tfqReplacement?.name) ? `cirq.${cirqInfo.tfqReplacement.name}` : `${cirqInfo.array ? "" : "cirq."}${cirqInfo.name}`;
        cirq += indent + (addBraces ? `(${targetName})` : targetName);
      } else {
        cirq += `${indent}${gate.name}`;
      }

      cirq += paramString;
      if (isControlledGate) cirq += ".controlled().on(";
      else if (isBasicGate) cirq += "(";

      let argCount = 0;
      for (const w of gate.wires) {
        if (argCount > 0) cirq += ", ";
        cirq += exportAsGateName ? qubitLetter(w, cloned.numQubits) : `q[${w}]`;
        argCount++;
      }

      if (gate.name === "measure" && gate.options?.creg) {
        if (argCount > 0) cirq += ", key=";
        const keyToken = `'${gate.options.creg.name}${gate.options.creg.bit}'`;
        cirq += keyToken;
        multishotKeys += (column === numCols - 1 && wire === circuit.numQubits - 1) ? keyToken : `${keyToken}, `;
      }
      cirq += ")";
    }
  }

  if (exportTfq && noTfqSupport) {
    cirq += `${indent}# Export to TFQ WARNING: Gate not yet supported by Tensorflow Quantu`;
  }

  if (!exportAsGateName) {
    cirq += "\n)\n\n";
    if (!exportTfq) {
      cirq += `simulator = cirq.Simulator()\nresult = simulator.run(circuit, repetitions=${shots})\n`;
      cirq += `result_dict = dict(result.multi_measurement_histogram(keys=[${multishotKeys}]))\n`;
      cirq += "keys = list(map(lambda arr: reduce(lambda x, y: str(x) + str(y), arr[::-1]), result_dict.keys()))\n";
      cirq += "counts = dict(zip(keys,[value for value in result_dict.values()]))\nprint(counts)";
    }
    if (asJupyter) return formatJupyterNotebook(cirq, { packages: packageList });
    cirq = wrapPep723Script(cirq, packageList);
  } else {
    cirq += "\n    ]\n\n";
  }
  return cirq;
}

/**
 * TensorFlow Quantum exporter.
 */
function exportToTFQ(circuit, options = {}, exportAsGateName) {
  const shots = options.shots !== undefined ? options.shots : 1024;
  let tfq = exportToCirq(circuit, {
    comment: options.comment,
    decompose: options.decompose,
    versionStr: options.versionStr,
    asJupyter: false,
    shots,
    exportTfq: true
  }, exportAsGateName);

  tfq += `results_list = tfq.layers.Sample()(circuit, repetitions=${shots}).to_list()[0]\n`;
  tfq += "results = list(map(lambda arr: reduce(lambda x, y: str(x) + str(y), arr[::-1]), results_list))\n";
  tfq += "counts = dict(zip(results,[results.count(i) for i in results]))\nprint(counts)";

  if (options.asJupyter) return formatJupyterNotebook(tfq);
  return tfq;
}

/**
 * Microsoft Q# exporter.
 */
function exportToQSharp(circuit, options = {}, exportAsGateName) {
  const decompose = options.decompose;
  const asJupyter = options.asJupyter;
  const operationName = options.circuitName || "Circuit";
  let indentDepth = options.indentDepth || 0;

  const mathToStringHandler = (node) => {
    if (node.isSymbolNode && node.name === "pi") return "PI()";
    if (node.isConstantNode && Number.isInteger(node.value)) return node.value.toFixed(1);
    return undefined;
  };

  const cloned = cloneDecomposedCircuit(circuit, decompose);
  let qsharp = "";
  let indent = getIndent(indentDepth);

  if (!exportAsGateName) {
    if (!asJupyter) {
      qsharp += "namespace Quantum {\n";
      indentDepth++;
      indent = getIndent(indentDepth);
    }
    qsharp += `${indent}open Microsoft.Quantum.Intrinsic;\n`;
    qsharp += `${indent}open Microsoft.Quantum.Canon;\n`;
    qsharp += `${indent}open Microsoft.Quantum.Math;\n`;
    qsharp += `${indent}open Microsoft.Quantum.Convert;\n\n`;
    qsharp += `${indent}function SetBitValue(reg: Int, bit: Int, value: Bool): Int {\n`;
    qsharp += `${indent}    if(value) {\n${indent}        return reg ||| (1 <<< bit);\n${indent}    } else {\n${indent}        return reg &&& ~~~(1 <<< bit);\n${indent}    }\n${indent}}\n${indent}\n`;
  }

  if (exportAsGateName) {
    const args = [
      ...cloned.params,
      ...Array.from({ length: cloned.numQubits }, (_, i) => `${qubitLetter(i, cloned.numQubits)}: Qubit`)
    ].join(", ");
    qsharp += `${indent}operation ${exportAsGateName}${args ? `(${args})` : ""}`;
  } else {
    if (!decompose) {
      for (const usedName of cloned.usedGates()) {
        if (!cloned.basicGates[usedName] && circuit.customGates[usedName]) {
          const sub = new (Object.getPrototypeOf(circuit).constructor)();
          sub.load(circuit.customGates[usedName]);
          qsharp += exportToQSharp(sub, {
            comment: "", decompose: true, versionStr: options.versionStr,
            asJupyter: false, circuitName: null, indentDepth
          }, exportAsGateName);
        }
      }
    }
    qsharp += `${indent}operation ${operationName}()`;
  }

  indentDepth++;
  indent = getIndent(indentDepth);

  const cregNames = Object.keys(cloned.cregs);
  if (cregNames.length) {
    qsharp += ` : (${cregNames.map(() => "Int").join(", ")})`;
  } else {
    qsharp += " : Unit";
  }
  qsharp += " {\n";

  for (const cregName of cregNames) {
    qsharp += `${indent}mutable ${cregName} = 0;\n`;
  }

  const qregName = "qubits";
  if (!exportAsGateName) {
    qsharp += `${indent}using(${qregName} = Qubit[${cloned.numQubits}]) {\n`;
    indentDepth++;
    indent = getIndent(indentDepth);
  }

  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      let gateDef = cloned.getGateDef(gate.name);
      if (!gateDef) continue;

      let gateParams = gate.options?.params || {};
      if (gateDef.exportInfo?.qsharp?.replacement) {
        const rep = gateDef.exportInfo.qsharp.replacement;
        if (rep.params) gateParams = rep.params;
        gateDef = cloned.getGateDef(rep.name);
      }
      const qsharpInfo = gateDef?.exportInfo?.qsharp || null;
      const isControlledGate = !!(gateDef?.drawingInfo?.root && gate.name !== "cx" && gate.name !== "ccx");

      const paramString = (gateDef.params || [])
        .filter((pn) => gateParams[pn] !== undefined)
        .map((pn) => parseAndFormatExpr(gateParams[pn], { handler: mathToStringHandler }))
        .join(", ");

      if (gate.name === "measure") {
        if (gate.options?.creg) {
          const targetQ = exportAsGateName ? qubitLetter(gate.wires[0], cloned.numQubits) : `${qregName}[${gate.wires[0]}]`;
          qsharp += `${indent}set ${gate.options.creg.name} = SetBitValue(${gate.options.creg.name}, ${gate.options.creg.bit}, ResultAsBool(M(${targetQ})));\n`;
        } else {
          qsharp += `${indent}// Export to qsharp WARNING: missing destination register\n`;
        }
      } else {
        qsharp += indent;
        const cond = gate.options?.condition?.creg ? gate.options.condition : null;
        if (cond) {
          qsharp += `if(${cond.creg} == ${cond.value}) {\n`;
          indentDepth++;
          indent = getIndent(indentDepth);
          qsharp += indent;
        }
        qsharp += `${qsharpInfo ? qsharpInfo.name : gate.name}(`;
        let wireIdx = 0;
        if (isControlledGate) {
          qsharp += `[${exportAsGateName ? qubitLetter(gate.wires[0], cloned.numQubits) : `${qregName}[${gate.wires[0]}]`}], (`;
          wireIdx = 1;
        }
        if (paramString) qsharp += `${paramString}, `;
        qsharp += gate.wires.slice(wireIdx).map((w) => (exportAsGateName ? qubitLetter(w, cloned.numQubits) : `${qregName}[${w}]`)).join(", ");
        if (isControlledGate) qsharp += ")";
        qsharp += ");\n";
        if (cond) {
          indentDepth--;
          indent = getIndent(indentDepth);
          qsharp += `${indent}}\n`;
        }
      }
    }
  }

  if (!exportAsGateName) {
    qsharp += `${indent}ResetAll(${qregName});\n`;
    indentDepth--;
    indent = getIndent(indentDepth);
    qsharp += `${indent}}\n`;
  }
  if (cregNames.length) {
    qsharp += `${indent}return (${cregNames.join(", ")});\n`;
  }
  indentDepth--;
  indent = getIndent(indentDepth);
  qsharp += `${indent}}\n`;
  if (!exportAsGateName && !asJupyter) qsharp += "}\n";
  else if (exportAsGateName) qsharp += "\n";

  if (asJupyter) {
    return formatJupyterNotebook(qsharp, {
      displayName: "Q#",
      language: "qsharp",
      kernelName: "iqsharp",
      languageInfo: { name: "" },
      extraTailCells: [`%simulate ${operationName}`]
    });
  }
  return qsharp;
}

/**
 * AWS Braket Python exporter.
 */
function exportToBraket(circuit, options = {}, exportAsGateName) {
  const decompose = options.decompose;
  const asJupyter = options.asJupyter;
  const shots = options.shots || 1024;
  const hybrid = options.hybrid !== undefined ? options.hybrid : !!circuit.options?.hybrid;
  let indentDepth = options.indentDepth || 0;

  const cloned = cloneDecomposedCircuit(circuit, decompose);
  const mathHandler = makePythonNumpyHandler(circuit, hybrid, true);
  let braket = "";
  let indent = getIndent(indentDepth);
  const usedGates = cloned.usedGates();

  let args = "";
  if (exportAsGateName) {
    args = [
      ...Array.from({ length: cloned.numQubits }, (_, i) => qubitLetter(i, cloned.numQubits)),
      ...cloned.params
    ].join(", ");
  } else {
    braket += `${indent}import numpy as np\n${indent}from braket.devices import LocalSimulator\n${indent}from braket.circuits import Circuit\n${indent}from collections import Counter\n`;
    if (hybrid) braket += `${indent}from scipy.optimize import minimize\n`;
    braket += "\n";
    if (shots) braket += `${indent}shots = ${shots}\n\n`;

    const globalParams = circuit.options?.params || {};
    if (circuit.params.length) {
      for (const gp of circuit.params) {
        braket += `${gp} = ${parseAndFormatExpr(globalParams[gp], { handler: mathHandler })}\n`;
      }
      braket += "\n";
    }
    if (hybrid) {
      braket += `${indent}tolerance = ${circuit.options?.hybridOptions?.tolerance || "0.001"}\n\n`;
    }
  }

  let submoduleCount = 0;
  for (const usedName of usedGates) {
    const bg = cloned.basicGates[usedName];
    if (bg) {
      const bi = bg.exportInfo?.braket;
      if (!decompose && bi?.array) {
        if (bi.name === "unitary") {
          const pArgs = (bi.params || []).map((pn) => `${indent}p_${pn}`).join(", ");
          braket += `${indent}def ${usedName}_unitary(${pArgs}):\n`;
          braket += `${getIndent(indentDepth + 1)}return np.array(${bi.array});\n\n`;
        }
      }
    } else if (circuit.customGates[usedName]) {
      const sub = new (Object.getPrototypeOf(circuit).constructor)();
      sub.load(circuit.customGates[usedName]);
      braket += exportToBraket(sub, {
        comment: "", decompose: true, versionStr: options.versionStr,
        asJupyter: false, shots: null, hybrid: false, encoderDecoder: false, indentDepth
      }, usedName);
      submoduleCount++;
    }
  }

  if (exportAsGateName) {
    braket += `def ${exportAsGateName}${args ? `(${args})` : ""}:\n`;
    indentDepth++;
    indent = getIndent(indentDepth);
  } else if (hybrid) {
    braket += "def objective_function(params):\n";
    indentDepth++;
    indent = getIndent(indentDepth);
  }

  braket += `${indent}circuit = Circuit()\n`;
  if (!exportAsGateName && submoduleCount) {
    braket += "\n";
    for (const usedName of usedGates) {
      if (!cloned.basicGates[usedName] && circuit.customGates[usedName]) {
        braket += `${indent}circuit.register_subroutine(${usedName})\n`;
      }
    }
    braket += "\n";
  }

  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      const gateDef = cloned.getGateDef(gate.name);
      const bi = gateDef?.exportInfo?.braket || null;
      if (!bi && !cloned.customGates[gate.name]) {
        braket += `${indent}# Unsupported gate "${gate.name}".\n`;
        continue;
      }

      let gateParams = gate.options?.params || {};
      let paramDef = gateDef?.params || [];
      let gateName = gate.name;
      let isUnitary = false;
      if (bi) {
        if (bi.params) {
          if (Array.isArray(bi.params)) {
            paramDef = bi.params;
          } else {
            gateParams = bi.params;
            paramDef = Object.keys(gateParams);
          }
        }
        if (bi.name === "unitary") isUnitary = true;
        else gateName = bi.name;
      }

      const paramString = paramDef
        .filter((pn) => gateParams[pn] !== undefined)
        .map((pn) => parseAndFormatExpr(gateParams[pn], { handler: mathHandler }))
        .join(", ");

      const wireList = gate.wires.map((w) => (exportAsGateName ? qubitLetter(w, cloned.numQubits) : String(w))).join(", ");
      if (isUnitary) {
        braket += `${indent}circuit.unitary(matrix=${gateName}_unitary(${paramString}), targets=[${wireList}])\n`;
      } else {
        braket += `${indent}circuit.${gateName}(${wireList}${paramString ? `, ${paramString}` : ""})\n`;
      }
    }
  }

  if (exportAsGateName) braket += `${indent}return circuit`;
  braket += "\n\n";

  if (!exportAsGateName) {
    braket += `${indent}local_sim = LocalSimulator()\n`;
    braket += `${indent}result = local_sim.run(circuit, shots=shots).result()\n`;
    braket += `${indent}counts = Counter({ "".join(reversed(k)): v for k, v in result.measurement_counts.items() })\n\n`;
    if (hybrid) {
      const cf = circuit.options?.hybridOptions?.costFunction?.python || "";
      braket += `${indent}# CALCULATE COST HERE\n`;
      braket += adjustIndentation(cf.trim() ? cf : "cost = 0", indent);
      braket += `\n${indent}return cost\n`;
      const opt = circuit.options?.hybridOptions?.optimizer || "Powell";
      braket += `\nparams = np.array([${circuit.params.join(", ")}])\n\n`;
      braket += `minimum = minimize(objective_function, params, method="${opt}", tol=tolerance)\n`;
      braket += 'print("cost:", minimum.fun, "params:", minimum.x)\n';
    } else {
      braket += `${indent}print(counts)`;
    }
  }

  if (asJupyter) return formatJupyterNotebook(braket);
  return braket;
}

exports.exportToQASM = exportToQASM;
exports.exportToQuil = exportToQuil;
exports.exportJavaScript = exportJavaScript;
exports.exportToQiskit = exportToQiskit;
exports.exportToCudaQ = exportToCudaQ;
exports.exportToQuEST = exportToQuEST;
exports.exportToPyquil = exportToPyquil;
exports.exportToAQASM = exportToAQASM;
exports.exportToCirq = exportToCirq;
exports.exportToTFQ = exportToTFQ;
exports.exportToQSharp = exportToQSharp;
exports.exportToBraket = exportToBraket;

},
"parsers/raw-serializer.js": function(exports, __req) {
/**
 * Serialization, raw import/export ("toaster"), and OpenQASM/Quil round-trip exporters
 * for QuantumCircuit API compatibility.
 */

const { evalMathString } = __req("math/safe-expr.js");
const { getRawGateMatrix2D } = __req("ir/gate-definitions.js");
const { UnsupportedOperationError, ValidationError } = __req("errors.js");

function failRaw(errorCallback, msg, isUnsupported = false) {
  if (errorCallback) {
    errorCallback([{ msg, line: 0, col: 0 }]);
    return;
  }
  if (isUnsupported) throw new UnsupportedOperationError(msg);
  throw new ValidationError(msg);
}

function importRaw(circuit, data, errorCallback) {
  const numQubits = data ? (data.qubits || 0) : 0;
  circuit.init(numQubits);

  if (!data) {
    if (errorCallback) errorCallback([]);
    return;
  }

  if (Array.isArray(data.cregs)) {
    for (let i = 0; i < data.cregs.length; i++) {
      const creg = data.cregs[i];
      if (!creg || !creg.name) {
        failRaw(errorCallback, `Classical register ${i} doesn't have a "name".`);
        return;
      }
      circuit.createCreg(creg.name, creg.len || 0);
    }
  }

  if (Array.isArray(data.program)) {
    for (let i = 0; i < data.program.length; i++) {
      const gate = data.program[i];
      if (!gate || !gate.name) {
        failRaw(errorCallback, `Gate ${i} doesn't have a "name". Name is optional and this is OK for QubitToaster but we cannot import gate from matrix. Not implemented yet.`, true);
        return;
      }
      const basicGate = circuit.basicGates[gate.name];
      if (!basicGate) {
        failRaw(errorCallback, `Unknown gate "${gate.name}". Name is optional and this is OK for QubitToaster but we cannot import gate from matrix. We can import only gates by name from set of known gates.`, true);
        return;
      }

      const wires = JSON.parse(JSON.stringify(gate.wires || []));
      const options = JSON.parse(JSON.stringify(gate.options || {}));
      const basicGateQubits = basicGate.qubits || (basicGate.matrix && basicGate.matrix.length ? Math.round(Math.log2(basicGate.matrix.length)) : 1);
      if (wires.length !== basicGateQubits) {
        failRaw(errorCallback, `Gate "${gate.name}" has ${wires.length} wires but should have ${basicGateQubits} wires.`);
        return;
      }

      if (basicGate.params && basicGate.params.length) {
        if (!options.params) {
          failRaw(errorCallback, `Missing parameters for gate "${gate.name}". Expecting ${basicGate.params.length} parameters.`);
          return;
        }
        for (const paramName of basicGate.params) {
          if (options.params[paramName] === undefined) {
            failRaw(errorCallback, `Missing parameter "${paramName}" for gate "${gate.name}".`);
            return;
          }
        }
      }

      circuit.appendGate(gate.name, wires, options);
    }
  }

  if (errorCallback) errorCallback([]);
}

function exportRaw(circuit) {
  const globalParams = {};
  if (circuit.options && circuit.options.params) {
    for (const [k, v] of Object.entries(circuit.options.params)) {
      globalParams[k] = evalMathString(v);
    }
  }

  const Proto = Object.getPrototypeOf(circuit);
  const decomposed = new Proto.constructor();
  decomposed.load(circuit.save(true));

  const numCols = decomposed.numCols();
  const sequence = [];
  for (let col = 0; col < numCols; col++) {
    for (let wire = 0; wire < decomposed.numQubits; wire++) {
      const gate = decomposed.getGateAt(col, wire);
      if (!gate || gate.connector !== 0) continue;
      const gt = decomposed.basicGates[gate.name];
      if (!gt) {
        throw new UnsupportedOperationError(`Unknown gate "${gate.name}".`);
      }

      const rawGate = gt.matrix && gt.matrix.length ? getRawGateMatrix2D(gate.name, gt, gate.options, globalParams) : [];
      const rawMatrix = (rawGate || []).map((row) => row.map((cell) => {
        if (typeof cell === "number") return cell;
        return { type: "complex", re: cell.re, im: cell.im };
      }));

      const options = gate.options ? JSON.parse(JSON.stringify(gate.options)) : {};
      if (options.params) {
        for (const pName of Object.keys(options.params)) {
          options.params[pName] = evalMathString(options.params[pName], globalParams);
        }
      }

      sequence.push({
        name: gate.name,
        matrix: rawMatrix,
        wires: gate.wires,
        options
      });
    }
  }

  const cregs = Object.entries(decomposed.cregs).map(([name, arr]) => ({
    name,
    len: arr.length || 0
  }));

  return {
    qubits: decomposed.numQubits,
    cregs,
    program: sequence
  };
}

const { exportToQASM, exportToQuil } = __req("exporters/code-exporters.js");

exports.exportToQASM = exportToQASM;
exports.exportToQuil = exportToQuil;

exports.importRaw = importRaw;
exports.exportRaw = exportRaw;

},
"exporters/gate-metadata.js": function(exports, __req) {
/**
 * Gate drawing and target-framework export metadata (`drawingInfo`, `exportInfo`,
 * numControlQubits, numTargetQubits, description) for all 55 built-in gates.
 * Applied at wrapper construction so core numerical engine files remain untouched.
 */

const GATE_COMPAT_METADATA = {
  "id": {
    "description": "Single qubit identity gate",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "ID"
    },
    "exportInfo": {
      "quil": {
        "name": "I"
      },
      "cirq": {
        "name": "I",
        "notTfqSupported": true
      },
      "quest": {
        "name": "compactUnitary",
        "params": {
          "alpha": "(Complex) { .real = 1, .imag = 0 }",
          "beta": "(Complex) {.real = 0, .imag = 0}"
        }
      },
      "qsharp": {
        "name": "I"
      },
      "qiskit": {
        "name": "id"
      },
      "braket": {
        "name": "i"
      },
      "aqasm": {
        "name": "I"
      },
      "cudaq": {
        "name": "i",
        "matrix": "[[1, 0], [0, 1]]"
      },
      "quirk": {
        "name": "…",
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "x": {
    "description": "Pauli X (PI rotation over X-axis) aka \"NOT\" gate",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "X"
    },
    "exportInfo": {
      "quil": {
        "name": "X"
      },
      "cirq": {
        "name": "X"
      },
      "quest": {
        "name": "pauliX"
      },
      "qsharp": {
        "name": "X"
      },
      "quirk": {
        "name": "X",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "x"
      },
      "aqasm": {
        "name": "X"
      },
      "ionq": {
        "names": [
          "x",
          "not"
        ]
      },
      "cudaq": {
        "name": "x"
      }
    }
  },
  "y": {
    "description": "Pauli Y (PI rotation over Y-axis)",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "Y"
    },
    "exportInfo": {
      "quil": {
        "name": "Y"
      },
      "cirq": {
        "name": "Y"
      },
      "quest": {
        "name": "pauliY"
      },
      "qsharp": {
        "name": "Y"
      },
      "quirk": {
        "name": "Y",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "y"
      },
      "aqasm": {
        "name": "Y"
      },
      "ionq": {
        "name": "y"
      },
      "cudaq": {
        "name": "y"
      }
    }
  },
  "z": {
    "description": "Pauli Z (PI rotation over Z-axis)",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "Z"
    },
    "exportInfo": {
      "quil": {
        "name": "Z"
      },
      "cirq": {
        "name": "Z"
      },
      "quest": {
        "name": "pauliZ"
      },
      "qsharp": {
        "name": "Z"
      },
      "quirk": {
        "name": "Z",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "z"
      },
      "aqasm": {
        "name": "Z"
      },
      "ionq": {
        "name": "z"
      },
      "cudaq": {
        "name": "z"
      }
    }
  },
  "h": {
    "description": "Hadamard gate",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "H"
    },
    "exportInfo": {
      "quil": {
        "name": "H"
      },
      "cirq": {
        "name": "H"
      },
      "quest": {
        "name": "hadamard"
      },
      "qsharp": {
        "name": "H"
      },
      "quirk": {
        "name": "H",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "h"
      },
      "aqasm": {
        "name": "H"
      },
      "ionq": {
        "name": "h"
      },
      "cudaq": {
        "name": "h"
      }
    }
  },
  "srn": {
    "description": "Square root of NOT",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "&#x221A;X"
    },
    "exportInfo": {
      "quil": {
        "name": "srn",
        "defgate": "DEFGATE srn:\n    0.5+0.5i, 0.5-0.5i\n    0.5-0.5i, 0.5+0.5i"
      },
      "pyquil": {
        "name": "srn",
        "array": "[[0.5+0.5j, 0.5-0.5j], [0.5-0.5j, 0.5+0.5j]]"
      },
      "cirq": {
        "name": "X**(1/2)"
      },
      "quest": {
        "name": "unitary",
        "matrix": [
          [
            [
              "0.5",
              "0.5"
            ],
            [
              "0.5",
              "-0.5"
            ]
          ],
          [
            [
              "0.5",
              "-0.5"
            ],
            [
              "0.5",
              "0.5"
            ]
          ]
        ]
      },
      "qasm": {
        "equivalent": [
          {
            "name": "h",
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "h",
            "wires": [
              0
            ]
          }
        ]
      },
      "qiskit": {
        "name": "sx"
      },
      "braket": {
        "name": "v"
      },
      "aqasm": {
        "matrix": [
          [
            "0.5+0.5i",
            "0.5-0.5i"
          ],
          [
            "0.5-0.5i",
            "0.5+0.5i"
          ]
        ],
        "array": "[[0.5+0.5j, 0.5-0.5j], [0.5-0.5j, 0.5+0.5j]]"
      },
      "ionq": {
        "name": "v"
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "h",
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "h",
            "wires": [
              0
            ]
          }
        ]
      },
      "quirk": {
        "name": "X^½",
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "srndg": {
    "description": "Inverse square root of NOT",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "&#x221A;X&#8224;"
    },
    "exportInfo": {
      "quil": {
        "name": "srndg",
        "defgate": "DEFGATE srndg:\n    0.5-0.5i, 0.5+0.5i\n    0.5+0.5i, 0.5-0.5i"
      },
      "pyquil": {
        "name": "srndg",
        "array": "[[0.5-0.5j, 0.5+0.5j], [0.5+0.5j, 0.5-0.5j]]"
      },
      "cirq": {
        "name": "X**(-1/2)"
      },
      "quest": {
        "name": "unitary",
        "matrix": [
          [
            [
              "0.5",
              "-0.5"
            ],
            [
              "0.5",
              "0.5"
            ]
          ],
          [
            [
              "0.5",
              "0.5"
            ],
            [
              "0.5",
              "-0.5"
            ]
          ]
        ]
      },
      "qasm": {
        "equivalent": [
          {
            "name": "h",
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "-pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "h",
            "wires": [
              0
            ]
          }
        ]
      },
      "qiskit": {
        "name": "sxdg"
      },
      "braket": {
        "name": "vi"
      },
      "aqasm": {
        "matrix": [
          [
            "0.5-0.5i",
            "0.5+0.5i"
          ],
          [
            "0.5+0.5i",
            "0.5-0.5i"
          ]
        ],
        "array": "[[0.5-0.5j, 0.5+0.5j], [0.5+0.5j, 0.5-0.5j]]"
      },
      "ionq": {
        "name": "vi"
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "h",
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "-pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "h",
            "wires": [
              0
            ]
          }
        ]
      },
      "quirk": {
        "name": "X^-½",
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "r2": {
    "description": "PI/2 rotation over Z-axis aka \"Phase PI/2\"",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "Z&#x1D6D1;/2"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "s"
        }
      },
      "cirq": {
        "replacement": {
          "name": "s"
        }
      },
      "quest": {
        "name": "sGate"
      },
      "qsharp": {
        "replacement": {
          "name": "s"
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "s",
            "params": {}
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "s",
            "params": {}
          }
        ]
      },
      "quirk": {
        "name": "Z^½",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "s"
      },
      "aqasm": {
        "name": "S"
      },
      "cudaq": {
        "name": "s"
      }
    }
  },
  "r4": {
    "description": "PI/4 rotation over Z-axis aka \"Phase PI/4\"",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "Z&#x1D6D1;/4"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "t"
        }
      },
      "cirq": {
        "replacement": {
          "name": "t"
        }
      },
      "quest": {
        "name": "tGate"
      },
      "qsharp": {
        "replacement": {
          "name": "t"
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "t",
            "params": {}
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "t",
            "params": {}
          }
        ]
      },
      "quirk": {
        "name": "Z^¼",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "t"
      },
      "aqasm": {
        "name": "T"
      },
      "cudaq": {
        "name": "t"
      }
    }
  },
  "r8": {
    "description": "PI/8 rotation over Z-axis aka \"Phase PI/8\"",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "Z&#x1D6D1;/8"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "pi/8"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "pi/8"
          }
        }
      },
      "quest": {
        "name": "phaseShift",
        "params": {
          "theta": "M_PI/8"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "pi/8"
          }
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "u1",
            "params": {
              "lambda": "pi/8"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "u1",
            "params": {
              "lambda": "pi/8"
            }
          }
        ]
      },
      "quirk": {
        "name": "Z^⅛",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "phaseshift",
        "params": {
          "theta": "pi/8"
        }
      },
      "aqasm": {
        "matrix": [
          [
            1,
            0
          ],
          [
            0,
            "exp(i * pi / 8)"
          ]
        ],
        "array": "[[1,0],[0,np.exp(1j * np.pi / 8)]]"
      },
      "cudaq": {
        "replacement": [
          {
            "name": "u3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "pi/8"
            }
          }
        ]
      }
    }
  },
  "rx": {
    "description": "Rotation around the X-axis by given angle",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "RX"
    },
    "exportInfo": {
      "quil": {
        "name": "RX",
        "params": [
          "theta"
        ]
      },
      "cirq": {
        "name": "rx",
        "params": [
          "theta"
        ]
      },
      "quest": {
        "name": "rotateX",
        "params": [
          "theta"
        ]
      },
      "qsharp": {
        "name": "Rx",
        "params": [
          "theta"
        ]
      },
      "braket": {
        "name": "rx",
        "params": [
          "theta"
        ]
      },
      "aqasm": {
        "name": "RX"
      },
      "ionq": {
        "name": "rx",
        "paramsKey": "rotation"
      },
      "cudaq": {
        "name": "rx"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "ry": {
    "description": "Rotation around the Y-axis by given angle",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "RY"
    },
    "exportInfo": {
      "quil": {
        "name": "RY",
        "params": [
          "theta"
        ]
      },
      "cirq": {
        "name": "ry",
        "params": [
          "theta"
        ]
      },
      "quest": {
        "name": "rotateY",
        "params": [
          "theta"
        ]
      },
      "qsharp": {
        "name": "Ry",
        "params": [
          "theta"
        ]
      },
      "braket": {
        "name": "ry",
        "params": [
          "theta"
        ]
      },
      "aqasm": {
        "name": "RY"
      },
      "ionq": {
        "name": "ry",
        "paramsKey": "rotation"
      },
      "cudaq": {
        "name": "ry"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "rz": {
    "description": "Rotation around the Z-axis by given angle",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "RZ"
    },
    "exportInfo": {
      "quil": {
        "name": "RZ",
        "params": [
          "phi"
        ]
      },
      "cirq": {
        "name": "rz",
        "params": [
          "theta"
        ]
      },
      "quest": {
        "name": "rZ",
        "func": "TODO"
      },
      "qsharp": {
        "name": "Rz",
        "params": [
          "theta"
        ]
      },
      "braket": {
        "name": "rz",
        "params": [
          "phi"
        ]
      },
      "aqasm": {
        "name": "RZ"
      },
      "ionq": {
        "name": "rz",
        "paramsKey": "rotation"
      },
      "cudaq": {
        "name": "rz"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "u1": {
    "description": "Single-qubit rotation about the Z axis",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "U1"
    },
    "exportInfo": {
      "quil": {
        "name": "PHASE",
        "params": [
          "lambda"
        ]
      },
      "cirq": {
        "name": "u1",
        "params": [
          "lambda"
        ],
        "array": "[[1, 0], [0, np.exp(1j*p_lambda)]]",
        "notTfqSupported": true
      },
      "quest": {
        "name": "phaseShift",
        "params": [
          "lambda"
        ]
      },
      "braket": {
        "name": "phaseshift",
        "params": [
          "lambda"
        ]
      },
      "qiskit": {
        "name": "p"
      },
      "aqasm": {
        "name": "PH"
      },
      "cudaq": {
        "replacement": [
          {
            "name": "u3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "lambda"
            }
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "u2": {
    "description": "Single-qubit rotation about the X+Z axis",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "U2"
    },
    "exportInfo": {
      "quil": {
        "name": "u2",
        "params": [
          "phi",
          "lambda"
        ],
        "defgate": "DEFGATE u2(%phi, %lambda):\n    1/SQRT(2), -1*EXP(i*%lambda)*1/SQRT(2)\n    EXP(i*%phi)*1/SQRT(2), EXP(i*%lambda + i*%phi)*1/SQRT(2)"
      },
      "pyquil": {
        "name": "u2",
        "params": [
          "phi",
          "lambda"
        ],
        "array": "[[1/quil_sqrt(2),-quil_exp(1j*p_lambda)*1/quil_sqrt(2)],[quil_exp(1j*p_phi)*1/quil_sqrt(2),quil_exp(1j*p_lambda+1j*p_phi)*1/quil_sqrt(2)]]"
      },
      "cirq": {
        "name": "u2",
        "params": [
          "phi",
          "lambda"
        ],
        "array": "[[1/np.sqrt(2), -np.exp(1j*p_lambda)*1/np.sqrt(2)], [np.exp(1j*p_phi)*1/np.sqrt(2), np.exp(1j*p_lambda+1j*p_phi)*1/np.sqrt(2)]]",
        "notTfqSupported": true
      },
      "quest": {
        "name": "unitary",
        "params": [
          "phi",
          "lambda"
        ],
        "matrix": [
          [
            [
              "1/sqrt(2)",
              "0"
            ],
            [
              "-cos(lambda)/sqrt(2)",
              "-sin(lambda)/sqrt(2)"
            ]
          ],
          [
            [
              "cos(phi)/sqrt(2)",
              "sin(phi)/sqrt(2)"
            ],
            [
              "cos(lambda+phi)/sqrt(2)",
              "sin(lambda+phi)/sqrt(2)"
            ]
          ]
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "phi",
          "lambda"
        ],
        "array": "[[1/np.sqrt(2), -np.exp(1j*p_lambda)*1/np.sqrt(2)], [np.exp(1j*p_phi)*1/np.sqrt(2), np.exp(1j*p_lambda+1j*p_phi)*1/np.sqrt(2)]]"
      },
      "aqasm": {
        "matrix": [
          [
            "1 / sqrt(2)",
            "-exp(i * lambda) * 1 / sqrt(2)"
          ],
          [
            "exp(i * phi) * 1 / sqrt(2)",
            "exp(i * lambda + i * phi) * 1 / sqrt(2)"
          ]
        ],
        "array": "[[1/np.sqrt(2), -np.exp(1j*p_lambda)*1/np.sqrt(2)], [np.exp(1j*p_phi)*1/np.sqrt(2), np.exp(1j*p_lambda+1j*p_phi)*1/np.sqrt(2)]]",
        "params": [
          "phi",
          "lambda"
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "phi",
              "lambda": "lambda"
            }
          }
        ]
      },
      "cudaq": {
        "replacement": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "phi",
              "lambda": "lambda"
            }
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "u3": {
    "description": "Generic single-qubit rotation gate with 3 Euler angles",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "U3"
    },
    "exportInfo": {
      "quil": {
        "name": "u3",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "defgate": "DEFGATE u3(%theta, %phi, %lambda):\n    COS(%theta/2), -1*EXP(i*%lambda)*SIN(%theta/2)\n    EXP(i*%phi)*SIN(%theta/2), EXP(i*%lambda + i*%phi)*COS(%theta/2)"
      },
      "pyquil": {
        "name": "u3",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "array": "[[quil_cos(p_theta/2),-quil_exp(1j*p_lambda)*quil_sin(p_theta/2)],[quil_exp(1j*p_phi)*quil_sin(p_theta/2),quil_exp(1j*p_lambda+1j*p_phi)*quil_cos(p_theta/2)]]"
      },
      "cirq": {
        "name": "u3",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "array": "[[np.cos(p_theta/2), -np.exp(1j*p_lambda)*np.sin(p_theta/2)], [np.exp(1j*p_phi)*np.sin(p_theta/2), np.exp(1j*p_lambda+1j*p_phi)*np.cos(p_theta/2)]]",
        "notTfqSupported": true
      },
      "quest": {
        "name": "unitary",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "matrix": [
          [
            [
              "cos(theta/2)",
              "0"
            ],
            [
              "-cos(lambda)*sin(theta/2)",
              "-sin(lambda)*sin(theta/2)"
            ]
          ],
          [
            [
              "cos(phi)*sin(theta/2)",
              "sin(phi)*sin(theta/2)"
            ],
            [
              "cos(lambda+phi)*cos(theta/2)",
              "sin(lambda+phi)*cos(theta/2)"
            ]
          ]
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "array": "[[np.cos(p_theta/2), -np.exp(1j*p_lambda)*np.sin(p_theta/2)], [np.exp(1j*p_phi)*np.sin(p_theta/2), np.exp(1j*p_lambda+1j*p_phi)*np.cos(p_theta/2)]]"
      },
      "qiskit": {
        "name": "u"
      },
      "aqasm": {
        "matrix": [
          [
            "cos(theta/2)",
            "-exp(i * lambda) * sin(theta / 2)"
          ],
          [
            "exp(i * phi) * sin(theta / 2)",
            "exp(i * lambda + i * phi) * cos(theta / 2)"
          ]
        ],
        "array": "[[np.cos(p_theta/2), -np.exp(1j*p_lambda)*np.sin(p_theta/2)], [np.exp(1j*p_phi)*np.sin(p_theta/2), np.exp(1j*p_lambda+1j*p_phi)*np.cos(p_theta/2)]]",
        "params": [
          "theta",
          "phi",
          "lambda"
        ]
      },
      "cudaq": {
        "name": "u3"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "s": {
    "description": "PI/2 rotation over Z-axis (synonym for `r2`)",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "S"
    },
    "exportInfo": {
      "quil": {
        "name": "S"
      },
      "cirq": {
        "name": "S"
      },
      "quest": {
        "name": "sGate"
      },
      "qsharp": {
        "name": "S"
      },
      "quirk": {
        "name": "Z^½",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "s"
      },
      "aqasm": {
        "name": "S"
      },
      "ionq": {
        "name": "s"
      },
      "cudaq": {
        "name": "s"
      }
    }
  },
  "t": {
    "description": "PI/4 rotation over Z-axis (synonym for `r4`)",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "T"
    },
    "exportInfo": {
      "quil": {
        "name": "T"
      },
      "cirq": {
        "name": "T"
      },
      "quest": {
        "name": "tGate"
      },
      "qsharp": {
        "name": "T"
      },
      "quirk": {
        "name": "Z^¼",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "t"
      },
      "aqasm": {
        "name": "T"
      },
      "ionq": {
        "name": "t"
      },
      "cudaq": {
        "name": "t"
      }
    }
  },
  "sdg": {
    "description": "(-PI/2) rotation over Z-axis",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "S&#8224;"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "-pi/2"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "-pi/2"
          }
        }
      },
      "quest": {
        "name": "phaseShift",
        "params": {
          "theta": "-M_PI/2"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "-pi/2"
          }
        }
      },
      "quirk": {
        "name": "Z^-½",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "si"
      },
      "aqasm": {
        "name": "S",
        "dagger": true
      },
      "ionq": {
        "name": "si"
      },
      "cudaq": {
        "name": "sdg"
      }
    }
  },
  "tdg": {
    "description": "(-PI/4) rotation over Z-axis",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "T&#8224;"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "-pi/4"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "-pi/4"
          }
        }
      },
      "quest": {
        "name": "phaseShift",
        "params": {
          "theta": "-M_PI/4"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "u1",
          "params": {
            "lambda": "-pi/4"
          }
        }
      },
      "quirk": {
        "name": "Z^-¼",
        "controlQubits": 0,
        "targetQubits": 1
      },
      "braket": {
        "name": "ti"
      },
      "aqasm": {
        "name": "T",
        "dagger": true
      },
      "ionq": {
        "name": "ti"
      },
      "cudaq": {
        "name": "tdg"
      }
    }
  },
  "gpi": {
    "description": "GPi gate",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "GPi"
    },
    "exportInfo": {
      "quil": {
        "name": "gpi",
        "params": [
          "phi"
        ],
        "defgate": "DEFGATE gpi(%phi):\n    0, EXP(-i * %phi)\n    EXP(i * %phi), 0"
      },
      "pyquil": {
        "name": "gpi",
        "params": [
          "phi"
        ],
        "array": "[ [0, quil_exp(-1j*p_phi)], [quil_exp(1j*p_phi), 0] ]"
      },
      "cirq": {
        "name": "gpi"
      },
      "quest": {
        "name": "gpi",
        "func": "TODO"
      },
      "qasm": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi",
              "phi": "phi",
              "lambda": "pi-phi"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "qiskit": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi",
              "phi": "phi",
              "lambda": "pi-phi"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "phi"
        ],
        "array": "[ [0, np.exp(-1j*p_phi)], [np.exp(1j*p_phi), 0] ]"
      },
      "aqasm": {
        "matrix": [
          [
            0,
            "exp(-i*phi)"
          ],
          [
            "exp(i*phi)",
            0
          ]
        ],
        "array": "[ [0, np.exp(-1j*p_phi)], [np.exp(1j*p_phi), 0] ]",
        "params": [
          "phi"
        ]
      },
      "ionq": {
        "name": "gpi",
        "paramsKey": "phase"
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi",
              "phi": "phi",
              "lambda": "pi-phi"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "gpi2": {
    "description": "GPi2 gate",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "GPi2"
    },
    "exportInfo": {
      "quil": {
        "name": "gpi2",
        "params": [
          "phi"
        ],
        "defgate": "DEFGATE gpi2(%phi):\n    1/SQRT(2), (-i*EXP(-i * %phi)) / SQRT(2)\n    (-i*EXP(i * %phi)) / SQRT(2), 1/SQRT(2)"
      },
      "pyquil": {
        "name": "gpi2",
        "params": [
          "phi"
        ],
        "array": "[ [1/quil_sqrt(2), (-1j*quil_exp(-1j*p_phi))/quil_sqrt(2)], [(-1j*quil_exp(1j*p_phi))/quil_sqrt(2), 1/quil_sqrt(2)] ]"
      },
      "cirq": {
        "name": "gpi2"
      },
      "quest": {
        "name": "gpi2",
        "func": "TODO"
      },
      "qasm": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "phi-(pi/2)",
              "lambda": "(pi/2)-phi"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "qiskit": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "phi-(pi/2)",
              "lambda": "(pi/2)-phi"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "phi"
        ],
        "array": "[ [1/np.sqrt(2), (-1j*np.exp(-1j*p_phi))/np.sqrt(2)], [(-1j*np.exp(1j*p_phi))/np.sqrt(2), 1/np.sqrt(2)] ]"
      },
      "aqasm": {
        "matrix": [
          [
            "1/sqrt(2)",
            "(-i*exp(-i*phi))/sqrt(2)"
          ],
          [
            "(-i*exp(i*phi))/sqrt(2)",
            "1/sqrt(2)"
          ]
        ],
        "array": "[ [1/np.sqrt(2), (-1j*np.exp(-1j*p_phi))/np.sqrt(2)], [(-1j*np.exp(1j*p_phi))/np.sqrt(2), 1/np.sqrt(2)] ]",
        "params": [
          "phi"
        ]
      },
      "ionq": {
        "name": "gpi2",
        "paramsKey": "phase"
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "phi-(pi/2)",
              "lambda": "(pi/2)-phi"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "vz": {
    "description": "VirtualZ gate",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "VrtZ"
    },
    "exportInfo": {
      "quil": {
        "name": "vz",
        "params": [
          "theta"
        ],
        "defgate": "DEFGATE vz(%theta):\n    EXP(-i * %theta/2), 0\n    0, EXP(-i * %theta/2)"
      },
      "pyquil": {
        "name": "vz",
        "params": [
          "theta"
        ],
        "array": "[ [quil_exp(-1j*p_theta/2), 0], [0, quil_exp(1j*p_theta/2)] ]"
      },
      "cirq": {
        "name": "vz"
      },
      "quest": {
        "name": "vz",
        "func": "TODO"
      },
      "qasm": {
        "equivalent": [
          {
            "name": "rz",
            "params": {
              "phi": "theta"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "qiskit": {
        "equivalent": [
          {
            "name": "rz",
            "params": {
              "phi": "theta"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "theta"
        ],
        "array": "[ [np.exp(-1j*p_theta/2), 0], [0, np.exp(1j*p_theta/2)] ]"
      },
      "aqasm": {
        "matrix": [
          [
            "exp(-i*theta/2)",
            0
          ],
          [
            0,
            "exp(i*theta/2)"
          ]
        ],
        "array": "[ [np.exp(-1j*p_theta/2), 0], [0, np.exp(1j*p_theta/2)] ]",
        "params": [
          "theta"
        ]
      },
      "ionq": {
        "name": "vz",
        "paramsKey": "phase"
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "rz",
            "params": {
              "phi": "theta"
            },
            "wires": [
              0
            ]
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "cx": {
    "description": "Controlled NOT (CNOT) gate",
    "drawingInfo": {
      "connectors": [
        "dot",
        "not"
      ],
      "label": "X",
      "root": "x"
    },
    "exportInfo": {
      "quil": {
        "name": "CNOT"
      },
      "cirq": {
        "name": "CNOT"
      },
      "quest": {
        "name": "controlledNot"
      },
      "qsharp": {
        "name": "CNOT"
      },
      "quirk": {
        "name": "X",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "cnot"
      },
      "aqasm": {
        "name": "CNOT"
      },
      "ionq": {
        "name": "cnot"
      },
      "cudaq": {
        "name": "cx"
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "cy": {
    "description": "Controlled Y gate (controlled rotation over Y-axis by PI)",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "Y",
      "root": "y"
    },
    "exportInfo": {
      "quest": {
        "name": "controlledPauliY"
      },
      "cirq": {
        "replacement": {
          "name": "y",
          "type": "controlled",
          "notTfqSupported": true
        }
      },
      "quil": {
        "name": "cy",
        "defgate": "DEFGATE cy:\n    1, 0, 0, 0\n    0, 1, 0, 0\n    0, 0, 0, -i\n    0, 0, i, 0"
      },
      "pyquil": {
        "name": "cy",
        "array": "[[1,0,0,0],[0,1,0,0],[0,0,0,-1j],[0,0,1j,0]]"
      },
      "qsharp": {
        "name": "Controlled Y"
      },
      "quirk": {
        "name": "Y",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "cy"
      },
      "aqasm": {
        "name": "Y",
        "controlled": true
      },
      "cudaq": {
        "name": "cy"
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "cz": {
    "description": "Controlled Z gate (controlled rotation over Z-axis by PI)",
    "drawingInfo": {
      "connectors": [
        "dot",
        "dot"
      ],
      "label": "Z",
      "root": "z"
    },
    "exportInfo": {
      "quil": {
        "name": "CZ"
      },
      "cirq": {
        "name": "CZ"
      },
      "quest": {
        "name": "controlledPhaseFlip"
      },
      "qsharp": {
        "name": "Controlled Z"
      },
      "quirk": {
        "name": "Z",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "cz"
      },
      "aqasm": {
        "name": "CSIGN"
      },
      "cudaq": {
        "name": "cz"
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "ch": {
    "description": "Controlled Hadamard gate",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "H",
      "root": "h"
    },
    "exportInfo": {
      "quest": {
        "name": "controlledUnitary",
        "matrix": [
          [
            [
              "1/sqrt(2)",
              "0"
            ],
            [
              "1/sqrt(2)",
              "0"
            ]
          ],
          [
            [
              "1/sqrt(2)",
              "0"
            ],
            [
              "-1/sqrt(2)",
              "0"
            ]
          ]
        ]
      },
      "cirq": {
        "replacement": {
          "name": "h",
          "type": "controlled",
          "notTfqSupported": true
        }
      },
      "quil": {
        "name": "ch",
        "defgate": "DEFGATE ch:\n    1, 0, 0, 0\n    0, 1, 0, 0\n    0, 0, 0.7071067811865475, 0.7071067811865475\n    0, 0, 0.7071067811865475, -0.7071067811865475"
      },
      "pyquil": {
        "name": "ch",
        "array": "[[1,0,0,0],[0,1,0,0],[0,0,1/np.sqrt(2),1/np.sqrt(2)],[0,0,1/np.sqrt(2),-1/np.sqrt(2)]]"
      },
      "qsharp": {
        "name": "Controlled H"
      },
      "quirk": {
        "name": "H",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0],[0,1,0,0],[0,0,1/np.sqrt(2),1/np.sqrt(2)],[0,0,1/np.sqrt(2),-1/np.sqrt(2)]]"
      },
      "aqasm": {
        "name": "H",
        "controlled": true
      },
      "cudaq": {
        "name": "ch"
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "csrn": {
    "description": "Controlled square root of NOT",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "&#x221A;X",
      "root": "srn"
    },
    "exportInfo": {
      "quest": {
        "name": "controlledUnitary",
        "matrix": [
          [
            [
              "-1/sqrt(2)",
              "0"
            ],
            [
              "-1/sqrt(2)",
              "0"
            ]
          ],
          [
            [
              "-1/sqrt(2)",
              "0"
            ],
            [
              "1/sqrt(2)",
              "0"
            ]
          ]
        ]
      },
      "cirq": {
        "replacement": {
          "name": "srn",
          "type": "controlled",
          "notTfqSupported": true
        }
      },
      "quil": {
        "name": "csrn",
        "defgate": "DEFGATE csrn:\n    1, 0, 0, 0\n    0, 1, 0, 0\n    0, 0, 0.5+0.5i, 0.5-0.5i\n    0, 0, 0.5-0.5i, 0.5+0.5i"
      },
      "qasm": {
        "name": "csx"
      },
      "qiskit": {
        "name": "csx"
      },
      "pyquil": {
        "name": "csrn",
        "array": "[[1,0,0,0],[0,1,0,0],[0,0,0.5+0.5j,0.5-0.5j],[0,0,0.5-0.5j,0.5+0.5j]]"
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0],[0,1,0,0],[0,0,0.5+0.5j,0.5-0.5j],[0,0,0.5-0.5j,0.5+0.5j]]"
      },
      "aqasm": {
        "matrix": [
          [
            1,
            0,
            0,
            0
          ],
          [
            0,
            1,
            0,
            0
          ],
          [
            0,
            0,
            "0.5+0.5i",
            "0.5-0.5i"
          ],
          [
            0,
            0,
            "0.5-0.5i",
            "0.5+0.5i"
          ]
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0,0,0.5+0.5j,0.5-0.5j],[0,0,0.5-0.5j,0.5+0.5j]]"
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "h",
            "wires": [
              1
            ]
          },
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/2"
            },
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "h",
            "wires": [
              1
            ]
          }
        ]
      },
      "quirk": {
        "name": "X^½",
        "controlQubits": 1,
        "targetQubits": 1
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "swap": {
    "description": "Swaps the state of two qubits.",
    "drawingInfo": {
      "connectors": [
        "x",
        "x"
      ],
      "label": "SWP"
    },
    "exportInfo": {
      "quil": {
        "name": "SWAP"
      },
      "cirq": {
        "name": "SWAP"
      },
      "quest": {
        "name": "swap",
        "func": "void swap(Qureg qubits, const int q1, const int q2) {\n    controlledNot(qubits, q1, q2);\n    controlledNot(qubits, q2, q1);\n    controlledNot(qubits, q1, q2);\n}"
      },
      "qsharp": {
        "name": "SWAP"
      },
      "quirk": {
        "name": "Swap",
        "controlQubits": 0,
        "targetQubits": 2
      },
      "braket": {
        "name": "swap"
      },
      "aqasm": {
        "name": "SWAP"
      },
      "ionq": {
        "name": "swap"
      },
      "cudaq": {
        "name": "swap"
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "srswap": {
    "description": "Square root of swap",
    "drawingInfo": {
      "connectors": [
        "box",
        "box"
      ],
      "label": "&#x221A;SWP"
    },
    "exportInfo": {
      "quil": {
        "name": "srswap",
        "defgate": "DEFGATE srswap:\n    1, 0, 0, 0\n    0, 0.5+0.5i, 0.5-0.5i, 0\n    0, 0.5-0.5i, 0.5+0.5i, 0\n    0, 0, 0, 1"
      },
      "cirq": {
        "name": "SWAP**(1/2)"
      },
      "pyquil": {
        "name": "srswap",
        "array": "[[1,0,0,0],[0,0.5 * (1 + 1j),0.5 * (1 - 1j),0],[0,0.5 * (1 - 1j),0.5 * (1 + 1j),0],[0,0,0,1]]"
      },
      "quest": {
        "name": "srswap",
        "func": "void srswap(Qureg qubits, const int q1, const int q2) {\n    controlledNot(qubits, q2, q1);\n    rotateY(qubits, q2, M_PI/2);\n    rotateZ(qubits, q2, M_PI/16);\n    controlledNot(qubits, q1, q2);\n    rotateZ(qubits, q1, M_PI/8);\n    rotateZ(qubits, q2, -M_PI/8);\n    controlledNot(qubits, q1, q2);\n    rotateZ(qubits, q2, M_PI/16);\n    rotateY(qubits, q2, -M_PI/2);\n    controlledNot(qubits, q2, q1);\n}"
      },
      "qasm": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi/2",
              "lambda": "-1*pi"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "pi"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/4",
              "phi": "-1*pi/2",
              "lambda": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "7*pi/4"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/4",
              "phi": "-1*pi",
              "lambda": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi",
              "lambda": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "-3*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi/2",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "qiskit": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi/2",
              "lambda": "-1*pi"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "pi"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/4",
              "phi": "-1*pi/2",
              "lambda": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "7*pi/4"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/4",
              "phi": "-1*pi",
              "lambda": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi",
              "lambda": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "-3*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi/2",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0],[0,0.5 * (1 + 1j),0.5 * (1 - 1j),0],[0,0.5 * (1 - 1j),0.5 * (1 + 1j),0],[0,0,0,1]]"
      },
      "aqasm": {
        "name": "SQRTSWAP"
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi/2",
              "lambda": "-1*pi"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "pi"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/4",
              "phi": "-1*pi/2",
              "lambda": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "7*pi/4"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/4",
              "phi": "-1*pi",
              "lambda": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi",
              "lambda": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "-3*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "pi/2",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "iswap": {
    "description": "Swaps the state of two qubits, applying a -i phase to q1 when it is in the 1 state and a -i phase to q2 when it is in the 0 state",
    "drawingInfo": {
      "connectors": [
        "box",
        "box"
      ],
      "label": "iSWP"
    },
    "exportInfo": {
      "quil": {
        "name": "ISWAP"
      },
      "cirq": {
        "name": "ISWAP"
      },
      "quest": {
        "name": "iSWAP",
        "func": "TODO"
      },
      "qasm": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "-1*pi"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "pi"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "3*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "3*pi/2",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "0"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi",
              "phi": "pi/4",
              "lambda": "-1*pi/4"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "qiskit": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "-1*pi"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "pi"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "3*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "3*pi/2",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "0"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi",
              "phi": "pi/4",
              "lambda": "-1*pi/4"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "braket": {
        "name": "iswap"
      },
      "aqasm": {
        "name": "ISWAP"
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "-1*pi"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "-1*pi/2",
              "lambda": "pi"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "3*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "3*pi/2",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi/2",
              "phi": "0",
              "lambda": "0"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "pi",
              "phi": "pi/4",
              "lambda": "-1*pi/4"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "xx": {
    "description": "XX gate",
    "drawingInfo": {
      "connectors": [
        "box",
        "box"
      ],
      "label": "XX"
    },
    "exportInfo": {
      "quil": {
        "name": "xx",
        "params": [
          "theta"
        ],
        "defgate": "DEFGATE xx(%theta):\n    COS(%theta/2), 0, 0, -i*SIN(%theta/2)\n    0, COS(%theta/2), -i*SIN(%theta/2), 0\n    0, -i*SIN(%theta/2), COS(%theta/2), 0\n    -i*SIN(%theta/2), 0, 0, COS(%theta/2)"
      },
      "pyquil": {
        "name": "xx",
        "params": [
          "theta"
        ],
        "array": "[ [quil_cos(p_theta/2), 0, 0, -1j*quil_sin(p_theta/2)], [0, quil_cos(p_theta/2), -1j*quil_sin(p_theta/2), 0], [0, -1j*quil_sin(p_theta/2), quil_cos(p_theta/2), 0], [-1j*quil_sin(p_theta/2), 0, 0, quil_cos(p_theta/2)] ]"
      },
      "cirq": {
        "name": "xx"
      },
      "quest": {
        "name": "xx",
        "func": "TODO"
      },
      "qasm": {
        "name": "rxx"
      },
      "qiskit": {
        "name": "rxx"
      },
      "braket": {
        "name": "unitary",
        "params": [
          "theta"
        ],
        "array": "[[np.cos(p_theta/2), 0, 0, -1j*np.sin(p_theta/2)], [0, np.cos(p_theta/2), -1j*np.sin(p_theta/2), 0], [0, -1j*np.sin(p_theta/2), np.cos(p_theta/2), 0], [-1j*np.sin(p_theta/2), 0, 0, np.cos(p_theta/2)] ]"
      },
      "aqasm": {
        "matrix": [
          [
            "cos(theta/2)",
            0,
            0,
            "-i*sin(theta/2)"
          ],
          [
            0,
            "cos(theta/2)",
            "-i*sin(theta/2)",
            0
          ],
          [
            0,
            "-i*sin(theta/2)",
            "cos(theta/2)",
            0
          ],
          [
            "-i*sin(theta/2)",
            0,
            0,
            "cos(theta/2)"
          ]
        ],
        "array": "[[np.cos(p_theta/2), 0, 0, -1j*np.sin(p_theta/2)], [0, np.cos(p_theta/2), -1j*np.sin(p_theta/2), 0], [0, -1j*np.sin(p_theta/2), np.cos(p_theta/2), 0], [-1j*np.sin(p_theta/2), 0, 0, np.cos(p_theta/2)] ]",
        "params": [
          "theta"
        ]
      },
      "ionq": {
        "name": "xx",
        "paramsKey": "phase"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "yy": {
    "description": "YY gate",
    "drawingInfo": {
      "connectors": [
        "box",
        "box"
      ],
      "label": "YY"
    },
    "exportInfo": {
      "quil": {
        "name": "yy",
        "params": [
          "theta"
        ],
        "defgate": "DEFGATE yy(%theta):\n    COS(%theta/2), 0, 0, i*SIN(%theta/2)\n    0, COS(%theta/2), -i*SIN(%theta/2), 0\n    0, -i*SIN(%theta/2), COS(%theta/2), 0\n    i*SIN(%theta/2), 0, 0, COS(%theta/2)"
      },
      "cirq": {
        "name": "YY"
      },
      "pyquil": {
        "name": "yy",
        "params": [
          "theta"
        ],
        "array": "[ [quil_cos(p_theta/2), 0, 0, 1j*quil_sin(p_theta/2)], [0, quil_cos(p_theta/2), -1j*quil_sin(p_theta/2), 0], [0, -1j*quil_sin(p_theta/2), quil_cos(p_theta/2), 0], [1j*quil_sin(p_theta/2), 0, 0, quil_cos(p_theta/2)] ]"
      },
      "quest": {
        "name": "yy",
        "func": "TODO"
      },
      "braket": {
        "name": "yy",
        "params": [
          "theta"
        ]
      },
      "aqasm": {
        "matrix": [
          [
            "cos(theta/2)",
            0,
            0,
            "i*sin(theta/2)"
          ],
          [
            0,
            "cos(theta/2)",
            "-i*sin(theta/2)",
            0
          ],
          [
            0,
            "-i*sin(theta/2)",
            "cos(theta/2)",
            0
          ],
          [
            "i*sin(theta/2)",
            0,
            0,
            "cos(theta/2)"
          ]
        ],
        "array": "[[np.cos(p_theta/2), 0, 0, 1j*np.sin(p_theta/2)], [0, np.cos(p_theta/2), -1j*np.sin(p_theta/2), 0], [0, -1j*np.sin(p_theta/2), np.cos(p_theta/2), 0], [1j*np.sin(p_theta/2), 0, 0, np.cos(p_theta/2)] ]",
        "params": [
          "theta"
        ]
      },
      "qasm": {
        "name": "ryy"
      },
      "qiskit": {
        "name": "ryy"
      },
      "ionq": {
        "name": "yy",
        "paramsKey": "phase"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "zz": {
    "description": "Parametric 2-qubit rotation about ZZ",
    "drawingInfo": {
      "connectors": [
        "box",
        "box"
      ],
      "label": "ZZ"
    },
    "exportInfo": {
      "quil": {
        "name": "zz",
        "params": [
          "theta"
        ],
        "defgate": "DEFGATE zz(%theta):\n    EXP(-i * %theta / 2), 0, 0, 0\n    0, EXP(i * %theta / 2), 0, 0\n    0, 0, EXP(i * %theta / 2), 0\n    0, 0, 0, EXP(-i * %theta / 2)"
      },
      "pyquil": {
        "name": "zz",
        "params": [
          "theta"
        ],
        "array": "[ [quil_exp(-1j * p_theta / 2), 0, 0, 0], [0, quil_exp(1j * p_theta / 2), 0, 0], [0, 0, quil_exp(1j * p_theta / 2), 0], [0, 0, 0, quil_exp(-1j * p_theta / 2)] ]"
      },
      "quest": {
        "name": "zz",
        "func": "TODO"
      },
      "qasm": {
        "name": "rzz"
      },
      "qiskit": {
        "name": "rzz"
      },
      "ionq": {
        "name": "zz",
        "paramsKey": "phase"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "xy": {
    "description": "XY gate",
    "drawingInfo": {
      "connectors": [
        "box",
        "box"
      ],
      "label": "XY"
    },
    "exportInfo": {
      "quil": {
        "name": "XY",
        "params": [
          "phi"
        ]
      },
      "qasm": {
        "equivalent": [
          {
            "name": "rz",
            "params": {
              "phi": "3*pi/4"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-3*pi/4"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cz",
            "wires": [
              1,
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "phi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "phi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cz",
            "wires": [
              1,
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "pi/4"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "3*pi/4"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "qiskit": {
        "equivalent": [
          {
            "name": "rz",
            "params": {
              "phi": "3*pi/4"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-3*pi/4"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cz",
            "wires": [
              1,
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "phi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "phi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cz",
            "wires": [
              1,
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "pi/4"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "3*pi/4"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "cirq": {
        "name": "xy",
        "params": [
          "phi"
        ],
        "array": "[[1, 0, 0, 0], [0, np.cos(p_phi/2), 1j*np.sin(p_phi/2), 0], [0, 1j*np.sin(p_phi/2), np.cos(p_phi/2), 0], [0, 0, 0, 1]]",
        "notTfqSupported": true
      },
      "quest": {
        "name": "xy",
        "func": "TODO"
      },
      "braket": {
        "name": "xy",
        "params": [
          "phi"
        ]
      },
      "aqasm": {
        "matrix": [
          [
            1,
            0,
            0,
            0
          ],
          [
            0,
            "cos(phi / 2)",
            "i * sin(phi / 2)",
            0
          ],
          [
            0,
            "i * sin(phi / 2)",
            "cos(phi / 2)",
            0
          ],
          [
            0,
            0,
            0,
            1
          ]
        ],
        "array": "[[1, 0, 0, 0], [0, np.cos(p_phi/2), 1j*np.sin(p_phi/2), 0], [0, 1j*np.sin(p_phi/2), np.cos(p_phi/2), 0], [0, 0, 0, 1]]",
        "params": [
          "phi"
        ]
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "rz",
            "params": {
              "phi": "3*pi/4"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-3*pi/4"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cz",
            "wires": [
              1,
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "phi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "phi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cz",
            "wires": [
              1,
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "pi/2"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "pi/4"
            },
            "wires": [
              0
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rx",
            "params": {
              "theta": "-1*pi/2"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "rz",
            "params": {
              "phi": "3*pi/4"
            },
            "wires": [
              1
            ]
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "ms": {
    "description": "Mølmer-Sørensen gate",
    "drawingInfo": {
      "connectors": [
        "box",
        "box"
      ],
      "label": "MS"
    },
    "exportInfo": {
      "quil": {
        "name": "ms",
        "params": [
          "phi0",
          "phi1"
        ],
        "defgate": "DEFGATE ms(%phi0, %phi1):\n    1/SQRT(2), 0, 0, (-i*EXP(-i*(%phi0+%phi1)))/SQRT(2)\n    0, 1/SQRT(2), (-i*EXP(-i*(%phi0-%phi1)))/SQRT(2), 0\n    0, (-i*EXP(i*(%phi0-%phi1)))/SQRT(2), 1/SQRT(2), 0\n    (-i*EXP(i*(%phi0+%phi1)))/SQRT(2), 0, 0, 1/SQRT(2)"
      },
      "pyquil": {
        "name": "ms",
        "params": [
          "phi0",
          "phi1"
        ],
        "array": "[ [1/quil_sqrt(2), 0, 0, (-1j*quil_exp(-1j*(p_phi0+p_phi1)))/quil_sqrt(2)], [0, 1/quil_sqrt(2), (-1j*quil_exp(-1j*(p_phi0-p_phi1)))/quil_sqrt(2), 0], [0, (-1j*quil_exp(1j*(p_phi0-p_phi1)))/quil_sqrt(2), 1/quil_sqrt(2), 0], [(-1j*quil_exp(1j*(p_phi0+p_phi1)))/quil_sqrt(2), 0, 0, 1/quil_sqrt(2)] ]"
      },
      "cirq": {
        "name": "ms"
      },
      "quest": {
        "name": "ms",
        "func": "TODO"
      },
      "qasm": {
        "name": "ms"
      },
      "qiskit": {
        "name": "ms"
      },
      "braket": {
        "name": "unitary",
        "params": [
          "phi0",
          "phi1"
        ],
        "array": "[ [1/np.sqrt(2), 0, 0, (-1j*np.exp(-1j*(p_phi0+p_phi1)))/np.sqrt(2)], [0, 1/np.sqrt(2), (-1j*np.exp(-1j*(p_phi0-p_phi1)))/np.sqrt(2), 0], [0, (-1j*np.exp(1j*(p_phi0-p_phi1)))/np.sqrt(2), 1/np.sqrt(2), 0], [(-1j*np.exp(1j*(p_phi0+p_phi1)))/np.sqrt(2), 0, 0, 1/np.sqrt(2)] ]"
      },
      "aqasm": {
        "matrix": [
          [
            "1/sqrt(2)",
            0,
            0,
            "(-1i*exp(-1i*(phi0+phi1)))/sqrt(2)"
          ],
          [
            0,
            "1/sqrt(2)",
            "(-1i*exp(-1i*(phi0-phi1)))/sqrt(2)",
            0
          ],
          [
            0,
            "(-1i*exp(1i*(phi0-phi1)))/sqrt(2)",
            "1/sqrt(2)",
            0
          ],
          [
            "(-1i*exp(1i*(phi0+phi1)))/sqrt(2)",
            0,
            0,
            "1/sqrt(2)"
          ]
        ],
        "array": "[ [1/np.sqrt(2), 0, 0, (-1j*np.exp(-1j*(p_phi0+p_phi1)))/np.sqrt(2)], [0, 1/np.sqrt(2), (-1j*np.exp(-1j*(p_phi0-p_phi1)))/np.sqrt(2), 0], [0, (-1j*np.exp(1j*(p_phi0-p_phi1)))/np.sqrt(2), 1/np.sqrt(2), 0], [(-1j*np.exp(1j*(p_phi0+p_phi1)))/np.sqrt(2), 0, 0, 1/np.sqrt(2)] ]",
        "params": [
          "phi0",
          "phi1"
        ]
      },
      "ionq": {
        "name": "ms",
        "paramsKey": "phases"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "cr2": {
    "description": "Controlled PI/2 rotation over Z-axis",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "Z&#x1D6D1;/2",
      "root": "r2"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/2"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/2"
          }
        }
      },
      "quest": {
        "name": "controlledPhaseShift",
        "params": {
          "theta": "M_PI/2"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/2"
          }
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/2"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/2"
            }
          }
        ]
      },
      "quirk": {
        "name": "Z^½",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "unitary",
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, np.exp(1j * np.pi / 2)] ]"
      },
      "aqasm": {
        "name": "S",
        "controlled": true
      },
      "cudaq": {
        "name": "cs"
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "cr4": {
    "description": "Controlled PI/4 rotation over Z-axis",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "Z&#x1D6D1;/4",
      "root": "r4"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/4"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/4"
          }
        }
      },
      "quest": {
        "name": "controlledPhaseShift",
        "params": {
          "theta": "M_PI/4"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/4"
          }
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/4"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/4"
            }
          }
        ]
      },
      "quirk": {
        "name": "Z^¼",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "unitary",
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, np.exp(1j * np.pi / 4)] ]"
      },
      "aqasm": {
        "name": "T",
        "controlled": true
      },
      "cudaq": {
        "name": "ct"
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "cr8": {
    "description": "Controlled PI/8 rotation over Z-axis",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "Z&#x1D6D1;/8",
      "root": "r8"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/8"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/8"
          }
        }
      },
      "quest": {
        "name": "controlledPhaseShift",
        "params": {
          "theta": "M_PI/8"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/8"
          }
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/8"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/8"
            }
          }
        ]
      },
      "quirk": {
        "name": "Z^⅛",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "unitary",
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, np.exp(1j * np.pi / 8)] ]"
      },
      "aqasm": {
        "matrix": [
          [
            1,
            0,
            0,
            0
          ],
          [
            0,
            1,
            0,
            0
          ],
          [
            0,
            0,
            1,
            0
          ],
          [
            0,
            0,
            0,
            "exp(i * pi / 8)"
          ]
        ],
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, np.exp(1j * np.pi / 8)] ]"
      },
      "cudaq": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/8"
            }
          }
        ]
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "crx": {
    "description": "Controlled rotation around the X-axis by given angle",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "RX",
      "root": "rx"
    },
    "exportInfo": {
      "quil": {
        "name": "crx",
        "params": [
          "theta"
        ],
        "defgate": "DEFGATE crx(%theta):\n    1, 0, 0, 0\n    0, 1, 0, 0\n    0, 0, COS(%theta/2), -i*SIN(%theta/2)\n    0, 0, -i*SIN(%theta/2), COS(%theta/2)"
      },
      "cirq": {
        "replacement": {
          "name": "rx",
          "params": {
            "theta": "theta"
          },
          "type": "controlled",
          "notTfqSupported": true
        }
      },
      "pyquil": {
        "name": "crx",
        "params": [
          "theta"
        ],
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, quil_cos(p_theta / 2), -1j*quil_sin(p_theta / 2)], [0, 0, -1j*quil_sin(p_theta / 2), quil_cos(p_theta / 2)]]"
      },
      "quest": {
        "name": "controlledUnitary",
        "params": [
          "theta"
        ],
        "matrix": [
          [
            [
              "cos(theta/2)",
              "0"
            ],
            [
              "0",
              "-sin(theta/2)"
            ]
          ],
          [
            [
              "0",
              "-sin(theta/2)"
            ],
            [
              "cos(theta/2)",
              "0"
            ]
          ]
        ]
      },
      "qsharp": {
        "name": "Controlled Rx",
        "params": [
          "theta"
        ]
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu3",
            "params": {
              "theta": "theta",
              "phi": "-1*pi/2",
              "lambda": "pi/2"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu3",
            "params": {
              "theta": "theta",
              "phi": "-1*pi/2",
              "lambda": "pi/2"
            }
          }
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "theta"
        ],
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, np.cos(p_theta / 2), -1j*np.sin(p_theta / 2)], [0, 0, -1j*np.sin(p_theta / 2), np.cos(p_theta / 2)]]"
      },
      "aqasm": {
        "name": "RX",
        "controlled": true
      },
      "cudaq": {
        "name": "crx"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "cry": {
    "description": "Controlled rotation around the Y-axis by given angle",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "RY",
      "root": "ry"
    },
    "exportInfo": {
      "quil": {
        "name": "cry",
        "params": [
          "theta"
        ],
        "defgate": "DEFGATE cry(%theta):\n    1, 0, 0, 0\n    0, 1, 0, 0\n    0, 0, COS(%theta/2), -1*SIN(%theta/2)\n    0, 0, SIN(%theta/2), COS(%theta/2)"
      },
      "cirq": {
        "replacement": {
          "name": "ry",
          "params": {
            "theta": "theta"
          },
          "type": "controlled",
          "notTfqSupported": true
        }
      },
      "pyquil": {
        "name": "cry",
        "params": [
          "theta"
        ],
        "array": "[[1, 0, 0, 0],[0, 1, 0, 0],[0, 0, quil_cos(p_theta / 2), -1*quil_sin(p_theta / 2)],[0, 0, quil_sin(p_theta / 2), quil_cos(p_theta / 2)]]"
      },
      "quest": {
        "name": "controlledUnitary",
        "params": [
          "theta"
        ],
        "matrix": [
          [
            [
              "cos(theta/2)",
              "0"
            ],
            [
              "-sin(theta/2)",
              "0"
            ]
          ],
          [
            [
              "sin(theta/2)",
              "0"
            ],
            [
              "cos(theta/2)",
              "0"
            ]
          ]
        ]
      },
      "qsharp": {
        "name": "Controlled Ry",
        "params": [
          "theta"
        ]
      },
      "qasm": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "theta/2",
              "phi": "0",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "-1*theta / 2",
              "phi": "0",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          }
        ]
      },
      "qiskit": {
        "equivalent": [
          {
            "name": "u3",
            "params": {
              "theta": "theta/2",
              "phi": "0",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          },
          {
            "name": "u3",
            "params": {
              "theta": "-1*theta / 2",
              "phi": "0",
              "lambda": "0"
            },
            "wires": [
              1
            ]
          },
          {
            "name": "cx",
            "wires": [
              0,
              1
            ]
          }
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "theta"
        ],
        "array": "[[1, 0, 0, 0],[0, 1, 0, 0],[0, 0, np.cos(p_theta / 2), -1*np.sin(p_theta / 2)],[0, 0, np.sin(p_theta / 2), np.cos(p_theta / 2)]]"
      },
      "aqasm": {
        "name": "RY",
        "controlled": true
      },
      "cudaq": {
        "name": "cry"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "crz": {
    "description": "Controlled rotation around the Z-axis by given angle",
    "drawingInfo": {
      "connectors": [
        "dot",
        "dot"
      ],
      "label": "RZ",
      "root": "rz"
    },
    "exportInfo": {
      "quil": {
        "name": "crz",
        "params": [
          "phi"
        ],
        "defgate": "DEFGATE crz(%phi):\n    1, 0, 0, 0\n    0, 1, 0, 0\n    0, 0, COS(%phi / 2) - i * SIN(%phi / 2), 0\n    0, 0, 0, COS(%phi / 2) + i * SIN(%phi / 2)"
      },
      "pyquil": {
        "name": "crz",
        "params": [
          "phi"
        ],
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, quil_cos(p_phi / 2) - 1j * quil_sin(p_phi / 2), 0], [0, 0, 0, quil_cos(p_phi / 2) + 1j * quil_sin(p_phi / 2)]]"
      },
      "cirq": {
        "replacement": {
          "name": "rz",
          "params": {
            "phi": "phi"
          },
          "type": "controlled"
        }
      },
      "quest": {
        "name": "controlledRotateZ",
        "params": [
          "theta"
        ]
      },
      "qsharp": {
        "name": "Controlled Rz",
        "params": [
          "phi"
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "phi"
        ],
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, np.cos(p_phi / 2) - 1j * np.sin(p_phi / 2), 0], [0, 0, 0, np.cos(p_phi / 2) + 1j * np.sin(p_phi / 2)]]"
      },
      "aqasm": {
        "name": "RZ",
        "controlled": true
      },
      "cudaq": {
        "name": "crz"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "cu1": {
    "description": "Controlled rotation about the Z axis",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "CU1",
      "root": "u1"
    },
    "exportInfo": {
      "quil": {
        "name": "CPHASE",
        "params": [
          "lambda"
        ]
      },
      "cirq": {
        "name": "cu1",
        "params": [
          "lambda"
        ],
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, np.exp(1j*p_lambda)]]",
        "notTfqSupported": true
      },
      "quest": {
        "name": "controlledPhaseShift",
        "params": [
          "theta"
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "lambda"
        ],
        "array": "[[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, np.exp(1j*p_lambda)]]"
      },
      "aqasm": {
        "name": "PH",
        "controlled": true
      },
      "qiskit": {
        "name": "cp"
      },
      "cudaq": {
        "replacement": [
          {
            "name": "cu3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "lambda"
            }
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "cu2": {
    "description": "Controlled rotation about the X+Z axis",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "CU2",
      "root": "u2"
    },
    "exportInfo": {
      "quil": {
        "name": "cu2",
        "params": [
          "phi",
          "lambda"
        ],
        "defgate": "DEFGATE cu2(%phi, %lambda):\n    1, 0, 0, 0\n    0, 1, 0, 0\n    0, 0, 1/SQRT(2), -1*EXP(i*%lambda)*1/SQRT(2)\n    0, 0, EXP(i*%phi)*1/SQRT(2), EXP(i*%lambda + i*%phi)*1/SQRT(2)"
      },
      "pyquil": {
        "name": "cu2",
        "params": [
          "phi",
          "lambda"
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, 1/quil_sqrt(2), -quil_exp(1j*p_lambda)*1/quil_sqrt(2)],[0, 0, quil_exp(1j*p_phi)*1/quil_sqrt(2), quil_exp(1j*p_lambda+1j*p_phi)*1/quil_sqrt(2)]]"
      },
      "cirq": {
        "name": "cu2",
        "params": [
          "phi",
          "lambda"
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, 1/np.sqrt(2), -np.exp(1j*p_lambda)*1/np.sqrt(2)],[0, 0, np.exp(1j*p_phi)*1/np.sqrt(2), np.exp(1j*p_lambda+1j*p_phi)*1/np.sqrt(2)]]",
        "notTfqSupported": true
      },
      "quest": {
        "name": "controlledUnitary",
        "params": [
          "phi",
          "lambda"
        ],
        "matrix": [
          [
            [
              "1/sqrt(2)",
              "0"
            ],
            [
              "-cos(lambda)/sqrt(2)",
              "-sin(lambda)/sqrt(2)"
            ]
          ],
          [
            [
              "cos(phi)/sqrt(2)",
              "sin(phi)/sqrt(2)"
            ],
            [
              "cos(lambda+phi)/sqrt(2)",
              "sin(lambda+phi)/sqrt(2)"
            ]
          ]
        ]
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu3",
            "params": {
              "theta": "pi/2",
              "phi": "phi",
              "lambda": "lambda"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu3",
            "params": {
              "theta": "pi/2",
              "phi": "phi",
              "lambda": "lambda"
            }
          }
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "phi",
          "lambda"
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, 1/np.sqrt(2), -np.exp(1j*p_lambda)*1/np.sqrt(2)],[0, 0, np.exp(1j*p_phi)*1/np.sqrt(2), np.exp(1j*p_lambda+1j*p_phi)*1/np.sqrt(2)]]"
      },
      "aqasm": {
        "matrix": [
          [
            1,
            0,
            0,
            0
          ],
          [
            0,
            1,
            0,
            0
          ],
          [
            0,
            0,
            "1 / sqrt(2)",
            "-exp(i * lambda) * 1 / sqrt(2)"
          ],
          [
            0,
            0,
            "exp(i * phi) * 1 / sqrt(2)",
            "exp(i * lambda + i * phi) * 1 / sqrt(2)"
          ]
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, 1/np.sqrt(2), -np.exp(1j*p_lambda)*1/np.sqrt(2)],[0, 0, np.exp(1j*p_phi)*1/np.sqrt(2), np.exp(1j*p_lambda+1j*p_phi)*1/np.sqrt(2)]]",
        "params": [
          "phi",
          "lambda"
        ]
      },
      "cudaq": {
        "replacement": [
          {
            "name": "cu3",
            "params": {
              "theta": "pi/2",
              "phi": "phi",
              "lambda": "lambda"
            }
          }
        ]
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "cu3": {
    "description": "Controlled rotation gate with 3 Euler angles",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "CU3",
      "root": "u3"
    },
    "exportInfo": {
      "quil": {
        "name": "cu3",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "defgate": "DEFGATE cu3(%theta, %phi, %lambda):\n    1, 0, 0, 0\n    0, 1, 0, 0\n    0, 0, COS(%theta/2), -1*EXP(i*%lambda)*SIN(%theta/2)\n    0, 0, EXP(i*%phi)*SIN(%theta/2), EXP(i*%lambda + i*%phi)*COS(%theta/2)"
      },
      "pyquil": {
        "name": "cu3",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, quil_cos(p_theta/2),-quil_exp(1j*p_lambda)*quil_sin(p_theta/2)],[0, 0, quil_exp(1j*p_phi)*quil_sin(p_theta/2),quil_exp(1j*p_lambda+1j*p_phi)*quil_cos(p_theta/2)]]"
      },
      "cirq": {
        "name": "cu3",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, np.cos(p_theta/2),-np.exp(1j*p_lambda)*np.sin(p_theta/2)],[0, 0, np.exp(1j*p_phi)*np.sin(p_theta/2),np.exp(1j*p_lambda+1j*p_phi)*np.cos(p_theta/2)]]",
        "notTfqSupported": true
      },
      "quest": {
        "name": "controlledUnitary",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "matrix": [
          [
            [
              "cos(theta/2)",
              "0"
            ],
            [
              "-cos(lambda)*sin(theta/2)",
              "-sin(lambda)*sin(theta/2)"
            ]
          ],
          [
            [
              "cos(phi)*sin(theta/2)",
              "sin(phi)*sin(theta/2)"
            ],
            [
              "cos(lambda+phi)*cos(theta/2)",
              "sin(lambda+phi)*cos(theta/2)"
            ]
          ]
        ]
      },
      "braket": {
        "name": "unitary",
        "params": [
          "theta",
          "phi",
          "lambda"
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, np.cos(p_theta/2),-np.exp(1j*p_lambda)*np.sin(p_theta/2)],[0, 0, np.exp(1j*p_phi)*np.sin(p_theta/2),np.exp(1j*p_lambda+1j*p_phi)*np.cos(p_theta/2)]]"
      },
      "aqasm": {
        "matrix": [
          [
            1,
            0,
            0,
            0
          ],
          [
            0,
            1,
            0,
            0
          ],
          [
            0,
            0,
            "cos(theta/2)",
            "-exp(i * lambda) * sin(theta / 2)"
          ],
          [
            0,
            0,
            "exp(i * phi) * sin(theta / 2)",
            "exp(i * lambda + i * phi) * cos(theta / 2)"
          ]
        ],
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, np.cos(p_theta/2),-np.exp(1j*p_lambda)*np.sin(p_theta/2)],[0, 0, np.exp(1j*p_phi)*np.sin(p_theta/2),np.exp(1j*p_lambda+1j*p_phi)*np.cos(p_theta/2)]]",
        "params": [
          "theta",
          "phi",
          "lambda"
        ]
      },
      "qiskit": {
        "name": "cu"
      },
      "cudaq": {
        "controlled": true,
        "name": "u3",
        "controlWiresCount": 1
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 2
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 1
  },
  "cs": {
    "description": "Controlled PI/2 rotation over Z-axis (synonym for `cr2`)",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "S",
      "root": "s"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/2"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/2"
          }
        }
      },
      "quest": {
        "name": "controlledPhaseShift",
        "params": {
          "theta": "M_PI/2"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/2"
          }
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/2"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/2"
            }
          }
        ]
      },
      "quirk": {
        "name": "Z^½",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, 1, 0],[0, 0, 0, np.exp(1j * np.pi / 2)]]"
      },
      "aqasm": {
        "name": "S",
        "controlled": true
      },
      "cudaq": {
        "name": "cs"
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "ct": {
    "description": "Controlled PI/4 rotation over Z-axis (synonym for `cr4`)",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "T",
      "root": "t"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/4"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/4"
          }
        }
      },
      "quest": {
        "name": "controlledPhaseShift",
        "params": {
          "theta": "M_PI/4"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "pi/4"
          }
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/4"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "pi/4"
            }
          }
        ]
      },
      "quirk": {
        "name": "Z^¼",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, 1, 0],[0, 0, 0, np.exp(1j * np.pi / 4)]]"
      },
      "aqasm": {
        "name": "T",
        "controlled": true
      },
      "cudaq": {
        "name": "ct"
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "csdg": {
    "description": "Controlled (-PI/2) rotation over Z-axis",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "S&#8224;",
      "root": "sdg"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "-pi/2"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "-pi/2"
          }
        }
      },
      "quest": {
        "name": "controlledPhaseShift",
        "params": {
          "theta": "-M_PI/2"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "-pi/2"
          }
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "-1*pi/2"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "-1*pi/2"
            }
          }
        ]
      },
      "quirk": {
        "name": "Z^-½",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, 1, 0],[0, 0, 0, np.exp(-1j * np.pi / 2)]]"
      },
      "aqasm": {
        "name": "S",
        "controlled": true,
        "dagger": true
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "cu3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "-pi/2"
            },
            "wires": [
              0,
              1
            ]
          }
        ]
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "ctdg": {
    "description": "Controlled (-PI/4) rotation over Z-axis",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box"
      ],
      "label": "T&#8224;",
      "root": "tdg"
    },
    "exportInfo": {
      "quil": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "-pi/4"
          }
        }
      },
      "cirq": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "-pi/4"
          }
        }
      },
      "quest": {
        "name": "controlledPhaseShift",
        "params": {
          "theta": "-M_PI/4"
        }
      },
      "qsharp": {
        "replacement": {
          "name": "cu1",
          "params": {
            "lambda": "-pi/4"
          }
        }
      },
      "qasm": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "-1*pi/4"
            }
          }
        ]
      },
      "qiskit": {
        "replacement": [
          {
            "name": "cu1",
            "params": {
              "lambda": "-1*pi/4"
            }
          }
        ]
      },
      "quirk": {
        "name": "Z^-¼",
        "controlQubits": 1,
        "targetQubits": 1
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0],[0,1,0,0],[0, 0, 1, 0],[0, 0, 0, np.exp(-1j * np.pi / 4)]]"
      },
      "aqasm": {
        "name": "T",
        "controlled": true,
        "dagger": true
      },
      "cudaq": {
        "equivalent": [
          {
            "name": "cu3",
            "params": {
              "theta": 0,
              "phi": 0,
              "lambda": "-pi/4"
            },
            "wires": [
              0,
              1
            ]
          }
        ]
      }
    },
    "numControlQubits": 0,
    "numTargetQubits": 2
  },
  "ccx": {
    "description": "Toffoli aka \"CCNOT\" gate",
    "drawingInfo": {
      "connectors": [
        "dot",
        "dot",
        "not"
      ],
      "label": "CCNOT",
      "root": "x"
    },
    "exportInfo": {
      "quil": {
        "name": "CCNOT"
      },
      "cirq": {
        "name": "CCX",
        "notTfqSupported": true
      },
      "quest": {
        "name": "ccx",
        "func": "void ccx(Qureg qubits, const int q1, const int q2, const int q3) {\n    hadamard(qubits, q3);\n    controlledNot(qubits, q2, q3);\n    phaseShift(qubits, q3, -M_PI/4);\n    controlledNot(qubits, q1, q3);\n    tGate(qubits, q3);\n    controlledNot(qubits, q2, q3);\n    phaseShift(qubits, q3, -M_PI/4);\n    controlledNot(qubits, q1, q3);\n    tGate(qubits, q2);\n    tGate(qubits, q3);\n    controlledNot(qubits, q1, q2);\n    hadamard(qubits, q3);\n    tGate(qubits, q1);\n    phaseShift(qubits, q2, -M_PI/4);\n    controlledNot(qubits, q1, q2);\n}"
      },
      "qsharp": {
        "name": "CCNOT"
      },
      "quirk": {
        "name": "X",
        "controlQubits": 2,
        "targetQubits": 1
      },
      "braket": {
        "name": "ccnot"
      },
      "aqasm": {
        "name": "CCNOT"
      },
      "cudaq": {
        "name": "x",
        "controlled": true,
        "controlWiresCount": 2
      }
    },
    "numControlQubits": 2,
    "numTargetQubits": 1
  },
  "cswap": {
    "description": "Controlled swap aka \"Fredkin\" gate",
    "drawingInfo": {
      "connectors": [
        "dot",
        "x",
        "x"
      ],
      "label": "SWP",
      "root": "swap"
    },
    "exportInfo": {
      "cirq": {
        "name": "CSWAP"
      },
      "quest": {
        "name": "cswap",
        "func": "void cswap(Qureg qubits, const int q1, const int q2, const int q3) {\n    controlledNot(qubits, q3, q2);\n    hadamard(qubits, q3);\n    controlledNot(qubits, q2, q3);\n    phaseShift(qubits, q3, -M_PI/4);\n    controlledNot(qubits, q1, q3);\n    tGate(qubits, q3);\n    controlledNot(qubits, q2, q3);\n    phaseShift(qubits, q3, -M_PI/4);\n    controlledNot(qubits, q1, q3);\n    tGate(qubits, q2);\n    tGate(qubits, q3);\n    hadamard(qubits, q3);\n    controlledNot(qubits, q1, q2);\n    tGate(qubits, q1);\n    phaseShift(qubits, q2, -M_PI/4);\n    controlledNot(qubits, q2, q3);\n    controlledNot(qubits, q3, q2);\n}"
      },
      "qsharp": {
        "name": "Controlled SWAP"
      },
      "quil": {
        "name": "CSWAP"
      },
      "pyquil": {
        "name": "CSWAP"
      },
      "quirk": {
        "name": "Swap",
        "controlQubits": 1,
        "targetQubits": 2
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0,0,0,0,0], [0,1,0,0,0,0,0,0], [0,0,1,0,0,0,0,0], [0,0,0,1,0,0,0,0], [0,0,0,0,1,0,0,0], [0,0,0,0,0,0,1,0], [0,0,0,0,0,1,0,0], [0,0,0,0,0,0,0,1]]"
      },
      "aqasm": {
        "name": "SWAP",
        "controlled": true
      },
      "cudaq": {
        "name": "swap",
        "controlled": true,
        "controlWiresCount": 1
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 2
  },
  "csrswap": {
    "description": "Controlled square root of swap",
    "drawingInfo": {
      "connectors": [
        "dot",
        "box",
        "box"
      ],
      "label": "&#x221A;SWP",
      "root": "srswap"
    },
    "exportInfo": {
      "quest": {
        "name": "csrswap",
        "func": "TODO"
      },
      "cirq": {
        "replacement": {
          "name": "srswap",
          "type": "controlled",
          "notTfqSupported": true
        }
      },
      "quil": {
        "name": "csrswap",
        "defgate": "DEFGATE csrswap:\n    1, 0, 0, 0, 0, 0, 0, 0\n    0, 1, 0, 0, 0, 0, 0, 0\n    0, 0, 1, 0, 0, 0, 0, 0\n    0, 0, 0, 1, 0, 0, 0, 0\n    0, 0, 0, 0, 1, 0, 0, 0\n    0, 0, 0, 0, 0, 0.5+0.5i, 0.5-0.5i, 0\n    0, 0, 0, 0, 0, 0.5-0.5i, 0.5+0.5i, 0\n    0, 0, 0, 0, 0, 0, 0, 1"
      },
      "pyquil": {
        "name": "csrswap",
        "array": "[[1,0,0,0,0,0,0,0],[0,1,0,0,0,0,0,0],[0,0,1,0,0,0,0,0],[0,0,0,1,0,0,0,0],[0,0,0,0,1,0,0,0],[0,0,0,0,0,0.5 * (1 + 1j),0.5 * (1 - 1j),0],[0,0,0,0,0,0.5 * (1 - 1j),0.5 * (1 + 1j),0],[0,0,0,0,0,0,0,1]]"
      },
      "braket": {
        "name": "unitary",
        "array": "[[1,0,0,0,0,0,0,0],[0,1,0,0,0,0,0,0],[0,0,1,0,0,0,0,0],[0,0,0,1,0,0,0,0],[0,0,0,0,1,0,0,0],[0,0,0,0,0,0.5 * (1 + 1j),0.5 * (1 - 1j),0],[0,0,0,0,0,0.5 * (1 - 1j),0.5 * (1 + 1j),0],[0,0,0,0,0,0,0,1]]"
      },
      "aqasm": {
        "name": "SQRTSWAP",
        "controlled": true
      },
      "cudaq": {
        "name": "csrswap",
        "matrix": "[[1,0,0,0,0,0,0,0],[0,1,0,0,0,0,0,0],[0,0,1,0,0,0,0,0],[0,0,0,1,0,0,0,0],[0,0,0,0,1,0,0,0],[0,0,0,0,0,0.5 * (1 + 1j),0.5 * (1 - 1j),0],[0,0,0,0,0,0.5 * (1 - 1j),0.5 * (1 + 1j),0],[0,0,0,0,0,0,0,1]]"
      },
      "quirk": {
        "controlQubits": 0,
        "targetQubits": 3
      }
    },
    "numControlQubits": 1,
    "numTargetQubits": 2
  },
  "reset": {
    "description": "Resets qubit",
    "drawingInfo": {
      "connectors": [
        "box"
      ],
      "label": "RST"
    },
    "exportInfo": {
      "quil": {
        "name": "RESET"
      },
      "cirq": {
        "name": "reset",
        "notTfqSupported": true
      },
      "quest": {
        "name": "reset",
        "func": "TODO"
      },
      "qsharp": {
        "name": "Reset"
      },
      "cudaq": {
        "name": "reset"
      },
      "quirk": {
        "name": "|0⟩⟨0|",
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "measure": {
    "description": "Measures qubit and stores outcome (0 or 1) into classical register",
    "drawingInfo": {
      "connectors": [
        "gauge"
      ],
      "label": ""
    },
    "exportInfo": {
      "quil": {
        "name": "MEASURE"
      },
      "cirq": {
        "name": "measure"
      },
      "quest": {
        "name": "measure"
      },
      "qsharp": {
        "name": "M"
      },
      "cudaq": {
        "name": "mz"
      },
      "quirk": {
        "name": "Measure",
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  },
  "barrier": {
    "description": "Barrier",
    "drawingInfo": {
      "connectors": [
        "barrier"
      ],
      "label": "BAR"
    },
    "exportInfo": {
      "quil": {
        "name": "FENCE"
      },
      "quest": {
        "name": "barrier",
        "func": "TODO"
      },
      "quirk": {
        "name": "…",
        "controlQubits": 0,
        "targetQubits": 1
      }
    }
  }
};

function applyGateExportMetadata(basicGates) {
  for (const [name, entry] of Object.entries(GATE_COMPAT_METADATA)) {
    const target = basicGates[name];
    if (!target) continue;
    if (entry.description !== undefined) target.description = entry.description;
    if (entry.drawingInfo !== undefined) target.drawingInfo = JSON.parse(JSON.stringify(entry.drawingInfo));
    if (entry.exportInfo !== undefined) target.exportInfo = JSON.parse(JSON.stringify(entry.exportInfo));
    if (entry.numControlQubits !== undefined) target.numControlQubits = entry.numControlQubits;
    if (entry.numTargetQubits !== undefined) target.numTargetQubits = entry.numTargetQubits;
  }
  return basicGates;
}

exports.applyGateExportMetadata = applyGateExportMetadata;
exports.GATE_COMPAT_METADATA = GATE_COMPAT_METADATA;

},
"exporters/json-svg-exporters.js": function(exports, __req) {
/**
 * JSON, Generator, Quirk, IonQ, Qobj, and SVG exporters for `QuantumCircuit`.
 * Zero external runtime dependencies and strict-mode safe.
 */

const { evalMathString, isComplexValue, toComplex } = __req("math/safe-expr.js");
const { roundFloat } = __req("math/complex-matrix.js");
const { parseAndFormatExpr, deepMerge, qubitLetter } = __req("exporters/expr-format.js");
const { exportToQASM } = __req("exporters/code-exporters.js");

function evalGlobalParams(circuit) {
  const globalParams = JSON.parse(JSON.stringify(circuit.options?.params || {}));
  for (const key of Object.keys(globalParams)) {
    globalParams[key] = evalMathString(globalParams[key]);
  }
  return globalParams;
}

/**
 * IonQ JSON circuit exporter matching QuantumCircuit.exportToIonq.
 */
function exportToIonq(circuit, _options = {}, _circuitReplacement) {
  const globalParams = evalGlobalParams(circuit);
  const Proto = Object.getPrototypeOf(circuit);
  const cloned = new Proto.constructor();
  cloned.load(circuit.save(true));

  const ionqCircuit = {
    qubits: cloned.numQubits,
    circuit: []
  };

  for (let column = 0; column < cloned.numCols(); column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate || gate.connector !== 0) continue;

      const gateDef = cloned.getGateDef(gate.name);
      const ionqInfo = gateDef?.exportInfo?.ionq;
      if (ionqInfo && (ionqInfo.name || ionqInfo.names)) {
        const ionqGate = {
          gate: ionqInfo.name || ionqInfo.names[0]
        };
        if (gateDef.params?.length) {
          ionqGate[ionqInfo.paramsKey] = gateDef.params.map((paramName) => {
            let val = evalMathString(gate.options.params[paramName], globalParams);
            if (typeof val === "object") val = val.re;
            if (ionqInfo.paramsKey !== "rotation") {
              val = val / (2 * Math.PI);
            }
            return val;
          });
        }
        ionqCircuit.circuit.push(ionqGate);
      } else {
        ionqCircuit.circuit.push({
          gate: `Export gate "${gate.name}" to IONQ not supported yet. Comming soon.`
        });
      }
    }
  }

  return ionqCircuit;
}

/**
 * Quirk JSON exporter matching QuantumCircuit.exportQuirk.
 */
function exportQuirk(circuit) {
  const Proto = Object.getPrototypeOf(circuit);
  const cloned = new Proto.constructor();
  cloned.load(circuit.save(true));

  const quirk = { cols: [], gates: [] };
  const numQubits = cloned.numQubits;
  const emptyColumn = Array.from({ length: numQubits }, () => 1);
  const numCols = cloned.numCols();
  for (let column = 0; column < numCols; column++) {
    quirk.cols.push([...emptyColumn]);
  }

  const globalParams = evalGlobalParams(cloned);
  let quirkCol = 0;
  const processedGateIds = new Set();

  for (let column = 0; column < numCols; column++) {
    let columnGotControl = false;
    let definedGate = false;
    let quirkName = "";
    let ignoreSubsequent = false;
    let firstGateInColumn = true;

    for (let wire = 0; wire < numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (!gate) continue;

      const gateDef = cloned.basicGates[gate.name];
      const quirkInfo = gateDef?.exportInfo?.quirk || {};
      if (!processedGateIds.has(gate.id)) {
        processedGateIds.add(gate.id);
        ignoreSubsequent = false;

        if (quirkInfo.name) {
          definedGate = false;
          quirkName = quirkInfo.name;
        } else {
          definedGate = true;
          quirkName = `~${gate.name}`;
          if (gateDef?.params?.length && gate.options?.params) {
            for (const param of gateDef.params) {
              const rawVal = evalMathString(gate.options.params[param], globalParams);
              const angle = roundFloat(typeof rawVal === "object" ? rawVal.re : rawVal, 7);
              quirkName += `_${angle}`;
            }
          }

          const minWire = Math.min(...gate.wires);
          const maxWire = Math.max(...gate.wires);
          const targetWires = gate.wires.map((tw) => {
            const wIndex = tw - minWire;
            quirkName += `_${wIndex}`;
            return wIndex;
          });

          if (!quirk.gates.find((gt) => gt.id === quirkName)) {
            const rawMatrix = cloned.getRawGate(gateDef, gate.options);
            const gateMatrix = cloned.transformMatrix(maxWire - minWire + 1, rawMatrix, targetWires);
            const matrixStr = "{" + gateMatrix.map((row) =>
              "{" + row.map((cell) => {
                if (typeof cell === "number") return String(cell);
                return toComplex(cell).toString();
              }).join(",") + "}"
            ).join(",") + "}";

            quirk.gates.push({ id: quirkName, matrix: matrixStr });
          }
        }

        if (!firstGateInColumn && !columnGotControl) {
          columnGotControl = !!quirkInfo.controlQubits;
        }
        if (columnGotControl) {
          quirk.cols.splice(quirkCol + 1, 0, [...emptyColumn]);
          quirkCol++;
        } else {
          columnGotControl = !!quirkInfo.controlQubits;
        }
        firstGateInColumn = false;
      }

      if (!ignoreSubsequent) {
        quirk.cols[quirkCol][wire] = (gate.connector < (quirkInfo.controlQubits || 0)) ? "•" : quirkName;
      }
      ignoreSubsequent = definedGate;
    }
    quirkCol++;
  }

  return quirk;
}

/**
 * Qobj exporter matching QuantumCircuit.exportToQobj.
 */
function exportToQobj(circuit, options = {}, circuitReplacement) {
  const circuitName = options.circuitName || "";
  const experimentName = options.experimentName || "";
  const numShots = options.numShots || 1;
  const globalParams = evalGlobalParams(circuit);

  const Proto = Object.getPrototypeOf(circuit);
  const cloned = new Proto.constructor();
  cloned.load(circuit.save(true));

  const mathToStringHandler = (node, opts) => {
    if (node.isSymbolNode) {
      let nodeName = node.name;
      if (opts?.replaceVars && opts.replaceVars[nodeName] !== undefined) {
        nodeName = opts.replaceVars[nodeName];
        if (circuit.params.includes(nodeName)) return `(${globalParams[nodeName]})`;
        return `(${nodeName})`;
      }
      if (circuit.params.includes(node.name)) return String(globalParams[node.name]);
    }
    return undefined;
  };

  const id = circuit.randomString();
  const parentQobj = {
    qobj_id: `qobj_${id}`,
    type: "QASM",
    schema_version: "1.0",
    experiments: [],
    header: { description: circuitName },
    config: { shots: numShots, memory_slots: 0 }
  };
  const qobj = {
    header: {
      memory_slots: 0,
      n_qubits: 0,
      qreg_sizes: [],
      qubit_labels: [],
      creg_sizes: [],
      clbit_labels: [],
      name: "circuit0"
    },
    config: { n_qubits: 0, memory_slots: 0 },
    instructions: []
  };

  const cregNames = Object.keys(cloned.cregs);
  if (!circuitReplacement) {
    if (experimentName) qobj.header.description = experimentName;
    for (const cregName of cregNames) {
      const cregLength = cloned.cregs[cregName].length;
      parentQobj.config.memory_slots += cregLength;
      qobj.header.creg_sizes.push([cregName, cregLength]);
      for (let i = 0; i < cregLength; i++) {
        qobj.header.clbit_labels.push([cregName, i]);
      }
    }
    qobj.header.memory_slots = parentQobj.config.memory_slots;
    qobj.header.n_qubits = cloned.numQubits;
    qobj.config.memory_slots = parentQobj.config.memory_slots;
    qobj.config.n_qubits = cloned.numQubits;
    qobj.header.qreg_sizes.push(["q", cloned.numQubits]);
  }

  let registerSlots = parentQobj.config.memory_slots;
  const numCols = cloned.numCols();

  for (let column = 0; column < numCols; column++) {
    for (let wire = 0; wire < cloned.numQubits; wire++) {
      const gate = cloned.getGateAt(column, wire);
      if (column === 0) qobj.header.qubit_labels.push(["q", wire]);
      if (!gate || gate.connector !== 0) continue;

      const gateDef = cloned.getGateDef(gate.name);
      const qInfo = gateDef?.exportInfo?.qasm;
      let expanded = false;

      if (qInfo?.replacement) {
        expanded = true;
        for (const rep of qInfo.replacement) {
          const repCirc = new Proto.constructor();
          repCirc.cregs = JSON.parse(JSON.stringify(circuit.cregs));
          const repParams = { ...(rep.params || {}) };
          if (gate.options?.params) {
            for (const pk of Object.keys(gate.options.params)) {
              if (Object.hasOwn(repParams, pk)) repParams[pk] = gate.options.params[pk];
            }
          }
          repCirc.addGate(rep.name, column, gate.wires, { params: repParams, condition: gate.options?.condition || {} });
          qobj.instructions = qobj.instructions.concat(exportToQobj(repCirc, { circuitName: "", experimentName: "", numShots: "" }, true));
        }
      } else if (qInfo?.equivalent) {
        expanded = true;
        for (const eq of qInfo.equivalent) {
          const eqCirc = new Proto.constructor();
          eqCirc.cregs = JSON.parse(JSON.stringify(circuit.cregs));
          const gateWires = eq.wires.length > 1 ? gate.wires : gate.wires[eq.wires[0]];
          const eqParams = {};
          if (eq.params) {
            const gateParams = {};
            if (gate.options?.params) {
              for (const [gpk, gpv] of Object.entries(gate.options.params)) {
                gateParams[gpk] = parseAndFormatExpr(gpv, { handler: mathToStringHandler });
              }
            }
            for (const [epk, epv] of Object.entries(eq.params)) {
              eqParams[epk] = parseAndFormatExpr(epv, { handler: mathToStringHandler, replaceVars: gateParams });
            }
          }
          eqCirc.addGate(eq.name, column, gateWires, { params: eqParams, condition: gate.options?.condition || {} });
          qobj.instructions = qobj.instructions.concat(exportToQobj(eqCirc, { circuitName: "", experimentName: "", numShots: "" }, true));
        }
      }

      if (expanded) continue;

      const gateName = gate.name === "id" ? "iden" : gate.name;
      const gateParams = gate.options?.params || {};
      if (!cloned.basicGates[gate.name]) continue;

      const qobjInstruction = { name: gateName, qubits: gate.wires };
      if (gate.options?.condition?.creg) {
        const cregName = gate.options.condition.creg;
        const cregSize = cloned.cregs[cregName].length;
        let shift = 0;
        const idx = cregNames.indexOf(cregName);
        for (let i = 0; i < idx; i++) shift += cloned.cregs[cregNames[i]].length;

        const value = (gate.options.condition.value % Math.pow(2, cregSize)) * Math.pow(2, shift);
        let maskVal = 0;
        if (shift > 0) {
          let exp = Math.pow(2, shift);
          for (let b = 0; b < cregSize; b++) {
            maskVal += exp;
            exp *= 2;
          }
        } else {
          maskVal = Math.pow(2, cregSize) - 1;
        }
        qobj.instructions.push({
          name: "bfunc",
          register: registerSlots,
          relation: "==",
          mask: `0x${maskVal.toString(16).toUpperCase()}`,
          val: `0x${value.toString(16).toUpperCase()}`
        });
        qobjInstruction.conditional = registerSlots;
        registerSlots++;
      }

      if (gateName === "measure" && gate.options?.creg) {
        let prevLen = 0;
        const idx = cregNames.indexOf(gate.options.creg.name);
        for (let i = 0; i < idx; i++) prevLen += cloned.cregs[cregNames[i]].length;
        const cregBit = prevLen + gate.options.creg.bit;
        qobjInstruction.memory = [cregBit];
        qobjInstruction.register = [cregBit];
      }

      const targetDef = cloned.basicGates[gateName] || cloned.basicGates[gate.name] || cloned.customGates[gateName];
      const paramDef = targetDef?.params || [];
      if (paramDef.length) {
        qobjInstruction.params = [];
        for (const pName of paramDef) {
          if (gateParams[pName] !== undefined) {
            const v = evalMathString(gateParams[pName], globalParams);
            qobjInstruction.params.push(isComplexValue(v) ? { re: v.re, im: v.im } : v);
          }
        }
      }

      qobj.instructions.push(qobjInstruction);
    }
  }

  if (circuitReplacement) return qobj.instructions;
  if (qobj.instructions.length) parentQobj.experiments.push(qobj);
  return parentQobj;
}

/**
 * Circuit Generator dataset exporter (powered by our internal statevector simulator).
 */
function exportToGenerator(circuit, options = {}) {
  const qasm = exportToQASM(circuit, { comment: null, decompose: false, compatibilityMode: true }, null, false);
  const usedGates = circuit.usedGates({ noCustomGates: true, unitariesOnly: true });
  const couplingMap = circuit.getCouplingMap({ unitariesOnly: true });

  const output = {
    source: { circuit: { qasm } },
    problem: [],
    type: "circuit",
    settings: {
      allowed_gates: usedGates.join(","),
      coupling_map: couplingMap
    }
  };

  const Proto = Object.getPrototypeOf(circuit);
  const cloned = new Proto.constructor();
  cloned.load(circuit.save(true));

  if (options.fromMatrix) {
    const matrix = cloned.circuitMatrix();
    const unitary = [];
    for (const row of matrix) {
      for (const value of row) {
        if (typeof value === "object") unitary.push([value.re, value.im]);
        else unitary.push(value);
      }
    }
    output.problem.push({ unitary });
    return output;
  }

  if (!options.noVectors) {
    if (options.basisInputVectors) {
      const vectorLen = Math.pow(2, circuit.numQubits);
      const numSamples = options.numSamples || vectorLen;
      const initialVector = Array.from({ length: vectorLen }, () => ({ re: 0, im: 0 }));

      for (let i = 0; i < numSamples; i++) {
        initialVector[i] = { re: 1, im: 0 };
        const input = initialVector.map((el) => [el.re, el.im]);
        cloned.run(null, { initialState: initialVector });
        const out = cloned.stateAsArray().map((s) => [s.amplitude.re, s.amplitude.im]);
        output.problem.push({ input, output: out });
        initialVector[i] = { re: 0, im: 0 };
      }
    } else {
      const stateCircuit = new Proto.constructor();
      const numSamples = options.numSamples ||
        (circuit.numQubits < 3 ? 8 : (circuit.numQubits < 5 ? ((1 << circuit.numQubits) + 1) : (circuit.numQubits < 9 ? (circuit.numQubits * 4) : circuit.numQubits)));

      for (let i = 0; i < numSamples + 1; i++) {
        let initialVector;
        let input;
        if (i > 0) {
          stateCircuit.randomCircuit(circuit.numQubits, 20, {
            useGates: options.useGates || ["u3", "cx"],
            noClassicControl: true,
            noMeasure: true,
            noReset: true
          });
          stateCircuit.run();
          input = stateCircuit.stateAsArray().map((s) => [s.amplitude.re, s.amplitude.im]);
          initialVector = stateCircuit.getStatevectorView();
        } else {
          cloned.initState();
          input = cloned.stateAsArray().map((s) => [s.amplitude.re, s.amplitude.im]);
          initialVector = new Float64Array(cloned.getStatevectorView());
        }
        cloned.run(null, { initialState: initialVector });
        const out = cloned.stateAsArray().map((s) => [s.amplitude.re, s.amplitude.im]);
        output.problem.push({ input, output: out });
      }
    }
  }

  return output;
}

function getDefaultSVGThemes() {
  const defaultLightBgColor = "white";
  const defaultLightFgColor = "black";
  const defaultLightSelectionColor = "#2185d0";
  const defaultLightMutedFgColor = "gray";
  const defaultDarkBgColor = "#1b1c1d";
  const defaultDarkFgColor = "#d4d4d4";
  const defaultDarkSelectionColor = "#2185d0";
  const defaultDarkMutedFgColor = "gray";

  const sharedDims = {
    cellWidth: 40,
    cellHeight: 40,
    hSpacing: 28,
    vSpacing: 34,
    gateCornerRadius: 0,
    blackboxPaddingX: 2,
    blackboxPaddingY: 2,
    blackboxCornerRadius: 0,
    cArrowSize: 10,
    wireLength: 1,
    wireTextHeight: 8,
    wireTextDown: 16,
    wireMargin: 20,
    wireLabelWidth: 40,
    dotRadius: 5,
    paramTextHeight: 6,
    selectionPaddingX: 4,
    selectionPaddingY: 4
  };
  const sharedLight = {
    blackboxLineColor: defaultLightFgColor,
    blackboxSelectedLineColor: defaultLightFgColor,
    wireColor: defaultLightFgColor,
    wireInvertedColor: defaultLightBgColor,
    gateLineColor: defaultLightFgColor,
    gateSelectedLineColor: defaultLightFgColor,
    gateGalleryLineColor: defaultLightMutedFgColor,
    gateBgColor: defaultLightBgColor,
    gateFgColor: defaultLightFgColor,
    cWireColor: defaultLightMutedFgColor,
    cWireSelectedColor: defaultLightMutedFgColor,
    hWireColor: defaultLightFgColor,
    edWireColor: defaultLightFgColor,
    selectionLineColor: defaultLightSelectionColor
  };
  const sharedDark = {
    blackboxLineColor: defaultDarkFgColor,
    blackboxSelectedLineColor: defaultDarkFgColor,
    wireColor: defaultDarkFgColor,
    wireInvertedColor: defaultDarkBgColor,
    gateLineColor: defaultDarkFgColor,
    gateSelectedLineColor: defaultDarkFgColor,
    gateGalleryLineColor: defaultDarkMutedFgColor,
    gateBgColor: defaultDarkBgColor,
    gateFgColor: defaultDarkFgColor,
    cWireColor: defaultDarkMutedFgColor,
    cWireSelectedColor: defaultDarkMutedFgColor,
    hWireColor: defaultDarkFgColor,
    edWireColor: defaultDarkFgColor,
    selectionLineColor: defaultDarkSelectionColor
  };

  return {
    default: {
      displayName: "Default theme (mono)",
      dimensions: { ...sharedDims },
      lightColors: { ...sharedLight },
      darkColors: { ...sharedDark }
    },
    color1: {
      displayName: "Default theme (color)",
      dimensions: { ...sharedDims },
      lightColors: { ...sharedLight },
      darkColors: { ...sharedDark },
      gateColors: {
        id: { gateBgColor: "#0288D1", gateFgColor: "#ffffff" },
        x: { gateBgColor: "#0288D1", gateFgColor: "#ffffff" },
        y: { gateBgColor: "#0288D1", gateFgColor: "#ffffff" },
        z: { gateBgColor: "#0288D1", gateFgColor: "#ffffff" },
        h: { gateBgColor: "#0288D1", gateFgColor: "#ffffff" },
        srn: { gateBgColor: "#0288D1", gateFgColor: "#ffffff" },
        srndg: { gateBgColor: "#0288D1", gateFgColor: "#ffffff" },
        s: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        t: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        sdg: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        tdg: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        r2: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        r4: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        r8: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        rx: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        ry: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        rz: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        u1: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        u2: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        u3: { gateBgColor: "#009688", gateFgColor: "#ffffff" },
        gpi: { gateBgColor: "#FFC107", gateFgColor: "#000000" },
        gpi2: { gateBgColor: "#FFC107", gateFgColor: "#000000" },
        vz: { gateBgColor: "#FFC107", gateFgColor: "#000000" },
        cx: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        swap: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        srswap: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        iswap: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        xx: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        yy: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        zz: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        xy: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        ms: { gateBgColor: "#673AB7", gateFgColor: "#ffffff" },
        cu1: { gateBgColor: "#E91E63", gateFgColor: "#ffffff" },
        cu2: { gateBgColor: "#E91E63", gateFgColor: "#ffffff" },
        cu3: { gateBgColor: "#E91E63", gateFgColor: "#ffffff" },
        reset: { gateBgColor: "#263238", gateFgColor: "#ffffff" },
        measure: { gateBgColor: "#263238", gateFgColor: "#ffffff" }
      }
    }
  };
}

function getValidSVGTheme(theme = {}) {
  const defaultTheme = getDefaultSVGThemes().default;
  const valid = { ...defaultTheme };
  if (theme.displayName) valid.displayName = theme.displayName;
  if (theme.dimensions) valid.dimensions = deepMerge(valid.dimensions, theme.dimensions);
  if (theme.lightColors) valid.lightColors = deepMerge(valid.lightColors, theme.lightColors);
  if (theme.darkColors) valid.darkColors = deepMerge(valid.darkColors, theme.darkColors);
  if (theme.gateColors) valid.gateColors = deepMerge(valid.gateColors || {}, theme.gateColors);
  return valid;
}

/**
 * SVG circuit & palette exporter matching QuantumCircuit.exportToSVG.
 */
function exportToSVG(circuit, options = { embedded: false, drawBlochSpheres: false }, darkMode, themeName, customThemes) {
  let opts = { ...(options || {}) };
  opts.embedded = opts.embedded || false;
  opts.drawBlochSpheres = opts.drawBlochSpheres || false;
  if (opts.drawHybrid === undefined) opts.drawHybrid = !!circuit.options?.hybrid;
  if (opts.drawEncoderDecoder === undefined) opts.drawEncoderDecoder = !!circuit.options?.encoderDecoder;

  const gallery = opts.gateGallery || opts.gateGalleryRaw || opts.customGateGallery;

  const themes = getDefaultSVGThemes();
  if (customThemes) {
    for (const customThemeName of Object.keys(customThemes)) {
      themes[customThemeName] = customThemes[customThemeName];
    }
  }
  const selectedTheme = getValidSVGTheme((themeName && themes[themeName]) ? themes[themeName] : themes.default);
  opts = deepMerge(opts, selectedTheme.dimensions);
  opts = deepMerge(opts, selectedTheme[darkMode ? "darkColors" : "lightColors"]);
  opts.gateColors = selectedTheme.gateColors || {};

  const numRows = circuit.numQubits;
  const numCols = circuit.numCols();
  const numCregs = circuit.cregCount();
  let columnOffset = 0;
  let paddingTop = 0;
  let totalCols = numCols + (opts.drawBlochSpheres ? 1 : 0);
  let totalWireCols = totalCols;
  if (opts.drawHybrid) totalCols += 2;
  if (opts.drawEncoderDecoder) {
    columnOffset = 1;
    totalCols += 2;
    totalWireCols += 1;
    paddingTop = opts.cellHeight + opts.vSpacing;
  }

  const getCellX = (col) => opts.wireLabelWidth + ((opts.cellWidth + opts.hSpacing) * col) + opts.hSpacing;
  const getCellY = (wire) => ((opts.cellHeight + opts.vSpacing) * wire) + opts.vSpacing + paddingTop;
  const getGateBgColor = (gn) => opts.gateColors?.[gn]?.gateBgColor || opts.gateBgColor;
  const getGateFgColor = (gn) => opts.gateColors?.[gn]?.gateFgColor || opts.gateFgColor;
  const totalWidth = getCellX(totalCols);
  const totalWireWidth = getCellX(totalWireCols);
  const totalHeight = ((opts.cellHeight + opts.vSpacing) * (numRows + numCregs + (opts.drawHybrid ? 1 : 0))) + opts.vSpacing + paddingTop;
  const hybridWireY = ((opts.cellHeight + opts.vSpacing) * (numRows + numCregs)) + opts.vSpacing + (opts.cellHeight / 2) + paddingTop;

  const cregKeys = Object.keys(circuit.cregs);
  const getCregIndex = (name) => {
    const idx = cregKeys.indexOf(name);
    return idx >= 0 ? idx : cregKeys.length;
  };
  const polarToCartesian = (cx, cy, r, deg) => {
    const rad = (deg - 90) * Math.PI / 180.0;
    return { x: cx + (r * Math.cos(rad)), y: cy + (r * Math.sin(rad)) };
  };
  const describeArc = (x, y, r, startAngle, endAngle) => {
    const start = polarToCartesian(x, y, r, endAngle);
    const end = polarToCartesian(x, y, r, startAngle);
    const largeArc = endAngle - startAngle <= 180 ? "0" : "1";
    return ["M", start.x, start.y, "A", r, r, 0, largeArc, 0, end.x, end.y].join(" ");
  };
  const qWireY = (w) => ((opts.cellHeight + opts.vSpacing) * w) + (opts.vSpacing + (opts.cellHeight / 2)) + paddingTop;
  const qGateY = (w) => ((opts.cellHeight + opts.vSpacing) * w) + opts.vSpacing + paddingTop;
  const cWireY = (cname) => ((opts.cellHeight + opts.vSpacing) * (numRows + getCregIndex(cname))) + (opts.vSpacing + (opts.cellHeight / 2)) + paddingTop;
  const gateCoverSVG = (gx, gy, gw, gh) =>
    `<rect class="qc-gate-cover" x="${gx}" y="${gy}" width="${gw}" height="${gh}" stroke="none" fill="transparent" stroke-width="0" />`;

  const gateBoxSVG = (gx, gy, gn, label, sel, cov) => {
    const x = gx + 0.5, y = gy + 0.5, w = opts.cellWidth - 1, h = opts.cellHeight - 1;
    const stroke = gallery ? opts.gateGalleryLineColor : (sel ? opts.gateSelectedLineColor : opts.gateLineColor);
    const rx = opts.gateCornerRadius ? ` rx="${opts.gateCornerRadius}"` : "";
    let s = `<rect class="qc-gate-box" x="${x}" y="${y}" width="${w}" height="${h}" stroke="${stroke}" fill="${getGateBgColor(gn)}" stroke-width="1"${rx} />`;
    if (label) s += `<text class="qc-gate-label" x="${x + w / 2}" y="${y + h / 2}" dominant-baseline="middle" text-anchor="middle" fill="${getGateFgColor(gn)}">${label}</text>`;
    if (cov) s += gateCoverSVG(x, y, w, h);
    return s;
  };
  const gateBarrierSVG = (gx, gy, _gn, sel, cov) => {
    const gw = opts.cellWidth, gh = opts.cellHeight + opts.vSpacing;
    const lx = gx + gw / 2, top = gy - opts.vSpacing / 2;
    let s = `<line class="qc-gate-barrier-line" x1="${lx}" y1="${top}" x2="${lx}" y2="${top + gh}" stroke="${sel ? opts.cWireSelectedColor : opts.cWireColor}" stroke-width="1" stroke-dasharray="5,5" />`;
    if (cov) s += gateCoverSVG(gx, gy, gw, gh);
    return s;
  };
  const gateRectSVG = (gx, gy, gn, label, sel, cov) => {
    const x = gx + 0.5, y = gy + 0.5, w = opts.cellWidth * 2 - 1, h = opts.cellHeight - 1;
    const stroke = gallery ? opts.gateGalleryLineColor : (sel ? opts.gateSelectedLineColor : opts.gateLineColor);
    let s = `<rect class="qc-gate-rect" x="${x}" y="${y}" width="${w}" height="${h}" stroke="${stroke}" fill="${getGateBgColor(gn)}" stroke-width="1" />`;
    if (label) s += `<text class="qc-gate-label" x="${x + w / 2}" y="${y + h / 2}" dominant-baseline="middle" text-anchor="middle" fill="${getGateFgColor(gn)}">${label}</text>`;
    if (cov) s += gateCoverSVG(x, y, w, h);
    return s;
  };
  const gateCircleSVG = (cx, cy, gn, label, sel, cov) => {
    const centerX = cx + opts.cellWidth / 2, centerY = cy + opts.cellHeight / 2;
    const gw = opts.cellWidth * 0.8, gh = opts.cellHeight * 0.8;
    const gx = cx + (opts.cellWidth - gw) / 2, gy = cy + (opts.cellHeight - gh) / 2;
    let s = `<ellipse class="qc-gate-not" cx="${centerX}" cy="${centerY}" rx="${gw / 2}" ry="${gh / 2}" stroke="${sel ? opts.gateSelectedLineColor : opts.gateLineColor}" fill="${getGateBgColor(gn)}" stroke-width="1" />`;
    if (label) s += `<text class="qc-gate-label" x="${gx + gw / 2}" y="${gy + gh / 2}" dominant-baseline="middle" text-anchor="middle" fill="${getGateFgColor(gn)}">${label}</text>`;
    if (cov) s += gateCoverSVG(cx, cy, opts.cellWidth, opts.cellHeight);
    return s;
  };
  const gateNotSVG = (cx, cy, gn, sel, cov) => {
    const centerX = cx + opts.cellWidth / 2, centerY = cy + opts.cellHeight / 2;
    const gw = opts.cellWidth * 0.8, gh = opts.cellHeight * 0.8;
    const gx = cx + (opts.cellWidth - gw) / 2, gy = cy + (opts.cellHeight - gh) / 2;
    let s = `<ellipse class="qc-gate-not" cx="${centerX}" cy="${centerY}" rx="${gw / 2}" ry="${gh / 2}" stroke="${sel ? opts.gateSelectedLineColor : opts.gateLineColor}" fill="${getGateBgColor(gn)}" stroke-width="1" />`;
    s += `<line class="qc-gate-not-line" x1="${centerX}" x2="${centerX}" y1="${gy}" y2="${gy + gh}" stroke="${getGateFgColor(gn)}" stroke-width="1" />`;
    s += `<line class="qc-gate-not-line" x1="${gx}" x2="${gx + gw}" y1="${centerY}" y2="${centerY}" stroke="${getGateFgColor(gn)}" stroke-width="1" />`;
    if (cov) s += gateCoverSVG(cx, cy, opts.cellWidth, opts.cellHeight);
    return s;
  };
  const gateGaugeSVG = (gx, gy, gn, sel, cov) => {
    const x = gx + 0.5, y = gy + 0.5, w = opts.cellWidth - 1, h = opts.cellHeight - 1;
    const centerX = x + w / 2, centerY = y + h / 2, md = h / 5;
    const stroke = gallery ? opts.gateGalleryLineColor : (sel ? opts.gateSelectedLineColor : opts.gateLineColor);
    const rx = opts.gateCornerRadius ? ` rx="${opts.gateCornerRadius}"` : "";
    let s = `<rect class="qc-gate-box" x="${x}" y="${y}" width="${w}" height="${h}" stroke="${stroke}" fill="${getGateBgColor(gn)}" stroke-width="1"${rx} />`;
    s += `<path class="gc-gate-gauge-arc" d="${describeArc(centerX, centerY + md, w / 2.3, 300, 60)}" stroke="${getGateFgColor(gn)}" fill="none" stroke-width="1" />`;
    s += `<line class="qc-gate-gauge-scale" x1="${centerX}" x2="${x + w - md}" y1="${centerY + md}" y2="${y + md}" stroke="${getGateFgColor(gn)}" stroke-width="1" />`;
    if (cov) s += gateCoverSVG(x, y, w, h);
    return s;
  };
  const gateXSVG = (cx, cy, _gn, sel, cov) => {
    const gw = opts.cellWidth * 0.4, gh = opts.cellHeight * 0.4;
    const gx = cx + (opts.cellWidth - gw) / 2, gy = cy + (opts.cellHeight - gh) / 2;
    const stroke = sel ? opts.gateSelectedLineColor : opts.gateLineColor;
    let s = `<line class="qc-gate-x" x1="${gx}" x2="${gx + gw}" y1="${gy}" y2="${gy + gh}" stroke="${stroke}" stroke-width="1" />`;
    s += `<line class="qc-gate-x" x1="${gx}" x2="${gx + gw}" y1="${gy + gh}" y2="${gy}" stroke="${stroke}" stroke-width="1" />`;
    if (cov) s += gateCoverSVG(cx, cy, opts.cellWidth, opts.cellHeight);
    return s;
  };
  const gateDotSVG = (cx, cy, _gn, _sel, cov) => {
    const s = `<circle class="qc-gate-dot" cx="${cx + opts.cellWidth / 2}" cy="${cy + opts.cellHeight / 2}" r="${opts.dotRadius}" stroke="${opts.wireColor}" fill="${opts.wireColor}" stroke-width="1" />`;
    return cov ? s + gateCoverSVG(cx, cy, opts.cellWidth, opts.cellHeight) : s;
  };
  const gateInvertedDotSVG = (cx, cy, _gn, _sel, cov) => {
    const s = `<circle class="qc-gate-ndot" cx="${cx + opts.cellWidth / 2}" cy="${cy + opts.cellHeight / 2}" r="${opts.dotRadius}" stroke="${opts.wireColor}" fill="${opts.wireInvertedColor}" stroke-width="1" />`;
    return cov ? s + gateCoverSVG(cx, cy, opts.cellWidth, opts.cellHeight) : s;
  };

  const gateSVG = (gx, gy, gn, label, conn, drawBox, sel, cov) => {
    let res = (conn !== "box" && drawBox) ? gateBoxSVG(gx, gy, gn, "", sel, cov) : "";
    switch (conn) {
      case "box": res += gateBoxSVG(gx, gy, gn, label, sel, cov); break;
      case "rect": res += gateRectSVG(gx, gy, gn, label, sel, cov); break;
      case "circle": res += gateCircleSVG(gx, gy, gn, label, sel, cov); break;
      case "not": res += gateNotSVG(gx, gy, gn, sel, cov); break;
      case "x": res += gateXSVG(gx, gy, gn, sel, cov); break;
      case "dot": res += gateDotSVG(gx, gy, gn, sel, cov); break;
      case "ndot": res += gateInvertedDotSVG(gx, gy, gn, sel, cov); break;
      case "gauge": res += gateGaugeSVG(gx, gy, gn, sel, cov); break;
      case "barrier": res += gateBarrierSVG(gx, gy, gn, sel, cov); break;
    }
    return res;
  };

  const escapeHtml = (str) => String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

  const xmlProlog = '<?xml version="1.0"?><!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd">';

  if (gallery) {
    const gateList = [];
    if (opts.gateGallery || opts.gateGalleryRaw) {
      const uniq = new Set();
      for (const [gateName, gate] of Object.entries(circuit.basicGates)) {
        const dinfo = JSON.parse(JSON.stringify(gate.drawingInfo || { connectors: ["box"] }));
        if (!dinfo.connectors) continue;
        const gateLabel = dinfo.label || gateName;
        let connector = dinfo.connectors[dinfo.connectors.length - 1] || "box";
        if (opts.gateGallery && (connector === "x" || connector === "dot")) connector = "box";
        const uniqStr = `${gateLabel}|${connector}`;
        if (!uniq.has(uniqStr) && gateName !== "ccx") {
          uniq.add(uniqStr);
          let itemSvg = opts.embedded ? "" : xmlProlog;
          itemSvg += `<svg class="qc-gate-gallery-item" data-gate="${escapeHtml(gateName)}" data-content="${escapeHtml(gate.description || "")}" width="${opts.cellWidth}" height="${opts.cellHeight}" version="1.1" xmlns="http://www.w3.org/2000/svg">`;
          itemSvg += `<title>${gate.description || gateName}</title>`;
          itemSvg += gateSVG(0, 0, gateName, gateLabel, connector, !!opts.gateGallery, false, true);
          itemSvg += "</svg>";
          gateList.push(opts.gateGallery ? itemSvg : { name: gateName, svg: itemSvg });
        }
      }
      for (const special of ["dot", "ndot"]) {
        let s = opts.embedded ? "" : xmlProlog;
        s += `<svg class="qc-gate-gallery-item" data-gate="${special}" data-content="Control" width="${opts.cellWidth}" height="${opts.cellHeight}" version="1.1" xmlns="http://www.w3.org/2000/svg">`;
        s += gateSVG(0, 0, special, special, special, !!opts.gateGallery, false, true);
        s += "</svg>";
        gateList.push(opts.gateGallery ? s : { name: special, svg: s });
      }
    }
    if (opts.customGateGallery) {
      for (const gateName of Object.keys(circuit.customGates)) {
        let s = opts.embedded ? "" : xmlProlog;
        s += `<svg class="qc-custom-gate-gallery-item" data-gate="${gateName}" width="${opts.cellWidth * 2}" height="${opts.cellHeight}" version="1.1" xmlns="http://www.w3.org/2000/svg">`;
        s += gateSVG(0, 0, gateName, gateName, "rect", false, false, true);
        s += "</svg>";
        gateList.push(s);
      }
    }
    return gateList;
  }

  let svg = opts.embedded ? "" : xmlProlog;
  svg += `<svg class="qc-circuit" width="${totalWidth}" height="${totalHeight}" version="1.1" xmlns="http://www.w3.org/2000/svg">`;

  if (opts.placeholders) {
    for (let col = 0; col <= numCols; col++) {
      for (let w = 0; w <= circuit.numQubits; w++) {
        const gx = getCellX(columnOffset + col) - opts.hSpacing;
        const gy = getCellY(w) - opts.vSpacing;
        const gw = col === numCols ? opts.hSpacing : opts.cellWidth + opts.hSpacing;
        const gh = w === numRows ? opts.vSpacing : opts.cellHeight + opts.vSpacing;
        svg += `<rect class="qc-gate-placeholder" data-row="${w}" data-col="${col}" x="${gx}" y="${gy}" width="${gw}" height="${gh}" stroke="none" fill="transparent" stroke-width="0" />`;
      }
    }
  }

  for (let w = 0; w < numRows; w++) {
    const wireY = qWireY(w);
    const initSymbol = opts.customGate ? qubitLetter(w, numRows) : "0";
    svg += `<text class="qc-wire-init" x="0" y="${wireY}" dominant-baseline="middle" text-anchor="start" fill="${opts.wireColor}">|${initSymbol}&#x27E9;</text>`;
    svg += `<line class="qc-wire" x1="${opts.wireMargin}" x2="${totalWireWidth}" y1="${wireY}" y2="${wireY}" stroke="${opts.wireColor}" stroke-width="${opts.wireWidth}" />`;
    svg += `<text class="qc-wire-label" x="${opts.wireMargin}" y="${wireY - opts.wireTextHeight * 2}" dominant-baseline="hanging" text-anchor="start" font-size="75%" fill="${opts.wireColor}">q${w}</text>`;
  }

  for (const cregName of cregKeys) {
    const wireY = cWireY(cregName);
    svg += `<text class="qc-wire-init" x="0" y="${wireY}" dominant-baseline="middle" text-anchor="start" fill="${opts.cWireColor}">0</text>`;
    svg += `<line class="qc-wire-c" x1="${opts.wireMargin}" x2="${totalWireWidth}" y1="${wireY}" y2="${wireY}" stroke="${opts.cWireColor}" stroke-width="${opts.wireWidth}" />`;
    svg += `<text class="qc-wire-label" x="${opts.wireMargin}" y="${wireY - opts.wireTextHeight * 2}" dominant-baseline="hanging" text-anchor="start" font-size="75%" fill="${opts.cWireColor}">${cregName}</text>`;
  }

  const drawGate = (gate, colIdx) => {
    let dinfo = circuit.basicGates[gate.name]?.drawingInfo || circuit.customGates[gate.name]?.drawingInfo || null;
    let blackbox = false;
    const selected = !!opts.selection?.includes(gate.id);
    if (!dinfo) {
      dinfo = { connectors: [] };
      blackbox = true;
    } else {
      dinfo = { ...dinfo, connectors: [...(dinfo.connectors || [])] };
    }
    while (dinfo.connectors.length < gate.wires.length) dinfo.connectors.push("box");

    const topWire = Math.min(...gate.wires);
    const bottomWire = Math.max(...gate.wires);
    let cLinkTopY = cWireY(bottomWire);
    let gSvg = `<g class="qc-gate-group" data-id="${gate.id}" data-gate="${gate.name}">`;

    if (blackbox) {
      const gx = getCellX(colIdx) - opts.blackboxPaddingX + 0.5;
      const gy = qGateY(topWire) - opts.blackboxPaddingY + 0.5;
      const gw = opts.cellWidth + 2 * opts.blackboxPaddingX - 1;
      const gh = ((qGateY(bottomWire) + opts.cellHeight) - (gy - 0.5)) + opts.blackboxPaddingY - 1;
      cLinkTopY = gy + gh;
      const rx = opts.blackboxCornerRadius ? ` rx="${opts.blackboxCornerRadius}"` : "";
      gSvg += `<text class="qc-blackbox-label" x="${gx + gw / 2}" y="${gy - opts.wireTextHeight - opts.blackboxPaddingY * 2}" dominant-baseline="hanging" text-anchor="middle" font-size="75%" fill="${selected ? opts.blackboxSelectedLineColor : opts.blackboxLineColor}">${dinfo.label || gate.name}</text>`;
      gSvg += `<rect class="qc-gate-blackbox" x="${gx}" y="${gy}" width="${gw}" height="${gh}" stroke="${selected ? opts.blackboxSelectedLineColor : opts.blackboxLineColor}" fill="transparent" stroke-width="1"${rx} />`;
    }

    if (selected) {
      const gx = getCellX(colIdx) - opts.selectionPaddingX;
      const gy = qGateY(topWire) - opts.selectionPaddingY;
      const gw = opts.cellWidth + 2 * opts.selectionPaddingX;
      const gh = ((qGateY(bottomWire) + opts.cellHeight) - gy) + opts.selectionPaddingY;
      cLinkTopY = gy + gh;
      gSvg += `<rect class="qc-gate-selection" x="${gx}" y="${gy}" width="${gw}" height="${gh}" stroke="${opts.selectionLineColor}" fill="transparent" stroke-dasharray="4" stroke-width="1" />`;
    }

    if (topWire !== bottomWire && !blackbox) {
      const linkX = getCellX(colIdx) + opts.cellWidth / 2;
      const ly1 = getCellY(topWire) + opts.cellHeight / 2;
      const ly2 = getCellY(bottomWire) + opts.cellHeight / 2;
      gSvg += `<line class="qc-gate-link" x1="${linkX}" x2="${linkX}" y1="${ly1}" y2="${ly2}" stroke="${selected ? opts.gateSelectedLineColor : opts.wireColor}" stroke-width="1" />`;
    }

    gate.wires.forEach((w, connector) => {
      const cellX = getCellX(colIdx);
      const cellY = getCellY(w);
      const kind = dinfo.connectors[connector];
      const lbl = blackbox ? qubitLetter(connector, numRows) : (dinfo.label || gate.name);
      gSvg += gateSVG(cellX, cellY, gate.name, lbl, kind, false, selected, false);
      if (!blackbox && w === bottomWire) {
        if (kind === "circle" || kind === "not") {
          const gh = opts.cellHeight * 0.8;
          cLinkTopY = cellY + gh + (opts.cellHeight - gh) / 2;
        } else if (kind === "x" || kind === "dot" || kind === "ndot") {
          cLinkTopY = qWireY(bottomWire) + (kind === "x" ? 0 : opts.dotRadius);
        } else {
          cLinkTopY = cellY + opts.cellHeight;
        }
      }
      if (gate.options?.params && w === bottomWire) {
        const entries = Object.values(gate.options.params).map((pv) => {
          let v = pv;
          if (typeof v === "string" && /^[\+\-]?\d*\.?\d+(?:[Ee][\+\-]?\d+)?$/.test(v)) v = parseFloat(v);
          if (typeof v === "number") v = roundFloat(v, 3);
          return String(v);
        });
        let pStr = entries.join(", ");
        if (pStr.length > 26) pStr = `(${entries.length} params)`;
        gSvg += `<text class="qc-gate-params" x="${cellX + opts.cellWidth / 2}" y="${cellY + opts.cellHeight + opts.paramTextHeight}" dominant-baseline="hanging" text-anchor="middle" font-size="75%" fill="${selected ? opts.gateSelectedLineColor : opts.gateLineColor}">${pStr}</text>`;
      }
    });

    if (gate.name === "measure" && gate.options?.creg?.name) {
      const lx = getCellX(colIdx) + opts.cellWidth / 2;
      const ly2 = cWireY(gate.options.creg.name);
      const colr = selected ? opts.cWireSelectedColor : opts.cWireColor;
      gSvg += `<line class="qc-gate-link-c" x1="${lx}" x2="${lx}" y1="${cLinkTopY}" y2="${ly2}" stroke="${colr}" stroke-width="1" />`;
      gSvg += `<line class="qc-gate-link-c" x2="${lx}" x1="${lx - opts.cArrowSize / 2}" y1="${ly2 - opts.cArrowSize}" y2="${ly2}" stroke="${colr}" stroke-width="1" />`;
      gSvg += `<line class="qc-gate-link-c" x2="${lx}" x1="${lx + opts.cArrowSize / 2}" y1="${ly2 - opts.cArrowSize}" y2="${ly2}" stroke="${colr}" stroke-width="1" />`;
      gSvg += `<text class="qc-wire-label" x="${lx}" y="${ly2 + opts.wireTextHeight}" dominant-baseline="hanging" text-anchor="middle" font-size="75%" fill="${colr}">${gate.options.creg.bit}</text>`;
    }

    if (gate.options?.condition?.creg) {
      const lx = getCellX(colIdx) + opts.cellWidth / 2;
      const ly2 = cWireY(gate.options.condition.creg);
      const colr = selected ? opts.cWireSelectedColor : opts.cWireColor;
      gSvg += `<line class="qc-gate-link-c" x1="${lx}" x2="${lx}" y1="${cLinkTopY}" y2="${ly2}" stroke="${colr}" stroke-width="1" />`;
      gSvg += `<circle class="qc-gate-dot-c" cx="${lx}" cy="${ly2}" r="${opts.dotRadius}" stroke="${colr}" fill="${colr}" stroke-width="1" />`;
      gSvg += `<text class="qc-wire-label" x="${lx}" y="${ly2 + opts.wireTextHeight}" dominant-baseline="hanging" text-anchor="middle" font-size="75%" fill="${colr}">== ${gate.options.condition.value}</text>`;
    }

    gSvg += "</g>";
    return gSvg;
  };

  for (let column = 0; column < numCols; column++) {
    for (let wire = 0; wire < numRows; wire++) {
      const gate = circuit.getGateAt(column, wire);
      if (gate && gate.connector === 0) svg += drawGate(gate, columnOffset + column);
    }
  }

  if (opts.placeholders) {
    for (let column = 0; column < numCols; column++) {
      for (let wire = 0; wire < numRows; wire++) {
        const gate = circuit.getGateAt(column, wire);
        if (gate) {
          svg += `<rect class="qc-gate-handle" data-id="${gate.id}" data-gate="${gate.name}" data-row="${wire}" data-col="${column}" x="${getCellX(columnOffset + column)}" y="${getCellY(wire)}" width="${opts.cellWidth}" height="${opts.cellHeight}" stroke="none" fill="transparent" stroke-width="0" />`;
        }
      }
    }
  }

  if (opts.drawBlochSpheres) {
    let curCol = totalCols - 1 - (opts.drawHybrid ? 2 : 0) - (opts.drawEncoderDecoder ? 1 : 0);
    for (let wire = 0; wire < numRows; wire++) {
      const gx = getCellX(curCol), gy = getCellY(wire);
      svg += `<g class="qc-bloch-group" data-row="${wire}"><rect class="qc-canvas-box" x="${gx}" y="${gy}" width="${opts.cellWidth}" height="${opts.cellHeight}" stroke="transparent" fill="${opts.gateBgColor}" stroke-width="1" /><foreignObject class="qc-canvas-object" x="${gx}" y="${gy}" width="${opts.cellWidth}" height="${opts.cellHeight}"><div style="position:relative;"><canvas id="qc-bloch-canvas-${wire}" class="qc-bloch-canvas" width="${opts.cellWidth}" height="${opts.cellHeight}"></canvas></div></foreignObject></g>`;
    }
  }

  if (opts.drawHybrid) {
    const colIdx = totalCols - 2;
    const gateX = getCellX(colIdx) + opts.blackboxPaddingX - 2;
    const gateY = qGateY(0) + opts.blackboxPaddingY;
    const gateWidth = opts.cellWidth - 2 * opts.blackboxPaddingX;
    const gateHeight = ((qGateY(numRows + numCregs - 1) + opts.cellHeight) - gateY) - opts.blackboxPaddingY;
    const centerX = gateX + gateWidth / 2, centerY = gateY + gateHeight / 2;
    const gate2X = getCellX(colIdx + 1) + opts.blackboxPaddingX;
    const center2X = gate2X + gateWidth / 2;

    svg += `<rect class="qc-cost-h" x="${gateX}" y="${gateY}" width="${gateWidth}" height="${gateHeight}" stroke="${opts.hWireColor}" fill="${opts.gateBgColor}" stroke-width="1" rx="8" />`;
    svg += `<text class="qc-label-h" x="${centerX}" y="${centerY}" dominant-baseline="middle" text-anchor="middle" fill="${opts.gateFgColor}" transform="rotate(-90, ${centerX}, ${centerY})">Cost</text>`;
    svg += `<marker id="qc-arrow-head" orient="auto" markerWidth="8" markerHeight="10" refX="8" refY="5"><path d="M0,0 V10 L8,5 Z" fill="${opts.hWireColor}"/></marker>`;
    svg += `<line class="qc-link-h" x1="${gateX + gateWidth}" x2="${gate2X}" y1="${centerY}" y2="${centerY}" stroke="${opts.hWireColor}" stroke-width="${opts.wireWidth}" marker-end="url(#qc-arrow-head)" />`;
    svg += `<rect class="qc-optimizer-h" x="${gate2X}" y="${gateY}" width="${gateWidth}" height="${gateHeight}" stroke="${opts.hWireColor}" fill="${opts.gateBgColor}" stroke-width="1" rx="8" />`;
    svg += `<text class="qc-label-h" x="${center2X}" y="${centerY}" dominant-baseline="middle" text-anchor="middle" fill="${opts.gateFgColor}" transform="rotate(-90, ${center2X}, ${centerY})">Optimizer</text>`;
    svg += `<line class="qc-wire-h" x1="${center2X}" x2="${center2X}" y1="${gateY + gateHeight}" y2="${hybridWireY}" stroke="${opts.hWireColor}" stroke-dasharray="4" stroke-width="1" />`;

    const globalParamsInfo = circuit.findGlobalParams();
    if (globalParamsInfo.globalParams.length) {
      const hWireX = getCellX(globalParamsInfo.cells[0][0]) + opts.cellWidth + opts.hSpacing / 2;
      for (const cell of globalParamsInfo.cells) {
        const l2x = getCellX(cell[0]) + opts.cellWidth + opts.hSpacing / 2;
        const l2y2 = getCellY(cell[1]) + opts.cellHeight + opts.vSpacing - opts.paramTextHeight / 2;
        const brx = getCellX(cell[0]) + opts.cellWidth;
        const bry = getCellY(cell[1]) + opts.cellHeight + opts.paramTextHeight * 2 + 4;
        svg += `<line class="qc-wire-h" x1="${l2x}" x2="${l2x}" y1="${hybridWireY}" y2="${l2y2}" stroke="${opts.hWireColor}" stroke-dasharray="4" stroke-width="1" />`;
        svg += `<line class="qc-wire-h" x1="${l2x}" x2="${brx}" y1="${l2y2}" y2="${bry}" stroke="${opts.hWireColor}" stroke-dasharray="4" stroke-width="1" marker-end="url(#qc-arrow-head)" />`;
      }
      svg += `<line class="qc-wire-h" x1="${hWireX}" x2="${center2X}" y1="${hybridWireY}" y2="${hybridWireY}" stroke="${opts.hWireColor}" stroke-dasharray="4" stroke-width="${opts.wireWidth}" />`;
    } else {
      const hWireX = getCellX(totalWireCols + 1);
      svg += `<line class="qc-wire-h" x1="${center2X}" x2="${hWireX}" y1="${hybridWireY}" y2="${hybridWireY}" stroke="${opts.hWireColor}" stroke-dasharray="4" stroke-width="${opts.wireWidth}" marker-end="url(#qc-arrow-head)" />`;
      svg += `<text class="qc-warning-params-h" x="${hWireX - 5}" y="${hybridWireY}" dominant-baseline="middle" text-anchor="end" fill="${opts.hWireColor}">(no global params)</text>`;
    }
  }

  if (opts.drawEncoderDecoder) {
    const gw = opts.cellWidth - 2 * opts.blackboxPaddingX;
    const gy = qGateY(0) + opts.blackboxPaddingY;
    const gh = ((qGateY(numRows + numCregs - 1) + opts.cellHeight) - gy) - opts.blackboxPaddingY;

    const encX = getCellX(0) + opts.blackboxPaddingX;
    const encCX = encX + gw / 2, encCY = gy + gh / 2;
    svg += `<marker id="qc-arrow-head-ed" orient="auto" markerWidth="8" markerHeight="10" refX="8" refY="5"><path d="M0,0 V10 L8,5 Z" fill="${opts.hWireColor}"/></marker>`;
    svg += `<rect class="qc-encoder-ed" x="${encX}" y="${gy}" width="${gw}" height="${gh}" stroke="${opts.edWireColor}" fill="${opts.gateBgColor}" stroke-width="1" rx="8" />`;
    svg += `<text class="qc-label-ed" x="${encCX}" y="${encCY}" dominant-baseline="middle" text-anchor="middle" fill="${opts.gateFgColor}" transform="rotate(-90, ${encCX}, ${encCY})">Encoder</text>`;
    const encY1 = gy - (opts.cellHeight + opts.vSpacing);
    svg += `<line class="qc-wire-ed" x1="${encCX}" x2="${encCX}" y1="${encY1}" y2="${gy}" stroke="${opts.edWireColor}" stroke-width="1" marker-end="url(#qc-arrow-head-ed)" />`;
    svg += `<text class="qc-label-input-ed" x="${encCX}" y="${encY1 - 10}" dominant-baseline="middle" text-anchor="middle" fill="${opts.edWireColor}">Input</text>`;

    const decX = getCellX(totalCols - 1) + opts.blackboxPaddingX - 2;
    const decCX = decX + gw / 2, decCY = gy + gh / 2;
    svg += `<rect class="qc-decoder-ed" x="${decX}" y="${gy}" width="${gw}" height="${gh}" stroke="${opts.edWireColor}" fill="${opts.gateBgColor}" stroke-width="1" rx="8" />`;
    svg += `<text class="qc-label-ed" x="${decCX}" y="${decCY}" dominant-baseline="middle" text-anchor="middle" fill="${opts.gateFgColor}" transform="rotate(-90, ${decCX}, ${decCY})">Decoder</text>`;
    svg += `<line class="qc-wire-ed" x1="${decCX}" x2="${decCX}" y1="${gy}" y2="${encY1}" stroke="${opts.edWireColor}" stroke-width="1" marker-end="url(#qc-arrow-head-ed)" />`;
    svg += `<text class="qc-label-output-ed" x="${decCX}" y="${encY1 - 10}" dominant-baseline="middle" text-anchor="middle" fill="${opts.edWireColor}">Output</text>`;
  }

  svg += "</svg>";
  return svg;
}

exports.exportToIonq = exportToIonq;
exports.exportQuirk = exportQuirk;
exports.exportToQobj = exportToQobj;
exports.exportToGenerator = exportToGenerator;
exports.getDefaultSVGThemes = getDefaultSVGThemes;
exports.getValidSVGTheme = getValidSVGTheme;
exports.exportToSVG = exportToSVG;

},
"compat/quantum-circuit.js": function(exports, __req) {
/**
 * Public `QuantumCircuit` API backed by our independent
 * adaptive statevector engine (JS TypedArray, WebAssembly, WASM SIMD, Workers, WebGPU).
 */

const { createBasicGates, getRawGateMatrix2D, resolveGateNumericParams } = __req("ir/gate-definitions.js");
const { compileCircuitToIR } = __req("ir/circuit-ir.js");
const { optimizeIR } = __req("ir/optimizer.js");
const { StateBuffer } = __req("memory/state-buffer.js");
const { detectCapabilities, refineHostCapabilitiesAsync } = __req("memory/capability-probe.js");
const { selectBackend, createSyncExecutor, ensureBackendReadyAsync } = __req("backends/backend-selector.js");
const { applyOpOnViewJS, warmUpWasmAsync } = __req("kernels/wasm-backend.js");
const { applyResetQubit, applyX } = __req("kernels/js-kernels.js");
const {
  createRng,
  computeMarginalProbabilities,
  sampleSingleOutcomeIndex,
  basisIndexToBitArray,
  sampleMultishotHistogram,
  partialTrace1Q,
  computeBlochAngles,
  computeTopStates
} = __req("sampling/measurement.js");
const {
  ComplexValue,
  isComplexValue,
  toComplex,
  complexAdd,
  complexSub,
  complexMul,
  complexDiv,
  complexPow,
  evalMathString,
  parseMathString,
  substituteParamsInExpr
} = __req("math/safe-expr.js");
const {
  roundFloat,
  roundComplex,
  formatFloat,
  formatComplex2,
  multiplySquareMatrices,
  isIdentityMatrix,
  isUnitaryMatrix,
  isHermitianMatrix,
  matrixDiff,
  matrix2DToFlat,
  eulerAnglesZYZ
} = __req("math/complex-matrix.js");
const { createLazyStateProxy } = __req("compat/state-proxy.js");
const { importQASM } = __req("parsers/qasm-parser.js");
const { importQuil } = __req("parsers/quil-parser.js");
const { importQobj } = __req("parsers/qobj-parser.js");
const { importIonq } = __req("parsers/ionq-parser.js");
const { importRaw, exportRaw } = __req("parsers/raw-serializer.js");
const { applyGateExportMetadata } = __req("exporters/gate-metadata.js");
const {
  exportToQASM,
  exportToQuil,
  exportJavaScript,
  exportToQiskit,
  exportToCudaQ,
  exportToQuEST,
  exportToPyquil,
  exportToAQASM,
  exportToCirq,
  exportToTFQ,
  exportToQSharp,
  exportToBraket
} = __req("exporters/code-exporters.js");
const {
  exportToIonq,
  exportQuirk,
  exportToQobj,
  exportToGenerator,
  getDefaultSVGThemes,
  getValidSVGTheme,
  exportToSVG
} = __req("exporters/json-svg-exporters.js");
const {
  ValidationError,
  UnsupportedOperationError,
  MemoryLimitError,
  NumericalValidationError,
  ExecutionTimeoutError
} = __req("errors.js");

let asyncWorkerExecutorFactory = null;
let asyncWebGPUExecutorFactory = null;

function registerAsyncBackends({ workerExecutor = null, webgpuExecutor = null }) {
  if (workerExecutor) asyncWorkerExecutorFactory = workerExecutor;
  if (webgpuExecutor) asyncWebGPUExecutorFactory = webgpuExecutor;
}

function binStr(n, len) {
  return n.toString(2).padStart(len, "0");
}

function reverseBitwise(n, len) {
  let out = 0;
  for (let b = 0; b < len; b++) {
    if (n & (1 << b)) out |= (1 << (len - 1 - b));
  }
  return out;
}

function generateGrayCode(numBits) {
  if (numBits <= 0) {
    throw new ValidationError("Cannot generate the gray code for less than 1 bit.");
  }
  const result = [0];
  for (let i = 0; i < numBits; i++) {
    const addBit = 1 << i;
    for (let j = result.length - 1; j >= 0; j--) {
      result.push(result[j] + addBit);
    }
  }
  return result.map((dec) => binStr(dec, numBits));
}

class QuantumCircuit {
  /**
   * @param {number} [numQubits=1]
   */
  constructor(numQubits) {
    this.basicGates = applyGateExportMetadata(createBasicGates());
    this._stateBuffer = new StateBuffer();
    this._stateProxy = createLazyStateProxy(this);
    this._customStateDict = null;
    this._engineOptions = {
      backend: "auto",
      precision: "float64",
      maxQubits: 26,
      maxMemoryBytes: undefined,
      fusion: true,
      fusionThreshold: 10,
      fusionMaxQubits: 4,
      parallelThreshold: 16,
      seed: undefined
    };
    this._rng = createRng(undefined);
    this.init(numQubits);
  }

  /**
   * Configure persistent simulation engine defaults on this circuit instance.
   * Defaults: `{ backend: "auto", precision: "float64", maxQubits: 26, fusion: true, fusionThreshold: 10, fusionMaxQubits: 4, parallelThreshold: 16 }`.
   * @param {object} [opts]
   * @returns {QuantumCircuit}
   */
  setEngineOptions(opts = {}) {
    Object.assign(this._engineOptions, opts);
    if ("seed" in opts) {
      this._rng = createRng(opts.seed);
    }
    return this;
  }

  static async ready() {
    await warmUpWasmAsync();
    return refineHostCapabilitiesAsync();
  }

  static capabilities() {
    return detectCapabilities();
  }

  get state() {
    if (this._customStateDict !== null) return this._customStateDict;
    return this._stateProxy;
  }

  set state(val) {
    if (val === this._stateProxy) {
      this._customStateDict = null;
      return;
    }
    if (val && typeof val === "object") {
      const keys = Object.keys(val);
      if (keys.length === 0) {
        this._customStateDict = null;
        if (this._stateBuffer && this._stateBuffer.view) {
          this._stateBuffer.view.fill(0);
        }
        return;
      }
      this._ensureStateAllocated();
      const view = this._stateBuffer.refreshView();
      view.fill(0);
      let bits = 0;
      for (const k of keys) {
        const idx = parseInt(k, 10);
        if (!Number.isInteger(idx) || idx < 0 || idx >= this._stateBuffer.numAmplitudes) {
          throw new ValidationError(`Invalid state amplitude index "${k}" for ${this.numQubits}-qubit circuit.`);
        }
        const raw = val[k];
        const c = typeof raw === "number" ? { re: raw, im: 0 }
          : isComplexValue(raw) ? raw
          : Array.isArray(raw) && raw.length === 2 ? { re: Number(raw[0]), im: Number(raw[1]) }
          : typeof raw === "string" ? toComplex(evalMathString(raw))
          : { re: 0, im: 0 };
        if (!Number.isFinite(c.re) || !Number.isFinite(c.im)) {
          throw new NumericalValidationError(`Non-finite initial amplitude at index ${k}.`);
        }
        view[idx * 2] = c.re;
        view[idx * 2 + 1] = c.im;
        if (c.re !== 0 || c.im !== 0) bits |= idx;
      }
      this.stateBits = bits;
      this._customStateDict = null;
    } else {
      this._customStateDict = null;
    }
  }

  getStatevectorView() {
    return this._stateBuffer ? this._stateBuffer.refreshView() : null;
  }

  dispose() {
    if (this._stateBuffer) {
      this._stateBuffer.dispose();
    }
    this.collapsed = [];
    this.prob = [];
  }

  defaultHybridOptions() {
    return {
      optimizer: "Powell",
      tolerance: 0.001,
      costFunction: { python: "", javascript: "" }
    };
  }

  defaultEncoderDecoderOptions() {
    return {
      functionName: "",
      inputEncoding: {
        type: "custom",
        customFunction: {
          python: 'def custom_encoder(input_data_row, input_encoding):\n    qasm = ""\n    qasm += "OPENQASM 2.0;\\n"\n    qasm += "include \\"qelib1.inc\\";\\n"\n\n    # ...\n\n    return qasm\n',
          javascript: 'function customEncoder(inputDataRow, inputEncoding) {\n    let qasm = "";\n    qasm += "OPENQASM 2.0;\\n";\n    qasm += "include \\"qelib1.inc\\";\\n";\n    \n    // ...\n    \n    return qasm;\n}\n'
        },
        qubitOffset: 0,
        colDefs: []
      },
      outputDecoding: {
        type: "custom",
        customFunction: {
          python: "def custom_decoder(counts, output_decoding):\n    output_data_row = {}\n\n    # ...\n    \n    return output_data_row\n",
          javascript: "function customDecoder(counts, outputDecoding) {\n    outputDataRow = {};\n    \n    // ...\n    \n    return outputDataRow;\n}\n"
        },
        qubitOffset: 0,
        colDefs: []
      },
      data: []
    };
  }

  init(numQubits, options = {}) {
    if (numQubits !== undefined && numQubits !== null) {
      if (typeof numQubits !== "number" || !Number.isInteger(numQubits) || numQubits < 0) {
        throw new ValidationError(`Invalid numQubits: ${numQubits}. Expected non-negative integer.`);
      }
    }
    this.numQubits = numQubits || 1;
    this.gates = [];
    this.partitionMap = [];
    this.partitionCount = 0;
    this.partitionInfo = {};
    this.params = [];
    this.options = {
      params: {},
      hybrid: false,
      hybridOptions: this.defaultHybridOptions(),
      encoderDecoder: false,
      encoderDecoderOptions: this.defaultEncoderDecoderOptions()
    };
    if (!options.keepCustomGates) {
      this.customGates = {};
    }
    this.cregs = {};
    this.collapsed = [];
    this.prob = [];
    this.measureResetsQubit = false;
    this.reverseBitOrder = false;
    this.lastRunArguments = { initialValues: null, options: null };
    this.clear();
  }

  clearGates() {
    this.gates = [];
    for (let i = 0; i < this.numQubits; i++) {
      this.gates.push([]);
    }
  }

  clear() {
    this.clearGates();
    this.initState();
  }

  _ensureStateAllocated(precision = this._engineOptions.precision, storageMode = "arraybuffer") {
    const sb = this._stateBuffer;
    if (
      sb.numQubits === this.numQubits &&
      sb.precision === precision &&
      sb.view &&
      (storageMode === "arraybuffer" || sb.storageType === storageMode)
    ) {
      return sb.refreshView();
    }
    const limits = {
      maxQubits: this._engineOptions.maxQubits,
      maxMemoryBytes: this._engineOptions.maxMemoryBytes
    };
    return sb.allocate(this.numQubits, precision, storageMode, limits);
  }

  resetState() {
    this._customStateDict = null;
    this.stateBits = 0;
    this.partitionCache = {};

    for (const creg of Object.keys(this.cregs)) {
      const len = this.cregs[creg].length || 0;
      this.cregs[creg] = new Array(len).fill(0);
    }

    this.collapsed = [];
    this.prob = [];
    this.stats = { duration: 0 };

    if (this._stateBuffer && this._stateBuffer.view) {
      this._stateBuffer.refreshView().fill(0);
    }
  }

  initState() {
    this.resetState();
    // Defer huge buffers for >16 qubits until run(), or allocate lightweight small buffers immediately
    if (this.numQubits <= 16) {
      this._ensureStateAllocated(this._engineOptions.precision || "float64", "arraybuffer");
      this._stateBuffer.initBasisState(0);
    } else if (this._stateBuffer.view && this._stateBuffer.numQubits === this.numQubits) {
      this._stateBuffer.initBasisState(0);
    } else {
      // Lightweight lazy |0> representation for unexecuted large circuits
      this._stateBuffer.dispose();
    }
  }

  _syncBufferReady(precision = null, storageMode = "arraybuffer") {
    const resolvedPrecision = precision || (this._stateBuffer.view ? this._stateBuffer.precision : (this._engineOptions.precision || "float64"));
    const wasEmpty = !this._stateBuffer.view || this._stateBuffer.numQubits !== this.numQubits;
    if (wasEmpty) {
      this._ensureStateAllocated(resolvedPrecision, storageMode);
      this._stateBuffer.initBasisState(0);
    } else if (
      (precision !== null && this._stateBuffer.precision !== resolvedPrecision) ||
      (storageMode !== "arraybuffer" && this._stateBuffer.storageType !== storageMode)
    ) {
      // Copy existing state into required precision / WASM / shared memory
      const oldView = this._stateBuffer.refreshView();
      const snapshot = new Float64Array(oldView);
      const targetMode = storageMode !== "arraybuffer" ? storageMode : (this._stateBuffer.storageType === "none" ? "arraybuffer" : this._stateBuffer.storageType);
      this._stateBuffer.allocate(this.numQubits, resolvedPrecision, targetMode, this._engineOptions);
      const newView = this._stateBuffer.refreshView();
      newView.set(snapshot);
    }
    return this._stateBuffer.refreshView();
  }

  formatComplex(complex, options) {
    if (typeof complex === "number") return formatComplex2(complex, 0, options);
    const c = toComplex(complex);
    return formatComplex2(c.re, c.im, options);
  }

  multiplySquareMatrices(m1, m2) { return multiplySquareMatrices(m1, m2); }
  isIdentityMatrix(m, precision) { return isIdentityMatrix(m, precision); }
  isUnitaryMatrix(U, precision) { return isUnitaryMatrix(U, precision); }
  isHermitianMatrix(H, precision) { return isHermitianMatrix(H, precision); }
  matrixDiff(m1, m2) { return matrixDiff(m1, m2); }
  parseMathString(str) { return parseMathString(str); }
  evalMathString(str, vars) { return evalMathString(str, vars); }
  eulerAnglesZYZ(M) { return eulerAnglesZYZ(M); }

  parseMatrix(M, vars) {
    const A = typeof M === "string" ? evalMathString(M, vars) : M;
    return A.map((row) => {
      if (Array.isArray(row)) {
        return row.map((val) => (typeof val === "string" ? evalMathString(val, vars) : val));
      }
      return typeof row === "string" ? evalMathString(row, vars) : row;
    });
  }

  matrixHasComplexElement(M) {
    const isComplexObj = (cell) => Boolean(
      cell && typeof cell === "object" &&
      ((cell.mathjs === "Complex") || (cell.type === "Complex") || isComplexValue(cell))
    );
    for (const row of M) {
      if (Array.isArray(row)) {
        if (row.some(isComplexObj)) return true;
      } else if (isComplexObj(row)) {
        return true;
      }
    }
    return false;
  }

  matrixZeroImagToReal(M) {
    const isZeroImagObj = (cell) => Boolean(
      cell && typeof cell === "object" &&
      ((cell.mathjs === "Complex") || (cell.type === "Complex") || isComplexValue(cell)) &&
      (cell.im === 0 || !cell.im)
    );
    for (let r = 0; r < M.length; r++) {
      const row = M[r];
      if (Array.isArray(row)) {
        for (let c = 0; c < row.length; c++) {
          if (isZeroImagObj(row[c])) row[c] = row[c].re;
        }
      } else if (isZeroImagObj(row)) {
        M[r] = row.re;
      }
    }
    return M;
  }

  stringifyMatrix(M, options = {}) {
    const A = M?.toArray ? M.toArray() : M;
    const opts = options || {};
    const forceComplex = opts.fixedWidth ? this.matrixHasComplexElement(A) : false;

    const formatCell = (el) => {
      if (el && typeof el === "object" && ((el.mathjs === "Complex") || (el.type === "Complex") || isComplexValue(el))) {
        return formatComplex2(el.re, el.im, opts);
      }
      if (typeof el === "string") {
        return opts.csv ? `"${el}"` : el;
      }
      return forceComplex ? formatComplex2(el, 0, opts) : formatFloat(el, opts);
    };

    let str = opts.csv ? "" : "[";
    A.forEach((row, rowIndex) => {
      if (!opts.csv) {
        if (rowIndex > 0) str += ",";
        str += opts.minify ? " " : "\n  ";
      } else if (rowIndex > 0) {
        str += "\n";
      }
      if (Array.isArray(row)) {
        const inner = row.map(formatCell).join(opts.csv ? "," : ", ");
        str += opts.csv ? inner : `[${inner}]`;
      } else {
        str += formatCell(row);
      }
    });
    if (!opts.csv) {
      if (A.length) str += opts.minify ? " " : "\n";
      str += "]";
    }
    return str;
  }

  matrixRe(U) {
    return U.map((row) => Array.isArray(row)
      ? row.map((c) => (c && typeof c === "object" ? c.re : c))
      : (row && typeof row === "object" ? row.re : row));
  }

  matrixIm(U) {
    return U.map((row) => Array.isArray(row)
      ? row.map((c) => (c && typeof c === "object" ? (c.im || 0) : 0))
      : (row && typeof row === "object" ? (row.im || 0) : 0));
  }

  matrixAbs(U) {
    const absCell = (c) => (c && typeof c === "object" ? Math.hypot(c.re, c.im || 0) : Math.abs(c));
    return U.map((row) => (Array.isArray(row) ? row.map(absCell) : absCell(row)));
  }

  matrixArg(U) {
    const argCell = (c) => (c && typeof c === "object" ? Math.atan2(c.im || 0, c.re) : (c < 0 ? Math.PI : 0));
    return U.map((row) => (Array.isArray(row) ? row.map(argCell) : argCell(row)));
  }

  eigenvalues2x2(A) {
    const M = this.parseMatrix(A);
    const x = complexAdd(M[0][0], M[1][1]);
    const diff = complexSub(M[0][0], M[1][1]);
    const disc = complexAdd(complexMul(4, complexMul(M[0][1], M[1][0])), complexPow(diff, 2));
    const sq = complexPow(disc, 0.5);
    return [complexDiv(complexAdd(x, sq), 2), complexDiv(complexSub(x, sq), 2)];
  }

  numAmplitudes(onlyPossible) {
    const total = Math.pow(2, this.numQubits);
    if (!onlyPossible) return total;
    if (!this._stateBuffer || !this._stateBuffer.view) return 1; // |0>
    const view = this._stateBuffer.refreshView();
    let count = 0;
    for (let i = 0; i < this._stateBuffer.numAmplitudes; i++) {
      const r = roundFloat(view[i * 2], 14);
      const im = roundFloat(view[i * 2 + 1], 14);
      if (r || im) count++;
    }
    return count;
  }

  numCols() {
    return this.gates.length && this.gates[0] ? this.gates[0].length : 0;
  }

  numGates(decompose) {
    let target = this;
    if (decompose) {
      target = new QuantumCircuit();
      target.load(this.save(true));
    }
    let count = 0;
    const cols = target.numCols();
    for (let col = 0; col < cols; col++) {
      for (let wire = 0; wire < target.numQubits; wire++) {
        const g = target.getGateAt(col, wire);
        if (g && g.connector === 0) count++;
      }
    }
    return count;
  }

  isEmptyCell(col, wire) {
    if (this.gates[wire] && this.gates[wire][col]) return false;
    for (let w = 0; w < this.numQubits; w++) {
      const gate = this.getGateAt(col, w);
      if (gate) {
        if (
          gate.name === "measure" ||
          (gate.options && gate.options.condition && gate.options.condition.creg) ||
          (Math.min(...gate.wires) < wire && Math.max(...gate.wires) > wire)
        ) {
          return false;
        }
      }
    }
    return true;
  }

  isEmptyPlace(col, wires, usingCregs) {
    let minWire = Math.min(...wires);
    let maxWire = Math.max(...wires);
    if (usingCregs && this.numQubits - 1 > maxWire) {
      maxWire = this.numQubits - 1;
    }
    for (let wire = minWire; wire <= maxWire; wire++) {
      if (!this.isEmptyCell(col, wire)) return false;
    }
    return true;
  }

  lastNonEmptyPlace(wires, usingCregs) {
    let col = this.numCols();
    let minWire = Math.min(...wires);
    let maxWire = Math.max(...wires);
    if (usingCregs && this.numQubits - 1 > maxWire) {
      maxWire = this.numQubits - 1;
    }
    while (col--) {
      for (let wire = minWire; wire <= maxWire; wire++) {
        if (!this.isEmptyCell(col, wire)) return col;
      }
    }
    return -1;
  }

  insertColumn(colIndex = 0) {
    for (let i = 0; i < this.numQubits; i++) {
      this.gates[i].splice(colIndex, 0, null);
    }
  }

  randomString(len = 17) {
    let charset = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
    let text = charset.charAt(Math.floor(Math.random() * charset.length));
    charset += "0123456789";
    for (let i = 0; i < len; i++) {
      text += charset.charAt(Math.floor(Math.random() * charset.length));
    }
    return text;
  }

  addGate(gateName, column, wires, options) {
    if (typeof gateName !== "string" || !gateName.length) {
      throw new ValidationError(`Invalid gate name: "${gateName}".`);
    }
    const wireList = Array.isArray(wires) ? wires.slice(0) : [wires];
    if (!wireList.length) {
      throw new ValidationError(`Gate "${gateName}" requires at least one wire index.`);
    }
    for (const w of wireList) {
      if (typeof w !== "number" || !Number.isInteger(w) || w < 0) {
        throw new ValidationError(`Invalid qubit wire index "${w}" for gate "${gateName}".`);
      }
    }
    if (new Set(wireList).size !== wireList.length) {
      throw new ValidationError(`Gate "${gateName}" has duplicate qubit wire indices.`);
    }
    const bg = this.basicGates[gateName];
    if (bg) {
      const expected = gateName === "measure" || gateName === "reset"
        ? 1
        : (bg.matrix && bg.matrix.length ? Math.round(Math.log2(bg.matrix.length)) : 0);
      if (expected > 0 && wireList.length !== expected) {
        throw new ValidationError(`Gate "${gateName}" expects ${expected} wire(s), got ${wireList.length}.`);
      }
    }
    if (typeof column !== "number" || !Number.isInteger(column)) {
      throw new ValidationError(`Invalid column index "${column}".`);
    }

    if (column < 0) {
      const usesCreg = gateName === "measure" || Boolean(options && options.condition && options.condition.creg);
      column = this.lastNonEmptyPlace(wireList, usesCreg) + 1;
    }

    const id = this.randomString();
    for (let connector = 0; connector < wireList.length; connector++) {
      const wire = wireList[connector];
      if (wire + 1 > this.numQubits) {
        this.numQubits = wire + 1;
      }
      while (this.gates.length < this.numQubits) {
        this.gates.push([]);
      }
      const neededCols = Math.max(this.numCols(), column + 1);
      for (let i = 0; i < this.gates.length; i++) {
        while (this.gates[i].length < neededCols) {
          this.gates[i].push(null);
        }
      }

      const gate = {
        id,
        name: gateName,
        connector,
        options: options || {}
      };

      if (options && options.creg && options.creg.name && options.creg.bit !== undefined) {
        let cregBit = parseInt(options.creg.bit || 0, 10);
        if (Number.isNaN(cregBit)) cregBit = 0;
        const existingCreg = this.cregs[options.creg.name] || [];
        const currentValue = existingCreg.length > cregBit ? existingCreg[cregBit] : 0;
        this.setCregBit(options.creg.name, cregBit, currentValue);
      }

      this.gates[wire][column] = gate;
    }
    return id;
  }

  appendGate(gateName, wires, options) {
    return this.addGate(gateName, -1, wires, options);
  }

  insertGate(gateName, column, wires, options) {
    const wireList = Array.isArray(wires) ? wires.slice(0) : [wires];
    const usesCreg = Boolean(gateName === "measure" || (options && options.condition && options.condition.creg));
    if (column < 0) {
      column = this.lastNonEmptyPlace(wireList, usesCreg) + 1;
    }
    for (const wire of wireList) {
      if (wire + 1 > this.numQubits) this.numQubits = wire + 1;
      while (this.gates.length < this.numQubits) this.gates.push([]);
      const neededCols = Math.max(this.numCols(), column + 1);
      for (let i = 0; i < this.gates.length; i++) {
        while (this.gates[i].length < neededCols) this.gates[i].push(null);
      }
    }
    if (!this.isEmptyPlace(column, wireList, usesCreg)) {
      this.insertColumn(column);
    }
    return gateName ? this.addGate(gateName, column, wireList, options) : null;
  }

  insertSpace(column, wires) {
    return this.insertGate(null, column, wires, null);
  }

  removeGateAt(column, wire) {
    if (!this.gates[wire]) return;
    const gate = this.gates[wire][column];
    if (!gate) return;
    const id = gate.id;
    for (let w = 0; w < this.gates.length; w++) {
      const cell = this.gates[w][column];
      if (cell && cell.id === id) this.gates[w][column] = null;
    }
  }

  removeGate(gateId) {
    const pos = this.getGatePosById(gateId);
    if (pos && pos.col >= 0 && pos.wires.length) {
      this.removeGateAt(pos.col, pos.wires[0]);
    }
  }

  addMeasure(wire, creg, cbit) {
    this.addGate("measure", -1, wire, { creg: { name: creg, bit: cbit } });
  }

  appendCircuit(circuit) {
    const colOffset = this.numCols();
    const numCols = circuit.numCols();
    for (let col = 0; col < numCols; col++) {
      for (let wire = 0; wire < circuit.numQubits; wire++) {
        const gate = circuit.getGateAt(col, wire);
        if (gate && gate.connector === 0) {
          if (!this.basicGates[gate.name] && circuit.customGates[gate.name]) {
            this.registerGate(gate.name, circuit.customGates[gate.name]);
          }
          this.addGate(gate.name, col + colOffset, gate.wires, gate.options);
        }
      }
    }
  }

  removeTrailingColumns() {
    for (let col = this.numCols() - 1; col >= 0; col--) {
      for (let w = 0; w < this.numQubits; w++) {
        if (this.gates[w][col]) return;
      }
      for (let w = 0; w < this.numQubits; w++) this.gates[w].pop();
    }
  }

  removeLeadingColumns() {
    let emptyCount = 0;
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) {
      let empty = true;
      for (let w = 0; w < this.numQubits; w++) {
        if (this.gates[w][col]) { empty = false; break; }
      }
      if (!empty) break;
      emptyCount++;
    }
    for (let i = 0; i < emptyCount; i++) {
      for (let w = 0; w < this.numQubits; w++) this.gates[w].shift();
    }
  }

  removeTrailingRows() {
    const cols = this.numCols();
    for (let w = this.numQubits - 1; w >= 0; w--) {
      for (let col = 0; col < cols; col++) {
        if (this.gates[w][col]) return;
      }
      this.gates.pop();
      this.numQubits--;
    }
  }

  removeQubit(wire) {
    if (!this.gates[wire]) return;
    this.resetState();
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) this.removeGateAt(col, wire);
    for (let w = wire + 1; w < this.numQubits; w++) {
      this.gates[w - 1] = this.gates[w];
    }
    this.gates.pop();
    this.numQubits--;
  }

  flipVertically() {
    this.resetState();
    const cols = this.numCols();
    const last = this.numQubits - 1;
    for (let w = 0; w < this.numQubits / 2; w++) {
      for (let col = 0; col < cols; col++) {
        const tmp = this.gates[w][col];
        this.gates[w][col] = this.gates[last - w][col];
        this.gates[last - w][col] = tmp;
      }
    }
  }

  flipHorizontally() {
    this.resetState();
    const cols = this.numCols();
    const last = cols - 1;
    for (let w = 0; w < this.numQubits; w++) {
      for (let col = 0; col < cols / 2; col++) {
        const tmp = this.gates[w][col];
        this.gates[w][col] = this.gates[w][last - col];
        this.gates[w][last - col] = tmp;
      }
    }
  }

  getGateDef(name) {
    return this.basicGates[name] || this.customGates[name];
  }

  getRawGate(gate, gateOptions, globalOptions) {
    const rawGlobals = globalOptions?.params || this.options?.params || {};
    const globalVars = {};
    for (const [k, v] of Object.entries(rawGlobals)) {
      globalVars[k] = evalMathString(v);
    }

    for (const [name, def] of Object.entries(this.basicGates)) {
      if (def === gate) {
        return getRawGateMatrix2D(name, def, gateOptions, globalVars);
      }
    }

    // Fallback expression evaluation for user-defined matrix gates
    const params = gateOptions?.params || {};
    const vars = {};
    (gate.params || []).forEach((pName, idx) => {
      const raw = Array.isArray(params) ? params[idx] : params[pName];
      vars[pName] = evalMathString(raw, globalVars);
    });
    return gate.matrix.map((row) => row.map((item) => (typeof item === "string" ? evalMathString(item, vars) : item)));
  }

  applyTransform(U, qubits) {
    if (!Array.isArray(U) || !U.length) {
      throw new ValidationError("applyTransform requires a non-empty unitary matrix.");
    }
    if (!Array.isArray(qubits) || !qubits.length) {
      throw new ValidationError("applyTransform requires target qubits array.");
    }
    const flatMSB = matrix2DToFlat(U);
    const mapped = qubits.map((w) => {
      if (!Number.isInteger(w) || w < 0 || w >= this.numQubits) {
        throw new ValidationError(`Invalid qubit index ${w} in applyTransform.`);
      }
      return this.reverseBitOrder ? (this.numQubits - 1) - w : w;
    });
    const lsbQubits = mapped.reverse();
    const view = this._syncBufferReady(null, "arraybuffer");
    applyOpOnViewJS({ kind: "matn", qubits: lsbQubits, mat: flatMSB }, view, this.numQubits);
    this.collapsed = [];
    this.prob = [];
  }

  resetQubit(wire, value = 0) {
    if (!Number.isInteger(wire) || wire < 0 || wire >= this.numQubits) {
      throw new ValidationError(`Invalid qubit index ${wire} in resetQubit.`);
    }
    const view = this._syncBufferReady(null, "arraybuffer");
    const q = this.reverseBitOrder ? (this.numQubits - 1) - wire : wire;
    applyResetQubit(view, this.numQubits, q, value ? 1 : 0);
    this.collapsed = [];
    this.prob = [];
  }

  applyGate(gateName, column, wires, options = {}) {
    const wireList = Array.isArray(wires) ? wires : [wires];
    if (gateName === "measure") {
      if (!options || !options.creg) {
        throw new ValidationError('Error: "measure" gate requires destination.');
      }
      const value = this.measure(wireList[0], options.creg.name, options.creg.bit);
      let doReset = this.measureResetsQubit;
      if (!doReset && column >= 0) {
        for (let col = column; col < this.numCols() && !doReset; col++) {
          const fromRow = col === column ? wireList[0] : 0;
          for (let row = fromRow; row < this.numQubits; row++) {
            const g = this.gates[row]?.[col];
            if (g && g.name !== "measure") { doReset = true; break; }
          }
        }
      }
      if (doReset) this.resetQubit(wireList[0], value);
      return;
    }
    if (gateName === "reset") {
      this.resetQubit(wireList[0], 0);
      return;
    }
    if (gateName === "barrier") return;

    const gate = this.basicGates[gateName];
    if (!gate) {
      throw new UnsupportedOperationError(`Unknown gate "${gateName}".`);
    }
    const rawGate = this.getRawGate(gate, options);
    this.applyTransform(rawGate, wireList);
  }

  transformMatrix(totalQubits, U, targetQubits, endianness) {
    const targets = targetQubits.slice(0);
    const reverseBits = !endianness ? !this.reverseBitOrder : endianness === "big";
    if (reverseBits) {
      for (let i = 0; i < targets.length; i++) targets[i] = (totalQubits - 1) - targets[i];
    }
    targets.reverse();

    const unused = [];
    for (let i = 0; i < totalQubits; i++) {
      if (!targets.includes(i)) unused.push(i);
    }
    const unusedSpace = 1 << unused.length;
    const getElMask = (el) => {
      let res = 0;
      targets.forEach((qubit, idx) => { if (el & (1 << idx)) res |= (1 << qubit); });
      return res;
    };
    let incMask = 0;
    targets.forEach((q) => { incMask |= (1 << q); });
    incMask += 1;
    let notMask = 0;
    unused.forEach((q) => { notMask |= (1 << q); });

    const dim = 1 << totalQubits;
    const T = Array.from({ length: dim }, () => new Array(dim).fill(0));
    const counterMask = getElMask(0);

    for (let elrow = 0; elrow < U.length; elrow++) {
      const rowmask = getElMask(elrow);
      for (let elcol = 0; elcol < U[elrow].length; elcol++) {
        const colmask = getElMask(elcol);
        const uval = U[elrow][elcol];
        if (uval && (typeof uval !== "object" || uval.re || uval.im)) {
          let toothless = counterMask;
          let counter = unusedSpace;
          let col = colmask;
          while (counter--) {
            const row = toothless | rowmask;
            T[row][col] = uval;
            toothless = (toothless + incMask) & notMask;
            col = toothless | colmask;
          }
        }
      }
    }
    return T;
  }

  circuitMatrix(endianness) {
    const decomposed = new QuantumCircuit();
    decomposed.load(this.save(true));
    if (decomposed.gotClassicalControl()) return [];

    let matrix = [];
    for (let col = decomposed.numCols() - 1; col >= 0; col--) {
      for (let wire = decomposed.numQubits - 1; wire >= 0; wire--) {
        const gate = decomposed.getGateAt(col, wire);
        if (gate && gate.connector === 0) {
          const gateDef = decomposed.basicGates[gate.name];
          if (!gateDef) throw new UnsupportedOperationError(`Unknown gate "${gate.name}"`);
          if (gateDef.matrix && gateDef.matrix.length) {
            const rawGate = decomposed.getRawGate(gateDef, gate.options);
            const U = decomposed.transformMatrix(decomposed.numQubits, rawGate, gate.wires, endianness);
            matrix = !matrix.length ? U : this.multiplySquareMatrices(matrix, U);
          }
        }
      }
    }
    return matrix;
  }

  setCombinedState(combineList) {
    let totalQubits = 0;
    for (const item of combineList) {
      for (const dest of item.wires) {
        if (dest + 1 > totalQubits) totalQubits = dest + 1;
      }
    }
    const bitMaps = combineList.map((item) =>
      item.wires.map((dest, src) => ({
        and: 1 << ((totalQubits - 1) - dest),
        or: 1 << ((item.circuit.numQubits - 1) - src)
      }))
    );
    const n3 = 1 << totalQubits;
    if (this.numQubits < totalQubits) {
      this.numQubits = totalQubits;
      while (this.gates.length < this.numQubits) this.gates.push(new Array(this.numCols()).fill(null));
    }
    this.resetState();
    const view = this._ensureStateAllocated(this._engineOptions.precision || "float64", "arraybuffer");
    view.fill(0);

    for (let a3 = 0; a3 < n3; a3++) {
      let accR = 1;
      let accI = 0;
      let valid = true;
      for (let idx = 0; idx < combineList.length; idx++) {
        const map = bitMaps[idx];
        let a1 = 0;
        for (const m of map) {
          if (a3 & m.and) a1 |= m.or;
        }
        const itemC = combineList[idx].circuit;
        const s1 = itemC.state[a1];
        if (!s1) { valid = false; break; }
        const c1 = toComplex(s1);
        const nr = accR * c1.re - accI * c1.im;
        const ni = accR * c1.im + accI * c1.re;
        accR = nr; accI = ni;
      }
      if (valid && (accR || accI)) {
        view[a3 * 2] = accR;
        view[a3 * 2 + 1] = accI;
      }
    }
  }

  _setCombinedState(c1, c2, options = {}) {
    const wireMap = options.wireMap || {
      c1: Array.from({ length: c1.numQubits }, (_, i) => i),
      c2: Array.from({ length: c2.numQubits }, (_, i) => i + c1.numQubits)
    };
    const combineList = [
      { circuit: c1, wires: wireMap.c1 },
      { circuit: c2, wires: wireMap.c2 }
    ];
    let q3 = 0;
    for (const w of wireMap.c1) if (w + 1 > q3) q3 = w + 1;
    for (const w of wireMap.c2) if (w + 1 > q3) q3 = w + 1;
    const used = new Set([...wireMap.c1, ...wireMap.c2]);
    const unusedWires = [];
    for (let i = 0; i < q3; i++) {
      if (!used.has(i)) unusedWires.push(i);
    }
    if (unusedWires.length) {
      combineList.push({ circuit: new QuantumCircuit(unusedWires.length), wires: unusedWires });
    }
    this.setCombinedState(combineList);
  }

  appendQubits(numQubits) {
    const c = new QuantumCircuit(numQubits);
    const oldN = this.numQubits;
    this.setCombinedState([
      { circuit: this, wires: Array.from({ length: oldN }, (_, i) => i) },
      { circuit: c, wires: Array.from({ length: numQubits }, (_, i) => oldN + i) }
    ]);
  }

  /**
   * Prepare initial statevector in `stateBuffer` from `initialValues` and `options`.
   */
  _initializeRunState(initialValues, options, precision, storageMode) {
    if (!options.continue) {
      this.initState();
      this.stats.duration = 0;
    }

    const view = this._syncBufferReady(precision, storageMode);

    if (options.initialState) {
      view.fill(0);
      if (Array.isArray(options.initialState) || ArrayBuffer.isView(options.initialState)) {
        const len = options.initialState.length;
        const maxLen = this._stateBuffer.numAmplitudes;
        const isTypedInterleaved = ArrayBuffer.isView(options.initialState);
        if ((!isTypedInterleaved && len > maxLen) || (isTypedInterleaved && len > maxLen * 2)) {
          throw new ValidationError(
            `initialState length ${len} exceeds statevector dimension ${isTypedInterleaved ? maxLen * 2 : maxLen} for ${this.numQubits} qubits.`
          );
        }
        if (isTypedInterleaved && len === maxLen * 2) {
          for (let i = 0; i < len; i++) {
            const v = options.initialState[i];
            if (!Number.isFinite(v)) throw new NumericalValidationError(`Non-finite value in initialState at index ${i}.`);
            view[i] = v;
          }
        } else {
          for (let i = 0; i < len; i++) {
            const raw = options.initialState[i];
            let re = 0, im = 0;
            if (typeof raw === "number") re = raw;
            else if (Array.isArray(raw) && raw.length === 2) { re = Number(raw[0]); im = Number(raw[1]); }
            else if (typeof raw === "string") {
              const ev = evalMathString(raw);
              if (typeof ev === "number") re = ev; else { re = ev.re; im = ev.im; }
            } else if (isComplexValue(raw)) { re = raw.re; im = raw.im; }
            else throw new ValidationError(`Invalid amplitude at initialState[${i}].`);
            if (!Number.isFinite(re) || !Number.isFinite(im)) {
              throw new NumericalValidationError(`Non-finite initial amplitude at index ${i}.`);
            }
            view[i * 2] = re;
            view[i * 2 + 1] = im;
          }
        }
      } else if (typeof options.initialState === "object") {
        this.state = options.initialState;
      } else {
        throw new ValidationError("options.initialState must be an Array, TypedArray, or state dictionary.");
      }

      // Verify state normalization when explicitly provided
      let norm = 0;
      for (let i = 0; i < view.length; i++) norm += view[i] * view[i];
      if (!Number.isFinite(norm) || norm <= 0) {
        throw new NumericalValidationError(`Invalid initialState norm (${norm}). Statevector must be normalized.`);
      }
    } else if (!options.continue) {
      if (initialValues) {
        if (!Array.isArray(initialValues)) {
          throw new ValidationError("initialValues must be an array of 0/1 values.");
        }
        let basisIdx = 0;
        for (let wire = 0; wire < this.numQubits; wire++) {
          if (initialValues[wire]) {
            const bit = this.reverseBitOrder ? (this.numQubits - 1) - wire : wire;
            basisIdx += Math.pow(2, bit);
          }
        }
        this._stateBuffer.initBasisState(basisIdx);
      } else {
        this._stateBuffer.initBasisState(0);
      }
      return;
    }

    if (initialValues && (options.continue || options.initialState)) {
      for (let wire = 0; wire < this.numQubits; wire++) {
        if (initialValues[wire]) {
          const bit = this.reverseBitOrder ? (this.numQubits - 1) - wire : wire;
          applyX(this._stateBuffer.refreshView(), this.numQubits, bit);
        }
      }
    }
  }

  _executeOpsSync(irOps, executor, options) {
    const hasCallbacks = Boolean(options.onGate || options.onColumn);
    const timeoutMs = typeof options.timeoutMs === "number" ? options.timeoutMs : 0;
    const signal = options.signal || null;
    const startWall = performance.now();
    let gateCounter = 0;
    let lastCol = -1;

    for (let idx = 0; idx < irOps.length; idx++) {
      if (signal && signal.aborted) {
        throw new ExecutionTimeoutError("Circuit execution aborted by AbortSignal.");
      }
      if (timeoutMs > 0 && (idx & 15) === 0 && (performance.now() - startWall) > timeoutMs) {
        throw new ExecutionTimeoutError(`Circuit execution exceeded timeout of ${timeoutMs}ms.`);
      }

      const op = irOps[idx];

      if (hasCallbacks && op.col >= 0 && op.col !== lastCol) {
        if (lastCol >= 0 && options.onColumn) options.onColumn(lastCol);
        lastCol = op.col;
      }

      let executeOp = true;
      if (op.condition && op.condition.creg) {
        executeOp = this.getCregValue(op.condition.creg) === op.condition.value;
      }

      if (executeOp) {
        if (op.kind === "measure") {
          const val = this.measure(op.wire, op.creg, op.cbit);
          if (op.doReset) {
            applyResetQubit(this._stateBuffer.refreshView(), this.numQubits, op.q, val);
            this.collapsed = [];
            this.prob = [];
          }
        } else if (op.kind === "reset") {
          applyResetQubit(this._stateBuffer.refreshView(), this.numQubits, op.q, 0);
          this.collapsed = [];
          this.prob = [];
        } else if (op.kind !== "nop" && op.kind !== "barrier") {
          executor.applyOp(op, this._stateBuffer);
          this.collapsed = [];
          this.prob = [];
        }
      }

      if (hasCallbacks && op.col >= 0) {
        gateCounter++;
        if (options.onGate) options.onGate(op.col, op.wire, gateCounter);
      }
    }

    if (hasCallbacks && lastCol >= 0 && options.onColumn) {
      options.onColumn(lastCol);
    }
  }

  /**
   * Synchronous circuit execution (`js`, `wasm`, `wasm-simd`).
   * For multi-threaded `wasm-threads` or `webgpu`, use `runAsync()`.
   */
  run(initialValues, options = {}) {
    this.lastRunArguments = { initialValues, options };
    options = options || {};

    if (options.strictMode !== undefined) {
      this.measureResetsQubit = !!options.strictMode;
    }
    if (options.seed !== undefined) {
      this._engineOptions.seed = options.seed;
      this._rng = createRng(options.seed);
    } else if (this._engineOptions.seed !== undefined) {
      this._rng = createRng(this._engineOptions.seed);
    }

    const precision = options.precision || this._engineOptions.precision || "float64";
    const requestedBackend = options.backend || this._engineOptions.backend || "auto";
    const hasCallbacks = Boolean(options.onGate || options.onColumn);

    const rawIR = compileCircuitToIR(this, options);
    const irOps = optimizeIR(rawIR, this.numQubits, {
      fusion: options.fusion !== undefined ? options.fusion : this._engineOptions.fusion,
      fusionThreshold: options.fusionThreshold ?? this._engineOptions.fusionThreshold,
      fusionMaxQubits: options.fusionMaxQubits ?? this._engineOptions.fusionMaxQubits,
      preserveCallbacks: hasCallbacks
    });

    const selection = selectBackend({
      numQubits: this.numQubits,
      opCount: irOps.length,
      isAsync: false,
      precision,
      requestedBackend,
      parallelThreshold: options.parallelThreshold ?? this._engineOptions.parallelThreshold
    });

    const startDate = new Date();
    const t0 = performance.now();

    this._initializeRunState(initialValues, options, precision, selection.storageMode);
    this.stats.start = startDate;
    const executor = createSyncExecutor(selection.backend);
    this._executeOpsSync(irOps, executor, options);

    const t1 = performance.now();
    this.stats.end = new Date();
    this.stats.duration += Math.round((t1 - t0) * 1000) / 1000;
    this.stats.backend = selection.backend;
    this.stats.backendReason = selection.reason;
    this.stats.originalOps = rawIR.length;
    this.stats.optimizedOps = irOps.length;
    this.stats.memoryBytes = this._stateBuffer.numAmplitudes * (precision === "float64" ? 16 : 8);

    // Cache compiled IR for fast dynamic multishot re-execution
    this._lastCompiledIR = irOps;
    this._lastExecutor = executor;
    this._lastPrecision = precision;
    this._lastStorageMode = selection.storageMode;
  }

  /**
   * Asynchronous circuit execution unlocking Web Workers (wasm-threads) and WebGPU backends.
   */
  async runAsync(initialValues, options = {}) {
    this.lastRunArguments = { initialValues, options };
    options = options || {};

    if (options.strictMode !== undefined) {
      this.measureResetsQubit = !!options.strictMode;
    }
    if (options.seed !== undefined) {
      this._engineOptions.seed = options.seed;
      this._rng = createRng(options.seed);
    } else if (this._engineOptions.seed !== undefined) {
      this._rng = createRng(this._engineOptions.seed);
    }

    await refineHostCapabilitiesAsync();
    const precision = options.precision || this._engineOptions.precision || "float64";
    const requestedBackend = options.backend || this._engineOptions.backend || "auto";
    const hasCallbacks = Boolean(options.onGate || options.onColumn);

    const rawIR = compileCircuitToIR(this, options);
    const caps = detectCapabilities();
    const mayUseWebGPU = Boolean(asyncWebGPUExecutorFactory) && (
      requestedBackend === "webgpu" ||
      (requestedBackend === "auto" && precision === "float32" && caps.webgpuAvailable && this.numQubits >= 16)
    );
    const defaultFusionMaxQ = mayUseWebGPU ? Math.min(2, this._engineOptions.fusionMaxQubits) : this._engineOptions.fusionMaxQubits;
    const irOps = optimizeIR(rawIR, this.numQubits, {
      fusion: options.fusion !== undefined ? options.fusion : this._engineOptions.fusion,
      fusionThreshold: options.fusionThreshold ?? this._engineOptions.fusionThreshold,
      fusionMaxQubits: options.fusionMaxQubits ?? defaultFusionMaxQ,
      maxDiagQubits: mayUseWebGPU ? 2 : undefined,
      preserveCallbacks: hasCallbacks
    });

    const selection = selectBackend({
      numQubits: this.numQubits,
      opCount: irOps.length,
      isAsync: true,
      precision,
      requestedBackend,
      parallelThreshold: options.parallelThreshold ?? this._engineOptions.parallelThreshold,
      hasWorkerPool: Boolean(asyncWorkerExecutorFactory),
      hasWebGPUExecutor: Boolean(asyncWebGPUExecutorFactory)
    });

    await ensureBackendReadyAsync(selection.backend);

    const startDate = new Date();
    const t0 = performance.now();

    this._initializeRunState(initialValues, options, precision, selection.storageMode);
    this.stats.start = startDate;

    if (selection.backend === "webgpu" && asyncWebGPUExecutorFactory) {
      const gpuExec = await asyncWebGPUExecutorFactory();
      await gpuExec.executeCircuit(irOps, this._stateBuffer, options, this);
    } else if (selection.backend === "wasm-threads" && asyncWorkerExecutorFactory) {
      const workerExec = await asyncWorkerExecutorFactory();
      await workerExec.executeCircuit(irOps, this._stateBuffer, options, this);
    } else {
      const executor = createSyncExecutor(selection.backend);
      this._executeOpsSync(irOps, executor, options);
      this._lastExecutor = executor;
    }

    const t1 = performance.now();
    this.stats.end = new Date();
    this.stats.duration += Math.round((t1 - t0) * 1000) / 1000;
    this.stats.backend = selection.backend;
    this.stats.backendReason = selection.reason;
    this.stats.originalOps = rawIR.length;
    this.stats.optimizedOps = irOps.length;
    this.stats.memoryBytes = this._stateBuffer.numAmplitudes * (precision === "float64" ? 16 : 8);
    this._lastCompiledIR = irOps;
    this._lastPrecision = precision;
    this._lastStorageMode = selection.storageMode;
  }

  continue() {
    this.run(null, { continue: true });
  }

  stateAsArray(onlyPossible, skipItems = 0, blockSize, reverseBits) {
    const numAmplitudes = this.numAmplitudes();
    const view = this._syncBufferReady(null, "arraybuffer");
    const effectiveBlock = blockSize || (onlyPossible ? this.numAmplitudes(true) : numAmplitudes);
    const out = [];
    let count = 0;

    for (let i = 0; i < numAmplitudes; i++) {
      const ampIndex = reverseBits ? reverseBitwise(i, this.numQubits) : i;
      const re = roundFloat(view[ampIndex * 2], 14);
      const im = roundFloat(view[ampIndex * 2 + 1], 14);
      const amplitude = new ComplexValue(re, im);

      if (!onlyPossible || re || im) {
        if (count >= skipItems) {
          const indexBinStr = i.toString(2).padStart(this.numQubits, "0");
          const amplitudeStr = this.formatComplex(amplitude, { fixedWidth: true, decimalPlaces: 8, iotaChar: "i" });
          const magnitude = re * re + im * im;
          const chance = magnitude * 100;
          const chanceStr = chance.toFixed(5);
          const phase = Math.atan2(im, re);
          const phaseStr = phase.toFixed(5);
          out.push({ index: i, indexBinStr, amplitude, amplitudeStr, magnitude, chance, chanceStr, phase, phaseStr });
        }
        count++;
        if (out.length === effectiveBlock) return out;
      }
    }
    return out;
  }

  stateAsSimpleArray(reverseBits) {
    const numAmplitudes = this.numAmplitudes();
    const view = this._syncBufferReady(null, "arraybuffer");
    const out = new Array(numAmplitudes);
    for (let i = 0; i < numAmplitudes; i++) {
      const ampIndex = reverseBits ? reverseBitwise(i, this.numQubits) : i;
      out[i] = new ComplexValue(roundFloat(view[ampIndex * 2], 14), roundFloat(view[ampIndex * 2 + 1], 14));
    }
    return out;
  }

  stateAsString(onlyPossible) {
    const numAmplitudes = this.numAmplitudes();
    const view = this._syncBufferReady(null, "arraybuffer");
    let s = "";
    for (let i = 0; i < numAmplitudes; i++) {
      const re = roundFloat(view[i * 2], 14);
      const im = roundFloat(view[i * 2 + 1], 14);
      if (!onlyPossible || re || im) {
        const c = new ComplexValue(re, im);
        const m = (re * re + im * im) * 100;
        const bin = i.toString(2).padStart(this.numQubits, "0");
        const perc = m.toFixed(5).padStart(9, " ");
        s += `${this.formatComplex(c, { fixedWidth: true, decimalPlaces: 8, iotaChar: "i" })}|${bin}>\t${perc}%\n`;
      }
    }
    return s;
  }

  print(onlyPossible) {
    console.log(this.stateAsString(onlyPossible));
  }

  gotClassicalControl() {
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) {
      for (let wire = 0; wire < this.numQubits; wire++) {
        const g = this.gates[wire][col];
        if (g && g.connector === 0 && g.options?.condition?.creg) return true;
      }
    }
    return false;
  }

  gotMeasurement() {
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) {
      for (let wire = 0; wire < this.numQubits; wire++) {
        const g = this.gates[wire][col];
        if (g && g.connector === 0 && g.name === "measure") return true;
      }
    }
    return false;
  }

  gotMidCircuitMeasurement() {
    let seenMeasure = false;
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) {
      for (let wire = 0; wire < this.numQubits; wire++) {
        const g = this.gates[wire][col];
        if (g && g.connector === 0) {
          if (g.name === "measure") seenMeasure = true;
          else if (seenMeasure) return true;
        }
      }
    }
    return false;
  }

  // ---- Classical Registers ----
  cregCount() { return Object.keys(this.cregs).length; }
  getCregs() {
    const res = {};
    for (const creg of Object.keys(this.cregs)) res[creg] = this.getCregValue(creg);
    return res;
  }
  cregsAsString() {
    let s = "reg\tbin\tdec\n";
    for (const creg of Object.keys(this.cregs)) {
      const value = this.getCregValue(creg);
      const len = this.cregs[creg]?.length || 1;
      s += `${creg}\t${value.toString(2).padStart(len, "0")}\t${value}\n`;
    }
    return s;
  }
  createCreg(creg, len) {
    this.cregs[creg] = new Array(len || 1).fill(0);
  }
  removeCreg(creg) {
    const cols = this.numCols();
    const removeIds = [];
    for (let col = 0; col < cols; col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.gates[w][col];
        if (g && g.options) {
          if (g.options.creg?.name === creg && !removeIds.includes(g.id)) removeIds.push(g.id);
          if (g.options.condition?.creg === creg) delete g.options.condition;
        }
      }
    }
    delete this.cregs[creg];
    for (const id of removeIds) this.removeGate(id);
  }
  renameCreg(oldName, newName) {
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.gates[w][col];
        if (g && g.options) {
          if (g.options.creg?.name === oldName) g.options.creg.name = newName;
          if (g.options.condition?.creg === oldName) g.options.condition.creg = newName;
        }
      }
    }
    this.cregs[newName] = (this.cregs[oldName] || []).slice(0);
    delete this.cregs[oldName];
  }
  minCregSize(creg) {
    let largestBit = 0;
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.gates[w][col];
        if (g && g.options) {
          if (g.options.creg?.name === creg) {
            const tb = parseInt(g.options.creg.bit || 0, 10) || 0;
            if (tb > largestBit) largestBit = tb;
          }
          if (g.options.condition?.creg === creg) {
            const lb = g.options.condition.value > 0 ? Math.floor(Math.log2(g.options.condition.value)) : 0;
            if (lb > largestBit) largestBit = lb;
          }
        }
      }
    }
    return largestBit + 1;
  }
  resizeCreg(creg, size) {
    if (size < this.minCregSize(creg)) return;
    while (this.cregs[creg].length < size) this.cregs[creg].push(0);
    while (this.cregs[creg].length > size) this.cregs[creg].pop();
  }
  getCreg(creg) { return this.cregs[creg]; }
  setCregBit(creg, cbit, value) {
    const bit = parseInt(cbit, 10);
    if (Number.isNaN(bit) || bit < 0) {
      throw new ValidationError(`Error: invalid "cbit" argument to "setCregBit" method: expected "integer" got "${typeof cbit}".`);
    }
    if (!this.cregs[creg]) this.cregs[creg] = [];
    while (bit >= this.cregs[creg].length) this.cregs[creg].push(0);
    this.cregs[creg][bit] = value ? 1 : 0;
  }
  getCregBit(creg, cbit) {
    if (!this.cregs[creg]) throw new ValidationError(`Error: "getCregBit": unknown register "${creg}".`);
    const bit = parseInt(cbit, 10);
    if (Number.isNaN(bit) || bit < 0 || bit >= this.cregs[creg].length) {
      throw new ValidationError(`Error: "getCregBit": bit "${cbit}" not found.`);
    }
    return this.cregs[creg][bit];
  }
  cregBase(creg) {
    if (!this.cregs[creg]) throw new ValidationError(`Error: "getCregBit": unknown register "${creg}".`);
    let base = 0;
    for (const regName of Object.keys(this.cregs)) {
      if (regName === creg) return base;
      base += this.cregs[regName].length;
    }
    return base;
  }
  cregTotalBits() {
    let bits = 0;
    for (const regName of Object.keys(this.cregs)) bits += this.cregs[regName].length;
    return bits;
  }
  getCregValue(creg) {
    if (!this.cregs[creg]) throw new ValidationError(`Error: "getCregBit": unknown register "${creg}".`);
    let val = 0;
    const arr = this.cregs[creg];
    for (let i = 0; i < arr.length; i++) {
      if (arr[i]) val += Math.pow(2, i);
    }
    return val;
  }

  // ---- Measurements, Probabilities & Analysis ----
  measureAll(forceSampling) {
    if (this.collapsed && this.collapsed.length === this.numQubits && !forceSampling) {
      return this.collapsed;
    }
    const view = this._syncBufferReady(null, "arraybuffer");
    const rng = this._rng || (this._rng = createRng(this._engineOptions.seed));
    const outcomeIdx = sampleSingleOutcomeIndex(view, this.numQubits, rng);
    this.collapsed = basisIndexToBitArray(outcomeIdx, this.numQubits, this.reverseBitOrder);
    return this.collapsed;
  }

  measure(wire, creg, cbit, forceSampling) {
    if (!Number.isInteger(wire) || wire < 0 || wire >= this.numQubits) {
      throw new ValidationError(`Invalid qubit wire index "${wire}" in measure.`);
    }
    if (forceSampling || !this.collapsed || this.collapsed.length !== this.numQubits) {
      this.measureAll(forceSampling);
    }
    const val = this.collapsed[wire];
    if (creg && cbit !== undefined) {
      this.setCregBit(creg, cbit, val);
    }
    return val;
  }

  measureAllMultishot(shots, forceRerun, options = {}) {
    if (shots === undefined || shots === null) shots = 1;
    if (typeof shots !== "number" || !Number.isInteger(shots) || shots < 1) {
      throw new ValidationError(`Invalid shot count "${shots}". Expected positive integer >= 1.`);
    }
    if (!forceRerun) {
      forceRerun = this.measureResetsQubit || this.gotClassicalControl() || this.gotMidCircuitMeasurement();
    }

    if (options && options.seed !== undefined) {
      this._rng = createRng(options.seed);
    } else if (this._engineOptions.seed !== undefined) {
      this._rng = createRng(this._engineOptions.seed);
    }
    const rng = this._rng || (this._rng = createRng(this._engineOptions.seed));

    if (forceRerun) {
      const counts = {};
      const iv = this.lastRunArguments.initialValues;
      const opts = this.lastRunArguments.options || {};
      // Reuse compiled IR & allocated buffer across shots!
      if (!this._lastCompiledIR) {
        this.run(iv, opts);
      }
      const irOps = this._lastCompiledIR;
      const executor = this._lastExecutor || createSyncExecutor("js");
      const precision = this._lastPrecision || this._engineOptions.precision || "float64";
      const storageMode = this._lastStorageMode || "arraybuffer";

      for (let s = 0; s < shots; s++) {
        const bitStr = this.measureAll(true).slice().reverse().join("");
        counts[bitStr] = (counts[bitStr] || 0) + 1;
        if (s < shots - 1) {
          this._initializeRunState(iv, opts, precision, storageMode);
          this._executeOpsSync(irOps, executor, opts);
        }
      }
      return counts;
    }

    const view = this._syncBufferReady(null, "arraybuffer");
    return sampleMultishotHistogram(view, this.numQubits, shots, rng);
  }

  probabilities() {
    const view = this._syncBufferReady(null, "arraybuffer");
    this.prob = computeMarginalProbabilities(view, this.numQubits, this.reverseBitOrder);
    return this.prob;
  }

  probability(wire) {
    if (!Number.isInteger(wire) || wire < 0 || wire >= this.numQubits) {
      throw new ValidationError(`Invalid qubit wire index "${wire}" in probability.`);
    }
    if (!this.prob || this.prob.length !== this.numQubits) {
      this.probabilities();
    }
    return this.prob[wire];
  }

  densityMatrix() {
    const numAmplitudes = this.numAmplitudes();
    if (this.numQubits > 12) {
      throw new MemoryLimitError(
        `Refusing to materialize ${numAmplitudes}x${numAmplitudes} density matrix for ${this.numQubits} qubits.`
      );
    }
    const view = this._syncBufferReady(null, "arraybuffer");
    const density = new Array(numAmplitudes);
    for (let row = 0; row < numAmplitudes; row++) {
      const rr = view[row * 2];
      const ri = view[row * 2 + 1];
      const r = new Array(numAmplitudes);
      for (let col = 0; col < numAmplitudes; col++) {
        const cr = view[col * 2];
        const ci = -view[col * 2 + 1];
        r[col] = new ComplexValue(rr * cr - ri * ci, rr * ci + ri * cr);
      }
      density[row] = r;
    }
    return density;
  }

  partialTrace(qubit) {
    if (!Number.isInteger(qubit) || qubit < 0 || qubit >= this.numQubits) {
      throw new ValidationError(`Invalid qubit index ${qubit} in partialTrace.`);
    }
    const view = this._syncBufferReady(null, "arraybuffer");
    return partialTrace1Q(view, this.numQubits, qubit, this.reverseBitOrder);
  }

  angles() {
    const view = this._syncBufferReady(null, "arraybuffer");
    return computeBlochAngles(view, this.numQubits, this.reverseBitOrder);
  }

  /**
   * Extract the top `limit` highest-probability non-zero basis states in a single O(2^n log K) pass.
   * @param {number} [limit=1024]
   * @param {boolean} [reverseBits]
   */
  topStates(limit = 1024, reverseBits) {
    const view = this._syncBufferReady(null, "arraybuffer");
    const rev = reverseBits !== undefined ? Boolean(reverseBits) : this.reverseBitOrder;
    return computeTopStates(view, this.numQubits, limit, rev);
  }

  /**
   * Single-call readout helper returning top basis states, per-qubit probabilities, and Bloch vectors.
   * @param {object} [options]
   * @param {number} [options.topK=1024]
   * @param {boolean} [options.reverseBits]
   */
  getReadoutSummary(options = {}) {
    const view = this._syncBufferReady(null, "arraybuffer");
    const topK = options.topK ?? 1024;
    const rev = options.reverseBits !== undefined ? Boolean(options.reverseBits) : this.reverseBitOrder;
    const probabilities = computeMarginalProbabilities(view, this.numQubits, rev);
    this.prob = probabilities;
    const angles = computeBlochAngles(view, this.numQubits, rev);
    const topStates = computeTopStates(view, this.numQubits, topK, rev);
    return { topStates, probabilities, angles };
  }

  getBipartiteState(q1, q2) {
    const view = this._syncBufferReady(null, "arraybuffer");
    const N = Math.pow(2, this.numQubits);
    const bipartite = {};
    let count = 0;
    for (let i = 0; i < N; i++) {
      const r = view[i * 2], im = view[i * 2 + 1];
      if (!r && !im) continue;
      const idx = ((i & (1 << q1)) ? 1 : 0) | ((i & (1 << q2)) ? 2 : 0);
      const cur = new ComplexValue(r, im);
      if (bipartite[idx]) {
        const rawSum = complexAdd(bipartite[idx], cur);
        const abs = Math.hypot(Math.hypot(bipartite[idx].re, bipartite[idx].im), Math.hypot(cur.re, cur.im));
        const arg = rawSum.arg();
        bipartite[idx] = new ComplexValue(abs * Math.cos(arg), abs * Math.sin(arg));
      } else {
        bipartite[idx] = cur;
      }
      count++;
    }
    if (!count) bipartite["0"] = new ComplexValue(1, 0);
    return bipartite;
  }

  chanceMap() {
    const map = {};
    for (let s = 0; s < this.numQubits; s++) {
      map[s] = {};
      for (let d = 0; d < this.numQubits; d++) {
        map[s][d] = d === s ? null : {};
      }
    }
    for (let s = 0; s < this.numQubits; s++) {
      for (let d = s + 1; d < this.numQubits; d++) {
        const circ = new QuantumCircuit(2);
        circ.state = this.getBipartiteState(s, d);
        const radius = Math.abs(circ.angles()[0].radius);
        const concurence = roundFloat(1 - radius * radius, 7);
        map[s][d].entangled = concurence > 0;
        map[s][d].concurence = concurence;
        map[s][d].concurencePercent = roundFloat(concurence * 100, 2);
        map[d][s].entangled = concurence > 0;
        map[d][s].concurence = concurence;
        map[d][s].concurencePercent = roundFloat(concurence * 100, 2);
      }
    }
    return map;
  }

  // ---- Gate Inspection, Parameters, Decomposition & Multi-Controlled Helpers ----
  getGatePosById(gateId) {
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.getGateAt(col, w);
        if (g && g.id === gateId) return { wires: g.wires, col };
      }
    }
    return { wires: [], col: -1 };
  }

  getGateById(gateId) {
    const cols = this.numCols();
    for (let col = 0; col < cols; col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.getGateAt(col, w);
        if (g && g.id === gateId) return g;
      }
    }
    return null;
  }

  getGateBefore(column, wire) {
    for (let col = column - 1; col >= 0; col--) {
      const g = this.getGateAt(col, wire);
      if (g) return g;
    }
    return null;
  }

  getGateAt(column, wire) {
    const raw = this.gates[wire]?.[column];
    if (!raw) return null;
    const gate = JSON.parse(JSON.stringify(raw));
    gate.column = column;
    gate.wires = [];
    for (let w = 0; w < this.gates.length; w++) {
      const c = this.gates[w][column];
      if (c && c.id === gate.id) gate.wires[c.connector] = w;
    }
    return gate;
  }

  getGatesAtColumn(column) {
    const gates = [];
    for (let w = 0; w < this.gates.length; w++) {
      const g = this.getGateAt(column, w);
      if (g && g.connector === 0) gates.push(g);
    }
    return gates;
  }

  getControllableGatesAtColumn(column) {
    return this.getGatesAtColumn(column).filter((g) => this.isControllableGate(g.name));
  }

  countParameterizedGates() {
    let count = 0;
    for (let col = 0; col < this.numCols(); col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.getGateAt(col, w);
        if (g && g.connector === 0 && g.options?.params && Object.keys(g.options.params).length) {
          count++;
        }
      }
    }
    return count;
  }

  findGlobalParams() {
    const res = { globalParams: [], cells: [] };
    for (let col = 0; col < this.numCols(); col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.getGateAt(col, w);
        if (g && g.connector === 0 && g.options?.params) {
          let added = false;
          for (const val of Object.values(g.options.params)) {
            if (typeof val === "string") {
              const vars = parseMathString(val).freeVariables;
              if (vars.length) {
                for (const v of vars) {
                  if (!res.globalParams.includes(v)) res.globalParams.push(v);
                }
                if (!added) {
                  res.cells.push([col, Math.max(...g.wires)]);
                  added = true;
                }
              }
            }
          }
        }
      }
    }
    return res;
  }

  getGlobalParams() { return this.findGlobalParams().globalParams; }
  gotGlobalParams() { return this.getGlobalParams().length > 0; }
  updateGlobalParams() {
    this.params = this.getGlobalParams();
    this.options = this.options || {};
    this.options.params = this.options.params || {};
    for (const p of this.params) {
      if (this.options.params[p] === undefined) this.options.params[p] = 0;
    }
    for (const k of Object.keys(this.options.params)) {
      if (!this.params.includes(k)) delete this.options.params[k];
    }
    return this.params;
  }

  isGateParamsGlobal(gate) {
    if (!gate.options?.params) return false;
    for (const v of Object.values(gate.options.params)) {
      if (typeof v !== "string" || parseMathString(v).freeVariables.length === 0) return false;
    }
    return true;
  }

  makeGateParamsGlobal(gate) {
    const globalParams = this.getGlobalParams();
    if (!gate.options?.params) return;
    for (const [pName, val] of Object.entries(gate.options.params)) {
      const isGlobal = typeof val === "string" && parseMathString(val).freeVariables.length > 0;
      if (!isGlobal) {
        let idx = 0;
        while (globalParams.includes(`var${idx}`)) idx++;
        const vName = `var${idx}`;
        globalParams.push(vName);
        for (const w of gate.wires) {
          this.gates[w][gate.column].options.params[pName] = vName;
        }
        this.params.push(vName);
        this.options.params[vName] = val;
      }
    }
  }

  makeAllParamsGlobal() {
    for (let col = 0; col < this.numCols(); col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.getGateAt(col, w);
        if (g && g.connector === 0) this.makeGateParamsGlobal(g);
      }
    }
  }

  save(decompose = false, lightweight = false) {
    this.updateGlobalParams();
    const data = {
      numQubits: this.numQubits,
      params: JSON.parse(JSON.stringify(this.params)),
      options: JSON.parse(JSON.stringify(this.options)),
      gates: JSON.parse(JSON.stringify(this.gates)),
      customGates: JSON.parse(JSON.stringify(this.customGates)),
      cregs: JSON.parse(JSON.stringify(this.cregs))
    };
    const res = decompose ? this.decompose(data) : data;
    if (lightweight) {
      if (res.gates) {
        res.gates.forEach((row) => row?.forEach((c) => { if (c?.id) delete c.id; }));
      }
      if (res.customGates) {
        for (const cg of Object.values(res.customGates)) {
          cg?.gates?.forEach((row) => row?.forEach((c) => { if (c?.id) delete c.id; }));
        }
      }
    }
    return res;
  }

  load(obj) {
    if (!obj || typeof obj !== "object") {
      throw new ValidationError("Invalid circuit object passed to load().");
    }
    this.numQubits = obj.numQubits || 1;
    this.clear();
    this.params = JSON.parse(JSON.stringify(obj.params || []));
    this.options = JSON.parse(JSON.stringify(obj.options || {}));
    this.gates = JSON.parse(JSON.stringify(obj.gates || []));
    this.customGates = JSON.parse(JSON.stringify(obj.customGates || {}));
    this.cregs = JSON.parse(JSON.stringify(obj.cregs || {}));

    this.options.params = this.options.params || {};
    this.options.hybrid = this.options.hybrid || false;
    if (!this.options.hybridOptions) this.options.hybridOptions = this.defaultHybridOptions();
    this.options.encoderDecoder = this.options.encoderDecoder || false;
    if (!this.options.encoderDecoderOptions) this.options.encoderDecoderOptions = this.defaultEncoderDecoderOptions();
  }

  decompose(obj) {
    if (!obj.gates || !obj.gates.length) return obj;
    this.updateGlobalParams();
    const injectArray = (a1, a2, pos) => a1.slice(0, pos).concat(a2).concat(a1.slice(pos));

    for (let col = 0; col < obj.gates[0].length; col++) {
      for (let wire = 0; wire < obj.numQubits; wire++) {
        const gate = obj.gates[wire][col];
        if (gate && gate.connector === 0 && !this.basicGates[gate.name]) {
          const custom = obj.customGates[gate.name];
          if (!custom) continue;
          const tmp = new QuantumCircuit();
          if (custom._fastMCInfo && (!custom.gates?.[0]?.length)) {
            const mcInfo = this.decodeMultiControlledGateName(gate.name);
            const k = mcInfo ? mcInfo.numCtrlQubits : custom._fastMCInfo.ctrlPolarity.length;
            if (k > 14) {
              throw new MemoryLimitError(
                `Refusing to decompose ${k}-controlled gate "${gate.name}" into 2^${k} elementary gates.`
              );
            }
            const expanded = custom._fastMCInfo.kind === "mcu1"
              ? this.MCU1Circuit(mcInfo ? mcInfo.ctrlQubits : custom._fastMCInfo.ctrlPolarity)
              : this.MCXCircuit(mcInfo ? mcInfo.ctrlQubits : custom._fastMCInfo.ctrlPolarity);
            tmp.load(expanded.save(true));
          } else {
            tmp.load(custom);
          }
          if (tmp.params.length && gate.options?.params) {
            const gp = gate.options.params;
            for (let cc = 0; cc < (tmp.gates[0]?.length || 0); cc++) {
              for (let ww = 0; ww < tmp.numQubits; ww++) {
                const gg = tmp.gates[ww][cc];
                if (gg && gg.connector === 0 && gg.options?.params) {
                  for (const dp of Object.keys(gg.options.params)) {
                    gg.options.params[dp] = substituteParamsInExpr(gg.options.params[dp], gp);
                  }
                }
              }
            }
          }
          if (gate.options?.condition) {
            for (let cc = 0; cc < (tmp.gates[0]?.length || 0); cc++) {
              for (let ww = 0; ww < tmp.numQubits; ww++) {
                const gg = tmp.gates[ww][cc];
                if (gg) { gg.options = gg.options || {}; gg.options.condition = gate.options.condition; }
              }
            }
          }
          const decomposed = tmp.save(true);
          if (!decomposed.gates[0].length) {
            for (let tq = 0; tq < decomposed.gates.length; tq++) decomposed.gates[tq].push(null);
          }
          const empty = new Array(decomposed.gates[0].length - 1).fill(null);
          for (let w = 0; w < obj.numQubits; w++) {
            const g = obj.gates[w][col];
            if (g && g.id === gate.id) {
              obj.gates[w].splice(col, 1);
              const ins = JSON.parse(JSON.stringify(decomposed.gates[g.connector]));
              ins.forEach((cell) => { if (cell) cell.id = `${cell.id}_${gate.id}`; });
              obj.gates[w] = injectArray(obj.gates[w], ins, col);
            } else {
              obj.gates[w] = injectArray(obj.gates[w], empty, col + 1);
            }
          }
        }
      }
    }
    obj.customGates = {};
    return obj;
  }

  decomposeGateAt(column, wire) {
    const gate = this.getGateAt(column, wire);
    if (!gate || !this.customGates[gate.name]) return;
    const obj = new QuantumCircuit();
    obj.load(this.save());
    for (let c = 0; c < (obj.gates[0]?.length || 0); c++) {
      for (let r = 0; r < obj.numQubits; r++) {
        const g = obj.gates[r][c];
        if (g && g.id !== gate.id) obj.removeGateAt(c, r);
      }
    }
    const circuit = new QuantumCircuit();
    circuit.load(obj.save(true));
    circuit.removeLeadingColumns();
    circuit.removeTrailingColumns();
    for (let i = 0; i < (circuit.gates[0]?.length || 1) - 1; i++) this.insertSpace(column + i, gate.wires);
    this.removeGate(gate.id);
    let destCol = column;
    for (let c = 0; c < (circuit.gates[0]?.length || 0); c++) {
      for (const g of circuit.getGatesAtColumn(c)) {
        this.addGate(g.name, destCol, g.wires, g.options);
      }
      destCol++;
    }
    return circuit;
  }

  removeMeasurementAndClassicalControl() {
    for (let col = 0; col < this.numCols(); col++) {
      for (let w = 0; w < this.numQubits; w++) {
        const g = this.gates[w][col];
        if (g?.name === "measure") this.gates[w][col] = null;
        else if (g?.options?.condition) delete g.options.condition;
      }
    }
    this.cregs = {};
  }

  validCustomGateName(baseName) {
    let idx = 0;
    let name = baseName;
    while (this.basicGates[name] || this.customGates[name]) { idx++; name = `${baseName}_${idx}`; }
    return name;
  }

  convertToCustomGate(gateName, decompose, addToCircuit) {
    const tmp = new QuantumCircuit();
    tmp.load(this.save(decompose));
    tmp.removeMeasurementAndClassicalControl();
    tmp.removeLeadingColumns();
    tmp.removeTrailingColumns();
    const gName = this.validCustomGateName(gateName || "custom");
    this.registerGate(gName, tmp);
    if (addToCircuit) {
      const wires = Array.from({ length: tmp.numQubits }, (_, i) => i);
      this.clear();
      this.appendGate(gName, wires);
    }
    return gName;
  }

  splitIntoBlocks(blockSize, options = {}) {
    const blocks = [];
    let prevCondition = "{}";
    let prevIsUnitary = true;
    let currentBlock = null;

    const decomposed = new QuantumCircuit();
    decomposed.load(this.save(true));
    const numCols = decomposed.numCols();

    for (let column = 0; column < numCols; column++) {
      for (let wire = 0; wire < decomposed.numQubits; wire++) {
        const gate = decomposed.getGateAt(column, wire);
        if (!gate || gate.connector !== 0 || decomposed.gates[wire][column]?.addedToBlock) continue;
        const gateDef = this.basicGates[gate.name];
        const currentCondition = gate.options?.condition ? JSON.stringify(gate.options.condition) : "{}";
        const currentIsUnitary = Boolean(gateDef?.matrix?.length);

        const newWires = currentBlock ? [...currentBlock.wires] : [];
        for (const w of gate.wires) {
          if (!newWires.includes(w)) newWires.push(w);
        }

        if (!blocks.length || currentCondition !== prevCondition || !currentIsUnitary || !prevIsUnitary || newWires.length > blockSize) {
          currentBlock = { wires: gate.wires, gates: [gate] };
          blocks.push(currentBlock);
          if (gate.options?.condition) currentBlock.condition = gate.options.condition;
        } else {
          currentBlock.wires = newWires;
          currentBlock.gates.push(gate);
        }

        for (const ww of gate.wires) decomposed.gates[ww][column].addedToBlock = true;
        prevCondition = currentCondition;
        prevIsUnitary = currentIsUnitary;

        if (!options.verticalOnly) {
          let extColumn = column + 1;
          let extWires = [...currentBlock.wires].sort((a, b) => a - b);
          while (extColumn < numCols && extWires.length) {
            let extWire = extWires[0];
            while (extWires.length && extWire <= extWires[extWires.length - 1]) {
              const rawCell = decomposed.gates[extWire]?.[extColumn];
              const extGate = decomposed.getGateAt(extColumn, extWire);
              if (extGate && !rawCell?.addedToBlock) {
                const extGateDef = this.basicGates[extGate.name];
                const extCondition = extGate.options?.condition ? JSON.stringify(extGate.options.condition) : "{}";
                const extIsUnitary = Boolean(extGateDef?.matrix?.length);
                let gateValid = extIsUnitary && extCondition === currentCondition && extGate.wires.every((w) => extWires.includes(w));

                if (gateValid) {
                  currentBlock.gates.push(extGate);
                  for (const ww of extGate.wires) decomposed.gates[ww][extColumn].addedToBlock = true;
                } else {
                  extWires = extWires.filter((ew) => !extGate.wires.includes(ew));
                }
              }
              if (extWires.length) {
                let nextWire = extWires[extWires.length - 1] + 1;
                for (let idx = extWires.length - 1; idx >= 0; idx--) {
                  if (extWires[idx] > extWire) nextWire = extWires[idx];
                }
                extWire = nextWire;
              }
            }
            extColumn++;
          }
        }
      }
    }

    const circuit = new QuantumCircuit();
    let blockCounter = 0;
    for (const block of blocks) {
      let isBlock = false;
      if (block.wires.length <= blockSize || !!options.flexibleBlockSize) {
        isBlock = block.gates.some((g) => Boolean(this.basicGates[g.name]?.matrix?.length));
      }
      if (isBlock) {
        blockCounter++;
        const customGate = new QuantumCircuit();
        for (const gate of block.gates) {
          if (gate.options?.condition) delete gate.options.condition;
          const mappedWires = gate.wires.map((w) => block.wires.indexOf(w));
          gate.wires = mappedWires;
          customGate.appendGate(gate.name, mappedWires, gate.options);
        }
        const customGateName = `block${blockCounter}`;
        circuit.registerGate(customGateName, customGate);
        const cgOpts = block.condition ? { condition: block.condition } : {};
        circuit.appendGate(customGateName, block.wires, cgOpts);
      } else {
        for (const gate of block.gates) {
          circuit.appendGate(gate.name, gate.wires, gate.options);
        }
      }
    }
    this.load(circuit.save(false));
  }

  clearPartitions() {
    this.partitionMap = [];
    this.partitionCount = 0;
    this.partitionInfo = {};
    const numCols = this.numCols();
    for (let wire = 0; wire < this.numQubits; wire++) {
      this.partitionMap.push(new Array(numCols).fill(-1));
    }
  }

  createPartitions() {
    this.clearPartitions();
    const wirePartitions = new Array(this.numQubits).fill(-1);
    let partitionCounter = 0;
    const numCols = this.numCols();

    for (let column = 0; column < numCols; column++) {
      for (let wire = 0; wire < this.numQubits; wire++) {
        const gate = this.getGateAt(column, wire);
        if (gate?.wires) {
          const prevPartitions = [];
          for (const wr of gate.wires) {
            const p = wirePartitions[wr];
            if (!prevPartitions.includes(p)) prevPartitions.push(p);
          }
          const partition = (prevPartitions.length !== 1 || prevPartitions[0] === -1) ? partitionCounter++ : prevPartitions[0];
          for (const wr of gate.wires) {
            const oldPartition = wirePartitions[wr];
            if (oldPartition === -1) {
              wirePartitions[wr] = partition;
            } else {
              for (let i = 0; i < this.numQubits; i++) {
                if (wirePartitions[i] === oldPartition) wirePartitions[i] = partition;
              }
            }
          }
        }
      }
      for (let wire = 0; wire < this.numQubits; wire++) {
        this.partitionMap[wire][column] = wirePartitions[wire];
      }
    }
    this.partitionCount = partitionCounter;
    for (let partition = 0; partition < partitionCounter; partition++) {
      this.partitionInfo[partition] = this.partitionBounds(partition);
    }
  }

  printPartitions() {
    const numCols = this.numCols();
    for (let wire = 0; wire < this.numQubits; wire++) {
      let row = "";
      for (let column = 0; column < numCols; column++) {
        let part = this.partitionMap[wire][column];
        if (part === -1) part = " ";
        part = String(part) + (this.getGateAt(column, wire) ? "*" : " ");
        row += part.padStart(4, " ");
      }
      console.log(`q${String(wire).padStart(2, "0")}${row}`);
    }
  }

  partitionBounds(partitionIndex) {
    const bounds = {
      wire: { top: -1, bottom: -1 },
      column: { left: -1, right: -1 },
      wireMap: {},
      parents: {}
    };
    let found = false;
    const numCols = this.numCols();
    for (let column = 0; column < numCols; column++) {
      for (let wire = 0; wire < this.numQubits; wire++) {
        if (this.partitionMap[wire][column] === partitionIndex) {
          found = true;
          if (bounds.wire.top < 0) bounds.wire.top = wire;
          if (bounds.wire.bottom < wire) bounds.wire.bottom = wire;
          if (bounds.column.left < 0) bounds.column.left = column;
          if (bounds.column.right < column) bounds.column.right = column;
        }
      }
    }
    if (!found) return null;

    let partitionWire = 0;
    for (let wire = bounds.wire.top; wire <= bounds.wire.bottom; wire++) {
      if (this.partitionMap[wire][bounds.column.left] === partitionIndex) {
        bounds.wireMap[wire] = partitionWire++;
      }
    }
    bounds.numQubits = partitionWire;

    if (bounds.column.left > 0) {
      for (const wireStr of Object.keys(bounds.wireMap)) {
        const parentPartition = this.partitionMap[wireStr][bounds.column.left - 1];
        if (parentPartition >= 0) {
          if (!bounds.parents[parentPartition]) bounds.parents[parentPartition] = { links: [] };
          const parentBounds = this.partitionInfo[parentPartition];
          for (const pwire of Object.keys(parentBounds.wireMap)) {
            if (pwire === wireStr) bounds.parents[parentPartition].links.push(bounds.wireMap[wireStr]);
          }
        }
      }
    }
    return bounds;
  }

  partitionCircuit(partitionIndex) {
    const bounds = this.partitionInfo[partitionIndex];
    if (!bounds) return null;

    const combineList = [];
    let usedWires = [];
    for (const parentPartition of Object.keys(bounds.parents)) {
      const links = bounds.parents[parentPartition].links;
      combineList.push({ circuit: this.partitionCache[parentPartition], wires: links });
      usedWires = usedWires.concat(links);
    }

    const circuit = new QuantumCircuit();
    if (combineList.length > 0) {
      if (bounds.numQubits > usedWires.length) {
        const freeWires = [];
        for (let i = 0; i < bounds.numQubits; i++) {
          if (!usedWires.includes(i)) freeWires.push(i);
        }
        combineList.push({ circuit: new QuantumCircuit(bounds.numQubits - usedWires.length), wires: freeWires });
      }
      circuit.setCombinedState(combineList);
    }

    for (let column = bounds.column.left; column <= bounds.column.right; column++) {
      for (let wire = bounds.wire.top; wire <= bounds.wire.bottom; wire++) {
        if (this.partitionMap[wire][column] === partitionIndex) {
          const gate = this.getGateAt(column, wire);
          if (gate && gate.connector === 0) {
            const gateWires = gate.wires.map((wr) => bounds.wireMap[wr]);
            circuit.addGate(gate.name, column - bounds.column.left, gateWires, gate.options);
          }
        }
      }
    }
    return circuit;
  }

  getDepth(decompose) {
    const target = decompose ? (() => { const c = new QuantumCircuit(); c.load(this.save(true)); return c; })() : this;
    let depth = 0;
    const wireDepths = new Array(target.numQubits).fill(0);
    for (let col = 0; col < target.numCols(); col++) {
      for (let w = 0; w < target.numQubits; w++) {
        const g = target.getGateAt(col, w);
        if (g && g.connector === 0) {
          let curMax = 0;
          for (const gw of g.wires) if (wireDepths[gw] > curMax) curMax = wireDepths[gw];
          const nd = curMax + 1;
          for (const gw of g.wires) wireDepths[gw] = nd;
          if (nd > depth) depth = nd;
        }
      }
    }
    return depth;
  }

  usedGates(options = {}) {
    const d = new QuantumCircuit();
    d.load(this.save(true));
    const used = [];
    for (let col = 0; col < d.numCols(); col++) {
      for (let w = 0; w < d.numQubits; w++) {
        const g = d.gates[w][col];
        if (g && !used.includes(g.name)) {
          const bg = d.basicGates[g.name];
          if (!options.unitariesOnly || (bg && bg.matrix && bg.matrix.length)) used.push(g.name);
        }
      }
    }
    if (!options.noCustomGates) {
      for (const cg of Object.keys(this.customGates)) if (!used.includes(cg)) used.push(cg);
    }
    return used;
  }

  countOps(obj = this, options = {}) {
    const ops = {};
    for (let w = 0; w < obj.gates.length; w++) {
      for (let c = 0; c < obj.gates[w].length; c++) {
        const g = obj.gates[w][c];
        if (g && g.connector === 0) {
          if (this.basicGates[g.name]) ops[g.name] = (ops[g.name] || 0) + 1;
          else if (this.customGates[g.name]) {
            ops[g.name] = (ops[g.name] || 0) + 1;
            if (!options.shallow) {
              for (const [sn, sv] of Object.entries(this.countOps(this.customGates[g.name], options))) {
                ops[sn] = (ops[sn] || 0) + sv;
              }
            }
          }
        }
      }
    }
    return ops;
  }

  getCouplingMap(options = {}) {
    const d = new QuantumCircuit();
    d.load(this.save(true));
    const seen = new Set();
    const map = [];
    for (let w = 0; w < d.numQubits; w++) {
      for (let col = 0; col < d.numCols(); col++) {
        const g = d.getGateAt(col, w);
        if (g && g.connector === 0) {
          const bg = d.basicGates[g.name];
          if (options.unitariesOnly && (!bg || !bg.matrix || !bg.matrix.length)) continue;
          const key = JSON.stringify(g.wires);
          if (!seen.has(key)) { seen.add(key); map.push(g.wires); }
        }
      }
    }
    return map;
  }

  registerGate(name, obj) {
    this.customGates[name] = obj instanceof QuantumCircuit ? obj.save() : obj;
    if (this.isMultiControlledGate(name)) {
      const mcInfo = this.decodeMultiControlledGateName(name);
      if (mcInfo && mcInfo.numCtrlQubits !== this.customGates[name].numQubits - 1) {
        mcInfo.numCtrlQubits = this.customGates[name].numQubits - 1;
        const ctrlQubits = [];
        for (let i = 0; i < mcInfo.numCtrlQubits; i++) {
          ctrlQubits.push(mcInfo.ctrlQubits[i] === undefined ? true : mcInfo.ctrlQubits[i]);
        }
        mcInfo.ctrlQubits = ctrlQubits;
      }
      const rootGate = mcInfo && this.basicGates[mcInfo.rootName];
      if (rootGate?.drawingInfo?.connectors) {
        this.customGates[name].drawingInfo = this.customGates[name].drawingInfo || {};
        this.customGates[name].drawingInfo.connectors = [
          ...mcInfo.ctrlQubits.map((c) => (c ? "dot" : "ndot")),
          rootGate.drawingInfo.connectors[rootGate.drawingInfo.connectors.length - 1]
        ];
        this.customGates[name].drawingInfo.root = rootGate.drawingInfo.root;
      }
    }
  }

  grayCodeChain(numCtrlQubits, gateName, gateOptions) {
    const qControls = Array.from({ length: numCtrlQubits }, (_, i) => i);
    const qTarget = numCtrlQubits;
    const gray = generateGrayCode(numCtrlQubits);
    let lastPattern = null;
    const rules = [];
    for (const pattern of gray) {
      const lmPos = pattern.indexOf("1");
      if (lmPos < 0) continue;
      if (!lastPattern) lastPattern = pattern;
      let pos = -1;
      for (let i = 0; i < pattern.length; i++) if (pattern[i] !== lastPattern[i]) { pos = i; break; }
      if (pos >= 0) {
        if (pos !== lmPos) rules.push({ gateName: "cx", wires: [qControls[pos], qControls[lmPos]], options: null });
        else {
          const ones = [];
          for (let i = 0; i < pattern.length; i++) if (pattern[i] === "1") ones.push(i);
          for (let idx = 1; idx < ones.length; idx++) rules.push({ gateName: "cx", wires: [qControls[ones[idx]], qControls[lmPos]], options: null });
        }
      }
      let onesCount = 0;
      for (const ch of pattern) if (ch === "1") onesCount++;
      if (onesCount % 2 === 0) {
        const inv = gateOptions ? JSON.parse(JSON.stringify(gateOptions)) : null;
        if (inv?.params) {
          for (const k of Object.keys(inv.params)) {
            inv.params[k] = typeof inv.params[k] === "number" ? -inv.params[k] : `-(${inv.params[k]})`;
          }
        }
        rules.push({ gateName, wires: [qControls[lmPos], qTarget], options: inv });
      } else {
        rules.push({ gateName, wires: [qControls[lmPos], qTarget], options: gateOptions });
      }
      lastPattern = pattern;
    }
    return rules;
  }

  MCU1Circuit(ctrlQubits) {
    let numCtrlQubits = 0;
    const invertControls = [];
    if (typeof ctrlQubits === "number") numCtrlQubits = ctrlQubits;
    else {
      numCtrlQubits = ctrlQubits.length || 0;
      for (let i = 0; i < numCtrlQubits; i++) {
        if (!ctrlQubits[i] || (typeof ctrlQubits[i] === "number" && ctrlQubits[i] < 0)) invertControls.push(i);
      }
    }
    if (numCtrlQubits === 0) throw new ValidationError("Cannot create multi-controlled gate with zero control qubits.");
    const gateOptions = { params: { lambda: `lambda / ${Math.pow(2, numCtrlQubits - 1)}` } };
    const qc = new QuantumCircuit();
    const addX = () => invertControls.forEach((w) => qc.appendGate("x", w));
    if (numCtrlQubits === 1) {
      addX(); qc.appendGate("cu1", [0, 1], gateOptions); addX();
      return qc;
    }
    addX();
    for (const r of this.grayCodeChain(numCtrlQubits, "cu1", gateOptions)) qc.appendGate(r.gateName, r.wires, r.options);
    addX();
    return qc;
  }

  MCXCircuit(ctrlQubits) {
    let numCtrlQubits = 0;
    const invertControls = [];
    if (typeof ctrlQubits === "number") numCtrlQubits = ctrlQubits;
    else {
      numCtrlQubits = ctrlQubits.length || 0;
      for (let i = 0; i < numCtrlQubits; i++) {
        if (!ctrlQubits[i] || (typeof ctrlQubits[i] === "number" && ctrlQubits[i] < 0)) invertControls.push(i);
      }
    }
    if (numCtrlQubits === 0) throw new ValidationError("Cannot create multi-controlled gate with zero control qubits.");
    const qc = new QuantumCircuit();
    const addX = () => invertControls.forEach((w) => qc.appendGate("x", w));
    if (numCtrlQubits === 1) { addX(); qc.appendGate("cx", [0, 1]); addX(); return qc; }
    if (numCtrlQubits === 2) { addX(); qc.appendGate("ccx", [0, 1, 2]); addX(); return qc; }
    const mcu1 = qc.MCU1Circuit(numCtrlQubits);
    const mcu1name = `mcu1_${numCtrlQubits}`;
    const mcu1wires = Array.from({ length: numCtrlQubits + 1 }, (_, i) => i);
    qc.registerGate(mcu1name, mcu1);
    addX();
    qc.appendGate("h", numCtrlQubits);
    qc.appendGate(mcu1name, mcu1wires, { params: { lambda: "pi" } });
    addX();
    qc.appendGate("h", numCtrlQubits);
    return qc;
  }

  registerMCXGate(ctrlQubits) {
    const gateName = this.multiControlledGateName("mcx", ctrlQubits);
    const mcInfo = this.decodeMultiControlledGateName(gateName);
    let ctrlMask = 0;
    const ctrlPolarity = mcInfo.ctrlQubits.map((c, i) => {
      if (c) ctrlMask += Math.pow(2, i);
      return Boolean(c);
    });
    const numCtrlQubits = mcInfo.numCtrlQubits;
    const saved = numCtrlQubits <= 8
      ? this.MCXCircuit(ctrlQubits).save(true)
      : {
          numQubits: numCtrlQubits + 1,
          params: [],
          options: {},
          gates: Array.from({ length: numCtrlQubits + 1 }, () => []),
          customGates: {},
          cregs: {}
        };
    saved._fastMCInfo = { kind: "mcx", ctrlPolarity, ctrlMask };
    this.registerGate(gateName, saved);
    return gateName;
  }

  registerMCU1Gate(ctrlQubits) {
    const gateName = this.multiControlledGateName("mcu1", ctrlQubits);
    const mcInfo = this.decodeMultiControlledGateName(gateName);
    let ctrlMask = 0;
    const ctrlPolarity = mcInfo.ctrlQubits.map((c, i) => {
      if (c) ctrlMask += Math.pow(2, i);
      return Boolean(c);
    });
    const numCtrlQubits = mcInfo.numCtrlQubits;
    const saved = numCtrlQubits <= 8
      ? this.MCU1Circuit(ctrlQubits).save(true)
      : {
          numQubits: numCtrlQubits + 1,
          params: ["lambda"],
          options: {},
          gates: Array.from({ length: numCtrlQubits + 1 }, () => []),
          customGates: {},
          cregs: {}
        };
    saved._fastMCInfo = { kind: "mcu1", ctrlPolarity, ctrlMask };
    this.registerGate(gateName, saved);
    return gateName;
  }

  registerMultiControlledGate(rootName, ctrlQubits) {
    if (rootName === "cx") return this.registerMCXGate(ctrlQubits);
    if (rootName === "cu1") return this.registerMCU1Gate(ctrlQubits);
    return "";
  }

  getOrRegisterMultiControlledEquivalent(gateName, inverseControl) {
    const gateDef = this.basicGates[gateName];
    if (gateDef) {
      if (gateDef.drawingInfo && (gateName === "x" || gateName === "u1" || gateDef.drawingInfo.root === "x" || gateDef.drawingInfo.root === "u1")) {
        if (!this.basicGates[`c${gateName}`] || inverseControl) {
          const rootName = `c${gateDef.drawingInfo.root || gateName}`;
          const numCtrlQubits = Math.round(Math.log2(gateDef.matrix.length));
          const ctrlQubits = new Array(numCtrlQubits - 1).fill(true);
          ctrlQubits.unshift(!inverseControl);
          return this.registerMultiControlledGate(rootName, ctrlQubits);
        }
        return `c${gateName}`;
      }
      for (const [gn, tmpDef] of Object.entries(this.basicGates)) {
        if (tmpDef?.drawingInfo?.root === gateName && !inverseControl) return gn;
      }
      return null;
    }
    if (this.customGates[gateName]) {
      const mcInfo = this.decodeMultiControlledGateName(gateName);
      if (!mcInfo || !mcInfo.numCtrlQubits) return null;
      if (mcInfo.rootName === "cx" || mcInfo.rootName === "cu1") {
        mcInfo.ctrlQubits.unshift(!inverseControl);
        return this.registerMultiControlledGate(mcInfo.rootName, mcInfo.ctrlQubits);
      }
    }
    return null;
  }

  removeUnusedMultiControlledGates() {
    const ops = this.countOps(null, { shallow: false });
    for (const gn of Object.keys(this.customGates)) {
      if (!ops[gn] && this.isMultiControlledGate(gn)) delete this.customGates[gn];
    }
  }

  decodeMultiControlledGateName(gateName) {
    if (!gateName) return null;
    const splitted = gateName.split("_");
    const name = splitted[0];
    if (name !== "mcx" && name !== "mcu1") return null;
    const rootName = name === "mcx" ? "cx" : "cu1";
    if (splitted.length === 1) return { name, rootName, numCtrlQubits: 1, ctrlQubits: [true] };
    const count = parseInt(splitted[1], 10);
    if (Number.isNaN(count) || count < 1 || String(count) !== splitted[1]) return null;
    if (splitted.length >= 3) {
      const mask = splitted[2];
      const ctrlQubits = [];
      for (let i = 0; i < count; i++) {
        ctrlQubits.push(mask[i] === "1");
      }
      return { name, rootName, numCtrlQubits: count, ctrlQubits };
    }
    return { name, rootName, numCtrlQubits: count, ctrlQubits: new Array(count).fill(true) };
  }

  multiControlledGateName(namePrefix, ctrlQubits) {
    if (typeof ctrlQubits === "number") return `${namePrefix}_${ctrlQubits}`;
    let hasInverted = false;
    let suffix = "";
    for (const c of ctrlQubits) {
      if (!c || (typeof c === "number" && c < 0)) { hasInverted = true; suffix += "0"; }
      else suffix += "1";
    }
    return hasInverted ? `${namePrefix}_${ctrlQubits.length}_${suffix}` : `${namePrefix}_${ctrlQubits.length}`;
  }

  isMultiControlledGate(gateName) {
    const info = this.decodeMultiControlledGateName(gateName);
    return Boolean(info && info.numCtrlQubits);
  }

  isControllableGate(gateName) {
    const gateDef = this.basicGates[gateName];
    if (gateDef) {
      if (gateName === "x" || gateName === "u1" || gateDef.drawingInfo?.root === "x" || gateDef.drawingInfo?.root === "u1") return true;
      for (const tmp of Object.values(this.basicGates)) {
        if (tmp?.drawingInfo?.root === gateName) return true;
      }
      return false;
    }
    return this.isMultiControlledGate(gateName);
  }

  randomCircuit(numQubits, numGates, options = {}) {
    this.init(numQubits);
    const gates = options.useGates?.length ? options.useGates.slice(0) : Object.keys(this.basicGates);
    const drop = (name) => { const idx = gates.indexOf(name); if (idx >= 0) gates.splice(idx, 1); };
    if (options.noMeasure) drop("measure");
    if (options.noReset) drop("reset");
    drop("barrier");

    const cregBits = this.numQubits;
    if (gates.includes("measure") && !this.cregTotalBits()) this.createCreg("c", cregBits);

    let count = 0;
    while (count < numGates) {
      const gateName = gates[Math.floor(Math.random() * gates.length)];
      const gateDef = this.basicGates[gateName];
      const gateQubits = gateDef.matrix?.length ? Math.round(Math.log2(gateDef.matrix.length)) : 1;
      if (gateQubits <= this.numQubits) {
        const pool = Array.from({ length: this.numQubits }, (_, i) => i);
        const wires = [];
        for (let i = 0; i < gateQubits; i++) {
          wires.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
        }
        const opt = {};
        if (gateDef.params?.length) {
          opt.params = {};
          for (const p of gateDef.params) opt.params[p] = roundFloat(Math.random() * 2 * Math.PI, 4);
        }
        if (gateName === "measure") opt.creg = { name: "c", bit: wires[0] };
        else if (!options.noClassicControl && Math.random() < 0.05 && this.cregTotalBits()) {
          opt.condition = { creg: "c", value: Math.floor(Math.random() * Math.pow(2, cregBits)) };
        }
        this.appendGate(gateName, wires, opt);
        count++;
      }
    }
  }

  randomUnitary(numQubits = 1) {
    const circ = new QuantumCircuit();
    circ.randomCircuit(numQubits, numQubits * 8, { useGates: ["rx", "rz", "cz"], noMeasure: true, noReset: true, noClassicControl: true });
    return circ.circuitMatrix();
  }

  // ---- Importers & Exporters ----
  importQASM(input, errorCallback, compatibilityMode) {
    importQASM(this, input, errorCallback, compatibilityMode);
  }
  exportToQASM(options = {}, exportAsGateName, circuitReplacement, insideSubmodule) {
    return exportToQASM(this, options, exportAsGateName, circuitReplacement, insideSubmodule);
  }
  exportQASM(comment, decompose, exportAsGateName, circuitReplacement, compatibilityMode, insideSubmodule) {
    return exportToQASM(this, { comment, decompose, compatibilityMode }, exportAsGateName, circuitReplacement, insideSubmodule);
  }
  importQuil(quil, errorCallback, options, qubitNames, renamedGates, lineOffset) {
    importQuil(this, quil, errorCallback, options, qubitNames, renamedGates, lineOffset);
  }
  exportToQuil(options = {}, exportAsGateName) {
    return exportToQuil(this, options, exportAsGateName);
  }
  exportQuil(comment, decompose, exportAsGateName, versionStr) {
    return exportToQuil(this, { comment, decompose, versionStr }, exportAsGateName);
  }
  importQobj(qobj, errorCallback) {
    importQobj(this, qobj, errorCallback);
  }
  exportToQobj(options = {}, circuitReplacement) {
    return exportToQobj(this, options, circuitReplacement);
  }
  exportQobj(circuitName, experimentName, numShots, circuitReplacement) {
    return exportToQobj(this, { circuitName, experimentName, numShots }, circuitReplacement);
  }
  importIonq(data, errorCallback) {
    importIonq(this, data, errorCallback);
  }
  exportToIonq(options = {}, circuitReplacement) {
    return exportToIonq(this, options, circuitReplacement);
  }
  importRaw(data, errorCallback) {
    importRaw(this, data, errorCallback);
  }
  exportRaw() {
    return exportRaw(this);
  }
  exportQuirk() {
    return exportQuirk(this);
  }
  exportToGenerator(options = {}) {
    return exportToGenerator(this, options);
  }
  exportJavaScript(comment, decompose, exportAsGateName, asJupyter) {
    return exportJavaScript(this, comment, decompose, exportAsGateName, asJupyter);
  }
  exportToQiskit(options = {}, exportAsGateName, circuitReplacement, insideSubmodule) {
    return exportToQiskit(this, options, exportAsGateName, circuitReplacement, insideSubmodule);
  }
  exportQiskit(comment, decompose, exportAsGateName, versionStr, providerName, backendName, asJupyter, shots, circuitReplacement, insideSubmodule, hybrid, encoderDecoder) {
    return exportToQiskit(this, { comment, decompose, versionStr, providerName, backendName, asJupyter, shots, hybrid, encoderDecoder }, exportAsGateName, circuitReplacement, insideSubmodule);
  }
  exportToCudaQ(options = {}, exportAsGateName, circuitReplacement, insideSubmodule) {
    return exportToCudaQ(this, options, exportAsGateName, circuitReplacement, insideSubmodule);
  }
  exportCudaQ(comment, decompose, exportAsGateName, versionStr, providerName, backendName, asJupyter, shots, circuitReplacement, insideSubmodule, hybrid, encoderDecoder) {
    return exportToCudaQ(this, { comment, decompose, versionStr, providerName, backendName, asJupyter, shots, hybrid, encoderDecoder }, exportAsGateName, circuitReplacement, insideSubmodule);
  }
  exportToQuEST(options = {}, exportAsGateName, definedFunc) {
    return exportToQuEST(this, options, exportAsGateName, definedFunc);
  }
  exportQuEST(comment, decompose, exportAsGateName, definedFunc) {
    return exportToQuEST(this, { comment, decompose }, exportAsGateName, definedFunc);
  }
  exportToPyquil(options = {}, exportAsGateName) {
    return exportToPyquil(this, options, exportAsGateName);
  }
  exportPyquil(comment, decompose, exportAsGateName, versionStr, lattice, asQVM, asJupyter, shots, hybrid, encoderDecoder) {
    return exportToPyquil(this, { comment, decompose, versionStr, lattice, asQVM, asJupyter, shots, hybrid, encoderDecoder }, exportAsGateName);
  }
  exportToAQASM(options = {}, isExportPyAQASM, exportAsGateName, indentDepth) {
    return exportToAQASM(this, options, isExportPyAQASM, exportAsGateName, indentDepth);
  }
  exportAQASM(comment, decompose, isExportPyAQASM, exportAsGateName, asJupyter, shots, hybrid, encoderDecoder, indentDepth) {
    return exportToAQASM(this, { comment, decompose, asJupyter, shots, hybrid, encoderDecoder }, isExportPyAQASM, exportAsGateName, indentDepth);
  }
  exportToPyAQASM(options = {}, exportAsGateName) {
    return exportToAQASM(this, options, true, exportAsGateName);
  }
  exportPyAQASM(comment, decompose, exportAsGateName, asJupyter, shots, hybrid, encoderDecoder) {
    return exportToAQASM(this, { comment, decompose, asJupyter, shots, hybrid, encoderDecoder }, true, exportAsGateName);
  }
  exportToCirq(options = {}, exportAsGateName) {
    return exportToCirq(this, options, exportAsGateName);
  }
  exportCirq(comment, decompose, exportAsGateName, versionStr, asJupyter, shots, exportTfq) {
    return exportToCirq(this, { comment, decompose, versionStr, asJupyter, shots, exportTfq }, exportAsGateName);
  }
  exportToTFQ(options = {}, exportAsGateName) {
    return exportToTFQ(this, options, exportAsGateName);
  }
  exportTFQ(comment, decompose, exportAsGateName, versionStr, asJupyter, shots) {
    return exportToTFQ(this, { comment, decompose, versionStr, asJupyter, shots }, exportAsGateName);
  }
  exportToQSharp(options = {}, exportAsGateName) {
    return exportToQSharp(this, options, exportAsGateName);
  }
  exportQSharp(comment, decompose, exportAsGateName, versionStr, asJupyter, circuitName, indentDepth) {
    return exportToQSharp(this, { comment, decompose, versionStr, asJupyter, circuitName, indentDepth }, exportAsGateName);
  }
  exportToBraket(options = {}, exportAsGateName) {
    return exportToBraket(this, options, exportAsGateName);
  }
  exportBraket(comment, decompose, exportAsGateName, versionStr, asJupyter, shots, hybrid, encoderDecoder, indentDepth) {
    return exportToBraket(this, { comment, decompose, versionStr, asJupyter, shots, hybrid, encoderDecoder, indentDepth }, exportAsGateName);
  }
  getDefaultSVGThemes() {
    return getDefaultSVGThemes();
  }
  getValidSVGTheme(theme) {
    return getValidSVGTheme(theme);
  }
  exportToSVG(options, darkMode, themeName, customThemes) {
    return exportToSVG(this, options, darkMode, themeName, customThemes);
  }
  exportSVG(embedded, options) {
    const newOptions = { ...(options || {}), embedded: !!embedded };
    return exportToSVG(this, newOptions, false, "default", null);
  }
}

exports.default = QuantumCircuit;

exports.registerAsyncBackends = registerAsyncBackends;
exports.QuantumCircuit = QuantumCircuit;

},
"workers/worker-runtime.js": function(exports, __req) {
/**
 * Multi-threaded WebAssembly SIMD Execution Runtime (Web Workers / Node worker_threads).
 * Shares StateBuffer's WebAssembly.Memory (SharedArrayBuffer) across worker threads and
 * executes whole batches of unitary IR operations with lockstep Atomics barriers.
 */

const { WASM_BASE64 } = __req("kernels/wasm-bytes.js");
const { applyOpOnViewJS } = __req("kernels/wasm-backend.js");
const { applyResetQubit } = __req("kernels/js-kernels.js");
const { WASM_HEADER_BYTES } = __req("memory/state-buffer.js");
const { detectCapabilities } = __req("memory/capability-probe.js");
const { CapabilityError, ExecutionTimeoutError } = __req("errors.js");

const HDR_PREEXP_FLAG_BYTE = 13824;

const PARALLEL_KINDS = new Set([
  "x", "y", "z", "s", "sdg", "phase1q", "h", "rx", "ry", "rz", "u2x2",
  "cx", "cz", "cp", "swap", "ccx", "cswap", "mcx", "cu2x2", "diagn", "matn"
]);

function canRunInWasmWorker(op, numQubits, _precision) {
  if (op.kind === "nop" || op.kind === "barrier") return true;
  if (!PARALLEL_KINDS.has(op.kind)) return false;
  if ((op.kind === "mcx" || op.kind === "cu2x2") && op.allQubits.length > 30) return false;
  if ((op.kind === "ccx" || op.kind === "cswap") && numQubits < 3) return false;
  if (op.kind === "diagn" && op.qubits.length > 5) return false;
  if (op.kind === "matn" && op.qubits.length > 4) return false;
  return true;
}

/**
 * Self-contained worker entrypoint compatible with Browser Web Workers and Node worker_threads.
 */
const WORKER_SCRIPT = `
"use strict";
let port = (typeof self !== "undefined" && typeof self.postMessage === "function") ? self : null;
const isNode = typeof self === "undefined";
const HDR_MAT_BYTES = 0;
const HDR_SORTED_Q_BYTES = 4096;
const HDR_OFFSETS_BYTES = 4224;
const HDR_PREEXP_FLAG_BYTES = 13824;
const HDR_THREAD_SCRATCH_BYTES = 13840;
const DATA_PTR = ${WASM_HEADER_BYTES};

function decodeBase64(b64) {
  if (typeof Buffer !== "undefined") return new Uint8Array(Buffer.from(b64, "base64"));
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

let workerId = 0;
let numWorkers = 1;
let wasmMod = null;
let wasmMem = null;
let wasmInst = null;
let syncI32 = null;
let cachedBuf = null;
let hdrF64 = null;
let hdrI32 = null;
let preexpI32 = null;

function ensureBound(mem) {
  if (wasmInst && wasmMem === mem) {
    if (cachedBuf !== mem.buffer) {
      cachedBuf = mem.buffer;
      hdrF64 = new Float64Array(cachedBuf, HDR_MAT_BYTES, 512);
      hdrI32 = new Int32Array(cachedBuf, HDR_SORTED_Q_BYTES, 96);
      preexpI32 = new Int32Array(cachedBuf, HDR_PREEXP_FLAG_BYTES, 1);
    }
    return;
  }
  wasmMem = mem;
  wasmInst = new WebAssembly.Instance(wasmMod, { env: { memory: mem } });
  cachedBuf = mem.buffer;
  hdrF64 = new Float64Array(cachedBuf, HDR_MAT_BYTES, 512);
  hdrI32 = new Int32Array(cachedBuf, HDR_SORTED_Q_BYTES, 96);
  preexpI32 = new Int32Array(cachedBuf, HDR_PREEXP_FLAG_BYTES, 1);
}

function writeSorted(qubits) {
  const sorted = qubits.slice(0).sort((a, b) => a - b);
  for (let i = 0; i < sorted.length; i++) hdrI32[i] = sorted[i];
}

function writeSortedAndOffsets(qubits) {
  const k = qubits.length;
  const sorted = qubits.slice(0).sort((a, b) => a - b);
  for (let i = 0; i < k; i++) hdrI32[i] = sorted[i];
  const offBase = (HDR_OFFSETS_BYTES - HDR_SORTED_Q_BYTES) >> 2;
  hdrI32[offBase] = 0;
  for (let bit = 0; bit < k; bit++) {
    const half = 1 << bit;
    const qMask = 1 << qubits[bit];
    for (let j = 0; j < half; j++) {
      hdrI32[offBase + half + j] = hdrI32[offBase + j] | qMask;
    }
  }
}

function getFullK(op, n) {
  switch (op.kind) {
    case "nop":
    case "barrier":
      return 0;
    case "x": case "y": case "z": case "s": case "sdg": case "phase1q":
    case "h": case "rx": case "ry": case "rz": case "u2x2":
      return 1 << (n - 1);
    case "cx": case "cz": case "cp": case "swap":
      return 1 << (n - 2);
    case "ccx":
    case "cswap":
      return 1 << (n - 3);
    case "mcx":
    case "cu2x2":
      return 1 << (n - op.allQubits.length);
    case "diagn":
    case "matn":
      return 1 << (n - op.qubits.length);
    default:
      return 0;
  }
}

function prepareHeader(op, ex, precision) {
  const expandFn = precision === "float64" ? ex.expand_mat_f64 : ex.expand_mat_f32;
  switch (op.kind) {
    case "u2x2":
      hdrF64.set(op.mat, 0);
      break;
    case "ccx":
      writeSorted([op.c0, op.c1, op.tgt]);
      break;
    case "cswap":
      writeSorted([op.ctrl, op.q0, op.q1]);
      break;
    case "mcx":
      writeSorted(op.allQubits);
      break;
    case "cu2x2":
      hdrF64.set(op.mat, 0);
      writeSorted(op.allQubits);
      break;
    case "diagn":
      hdrF64.set(op.diag, 0);
      writeSortedAndOffsets(op.qubits);
      if (expandFn) expandFn(1 << op.qubits.length);
      break;
    case "matn":
      hdrF64.set(op.mat, 0);
      if (op.qubits.length === 2) {
        if (expandFn) expandFn(16);
      } else {
        writeSortedAndOffsets(op.qubits);
        if (expandFn) expandFn(1 << (op.qubits.length * 2));
      }
      break;
  }
}

function computeRange(op, fullK, id, totalW) {
  if (fullK <= 0) return [0, 0];
  let activeW = totalW;
  if (fullK < 256) activeW = 1;
  else if (op.kind === "matn" && op.qubits.length === 4 && activeW > 4) activeW = 4;
  else if (op.kind === "matn" && op.qubits.length === 3 && activeW > 8) activeW = 8;

  if (id >= activeW) return [0, 0];
  if (activeW === 1) return [0, fullK];

  const rawChunk = Math.ceil(fullK / activeW);
  const alignedChunk = (rawChunk + 63) & ~63;
  const startK = id * alignedChunk;
  if (startK >= fullK) return [0, 0];
  const endK = Math.min(fullK, startK + alignedChunk);
  return [startK, endK];
}

function execSlice(op, ex, precision, startK, endK) {
  if (startK >= endK) return;
  const isF64 = precision === "float64";

  switch (op.kind) {
    case "x": (isF64 ? ex.apply_x_f64 : ex.apply_x_f32)(DATA_PTR, op.q, startK, endK); return;
    case "y": (isF64 ? ex.apply_y_f64 : ex.apply_y_f32)(DATA_PTR, op.q, startK, endK); return;
    case "z": (isF64 ? ex.apply_z_f64 : ex.apply_z_f32)(DATA_PTR, op.q, startK, endK); return;
    case "s": (isF64 ? ex.apply_phase_f64 : ex.apply_phase_f32)(DATA_PTR, op.q, 0, 1, startK, endK); return;
    case "sdg": (isF64 ? ex.apply_phase_f64 : ex.apply_phase_f32)(DATA_PTR, op.q, 0, -1, startK, endK); return;
    case "phase1q": (isF64 ? ex.apply_phase_f64 : ex.apply_phase_f32)(DATA_PTR, op.q, op.cosL, op.sinL, startK, endK); return;
    case "h": (isF64 ? ex.apply_h_f64 : ex.apply_h_f32)(DATA_PTR, op.q, startK, endK); return;
    case "rx": (isF64 ? ex.apply_rx_f64 : ex.apply_rx_f32)(DATA_PTR, op.q, op.c, op.s, startK, endK); return;
    case "ry": (isF64 ? ex.apply_ry_f64 : ex.apply_ry_f32)(DATA_PTR, op.q, op.c, op.s, startK, endK); return;
    case "rz": (isF64 ? ex.apply_rz_f64 : ex.apply_rz_f32)(DATA_PTR, op.q, op.c, op.s, startK, endK); return;
    case "u2x2": (isF64 ? ex.apply_u2x2_f64 : ex.apply_u2x2_f32)(DATA_PTR, op.q, startK, endK); return;
    case "cx": (isF64 ? ex.apply_cx_f64 : ex.apply_cx_f32)(DATA_PTR, op.ctrl, op.tgt, startK, endK); return;
    case "cz": (isF64 ? ex.apply_cz_f64 : ex.apply_cz_f32)(DATA_PTR, op.q0, op.q1, startK, endK); return;
    case "cp": (isF64 ? ex.apply_cp_f64 : ex.apply_cp_f32)(DATA_PTR, op.q0, op.q1, op.cosL, op.sinL, startK, endK); return;
    case "swap": (isF64 ? ex.apply_swap_f64 : ex.apply_swap_f32)(DATA_PTR, op.q0, op.q1, startK, endK); return;
    case "ccx": (isF64 ? ex.apply_mcx_f64 : ex.apply_mcx_f32)(DATA_PTR, 3, (1 << op.c0) | (1 << op.c1), 1 << op.tgt, startK, endK); return;
    case "cswap": (isF64 ? ex.apply_cswap_f64 : ex.apply_cswap_f32)(DATA_PTR, 1 << op.q0, 1 << op.q1, 1 << op.ctrl, startK, endK); return;
    case "mcx": (isF64 ? ex.apply_mcx_f64 : ex.apply_mcx_f32)(DATA_PTR, op.allQubits.length, op.onesMask, 1 << op.tgt, startK, endK); return;
    case "cu2x2": (isF64 ? ex.apply_controlled_u2x2_f64 : ex.apply_controlled_u2x2_f32)(DATA_PTR, op.allQubits.length, op.onesMask, 1 << op.tgt, startK, endK); return;
    case "diagn": (isF64 ? ex.apply_diag_n_f64 : ex.apply_diag_n_f32)(DATA_PTR, op.qubits.length, startK, endK); return;
    case "matn":
      if (op.qubits.length === 2) {
        (isF64 ? ex.apply_mat_2q_f64 : ex.apply_mat_2q_f32)(DATA_PTR, op.qubits[0], op.qubits[1], startK, endK);
      } else {
        const scratchPtr = HDR_THREAD_SCRATCH_BYTES + workerId * 512;
        (isF64 ? ex.apply_mat_n_f64 : ex.apply_mat_n_f32)(DATA_PTR, op.qubits.length, scratchPtr, startK, endK);
      }
      return;
  }
}

function handleMessage(msg) {
  if (msg.type === "init") {
    workerId = msg.workerId;
    numWorkers = msg.numWorkers;
    syncI32 = new Int32Array(msg.syncSAB);
    if (msg.wasmModule instanceof WebAssembly.Module) {
      wasmMod = msg.wasmModule;
    } else {
      wasmMod = new WebAssembly.Module(decodeBase64(msg.wasmBase64));
    }
    port.postMessage({ type: "ready", workerId });
    return;
  }

  if (msg.type === "runBatch") {
    try {
      ensureBound(msg.wasmMemory);
      const ex = wasmInst.exports;
      const ops = msg.ops;
      const n = msg.numQubits;
      const precision = msg.precision;

      if (workerId === 0) {
        Atomics.store(preexpI32, 0, 1);
      }

      for (let i = 0; i < ops.length; i++) {
        if (Atomics.load(syncI32, 2) !== 0) break;
        const op = ops[i];
        const stepVal = i + 1;

        if (workerId === 0) {
          prepareHeader(op, ex, precision);
          Atomics.store(syncI32, 1, stepVal);
          Atomics.notify(syncI32, 1);
        } else {
          let cur;
          while ((cur = Atomics.load(syncI32, 1)) < stepVal && Atomics.load(syncI32, 2) === 0) {
            Atomics.wait(syncI32, 1, cur);
          }
          if (Atomics.load(syncI32, 2) !== 0) break;
        }

        const fullK = getFullK(op, n);
        const range = computeRange(op, fullK, workerId, numWorkers);
        execSlice(op, ex, precision, range[0], range[1]);

        const targetDone = (i + 1) * numWorkers;
        const prev = Atomics.add(syncI32, 0, 1);
        if (workerId === 0) {
          let curDone;
          while ((curDone = Atomics.load(syncI32, 0)) < targetDone && Atomics.load(syncI32, 2) === 0) {
            Atomics.wait(syncI32, 0, curDone);
          }
        } else if (prev + 1 === targetDone) {
          Atomics.notify(syncI32, 0);
        }
      }

      if (workerId === 0) {
        Atomics.store(preexpI32, 0, 0);
        port.postMessage({ type: "batchDone", batchId: msg.batchId, aborted: Atomics.load(syncI32, 2) !== 0 });
      }
    } catch (err) {
      if (workerId === 0) {
        Atomics.store(preexpI32, 0, 0);
      }
      Atomics.store(syncI32, 2, 1);
      Atomics.notify(syncI32, 0);
      Atomics.notify(syncI32, 1);
      port.postMessage({ type: "batchError", batchId: msg.batchId, message: err && err.message ? err.message : String(err) });
    }
  }
}

if (!isNode && port) {
  port.onmessage = (e) => handleMessage(e.data);
} else if (typeof require === "function") {
  port = require("worker_threads").parentPort;
  port.on("message", handleMessage);
} else {
  import("node:worker_threads").then((m) => {
    port = m.parentPort;
    port.on("message", handleMessage);
  });
}
`;

let nodeWorkerModPromise = null;
function loadNodeWorkerThreads() {
  if (!nodeWorkerModPromise && typeof process !== "undefined" && process.versions?.node) {
    const spec = "node:" + "worker_threads";
    nodeWorkerModPromise = import(spec);
  }
  return nodeWorkerModPromise;
}

/**
 * Pool of reusable WASM-SIMD shared-memory worker threads.
 */
class WorkerPoolExecutor {
  constructor(numWorkers) {
    const caps = detectCapabilities();
    const defaultWorkers = Math.max(1, Math.min(caps.logicalCores || 4, 8));
    this.numWorkers = numWorkers || defaultWorkers;
    this.workers = [];
    this.isNode = typeof Worker === "undefined";
    this.blobUrl = null;
    this.syncSAB = new SharedArrayBuffer(64);
    this.syncI32 = new Int32Array(this.syncSAB);
    this.initialized = false;
    this.initPromise = null;
    this.nextBatchId = 1;
    this.pending = new Map();
    this.wasmModule = null;
  }

  async ensureInitialized() {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const caps = detectCapabilities();
      if (!caps.hasMultithreading) {
        throw new CapabilityError("SharedArrayBuffer + Workers multithreading is not available in this runtime.");
      }

      // Decode & precompile WASM module once cleanly so worker[0..W-1] share or instantiate swiftly
      const b64 = WASM_BASE64.simdThreads;
      const bin = typeof Buffer !== "undefined"
        ? new Uint8Array(Buffer.from(b64, "base64"))
        : Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      try {
        this.wasmModule = await WebAssembly.compile(bin);
      } catch {
        this.wasmModule = null;
      }

      let NodeWorkerCtor = null;
      if (this.isNode) {
        const mod = await loadNodeWorkerThreads();
        NodeWorkerCtor = mod.Worker;
      } else if (typeof Worker === "function" && typeof Blob === "function" && typeof URL?.createObjectURL === "function") {
        const blob = new Blob([WORKER_SCRIPT], { type: "text/javascript" });
        this.blobUrl = URL.createObjectURL(blob);
      } else {
        throw new CapabilityError("No Web Worker or worker_threads constructor available.");
      }

      const readyPromises = [];
      for (let i = 0; i < this.numWorkers; i++) {
        const worker = this.isNode
          ? new NodeWorkerCtor(WORKER_SCRIPT, { eval: true })
          : new Worker(this.blobUrl);

        const p = new Promise((resolve, reject) => {
          const onMsg = (msg) => {
            if (msg.type === "ready") {
              resolve();
            } else if (msg.type === "batchDone") {
              const entry = this.pending.get(msg.batchId);
              if (entry) {
                this.pending.delete(msg.batchId);
                entry.resolve(msg);
              }
            } else if (msg.type === "batchError") {
              const entry = this.pending.get(msg.batchId);
              if (entry) {
                this.pending.delete(msg.batchId);
                entry.reject(new Error(msg.message));
              }
            }
          };

          if (this.isNode) {
            worker.on("message", onMsg);
            worker.on("error", (err) => {
              for (const entry of this.pending.values()) entry.reject(err);
              this.pending.clear();
              reject(err);
            });
          } else {
            worker.onmessage = (e) => onMsg(e.data);
            worker.onerror = (e) => {
              const err = new Error(e.message || "Worker runtime error");
              for (const entry of this.pending.values()) entry.reject(err);
              this.pending.clear();
              reject(err);
            };
          }
        });

        readyPromises.push(p);
        this.workers.push(worker);
        worker.postMessage({
          type: "init",
          workerId: i,
          numWorkers: this.numWorkers,
          syncSAB: this.syncSAB,
          wasmModule: this.wasmModule,
          wasmBase64: this.wasmModule ? null : b64
        });
      }

      await Promise.all(readyPromises);
      if (this.isNode) {
        for (const w of this.workers) {
          if (typeof w.unref === "function") w.unref();
        }
      }
      this.initialized = true;
    })();

    return this.initPromise;
  }

  async runBatch(ops, stateBuffer, options = {}) {
    if (!ops.length) return;
    await this.ensureInitialized();

    Atomics.store(this.syncI32, 0, 0);
    Atomics.store(this.syncI32, 1, 0);
    Atomics.store(this.syncI32, 2, 0);

    const batchId = this.nextBatchId++;
    const timeoutMs = typeof options.timeoutMs === "number" ? options.timeoutMs : 0;
    const signal = options.signal || null;

    if (signal && signal.aborted) {
      throw new ExecutionTimeoutError("Circuit execution aborted by AbortSignal.");
    }

    const donePromise = new Promise((resolve, reject) => {
      this.pending.set(batchId, { resolve, reject });
    });

    const onAbort = () => {
      Atomics.store(this.syncI32, 2, 1);
      Atomics.notify(this.syncI32, 0);
      Atomics.notify(this.syncI32, 1);
    };
    if (signal) signal.addEventListener("abort", onAbort, { once: true });

    let timer = null;
    if (timeoutMs > 0) {
      timer = setTimeout(onAbort, timeoutMs);
    }

    const payload = {
      type: "runBatch",
      batchId,
      ops,
      wasmMemory: stateBuffer.wasmMemory,
      numQubits: stateBuffer.numQubits,
      precision: stateBuffer.precision
    };
    if (this.isNode && this.workers[0] && typeof this.workers[0].ref === "function") {
      this.workers[0].ref();
    }
    for (let i = 0; i < this.workers.length; i++) {
      this.workers[i].postMessage(payload);
    }

    try {
      const res = await donePromise;
      if (res && res.aborted) {
        if (signal && signal.aborted) {
          throw new ExecutionTimeoutError("Circuit execution aborted by AbortSignal.");
        }
        throw new ExecutionTimeoutError(`Circuit execution exceeded timeout of ${timeoutMs}ms.`);
      }
    } finally {
      if (this.isNode && this.workers[0] && typeof this.workers[0].unref === "function") {
        this.workers[0].unref();
      }
      if (timer) clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", onAbort);
      const hdrPre = new Int32Array(stateBuffer.wasmMemory.buffer, HDR_PREEXP_FLAG_BYTE, 1);
      Atomics.store(hdrPre, 0, 0);
    }
  }

  /**
   * Execute an entire IR sequence over StateBuffer, splitting cleanly around measurements, resets, callbacks, and JS fallbacks.
   */
  async executeCircuit(irOps, stateBuffer, options = {}, circuit = null) {
    await this.ensureInitialized();

    const hasCallbacks = Boolean(options.onGate || options.onColumn);
    const timeoutMs = typeof options.timeoutMs === "number" ? options.timeoutMs : 0;
    const signal = options.signal || null;
    const startWall = performance.now();
    const numQubits = stateBuffer.numQubits;
    const precision = stateBuffer.precision;

    let batch = [];
    let gateCounter = 0;
    let lastCol = -1;

    const flushBatch = async () => {
      if (!batch.length) return;
      const elapsed = performance.now() - startWall;
      const remainingTimeout = timeoutMs > 0 ? Math.max(1, timeoutMs - elapsed) : 0;
      await this.runBatch(batch, stateBuffer, { timeoutMs: remainingTimeout, signal });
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
        await flushBatch();
        if (op.col >= 0 && op.col !== lastCol) {
          if (lastCol >= 0 && options.onColumn) options.onColumn(lastCol);
          lastCol = op.col;
        }
      }

      const needsMainThread = Boolean(op.condition && op.condition.creg) ||
        op.kind === "measure" ||
        op.kind === "reset" ||
        !canRunInWasmWorker(op, numQubits, precision);

      if (needsMainThread) {
        await flushBatch();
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
      } else if (op.kind !== "nop" && op.kind !== "barrier") {
        batch.push(op);
        if (batch.length >= 2000) {
          await flushBatch();
        }
      }

      if (hasCallbacks && op.col >= 0) {
        await flushBatch();
        gateCounter++;
        if (options.onGate) options.onGate(op.col, op.wire, gateCounter);
      }
    }

    await flushBatch();
    if (hasCallbacks && lastCol >= 0 && options.onColumn) {
      options.onColumn(lastCol);
    }
  }

  terminate() {
    Atomics.store(this.syncI32, 2, 1);
    Atomics.notify(this.syncI32, 0);
    Atomics.notify(this.syncI32, 1);
    for (const w of this.workers) {
      try { w.terminate(); } catch { /* ignore */ }
    }
    this.workers = [];
    if (this.blobUrl && typeof URL?.revokeObjectURL === "function") {
      try { URL.revokeObjectURL(this.blobUrl); } catch { /* ignore */ }
      this.blobUrl = null;
    }
    this.initialized = false;
    this.initPromise = null;
  }
}

let sharedPool = null;

/**
 * Return singleton reusable WorkerPoolExecutor (created lazily).
 * @param {number} [numWorkers]
 * @returns {Promise<WorkerPoolExecutor>}
 */
async function createWorkerExecutor(numWorkers) {
  if (!sharedPool || (numWorkers && sharedPool.numWorkers !== numWorkers)) {
    if (sharedPool && numWorkers && sharedPool.numWorkers !== numWorkers) {
      sharedPool.terminate();
    }
    sharedPool = new WorkerPoolExecutor(numWorkers);
  }
  await sharedPool.ensureInitialized();
  return sharedPool;
}

function disposeWorkerPool() {
  if (sharedPool) {
    sharedPool.terminate();
    sharedPool = null;
  }
}

exports.createWorkerExecutor = createWorkerExecutor;
exports.disposeWorkerPool = disposeWorkerPool;
exports.WorkerPoolExecutor = WorkerPoolExecutor;

},
"workers/webgpu-backend.js": function(exports, __req) {
/**
 * Optional WebGPU Compute Shader Execution Backend.
 * Batches unitary 1-qubit and 2-qubit gate operations into dynamic-uniform GPU command buffers
 * over complex64 (`array<vec2<f32>>`) storage buffers and falls back gracefully when unavailable.
 */

const { applyOpOnViewJS } = __req("kernels/wasm-backend.js");
const { applyResetQubit } = __req("kernels/js-kernels.js");
const { CapabilityError, ExecutionTimeoutError } = __req("errors.js");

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

class WebGPUExecutor {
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

async function createWebGPUExecutor() {
  if (!sharedGpuExecutor) {
    sharedGpuExecutor = new WebGPUExecutor();
  }
  await sharedGpuExecutor.ensureInitialized();
  return sharedGpuExecutor;
}

exports.createWebGPUExecutor = createWebGPUExecutor;
exports.WebGPUExecutor = WebGPUExecutor;

},
"index.js": function(exports, __req) {
/**
 * Public entry point for the Quantum Statevector Simulator.
 * Exposes the `QuantumCircuit` API default & named exports,
 * plus capability probe, error classes, and hardware backend warmup helpers.
 */

const { QuantumCircuit, registerAsyncBackends } = __req("compat/quantum-circuit.js");
const { detectCapabilities, refineHostCapabilitiesAsync } = __req("memory/capability-probe.js");
const { estimateStatevectorMemory, StateBuffer } = __req("memory/state-buffer.js");
const { warmUpWasmAsync } = __req("kernels/wasm-backend.js");
const { createWorkerExecutor } = __req("workers/worker-runtime.js");
const { createWebGPUExecutor } = __req("workers/webgpu-backend.js");
const errors = __req("errors.js");

registerAsyncBackends({
  workerExecutor: createWorkerExecutor,
  webgpuExecutor: createWebGPUExecutor
});

exports.QuantumCircuit = QuantumCircuit;
exports.detectCapabilities = detectCapabilities;
exports.refineHostCapabilitiesAsync = refineHostCapabilitiesAsync;
exports.estimateStatevectorMemory = estimateStatevectorMemory;
exports.StateBuffer = StateBuffer;
exports.warmUpWasmAsync = warmUpWasmAsync;
exports.errors = errors;

Object.assign(exports, __req("errors.js"));

exports.default = QuantumCircuit;

}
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

export const QuantumCircuit = __entry.QuantumCircuit;
export const detectCapabilities = __entry.detectCapabilities;
export const refineHostCapabilitiesAsync = __entry.refineHostCapabilitiesAsync;
export const estimateStatevectorMemory = __entry.estimateStatevectorMemory;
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
