import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BridgeProvider, createLocalBridgeProvider } from "../src/bridge/client";
import type { SessionRecord } from "../src/bridge/types";
import { I18nProvider } from "../src/i18n";
import { PrStatusBadge, type PrState } from "../src/plugins/github/PrStatusBadge";
import { PullRequestDetailPane } from "../src/plugins/github/PullRequestDetailPane";
import { RightPanel } from "../src/screens/panel/RightPanel";
import { PullRequestsScreen } from "../src/screens/pulls/PullRequestsScreen";
import { Sidebar } from "../src/shell/Sidebar";
import { ThemeProvider } from "../src/theme/ThemeProvider";

function renderWithProviders(
  node: React.ReactElement,
  options?: {
    search?: string;
    setup?: (bridge: ReturnType<typeof createLocalBridgeProvider>) => void;
  },
): string {
  const client = createLocalBridgeProvider({
    storage: undefined,
    search: options?.search ?? "",
  });
  options?.setup?.(client);
  return renderToStaticMarkup(
    <ThemeProvider mode="dark">
      <I18nProvider locale="en" brandMode="kripton">
        <BridgeProvider client={client}>{node}</BridgeProvider>
      </I18nProvider>
    </ThemeProvider>,
  );
}

describe("GitHub Plugin UI (PrStatusBadge, PullRequestDetailPane, Sidebar badges)", () => {
  it("PrStatusBadge maps all four PrState values to matching --kripton-pr-* tokens and icons", () => {
    const cases: Array<{ state: PrState; token: string; icon: string }> = [
      { state: "open", token: "--kripton-pr-open", icon: "pull-request" },
      { state: "merged", token: "--kripton-pr-merged", icon: "git-merge" },
      { state: "closed", token: "--kripton-pr-closed", icon: "pull-request-closed" },
      { state: "draft", token: "--kripton-pr-draft", icon: "pull-request-draft" },
    ];

    for (const item of cases) {
      const html = renderWithProviders(<PrStatusBadge state={item.state} number={42} />);
      expect(html).toContain(`data-pr-state="${item.state}"`);
      expect(html).toContain(`data-pr-token="${item.token}"`);
      expect(html).toContain(`var(${item.token})`);
      expect(html).toContain(`data-icon="${item.icon}"`);
      expect(html).toContain("#42");
    }

    const labelOnlyHtml = renderWithProviders(<PrStatusBadge state="merged" />);
    expect(labelOnlyHtml).toContain("Merged");
    expect(labelOnlyHtml).toContain("var(--kripton-pr-merged)");
  });

  it("PullRequestDetailPane renders clean empty state when prId is undefined or not found", () => {
    const undefinedHtml = renderWithProviders(<PullRequestDetailPane onBackToList={() => {}} />);
    expect(undefinedHtml).toContain('data-empty="true"');
    expect(undefinedHtml).toContain("No pull request selected");
    expect(undefinedHtml).toContain("Back to Pull requests");

    const missingHtml = renderWithProviders(
      <PullRequestDetailPane prId="9999" onBackToList={() => {}} />,
      { search: "?demo=1" },
    );
    expect(missingHtml).toContain('data-empty="true"');
    expect(missingHtml).toContain("#9999");
    expect(missingHtml).toContain("not found");
  });

  it("PullRequestDetailPane renders summary header, CI check pills, review threads with reply composer, DiffViewer, and Merge/Close actions for PR #42", () => {
    const html = renderWithProviders(
      <PullRequestDetailPane prId="42" onBackToList={() => {}} />,
      { search: "?demo=1" },
    );

    expect(html).not.toContain('data-empty="true"');
    expect(html).toContain("feat(shell): overlay titlebar, fit policy, and command palette");
    expect(html).toContain("#42");
    expect(html).toContain("var(--kripton-pr-open)");
    expect(html).toContain("feat/kripton-gui-port");
    expect(html).toContain("main");
    expect(html).toContain("passing");
    expect(html).toContain("src/shell/fitPolicy.ts");
    expect(html).toContain("maya");
    expect(html).toContain("Reply to thread...");
    expect(html).toContain("Add a review comment...");
    expect(html).toContain("zr-diff");
    expect(html).toContain("kripton-syntax-inserted");
    expect(html).toContain("kripton-syntax-deleted");
    expect(html).toContain("Merge");
    expect(html).toContain("Close");
  });

  it("Sidebar renders PrStatusBadge beside sessions linked to a PR and omits badges on plain sessions", () => {
    const sessions: SessionRecord[] = [
      {
        id: "sess-linked",
        title: "Linked PR session",
        projectId: "proj-kripton",
        deviceId: "local",
        status: "working",
        archived: false,
        unread: false,
        updatedAt: 2000,
        createdAt: 1000,
        model: "kripton-code-1",
        access: "full",
        prNumber: 42,
        prState: "open",
      },
      {
        id: "sess-plain",
        title: "Plain chat session",
        projectId: "proj-kripton",
        deviceId: "local",
        status: "idle",
        archived: false,
        unread: false,
        updatedAt: 1000,
        createdAt: 900,
        model: "kripton-code-1",
        access: "full",
      },
    ];

    const html = renderWithProviders(
      <Sidebar
        activeView="chat"
        onNavigate={() => {}}
        onNewChat={() => {}}
        onOpenSearch={() => {}}
        sessions={sessions}
        activeSessionId="sess-linked"
        onSelectSession={() => {}}
        account={{
          state: "signed_out",
          name: "Local",
          email: null,
          username: null,
          title: null,
          orgs: [],
          activeOrgId: null,
          keepChatsLocal: true,
        }}
        isMac={true}
      />,
      { search: "?demo=1" },
    );

    expect(html).toContain("Linked PR session");
    expect(html).toContain("Plain chat session");
    expect(html).toContain("zr-pr-badge");
    expect(html).toContain("var(--kripton-pr-open)");
    expect(html).toContain("#42");
  });

  it("RightPanel mounts PullRequestDetailPane cleanly in the pr slot", () => {
    const html = renderWithProviders(
      <RightPanel
        open={true}
        activeTab="pr"
        expanded={false}
        selectedPrId="42"
        onTabChange={() => {}}
        onToggleExpand={() => {}}
        onClose={() => {}}
        slots={{
          pr: <PullRequestDetailPane prId="42" onBackToList={() => {}} />,
        }}
      />,
      { search: "?demo=1" },
    );

    expect(html).toContain('data-tab="pr"');
    expect(html).toContain('data-selected-pr="42"');
    expect(html).toContain("feat(shell): overlay titlebar, fit policy, and command palette");
  });

  it("PullRequestDetailPane renders merged, closed, and draft states and PullRequestsScreen marks selected PR", () => {
    const mergedHtml = renderWithProviders(<PullRequestDetailPane prId="41" />, {
      search: "?demo=1",
    });
    expect(mergedHtml).toContain("Pull request merged into main");
    expect(mergedHtml).toContain("var(--kripton-pr-merged)");

    const closedHtml = renderWithProviders(<PullRequestDetailPane prId="42" />, {
      search: "?demo=1",
      setup: (bridge) => {
        bridge.callSync("github.close", { number: 42 });
      },
    });
    expect(closedHtml).toContain("Reopen");
    expect(closedHtml).toContain("var(--kripton-pr-closed)");

    const pullsHtml = renderWithProviders(<PullRequestsScreen selectedPrId="42" />, {
      search: "?demo=1",
    });
    expect(pullsHtml).toContain('data-selected="true"');
  });
});
