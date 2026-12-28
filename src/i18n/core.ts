import { DEFAULT_BRAND_MODE, type BrandMode } from "../config/brand.ts";

export type LocaleCode = "en" | "zh-Hans";

export type LocaleValue = string | { [key: string]: LocaleValue };
export type LocaleDictionary = { [key: string]: LocaleValue };
export type LocaleParams = Record<string, string | number>;
export type TranslateFn = (key: string, params?: LocaleParams) => string;

export function resolveLocaleKey(dictionary: LocaleDictionary | undefined, key: string): string | undefined {
  if (!dictionary || !key) return undefined;
  const parts = key.split(".");
  let current: LocaleValue | undefined = dictionary;
  for (const part of parts) {
    if (!current || typeof current !== "object") {
      return undefined;
    }
    current = current[part];
  }
  return typeof current === "string" ? current : undefined;
}

export function applyBrandCopy(text: string, _brandMode: BrandMode): string {
  return text;
}

function findMatchingBrace(text: string, openIndex: number): number {
  let depth = 0;
  for (let i = openIndex; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function splitTopLevelCommas(expr: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < expr.length; i += 1) {
    const ch = expr[i];
    if (ch === "{") depth += 1;
    else if (ch === "}") depth -= 1;
    else if (ch === "," && depth === 0) {
      parts.push(expr.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(expr.slice(start).trim());
  return parts;
}

function parseBranches(body: string): Record<string, string> {
  const branches: Record<string, string> = {};
  let i = 0;
  while (i < body.length) {
    while (i < body.length && /\s/.test(body[i])) i += 1;
    if (i >= body.length) break;

    let keyStart = i;
    while (i < body.length && !/\s/.test(body[i]) && body[i] !== "{") i += 1;
    const key = body.slice(keyStart, i).trim();

    while (i < body.length && /\s/.test(body[i])) i += 1;
    if (body[i] !== "{") break;

    const closeIndex = findMatchingBrace(body, i);
    if (closeIndex === -1) break;

    branches[key] = body.slice(i + 1, closeIndex);
    i = closeIndex + 1;
  }
  return branches;
}

export function formatMessage(
  template: string,
  params?: LocaleParams,
  pluralValue?: number,
): string {
  let out = "";
  let i = 0;

  while (i < template.length) {
    const ch = template[i];
    if (ch === "#" && pluralValue !== undefined) {
      out += String(pluralValue);
      i += 1;
      continue;
    }
    if (ch !== "{") {
      out += ch;
      i += 1;
      continue;
    }

    const closeIndex = findMatchingBrace(template, i);
    if (closeIndex === -1) {
      out += template.slice(i);
      break;
    }

    const inner = template.slice(i + 1, closeIndex);
    const segments = splitTopLevelCommas(inner);

    if (segments.length === 1) {
      const name = segments[0];
      if (params && Object.prototype.hasOwnProperty.call(params, name)) {
        out += String(params[name]);
      } else {
        out += `{${inner}}`;
      }
      i = closeIndex + 1;
      continue;
    }

    if (segments.length >= 3) {
      const name = segments[0];
      const kind = segments[1];
      const body = segments.slice(2).join(", ");
      const branches = parseBranches(body);
      const rawVal = params?.[name];

      if (kind === "select") {
        const key = rawVal !== undefined ? String(rawVal) : "";
        const chosen = branches[key] ?? branches.other ?? "";
        out += formatMessage(chosen, params, pluralValue);
        i = closeIndex + 1;
        continue;
      }

      if (kind === "plural") {
        const num = Number(rawVal);
        const exactKey = `=${num}`;
        const chosen =
          branches[exactKey] ??
          (num === 0 ? branches.zero : undefined) ??
          (num === 1 ? branches.one : undefined) ??
          branches.other ??
          "";
        out += formatMessage(chosen, params, Number.isFinite(num) ? num : undefined);
        i = closeIndex + 1;
        continue;
      }
    }

    out += `{${inner}}`;
    i = closeIndex + 1;
  }

  return out;
}

export function createTranslator(
  locale: LocaleCode,
  dictionaries: Partial<Record<LocaleCode, LocaleDictionary>>,
  brandMode: BrandMode = DEFAULT_BRAND_MODE,
): TranslateFn {
  const activeDict = dictionaries[locale];
  const fallbackDict = dictionaries.en;

  return (key: string, params?: LocaleParams): string => {
    const raw = resolveLocaleKey(activeDict, key) ?? resolveLocaleKey(fallbackDict, key);
    if (raw === undefined) {
      return key;
    }
    const branded = applyBrandCopy(raw, brandMode);
    if (!params && !branded.includes("{")) {
      return branded;
    }
    return formatMessage(branded, params);
  };
}
