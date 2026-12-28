import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BridgeProvider, createLocalBridgeProvider } from "../src/bridge/client";
import { I18nProvider } from "../src/i18n";
import { AppshotsModal } from "../src/screens/panel/AppshotsModal";
import { BrowserPane, classifyPreviewUrl } from "../src/screens/panel/BrowserPane";
import { RightPanel } from "../src/screens/panel/RightPanel";
import { TerminalPane } from "../src/screens/panel/TerminalPane";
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

describe("TerminalPane, BrowserPane & AppshotsModal SSR contracts", () => {
  it("re-exports classifyPreviewUrl from BrowserPane", () => {
    expect(classifyPreviewUrl("javascript:alert(1)").kind).toBe("blocked");
    expect(classifyPreviewUrl("local://preview/welcome").kind).toBe("local-demo");
    expect(classifyPreviewUrl("https://example.com").kind).toBe("external");
  });

  it("renders TerminalPane tabbed mock shell with workspace prompt and help hint", () => {
    const emptyHtml = renderWithProviders(<TerminalPane />);
    expect(emptyHtml).toContain("Terminal 1");
    expect(emptyHtml).toContain("/workspace");
    expect(emptyHtml).toContain("main");
    expect(emptyHtml).toContain("help");
    expect(emptyHtml).toContain("New terminal tab");

    const demoHtml = renderWithProviders(<TerminalPane />, { search: "?demo=1" });
    expect(demoHtml).toContain("/opencore-kripton");
    expect(demoHtml).toContain("feat/kripton-gui-port");
  });

  it("renders BrowserPane local-demo inside sandboxed iframe with allow-scripts only", () => {
    const html = renderWithProviders(<BrowserPane />, { search: "?demo=1" });

    expect(html).toContain("local://preview/welcome");
    expect(html).toContain('sandbox="allow-scripts"');
    expect(html).not.toContain("allow-same-origin");
    expect(html).toContain("srcDoc=");
    expect(html).toContain("Back");
    expect(html).toContain("Forward");
    expect(html).toContain("Reload");
    expect(html).toContain("http://localhost:5173");
  });

  it("renders BrowserPane external URL as mock preview card without iframe", () => {
    const html = renderWithProviders(
      <BrowserPane initialUrl="https://example.com" />,
    );

    expect(html).not.toContain("<iframe");
    expect(html).toContain("https://example.com");
    expect(html).toContain("Open in external browser");
    expect(html).toContain("external");
  });

  it("renders BrowserPane blocked URL as safety error without iframe or open button", () => {
    const html = renderWithProviders(
      <BrowserPane initialUrl="javascript:alert(1)" />,
    );

    expect(html).not.toContain("<iframe");
    expect(html).not.toContain("Open in external browser");
    expect(html).toContain("Blocked");
    expect(html).toContain("local://preview/welcome");
  });

  it("renders AppshotsModal empty when closed and permission cards when open", () => {
    const closedHtml = renderWithProviders(
      <AppshotsModal open={false} onClose={() => {}} />,
    );
    expect(closedHtml).toBe("");

    const openHtml = renderWithProviders(
      <AppshotsModal open={true} onClose={() => {}} />,
    );
    expect(openHtml).toContain("Appshots");
    expect(openHtml).toContain("OpenCore Kripton");
    expect(openHtml).toContain("Window capture");
    expect(openHtml).toContain("Screen Recording");
    expect(openHtml).toContain("Application text");
    expect(openHtml).toContain("Accessibility");
    expect(openHtml).toContain("Open System Settings");
    expect(openHtml).toContain("Check again");
    expect(openHtml).toContain("Capture preview");
    expect(openHtml).toContain("Required");
  });

  it("mounts TerminalPane and BrowserPane cleanly into RightPanel slots", () => {
    const termHtml = renderWithProviders(
      <RightPanel
        open={true}
        activeTab="terminal"
        expanded={false}
        onTabChange={() => {}}
        onToggleExpand={() => {}}
        onClose={() => {}}
        slots={{
          terminal: <TerminalPane />,
          browser: <BrowserPane />,
        }}
      />,
      { search: "?demo=1" },
    );
    expect(termHtml).toContain('data-tab="terminal"');
    expect(termHtml).toContain("Terminal 1");

    const browserHtml = renderWithProviders(
      <RightPanel
        open={true}
        activeTab="browser"
        expanded={false}
        onTabChange={() => {}}
        onToggleExpand={() => {}}
        onClose={() => {}}
        slots={{
          terminal: <TerminalPane />,
          browser: <BrowserPane />,
        }}
      />,
      { search: "?demo=1" },
    );
    expect(browserHtml).toContain('data-tab="browser"');
    expect(browserHtml).toContain('sandbox="allow-scripts"');
  });
});
