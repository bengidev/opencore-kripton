import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BridgeProvider, createLocalBridgeProvider } from "../src/bridge/client";
import type { DiffLine, GitCommit } from "../src/bridge/types";
import { I18nProvider } from "../src/i18n";
import { DiffViewer } from "../src/plugins/git/DiffViewer";
import { GitPane } from "../src/plugins/git/GitPane";
import { HistoryGraph } from "../src/plugins/git/HistoryGraph";
import { RightPanel } from "../src/screens/panel/RightPanel";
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

const SAMPLE_DIFF_LINES: DiffLine[] = [
  { kind: "context", oldLine: 1, newLine: 1, text: 'import React from "react";' },
  { kind: "del", oldLine: 2, text: "export function App() { return <main>Old</main>; }" },
  { kind: "add", newLine: 2, text: "export function App() { return <main>New</main>; }" },
  { kind: "context", oldLine: 3, newLine: 3, text: "export default App;" },
];

describe("Git Plugin UI (DiffViewer, HistoryGraph, GitPane)", () => {
  it('DiffViewer renders empty state "No changes" when lines = [] without crashing', () => {
    const inlineHtml = renderWithProviders(
      <DiffViewer path="src/App.tsx" lines={[]} mode="inline" onModeChange={() => {}} />,
    );
    expect(inlineHtml).toContain("No changes");
    expect(inlineHtml).toContain("src/App.tsx");

    const splitHtml = renderWithProviders(
      <DiffViewer path="" lines={[]} mode="split" onModeChange={() => {}} />,
    );
    expect(splitHtml).toContain("No changes");
  });

  it('DiffViewer renders + and - markers with kripton.syntax.inserted/deleted classes in both "inline" and "split" modes', () => {
    const inlineHtml = renderWithProviders(
      <DiffViewer
        path="src/App.tsx"
        lines={SAMPLE_DIFF_LINES}
        mode="inline"
        onModeChange={() => {}}
      />,
    );
    expect(inlineHtml).toContain('data-diff-mode="inline"');
    expect(inlineHtml).toContain("kripton-syntax-inserted");
    expect(inlineHtml).toContain("kripton-syntax-deleted");
    expect(inlineHtml).toContain(">+<");
    expect(inlineHtml).toContain(">-<");
    expect(inlineHtml).toContain("Inline");
    expect(inlineHtml).toContain("Split");

    const splitHtml = renderWithProviders(
      <DiffViewer
        path="src/App.tsx"
        lines={SAMPLE_DIFF_LINES}
        mode="split"
        onModeChange={() => {}}
      />,
    );
    expect(splitHtml).toContain('data-diff-mode="split"');
    expect(splitHtml).toContain("kripton-syntax-inserted");
    expect(splitHtml).toContain("kripton-syntax-deleted");
    expect(splitHtml).toContain(">+<");
    expect(splitHtml).toContain(">-<");
  });

  it("HistoryGraph handles 0 commits cleanly and renders commit graph when populated", () => {
    const emptyHtml = renderWithProviders(<HistoryGraph commits={[]} />);
    expect(emptyHtml).toContain("No commits yet");

    const commits: GitCommit[] = [
      {
        hash: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
        shortHash: "aaaaaaa",
        message: "feat(git): add diff viewer",
        author: "beng",
        date: "2026-12-28",
        parents: ["bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"],
        filesChanged: ["src/plugins/git/DiffViewer.tsx"],
      },
      {
        hash: "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
        shortHash: "bbbbbbb",
        message: "chore: initial commit",
        author: "beng",
        date: "2026-12-28",
        parents: [],
        filesChanged: ["README.md"],
      },
    ];

    const populatedHtml = renderWithProviders(<HistoryGraph commits={commits} />);
    expect(populatedHtml).toContain("aaaaaaa");
    expect(populatedHtml).toContain("feat(git): add diff viewer");
    expect(populatedHtml).toContain("bbbbbbb");
    expect(populatedHtml).toContain("<svg");
  });

  it("GitPane renders clean empty workspace state without demo data", () => {
    const html = renderWithProviders(<GitPane />);
    expect(html).toContain("main");
    expect(html).toContain("Changes");
    expect(html).toContain("History");
    expect(html).toContain("Working tree clean");
    expect(html).toContain("No changes");
    expect(html).toContain("disabled");
  });

  it("GitPane renders staged and unstaged groups, action buttons, commit box, branch selector, and diff in ?demo=1", () => {
    const html = renderWithProviders(<GitPane />, { search: "?demo=1" });

    expect(html).toContain("feat/kripton-gui-port");
    expect(html).toContain("Changes");
    expect(html).toContain("History");
    expect(html).toContain("Staged changes");
    expect(html).toContain("Unstaged changes");
    expect(html).toContain("src/config/brand.ts");
    expect(html).toContain("src/App.tsx");
    expect(html).toContain("Unstage src/config/brand.ts");
    expect(html).toContain("Stage src/App.tsx");
    expect(html).toContain("Discard src/App.tsx");
    expect(html).toContain('placeholder="Commit message..."');
    expect(html).toContain("Commit");
    expect(html).toContain("kripton-syntax-inserted");
  });

  it("GitPane renders History sub-tab when initialSubTab is history", () => {
    const html = renderWithProviders(<GitPane initialSubTab="history" />, {
      search: "?demo=1",
    });
    expect(html).toContain("dee5310");
    expect(html).toContain("671cd81");
    expect(html).toContain("6289f84");
  });

  it("RightPanel mounts GitPane cleanly into the git slot", () => {
    const html = renderWithProviders(
      <RightPanel
        open={true}
        activeTab="git"
        expanded={false}
        onTabChange={() => {}}
        onToggleExpand={() => {}}
        onClose={() => {}}
        slots={{ git: <GitPane /> }}
      />,
      { search: "?demo=1" },
    );

    expect(html).toContain('data-tab="git"');
    expect(html).toContain("Staged changes");
    expect(html).toContain("feat/kripton-gui-port");
  });
});
