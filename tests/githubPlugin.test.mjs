import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("src/plugins/github/github.css uses only defined OpenCore Kripton CSS tokens, zero hex colors, all --kripton-pr-* tokens, and honors prefers-reduced-motion", () => {
  const githubCssPath = path.join(rootDir, "src/plugins/github/github.css");
  assert.equal(fs.existsSync(githubCssPath), true, "src/plugins/github/github.css must exist");

  const tokensCss = fs.readFileSync(
    path.join(rootDir, "src/theme/generated/tokens.css"),
    "utf8",
  );
  const definedTokens = new Set(tokensCss.match(/--[a-zA-Z0-9-]+/g) ?? []);

  const rawCss = fs.readFileSync(githubCssPath, "utf8");
  const stripped = rawCss.replace(/\/\*[\s\S]*?\*\//g, "");

  const hexMatches = stripped.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  assert.deepEqual(
    hexMatches,
    [],
    `Found raw hex color literals in github.css: ${hexMatches.join(", ")}`,
  );

  const localDefs = new Set(
    [...stripped.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]),
  );
  const refs = [...stripped.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)/g)].map((m) => m[1]);
  assert.ok(refs.length > 0, "github.css must reference OpenCore Kripton CSS tokens");

  const missing = [
    ...new Set(refs.filter((name) => !definedTokens.has(name) && !localDefs.has(name))),
  ];
  assert.deepEqual(
    missing,
    [],
    `Undefined CSS variables referenced in github.css: ${missing.join(", ")}`,
  );

  for (const prToken of [
    "--kripton-pr-open",
    "--kripton-pr-merged",
    "--kripton-pr-closed",
    "--kripton-pr-draft",
  ]) {
    assert.ok(
      stripped.includes(prToken),
      `github.css must reference ${prToken}`,
    );
  }

  assert.match(
    rawCss,
    /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/,
    "github.css must honor prefers-reduced-motion: reduce",
  );
});

test("all UI icon names referenced in src/plugins/github/*.tsx exist in public/kripton-assets/icons/ui", () => {
  const githubDir = path.join(rootDir, "src/plugins/github");
  const iconDir = path.join(rootDir, "public/kripton-assets/icons/ui");
  assert.equal(fs.existsSync(githubDir), true, "src/plugins/github directory must exist");

  const files = fs
    .readdirSync(githubDir)
    .filter((file) => file.endsWith(".tsx"))
    .map((file) => path.join(githubDir, file));

  assert.ok(files.length >= 2, "Expected PrStatusBadge.tsx and PullRequestDetailPane.tsx");

  const iconLiterals = new Set();
  for (const filePath of files) {
    const content = fs.readFileSync(filePath, "utf8");
    for (const match of content.matchAll(/\b(?:icon|iconRight)="([a-z0-9-]+)"/g)) {
      iconLiterals.add(match[1]);
    }
    for (const match of content.matchAll(/<Icon[^>]*name="([a-z0-9-]+)"/g)) {
      iconLiterals.add(match[1]);
    }
  }

  assert.ok(iconLiterals.size > 0, "Expected UI icon references in src/plugins/github/*.tsx");
  for (const iconName of iconLiterals) {
    const svgPath = path.join(iconDir, `${iconName}.svg`);
    assert.equal(
      fs.existsSync(svgPath),
      true,
      `Referenced UI icon '${iconName}' does not exist at ${svgPath}`,
    );
  }
});

