import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const COMPUTED_STATIC_FALLBACKS = {
  "kripton.inset.radius": 12,
  "kripton.inset.inner_radius": 11,
  "kripton.menu.row_radius": 3,
  "kripton.tag.remove_radius": 3,
  "kripton.composer.chip.radius": 9,
  "kripton.composer.option.radius": 17,
  "kripton.composer.option.key_radius": 9,
  "kripton.composer.tray.row_radius": 11,
  "kripton.composer.tray.thumb_radius": 7,
};

const UNITLESS_KEYS = new Set([
  "font.weight.regular",
  "font.weight.medium",
  "font.weight.semibold",
  "font.weight.bold",
  "kripton.composer.token.weight",
  "kripton.card.glow",
  "kripton.badge.wash",
  "kripton.badge.ink",
  "kripton.badge.lit.wash",
  "kripton.badge.lit.ink",
  "kripton.disabled",
  "kripton.slider.tint",
  "kripton.slider.ring",
  "kripton.files.light",
  "kripton.files.dark",
  "kripton.glyph.stroke",
  "kripton.prose.picture.place",
  "kripton.prose.picture.tall",
  "kripton.prose.picture.wide",
  "motion.content.fade_floor",
  "motion.content.sweep",
  "motion.bounce.out_fraction",
  "motion.tabs.spring.stiffness",
  "motion.tabs.spring.damping",
  "motion.tabs.lift",
  "motion.tabs.slide_spring.stiffness",
  "motion.tabs.slide_spring.damping",
  "motion.composer.dock.stiffness",
  "motion.composer.dock.damping",
  "motion.composer.glide.snap_epsilon",
  "layout.titlebar.actions_island.measure_epsilon",
  "layout.titlebar.actions_island.hold_width_min",
  "layout.composer.sizes.update_epsilon",
  "layout.composer.page_height.min",
  "layout.composer.page_height.update_epsilon",
  "layout.composer_metrics.width_tolerance",
  "layout.composer_metrics.min_width",
]);

function parseHexColor(colorStr) {
  const s = colorStr.trim();
  if (!s.startsWith("#")) return null;
  const hex = s.slice(1);
  if (hex.length === 3 || hex.length === 4) {
    const r = parseInt(hex[0] + hex[0], 16);
    const g = parseInt(hex[1] + hex[1], 16);
    const b = parseInt(hex[2] + hex[2], 16);
    const a = hex.length === 4 ? parseInt(hex[3] + hex[3], 16) / 255 : 1;
    return { r, g, b, a };
  }
  if (hex.length === 6 || hex.length === 8) {
    const r = parseInt(hex.slice(0, 2), 16);
    const g = parseInt(hex.slice(2, 4), 16);
    const b = parseInt(hex.slice(4, 6), 16);
    const a = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
    return { r, g, b, a };
  }
  return null;
}

function parseRgbColor(colorStr) {
  const m = colorStr
    .trim()
    .match(/^rgba?\(\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)(?:\s*,\s*(\d+(?:\.\d+)?))?\s*\)$/i);
  if (!m) return null;
  return {
    r: Number(m[1]),
    g: Number(m[2]),
    b: Number(m[3]),
    a: m[4] !== undefined ? Number(m[4]) : 1,
  };
}

function parseColor(colorStr) {
  return parseHexColor(colorStr) ?? parseRgbColor(colorStr);
}

function toHexChannel(n) {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, "0");
}

function mixHex(hexA, hexB, weightB) {
  const a = parseHexColor(hexA);
  const b = parseHexColor(hexB);
  if (!a || !b) {
    throw new Error(`Cannot mix non-hex colors: ${hexA}, ${hexB}`);
  }
  const w = Math.max(0, Math.min(1, weightB));
  const r = a.r * (1 - w) + b.r * w;
  const g = a.g * (1 - w) + b.g * w;
  const bl = a.b * (1 - w) + b.b * w;
  return `#${toHexChannel(r)}${toHexChannel(g)}${toHexChannel(bl)}`;
}

