import {
  isForbiddenKey,
  isValidCssHexColor,
} from "../../bridge/themeGuards.ts";
import type { ThemeRecord } from "../../bridge/types.ts";

export type ParseVscodeThemeResult =
  | {
      ok: true;
      name: string;
      type: "dark" | "light";
      cssVars: Record<string, string>;
    }
  | { ok: false; error: string };

const MAX_THEME_JSON_LENGTH = 2_000_000;

const VSCODE_COLOR_MAP: ReadonlyArray<
  readonly [vscodeKey: string, cssVars: readonly string[]]
> = [
  ["editor.background", ["--kripton-window"]],
  ["editor.foreground", ["--text-primary"]],
  ["sideBar.background", ["--kripton-sidebar-tint", "--surface-base"]],
  ["sideBar.foreground", ["--text-secondary"]],
  ["editor.selectionBackground", ["--selection"]],
  ["textLink.foreground", ["--accent"]],
  ["textLink.activeForeground", ["--accent-hover"]],
  ["editorWidget.background", ["--surface-overlay"]],
  ["input.background", ["--surface-raised"]],
  ["panel.border", ["--border"]],
  ["descriptionForeground", ["--text-tertiary"]],
  ["focusBorder", ["--focus-ring"]],
  ["errorForeground", ["--danger"]],
];

const TOKEN_SCOPE_MAP: ReadonlyArray<readonly [scope: string, cssVar: string]> = [
  ["comment", "--kripton-syntax-comment"],
  ["keyword.operator", "--kripton-syntax-operator"],
  ["operator", "--kripton-syntax-operator"],
  ["keyword", "--kripton-syntax-keyword"],
  ["storage.type", "--kripton-syntax-keyword"],
  ["storage.modifier", "--kripton-syntax-keyword"],
  ["string.regexp", "--kripton-syntax-regex"],
  ["string", "--kripton-syntax-string"],
  ["entity.name.function", "--kripton-syntax-function"],
  ["support.function", "--kripton-syntax-function"],
  ["constant.numeric", "--kripton-syntax-number"],
  ["constant.character.escape", "--kripton-syntax-escape"],
  ["constant.language", "--kripton-syntax-constant"],
  ["constant", "--kripton-syntax-constant"],
  ["entity.name.type", "--kripton-syntax-type"],
  ["entity.name.class", "--kripton-syntax-type"],
  ["support.type.property-name", "--kripton-syntax-property"],
  ["support.type", "--kripton-syntax-type"],
  ["variable.other.property", "--kripton-syntax-property"],
  ["variable.other", "--kripton-syntax-variable"],
  ["variable", "--kripton-syntax-variable"],
  ["punctuation", "--kripton-syntax-punctuation"],
  ["entity.name.tag", "--kripton-syntax-tag"],
  ["entity.other.attribute-name", "--kripton-syntax-attribute"],
  ["meta", "--kripton-syntax-meta"],
  ["markup.inserted", "--kripton-syntax-inserted"],
  ["markup.deleted", "--kripton-syntax-deleted"],
];

