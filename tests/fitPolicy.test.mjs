import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("computeLayoutFit keeps panels open at viewport 1240 with sidebar 272", async () => {
  const { computeLayoutFit } = await import("../src/shell/fitPolicy.ts");
  const result = computeLayoutFit({
    viewport: 1240,
    sidebar: { open: true, at: 1 },
    right: { open: false, at: 0 },
    files: { open: false, at: 0 },
    expanded: false,
    sidebarWidth: 272,
  });

  assert.deepEqual(result, {
    sidebar: true,
    right: false,
    files: false,
    sidebarLimit: 272,
    narrowTakeover: false,
    minimumWidth: 542,
  });
});

test("computeLayoutFit treats viewport 660 as NOT narrowTakeover boundary", async () => {
  const { computeLayoutFit } = await import("../src/shell/fitPolicy.ts");

  const closedOthers = computeLayoutFit({
    viewport: 660,
    sidebar: { open: false, at: 1 },
    right: { open: true, at: 2 },
    files: { open: false, at: 3 },
    expanded: true,
    sidebarWidth: 272,
  });

  assert.deepEqual(closedOthers, {
    sidebar: false,
    right: true,
    files: false,
    sidebarLimit: 0,
    narrowTakeover: false,
    minimumWidth: 660,
  });

  // Even when sidebar/files start open at 660, expanded right has priority 1 so others close instead of takeover
  const withOthers = computeLayoutFit({
    viewport: 660,
    sidebar: { open: true, at: 10 },
    right: { open: true, at: 1 },
    files: { open: true, at: 20 },
    expanded: true,
    sidebarWidth: 272,
  });

  assert.equal(withOthers.narrowTakeover, false);
  assert.equal(withOthers.sidebar, false);
  assert.equal(withOthers.files, false);
  assert.equal(withOthers.right, true);
  assert.equal(withOthers.sidebarLimit, 0);
  assert.equal(withOthers.minimumWidth, 660);
});

test("computeLayoutFit triggers narrowTakeover at viewport 659 with expanded right pane", async () => {
  const { computeLayoutFit } = await import("../src/shell/fitPolicy.ts");
  const result = computeLayoutFit({
    viewport: 659,
    sidebar: { open: true, at: 1 },
    right: { open: true, at: 2 },
    files: { open: true, at: 3 },
    expanded: true,
    sidebarWidth: 272,
  });

  assert.deepEqual(result, {
    sidebar: false,
    right: true,
    files: false,
    sidebarLimit: 0,
    narrowTakeover: true,
    minimumWidth: 360,
  });
});

test("computeLayoutFit collapses oldest columns first at viewport 500 and never returns negative widths", async () => {
  const { computeLayoutFit } = await import("../src/shell/fitPolicy.ts");

  const at500 = computeLayoutFit({
    viewport: 500,
    sidebar: { open: true, at: 1 },
    files: { open: true, at: 2 },
    right: { open: true, at: 3 },
    expanded: false,
    sidebarWidth: 272,
  });

  assert.deepEqual(at500, {
    sidebar: false,
    right: false,
    files: false,
    sidebarLimit: 0,
    narrowTakeover: false,
    minimumWidth: 300,
  });

  // Victim order check at viewport 900: oldest `at` (right: 1) closes first, leaving sidebar (3) & files (2)
  const oldestRight = computeLayoutFit({
    viewport: 900,
    sidebar: { open: true, at: 3 },
    files: { open: true, at: 2 },
    right: { open: true, at: 1 },
    expanded: false,
    sidebarWidth: 272,
  });

  assert.deepEqual(oldestRight, {
    sidebar: true,
    right: false,
    files: true,
    sidebarLimit: 272,
    narrowTakeover: false,
    minimumWidth: 762,
  });

  // Victim order check at viewport 900: oldest `at` (sidebar: 1) closes first, leaving files (2) & right (3)
  const oldestSidebar = computeLayoutFit({
    viewport: 900,
    sidebar: { open: true, at: 1 },
    files: { open: true, at: 2 },
    right: { open: true, at: 3 },
    expanded: false,
    sidebarWidth: 272,
  });

  assert.deepEqual(oldestSidebar, {
    sidebar: false,
    right: true,
    files: true,
    sidebarLimit: 0,
    narrowTakeover: false,
    minimumWidth: 880,
  });

  // Negative viewport never yields negative widths
  const negative = computeLayoutFit({
    viewport: -100,
    sidebar: { open: true, at: 1 },
    files: { open: true, at: 2 },
    right: { open: true, at: 3 },
    expanded: true,
    sidebarWidth: 272,
  });
  assert.equal(negative.sidebar, false);
  assert.equal(negative.files, false);
  assert.equal(negative.right, false);
  assert.ok(negative.sidebarLimit >= 0);
  assert.ok(negative.minimumWidth >= 0);
});

