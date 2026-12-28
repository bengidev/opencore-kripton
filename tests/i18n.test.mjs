import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

const enDict = JSON.parse(
  fs.readFileSync(path.join(rootDir, "public/kripton-assets/locales/en.json"), "utf8"),
);
const zhDict = JSON.parse(
  fs.readFileSync(path.join(rootDir, "public/kripton-assets/locales/zh-Hans.json"), "utf8"),
);

test("brand config returns OpenCore Kripton metadata", async () => {
  const { DEFAULT_BRAND_MODE, getBrand } = await import("../src/config/brand.ts");

  assert.equal(DEFAULT_BRAND_MODE, "kripton");

  const kripton = getBrand();
  assert.equal(kripton.appName, "OpenCore Kripton");
  assert.equal(kripton.shortName, "Kripton");
  assert.ok(kripton.tagline.length > 0);
  assert.ok(kripton.repoUrl.length > 0);
  assert.equal(kripton.copyright, "© 2026 OpenCore Kripton");
  assert.equal(kripton.version, "0.1.0");
});

test("createTranslator resolves nested dot-keys and interpolates params", async () => {
  const { createTranslator } = await import("../src/i18n/core.ts");

  const tEn = createTranslator("en", { en: enDict, "zh-Hans": zhDict }, "kripton");
  assert.equal(tEn("settings.about.title"), "About & updates");
  assert.equal(tEn("ds.status.working"), "Working");
  assert.equal(tEn("time.short.seconds", { n: 5 }), "5s");
  assert.equal(tEn("time.short.hours_minutes", { h: 2, m: 14 }), "2h 14m");
  assert.equal(tEn("time.ago.minutes", { n: 1 }), "1 minute ago");
  assert.equal(tEn("time.ago.minutes", { n: 5 }), "5 minutes ago");
  assert.equal(tEn("ds.file_tree.reveal", { platform: "linux" }), "Reveal in File Manager");
  assert.equal(tEn("ds.file_tree.reveal", { platform: "macos" }), "Reveal in Finder");

  const tZh = createTranslator("zh-Hans", { en: enDict, "zh-Hans": zhDict }, "kripton");
  assert.equal(tZh("ds.status.working"), "运行中");
  assert.equal(tZh("time.short.seconds", { n: 8 }), "8秒");
  assert.equal(tZh("ds.file_tree.copied", { n: 1 }), "已拷贝路径");
  assert.equal(tZh("ds.file_tree.copied", { n: 3 }), "已拷贝 3 个路径");
});

test("createTranslator falls back from zh-Hans to en and returns key path when missing", async () => {
  const { createTranslator } = await import("../src/i18n/core.ts");

  const dicts = {
    en: {
      section: {
        shared: "English Shared",
        only_en: "Only in English: {name}",
      },
    },
    "zh-Hans": {
      section: {
        shared: "中文共享",
      },
    },
  };

  const tZh = createTranslator("zh-Hans", dicts, "kripton");
  assert.equal(tZh("section.shared"), "中文共享");
  assert.equal(tZh("section.only_en", { name: "ok" }), "Only in English: ok");
  assert.equal(tZh("missing.nested.key"), "missing.nested.key");
  assert.equal(tZh("section.shared.too_deep"), "section.shared.too_deep");
});

test("bundled locale strings use OpenCore Kripton branding consistently", async () => {
  const { createTranslator } = await import("../src/i18n/core.ts");

  const tEn = createTranslator("en", { en: enDict, "zh-Hans": zhDict }, "kripton");
  assert.equal(
    tEn("ds.provider_card.key_offline"),
    "OpenCore Kripton's engine isn't answering — try again in a moment.",
  );
  assert.equal(tEn("ds.working.words.kriptoning"), "Kriptoning");
});
