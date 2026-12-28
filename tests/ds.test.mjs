import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("resolveIconPath normalizes UI, registry, mcp, and file icons without double slashes", async () => {
  const { resolveIconPath, isColorIcon } = await import("../src/ds/helpers.ts");

  const searchPath = resolveIconPath("search");
  assert.equal(searchPath, "/kripton-assets/icons/ui/search.svg");
  assert.equal(searchPath.includes("//"), false);
  assert.equal(fs.existsSync(path.join(rootDir, "public", searchPath)), true);

  assert.equal(resolveIconPath("ui/settings.svg"), "/kripton-assets/icons/ui/settings.svg");
  assert.equal(
    resolveIconPath("///kripton-assets//icons//ui//check.svg"),
    "/kripton-assets/icons/ui/check.svg",
  );
  assert.equal(
    resolveIconPath("..//ui//../settings"),
    "/kripton-assets/icons/ui/settings.svg",
  );

  const customRegPath = resolveIconPath("custom-agent", { category: "registry" });
  assert.equal(customRegPath, "/kripton-assets/icons/registry/custom-agent.svg");
  assert.equal(isColorIcon(customRegPath), false);

  const linearPath = resolveIconPath("mcp/linear");
  assert.equal(linearPath, "/kripton-assets/icons/mcp/linear.svg");
  assert.equal(fs.existsSync(path.join(rootDir, "public", linearPath)), true);
  assert.equal(isColorIcon(linearPath), true);

  const fileDarkPath = resolveIconPath("angular-component", {
    category: "files",
    theme: "dark",
  });
  assert.equal(fileDarkPath, "/kripton-assets/icons/files/dark/files/angular-component.svg");
  assert.equal(fs.existsSync(path.join(rootDir, "public", fileDarkPath)), true);
  assert.equal(isColorIcon(fileDarkPath), true);

  const folderLightPath = resolveIconPath("folder-app", {
    category: "files",
    theme: "light",
    kind: "folder",
  });
  assert.equal(folderLightPath, "/kripton-assets/icons/files/light/folders/folder-app.svg");
  assert.equal(fs.existsSync(path.join(rootDir, "public", folderLightPath)), true);
  assert.equal(isColorIcon(folderLightPath), true);

  const explicitFilePath = resolveIconPath("files/dark/folders/folder-app.svg");
  assert.equal(explicitFilePath, "/kripton-assets/icons/files/dark/folders/folder-app.svg");
  assert.equal(explicitFilePath.includes("//"), false);

  assert.equal(isColorIcon("/kripton-assets/icons/ui/search.svg"), false);
});

test("clampSplitWidth and computeResizedWidth clamp dragged widths to [min, max]", async () => {
  const { clampSplitWidth, computeResizedWidth } = await import("../src/ds/helpers.ts");

  assert.equal(clampSplitWidth(100, 220, 440), 220);
  assert.equal(clampSplitWidth(300, 220, 440), 300);
  assert.equal(clampSplitWidth(900, 220, 440), 440);
  assert.equal(clampSplitWidth(Number.NaN, 220, 440), 220);
  assert.equal(clampSplitWidth(300, 440, 220), 300);

  // Left sidebar widens on positive deltaX
  assert.equal(computeResizedWidth("left", 272, 50, 242, 400), 322);
  assert.equal(computeResizedWidth("left", 272, 500, 242, 400), 400);
  assert.equal(computeResizedWidth("left", 272, -100, 242, 400), 242);

  // Right pane widens on negative deltaX
  assert.equal(computeResizedWidth("right", 360, -80, 300, 600), 440);
  assert.equal(computeResizedWidth("right", 360, -900, 300, 600), 600);
  assert.equal(computeResizedWidth("right", 360, 200, 300, 600), 300);
});

test("getAvatarInitials extracts clean uppercase initials", async () => {
  const { getAvatarInitials } = await import("../src/ds/helpers.ts");

  assert.equal(getAvatarInitials("OpenCore Kripton"), "OK");
  assert.equal(getAvatarInitials("ada"), "A");
  assert.equal(getAvatarInitials("  Grace   Brewster  Hopper "), "GH");
  assert.equal(getAvatarInitials(""), "?");
});

