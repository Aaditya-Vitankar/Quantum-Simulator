/**
 * Pure-JS safe expression formatter and shared exporter utilities.
 * Mirrors mathjs AST serialization (`math.parse(s).toString({ handler, replaceVars })`)
 * and QConvert notebook / script / indentation formatting without external dependencies or eval().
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
export function parseAndFormatExpr(expr, options = {}) {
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

export function isPlainObject(item) {
  return Boolean(item && typeof item === "object" && !Array.isArray(item));
}

export function deepMerge(target, source) {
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

export function qubitLetter(n, max) {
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

export function getIndent(depth) {
  return "    ".repeat(Math.max(0, depth || 0));
}

export function adjustIndentation(addStr, indent = "") {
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

export function formatCommentBlock(comment, prefix = "# ", extraIndent = "") {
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

export function formatJupyterNotebook(sourceCode, options = {}) {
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

export function wrapPep723Script(code, packageList = []) {
  if (!packageList.length) return code;
  const deps = packageList.map((pkg) => `#     "${pkg}"`).join(",\n");
  return `# /// script\n# dependencies = [\n${deps}\n# ]\n# ///\n\n${code}`;
}
