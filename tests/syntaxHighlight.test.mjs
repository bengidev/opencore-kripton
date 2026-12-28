import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("tokenizeLine classifies TypeScript tokens accurately and is lossless", async () => {
  const { tokenizeLine } = await import("../src/screens/panel/syntaxHighlight.ts");

  const line = "const count = 42; // hi";
  const tokens = tokenizeLine(line, "ts");

  assert.equal(
    tokens.map((t) => t.value).join(""),
    line,
    "concatenated token values must equal the exact input line",
  );

  assert.deepEqual(
    tokens.find((t) => t.value === "const"),
    { kind: "keyword", value: "const" },
  );
  assert.deepEqual(
    tokens.find((t) => t.value === "42"),
    { kind: "number", value: "42" },
  );
  assert.deepEqual(
    tokens.find((t) => t.value === "// hi"),
    { kind: "comment", value: "// hi" },
  );
  assert.deepEqual(
    tokens.find((t) => t.value === "="),
    { kind: "operator", value: "=" },
  );
  assert.deepEqual(
    tokens.find((t) => t.value === ";"),
    { kind: "punctuation", value: ";" },
  );
});

test("tokenizeLine preserves exact source text across languages and edge cases", async () => {
  const { tokenizeLine } = await import("../src/screens/panel/syntaxHighlight.ts");

  const samples = [
    ["", "ts"],
    ['export function greet(name: string): Promise<string> { return `hi ${name}`; }', "ts"],
    ['const msg = "escaped \\"quote\\""; /* inline */ const ok = true;', "js"],
    ['const unclosed = "hello world', "ts"],
    ["pub fn calc(x: usize) -> usize { x + 1_000 } // rust", "rust"],
    ['  "version": "0.1.0", "private": true, "count": 3.14', "json"],
    ["@media (prefers-reduced-motion: reduce) { color: #fff; /* note */ }", "css"],
    ["def run(items): # python comment", "python"],
    ["# Heading 1 with `inline code`", "markdown"],
    ['<!-- comment --> <div class="a">123</div>', "html"],
    ["enabled = true # toml comment", "toml"],
  ];

  for (const [input, lang] of samples) {
    const tokens = tokenizeLine(input, lang);
    assert.equal(
      tokens.map((t) => t.value).join(""),
      input,
      `lossless mismatch for language=${lang}: ${JSON.stringify(input)}`,
    );
  }

  const tsCall = tokenizeLine("const res = buildTree(items);", "tsx");
  assert.deepEqual(
    tsCall.find((t) => t.value === "buildTree"),
    { kind: "function", value: "buildTree" },
  );

  const tsType = tokenizeLine("const node: PanelTabId = 'files';", "ts");
  assert.deepEqual(
    tsType.find((t) => t.value === "PanelTabId"),
    { kind: "type", value: "PanelTabId" },
  );
  assert.deepEqual(
    tsType.find((t) => t.value === "'files'"),
    { kind: "string", value: "'files'" },
  );
});

test("RightPanel takeover honors computeLayoutFit at viewport 600 with expanded = true", async () => {
  const { computeLayoutFit } = await import("../src/shell/fitPolicy.ts");
  const { FIT_POLICY_CONSTANTS } = await import("../src/theme/generated/tokens.ts");

  const fit = computeLayoutFit({
    viewport: 600,
    sidebar: { open: true, at: 1 },
    right: { open: true, at: 2 },
    files: { open: false, at: 0 },
    expanded: true,
    sidebarWidth: FIT_POLICY_CONSTANTS.sidebarDefault,
  });

  assert.equal(fit.narrowTakeover, true);
  assert.equal(fit.sidebar, false);
  assert.equal(fit.files, false);
  assert.equal(fit.right, true);
  assert.equal(fit.minimumWidth, FIT_POLICY_CONSTANTS.rightPaneMin);

  // Also ensure the panel stylesheet exists and obeys token/drag/motion rules
  const panelCssPath = path.join(rootDir, "src/screens/panel/panel.css");
  assert.equal(fs.existsSync(panelCssPath), true, "src/screens/panel/panel.css must exist");

  const tokensCss = fs.readFileSync(
    path.join(rootDir, "src/theme/generated/tokens.css"),
    "utf8",
  );
  const definedTokens = new Set(tokensCss.match(/--[a-zA-Z0-9-]+/g) ?? []);

  const panelCss = fs.readFileSync(panelCssPath, "utf8");
  const stripped = panelCss.replace(/\/\*[\s\S]*?\*\//g, "");

  const hexMatches = stripped.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  assert.deepEqual(hexMatches, [], `Found raw hex colors in panel.css: ${hexMatches.join(", ")}`);

  const localDefs = new Set(
    [...stripped.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]),
  );
  const refs = [...stripped.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)/g)].map((m) => m[1]);
  assert.ok(refs.length > 0, "panel.css must reference OpenCore Kripton CSS variables");

  const missing = [...new Set(refs.filter((name) => !definedTokens.has(name) && !localDefs.has(name)))];
  assert.deepEqual(missing, [], `Undefined CSS variables in panel.css: ${missing.join(", ")}`);

  assert.ok(
    refs.some((name) => name.startsWith("--kripton-syntax-")),
    "panel.css must style syntax tokens with --kripton-syntax-* variables",
  );
  assert.match(panelCss, /\[data-dragging="true"\]/);
  assert.match(panelCss, /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
});
