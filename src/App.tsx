import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BridgeProvider, useBridge, useShared } from "./bridge/client";
import type { ProjectRecord, SessionRecord, ThemeRecord } from "./bridge/types";
import { DEFAULT_BRAND_MODE, getBrand, type BrandMode } from "./config/brand";
import { Icon, Modal } from "./ds";
import { I18nProvider, type LocaleCode } from "./i18n";
import { GitPane } from "./plugins/git/GitPane";
import { PullRequestDetailPane } from "./plugins/github/PullRequestDetailPane";
import { ParallaxWallpaper } from "./plugins/parallax-scenes/ParallaxWallpaper";
import {
  SCENE_IDS,
  type ParallaxDepth,
  type SceneId,
} from "./plugins/parallax-scenes/scenes";
import { ChatScreen } from "./screens/chat/ChatScreen";
import {
  ONBOARDING_STEPS,
  OnboardingModal,
  type OnboardingStep,
} from "./screens/onboarding/OnboardingModal";
import { AppshotsModal } from "./screens/panel/AppshotsModal";
import { BrowserPane } from "./screens/panel/BrowserPane";
import { RightPanel, type PanelTabId } from "./screens/panel/RightPanel";
import { TerminalPane } from "./screens/panel/TerminalPane";
import { PluginsScreen } from "./screens/plugins/PluginsScreen";
import { PullRequestsScreen } from "./screens/pulls/PullRequestsScreen";
import { SettingsShell } from "./screens/settings/SettingsShell";
import { TemplatesScreen } from "./screens/templates/TemplatesScreen";
import { ThemesScreen, getActiveThemeCssVars } from "./screens/themes/ThemesScreen";
import { AppShell, type AppView } from "./shell/AppShell";
import {
  ACCENT_PRESETS,
  ThemeProvider,
  isTextureId,
  resolveTextureId,
  type AccentId,
  type TextureId,
  type ThemeMode,
  type WindowMode,
} from "./theme/ThemeProvider";

type PluginModalMode = "consent" | "tampered" | "review";

interface UrlPreviewFlags {
  theme?: ThemeMode;
  windowMode?: WindowMode;
  accent?: AccentId;
  scene?: SceneId | "off";
  parallax?: ParallaxDepth;
  view?: AppView;
  section?: string;
  plugin?: string;
  pluginModal?: PluginModalMode;
  panel?: PanelTabId;
  expanded: boolean;
  diffMode?: "inline" | "split";
  pr?: string;
  appshots: boolean;
  step: OnboardingStep;
  brand: BrandMode;
  locale?: LocaleCode;
  dataWorst: boolean;
  dither?: boolean;
  texture?: TextureId;
}

const VALID_PANELS: ReadonlySet<string> = new Set<PanelTabId>([
  "files",
  "git",
  "pr",
  "terminal",
  "browser",
]);

const VALID_VIEWS: ReadonlySet<string> = new Set<AppView>([
  "chat",
  "pulls",
  "settings",
  "plugins",
  "templates",
  "themes",
]);

const VALID_PARALLAX: ReadonlySet<string> = new Set<ParallaxDepth>([
  "off",
  "subtle",
  "normal",
  "deep",
]);

const VALID_ACCENTS: ReadonlySet<string> = new Set(ACCENT_PRESETS.map((preset) => preset.id));

const VALID_SCENES: ReadonlySet<string> = new Set<string>(["shuffle", ...SCENE_IDS]);

const VALID_PLUGIN_MODAL_MODES: ReadonlySet<string> = new Set<PluginModalMode>([
  "consent",
  "tampered",
  "review",
]);

const EMPTY_THEMES: ThemeRecord[] = [];
const EMPTY_PLUGIN_SETTINGS: Record<string, Record<string, unknown>> = {};
const EMPTY_SESSIONS: SessionRecord[] = [];
const EMPTY_APPEARANCE_PREFS: {
  accented?: boolean;
  reduce_motion?: boolean;
  dither?: boolean;
  texture?: TextureId;
} = {};