function stripJsonCommentsAndTrailingCommas(
  input: string,
): { ok: true; text: string } | { ok: false; error: string } {
  let noComments = "";
  let inString = false;
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    const next = input[i + 1];

    if (inString) {
      noComments += ch;
      if (ch === "\\" && i + 1 < input.length) {
        noComments += next;
        i += 2;
        continue;
      }
      if (ch === '"') {
        inString = false;
      }
      i += 1;
      continue;
    }

    if (ch === '"') {
      inString = true;
      noComments += ch;
      i += 1;
      continue;
    }

    if (ch === "/" && next === "/") {
      i += 2;
      while (i < input.length && input[i] !== "\n") {
        i += 1;
      }
      continue;
    }

    if (ch === "/" && next === "*") {
      i += 2;
      let closed = false;
      while (i < input.length) {
        if (input[i] === "*" && input[i + 1] === "/") {
          i += 2;
          closed = true;
          break;
        }
        i += 1;
      }
      if (!closed) {
        return { ok: false, error: "Unterminated block comment in theme JSON." };
      }
      continue;
    }

    noComments += ch;
    i += 1;
  }

  let cleaned = "";
  inString = false;
  i = 0;
  while (i < noComments.length) {
    const ch = noComments[i];
    if (inString) {
      cleaned += ch;
      if (ch === "\\" && i + 1 < noComments.length) {
        cleaned += noComments[i + 1];
        i += 2;
        continue;
      }
      if (ch === '"') {
        inString = false;
      }
      i += 1;
      continue;
    }

    if (ch === '"') {
      inString = true;
      cleaned += ch;
      i += 1;
      continue;
    }

    if (ch === ",") {
      let lookahead = i + 1;
      while (
        lookahead < noComments.length &&
        /\s/.test(noComments[lookahead])
      ) {
        lookahead += 1;
      }
      if (noComments[lookahead] === "}" || noComments[lookahead] === "]") {
        i += 1;
        continue;
      }
    }

    cleaned += ch;
    i += 1;
  }

  return { ok: true, text: cleaned };
}

