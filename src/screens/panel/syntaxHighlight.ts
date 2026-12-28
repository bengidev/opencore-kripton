export type TokenKind =
  | "text"
  | "keyword"
  | "function"
  | "type"
  | "string"
  | "number"
  | "comment"
  | "operator"
  | "punctuation";

export interface TokenSpan {
  kind: TokenKind;
  value: string;
}

const JS_KEYWORDS = new Set([
  "as",
  "async",
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "debugger",
  "default",
  "delete",
  "do",
  "else",
  "enum",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "from",
  "function",
  "get",
  "if",
  "implements",
  "import",
  "in",
  "instanceof",
  "interface",
  "let",
  "namespace",
  "new",
  "null",
  "of",
  "override",
  "private",
  "protected",
  "public",
  "readonly",
  "return",
  "satisfies",
  "set",
  "static",
  "super",
  "switch",
  "this",
  "throw",
  "true",
  "try",
  "type",
  "typeof",
  "undefined",
  "var",
  "void",
  "while",
  "with",
  "yield",
]);

const RUST_KEYWORDS = new Set([
  "as",
  "async",
  "await",
  "break",
  "const",
  "continue",
  "crate",
  "dyn",
  "else",
  "enum",
  "extern",
  "false",
  "fn",
  "for",
  "if",
  "impl",
  "in",
  "let",
  "loop",
  "match",
  "mod",
  "move",
  "mut",
  "pub",
  "ref",
  "return",
  "Self",
  "self",
  "static",
  "struct",
  "super",
  "trait",
  "true",
  "type",
  "unsafe",
  "use",
  "where",
  "while",
]);

const PY_KEYWORDS = new Set([
  "and",
  "as",
  "assert",
  "async",
  "await",
  "break",
  "class",
  "continue",
  "def",
  "del",
  "elif",
  "else",
  "except",
  "False",
  "finally",
  "for",
  "from",
  "global",
  "if",
  "import",
  "in",
  "is",
  "lambda",
  "None",
  "nonlocal",
  "not",
  "or",
  "pass",
  "raise",
  "return",
  "True",
  "try",
  "while",
  "with",
  "yield",
]);

const SHELL_KEYWORDS = new Set([
  "case",
  "do",
  "done",
  "elif",
  "else",
  "esac",
  "export",
  "fi",
  "for",
  "function",
  "if",
  "in",
  "local",
  "readonly",
  "return",
  "then",
  "unset",
  "until",
  "while",
]);

const DATA_KEYWORDS = new Set(["true", "false", "null", "yes", "no"]);

const BUILTIN_TYPES = new Set([
  "Array",
  "Boolean",
  "Date",
  "Error",
  "Map",
  "Number",
  "Object",
  "Promise",
  "Readonly",
  "Record",
  "RegExp",
  "Set",
  "String",
  "Symbol",
  "any",
  "bigint",
  "bool",
  "boolean",
  "char",
  "f32",
  "f64",
  "i8",
  "i16",
  "i32",
  "i64",
  "i128",
  "isize",
  "never",
  "number",
  "object",
  "str",
  "string",
  "symbol",
  "u8",
  "u16",
  "u32",
  "u64",
  "u128",
  "unknown",
  "usize",
  "void",
]);

const MULTI_CHAR_OPERATORS = [
  "===",
  "!==",
  ">>>",
  "...",
  "??=",
  "&&=",
  "||=",
  "<<=",
  ">>=",
  "=>",
  "<=",
  ">=",
  "==",
  "!=",
  "&&",
  "||",
  "??",
  "?.",
  "::",
  "->",
  "+=",
  "-=",
  "*=",
  "/=",
  "%=",
  "<<",
  ">>",
  "++",
  "--",
];

const SINGLE_CHAR_OPERATORS = new Set([
  "=",
  "+",
  "-",
  "*",
  "/",
  "%",
  "<",
  ">",
  "!",
  "&",
  "|",
  "^",
  "~",
  "?",
  ":",
]);

const PUNCTUATION_CHARS = new Set(["(", ")", "{", "}", "[", "]", ",", ";", "."]);

