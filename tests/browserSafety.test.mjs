import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("classifyPreviewUrl blocks dangerous, unknown, and traversal URLs", async () => {
  const { classifyPreviewUrl } = await import("../src/screens/panel/browserSafety.ts");

  const blockedInputs = [
    "",
    "   ",
    "javascript:alert(1)",
    "JAVASCRIPT:alert(1)",
    "  java\tscript:alert(1)",
    "java\nscript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "data:text/html,<script>",
    "vbscript:msgbox(1)",
    "file:///etc/passwd",
    "FILE:///Users/beng/.ssh/id_rsa",
    "blob:https://example.com/uuid",
    "about:blank",
    "ftp://example.com/file.txt",
    "chrome://settings",
    "local://preview/../secret",
    "local://preview/../../etc/passwd",
    "local://preview\\secret",
    "customscheme://payload",
  ];

  for (const input of blockedInputs) {
    const result = classifyPreviewUrl(input);
    assert.equal(
      result.kind,
      "blocked",
      `Expected '${input}' to be blocked, got '${result.kind}' (${result.normalized})`,
    );
  }
});

test("classifyPreviewUrl allows local://preview/* as local-demo and http(s) as external", async () => {
  const { classifyPreviewUrl } = await import("../src/screens/panel/browserSafety.ts");

  assert.deepEqual(classifyPreviewUrl("local://preview/welcome"), {
    kind: "local-demo",
    normalized: "local://preview/welcome",
  });
  assert.deepEqual(classifyPreviewUrl("LOCAL://preview/components"), {
    kind: "local-demo",
    normalized: "local://preview/components",
  });
  assert.deepEqual(classifyPreviewUrl("local://preview"), {
    kind: "local-demo",
    normalized: "local://preview/welcome",
  });

  assert.deepEqual(classifyPreviewUrl("https://example.com"), {
    kind: "external",
    normalized: "https://example.com",
  });
  assert.deepEqual(classifyPreviewUrl("http://localhost:5173"), {
    kind: "external",
    normalized: "http://localhost:5173",
  });
  assert.deepEqual(classifyPreviewUrl("https://github.com/beng/opencore-kripton/pull/42"), {
    kind: "external",
    normalized: "https://github.com/beng/opencore-kripton/pull/42",
  });
  assert.deepEqual(classifyPreviewUrl("localhost:5173"), {
    kind: "external",
    normalized: "http://localhost:5173",
  });
});

