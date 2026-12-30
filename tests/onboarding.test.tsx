import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import App from "../src/App";
import { BridgeProvider, createLocalBridgeProvider, type BridgeClient } from "../src/bridge/client";
import type { BrandMode } from "../src/config/brand";
import { I18nProvider } from "../src/i18n";
import { OnboardingModal } from "../src/screens/onboarding/OnboardingModal";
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
    reducedMotion?: boolean;
    setup?: (bridge: BridgeClient) => void;
  },
): string {
  const bridge = createLocalBridgeProvider({
    storage: createMemoryStorage(),
    search: options?.search ?? "",
  });
  options?.setup?.(bridge);
  const brandMode = options?.brandMode ?? "kripton";

  return renderToStaticMarkup(
    <ThemeProvider
      mode={options?.mode ?? "dark"}
      forceReducedMotion={options?.reducedMotion ?? false}
    >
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

describe("OnboardingModal SSR contracts", () => {
  it("returns null when closed", () => {
    const html = renderWithApp(<OnboardingModal open={false} onComplete={() => {}} />);
    expect(html).toBe("");
  });

  it("opens on the welcome step without progress dots or a fixed 680x500 surface", () => {
    const html = renderWithApp(<OnboardingModal open={true} onComplete={() => {}} />, {
      brandMode: "kripton",
    });

    expect(html).toContain('role="dialog"');
    expect(html).toContain('aria-modal="true"');
    expect(html).toContain('aria-label="Onboarding"');
    expect(html).toContain('data-step="welcome"');
    expect(html).not.toContain("width:680px");
    expect(html).not.toContain("height:500px");
    expect(html).not.toContain("zr-onboarding__dots");
    expect(html).not.toContain("Pick a profile to continue.");
  });

  it("renders the static welcome greeting and start CTA under reduced motion", () => {
    const html = renderWithApp(
      <OnboardingModal open={true} initialStep="welcome" onComplete={() => {}} />,
      { reducedMotion: true },
    );

    expect(html).toContain('data-step="welcome"');
    expect(html).toContain("Welcome to OpenCore Kripton");
    expect(html).toContain("Get started");
  });

  it("opens welcome at the root route with no query arguments", () => {
    const html = renderToStaticMarkup(<App />);

    expect(html).toContain('aria-label="Onboarding"');
    expect(html).toContain('data-step="welcome"');
    expect(html).not.toContain("Pick a profile to continue.");
  });

  it("renders providers with demo enabled agents, GitHub connect state, and clean error-free cards", () => {
    const html = renderWithApp(
      <OnboardingModal open={true} initialStep="providers" onComplete={() => {}} />,
      { search: "?demo=1" },
    );

    expect(html).toContain('data-step="providers"');
    expect(html).toContain("Set up an agent,");
    expect(html).toContain("one is enough,");
    expect(html).toContain("and GitHub too.");
    expect(html).toContain("Kripton Local");
    expect(html).toContain("Kripton Cloud");
    expect(html).toContain("Ready");
    expect(html).toContain("Add");
    expect(html).toContain("Connect");
    expect(html).toContain("Back");
    expect(html).toContain("Continue");
    expect(html).not.toContain("Couldn&#x27;t update. Try again.");
  });

  it("renders the tour with product intro, captions, and realistic task samples", () => {
    const html = renderWithApp(
      <OnboardingModal open={true} initialStep="tour" onComplete={() => {}} />,
    );

    expect(html).toContain('data-step="tour"');
    expect(html).toContain("Meet Kripton.");
    expect(html).toContain(
      "Kripton keeps your chats, agents, and pull requests in one calm workspace so you can keep work moving.",
    );
    expect(html).toContain("Route messages to the right agent");
    expect(html).toContain("Review pull requests side by side");
    expect(html).toContain("Follow updates while work continues");
    expect(html).toContain("Switch between sessions instantly");
    expect(html).toContain("Make the progress bar thinner.");
    expect(html).toContain("Retry five times, not three.");
    expect(html).toContain("Ready for review");
    expect(html).toContain("Merge");
    expect(html).toContain("Waiting on you");
    expect(html).toContain("Working");
    expect(html).toContain("Progress UI");
    expect(html).toContain("Retry uploads");
    expect(html).toContain("Update docs");
    expect(html).toContain("Back");
    expect(html).toContain("Continue");
  });

  it("renders local-only sign-in profiles without OAuth or online account promises", () => {
    const html = renderWithApp(
      <OnboardingModal open={true} initialStep="sign-in" onComplete={() => {}} />,
      { search: "?demo=1" },
    );

    expect(html).toContain('data-step="sign-in"');
    expect(html).toContain("OPENCORE KRIPTON");
    expect(html).toContain("Pick a profile to continue.");
    expect(html).toContain("Local profile");
    expect(html).toContain("Email profile");
    expect(html).toContain("Skip for now");
    expect(html).toContain("Back");
    expect(html).not.toContain("Display name");
    expect(html).not.toContain("Profiles stay on this computer. Nothing is sent online.");
    expect(html).not.toContain("I already have an account");
    expect(html).not.toContain("Create an account");
    expect(html).not.toContain("Finish signing in in your browser.");
    expect(html).not.toContain("Sign in with GitHub");
  });

  it("renders done with the signed-in identity and plural enabled agent count", () => {
    const html = renderWithApp(
      <OnboardingModal open={true} initialStep="done" onComplete={() => {}} />,
      { search: "?demo=1" },
    );

    expect(html).toContain('data-step="done"');
    expect(html).toContain("OPENCORE KRIPTON");
    expect(html).toContain("Continue as Ben G?");
    expect(html).toContain("2 enabled agents");
    expect(html).toContain("Open Kripton");
    expect(html).toContain("Change profile");
    expect(html).toContain("Customize appearance");
    expect(html).toContain("Chats stay on this computer");
    expect(html).not.toMatch(/>\s*Back\s*</);
  });

  it("renders done guest copy without an account and synced copy when signed in with local chats off", () => {
    const guestHtml = renderWithApp(
      <OnboardingModal open={true} initialStep="done" onComplete={() => {}} />,
    );
    expect(guestHtml).toContain("Ready to start?");
    expect(guestHtml).not.toContain("Continue as");
    expect(guestHtml).toContain("Chats stay on this computer");

    const syncedHtml = renderWithApp(
      <OnboardingModal open={true} initialStep="done" onComplete={() => {}} />,
      {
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
    expect(syncedHtml).toContain("Continue as Graham?");
    expect(syncedHtml).toContain("Chats stay in step");
    expect(syncedHtml).not.toContain("Ready to start?");
  });

  it("renders the appearance branch from done with controls, Back, and Continue returning to done", () => {
    const html = renderWithApp(
      <OnboardingModal open={true} initialStep="appearance" onComplete={() => {}} />,
    );

    expect(html).toContain('data-step="appearance"');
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