test("computeLayoutFit fits all panels at viewport 1600 and caps sidebarLimit", async () => {
  const { computeLayoutFit } = await import("../src/shell/fitPolicy.ts");

  const normal = computeLayoutFit({
    viewport: 1600,
    sidebar: { open: true, at: 1 },
    files: { open: true, at: 2 },
    right: { open: true, at: 3 },
    expanded: false,
    sidebarWidth: 272,
  });
  assert.deepEqual(normal, {
    sidebar: true,
    right: true,
    files: true,
    sidebarLimit: 272,
    narrowTakeover: false,
    minimumWidth: 1122,
  });

  const oversized = computeLayoutFit({
    viewport: 1600,
    sidebar: { open: true, at: 1 },
    files: { open: true, at: 2 },
    right: { open: true, at: 3 },
    expanded: false,
    sidebarWidth: 900,
  });
  assert.equal(oversized.sidebarLimit, 720);
  assert.equal(oversized.minimumWidth, 1122);

  // Custom filesMin is honored
  const customFiles = computeLayoutFit({
    viewport: 1200,
    sidebar: { open: true, at: 1 },
    files: { open: true, at: 2 },
    right: { open: true, at: 3 },
    expanded: false,
    sidebarWidth: 272,
    filesMin: 300,
  });
  assert.equal(customFiles.minimumWidth, 300 + 360 + 300);
  assert.equal(customFiles.sidebar, false);
  assert.equal(customFiles.files, true);
  assert.equal(customFiles.right, true);
});

test("computeContentSplit and computePanelRoom honor geometry-motion formulas without negatives", async () => {
  const { computeContentSplit, computePanelRoom } = await import("../src/shell/fitPolicy.ts");

  assert.equal(computeContentSplit(1200), 600);
  assert.equal(computeContentSplit(800), 400);
  assert.equal(computeContentSplit(660), 360);
  assert.equal(computeContentSplit(500), 360);
  assert.equal(computeContentSplit(1000, 500), 500);
  assert.equal(computeContentSplit(-200), 360);

  assert.equal(computePanelRoom(1240, 272, 0), 668);
  assert.equal(computePanelRoom(1240, 272, 220), 448);
  assert.equal(computePanelRoom(600, 272, 220), 140);
  assert.equal(computePanelRoom(500, 272, 440), 0);
});

test("formatShortcut renders platform-specific key labels", async () => {
  const { formatShortcut } = await import("../src/shell/shortcuts.ts");

  assert.equal(formatShortcut("Mod+K", true), "⌘K");
  assert.equal(formatShortcut("Mod+K", false), "Ctrl+K");
  assert.equal(formatShortcut("Mod+N", true), "⌘N");
  assert.equal(formatShortcut("Mod+N", false), "Ctrl+N");
  assert.equal(formatShortcut("Mod+,", true), "⌘,");
  assert.equal(formatShortcut("Mod+,", false), "Ctrl+,");
  assert.equal(formatShortcut("Mod+Shift+P", true), "⇧⌘P");
  assert.equal(formatShortcut("Mod+Shift+P", false), "Ctrl+Shift+P");
});

test("src/shell/shell.css uses only defined OpenCore Kripton CSS tokens, zero hex colors, and honors reduced motion", () => {
  const cssPath = path.join(rootDir, "src/shell/shell.css");
  assert.equal(fs.existsSync(cssPath), true, "src/shell/shell.css must exist");

  const tokensCss = fs.readFileSync(
    path.join(rootDir, "src/theme/generated/tokens.css"),
    "utf8",
  );
  const definedTokens = new Set(tokensCss.match(/--[a-zA-Z0-9-]+/g) ?? []);

  const shellCss = fs.readFileSync(cssPath, "utf8");
  const stripped = shellCss.replace(/\/\*[\s\S]*?\*\//g, "");

  const hexMatches = stripped.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  assert.deepEqual(hexMatches, [], `Found raw hex colors in shell.css: ${hexMatches.join(", ")}`);

  const localDefs = new Set(
    [...stripped.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]),
  );
  const refs = [...stripped.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)/g)].map((m) => m[1]);
  assert.ok(refs.length > 0, "shell.css must reference OpenCore Kripton CSS variables");

  const missing = [...new Set(refs.filter((name) => !definedTokens.has(name) && !localDefs.has(name)))];
  assert.deepEqual(missing, [], `Undefined CSS variables in shell.css: ${missing.join(", ")}`);

  assert.match(shellCss, /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
});

test("src/shell/shell.css disables sidebar-split transition while dragging and AppShell syncs rightPanelOpen", () => {
  const shellCss = fs.readFileSync(path.join(rootDir, "src/shell/shell.css"), "utf8");
  assert.match(
    shellCss,
    /\.zr-shell__sidebar-split:has\(\.zr-split__handle\[data-dragging="true"\]\)\s*\{\s*transition:\s*none;\s*\}/,
  );

  const appShellSrc = fs.readFileSync(path.join(rootDir, "src/shell/AppShell.tsx"), "utf8");
  assert.match(appShellSrc, /const rightActive = fit\.right && Boolean\(rightPanel\);/);
  assert.match(appShellSrc, /data-right-open=\{rightActive \? "true" : "false"\}/);
  assert.match(appShellSrc, /rightPanelOpen=\{rightActive\}/);
});