function parseUrlPreviewFlags(): UrlPreviewFlags {
  if (typeof window === "undefined" || !window.location) {
    return {
      expanded: false,
      appshots: false,
      step: "welcome",
      brand: DEFAULT_BRAND_MODE,
      dataWorst: false,
    };
  }

  const params = new URLSearchParams(window.location.search);

  const rawTheme = params.get("theme");
  const theme: ThemeMode | undefined =
    rawTheme === "dark" || rawTheme === "light" || rawTheme === "system"
      ? rawTheme
      : undefined;

  const rawWindow = params.get("window");
  const windowMode: WindowMode | undefined =
    rawWindow === "frosted" || rawWindow === "opaque" ? rawWindow : undefined;

  const rawAccent = params.get("accent");
  const accent: AccentId | undefined =
    rawAccent && VALID_ACCENTS.has(rawAccent) ? rawAccent : undefined;

  const rawScene = params.get("scene");
  let scene: SceneId | "off" | undefined;
  if (rawScene === "off") {
    scene = "off";
  } else if (rawScene && VALID_SCENES.has(rawScene)) {
    scene = rawScene as SceneId;
  }

  const rawParallax = params.get("parallax");
  const parallax: ParallaxDepth | undefined =
    rawParallax && VALID_PARALLAX.has(rawParallax)
      ? (rawParallax as ParallaxDepth)
      : undefined;

  const rawView = params.get("view");
  const view: AppView | undefined =
    rawView && VALID_VIEWS.has(rawView) ? (rawView as AppView) : undefined;

  const rawSection = params.get("section")?.trim();
  const section = rawSection || undefined;

  const rawPlugin = params.get("plugin")?.trim();
  const plugin = rawPlugin || undefined;

  const rawPluginModal = params.get("modal");
  const pluginModal: PluginModalMode | undefined =
    rawPluginModal && VALID_PLUGIN_MODAL_MODES.has(rawPluginModal)
      ? (rawPluginModal as PluginModalMode)
      : undefined;

  const rawPanel = params.get("panel");
  const panel: PanelTabId | undefined =
    rawPanel && VALID_PANELS.has(rawPanel) ? (rawPanel as PanelTabId) : undefined;

  const expanded = params.get("expanded") === "1";

  const rawDiff = params.get("diff");
  const diffMode: "inline" | "split" | undefined =
    rawDiff === "inline" || rawDiff === "split" ? rawDiff : undefined;

  const rawPr = params.get("pr")?.trim();
  const pr = rawPr ? rawPr.replace(/^#/, "") : undefined;

  const appshots = params.get("appshots") === "1";

  const rawStep = params.get("step");
  const step: OnboardingStep =
    rawStep && (ONBOARDING_STEPS as readonly string[]).includes(rawStep)
      ? (rawStep as OnboardingStep)
      : "welcome";

  const brand: BrandMode = DEFAULT_BRAND_MODE;

  const rawLocale = params.get("locale");
  const locale: LocaleCode | undefined =
    rawLocale === "zh-Hans" || rawLocale === "en" ? rawLocale : undefined;

  const dataWorst = params.get("data") === "worst";
  const rawDither = params.get("dither");
  const dither: boolean | undefined =
    rawDither === "1" || rawDither === "true"
      ? true
      : rawDither === "0" || rawDither === "false"
        ? false
        : undefined;
  const rawTexture = params.get("texture");
  const texture: TextureId | undefined = isTextureId(rawTexture) ? rawTexture : undefined;

  return {
    theme,
    windowMode,
    accent,
    scene,
    parallax,
    view,
    section,
    plugin,
    pluginModal,
    panel,
    expanded,
    diffMode,
    pr,
    appshots,
    step,
    brand,
    locale,
    dataWorst,
    dither,
    texture,
  };
}

function readSceneSetting(value: unknown): SceneId {
  return typeof value === "string" && VALID_SCENES.has(value)
    ? (value as SceneId)
    : "violet-dusk";
}

function readParallaxSetting(value: unknown): ParallaxDepth {
  return typeof value === "string" && VALID_PARALLAX.has(value)
    ? (value as ParallaxDepth)
    : "normal";
}

function WorkspaceRoot({ flags }: { flags: UrlPreviewFlags }): React.JSX.Element {
  const bridge = useBridge();

  const sharedMode = useShared<ThemeMode | undefined>("kripton.appearance.mode", undefined);
  const sharedWindow = useShared<WindowMode | undefined>("kripton.appearance.window", undefined);
  const sharedAccent = useShared<AccentId | undefined>("kripton.appearance.accent", undefined);
  const sharedLanguage = useShared<string | undefined>("kripton.language", undefined);
  const sharedLocaleEn = useShared<boolean>("kripton.locale.en", true);
  const sharedOnboarding = useShared<string>("window.onboarding", "done");
  const sharedThemes = useShared<ThemeRecord[]>("themes.library", EMPTY_THEMES);
  const sharedActiveThemeId = useShared<string | null | undefined>("themes.active", undefined);
  const sharedAppearance = useShared<{
    accented?: boolean;
    reduce_motion?: boolean;
    dither?: boolean;
    texture?: TextureId;
  }>(
    "settings.appearance",
    EMPTY_APPEARANCE_PREFS,
  );
  const sharedPluginsSettings = useShared<Record<string, Record<string, unknown>>>(
    "plugins.settings",
    EMPTY_PLUGIN_SETTINGS,
  );
  const activeProjectId = useShared<string | null>("kripton.project", null);
  const sessions = useShared<SessionRecord[]>("sessions", EMPTY_SESSIONS);
  const activeSessionId = useShared<string | null>("kripton.session", null);

  // Preserve URL preview overrides on first paint without polluting localStorage,
  // while releasing each override as soon as the user updates that shared key live.
  const [releasedOverrides, setReleasedOverrides] = useState<{
    mode: boolean;
    windowMode: boolean;
    accent: boolean;
    locale: boolean;
    dither: boolean;
    texture: boolean;
  }>({
    mode: false,
    windowMode: false,
    accent: false,
    locale: false,
    dither: false,
    texture: false,
  });
  const [customCssVarsOverride, setCustomCssVarsOverride] = useState<
    Record<string, string> | null | undefined
  >(undefined);

  useEffect(() => {
    const unsubMode = bridge.subscribeShared("kripton.appearance.mode", () => {
      setReleasedOverrides((prev) => (prev.mode ? prev : { ...prev, mode: true }));
    });
    const unsubWindow = bridge.subscribeShared("kripton.appearance.window", () => {
      setReleasedOverrides((prev) => (prev.windowMode ? prev : { ...prev, windowMode: true }));
    });
    const unsubAccent = bridge.subscribeShared("kripton.appearance.accent", () => {
      setReleasedOverrides((prev) => (prev.accent ? prev : { ...prev, accent: true }));
    });
    const releaseLocale = () => {
      setReleasedOverrides((prev) => (prev.locale ? prev : { ...prev, locale: true }));
    };
    const unsubLanguage = bridge.subscribeShared("kripton.language", releaseLocale);
    const unsubLocaleEn = bridge.subscribeShared("kripton.locale.en", releaseLocale);
    const resetThemeVarsOverride = () => {
      setCustomCssVarsOverride(undefined);
    };
    const unsubActiveTheme = bridge.subscribeShared("themes.active", resetThemeVarsOverride);
    const unsubThemeLibrary = bridge.subscribeShared("themes.library", resetThemeVarsOverride);
    const unsubAppearance = bridge.subscribeShared("settings.appearance", () => {
      setReleasedOverrides((prev) =>
        prev.dither && prev.texture ? prev : { ...prev, dither: true, texture: true },
      );
    });
    return () => {
      unsubMode();
      unsubWindow();
      unsubAccent();
      unsubLanguage();
      unsubLocaleEn();
      unsubActiveTheme();
      unsubThemeLibrary();
      unsubAppearance();
    };
  }, [bridge]);

  const activeMode: ThemeMode =
    !releasedOverrides.mode && flags.theme ? flags.theme : (sharedMode ?? "dark");
  const activeWindow: WindowMode =
    !releasedOverrides.windowMode && flags.windowMode
      ? flags.windowMode
      : (sharedWindow ?? "frosted");
  const activeAccent: AccentId =
    !releasedOverrides.accent && flags.accent ? flags.accent : (sharedAccent ?? "default");
  const persistedLocale: LocaleCode =
    sharedLanguage === "zh-Hans" || sharedLanguage === "en"
      ? sharedLanguage
      : sharedLocaleEn
        ? "en"
        : "zh-Hans";
  const activeLocale: LocaleCode =
    !releasedOverrides.locale && flags.locale ? flags.locale : persistedLocale;
  const activeTexture: TextureId =
    !releasedOverrides.texture && flags.texture
      ? flags.texture
      : !releasedOverrides.dither && flags.dither !== undefined
        ? flags.dither
          ? "dither"
          : "clean"
        : resolveTextureId(sharedAppearance?.texture, sharedAppearance?.dither);
  const activeDither: boolean = activeTexture === "dither";

  const derivedThemeCssVars = useMemo(
    () => getActiveThemeCssVars(sharedThemes, sharedActiveThemeId),
    [sharedThemes, sharedActiveThemeId],
  );
  const activeCustomCssVars =
    customCssVarsOverride === undefined
      ? derivedThemeCssVars
      : (customCssVarsOverride ?? undefined);

  const [activeView, setActiveView] = useState<AppView>(flags.view ?? "chat");
  const [underlayView, setUnderlayView] = useState<Exclude<AppView, "settings">>(
    flags.view && flags.view !== "settings" ? flags.view : "chat",
  );
  const settingsOpen = activeView === "settings";
  const [settingsMounted, setSettingsMounted] = useState<boolean>(settingsOpen);
  const [settingsVisible, setSettingsVisible] = useState<boolean>(settingsOpen);

  useEffect(() => {
    if (activeView !== "settings") {
      setUnderlayView(activeView);
    }
  }, [activeView]);

  useEffect(() => {
    if (settingsOpen) {
      setSettingsMounted(true);
      if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
        let innerRaf = 0;
        const outerRaf = window.requestAnimationFrame(() => {
          innerRaf = window.requestAnimationFrame(() => setSettingsVisible(true));
        });
        return () => {
          window.cancelAnimationFrame(outerRaf);
          if (innerRaf) window.cancelAnimationFrame(innerRaf);
        };
      }
      setSettingsVisible(true);
      return undefined;
    }

    setSettingsVisible(false);
    if (typeof window !== "undefined") {
      const timer = window.setTimeout(() => setSettingsMounted(false), 210);
      return () => window.clearTimeout(timer);
    }
    setSettingsMounted(false);
    return undefined;
  }, [settingsOpen]);
  const onboardingActive = sharedOnboarding === "onboarding";
  const onboardingInitialStepRef = useRef<OnboardingStep>(flags.step);
  const [appshotsOpen, setAppshotsOpen] = useState<boolean>(flags.appshots);
  const [projectPickerOpen, setProjectPickerOpen] = useState<boolean>(false);
  const [rightOpen, setRightOpen] = useState<boolean>(Boolean(flags.panel || flags.expanded));
  const [rightPanelRendered, setRightPanelRendered] = useState<boolean>(
    Boolean(flags.panel || flags.expanded),
  );
  const [rightTab, setRightTab] = useState<PanelTabId>(flags.panel ?? "files");

  useEffect(() => {
    if (rightOpen) {
      setRightPanelRendered(true);
      return undefined;
    }
    if (typeof window !== "undefined") {
      const timer = window.setTimeout(() => setRightPanelRendered(false), 280);
      return () => window.clearTimeout(timer);
    }
    setRightPanelRendered(false);
    return undefined;
  }, [rightOpen]);
  const [rightExpanded, setRightExpanded] = useState<boolean>(flags.expanded);
  const [gitDiffPath, setGitDiffPath] = useState<string | null>(null);
  const [selectedPrId, setSelectedPrId] = useState<string | undefined>(flags.pr);
  const prevActiveSessionIdRef = useRef<string | null | undefined>(
    flags.pr !== undefined ? activeSessionId : undefined,
  );

  useEffect(() => {
    if (prevActiveSessionIdRef.current === activeSessionId) {
      return;
    }
    prevActiveSessionIdRef.current = activeSessionId;
    if (!activeSessionId) return;
    const activeSession = sessions.find((s) => s.id === activeSessionId);
    if (activeSession?.prNumber !== undefined) {
      setSelectedPrId(String(activeSession.prNumber));
    }
  }, [activeSessionId, sessions]);

  useEffect(() => {
    if (!flags.dataWorst) return;
    const now = Date.now();
    const worstPrNumber = 9999;
    const worstSessionId = "sess-worst-case";
    const worstBranch =
      "feature/extremely-long-unbroken-branch-name-for-layout-overflow-and-wrapping-stress-verification";
    const worstTitle =
      "Investigate extraordinarily long session title with zero breaks near superlongidentifierwithoutanyspacesanywhereinthetext1234567890";
    const currentSessions = bridge.getShared<SessionRecord[]>("sessions") ?? [];
    if (!currentSessions.some((s) => s.id === worstSessionId)) {
      bridge.setShared("sessions", [
        {
          id: worstSessionId,
          title: worstTitle,
          projectId: activeProjectId ?? "proj-kripton",
          deviceId: "local",
          status: "working",
          archived: false,
          unread: true,
          updatedAt: now,
          createdAt: now - 60_000,
          model: "kripton-code-1-extra-long-model-variant-preview",
          access: "full",
          branch: worstBranch,
          prNumber: worstPrNumber,
          prState: "open",
          parentSessionId: null,
        },
        ...currentSessions,
      ]);
      bridge.setShared("kripton.session", worstSessionId);
    }
    bridge.setShared("account", {
      state: "signed_in",
      name: "Bartholomew Maximilian Fitzgerald-Montgomery III",
      email: "very.long.adversarial.stress.test.account+notifications@extremely-long-engineering-domain.example.com",
      username: "bartholomew_maximilian_fitzgerald_montgomery_the_third_very_long_handle",
      title: "Principal Staff Design-Engineering Resilience Verifier",
      orgs: [
        {
          id: "org-worst",
          name: "Internationalization & Extreme Layout Resilience Engineering Collective",
          role: "admin",
        },
      ],
      activeOrgId: "org-worst",
      keepChatsLocal: true,
    });
    const currentGithub = bridge.getShared<{ connected: boolean; user: string | null; pulls: Record<string, unknown>[] }>("github") ?? {
      connected: true,
      user: "worst",
      pulls: [],
    };
    if (!currentGithub.pulls.some((p) => p.number === worstPrNumber)) {
      bridge.setShared("github", {
        ...currentGithub,
        connected: true,
        pulls: [
          {
            number: worstPrNumber,
            title:
              "feat(resilience): verify super-long unbroken title segments like SupercalifragilisticexpialidociousLayoutOverflowStressToken_v2026_12_28 across narrow and desktop viewports",
            repo: "organization-with-unusually-long-name/repository-for-adversarial-ui-resilience-testing",
            projectId: activeProjectId ?? "proj-kripton",
            author: "bartholomew-maximilian-fitzgerald-montgomery",
            role: "authored",
            state: "open",
            checks: "passing",
            additions: 12847,
            deletions: 9412,
            branch: worstBranch,
            baseBranch: "release/2026-q4-design-engineering-hardening",
            updatedAt: now,
            url: "https://github.com/example/repo/pull/9999",
            summary:
              "Adversarial break-ui payload testing 4-digit diff counters, tabular numerals, long unbroken identifiers, and overflow-wrap behavior under ?data=worst.",
            reviewThreads: [
              {
                id: "thread-worst-1",
                path: "src/screens/settings/sections/extremely_deeply_nested_component_directory/AccountCloudBillingResilienceVerificationView.tsx",
                line: 1284,
                resolved: false,
                comments: [
                  {
                    id: "c-worst-1",
                    author: "reviewer_with_an_extremely_long_github_username_2026",
                    body: "Confirmed unbroken token wrapping: https://example.com/very/long/path/without/spaces/that/should/wrap/cleanly/inside/the/review/comment/card?query=1234567890abcdef",
                    createdAt: now - 30_000,
                  },
                ],
              },
            ],
          },
          ...currentGithub.pulls,
        ],
      });
    }
    setSelectedPrId(String(worstPrNumber));
  }, [activeProjectId, bridge, flags.dataWorst]);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.title = getBrand(flags.brand).appName;
    }
  }, [flags.brand]);

  const projects = useMemo<ProjectRecord[]>(() => {
    try {
      const result = bridge.callSync<ProjectRecord[]>("projects.folders");
      return Array.isArray(result) ? result : [];
    } catch {
      return [];
    }
  }, [bridge, projectPickerOpen, activeProjectId]);

  const parallaxSettings = sharedPluginsSettings?.["parallax-scenes"];
  const sceneSettingEnabled = parallaxSettings?.enabled === true;
  const hasExplicitScene = flags.scene !== undefined && flags.scene !== "off";
  const wallpaperAllowed = flags.scene === "off" ? false : hasExplicitScene || sceneSettingEnabled;
  const showWallpaper = activeView === "chat" && wallpaperAllowed;
  const activeScene: SceneId =
    flags.scene && flags.scene !== "off"
      ? flags.scene
      : readSceneSetting(parallaxSettings?.scene);
  const activeDepth: ParallaxDepth =
    flags.parallax ?? readParallaxSetting(parallaxSettings?.parallax);

  const handleNavigate = useCallback(
    (nextView: AppView) => {
      setActiveView(nextView);
      bridge.setShared("kripton.route", nextView);
    },
    [bridge],
  );

  const handleSelectProject = useCallback(
    (projectId: string | null) => {
      bridge.setShared("kripton.project", projectId);
      setProjectPickerOpen(false);
    },
    [bridge],
  );

  const handleSelectPr = useCallback((prNumber: string) => {
    setSelectedPrId(prNumber);
    setRightTab("pr");
    setRightOpen(true);
  }, []);

  const handleRightPanelOpenChange = useCallback((nextOpen: boolean) => {
    setRightOpen(nextOpen);
    if (!nextOpen) {
      setRightExpanded(false);
    }
  }, []);

  const handleOnboardingComplete = useCallback(() => {
    onboardingInitialStepRef.current = "welcome";
    bridge.setShared("window.onboarding", "done");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("onboarding") || url.searchParams.has("step")) {
        url.searchParams.delete("onboarding");
        url.searchParams.delete("step");
        window.history.replaceState(
          window.history.state,
          "",
          `${url.pathname}${url.search}${url.hash}`,
        );
      }
    }
  }, [bridge]);

  const handleApplyCustomCssVars = useCallback(
    (cssVars: Record<string, string> | undefined) => {
      setCustomCssVarsOverride(cssVars ?? null);
    },
    [],
  );

  if (onboardingActive) {
    return (
      <ThemeProvider
        mode={activeMode}
        windowMode={activeWindow}
        accent={activeAccent}
        customCssVars={activeCustomCssVars}
        forceReducedMotion={sharedAppearance?.reduce_motion === true}
        accented={sharedAppearance?.accented === true}
        dither={activeDither}
        texture={activeTexture}
      >
        <I18nProvider locale={activeLocale} brandMode={flags.brand}>
          <OnboardingModal
            open
            initialStep={onboardingInitialStepRef.current}
            onComplete={handleOnboardingComplete}
          />
        </I18nProvider>
      </ThemeProvider>
    );
  }

  const showWallpaperNode =
    (activeView === "chat" || (settingsMounted && underlayView === "chat")) && wallpaperAllowed;
  const wallpaperNode = showWallpaperNode ? (
    <ParallaxWallpaper scene={activeScene} depth={activeDepth} />
  ) : undefined;

  let baseContent: React.ReactNode;
  if (underlayView === "chat") {
    baseContent = (
      <ChatScreen
        onOpenProjectPicker={() => setProjectPickerOpen(true)}
        hasWallpaper={showWallpaper || (settingsMounted && underlayView === "chat" && wallpaperAllowed)}
      />
    );
  } else if (underlayView === "pulls") {
    baseContent = (
      <PullRequestsScreen
        selectedPrId={selectedPrId}
        onSelectPr={handleSelectPr}
      />
    );
  } else if (underlayView === "plugins") {
    baseContent = (
      <PluginsScreen
        initialPluginId={flags.plugin}
        initialModalMode={flags.pluginModal}
      />
    );
  } else if (underlayView === "templates") {
    baseContent = (
      <TemplatesScreen onUseTemplate={() => handleNavigate("chat")} />
    );
  } else {
    baseContent = (
      <ThemesScreen onApplyCustomCssVars={handleApplyCustomCssVars} />
    );
  }

  const mainContent = (
    <>
      <div
        className="zr-workspace-stage"
        data-receded={settingsVisible ? "true" : "false"}
        aria-hidden={settingsOpen ? "true" : undefined}
        {...(settingsOpen ? { inert: true } : {})}
      >
        {baseContent}
      </div>
      {settingsMounted ? (
        <div
          className="zr-settings-layer"
          data-open={settingsVisible ? "true" : "false"}
          aria-hidden={!settingsOpen ? "true" : undefined}
          {...(!settingsOpen ? { inert: true } : {})}
        >
          <SettingsShell
            initialSection={flags.section}
            onClose={() => handleNavigate(underlayView)}
          />
        </div>
      ) : null}
    </>
  );

  return (
    <ThemeProvider
      mode={activeMode}
      windowMode={activeWindow}
      accent={activeAccent}
      customCssVars={activeCustomCssVars}
      forceReducedMotion={sharedAppearance?.reduce_motion === true}
      accented={sharedAppearance?.accented === true}
      dither={activeDither}
      texture={activeTexture}
    >
      <I18nProvider locale={activeLocale} brandMode={flags.brand}>
        <AppShell
          activeView={activeView}
          onNavigate={handleNavigate}
          hasWallpaper={showWallpaper}
          wallpaper={wallpaperNode}
          rightPanelOpen={rightOpen}
          onRightPanelOpenChange={handleRightPanelOpenChange}
          rightPanelExpanded={rightExpanded}
          onOpenAppshots={() => setAppshotsOpen(true)}
          rightPanel={
            <RightPanel
              open={rightPanelRendered}
              activeTab={rightTab}
              expanded={rightExpanded}
              selectedPrId={selectedPrId}
              onTabChange={setRightTab}
              onToggleExpand={() => setRightExpanded((prev) => !prev)}
              onClose={() => {
                setRightOpen(false);
                setRightExpanded(false);
              }}
              onOpenDiff={(path) => {
                setGitDiffPath(path);
                setRightTab("git");
              }}
              slots={{
                git: (
                  <GitPane
                    initialSelectedPath={gitDiffPath}
                    initialDiffMode={flags.diffMode}
                  />
                ),
                pr: (
                  <PullRequestDetailPane
                    prId={selectedPrId}
                    onBackToList={() => handleNavigate("pulls")}
                  />
                ),
                terminal: <TerminalPane />,
                browser: <BrowserPane />,
              }}
            />
          }
        >
          {mainContent}
        </AppShell>

        <AppshotsModal
          open={appshotsOpen}
          onClose={() => setAppshotsOpen(false)}
        />

        <Modal
          open={projectPickerOpen}
          onClose={() => setProjectPickerOpen(false)}
          title="Choose a project"
          size="sm"
        >
          <div className="zr-project-picker" role="menu" aria-label="Projects">
            <button
              type="button"
              role="menuitem"
              className="zr-project-picker__row"
              data-selected={activeProjectId === null ? "true" : undefined}
              onClick={() => handleSelectProject(null)}
            >
              <span className="zr-project-picker__info">
                <Icon name="folder" size={14} />
                <span className="zr-project-picker__name">No project</span>
              </span>
              {activeProjectId === null ? <Icon name="check" size={14} /> : null}
            </button>
            {projects.length === 0 ? (
              <div className="zr-project-picker__empty">
                No local projects registered yet. Open with <code>?demo=1</code> to preview sample projects.
              </div>
            ) : (
              projects.map((project) => {
                const selected = project.id === activeProjectId;
                return (
                  <button
                    key={project.id}
                    type="button"
                    role="menuitem"
                    className="zr-project-picker__row"
                    data-selected={selected ? "true" : undefined}
                    onClick={() => handleSelectProject(project.id)}
                  >
                    <span className="zr-project-picker__info">
                      <Icon name="folder" size={14} />
                      <span className="zr-project-picker__meta">
                        <span className="zr-project-picker__name">{project.name}</span>
                        <span className="zr-project-picker__path">{project.path}</span>
                      </span>
                    </span>
                    {selected ? <Icon name="check" size={14} /> : null}
                  </button>
                );
              })
            )}
          </div>
        </Modal>
      </I18nProvider>
    </ThemeProvider>
  );
}

export function App(): React.JSX.Element {
  const flags = useMemo(() => parseUrlPreviewFlags(), []);

  return (
    <BridgeProvider>
      <WorkspaceRoot flags={flags} />
    </BridgeProvider>
  );
}

export default App;
