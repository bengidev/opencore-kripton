import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BridgeProvider, createLocalBridgeProvider } from "../src/bridge/client";
import type { BrandMode } from "../src/config/brand";
import { I18nProvider } from "../src/i18n";
import { OnboardingModal } from "../src/screens/onboarding/OnboardingModal";
import type { OnboardingStep } from "../src/screens/onboarding/onboardingSteps";
import { PullRequestsScreen } from "../src/screens/pulls/PullRequestsScreen";
import { ACCENT_PRESETS, ThemeProvider } from "../src/theme/ThemeProvider";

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

function renderWithApp(
  node: React.ReactElement,
  options?: {
    search?: string;
    brandMode?: BrandMode;
    mode?: "system" | "light" | "dark";
    setup?: (bridge: ReturnType<typeof createLocalBridgeProvider>) => void;
  },
): string {
  const bridge = createLocalBridgeProvider({
    storage: createMemoryStorage(),
    search: options?.search ?? "",
  });
  options?.setup?.(bridge);
  const brandMode = options?.brandMode ?? "kripton";

  return renderToStaticMarkup(
    <ThemeProvider mode={options?.mode ?? "dark"}>
      <I18nProvider locale="en" brandMode={brandMode}>
        <BridgeProvider client={bridge}>{node}</BridgeProvider>
      </I18nProvider>
    </ThemeProvider>,
  );
}

describe("PullRequestsScreen SSR contracts", () => {
  it("renders Pull requests header, tabs, and Choose a project empty state when no project is selected", () => {
    const html = renderWithApp(<PullRequestsScreen />);

    expect(html).toContain("Pull requests");
    expect(html).toContain("Authored");
    expect(html).toContain("Reviewing");
    expect(html).toContain("All");
    expect(html).toContain("Choose a project");
    expect(html).toContain("Choose a project to see its pull requests.");
    expect(html).toContain("Open pull requests in a project&#x27;s repository on GitHub.");
    expect(html).toContain('data-icon="pull-request"');
    expect(html).toContain('data-icon="refresh"');
  });

  it("renders populated pull request rows when demo mode selects a project", () => {
    const html = renderWithApp(<PullRequestsScreen />, { search: "?demo=1" });

    expect(html).toContain("Pull requests");
    expect(html).toContain("opencore-kripton");
    expect(html).toContain("feat(shell): overlay titlebar, fit policy, and command palette");
    expect(html).toContain("#42");
    expect(html).toContain("#41");
    expect(html).not.toContain("Choose a project to see its pull requests.");
  });
});

describe("OnboardingModal 4-step SSR contracts", () => {
  it("returns null when closed", () => {
    const html = renderWithApp(<OnboardingModal open={false} onComplete={() => {}} />);
    expect(html).toBe("");
  });

  it("renders step 1 (sign-in) as a centered 680x500 surface with member card preview and actions", () => {
    const html = renderWithApp(
      <OnboardingModal open={true} initialStep="sign-in" onComplete={() => {}} />,
      { brandMode: "kripton" },
    );

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain("width:680px");
    expect(html).toContain("height:500px");
    expect(html).toContain("Welcome");
    expect(html).toContain("OpenCore Kripton");
    expect(html).toContain("Pick up any chat on your phone.");
    expect(html).toContain("Run agents on any of your machines.");
    expect(html).toContain("I already have an account");
    expect(html).toContain("Skip for now");
    expect(html).toContain("Create an account");
    expect(html).toContain("Graham");
    expect(html).not.toContain("zr-onboarding__dots");
  });

  it("renders step 2 (appearance) with progress dots, 3 theme cards, Frosted/Opaque, and 8 accent swatches", () => {
    const html = renderWithApp(
      <OnboardingModal open={true} initialStep="appearance" onComplete={() => {}} />,
    );

    expect(html).toContain("zr-onboarding__dots");
    expect(html).toContain("Make it yours");
    expect(html).toContain("System");
    expect(html).toContain("Light");
    expect(html).toContain("Dark");
    expect(html).toContain("Frosted");
    expect(html).toContain("Opaque");
    expect(html).toContain("Accent");
    expect(html).toContain("Back");
    expect(html).toContain("Continue");

    for (const preset of ACCENT_PRESETS) {
      expect(html).toContain(`data-accent-id="${preset.id}"`);
    }
  });

  it("renders step 3 (providers) with clean agent cards and zero host-error banners", () => {
    const html = renderWithApp(
      <OnboardingModal open={true} initialStep="providers" onComplete={() => {}} />,
      { search: "?demo=1" },
    );

    expect(html).toContain("zr-onboarding__dots");
    expect(html).toContain("Your agents");
    expect(html).toContain("Kripton Local");
    expect(html).toContain("Kripton Cloud");
    expect(html).toContain("Back");
    expect(html).toContain("Continue");
    expect(html).not.toContain("Couldn&#x27;t check");
    expect(html).not.toContain("agents.load");
  });

  it("renders step 4 (done) with setup summary and brand-aware Open CTA", () => {
    const kriptonHtml = renderWithApp(
      <OnboardingModal open={true} initialStep={"done" as OnboardingStep} onComplete={() => {}} />,
      { brandMode: "kripton" },
    );

    expect(kriptonHtml).toContain("zr-onboarding__dots");
    expect(kriptonHtml).toContain("You&#x27;re all set");
    expect(kriptonHtml).toContain("Chats stay on this computer");
    expect(kriptonHtml).toContain("Open OpenCore Kripton");
    expect(kriptonHtml).toContain("Back");

    const syncedHtml = renderWithApp(
      <OnboardingModal open={true} initialStep="done" onComplete={() => {}} />,
      {
        brandMode: "kripton",
        setup: (bridge) => {
          bridge.setShared("account", {
            state: "signed_in",
            name: "Graham",
            email: "graham@example.com",
            username: "graham",
            title: null,
            orgs: [],
            activeOrgId: null,
            keepChatsLocal: false,
          });
        },
      },
    );
    expect(syncedHtml).toContain("Chats stay in step");
  });

  it("reflects shared appearance mode, window mode, and accent in AppearanceStep", () => {
    const html = renderWithApp(
      <OnboardingModal open={true} initialStep="appearance" onComplete={() => {}} />,
      {
        setup: (bridge) => {
          bridge.setShared("kripton.appearance.mode", "light");
          bridge.setShared("kripton.appearance.window", "opaque");
          bridge.setShared("kripton.appearance.accent", "cyan");
        },
      },
    );

    expect(html).toContain('data-scheme="light"');
    expect(html).toContain('data-accent-id="cyan"');
    expect(html).toContain("Solid surfaces throughout.");
    expect(html).toContain("Cyan");
  });
});
