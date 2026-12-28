import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const en = JSON.parse(
  fs.readFileSync(path.join(rootDir, "public/kripton-assets/locales/en.json"), "utf8"),
);
const zhHans = JSON.parse(
  fs.readFileSync(path.join(rootDir, "public/kripton-assets/locales/zh-Hans.json"), "utf8"),
);

const REQUIRED_SECTION_IDS = [
  "general",
  "engine",
  "prefs",
  "search",
  "appearance",
  "notifications",
  "files",
  "shortcuts",
  "appshots",
  "providers",
  "devices",
  "projects",
  "members",
  "about",
  "archived",
  "shell",
  "store",
  "cloud",
  "billing",
  "profile",
  "browser",
  "browser_history",
  "activity",
  "voice",
  "mcp",
];

test("SETTINGS_SECTION_META includes all 25 required IDs with unique IDs, valid groups, and real UI icons", async () => {
  const { SETTINGS_GROUPS, SETTINGS_SECTION_META } = await import(
    "../src/screens/settings/settingsFilter.ts"
  );

  const ids = SETTINGS_SECTION_META.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, "section IDs must be unique");

  for (const requiredId of REQUIRED_SECTION_IDS) {
    assert.ok(ids.includes(requiredId), `missing required settings section id: ${requiredId}`);
  }
  assert.ok(ids.includes("wallpaper"), "wallpaper section should be registered");

  const groupIds = new Set(SETTINGS_GROUPS.map((g) => g.id));
  for (const section of SETTINGS_SECTION_META) {
    assert.ok(groupIds.has(section.group), `invalid group '${section.group}' for '${section.id}'`);
    assert.ok(section.titleKey.length > 0, `empty titleKey for '${section.id}'`);
    const iconFile = path.join(rootDir, "public/kripton-assets/icons/ui", `${section.icon}.svg`);
    assert.equal(
      fs.existsSync(iconFile),
      true,
      `missing UI icon '${section.icon}.svg' for section '${section.id}'`,
    );
  }
});

test("filterSettingsSections returns all on empty query and [] on no match", async () => {
  const { SETTINGS_SECTION_META, filterSettingsSections } = await import(
    "../src/screens/settings/settingsFilter.ts"
  );
  const { createTranslator } = await import("../src/i18n/core.ts");
  const t = createTranslator("en", { en, "zh-Hans": zhHans }, "kripton");

  assert.equal(
    filterSettingsSections(SETTINGS_SECTION_META, "", t).length,
    SETTINGS_SECTION_META.length,
  );
  assert.equal(
    filterSettingsSections(SETTINGS_SECTION_META, "   ", t).length,
    SETTINGS_SECTION_META.length,
  );
  assert.deepEqual(filterSettingsSections(SETTINGS_SECTION_META, "zzz_no_match_zzz", t), []);
});

test("filterSettingsSections handles regex metacharacters literally without throwing", async () => {
  const { SETTINGS_SECTION_META, filterSettingsSections } = await import(
    "../src/screens/settings/settingsFilter.ts"
  );

  const customSections = [
    {
      id: "literal-test",
      group: "general",
      icon: "settings",
      titleKey: "custom.title",
      termsKey: "custom.terms",
    },
    ...SETTINGS_SECTION_META,
  ];
  const mockT = (k) => {
    if (k === "custom.title") return "Literal [abc( * + ? \\";
    if (k === "custom.terms") return "parakeet agent";
    return k;
  };

  for (const metachar of ["[abc(", "*", "(", "+", "?", "\\", "a.b", "[a-z]"]) {
    assert.doesNotThrow(() => {
      filterSettingsSections(customSections, metachar, mockT);
    });
  }

  assert.deepEqual(
    filterSettingsSections(customSections, "[abc(", mockT).map((s) => s.id),
    ["literal-test"],
  );
  assert.deepEqual(
    filterSettingsSections(customSections, "*", mockT).map((s) => s.id),
    ["literal-test"],
  );
  assert.deepEqual(
    filterSettingsSections(SETTINGS_SECTION_META, "[abc(", mockT),
    [],
  );
});

test("filterSettingsSections matches locale terms keywords case-insensitively in en and zh-Hans", async () => {
  const { SETTINGS_SECTION_META, filterSettingsSections } = await import(
    "../src/screens/settings/settingsFilter.ts"
  );
  const { createTranslator } = await import("../src/i18n/core.ts");
  const tEn = createTranslator("en", { en, "zh-Hans": zhHans }, "kripton");
  const tZh = createTranslator("zh-Hans", { en, "zh-Hans": zhHans }, "kripton");

  const voiceHits = filterSettingsSections(SETTINGS_SECTION_META, "PARAKEET", tEn).map((s) => s.id);
  assert.ok(voiceHits.includes("voice"), "expected 'PARAKEET' to match 'voice'");

  const mcpHits = filterSettingsSections(SETTINGS_SECTION_META, "OAUTH", tEn).map((s) => s.id);
  assert.ok(mcpHits.includes("mcp"), "expected 'OAUTH' to match 'mcp'");

  const filesHits = filterSettingsSections(SETTINGS_SECTION_META, "Autosave", tEn).map((s) => s.id);
  assert.ok(filesHits.includes("files"), "expected 'Autosave' to match 'files'");

  const zhHits = filterSettingsSections(SETTINGS_SECTION_META, "外观", tZh).map((s) => s.id);
  assert.ok(zhHits.includes("appearance"), "expected '外观' to match 'appearance' in zh-Hans");
});

test("settings.css uses zero raw hex colors and honors prefers-reduced-motion", () => {
  const cssPath = path.join(rootDir, "src/screens/settings/settings.css");
  const css = fs.readFileSync(cssPath, "utf8");
  const hexMatches = css.match(/#[0-9a-fA-F]{3,8}\b/g);
  assert.equal(hexMatches, null, `Expected zero raw hex colors in settings.css, found: ${hexMatches}`);
  assert.ok(
    /@media\s*\(prefers-reduced-motion:\s*reduce\)/.test(css),
    "settings.css must honor prefers-reduced-motion: reduce",
  );
});
