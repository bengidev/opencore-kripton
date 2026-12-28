import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("src/plugins/git/git.css uses only defined OpenCore Kripton CSS tokens, zero hex colors, and honors prefers-reduced-motion", () => {
  const gitCssPath = path.join(rootDir, "src/plugins/git/git.css");
  assert.equal(fs.existsSync(gitCssPath), true, "src/plugins/git/git.css must exist");

  const tokensCss = fs.readFileSync(
    path.join(rootDir, "src/theme/generated/tokens.css"),
    "utf8",
  );
  const definedTokens = new Set(tokensCss.match(/--[a-zA-Z0-9-]+/g) ?? []);

  const rawCss = fs.readFileSync(gitCssPath, "utf8");
  const stripped = rawCss.replace(/\/\*[\s\S]*?\*\//g, "");

  const hexMatches = stripped.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  assert.deepEqual(
    hexMatches,
    [],
    `Found raw hex color literals in git.css: ${hexMatches.join(", ")}`,
  );

  const localDefs = new Set(
    [...stripped.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]),
  );
  const refs = [...stripped.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)/g)].map((m) => m[1]);
  assert.ok(refs.length > 0, "git.css must reference OpenCore Kripton CSS tokens");

  const missing = [
    ...new Set(refs.filter((name) => !definedTokens.has(name) && !localDefs.has(name))),
  ];
  assert.deepEqual(
    missing,
    [],
    `Undefined CSS variables referenced in git.css: ${missing.join(", ")}`,
  );

  assert.ok(
    stripped.includes("--kripton-syntax-inserted"),
    "git.css must use --kripton-syntax-inserted",
  );
  assert.ok(
    stripped.includes("--kripton-syntax-deleted"),
    "git.css must use --kripton-syntax-deleted",
  );
  assert.ok(
    stripped.includes("--kripton-git-"),
    "git.css must use --kripton-git-* status tokens",
  );
  assert.match(
    rawCss,
    /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/,
    "git.css must honor prefers-reduced-motion: reduce",
  );
});

test("all UI icon names referenced in src/plugins/git/*.tsx exist in public/kripton-assets/icons/ui", () => {
  const gitDir = path.join(rootDir, "src/plugins/git");
  const iconDir = path.join(rootDir, "public/kripton-assets/icons/ui");
  const files = fs
    .readdirSync(gitDir)
    .filter((file) => file.endsWith(".tsx"))
    .map((file) => path.join(gitDir, file));

  assert.ok(files.length >= 3, "Expected DiffViewer.tsx, HistoryGraph.tsx, and GitPane.tsx");

  const iconLiterals = new Set();
  for (const filePath of files) {
    const content = fs.readFileSync(filePath, "utf8");
    for (const match of content.matchAll(/icon="([a-z0-9-]+)"/g)) {
      iconLiterals.add(match[1]);
    }
    for (const match of content.matchAll(/<Icon[^>]*name="([a-z0-9-]+)"/g)) {
      iconLiterals.add(match[1]);
    }
  }

  assert.ok(iconLiterals.size > 0, "Expected UI icon references in src/plugins/git/*.tsx");
  for (const iconName of iconLiterals) {
    const svgPath = path.join(iconDir, `${iconName}.svg`);
    assert.equal(
      fs.existsSync(svgPath),
      true,
      `Referenced UI icon '${iconName}' does not exist at ${svgPath}`,
    );
  }
});

test("split diff pairing aligns deletions and additions side-by-side cleanly", async () => {
  const { buildSplitDiffRows } = await import("../src/plugins/git/gitUtils.ts");
  const rows = buildSplitDiffRows([
    { kind: "context", oldLine: 1, newLine: 1, text: "line 1" },
    { kind: "del", oldLine: 2, text: "old A" },
    { kind: "del", oldLine: 3, text: "old B" },
    { kind: "add", newLine: 2, text: "new A" },
    { kind: "context", oldLine: 4, newLine: 3, text: "line 4" },
  ]);

  assert.equal(rows.length, 4);
  assert.equal(rows[0].left?.text, "line 1");
  assert.equal(rows[0].right?.text, "line 1");
  assert.equal(rows[1].left?.kind, "del");
  assert.equal(rows[1].right?.kind, "add");
  assert.equal(rows[2].left?.text, "old B");
  assert.equal(rows[2].right, null);
  assert.equal(rows[3].left?.text, "line 4");
  assert.equal(rows[3].right?.text, "line 4");
});

test("buildHistoryGraphRows assigns lanes across merge and linear commits and validateBranchName guards invalid names", async () => {
  const { buildHistoryGraphRows, validateBranchName } = await import(
    "../src/plugins/git/gitUtils.ts"
  );

  assert.deepEqual(buildHistoryGraphRows([]), []);

  const rows = buildHistoryGraphRows([
    {
      hash: "c3",
      shortHash: "c3",
      message: "merge branch",
      author: "beng",
      date: "2026-12-28",
      parents: ["c2", "c1b"],
    },
    {
      hash: "c2",
      shortHash: "c2",
      message: "main work",
      author: "beng",
      date: "2026-12-28",
      parents: ["c1"],
    },
    {
      hash: "c1b",
      shortHash: "c1b",
      message: "side branch",
      author: "beng",
      date: "2026-12-28",
      parents: ["c1"],
    },
    {
      hash: "c1",
      shortHash: "c1",
      message: "root",
      author: "beng",
      date: "2026-12-28",
      parents: [],
    },
  ]);

  assert.equal(rows.length, 4);
  assert.equal(rows[0].lane, 0);
  assert.deepEqual(rows[0].parentLanes, [0, 1]);
  assert.equal(rows[2].lane, 1);

  assert.equal(validateBranchName("").ok, false);
  assert.equal(validateBranchName("feat bad").ok, false);
  assert.equal(validateBranchName("feat..bad").ok, false);
  assert.deepEqual(validateBranchName(" feat/git-ui "), {
    ok: true,
    branch: "feat/git-ui",
  });
});

test("discardUnstagedEntries discards unstaged files while keeping staged changes intact", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const { discardUnstagedEntries } = await import("../src/plugins/git/gitUtils.ts");

  const bridge = createLocalBridgeProvider({ storage: undefined, search: "?demo=1" });
  const before = bridge.callSync("git.status");
  assert.deepEqual(before.staged, ["src/config/brand.ts"]);
  assert.deepEqual(before.modified, ["src/App.tsx"]);

  discardUnstagedEntries(bridge, before.entries);

  const after = bridge.callSync("git.status");
  assert.deepEqual(after.staged, ["src/config/brand.ts"]);
  assert.deepEqual(after.modified, []);
  assert.deepEqual(after.untracked, []);
});