function safeReviver(key: string, value: unknown): unknown {
  if (isForbiddenKey(key)) {
    return undefined;
  }
  return value;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function inferThemeTypeFromHex(hex: string | undefined): "dark" | "light" {
  if (!hex || !isValidCssHexColor(hex)) {
    return "dark";
  }
  const clean = hex.trim().slice(1);
  let rHex: string;
  let gHex: string;
  let bHex: string;
  if (clean.length === 3 || clean.length === 4) {
    rHex = clean[0] + clean[0];
    gHex = clean[1] + clean[1];
    bHex = clean[2] + clean[2];
  } else {
    rHex = clean.slice(0, 2);
    gHex = clean.slice(2, 4);
    bHex = clean.slice(4, 6);
  }
  const r = parseInt(rHex, 16);
  const g = parseInt(gHex, 16);
  const b = parseInt(bHex, 16);
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance >= 128 ? "light" : "dark";
}

function normalizeScopes(rawScope: unknown): string[] {
  if (typeof rawScope === "string") {
    return rawScope
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
  }
  if (Array.isArray(rawScope)) {
    const out: string[] = [];
    for (const item of rawScope) {
      if (typeof item === "string") {
        for (const part of item.split(",")) {
          const trimmed = part.trim().toLowerCase();
          if (trimmed) out.push(trimmed);
        }
      }
    }
    return out;
  }
  return [];
}

function findMatchingScopeTargets(
  scope: string,
): Array<{ cssVar: string; score: number }> {
  let bestPrefixLength = -1;
  let bestPrefixCssVar: string | null = null;

  for (const [pattern, cssVar] of TOKEN_SCOPE_MAP) {
    if (scope === pattern) {
      return [{ cssVar, score: 2 }];
    }
    if (scope.startsWith(`${pattern}.`) && pattern.length > bestPrefixLength) {
      bestPrefixLength = pattern.length;
      bestPrefixCssVar = cssVar;
    }
  }

  return bestPrefixCssVar ? [{ cssVar: bestPrefixCssVar, score: 1 }] : [];
}

export function parseVscodeThemeJson(rawJson: string): ParseVscodeThemeResult {
  if (typeof rawJson !== "string" || !rawJson.trim()) {
    return { ok: false, error: "Paste or upload a VS Code theme JSON file." };
  }
  if (rawJson.length > MAX_THEME_JSON_LENGTH) {
    return { ok: false, error: "Theme JSON exceeds the 2 MB size limit." };
  }

  const stripped = stripJsonCommentsAndTrailingCommas(rawJson);
  if (!stripped.ok) {
    return stripped;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripped.text, safeReviver);
  } catch (err) {
    const detail = err instanceof Error ? err.message : "Invalid JSON syntax.";
    return { ok: false, error: `Malformed JSON: ${detail}` };
  }

  if (!isPlainObject(parsed)) {
    return { ok: false, error: "Theme JSON must be an object." };
  }

  const name =
    typeof parsed.name === "string" && parsed.name.trim()
      ? parsed.name.trim()
      : "Imported Theme";

  const cssVars: Record<string, string> = Object.create(null);
  const colorLookup = new Map<string, readonly string[]>(VSCODE_COLOR_MAP);

  let editorBg: string | undefined;

  if (parsed.colors !== undefined) {
    if (!isPlainObject(parsed.colors)) {
      return { ok: false, error: '"colors" must be an object mapping token keys to hex colors.' };
    }
    for (const key of Object.keys(parsed.colors)) {
      if (isForbiddenKey(key)) {
        continue;
      }
      const rawValue = parsed.colors[key];
      if (rawValue === undefined || rawValue === null) {
        continue;
      }
      if (typeof rawValue !== "string") {
        return { ok: false, error: `Color value for "${key}" must be a hex string.` };
      }
      const trimmed = rawValue.trim();
      if (trimmed === "") {
        continue;
      }
      if (!isValidCssHexColor(trimmed)) {
        return {
          ok: false,
          error: `Invalid hex color for "${key}": "${trimmed.slice(0, 48)}".`,
        };
      }
      if (key === "editor.background") {
        editorBg = trimmed;
      }
      const mappedTargets = colorLookup.get(key);
      if (mappedTargets) {
        for (const cssVar of mappedTargets) {
          cssVars[cssVar] = trimmed;
        }
      }
    }
  }

  if (parsed.tokenColors !== undefined) {
    if (!Array.isArray(parsed.tokenColors)) {
      return { ok: false, error: '"tokenColors" must be an array.' };
    }
    const tokenScores: Record<string, number> = Object.create(null);

    for (let idx = 0; idx < parsed.tokenColors.length; idx += 1) {
      const rule = parsed.tokenColors[idx];
      if (!isPlainObject(rule) || !isPlainObject(rule.settings)) {
        continue;
      }
      const { foreground, background } = rule.settings;
      if (background !== undefined && background !== null && background !== "") {
        if (!isValidCssHexColor(background)) {
          return {
            ok: false,
            error: `Invalid hex background color in tokenColors[${idx}].`,
          };
        }
      }
      if (foreground === undefined || foreground === null || foreground === "") {
        continue;
      }
      if (typeof foreground !== "string" || !isValidCssHexColor(foreground)) {
        return {
          ok: false,
          error: `Invalid hex foreground color in tokenColors[${idx}]: "${String(foreground).slice(0, 48)}".`,
        };
      }
      const hex = foreground.trim();
      const scopes = normalizeScopes(rule.scope);
      for (const scope of scopes) {
        const targets = findMatchingScopeTargets(scope);
        for (const target of targets) {
          const prevScore = tokenScores[target.cssVar] ?? 0;
          if (target.score > prevScore) {
            cssVars[target.cssVar] = hex;
            tokenScores[target.cssVar] = target.score;
          }
        }
      }
    }
  }

  if (Object.keys(cssVars).length === 0) {
    return {
      ok: false,
      error: "Theme JSON does not contain any supported hex color tokens.",
    };
  }

  const rawType = typeof parsed.type === "string" ? parsed.type.trim() : "";
  const type: "dark" | "light" =
    rawType === "light" || rawType === "hcLight"
      ? "light"
      : rawType === "dark" || rawType === "hcDark"
        ? "dark"
        : inferThemeTypeFromHex(editorBg);

  return { ok: true, name, type, cssVars };
}

export function getActiveThemeCssVars(
  themes: ThemeRecord[],
  activeThemeId: string | null | undefined,
): Record<string, string> | undefined {
  if (!activeThemeId) {
    return undefined;
  }
  const found = themes.find((t) => t.id === activeThemeId);
  if (!found || found.builtin || !found.cssVars) {
    return undefined;
  }
  return Object.keys(found.cssVars).length > 0 ? found.cssVars : undefined;
}