function normalizeCssFunction(value) {
  const trimmed = value.trim();
  if (/^cubicBezier\(/i.test(trimmed)) {
    return trimmed.replace(/^cubicBezier\(/i, "cubic-bezier(");
  }
  if (trimmed === "out(3)") {
    return "cubic-bezier(0.215, 0.61, 0.355, 1)";
  }
  if (trimmed === "out(4)") {
    return "cubic-bezier(0.25, 1, 0.5, 1)";
  }
  return trimmed;
}

function formatShadowValue(value) {
  const m = value
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)\s+(.+)$/);
  if (!m) return null;
  const [, x, y, blur, spread, color] = m;
  return `${x}px ${y}px ${blur}px ${spread}px ${color.trim()}`;
}

function evaluateAlpha(value) {
  const m = value.trim().match(/^alpha\(\s*(.+?)\s*,\s*(-?\d+(?:\.\d+)?)\s*\)$/);
  if (!m) return null;
  const [, colorExpr, alphaStr] = m;
  const parsed = parseColor(colorExpr);
  if (!parsed) {
    throw new Error(`Unable to parse color inside alpha(): ${value}`);
  }
  const alpha = Number(alphaStr);
  return `rgba(${Math.round(parsed.r)}, ${Math.round(parsed.g)}, ${Math.round(parsed.b)}, ${alpha})`;
}

/**
 * Resolves a token dictionary against itself and an optional context map.
 * Supports `{token.ref}`, `$token.ref`, `alpha(color, opacity)`,
 * `cubicBezier(...)`, `out(n)`, and 4-number box shadows.
 * Throws on unresolved references or cycles.
 *
 * @param {Record<string, unknown>} raw
 * @param {Record<string, unknown>} context
 * @returns {Record<string, string>}
 */
export function resolveTokenMap(raw, context = {}) {
  const resolved = new Map();
  const visiting = new Set();

  function lookupRaw(key) {
    if (Object.hasOwn(raw, key)) return raw[key];
    if (Object.hasOwn(context, key)) return context[key];
    throw new Error(`Unresolved token reference: ${key}`);
  }

  function resolveKey(key) {
    if (resolved.has(key)) return resolved.get(key);
    if (visiting.has(key)) {
      const cycle = [...visiting, key].join(" -> ");
      throw new Error(`Circular token reference: ${cycle}`);
    }

    visiting.add(key);
    try {
      const rawVal = lookupRaw(key);
      const val = resolveValue(rawVal, key);
      resolved.set(key, val);
      return val;
    } finally {
      visiting.delete(key);
    }
  }

  function resolveRefsInString(str) {
    let out = str;
    // Replace {token.key}
    out = out.replace(/\{([a-zA-Z0-9_.-]+)\}/g, (_m, refKey) => resolveKey(refKey));
    // Replace $token.key
    out = out.replace(/\$([a-zA-Z0-9_.-]+)/g, (_m, refKey) => resolveKey(refKey));
    return out;
  }

  function resolveValue(rawVal, ownerKey) {
    if (typeof rawVal === "number" || typeof rawVal === "boolean") {
      return String(rawVal);
    }
    if (typeof rawVal !== "string") {
      throw new Error(`Unsupported token value type for "${ownerKey}": ${typeof rawVal}`);
    }

    let current = resolveRefsInString(rawVal.trim());

    const alphaVal = evaluateAlpha(current);
    if (alphaVal !== null) {
      current = alphaVal;
    }

    const shadowVal = formatShadowValue(current);
    if (shadowVal !== null) {
      current = shadowVal;
    }

    current = normalizeCssFunction(current);

    if (current.includes("{") || current.includes("$")) {
      throw new Error(`Unresolved token syntax in "${ownerKey}": ${current}`);
    }

    return current;
  }

  const output = {};
  for (const key of Object.keys(raw)) {
    output[key] = resolveKey(key);
  }
  return output;
}

function toCssVarName(tokenKey) {
  return `--${tokenKey.replace(/[._]/g, "-")}`;
}

function formatCssValue(key, value) {
  if (key === "kripton.focus.ring") {
    return "var(--focus-ring)";
  }
  if (key === "font.sans" || value === "Geist") {
    return '"Geist", -apple-system, BlinkMacSystemFont, sans-serif';
  }
  if (key === "font.mono" || key === "kripton.card.mono" || value === "Geist Mono") {
    return '"Geist Mono", ui-monospace, SFMono-Regular, monospace';
  }

  if (/^-?\d+(?:\.\d+)?$/.test(value)) {
    if (UNITLESS_KEYS.has(key)) {
      return value;
    }
    if (key.endsWith("_ms") || key.startsWith("motion.duration.")) {
      return `${value}ms`;
    }
    return `${value}px`;
  }

  return value;
}

