export const HEX_COLOR_RE =
  /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

const CSS_VAR_NAME_RE = /^--[a-z][a-z0-9-]*$/;

export const FORBIDDEN_OBJECT_KEYS: ReadonlySet<string> = new Set([
  "__proto__",
  "constructor",
  "prototype",
]);

export function isForbiddenKey(key: string): boolean {
  return FORBIDDEN_OBJECT_KEYS.has(key);
}

export function isValidCssHexColor(value: unknown): boolean {
  return typeof value === "string" && HEX_COLOR_RE.test(value.trim());
}

export function sanitizeThemeCssVars(raw: unknown): Record<string, string> {
  const clean: Record<string, string> = Object.create(null);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return clean;
  }

  for (const key of Object.keys(raw as Record<string, unknown>)) {
    if (isForbiddenKey(key) || !CSS_VAR_NAME_RE.test(key)) {
      continue;
    }
    const rawVal = (raw as Record<string, unknown>)[key];
    if (typeof rawVal !== "string") {
      continue;
    }
    const trimmed = rawVal.trim();
    if (HEX_COLOR_RE.test(trimmed)) {
      clean[key] = trimmed;
    }
  }

  return clean;
}
