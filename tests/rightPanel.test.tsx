import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { BridgeProvider, createLocalBridgeProvider } from "../src/bridge/client";
import { I18nProvider } from "../src/i18n";
import { FilesPane } from "../src/screens/panel/FilesPane";
import { RightPanel, type PanelTabId } from "../src/screens/panel/RightPanel";
import { AppShell } from "../src/shell/AppShell";
import { ThemeProvider } from "../src/theme/ThemeProvider";

function renderWithProviders(
  node: React.ReactElement,
  options?: { search?: string },
): string {
  const client = createLocalBridgeProvider({
    storage: undefined,
    search: options?.search ?? "",
  });
  return renderToStaticMarkup(
    <ThemeProvider mode="dark">
      <I18nProvider locale="en" brandMode="kripton">
        <BridgeProvider client={client}>{node}</BridgeProvider>
      </I18nProvider>
    </ThemeProvider>,
  );
}

afterEach(() => {
  if ("window" in globalThis) {
    delete (globalThis as { window?: unknown }).window;
  }
});

describe("RightPanel & FilesPane SSR contracts", () => {
  it("returns empty markup when closed", () => {
    const html = renderWithProviders(
      <RightPanel
        open={false}
        activeTab="files"
        expanded={false}
        onTabChange={() => {}}
        onToggleExpand={() => {}}
        onClose={() => {}}
      />,
    );
    expect(html).toBe("");
  });

  it("renders all five tabs and switches cleanly between slots and default placeholders", () => {
    const tabs: PanelTabId[] = ["files", "git", "pr", "terminal", "browser"];

    for (const tab of tabs) {
      const html = renderWithProviders(
        <RightPanel
          open={true}
          activeTab={tab}
          expanded={false}
          selectedPrId="42"
          onTabChange={() => {}}
          onToggleExpand={() => {}}
          onClose={() => {}}
        />,
      );

      expect(html).toContain(`data-tab="${tab}"`);
      expect(html).toContain('role="tablist"');
      expect(html).toContain("Files");
      expect(html).toContain("Git");
      expect(html).toContain("PR");
      expect(html).toContain("Terminal");
      expect(html).toContain("Browser");
      expect(html).toContain('role="tabpanel"');
    }

    const slotHtml = renderWithProviders(
      <RightPanel
        open={true}
        activeTab="git"
        expanded={true}
        narrowTakeover={true}
        selectedPrId="42"
        onTabChange={() => {}}
        onToggleExpand={() => {}}
        onClose={() => {}}
        slots={{
          git: <div>Mounted Git Slot</div>,
        }}
      />,
    );

    expect(slotHtml).toContain("Mounted Git Slot");
    expect(slotHtml).toContain('data-expanded="true"');
    expect(slotHtml).toContain('data-takeover="true"');
    expect(slotHtml).toContain('data-selected-pr="42"');
  });

  it("renders FilesPane empty state without demo data", () => {
    const html = renderWithProviders(<FilesPane />);
    expect(html).toContain("No files in workspace");
    expect(html).toContain("New file");
    expect(html).toContain("?demo=1");
  });

  it("renders FilesPane populated ?demo=1 tree, file-type SVG icons, syntax viewer, and Read/Edit toggle", () => {
    const html = renderWithProviders(
      <FilesPane
        initialSelectedPath="src/shell/fitPolicy.ts"
        onOpenDiff={() => {}}
      />,
      { search: "?demo=1" },
    );

    expect(html).toContain("fitPolicy.ts");
    expect(html).toContain("App.tsx");
    expect(html).toContain("package.json");
    expect(html).toContain("README.md");
    expect(html).toContain("/kripton-assets/icons/files/dark/files/ts.svg");
    expect(html).toContain("/kripton-assets/icons/files/dark/files/react-ts.svg");
    expect(html).toContain("/kripton-assets/icons/files/dark/files/markdown.svg");
    expect(html).toContain("zr-tok--keyword");
    expect(html).toContain("zr-tok--number");
    expect(html).toContain("Read");
    expect(html).toContain("Edit");
    expect(html).toContain("Diff");
  });

  it("mounts RightPanel in AppShell and enters narrow takeover at viewport 600 when expanded", () => {
    (globalThis as { window?: Record<string, unknown> }).window = {
      innerWidth: 600,
    };

    const html = renderWithProviders(
      <AppShell
        activeView="chat"
        onNavigate={() => {}}
        rightPanelOpen={true}
        rightPanelExpanded={true}
        rightPanel={
          <RightPanel
            open={true}
            activeTab="files"
            expanded={true}
            onTabChange={() => {}}
            onToggleExpand={() => {}}
            onClose={() => {}}
          />
        }
      >
        <div>Chat content</div>
      </AppShell>,
      { search: "?demo=1" },
    );

    expect(html).toContain('data-right-open="true"');
    expect(html).toContain('data-sidebar-open="false"');
    expect(html).toContain('data-takeover="true"');
    expect(html).toContain('data-expanded="true"');
    expect(html).toContain("zr-right-panel");
    // Ensure .zr-right-panel itself receives data-takeover="true" via AppShell context
    expect(html).toMatch(/<section[^>]*class="zr-right-panel"[^>]*data-takeover="true"/);
  });
});
