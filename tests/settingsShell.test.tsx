import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BridgeProvider, createLocalBridgeProvider } from "../src/bridge/client";
import type { BrandMode } from "../src/config/brand";
import { I18nProvider, type LocaleCode } from "../src/i18n";
import { PARALLAX_SCENES } from "../src/plugins/parallax-scenes/scenes";
import { SettingsShell } from "../src/screens/settings/SettingsShell";
import { SigningKeysSubView } from "../src/screens/settings/sections/WorkspaceCrudSections";
import {
  SETTINGS_SECTIONS,
  filterSettingsSections,
} from "../src/screens/settings/registry";
import { ACCENT_PRESETS, ThemeProvider } from "../src/theme/ThemeProvider";

const REQUIRED_IDS = [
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

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

function renderSettings(
  initialSection?: string,
  options?: {
    locale?: LocaleCode;
    brandMode?: BrandMode;
    search?: string;
    setup?: (bridge: ReturnType<typeof createLocalBridgeProvider>) => void;
  },
): string {
  const bridge = createLocalBridgeProvider({
    storage: createMemoryStorage(),
    search: options?.search ?? "",
  });
  options?.setup?.(bridge);

  return renderToStaticMarkup(
    <ThemeProvider mode="dark" windowMode="frosted" accent="default">
      <I18nProvider locale={options?.locale ?? "en"} brandMode={options?.brandMode ?? "kripton"}>
        <BridgeProvider client={bridge}>
          <SettingsShell initialSection={initialSection} onClose={() => {}} />
        </BridgeProvider>
      </I18nProvider>
    </ThemeProvider>,
  );
}

describe("SETTINGS_SECTIONS registry", () => {
  it("exports all 25 required IDs plus wallpaper with React components and re-exports filterSettingsSections", () => {
    const ids = SETTINGS_SECTIONS.map((s) => s.id);
    for (const id of REQUIRED_IDS) {
      expect(ids).toContain(id);
    }
    expect(ids).toContain("wallpaper");
    for (const section of SETTINGS_SECTIONS) {
      expect(typeof section.Component).toBe("function");
    }

    const filtered = filterSettingsSections(SETTINGS_SECTIONS, "[abc(", (k) => k);
    expect(filtered).toEqual([]);
  });
});

describe("SettingsShell SSR contracts", () => {
  it("renders grouped navigation, search input, and all 10 General controls by default", () => {
    const html = renderSettings();

    expect(html).toContain("Search settings");
    expect(html).toContain("General");
    expect(html).toContain("Appearance");
    expect(html).toContain("Workspace");
    expect(html).toContain("Agents &amp; Tools");
    expect(html).toContain("Account &amp; Cloud");
    expect(html).toContain("System");

    // 10 GeneralSection fields
    expect(html).toContain("Language");
    expect(html).toContain("Send messages with");
    expect(html).toContain("Compact mode");
    expect(html).toContain("Stop agent with Escape");
    expect(html).toContain("Close the panel with its last tab");
    expect(html).toContain("Hide email addresses");
    expect(html).toContain("Keep chats on this device");
    expect(html).toContain("Send crash and error reports");
    expect(html).toContain("Credit OpenCore Kripton in commits");
    expect(html).toContain("Keep OpenCore Kripton running after you quit");
  });

  it("inherits locale and brandMode from the outer I18nProvider without shadowing by stored kripton.language", () => {
    const zhHtml = renderSettings("general", {
      locale: "zh-Hans",
    });

    expect(zhHtml).toContain("搜索设置");
    expect(zhHtml).toContain("通用");
    expect(zhHtml).toContain("外观");
    expect(zhHtml).toContain("简体中文");

    const enOverrideHtml = renderSettings("general", {
      locale: "en",
      setup: (bridge) => {
        bridge.setShared("kripton.language", "zh-Hans");
        bridge.setShared("kripton.locale.en", false);
      },
    });
    expect(enOverrideHtml).toContain("Search settings");
    expect(enOverrideHtml).toContain("Language");
    expect(enOverrideHtml).toContain("English");
    expect(enOverrideHtml).not.toContain("搜索设置");

    const kriptonAboutHtml = renderSettings("about", {
      locale: "zh-Hans",
      brandMode: "kripton",
    });
    expect(kriptonAboutHtml).toContain("OpenCore Kripton");
  });

  it("renders AppearanceSection with System/Light/Dark, Frosted/Opaque, 8 accents, and wallpaper shortcut", () => {
    const html = renderSettings("appearance");

    expect(html).toContain("System");
    expect(html).toContain("Light");
    expect(html).toContain("Dark");
    expect(html).toContain("Frosted");
    expect(html).toContain("Opaque");
    expect(html).toContain("Accent color");
    expect(html).toContain("Wallpaper");

    for (const preset of ACCENT_PRESETS) {
      expect(html).toContain(`data-accent-id="${preset.id}"`);
    }
  });

  it("renders WallpaperSection with 14 scenes, shuffle, and 4 parallax depth options", () => {
    const html = renderSettings("wallpaper");

    expect(html).toContain("Shuffle");
    for (const scene of PARALLAX_SCENES) {
      expect(html).toContain(`data-scene-id="${scene.id}"`);
    }
    expect(html).toContain("Off");
    expect(html).toContain("Subtle");
    expect(html).toContain("Normal");
    expect(html).toContain("Deep");
  });

  it("renders core preference sections including About local workspace actions", () => {
    expect(renderSettings("notifications")).toContain("Desktop notifications");
    expect(renderSettings("files")).toContain("Autosave delay");
    expect(renderSettings("shortcuts")).toContain("Restore defaults");
    expect(renderSettings("voice")).toContain("Dictation");
    expect(renderSettings("prefs")).toContain("Open links in");
    expect(renderSettings("engine")).toContain("Restart engine");

    const aboutHtml = renderSettings("about", { brandMode: "kripton" });
    expect(aboutHtml).toContain("OpenCore Kripton");
    expect(aboutHtml).toContain("Reset onboarding");
    expect(aboutHtml).toContain("Seed demo workspace");
    expect(aboutHtml).toContain("Clear local data");
    expect(aboutHtml).toContain("Copy version info");
  });

  it("renders all 26 registered Settings sections cleanly in both empty and ?demo=1 modes without placeholders", () => {
    for (const section of SETTINGS_SECTIONS) {
      const emptyHtml = renderSettings(section.id, { search: "" });
      expect(emptyHtml).toContain(`data-section="${section.id}"`);
      expect(emptyHtml).not.toContain("Milestone 3 Task 2");
      expect(emptyHtml).not.toContain(section.titleKey);

      const demoHtml = renderSettings(section.id, { search: "?demo=1" });
      expect(demoHtml).toContain(`data-section="${section.id}"`);
      expect(demoHtml).not.toContain("Milestone 3 Task 2");
      expect(demoHtml).not.toContain(section.titleKey);
    }

    // Spot-check realistic ?demo=1 records vs clean empty states
    expect(renderSettings("providers", { search: "" })).toContain("No agents configured");
    expect(renderSettings("providers", { search: "?demo=1" })).toContain("Kripton Local");

    expect(renderSettings("mcp", { search: "" })).toContain("No MCP servers yet");
    expect(renderSettings("mcp", { search: "?demo=1" })).toContain("Linear");

    expect(renderSettings("projects", { search: "" })).toContain("No projects yet");
    expect(renderSettings("projects", { search: "?demo=1" })).toContain("opencore-kripton");

    expect(renderSettings("devices", { search: "?demo=1" })).toContain("Mac Studio");
    expect(renderSettings("members", { search: "" })).toContain("No team members");
    expect(renderSettings("members", { search: "?demo=1" })).toContain("Maya Lin");
    expect(renderSettings("archived", { search: "" })).toContain("Nothing archived");
    expect(renderSettings("archived", { search: "?demo=1" })).toContain("Audit legacy CSS variables");

    expect(renderSettings("profile", { search: "" })).toContain("Local sign-in");
    expect(renderSettings("profile", { search: "?demo=1" })).toContain("Ben G");

    expect(renderSettings("cloud", { search: "" })).toContain("No cloud usage recorded");
    expect(renderSettings("cloud", { search: "?demo=1" })).toContain("zr-cloud-chart");

    expect(renderSettings("billing", { search: "" })).toContain("No active cloud plan");
    expect(renderSettings("billing", { search: "?demo=1" })).toContain("420 / 1,000");

    // Verify SigningKeysSubView renders cleanly in empty and demo states
    const emptyKeysBridge = createLocalBridgeProvider({
      storage: createMemoryStorage(),
      search: "",
    });
    const emptyKeysHtml = renderToStaticMarkup(
      <ThemeProvider mode="dark" windowMode="frosted" accent="default">
        <I18nProvider locale="en" brandMode="kripton">
          <BridgeProvider client={emptyKeysBridge}>
            <SigningKeysSubView onBack={() => {}} />
          </BridgeProvider>
        </I18nProvider>
      </ThemeProvider>,
    );
    expect(emptyKeysHtml).toContain("No signing keys yet");

    const demoKeysBridge = createLocalBridgeProvider({
      storage: createMemoryStorage(),
      search: "?demo=1",
    });
    const demoKeysHtml = renderToStaticMarkup(
      <ThemeProvider mode="dark" windowMode="frosted" accent="default">
        <I18nProvider locale="en" brandMode="kripton">
          <BridgeProvider client={demoKeysBridge}>
            <SigningKeysSubView onBack={() => {}} />
          </BridgeProvider>
        </I18nProvider>
      </ThemeProvider>,
    );
    expect(demoKeysHtml).toContain("MacBook Pro (2026)");
    expect(demoKeysHtml).toContain("Revoked");
  });

  it("renders all 10 texture presets in Appearance and matches searches for texture names", () => {
    const appearanceHtml = renderSettings("appearance");
    const expectedLabels = [
      "Clean",
      "Grain",
      "Dither",
      "Halftone",
      "Smoke",
      "Ribbed Glass",
      "Silk",
      "Pixel",
      "Liquid Metal",
      "Thread",
    ];
    for (const label of expectedLabels) {
      expect(appearanceHtml).toContain(label);
    }
    expect(appearanceHtml).toContain("Rebuilds the artwork with a dithered color palette.");
    expect(appearanceHtml).toContain("zr-texture-pixel-mosaic");
    expect(appearanceHtml).not.toContain("<feTile");

    for (const term of ["dither", "halftone", "ribbed", "liquid", "thread"]) {
      const matched = filterSettingsSections(SETTINGS_SECTIONS, term, (key) =>
        key === "settings.appearance.effect.terms"
          ? "background effect dither ascii halftone scanlines"
          : key,
      );
      expect(matched.map((s) => s.id)).toContain("appearance");
    }
  });
});