function formatDeclBlock(entries, indent = "  ") {
  return entries.map(([varName, val]) => `${indent}${varName}: ${val};`).join("\n");
}

function buildResolvedTheme(themeJson, paletteTokens, componentsJson, geometryTokens, variantKey) {
  const merged = {
    ...paletteTokens,
    ...(themeJson.inherited?.tokens ?? {}),
    ...(componentsJson.tokens ?? {}),
    ...COMPUTED_STATIC_FALLBACKS,
    ...geometryTokens,
    ...(themeJson.tokens ?? {}),
    ...(componentsJson.variants?.[variantKey] ?? {}),
  };

  return resolveTokenMap(merged, {});
}

function buildAccentOverrides(preset, themeType, themeJson, baseResolved, componentsJson) {
  const isDark = themeType === "dark";
  const accentHex = isDark ? preset.dark : preset.light;
  const themeTokens = themeJson.tokens ?? {};
  const componentTokens = componentsJson.tokens ?? {};

  const accentHover =
    preset.id === "default" && typeof themeTokens["accent.hover"] === "string"
      ? themeTokens["accent.hover"]
      : isDark
        ? mixHex(accentHex, "#ffffff", 0.12)
        : mixHex(accentHex, "#000000", 0.12);
  const accentActive =
    preset.id === "default" && typeof themeTokens["kripton.accent.active"] === "string"
      ? themeTokens["kripton.accent.active"]
      : isDark
        ? mixHex(accentHex, "#000000", 0.1)
        : mixHex(accentHex, "#000000", 0.22);

  const accentContext = {
    ...baseResolved,
    accent: accentHex,
    "accent.hover": accentHover,
    "kripton.accent.active": accentActive,
  };

  const accentKeys = [
    "accent",
    "accent.hover",
    "kripton.accent.active",
    "focus.ring",
    "selection",
    "kripton.switch.on",
    "kripton.match.wash",
    "kripton.tone.accent.ink",
    "kripton.tone.accent.wash",
    "kripton.tone.accent.edge",
    "kripton.inset.drop",
    "kripton.inset.drop_edge",
    "kripton.composer.caret",
    "kripton.composer.option.ring",
    "kripton.composer.token.action",
    "kripton.composer.voice.ink",
    "kripton.editor.reveal",
    "kripton.editor.selection",
    "kripton.files.drop",
    "kripton.field.edge_focus",
    "kripton.check.on",
    "kripton.pr.merged",
    "kripton.git.renamed",
    "kripton.status.input",
    "kripton.status.plan",
    "kripton.status.dot.input",
    "kripton.status.dot.plan",
    "kripton.diff.comment_wash",
    "kripton.option.ring",
    "kripton.syntax.keyword",
    "kripton.syntax.macro",
    "kripton.syntax.heading",
    "kripton.syntax.hunk",
    "kripton.accented.ink",
    "kripton.accented.find",
    "kripton.accented.find_current",
    "kripton.accented.rail",
    "kripton.accented.code_wash",
  ];

  // For the default preset, dark/light theme blocks already hold exact curated values.
  if (preset.id === "default") {
    return {
      accent: baseResolved["accent"],
      "accent.hover": baseResolved["accent.hover"],
      "kripton.accent.active": baseResolved["kripton.accent.active"],
    };
  }

  // For non-default presets, only override keys whose active template actually references `{accent`.
  const inheritedTokens = themeJson.inherited?.tokens ?? {};
  const rawSubset = {};
  for (const k of accentKeys) {
    if (k === "accent") {
      rawSubset[k] = accentHex;
    } else if (k === "accent.hover") {
      rawSubset[k] = accentHover;
    } else if (k === "kripton.accent.active") {
      rawSubset[k] = accentActive;
    } else {
      const activeTemplate = Object.hasOwn(themeTokens, k)
        ? themeTokens[k]
        : Object.hasOwn(componentTokens, k)
          ? componentTokens[k]
          : inheritedTokens[k];
      if (typeof activeTemplate === "string" && activeTemplate.includes("{accent")) {
        rawSubset[k] = activeTemplate;
      }
    }
  }

  return resolveTokenMap(rawSubset, accentContext);
}

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(rootDir, relPath), "utf8"));
}