export function normalizeLanguage(language?: string): string {
  const lower = (language ?? "").trim().toLowerCase();
  if (lower === "typescript" || lower === "ts" || lower === "mts" || lower === "cts") return "ts";
  if (lower === "tsx") return "tsx";
  if (
    lower === "javascript" ||
    lower === "js" ||
    lower === "mjs" ||
    lower === "cjs"
  ) {
    return "js";
  }
  if (lower === "jsx") return "jsx";
  if (lower === "rust" || lower === "rs") return "rust";
  if (lower === "python" || lower === "py") return "python";
  if (lower === "markdown" || lower === "md" || lower === "mdx") return "markdown";
  if (lower === "json" || lower === "jsonc") return "json";
  if (lower === "css" || lower === "scss" || lower === "sass") return "css";
  if (lower === "html" || lower === "htm" || lower === "xml" || lower === "svg") return "html";
  if (lower === "yaml" || lower === "yml") return "yaml";
  if (lower === "toml") return "toml";
  if (lower === "sh" || lower === "bash" || lower === "zsh" || lower === "shell") return "shell";
  return lower || "text";
}

function getKeywordSet(lang: string): ReadonlySet<string> {
  if (lang === "ts" || lang === "tsx" || lang === "js" || lang === "jsx") return JS_KEYWORDS;
  if (lang === "rust") return RUST_KEYWORDS;
  if (lang === "python") return PY_KEYWORDS;
  if (lang === "shell") return SHELL_KEYWORDS;
  if (lang === "json" || lang === "toml" || lang === "yaml") return DATA_KEYWORDS;
  return JS_KEYWORDS;
}

function pushToken(out: TokenSpan[], kind: TokenKind, value: string): void {
  if (value.length === 0) return;
  const prev = out[out.length - 1];
  if (prev && prev.kind === kind && (kind === "text" || kind === "comment")) {
    prev.value += value;
    return;
  }
  out.push({ kind, value });
}

function isIdentStart(ch: string): boolean {
  return (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_" || ch === "$";
}

function isIdentPart(ch: string): boolean {
  return isIdentStart(ch) || (ch >= "0" && ch <= "9");
}

function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}

function isHexDigit(ch: string): boolean {
  return (
    isDigit(ch) ||
    (ch >= "a" && ch <= "f") ||
    (ch >= "A" && ch <= "F")
  );
}

function isWhitespace(ch: string): boolean {
  return ch === " " || ch === "\t" || ch === "\r";
}

function isPascalCase(word: string): boolean {
  return word.length >= 2 && word[0] >= "A" && word[0] <= "Z" && /[a-z]/.test(word);
}

function readStringLiteral(line: string, start: number, quote: string): number {
  let i = start + 1;
  while (i < line.length) {
    const ch = line[i];
    if (ch === "\\") {
      i += 2;
      continue;
    }
    if (ch === quote) {
      return i + 1;
    }
    i += 1;
  }
  return line.length;
}

function readNumberLiteral(line: string, start: number): number {
  let i = start;
  if (line[i] === "0" && i + 1 < line.length) {
    const next = line[i + 1];
    if (next === "x" || next === "X") {
      i += 2;
      while (i < line.length && (isHexDigit(line[i]) || line[i] === "_")) i += 1;
      if (line[i] === "n") i += 1;
      return i;
    }
    if (next === "b" || next === "B" || next === "o" || next === "O") {
      i += 2;
      while (i < line.length && (isDigit(line[i]) || line[i] === "_")) i += 1;
      if (line[i] === "n") i += 1;
      return i;
    }
  }

  while (i < line.length && (isDigit(line[i]) || line[i] === "_")) i += 1;
  if (line[i] === "." && i + 1 < line.length && isDigit(line[i + 1])) {
    i += 1;
    while (i < line.length && (isDigit(line[i]) || line[i] === "_")) i += 1;
  }
  if ((line[i] === "e" || line[i] === "E") && i + 1 < line.length) {
    let exp = i + 1;
    if (line[exp] === "+" || line[exp] === "-") exp += 1;
    if (exp < line.length && isDigit(line[exp])) {
      i = exp;
      while (i < line.length && isDigit(line[i])) i += 1;
    }
  }
  if (line[i] === "n") {
    i += 1;
  }
  return i;
}

function matchMultiOperator(line: string, start: number): string | null {
  for (const op of MULTI_CHAR_OPERATORS) {
    if (line.startsWith(op, start)) {
      return op;
    }
  }
  return null;
}

function tokenizeMarkdownLine(line: string): TokenSpan[] {
  const out: TokenSpan[] = [];
  if (/^\s*#{1,6}\s/.test(line)) {
    pushToken(out, "keyword", line);
    return out;
  }

  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (ch === "`") {
      const end = readStringLiteral(line, i, "`");
      pushToken(out, "string", line.slice(i, end));
      i = end;
      continue;
    }
    if (isDigit(ch)) {
      const end = readNumberLiteral(line, i);
      pushToken(out, "number", line.slice(i, end));
      i = end;
      continue;
    }
    pushToken(out, "text", ch);
    i += 1;
  }
  return out;
}

