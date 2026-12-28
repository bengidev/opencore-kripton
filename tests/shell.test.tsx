import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { BridgeProvider } from "../src/bridge/client";
import { I18nProvider } from "../src/i18n";
import { AppShell, resolveSettingsToggleView } from "../src/shell/AppShell";
import { CommandPalette } from "../src/shell/CommandPalette";
import { ThemeProvider } from "../src/theme/ThemeProvider";

function renderWithProviders(node: React.ReactElement): string {
  return renderToStaticMarkup(
    <ThemeProvider mode="dark">
      <I18nProvider locale="en" brandMode="kripton">
        <BridgeProvider>{node}</BridgeProvider>
      </I18nProvider>
    </ThemeProvider>,
  );
}

afterEach(() => {
  if ("window" in globalThis) {
    delete (globalThis as { window?: unknown }).window;
  }
});

describe("src/shell SSR markup & runtime contracts", () => {
  it("renders overlay titlebar, simulated traffic lights outside Tauri, sidebar copy, and resizable bounds", () => {
    const html = renderWithProviders(
      <AppShell activeView="chat" onNavigate={() => {}}>
        <div>Chat workspace</div>
      </AppShell>,
    );

    expect(html).toContain("data-tauri-drag-region");
    expect(html).toContain("zr-titlebar__lights");
    expect(html).toContain("New chat");
    expect(html).toContain("Search");
    expect(html).toContain("Pull requests");
    expect(html).toContain("No sessions yet");
    expect(html).toContain("Activity");
    expect(html).toContain("Star on GitHub");
    expect(html).toContain("Local");
    expect(html).toContain("Chat workspace");
    expect(html).toContain('aria-valuemax="400"');
    expect(html).toContain('aria-valuenow="272"');
    expect(html).not.toContain("zr-titlebar__actions-island");
  });

  it("hides simulated traffic lights inside Tauri runtime and enables glass actions island with wallpaper", () => {
    (globalThis as { window?: Record<string, unknown> }).window = {
      __TAURI_INTERNALS__: {},
      innerWidth: 1240,
    };

    const html = renderWithProviders(
      <AppShell activeView="pulls" hasWallpaper={true} onNavigate={() => {}}>
        <div>Pulls workspace</div>
      </AppShell>,
    );

    expect(html).not.toContain("zr-titlebar__lights");
    expect(html).toContain("zr-titlebar__actions-island");
    expect(html).toContain('data-wallpaper="true"');
  });

  it("renders CommandPalette modal listbox when open and nothing when closed", () => {
    const closedHtml = renderWithProviders(
      <CommandPalette
        open={false}
        onClose={() => {}}
        sessions={[]}
        isMac={true}
        onNewChat={() => {}}
        onNavigate={() => {}}
        onSelectSession={() => {}}
        onToggleSidebar={() => {}}
        onToggleRightPanel={() => {}}
      />,
    );
    expect(closedHtml).toBe("");

    const openHtml = renderWithProviders(
      <CommandPalette
        open={true}
        onClose={() => {}}
        sessions={[]}
        isMac={true}
        onNewChat={() => {}}
        onNavigate={() => {}}
        onSelectSession={() => {}}
        onToggleSidebar={() => {}}
        onToggleRightPanel={() => {}}
      />,
    );
    expect(openHtml).toContain('role="dialog"');
    expect(openHtml).toContain('role="listbox"');
    expect(openHtml).toContain("New chat");
    expect(openHtml).toContain("Settings");
  });

  it("toggles settings open and back to the previous non-settings view with resolveSettingsToggleView", () => {
    expect(resolveSettingsToggleView("chat", "chat")).toBe("settings");
    expect(resolveSettingsToggleView("settings", "chat")).toBe("chat");
    expect(resolveSettingsToggleView("pulls", "chat")).toBe("settings");
    expect(resolveSettingsToggleView("settings", "pulls")).toBe("pulls");
    expect(resolveSettingsToggleView("settings", "settings")).toBe("chat");
  });
});
