import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function walkCss(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkCss(full, acc);
    } else if (entry.name.endsWith(".css")) {
      acc.push(full);
    }
  }
  return acc;
}

test("index.html sets initial theme/window/accent attributes for zero cold-load CLS", () => {
  const html = fs.readFileSync(path.join(rootDir, "index.html"), "utf8");
  assert.match(html, /data-theme="dark"/);
  assert.match(html, /data-window="frosted"/);
  assert.match(html, /data-accent="default"/);
  assert.equal(/<script(?![^>]*\bsrc=)/i.test(html), false, "index.html must not contain inline scripts");
});

test("tokens.css exposes dark/layout/spacing tokens on :root as well as [data-theme=dark]", () => {
  const tokensCss = fs.readFileSync(
    path.join(rootDir, "src/theme/generated/tokens.css"),
    "utf8",
  );
  assert.match(tokensCss, /:root,\s*\[data-theme="dark"\]\s*\{/);
});

test("matchesShortcut safely returns false when event.key is missing", async () => {
  const { matchesShortcut } = await import("../src/shell/shortcuts.ts");
  const fakeEvent = {
    metaKey: true,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    key: undefined,
  };
  assert.equal(matchesShortcut(fakeEvent, "Mod+K", true), false);
});

test("all component CSS files contain zero raw hex colors, zero undefined tokens, zero transition:all, and zero width/padding transitions", () => {
  const tokensCss = fs.readFileSync(
    path.join(rootDir, "src/theme/generated/tokens.css"),
    "utf8",
  );
  const definedTokens = new Set(tokensCss.match(/--[a-zA-Z0-9-]+/g) ?? []);
  const onboardingCssPath = path.join(rootDir, "src/screens/onboarding/onboarding.css");
  const onboardingStepsPrefix = `${path.join(rootDir, "src/screens/onboarding", "steps")}${path.sep}`;
  const onboardingShellCss = fs
    .readFileSync(onboardingCssPath, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  const sharedOnboardingDefs = new Set(
    [...onboardingShellCss.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]),
  );

  const cssFiles = walkCss(path.join(rootDir, "src")).filter(
    (file) => !file.includes(path.join("theme", "generated")),
  );
  assert.ok(cssFiles.length >= 13, `Expected at least 13 CSS files, got ${cssFiles.length}`);

  let combined = "";
  for (const file of cssFiles) {
    const rel = path.relative(rootDir, file);
    const raw = fs.readFileSync(file, "utf8");
    const stripped = raw.replace(/\/\*[\s\S]*?\*\//g, "");
    combined += `\n/* ${rel} */\n${stripped}`;

    // Zero raw hex literals
    const hexMatches = stripped.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
    assert.deepEqual(hexMatches, [], `Found raw hex color literal in ${rel}: ${hexMatches.join(", ")}`);

    // All referenced CSS custom properties must exist
    const localDefs = new Set(
      [...stripped.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]),
    );
    const refs = [...stripped.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)/g)].map((m) => m[1]);
    const isOnboardingStepCss = file.startsWith(onboardingStepsPrefix);
    const missing = [
      ...new Set(
        refs.filter(
          (name) =>
            !definedTokens.has(name) &&
            !localDefs.has(name) &&
            !(isOnboardingStepCss && sharedOnboardingDefs.has(name)),
        ),
      ),
    ];
    assert.deepEqual(missing, [], `Undefined CSS variables in ${rel}: ${missing.join(", ")}`);

    // Zero `transition: all`
    assert.equal(
      /\btransition\s*:\s*all\b/.test(stripped),
      false,
      `Found forbidden "transition: all" in ${rel}`,
    );

    // Zero layout-thrashing width/padding transitions
    const badTransitions = stripped.match(/\b(width|padding|padding-left)\s+var\(--motion/g) ?? [];
    assert.deepEqual(
      badTransitions,
      [],
      `Found layout-thrashing transition in ${rel}: ${badTransitions.join(", ")}`,
    );
  }

  // Global UI polish invariants present across the stylesheet suite
  assert.match(combined, /prefers-reduced-transparency:\s*reduce/);
  assert.match(combined, /prefers-contrast:\s*more/);
  assert.match(combined, /:root\[data-reduced-motion="true"\]/);
  assert.match(combined, /hover:\s*hover/);
  assert.match(combined, /transform-origin:/);
  assert.match(combined, /tabular-nums/);
});