test("src/ds/ds.css references only existing OpenCore Kripton CSS tokens and zero raw hex colors", () => {
  const dsCssPath = path.join(rootDir, "src/ds/ds.css");
  assert.equal(fs.existsSync(dsCssPath), true, "src/ds/ds.css must exist");

  const tokensCss = fs.readFileSync(
    path.join(rootDir, "src/theme/generated/tokens.css"),
    "utf8",
  );
  const definedTokens = new Set(tokensCss.match(/--[a-zA-Z0-9-]+/g) ?? []);

  const dsCss = fs.readFileSync(dsCssPath, "utf8");
  const stripped = dsCss.replace(/\/\*[\s\S]*?\*\//g, "");

  // Zero ad-hoc hex colors in ds.css
  const hexMatches = stripped.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
  assert.deepEqual(hexMatches, [], `Found raw hex color literals in ds.css: ${hexMatches.join(", ")}`);

  // Every var(--...) referenced in ds.css must exist in tokens.css (or be locally defined in ds.css)
  const localDefs = new Set(
    [...stripped.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]),
  );
  const refs = [...stripped.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)/g)].map((m) => m[1]);
  assert.ok(refs.length > 0, "ds.css must reference OpenCore Kripton CSS variables");

  const missing = [...new Set(refs.filter((name) => !definedTokens.has(name) && !localDefs.has(name)))];
  assert.deepEqual(missing, [], `Undefined CSS variables referenced in ds.css: ${missing.join(", ")}`);
});

test("src/ds/ds.css zeroes spatial transform transition under prefers-reduced-motion", () => {
  const dsCss = fs.readFileSync(path.join(rootDir, "src/ds/ds.css"), "utf8");
  const reducedBlockMatch = dsCss.match(
    /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)\s*\{([\s\S]*?\})\s*\}/,
  );
  assert.ok(reducedBlockMatch, "ds.css must include @media (prefers-reduced-motion: reduce)");
  assert.match(reducedBlockMatch[1], /\.zr-switch__knob/);
  assert.match(reducedBlockMatch[1], /transition-duration:\s*var\(--motion-reduced-move-ms\)/);
});

test("createEscapeStack dispatches Escape handlers strictly in LIFO order", async () => {
  const { createEscapeStack } = await import("../src/ds/helpers.ts");
  const stack = createEscapeStack();
  const calls = [];

  assert.equal(stack.dispatch(), false);
  const removeModal = stack.push(() => calls.push("modal"));
  const removePopover = stack.push(() => calls.push("popover"));
  const duplicateFn = () => calls.push("menu");
  const removeMenu1 = stack.push(duplicateFn);
  const removeMenu2 = stack.push(duplicateFn);

  assert.equal(stack.size(), 4);
  assert.equal(stack.dispatch(), true);
  assert.deepEqual(calls, ["menu"]);

  // Removing top entry leaves earlier duplicate intact; double-dispose is a no-op
  removeMenu2();
  removeMenu2();
  assert.equal(stack.size(), 3);
  removeMenu1();
  assert.equal(stack.size(), 2);

  // Removing popover leaves only modal at the top
  removePopover();
  assert.equal(stack.dispatch(), true);
  assert.deepEqual(calls, ["menu", "modal"]);

  removeModal();
  assert.equal(stack.size(), 0);
  assert.equal(stack.dispatch(), false);
});

test("src/ds/*.tsx contains zero raw hex colors", () => {
  const dsDir = path.join(rootDir, "src/ds");
  assert.equal(fs.existsSync(dsDir), true, "src/ds directory must exist");

  const tsxFiles = fs.readdirSync(dsDir).filter((file) => file.endsWith(".tsx"));
  assert.equal(tsxFiles.length, 18, `Expected 18 primitive .tsx files, got ${tsxFiles.length}`);

  for (const file of tsxFiles) {
    const content = fs.readFileSync(path.join(dsDir, file), "utf8");
    const stripped = content
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/\/\/[^\n]*/g, "");
    const hexMatches = stripped.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    assert.deepEqual(hexMatches, [], `Found raw hex color literal in ${file}: ${hexMatches.join(", ")}`);
  }
});