function capitalizeLabel(id) {
  return id.charAt(0).toUpperCase() + id.slice(1);
}

export function compileTokens() {
  const paletteJson = readJson("src/theme/tokens/palette.json");
  const darkJson = readJson("src/theme/tokens/dark.json");
  const lightJson = readJson("src/theme/tokens/light.json");
  const componentsJson = readJson("src/theme/tokens/components.json");
  const geometryMotionJson = readJson("src/theme/tokens/geometry-motion.json");
  const contractsJson = readJson("src/theme/tokens/contracts.json");

  const paletteTokens = paletteJson.tokens ?? {};
  const geometryTokens = geometryMotionJson.tokens ?? {};

  const darkResolved = buildResolvedTheme(
    darkJson,
    paletteTokens,
    componentsJson,
    geometryTokens,
    "dark",
  );
  const lightResolved = buildResolvedTheme(
    lightJson,
    paletteTokens,
    componentsJson,
    geometryTokens,
    "light",
  );

  // Verify CSS var names never collide
  const seenVars = new Map();
  for (const key of new Set([...Object.keys(darkResolved), ...Object.keys(lightResolved)])) {
    const varName = toCssVarName(key);
    if (seenVars.has(varName) && seenVars.get(varName) !== key) {
      throw new Error(`CSS variable collision: ${varName} from ${seenVars.get(varName)} and ${key}`);
    }
    seenVars.set(varName, key);
  }

  const darkEntries = Object.keys(darkResolved)
    .sort()
    .map((k) => [toCssVarName(k), formatCssValue(k, darkResolved[k])]);
  const lightEntries = Object.keys(lightResolved)
    .sort()
    .map((k) => [toCssVarName(k), formatCssValue(k, lightResolved[k])]);

  // Window mode variants
  const darkGlassVars = resolveTokenMap(
    {
      ...(componentsJson.variants?.darkGlass ?? {}),
      ...(componentsJson.variants?.transparentMenu ?? {}),
    },
    darkResolved,
  );
  const lightGlassVars = resolveTokenMap(
    {
      ...(componentsJson.variants?.lightGlass ?? {}),
      ...(componentsJson.variants?.transparentMenu ?? {}),
    },
    lightResolved,
  );
  const opaqueMenuDark = resolveTokenMap(componentsJson.variants?.opaqueMenu ?? {}, darkResolved);
  const opaqueMenuLight = resolveTokenMap(componentsJson.variants?.opaqueMenu ?? {}, lightResolved);

  const frostedEntries = [
    ["--window-backdrop-blur", "blur(var(--glass-blur))"],
    ["--window-surface-bg", "var(--background)"],
    ["--sidebar-surface-bg", "var(--kripton-sidebar-tint)"],
    ["--composer-surface-bg", "var(--kripton-composer-tint)"],
    ["--dialog-surface-bg", "var(--kripton-dialog-tint)"],
    ["--island-surface-bg", "var(--kripton-island-tint)"],
    ["--menu-bg", "var(--kripton-menu-tint)"],
    ["--menu-hover", "var(--hover)"],
  ];

  const opaqueEntries = [
    ["--window-backdrop-blur", "none"],
    ["--window-surface-bg", "var(--kripton-window)"],
    ["--sidebar-surface-bg", "var(--kripton-sidebar-solid)"],
    ["--composer-surface-bg", "var(--kripton-composer-solid)"],
    ["--dialog-surface-bg", "var(--kripton-dialog-solid)"],
    ["--island-surface-bg", "var(--kripton-menu-solid)"],
    ["--menu-bg", "var(--kripton-menu-solid)"],
    ["--menu-hover", "var(--hover)"],
  ];

  const darkFrostedEntries = Object.entries(darkGlassVars)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => [toCssVarName(k), formatCssValue(k, v)]);
  const lightFrostedEntries = Object.entries(lightGlassVars)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => [toCssVarName(k), formatCssValue(k, v)]);
  const darkOpaqueEntries = [
    ["--background", "var(--kripton-window)"],
    ...Object.entries(opaqueMenuDark)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => [toCssVarName(k), formatCssValue(k, v)]),
  ];
  const lightOpaqueEntries = [
    ["--background", "var(--kripton-window)"],
    ...Object.entries(opaqueMenuLight)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => [toCssVarName(k), formatCssValue(k, v)]),
  ];

  // Accent blocks
  const accentBlocks = [];
  for (const preset of contractsJson.accents) {
    accentBlocks.push(
      `[data-accent="${preset.id}"] {\n  --accent: ${preset.dark};\n}`,
    );

    const darkAccentVars = buildAccentOverrides(preset, "dark", darkJson, darkResolved, componentsJson);
    const darkAccentEntries = Object.keys(darkAccentVars)
      .sort()
      .map((k) => [toCssVarName(k), formatCssValue(k, darkAccentVars[k])]);
    accentBlocks.push(
      `[data-theme="dark"][data-accent="${preset.id}"] {\n${formatDeclBlock(darkAccentEntries)}\n}`,
    );

    const lightAccentVars = buildAccentOverrides(preset, "light", lightJson, lightResolved, componentsJson);
    const lightAccentEntries = Object.keys(lightAccentVars)
      .sort()
      .map((k) => [toCssVarName(k), formatCssValue(k, lightAccentVars[k])]);
    accentBlocks.push(
      `[data-theme="light"][data-accent="${preset.id}"] {\n${formatDeclBlock(lightAccentEntries)}\n}`,
    );
  }

  const reducedMotionEntries = [
    ["--motion-reduced-move-ms", "0ms"],
    ["--motion-reduced-fade-ms", "120ms"],
    ["--motion-duration-fast", "120ms"],
    ["--motion-duration-normal", "0ms"],
    ["--motion-duration-slow", "0ms"],
    ["--motion-core-fade-ms", "120ms"],
    ["--motion-core-base-ms", "0ms"],
    ["--motion-core-longest-ms", "0ms"],
    ["--motion-panel-duration-ms", "0ms"],
    ["--motion-sidebar-duration-ms", "0ms"],
    ["--motion-content-fade-ms", "120ms"],
    ["--motion-content-x-ms", "0ms"],
    ["--motion-bounce-duration-ms", "0ms"],
    ["--motion-snappy-open-ms", "0ms"],
    ["--motion-snappy-close-ms", "0ms"],
    ["--motion-snappy-zoom-ms", "0ms"],
    ["--motion-hover-duration-ms", "120ms"],
    ["--motion-tabs-lift-duration-ms", "0ms"],
    ["--motion-titlebar-full-screen-slide-duration-ms", "0ms"],
    ["--motion-titlebar-island-opacity-duration-ms", "120ms"],
    ["--motion-titlebar-actions-island-top-duration-ms", "0ms"],
    ["--motion-titlebar-actions-island-height-duration-ms", "0ms"],
    ["--motion-titlebar-actions-island-opacity-duration-ms", "120ms"],
    ["--motion-composer-glide-duration-ms", "0ms"],
    ["--motion-composer-hold-duration-ms", "0ms"],
  ];

  const cssOut = [
    "/* GENERATED FILE — DO NOT EDIT. Run `pnpm tokens` to regenerate. */",
    "",
    ":root {",
    "  color-scheme: dark;",
    "  font-family: var(--font-sans);",
    "}",
    "",
    ":root,",
    '[data-theme="dark"] {',
    "  color-scheme: dark;",
    formatDeclBlock(darkEntries),
    "}",
    "",
    '[data-theme="light"] {',
    "  color-scheme: light;",
    formatDeclBlock(lightEntries),
    "}",
    "",
    '[data-window="frosted"] {',
    formatDeclBlock(frostedEntries),
    "}",
    "",
    '[data-theme="dark"][data-window="frosted"] {',
    formatDeclBlock(darkFrostedEntries),
    "}",
    "",
    '[data-theme="light"][data-window="frosted"] {',
    formatDeclBlock(lightFrostedEntries),
    "}",
    "",
    '[data-window="opaque"] {',
    formatDeclBlock(opaqueEntries),
    "}",
    "",
    '[data-theme="dark"][data-window="opaque"] {',
    formatDeclBlock(darkOpaqueEntries),
    "}",
    "",
    '[data-theme="light"][data-window="opaque"] {',
    formatDeclBlock(lightOpaqueEntries),
    "}",
    "",
    ...accentBlocks,
    "",
    "@media (prefers-reduced-motion: reduce) {",
    "  :root {",
    formatDeclBlock(reducedMotionEntries, "    "),
    "  }",
    "}",
    "",
    ':root[data-reduced-motion="true"] {',
    formatDeclBlock(reducedMotionEntries),
    "}",
    "",
  ].join("\n");

  const accentPresets = contractsJson.accents.map((a) => ({
    id: a.id,
    label: capitalizeLabel(a.id),
    dark: a.dark,
    light: a.light,
  }));

  const fitPolicyConstants = {
    sidebarMin: Number(geometryTokens["layout.fit_policy.sidebar_min"]),
    sidebarDefault: Number(geometryTokens["layout.fit_policy.sidebar_default"]),
    sidebarMax: Number(geometryTokens["layout.fit_policy.sidebar_max"]),
    filesMin: Number(geometryTokens["layout.fit_policy.files_min"]),
    filesDefault: Number(geometryTokens["layout.fit_policy.files_default"]),
    filesMax: Number(geometryTokens["layout.fit_policy.files_max"]),
    rightPaneMin: Number(geometryTokens["layout.fit_policy.right_pane_min"]),
    rightPaneDefault: Number(geometryTokens["layout.fit_policy.right_pane_default"]),
    chatPanelMin: Number(geometryTokens["layout.fit_policy.chat_panel_min"]),
    paneMin: Number(geometryTokens["layout.fit_policy.pane_min"]),
    pageEdges: Number(geometryTokens["layout.fit_policy.page_edges"]),
    titlebarHeight: Number(geometryTokens["layout.titlebar.height"]),
    titlebarToggleInset: Number(geometryTokens["layout.titlebar.toggle_inset"]),
    titlebarFullscreenInset: Number(geometryTokens["layout.titlebar.fullscreen_inset"]),
  };

  const motionConstants = {};
  const allMotionKeys = new Set([
    ...Object.keys(darkResolved).filter((k) => k.startsWith("motion.")),
    ...Object.keys(geometryTokens).filter((k) => k.startsWith("motion.")),
  ]);
  for (const key of [...allMotionKeys].sort()) {
    const val = darkResolved[key];
    motionConstants[key] = /^-?\d+(?:\.\d+)?$/.test(val) ? Number(val) : val;
  }

  const fitEntries = Object.entries(fitPolicyConstants)
    .map(([k, v]) => `  ${k}: ${v},`)
    .join("\n");

  const tsOut = [
    "// GENERATED FILE — DO NOT EDIT. Run `pnpm tokens` to regenerate.",
    "",
    'export type ThemeMode = "system" | "light" | "dark";',
    'export type WindowMode = "frosted" | "opaque";',
    "export type AccentId = string;",
    "",
    "export const ACCENT_PRESETS: ReadonlyArray<{",
    "  id: AccentId;",
    "  label: string;",
    "  dark: string;",
    "  light: string;",
    `}> = ${JSON.stringify(accentPresets, null, 2)} as const;`,
    "",
    "export const FIT_POLICY_CONSTANTS: {",
    "  sidebarMin: number;",
    "  sidebarDefault: number;",
    "  sidebarMax: number;",
    "  filesMin: number;",
    "  filesDefault: number;",
    "  filesMax: number;",
    "  rightPaneMin: number;",
    "  rightPaneDefault: number;",
    "  chatPanelMin: number;",
    "  paneMin: number;",
    "  pageEdges: number;",
    "  titlebarHeight: number;",
    "  titlebarToggleInset: number;",
    "  titlebarFullscreenInset: number;",
    "} = {",
    fitEntries,
    "};",
    "",
    `export const MOTION_CONSTANTS: Record<string, number | string> = ${JSON.stringify(motionConstants, null, 2)};`,
    "",
  ].join("\n");

  const outDir = path.join(rootDir, "src/theme/generated");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, "tokens.css"), cssOut, "utf8");
  fs.writeFileSync(path.join(outDir, "tokens.ts"), tsOut, "utf8");

  return {
    cssPath: path.join(outDir, "tokens.css"),
    tsPath: path.join(outDir, "tokens.ts"),
    darkCount: darkEntries.length,
    lightCount: lightEntries.length,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const result = compileTokens();
  console.log(
    `Compiled tokens: ${result.darkCount} dark vars, ${result.lightCount} light vars -> ${path.relative(rootDir, result.cssPath)}, ${path.relative(rootDir, result.tsPath)}`,
  );
}
