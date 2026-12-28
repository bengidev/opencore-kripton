import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BridgeProvider, createLocalBridgeProvider } from "../src/bridge/client";
import type { BrandMode } from "../src/config/brand";
import { I18nProvider } from "../src/i18n";
import { TemplatesScreen } from "../src/screens/templates/TemplatesScreen";
import { ThemesScreen } from "../src/screens/themes/ThemesScreen";
import { ThemeProvider } from "../src/theme/ThemeProvider";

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

function withProviders(
  node: React.ReactElement,
  options?: {
    search?: string;
    brandMode?: BrandMode;
    mode?: "dark" | "light";
    setup?: (bridge: ReturnType<typeof createLocalBridgeProvider>) => void;
  },
): string {
  const bridge = createLocalBridgeProvider({
    storage: createMemoryStorage(),
    search: options?.search ?? "",
  });
  options?.setup?.(bridge);

  return renderToStaticMarkup(
    <ThemeProvider mode={options?.mode ?? "dark"} windowMode="frosted" accent="default">
      <I18nProvider locale="en" brandMode={options?.brandMode ?? "kripton"}>
        <BridgeProvider client={bridge}>{node}</BridgeProvider>
      </I18nProvider>
    </ThemeProvider>,
  );
}

describe("TemplatesScreen SSR contracts", () => {
  it("renders empty state and primary actions when no templates exist", () => {
    const html = withProviders(<TemplatesScreen />, { search: "", brandMode: "kripton" });

    expect(html).toContain("Templates");
    expect(html).toContain("No templates yet");
    expect(html).toContain("New template");
    expect(html).toContain("Import JSON");
  });

  it("renders seeded demo templates with use, duplicate, export, and delete controls", () => {
    const html = withProviders(<TemplatesScreen />, { search: "?demo=1", brandMode: "kripton" });

    expect(html).toContain("PR Code Review");
    expect(html).toContain("Engineering");
    expect(html).toContain("Duplicate");
    expect(html).toContain("Export");
    expect(html).toContain("Delete");
  });

  it("opens create template dialog when initialCreateOpen is true", () => {
    const html = withProviders(<TemplatesScreen initialCreateOpen={true} />, {
      search: "",
      brandMode: "kripton",
    });

    expect(html).toContain('role="dialog"');
    expect(html).toContain("Create template");
  });
});

describe("ThemesScreen SSR contracts", () => {
  it("renders built-in dark and light themes and import action", () => {
    const html = withProviders(<ThemesScreen />, { search: "", brandMode: "kripton" });

    expect(html).toContain("Themes");
    expect(html).toContain("Dark");
    expect(html).toContain("Light");
    expect(html).toContain("Built-in");
    expect(html).toContain("Import VS Code theme");
  });

  it("renders custom imported theme with rename and remove actions and live preview CSS vars", () => {
    const html = withProviders(<ThemesScreen />, {
      search: "",
      brandMode: "kripton",
      setup: (bridge) => {
        const imported = bridge.callSync<{ id: string }>("themes.import", {
          name: "Nordic Slate",
          appearance: "dark",
          cssVars: {
            "--kripton-window": "#1e222a",
            "--text-primary": "#d8dee9",
            "--accent": "#88c0d0",
            "--kripton-syntax-keyword": "#81a1c1",
          },
        });
        bridge.callSync("themes.choose", { id: imported.id });
      },
    });

    expect(html).toContain("Nordic Slate");
    expect(html).toContain("Custom");
    expect(html).toContain("Active");
    expect(html).toContain("Rename");
    expect(html).toContain("Remove");
    expect(html).toContain("--kripton-window:#1e222a");
    expect(html).toContain("--kripton-syntax-keyword:#81a1c1");
  });

  it("follows ThemeProvider resolvedTheme when no explicit themes.active is stored", () => {
    const html = withProviders(<ThemesScreen />, {
      search: "?demo=1",
      mode: "light",
      brandMode: "kripton",
    });

    expect(html).toContain('data-active-theme-id="kripton-light"');
    expect(html).toContain('data-theme="light"');
  });

  it("opens VS Code JSON import dialog when initialImportOpen is true", () => {
    const html = withProviders(<ThemesScreen initialImportOpen={true} />, {
      search: "",
      brandMode: "kripton",
    });

    expect(html).toContain('role="dialog"');
    expect(html).toContain("Import VS Code theme JSON");
  });
});
