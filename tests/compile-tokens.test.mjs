import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("resolveTokenMap resolves nested, dollar, alpha, and shadow tokens", async () => {
  const { resolveTokenMap } = await import("../scripts/compile-tokens.mjs");

  const context = {
    "palette.violet.300": "#c6bbfe",
    "radius.full": 9999,
  };
  const raw = {
    "text.primary": "#ededef",
    "text.secondary": "alpha({text.primary}, 0.6)",
    "syntax.keyword": "{palette.violet.300}",
    "nested.keyword": "{syntax.keyword}",
    "lights.radius": "$radius.full",
    "shadow.sm": "0 1 2 0 #00000059",
  };

  const resolved = resolveTokenMap(raw, context);

  assert.equal(resolved["syntax.keyword"], "#c6bbfe");
  assert.equal(resolved["nested.keyword"], "#c6bbfe");
  assert.equal(resolved["lights.radius"], "9999");
  assert.equal(resolved["text.secondary"], "rgba(237, 237, 239, 0.6)");
  assert.equal(resolved["shadow.sm"], "0px 1px 2px 0px #00000059");
});

test("resolveTokenMap throws on unresolved token reference", async () => {
  const { resolveTokenMap } = await import("../scripts/compile-tokens.mjs");

  assert.throws(
    () => resolveTokenMap({ broken: "{missing.token}" }, {}),
    /missing\.token|unresolved/i,
  );
});

test("resolveTokenMap throws on circular token reference", async () => {
  const { resolveTokenMap } = await import("../scripts/compile-tokens.mjs");

  assert.throws(
    () => resolveTokenMap({ a: "{b}", b: "{a}" }, {}),
    /circular|cycle/i,
  );
});

test("generated tokens.css contains required theme, window, accent, and reduced-motion rules without unresolved refs", () => {
  const cssPath = path.join(rootDir, "src/theme/generated/tokens.css");
  assert.equal(fs.existsSync(cssPath), true, "src/theme/generated/tokens.css must exist");

  const css = fs.readFileSync(cssPath, "utf8");
  assert.match(css, /\[data-theme="dark"\]/);
  assert.match(css, /\[data-theme="light"\]/);
  assert.match(css, /\[data-window="frosted"\]/);
  assert.match(css, /\[data-window="opaque"\]/);

  const accents = ["default", "kripton", "orange", "amber", "green", "cyan", "blue", "pink"];
  for (const accent of accents) {
    assert.ok(
      css.includes(`[data-accent="${accent}"]`),
      `Missing [data-accent="${accent}"] rule in tokens.css`,
    );
  }

  assert.match(css, /@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
  assert.match(css, /:root\[data-reduced-motion="true"\]/);
  const focusRingMatches = css.match(/--kripton-focus-ring:\s*([^;]+);/g) ?? [];
  assert.ok(focusRingMatches.length >= 2, "Expected --kripton-focus-ring in dark and light theme blocks");
  for (const match of focusRingMatches) {
    assert.equal(
      match.includes("var(--focus-ring)"),
      true,
      `Expected --kripton-focus-ring to reference var(--focus-ring), got: ${match}`,
    );
  }
  assert.ok(
    css.includes('"Geist", -apple-system, BlinkMacSystemFont, sans-serif'),
    "Missing Geist sans fallback stack",
  );
  assert.ok(
    css.includes('"Geist Mono", ui-monospace, SFMono-Regular, monospace'),
    "Missing Geist Mono fallback stack",
  );
  assert.match(
    css,
    /--kripton-card-mono:\s*"Geist Mono", ui-monospace, SFMono-Regular, monospace;/,
    "--kripton-card-mono must include Geist Mono fallback stack",
  );

  // Verify [data-theme="dark"][data-accent="default"] preserves curated dark.json palette tokens
  const defaultDarkMatch = css.match(/\[data-theme="dark"\]\[data-accent="default"\]\s*\{([\s\S]*?)\}/);
  assert.ok(defaultDarkMatch, 'Missing [data-theme="dark"][data-accent="default"] block');
  assert.equal(
    defaultDarkMatch[1].includes("--kripton-syntax-macro"),
    false,
    '[data-theme="dark"][data-accent="default"] must not override --kripton-syntax-macro',
  );
  assert.equal(
    defaultDarkMatch[1].includes("--kripton-tone-accent-ink"),
    false,
    '[data-theme="dark"][data-accent="default"] must not override --kripton-tone-accent-ink',
  );

  // Verify zero literal { or $ references in CSS declaration values
  const lines = css.split("\n");
  for (const line of lines) {
    const decl = line.match(/^\s*--[a-z0-9-]+:\s*(.+);/);
    if (decl) {
      assert.equal(decl[1].includes("{"), false, `Unresolved '{' in CSS value: ${line}`);
      assert.equal(decl[1].includes("$"), false, `Unresolved '$' in CSS value: ${line}`);
    }
  }
});

test("generated tokens.ts exports FIT_POLICY_CONSTANTS, ACCENT_PRESETS, and MOTION_CONSTANTS", async () => {
  const tsPath = path.join(rootDir, "src/theme/generated/tokens.ts");
  assert.equal(fs.existsSync(tsPath), true, "src/theme/generated/tokens.ts must exist");

  const tsContent = fs.readFileSync(tsPath, "utf8");
  assert.match(tsContent, /sidebarDefault:\s*272\b/);
  assert.match(tsContent, /titlebarHeight:\s*38\b/);
  assert.match(tsContent, /export const ACCENT_PRESETS/);
  assert.match(tsContent, /export const FIT_POLICY_CONSTANTS/);
  assert.match(tsContent, /export const MOTION_CONSTANTS/);
});
