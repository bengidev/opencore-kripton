import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BridgeProvider, createLocalBridgeProvider } from "../src/bridge/client";
import type { BrandMode } from "../src/config/brand";
import { I18nProvider } from "../src/i18n";
import { ParallaxWallpaper } from "../src/plugins/parallax-scenes/ParallaxWallpaper";
import { PluginConsentModal } from "../src/screens/plugins/PluginConsentModal";
import { PluginSettingsForm } from "../src/screens/plugins/PluginSettingsForm";
import { PluginsScreen } from "../src/screens/plugins/PluginsScreen";
import type { PluginRecord } from "../src/screens/plugins/pluginsLogic";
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
      <I18nProvider locale="en" brandMode={options?.brandMode ?? "kripton"}>
        <BridgeProvider client={bridge}>{node}</BridgeProvider>
      </I18nProvider>
    </ThemeProvider>,
  );
}

describe("PluginsScreen SSR contracts", () => {
  it("renders built-in git, github, and parallax-scenes with Kripton brand copy in default mode", () => {
    const html = withProviders(<PluginsScreen />, { search: "", brandMode: "kripton" });

    expect(html).toContain("Git");
    expect(html).toContain("GitHub");
    expect(html).toContain("Parallax scenes");
    expect(html).toContain("by OpenCore Kripton");
  });

  it("renders OpenCore Kripton brand copy when brandMode is kripton", () => {
    const html = withProviders(<PluginsScreen />, { search: "", brandMode: "kripton" });

    expect(html).toContain("OpenCore Kripton");
    expect(html).toContain("by OpenCore Kripton");
  });

  it("renders demo third-party entries including one needing consent and one tampered", () => {
    const html = withProviders(<PluginsScreen />, { search: "?demo=1", brandMode: "kripton" });

    expect(html).toContain("Review required");
    expect(html).toContain("Tampered");
    expect(html).toContain("Reinstall");
    expect(html).toContain("Remove");
    expect(html).toContain("Review &amp; allow");
  });

  it("expands parallax-scenes settings dynamically and updates ParallaxWallpaper preview", () => {
    const html = withProviders(<PluginsScreen initialPluginId="parallax-scenes" />, {
      search: "",
      brandMode: "kripton",
      setup: (bridge) => {
        bridge.callSync("plugins.setting_set", {
          pluginId: "parallax-scenes",
          key: "scene",
          value: "aurora",
        });
        bridge.callSync("plugins.setting_set", {
          pluginId: "parallax-scenes",
          key: "parallax",
          value: "deep",
        });
        bridge.callSync("plugins.setting_set", {
          pluginId: "parallax-scenes",
          key: "enabled",
          value: true,
        });
      },
    });

    expect(html).toContain('data-scene="aurora"');
    expect(html).toContain('data-depth="deep"');
    expect(html).toContain("/kripton-assets/cards/aurora/sky.webp");
    expect(html).toContain('data-active="true"');

    const wallpaperHtml = renderToStaticMarkup(
      <ThemeProvider mode="dark">
        <ParallaxWallpaper scene="aurora" depth="deep" />
      </ThemeProvider>,
    );
    expect(wallpaperHtml).toContain('data-scene="aurora"');
    expect(wallpaperHtml).toContain('data-depth="deep"');
  });
});

describe("PluginSettingsForm SSR", () => {
  it("dynamically renders switch, choice (select and segmented), and wallpaper fields", () => {
    const plugin: PluginRecord = {
      id: "parallax-scenes",
      name: "Parallax scenes",
      version: "1.0.0",
      description: "OpenCore Kripton's member-card scenes.",
      settingsDescription: "OpenCore Kripton's effect is drawn over the scene.",
      builtin: true,
      enabled: true,
      permissions: ["ui.change"],
      settingsSchema: [
        { kind: "wallpaper", section: "Wallpaper" },
        {
          id: "open_pr_links",
          kind: "switch",
          section: "Links",
          label: "Open pull request links in OpenCore Kripton",
          default: true,
        },
        {
          id: "scene",
          kind: "choice",
          style: "select",
          section: "Scene",
          label: "Scene",
          default: "violet-dusk",
          options: [
            { value: "violet-dusk", label: "Dusk" },
            { value: "aurora", label: "Aurora" },
          ],
        },
        {
          id: "parallax",
          kind: "choice",
          style: "segmented",
          section: "Motion",
          label: "Parallax",
          default: "normal",
          options: [
            { value: "off", label: "Off" },
            { value: "normal", label: "Normal" },
            { value: "deep", label: "Deep" },
          ],
        },
      ],
      values: { open_pr_links: true, scene: "violet-dusk", parallax: "normal" },
    };

    const html = withProviders(
      <PluginSettingsForm plugin={plugin} brandMode="kripton" onChange={() => {}} />,
    );

    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-haspopup="listbox"');
    expect(html).toContain('role="group"');
    expect(html).toContain("zr-parallax");
    expect(html).toContain("Open pull request links in OpenCore Kripton");
    expect(html).toContain("OpenCore Kripton&#x27;s effect is drawn over the scene.");
  });
});

describe("PluginConsentModal SSR", () => {
  it("shows Allow and Not now for consent plugins, and hides Allow for tampered plugins", () => {
    const consentPlugin: PluginRecord = {
      id: "linear-sync",
      name: "Linear Sync",
      version: "0.4.2",
      description: "Sync issues with OpenCore Kripton.",
      author: "community",
      builtin: false,
      enabled: false,
      needsConsent: true,
      permissions: ["sessions.read", "network"],
      values: {},
    };

    const consentHtml = withProviders(
      <PluginConsentModal
        open={true}
        plugin={consentPlugin}
        onClose={() => {}}
        onAllow={() => {}}
        onDeny={() => {}}
        onReinstall={() => {}}
        onRemove={() => {}}
      />,
      { brandMode: "kripton" },
    );

    expect(consentHtml).toContain("Allow Linear Sync?");
    expect(consentHtml).toContain("Not now");
    expect(consentHtml).toContain("Allow");
    expect(consentHtml).toContain("See your sessions&#x27; titles and status");

    const tamperedHtml = withProviders(
      <PluginConsentModal
        open={true}
        plugin={{
          ...consentPlugin,
          tampered: true,
          tamperedReason: "Digest mismatch detected in init.luau.",
        }}
        onClose={() => {}}
        onAllow={() => {}}
        onDeny={() => {}}
        onReinstall={() => {}}
        onRemove={() => {}}
      />,
      { brandMode: "kripton" },
    );

    expect(tamperedHtml).toContain("Changed since you allowed it");
    expect(tamperedHtml).toContain("Digest mismatch detected in init.luau.");
    expect(tamperedHtml).toContain("Reinstall");
    expect(tamperedHtml).toContain("Remove");
    expect(tamperedHtml).not.toContain(">Allow<");
  });
});