test("buildLocalDemoSrcDoc returns self-contained HTML with zero scripts and no external subresources", async () => {
  const { buildLocalDemoSrcDoc } = await import("../src/screens/panel/browserSafety.ts");

  const welcomeDoc = buildLocalDemoSrcDoc("local://preview/welcome");
  assert.match(welcomeDoc, /<!doctype html>/i);
  assert.doesNotMatch(welcomeDoc, /<script/i);
  assert.doesNotMatch(welcomeDoc, /<link[^>]+href=["']https?:/i);

  const componentsDoc = buildLocalDemoSrcDoc("local://preview/components");
  assert.match(componentsDoc, /<!doctype html>/i);
  assert.doesNotMatch(componentsDoc, /<script/i);
  assert.match(componentsDoc, /type="checkbox"/i);
  assert.notEqual(componentsDoc, welcomeDoc);
});

test("PullRequestDetailPane and Sidebar route external links through bridge.call('open_url', ...)", () => {
  const files = [
    "src/plugins/github/PullRequestDetailPane.tsx",
    "src/shell/Sidebar.tsx",
  ];
  for (const rel of files) {
    const source = fs.readFileSync(path.join(rootDir, rel), "utf8");
    assert.doesNotMatch(source, /\bwindow\.open\s*\(/, `${rel} must not call window.open directly`);
    assert.match(
      source,
      /bridge\s*\.call(?:<[^>]+>)?\(\s*"open_url"/,
      `${rel} must route external URLs through bridge.call('open_url', ...)`,
    );
  }
});

test("bridge open_url allows http(s) URLs and rejects unsafe schemes", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const bridge = createLocalBridgeProvider({ storage: undefined, search: "" });

  const allowed = await bridge.call("open_url", "https://example.com");
  assert.equal(allowed.ok, true);
  assert.equal(allowed.url, "https://example.com");

  const blockedJs = await bridge.call("open_url", "javascript:alert(1)");
  assert.equal(blockedJs.ok, false);

  const blockedData = await bridge.call("open_url", "data:text/html,<script>");
  assert.equal(blockedData.ok, false);

  const blockedFile = await bridge.call("open_url", "file:///etc/passwd");
  assert.equal(blockedFile.ok, false);
});

test("src/screens/panel/panel.css uses only defined OpenCore Kripton CSS tokens, zero hex colors, and honors prefers-reduced-motion", () => {
  const panelCssPath = path.join(rootDir, "src/screens/panel/panel.css");
  assert.equal(fs.existsSync(panelCssPath), true, "src/screens/panel/panel.css must exist");

  const tokensCss = fs.readFileSync(
    path.join(rootDir, "src/theme/generated/tokens.css"),
    "utf8",
  );
  const definedTokens = new Set(tokensCss.match(/--[a-zA-Z0-9-]+/g) ?? []);

  const rawCss = fs.readFileSync(panelCssPath, "utf8");
  const stripped = rawCss.replace(/\/\*[\s\S]*?\*\//g, "");

  const hexMatches = stripped.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  assert.deepEqual(
    hexMatches,
    [],
    `Found raw hex color literals in panel.css: ${hexMatches.join(", ")}`,
  );

  const localDefs = new Set(
    [...stripped.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]),
  );
  const refs = [...stripped.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)/g)].map((m) => m[1]);
  assert.ok(refs.length > 0, "panel.css must reference OpenCore Kripton CSS tokens");

  const missing = [
    ...new Set(refs.filter((name) => !definedTokens.has(name) && !localDefs.has(name))),
  ];
  assert.deepEqual(
    missing,
    [],
    `Undefined CSS variables referenced in panel.css: ${missing.join(", ")}`,
  );

  assert.match(
    rawCss,
    /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/,
    "panel.css must honor prefers-reduced-motion: reduce",
  );
});

test("BrowserPane enforces sandbox='allow-scripts' without allow-same-origin, and all pane icons exist", () => {
  const panelDir = path.join(rootDir, "src/screens/panel");
  const iconDir = path.join(rootDir, "public/kripton-assets/icons/ui");
  const targetFiles = ["TerminalPane.tsx", "BrowserPane.tsx", "AppshotsModal.tsx"];

  for (const file of targetFiles) {
    const filePath = path.join(panelDir, file);
    assert.equal(fs.existsSync(filePath), true, `${file} must exist`);
    const content = fs.readFileSync(filePath, "utf8");

    const iconLiterals = new Set();
    for (const match of content.matchAll(/icon="([a-z0-9-]+)"/g)) {
      iconLiterals.add(match[1]);
    }
    for (const match of content.matchAll(/<Icon[^>]*name="([a-z0-9-]+)"/g)) {
      iconLiterals.add(match[1]);
    }
    for (const iconName of iconLiterals) {
      const svgPath = path.join(iconDir, `${iconName}.svg`);
      assert.equal(
        fs.existsSync(svgPath),
        true,
        `Referenced UI icon '${iconName}' in ${file} does not exist at ${svgPath}`,
      );
    }
  }

  const browserSource = fs.readFileSync(path.join(panelDir, "BrowserPane.tsx"), "utf8");
  assert.match(browserSource, /sandbox="allow-scripts"/, "BrowserPane iframe must set sandbox='allow-scripts'");
  assert.doesNotMatch(browserSource, /allow-same-origin/, "BrowserPane iframe must never combine allow-same-origin with allow-scripts");
  assert.match(
    browserSource,
    /bridge\s*\.call(?:<[^>]+>)?\(\s*"open_url"/,
    "BrowserPane must route external links through bridge.call('open_url', ...)",
  );
});