test("githubUtils maps PR states to OpenCore Kripton tokens, parses PR numbers, resolves session badges, and builds diff files", async () => {
  const {
    PR_STATE_TOKEN_MAP,
    getPrTokenVar,
    getPrStateIcon,
    getPrStateLabel,
    parsePrNumber,
    resolveSessionPrBadge,
    buildPrChangedFiles,
  } = await import("../src/plugins/github/githubUtils.ts");

  assert.equal(PR_STATE_TOKEN_MAP.open, "--kripton-pr-open");
  assert.equal(PR_STATE_TOKEN_MAP.merged, "--kripton-pr-merged");
  assert.equal(PR_STATE_TOKEN_MAP.closed, "--kripton-pr-closed");
  assert.equal(PR_STATE_TOKEN_MAP.draft, "--kripton-pr-draft");

  assert.equal(getPrTokenVar("open"), "--kripton-pr-open");
  assert.equal(getPrTokenVar("merged"), "--kripton-pr-merged");
  assert.equal(getPrTokenVar("closed"), "--kripton-pr-closed");
  assert.equal(getPrTokenVar("draft"), "--kripton-pr-draft");

  assert.equal(getPrStateIcon("open"), "pull-request");
  assert.equal(getPrStateIcon("merged"), "git-merge");
  assert.equal(getPrStateIcon("closed"), "pull-request-closed");
  assert.equal(getPrStateIcon("draft"), "pull-request-draft");

  assert.equal(getPrStateLabel("open"), "Open");
  assert.equal(getPrStateLabel("merged"), "Merged");
  assert.equal(getPrStateLabel("closed"), "Closed");
  assert.equal(getPrStateLabel("draft"), "Draft");

  assert.equal(parsePrNumber("42"), 42);
  assert.equal(parsePrNumber("#42"), 42);
  assert.equal(parsePrNumber(" 19 "), 19);
  assert.equal(parsePrNumber(undefined), null);
  assert.equal(parsePrNumber(""), null);
  assert.equal(parsePrNumber("abc"), null);

  const samplePulls = [
    {
      number: 42,
      title: "Shell PR",
      repo: "beng/opencore-kripton",
      projectId: "proj-kripton",
      author: "beng",
      role: "authored",
      state: "merged",
      checks: "passing",
      additions: 10,
      deletions: 2,
      branch: "feat/kripton-gui-port",
      baseBranch: "main",
      updatedAt: 1000,
      url: "https://github.com/beng/opencore-kripton/pull/42",
      summary: "Summary",
      reviewThreads: [
        {
          id: "t1",
          path: "src/shell/fitPolicy.ts",
          line: 10,
          resolved: false,
          comments: [],
        },
      ],
    },
  ];

  // Live PR state overrides stale session.prState
  assert.deepEqual(
    resolveSessionPrBadge(
      {
        id: "s1",
        title: "Work",
        projectId: null,
        deviceId: "local",
        status: "working",
        archived: false,
        unread: false,
        updatedAt: 1,
        createdAt: 1,
        model: "kripton-code-1",
        access: "full",
        prNumber: 42,
        prState: "open",
      },
      samplePulls,
    ),
    { state: "merged", number: 42 },
  );

  // Unlinked session returns null
  assert.equal(
    resolveSessionPrBadge(
      {
        id: "s2",
        title: "Plain chat",
        projectId: null,
        deviceId: "local",
        status: "idle",
        archived: false,
        unread: false,
        updatedAt: 1,
        createdAt: 1,
        model: "kripton-code-1",
        access: "full",
      },
      samplePulls,
    ),
    null,
  );

  const changed = buildPrChangedFiles(
    samplePulls[0],
    {
      "src/App.tsx": "line1\nline2\n",
      "src/shell/fitPolicy.ts": "export const A = 1;\n",
    },
    {
      "src/App.tsx": "line1\n",
      "src/shell/fitPolicy.ts": "export const A = 1;\n",
    },
    [{ path: "src/App.tsx", status: "modified", staged: false, diff: "" }],
  );

  assert.equal(changed[0].path, "src/App.tsx");
  assert.ok(changed[0].lines.some((l) => l.kind === "add"));
  assert.ok(changed.some((f) => f.path === "src/shell/fitPolicy.ts"));
});

test("github.merge, github.close, and github.reopen persist PR state and sync linked session prState", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");

  const bridge = createLocalBridgeProvider({ storage: undefined, search: "?demo=1" });
  await bridge.call("github.close", { number: 42 });
  let pr42 = (await bridge.call("github.open", { number: 42 })).pull;
  assert.equal(pr42.state, "closed");
  let sess42 = bridge.getShared("sessions").find((s) => s.prNumber === 42);
  assert.equal(sess42.prState, "closed");

  await bridge.call("github.reopen", { number: 42 });
  pr42 = (await bridge.call("github.open", { number: 42 })).pull;
  assert.equal(pr42.state, "open");
  sess42 = bridge.getShared("sessions").find((s) => s.prNumber === 42);
  assert.equal(sess42.prState, "open");

  await bridge.call("github.merge", { number: 42 });
  pr42 = (await bridge.call("github.open", { number: 42 })).pull;
  assert.equal(pr42.state, "merged");
  sess42 = bridge.getShared("sessions").find((s) => s.prNumber === 42);
  assert.equal(sess42.prState, "merged");
});