test("FilesPane emits aria-level on treeitem rows and CommandPalette uses instant Modal", () => {
  const filesPane = fs.readFileSync(
    path.join(rootDir, "src/screens/panel/FilesPane.tsx"),
    "utf8",
  );
  const ariaLevelCount = (filesPane.match(/aria-level=\{entry\.depth \+ 1\}/g) ?? []).length;
  assert.equal(ariaLevelCount, 2, "Both folder and file treeitems must declare aria-level");

  const palette = fs.readFileSync(
    path.join(rootDir, "src/shell/CommandPalette.tsx"),
    "utf8",
  );
  assert.match(palette, /instant=\{true\}/);
  assert.match(palette, /aria-activedescendant=\{activeOptionId\}/);

  const billing = fs.readFileSync(
    path.join(rootDir, "src/screens/settings/sections/AccountCloudSections.tsx"),
    "utf8",
  );
  assert.match(billing, /scaleX\(/);
  assert.equal(/zr-billing-bar__fill[\s\S]{0,120}width:\s*`\$\{/.test(billing), false);
});

test("ResizableSplit uses inset hairline handle indicator and reduced-motion-safe collapse transition", () => {
  const dsCss = fs.readFileSync(path.join(rootDir, "src/ds/ds.css"), "utf8");
  assert.match(dsCss, /\.zr-split\[data-collapsed="true"\]/);
  assert.match(dsCss, /\.zr-split__handle::after\s*\{[\s\S]*?width:\s*2px;/);
  assert.match(dsCss, /\.zr-split__handle\s*\{[\s\S]*?background:\s*transparent;/);
  assert.match(dsCss, /--zr-split-ms:\s*0ms;/);
});

test("App.css scopes ambient textures strictly to center chat pane without sidebar or wallpaper double-stacking", () => {
  const appCss = fs.readFileSync(path.join(rootDir, "src/App.css"), "utf8");
  assert.equal(appCss.includes(".zr-sidebar::after"), false, "Sidebar must not carry texture overlays");
  assert.equal(appCss.includes(".zr-settings-mini-app::after"), false, "Settings scheme thumbnails must not carry texture overlays");
  assert.equal(
    appCss.includes('.zr-shell__main[data-wallpaper="true"]::after'),
    false,
    "Wallpaper center pane must not stack an extra ::after texture over ParallaxWallpaper",
  );
  assert.match(appCss, /\.zr-shell__main\[data-view="chat"\]:not\(\[data-wallpaper="true"\]\)::after/);
  assert.match(appCss, /prefers-reduced-motion:\s*reduce[\s\S]*?\.zr-texture-overlay\s*\{[\s\S]*?animation:\s*none;/);
  assert.match(appCss, /:root\[data-reduced-motion="true"\]\s+\.zr-texture-overlay\s*\{[\s\S]*?animation:\s*none;/);
  assert.match(appCss, /\.zr-texture-overlay--halftone\s*\{[\s\S]*?rotate\(-24deg\)/);

  const settingsCss = fs.readFileSync(
    path.join(rootDir, "src/screens/settings/settings.css"),
    "utf8",
  );
  assert.match(settingsCss, /prefers-reduced-motion:\s*reduce[\s\S]*?\.zr-texture-card__art-inner[\s\S]*?animation:\s*none;/);
  assert.match(settingsCss, /:root\[data-reduced-motion="true"\]\s+\.zr-texture-card__art-inner[\s\S]*?animation:\s*none;/);
});

test("Settings overlay layer uses interruptible GPU opacity/transform/visibility transitions with reduced-motion parity", () => {
  const appCss = fs.readFileSync(path.join(rootDir, "src/App.css"), "utf8");
  assert.match(appCss, /\.zr-settings-layer\[data-open="false"\]/);
  assert.match(appCss, /\.zr-settings-layer\[data-open="true"\]/);
  assert.match(appCss, /scale\(0\.975\)/);
  assert.equal(/scale\(\s*0\s*\)/.test(appCss), false, "Must never animate from scale(0)");
  assert.match(appCss, /visibility 0ms linear 180ms/);
  assert.match(appCss, /prefers-reduced-motion:\s*reduce[\s\S]*?\.zr-settings-layer\[data-open="false"\][\s\S]*?transform:\s*none;/);
  assert.match(appCss, /:root\[data-reduced-motion="true"\]\s+\.zr-settings-layer\[data-open="false"\][\s\S]*?transform:\s*none;/);
});
