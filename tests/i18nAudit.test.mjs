import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const EN_PATH = path.join(rootDir, "public/kripton-assets/locales/en.json");
const ZH_PATH = path.join(rootDir, "public/kripton-assets/locales/zh-Hans.json");

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function getNestedValue(dict, dottedKey) {
  let current = dict;
  for (const segment of dottedKey.split(".")) {
    if (!current || typeof current !== "object" || Array.isArray(current)) {
      return undefined;
    }
    if (!Object.prototype.hasOwnProperty.call(current, segment)) {
      return undefined;
    }
    current = current[segment];
  }
  return current;
}

function walkSourceFiles(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkSourceFiles(fullPath, files);
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

function collectInvalidLocaleLeaves(dict, prefix = "", out = []) {
  for (const [key, value] of Object.entries(dict)) {
    const nextPath = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      collectInvalidLocaleLeaves(value, nextPath, out);
      continue;
    }
    if (
      value === undefined ||
      value === null ||
      typeof value !== "string" ||
      /\bundefined\b/.test(value)
    ) {
      out.push({ key: nextPath, value });
    }
  }
  return out;
}

function countLocaleLeaves(dict) {
  let count = 0;
  for (const value of Object.values(dict)) {
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      count += countLocaleLeaves(value);
    } else {
      count += 1;
    }
  }
  return count;
}

function stripCommentsPreservingStrings(source) {
  let out = "";
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];

    if (ch === "/" && next === "/") {
      i += 2;
      while (i < source.length && source[i] !== "\n") {
        i += 1;
      }
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) {
        i += 1;
      }
      i += 2;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      out += ch;
      i += 1;
      while (i < source.length) {
        const inner = source[i];
        out += inner;
        if (inner === "\\" && i + 1 < source.length) {
          out += source[i + 1];
          i += 2;
          continue;
        }
        i += 1;
        if (inner === quote) {
          break;
        }
      }
      continue;
    }

    out += ch;
    i += 1;
  }
  return out;
}

test("locale JSON files contain zero undefined, null, or non-string leaf values", () => {
  const enRaw = fs.readFileSync(EN_PATH, "utf8");
  const zhRaw = fs.readFileSync(ZH_PATH, "utf8");
  const enDict = JSON.parse(enRaw);
  const zhDict = JSON.parse(zhRaw);

  const enInvalid = collectInvalidLocaleLeaves(enDict);
  const zhInvalid = collectInvalidLocaleLeaves(zhDict);

  assert.deepEqual(
    enInvalid,
    [],
    `Invalid leaves in en.json: ${JSON.stringify(enInvalid.slice(0, 10))}`,
  );
  assert.deepEqual(
    zhInvalid,
    [],
    `Invalid leaves in zh-Hans.json: ${JSON.stringify(zhInvalid.slice(0, 10))}`,
  );

  const enCount = countLocaleLeaves(enDict);
  const zhCount = countLocaleLeaves(zhDict);
  assert.ok(enCount > 0, "en.json should not be empty");
  assert.ok(zhCount > 0, "zh-Hans.json should not be empty");
  console.log(`i18n locale audit: en.json=${enCount} leaves, zh-Hans.json=${zhCount} leaves, invalid=0`);
});

test("every static t(\"...\") literal in src/ exists in en.json and reports zh-Hans fallbacks", () => {
  const enDict = readJson(EN_PATH);
  const zhDict = readJson(ZH_PATH);
  const srcFiles = walkSourceFiles(path.join(rootDir, "src"));

  const callPattern = /(?<![\w$.])t\(\s*(?:"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)')/g;
  const keyLocations = new Map();

  for (const filePath of srcFiles) {
    const raw = fs.readFileSync(filePath, "utf8");
    const sanitized = stripCommentsPreservingStrings(raw);
    const relPath = path.relative(rootDir, filePath);
    let match;
    while ((match = callPattern.exec(sanitized)) !== null) {
      const key = match[1] ?? match[2];
      if (!key) continue;
      if (!keyLocations.has(key)) {
        keyLocations.set(key, []);
      }
      keyLocations.get(key).push(relPath);
    }
  }

  const missingInEn = [];
  const zhFallbacks = [];

  for (const [key, files] of Array.from(keyLocations.entries()).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const enVal = getNestedValue(enDict, key);
    if (typeof enVal !== "string") {
      missingInEn.push({ key, files });
    }
    const zhVal = getNestedValue(zhDict, key);
    if (typeof zhVal !== "string") {
      zhFallbacks.push(key);
    }
  }

  console.log(
    `i18n key audit: ${keyLocations.size} static t() keys across ${srcFiles.length} src files; missingEn=${missingInEn.length}; zhHansFallbacks=${zhFallbacks.length}`,
  );
  if (zhFallbacks.length > 0) {
    console.log(`zh-Hans fallback keys: ${zhFallbacks.join(", ")}`);
  }

  assert.deepEqual(
    missingInEn,
    [],
    `Static t() keys missing from en.json: ${JSON.stringify(missingInEn, null, 2)}`,
  );
});