export function tokenizeLine(line: string, language: string): TokenSpan[] {
  if (line.length === 0) return [];

  const lang = normalizeLanguage(language);
  if (lang === "markdown") {
    return tokenizeMarkdownLine(line);
  }

  const out: TokenSpan[] = [];
  const keywords = getKeywordSet(lang);
  const supportsSlashComment =
    lang === "ts" ||
    lang === "tsx" ||
    lang === "js" ||
    lang === "jsx" ||
    lang === "rust" ||
    lang === "css" ||
    lang === "json";
  const supportsHashComment = lang === "python" || lang === "shell" || lang === "toml" || lang === "yaml";
  const supportsHtmlComment = lang === "html";
  const supportsBacktick = lang !== "json" && lang !== "css" && lang !== "html";

  let i = 0;
  while (i < line.length) {
    const ch = line[i];

    // Whitespace
    if (isWhitespace(ch)) {
      let end = i + 1;
      while (end < line.length && isWhitespace(line[end])) end += 1;
      pushToken(out, "text", line.slice(i, end));
      i = end;
      continue;
    }

    // HTML comments
    if (supportsHtmlComment && line.startsWith("<!--", i)) {
      const closeIdx = line.indexOf("-->", i + 4);
      const end = closeIdx === -1 ? line.length : closeIdx + 3;
      pushToken(out, "comment", line.slice(i, end));
      i = end;
      continue;
    }

    // Line comment: //
    if (supportsSlashComment && ch === "/" && line[i + 1] === "/") {
      pushToken(out, "comment", line.slice(i));
      break;
    }

    // Block comment: /* ... */
    if (supportsSlashComment && ch === "/" && line[i + 1] === "*") {
      const closeIdx = line.indexOf("*/", i + 2);
      const end = closeIdx === -1 ? line.length : closeIdx + 2;
      pushToken(out, "comment", line.slice(i, end));
      i = end;
      continue;
    }

    // Hash comment
    if (supportsHashComment && ch === "#") {
      pushToken(out, "comment", line.slice(i));
      break;
    }

    // CSS at-rules (@media, @keyframes, etc.)
    if (lang === "css" && ch === "@" && i + 1 < line.length && isIdentStart(line[i + 1])) {
      let end = i + 2;
      while (end < line.length && (isIdentPart(line[end]) || line[end] === "-")) end += 1;
      pushToken(out, "keyword", line.slice(i, end));
      i = end;
      continue;
    }

    // CSS color literal (#fff, #123456)
    if (lang === "css" && ch === "#") {
      let end = i + 1;
      while (end < line.length && isHexDigit(line[end])) end += 1;
      pushToken(out, end > i + 1 ? "number" : "punctuation", line.slice(i, end));
      i = end;
      continue;
    }

    // String literals
    if (ch === '"' || ch === "'" || (supportsBacktick && ch === "`")) {
      const end = readStringLiteral(line, i, ch);
      pushToken(out, "string", line.slice(i, end));
      i = end;
      continue;
    }

    // Numbers
    if (isDigit(ch)) {
      const end = readNumberLiteral(line, i);
      pushToken(out, "number", line.slice(i, end));
      i = end;
      continue;
    }

    // Identifiers, keywords, types, functions
    if (isIdentStart(ch)) {
      let end = i + 1;
      while (end < line.length && isIdentPart(line[end])) end += 1;
      const word = line.slice(i, end);

      let lookahead = end;
      while (lookahead < line.length && isWhitespace(line[lookahead])) lookahead += 1;
      const nextChar = line[lookahead];

      let kind: TokenKind = "text";
      if (keywords.has(word)) {
        kind = "keyword";
      } else if (BUILTIN_TYPES.has(word) && lang !== "json") {
        kind = "type";
      } else if (nextChar === "(" && lang !== "json") {
        kind = "function";
      } else if (isPascalCase(word) && lang !== "json") {
        kind = "type";
      }

      pushToken(out, kind, word);
      i = end;
      continue;
    }

    // Multi-char operators
    const multiOp = matchMultiOperator(line, i);
    if (multiOp) {
      pushToken(out, "operator", multiOp);
      i += multiOp.length;
      continue;
    }

    // Single-char operators
    if (SINGLE_CHAR_OPERATORS.has(ch)) {
      pushToken(out, "operator", ch);
      i += 1;
      continue;
    }

    // Punctuation
    if (PUNCTUATION_CHARS.has(ch)) {
      pushToken(out, "punctuation", ch);
      i += 1;
      continue;
    }

    pushToken(out, "text", ch);
    i += 1;
  }

  return out;
}
