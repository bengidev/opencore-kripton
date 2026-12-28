import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useBridge, useShared } from "../bridge/client";
import type { AccountState, SessionRecord } from "../bridge/types";
import { ResizableSplit } from "../ds";
import { useT } from "../i18n";
import { FIT_POLICY_CONSTANTS } from "../theme/generated/tokens";
import { CommandPalette } from "./CommandPalette";
import { Sidebar } from "./Sidebar";
import { TitleBar } from "./TitleBar";
import { computeLayoutFit, type PanelState } from "./fitPolicy";
import { detectIsMac, matchesShortcut } from "./shortcuts";
import "./shell.css";

export type AppView = "chat" | "pulls" | "settings" | "plugins" | "templates" | "themes";

export function resolveSettingsToggleView(
  activeView: AppView,
  lastNonSettingsView: AppView,
): AppView {
  if (activeView === "settings") {
    return lastNonSettingsView === "settings" ? "chat" : lastNonSettingsView;
  }
  return "settings";
}

export interface AppShellProps {
  children: React.ReactNode;
  rightPanel?: React.ReactNode;
  rightPanelOpen?: boolean;
  onRightPanelOpenChange?: (open: boolean) => void;
  rightPanelExpanded?: boolean;
  onOpenAppshots?: () => void;
  wallpaper?: React.ReactNode;
  hasWallpaper?: boolean;
  activeView: AppView;
  onNavigate: (view: AppView) => void;
}

const DEFAULT_ACCOUNT: AccountState = {
  state: "signed_out",
  name: "Local",
  email: null,
  username: null,
  title: null,
  orgs: [],
  activeOrgId: null,
  keepChatsLocal: true,
};

const EMPTY_SESSIONS: SessionRecord[] = [];
const CLOSED_FILES: PanelState = { open: false, at: 0 };

const NarrowTakeoverContext = createContext<boolean>(false);

export function useNarrowTakeover(): boolean {
  return useContext(NarrowTakeoverContext);
}

function getInitialViewport(): number {
  return typeof window === "undefined" ? 1240 : window.innerWidth;
}

export function AppShell({
  children,
  rightPanel,
  rightPanelOpen,
  onRightPanelOpenChange,
  rightPanelExpanded = false,
  onOpenAppshots,
  wallpaper,
  hasWallpaper = false,
  activeView,
  onNavigate,
}: AppShellProps): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const isMac = useMemo(() => detectIsMac(), []);

  const sessions = useShared<SessionRecord[]>("sessions", EMPTY_SESSIONS);
  const activeSessionId = useShared<string | null>("kripton.session", null);
  const account = useShared<AccountState>("account", DEFAULT_ACCOUNT);

  const [viewport, setViewport] = useState<number>(getInitialViewport);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [sidebarWidth, setSidebarWidth] = useState<number>(FIT_POLICY_CONSTANTS.sidebarDefault);
  const [rightWidth, setRightWidth] = useState<number>(FIT_POLICY_CONSTANTS.rightPaneDefault);
  const [paletteOpen, setPaletteOpen] = useState<boolean>(false);

  const seqRef = useRef<number>(2);
  const [sidebarState, setSidebarState] = useState<PanelState>({ open: true, at: 1 });
  const [rightState, setRightState] = useState<PanelState>(() => ({
    open: rightPanelOpen ?? false,
    at: rightPanelOpen ? 2 : 0,
  }));

  useEffect(() => {
    if (rightPanelOpen === undefined) return;
    setRightState((prev) => {
      if (prev.open === rightPanelOpen) return prev;
      seqRef.current += 1;
      return { open: rightPanelOpen, at: seqRef.current };
    });
  }, [rightPanelOpen]);

  const effectiveRightState: PanelState =
    rightPanelOpen === undefined
      ? rightState
      : { open: rightPanelOpen, at: rightState.at || 2 };

  const [historyState, setHistoryState] = useState<{ items: AppView[]; index: number }>({
    items: [activeView],
    index: 0,
  });
  const navigatingHistoryRef = useRef<boolean>(false);
  const lastNonSettingsViewRef = useRef<AppView>(
    activeView === "settings" ? "chat" : activeView,
  );

  useEffect(() => {
    if (activeView !== "settings") {
      lastNonSettingsViewRef.current = activeView;
    }
    if (navigatingHistoryRef.current) {
      navigatingHistoryRef.current = false;
      return;
    }
    setHistoryState((prev) => {
      if (prev.items[prev.index] === activeView) {
        return prev;
      }
      const nextItems = prev.items.slice(0, prev.index + 1);
      nextItems.push(activeView);
      return { items: nextItems, index: nextItems.length - 1 };
    });
  }, [activeView]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleResize = () => setViewport(window.innerWidth);
    const handleFullscreen = () => setIsFullscreen(Boolean(document.fullscreenElement));
    handleFullscreen();
    window.addEventListener("resize", handleResize);
    document.addEventListener("fullscreenchange", handleFullscreen);
    return () => {
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("fullscreenchange", handleFullscreen);
    };
  }, []);

  const handleToggleSidebar = useCallback(() => {
    seqRef.current += 1;
    const at = seqRef.current;
    setSidebarState((prev) => ({ open: !prev.open, at }));
  }, []);

  const handleToggleRightPanel = useCallback(() => {
    seqRef.current += 1;
    const at = seqRef.current;
    const nextOpen = !(rightPanelOpen ?? rightState.open);
    setRightState({ open: nextOpen, at });
    onRightPanelOpenChange?.(nextOpen);
  }, [onRightPanelOpenChange, rightPanelOpen, rightState.open]);

  const handleNewChat = useCallback(() => {
    bridge.setShared("kripton.session", null);
    bridge.setShared("chat.session", null);
    onNavigate("chat");
  }, [bridge, onNavigate]);

  const handleSelectSession = useCallback(
    (id: string) => {
      bridge.setShared("kripton.session", id);
      bridge.setShared("chat.session", id);
      onNavigate("chat");
    },
    [bridge, onNavigate],
  );

  const handleBack = useCallback(() => {
    if (historyState.index <= 0) return;
    const targetIndex = historyState.index - 1;
    navigatingHistoryRef.current = true;
    setHistoryState((prev) => ({ ...prev, index: targetIndex }));
    onNavigate(historyState.items[targetIndex]);
  }, [historyState, onNavigate]);

  const handleForward = useCallback(() => {
    if (historyState.index >= historyState.items.length - 1) return;
    const targetIndex = historyState.index + 1;
    navigatingHistoryRef.current = true;
    setHistoryState((prev) => ({ ...prev, index: targetIndex }));
    onNavigate(historyState.items[targetIndex]);
  }, [historyState, onNavigate]);

  const handleToggleSettings = useCallback(() => {
    setPaletteOpen(false);
    onNavigate(resolveSettingsToggleView(activeView, lastNonSettingsViewRef.current));
  }, [activeView, onNavigate]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.defaultPrevented) return;
      if (matchesShortcut(event, "Mod+K", isMac)) {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (matchesShortcut(event, "Mod+N", isMac)) {
        event.preventDefault();
        handleNewChat();
      } else if (matchesShortcut(event, "Mod+,", isMac)) {
        event.preventDefault();
        handleToggleSettings();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleNewChat, handleToggleSettings, isMac]);

  const fit = computeLayoutFit({
    viewport,
    sidebar: sidebarState,
    right: { open: effectiveRightState.open && Boolean(rightPanel), at: effectiveRightState.at },
    files: CLOSED_FILES,
    expanded: rightPanelExpanded,
    sidebarWidth,
  });

  const rightActive = fit.right && Boolean(rightPanel);
  const [rightMounted, setRightMounted] = useState<boolean>(rightActive);
  const [rightVisualOpen, setRightVisualOpen] = useState<boolean>(rightActive);

  useEffect(() => {
    if (fit.narrowTakeover) {
      setRightMounted(rightActive);
      setRightVisualOpen(rightActive);
      return undefined;
    }

    if (rightActive) {
      setRightMounted(true);
      if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
        let innerRaf = 0;
        const outerRaf = window.requestAnimationFrame(() => {
          innerRaf = window.requestAnimationFrame(() => setRightVisualOpen(true));
        });
        return () => {
          window.cancelAnimationFrame(outerRaf);
          if (innerRaf) window.cancelAnimationFrame(innerRaf);
        };
      }
      setRightVisualOpen(true);
      return undefined;
    }

    setRightVisualOpen(false);
    if (typeof window !== "undefined") {
      const timer = window.setTimeout(() => setRightMounted(false), 280);
      return () => window.clearTimeout(timer);
    }
    setRightMounted(false);
    return undefined;
  }, [rightActive, fit.narrowTakeover]);

  const availableSidebarRoom =
    viewport -
    FIT_POLICY_CONSTANTS.chatPanelMin -
    (rightActive ? FIT_POLICY_CONSTANTS.rightPaneMin : 0);
  const effectiveSidebarMax = Math.max(
    FIT_POLICY_CONSTANTS.sidebarMin,
    Math.min(FIT_POLICY_CONSTANTS.sidebarMax, availableSidebarRoom),
  );
  const effectiveSidebarWidth = Math.max(
    FIT_POLICY_CONSTANTS.sidebarMin,
    Math.min(sidebarWidth, fit.sidebarLimit || FIT_POLICY_CONSTANTS.sidebarDefault),
  );
  const availableRightRoom = Math.max(
    FIT_POLICY_CONSTANTS.rightPaneMin,
    viewport -
      FIT_POLICY_CONSTANTS.chatPanelMin -
      (fit.sidebar ? effectiveSidebarWidth : 0),
  );
  const effectiveRightWidth = rightPanelExpanded
    ? availableRightRoom
    : Math.max(
        FIT_POLICY_CONSTANTS.rightPaneMin,
        Math.min(rightWidth, availableRightRoom),
      );

  return (
    <div
      className="zr-shell"
      data-wallpaper={hasWallpaper ? "true" : undefined}
      data-sidebar-open={fit.sidebar ? "true" : "false"}
      data-right-open={rightActive ? "true" : "false"}
      data-takeover={fit.narrowTakeover ? "true" : undefined}
    >
      <TitleBar
        activeView={activeView}
        sidebarOpen={fit.sidebar}
        onToggleSidebar={handleToggleSidebar}
        canGoBack={historyState.index > 0}
        canGoForward={historyState.index < historyState.items.length - 1}
        onBack={handleBack}
        onForward={handleForward}
        rightPanelOpen={rightActive}
        onToggleRightPanel={handleToggleRightPanel}
        hasWallpaper={hasWallpaper}
        isFullscreen={isFullscreen}
        isMac={isMac}
        onNewChat={handleNewChat}
        onOpenCommandPalette={() => setPaletteOpen(true)}
        onOpenAppshots={onOpenAppshots}
        onNavigate={onNavigate}
      />

      <div className="zr-shell__body">
        <ResizableSplit
          side="left"
          width={effectiveSidebarWidth}
          min={FIT_POLICY_CONSTANTS.sidebarMin}
          max={effectiveSidebarMax}
          onResize={setSidebarWidth}
          ariaLabel={t("ds.sidebar.resize")}
          collapsed={!fit.sidebar}
          className="zr-shell__sidebar-split"
        >
          <Sidebar
            activeView={activeView}
            onNavigate={onNavigate}
            onNewChat={handleNewChat}
            onOpenSearch={() => setPaletteOpen(true)}
            sessions={sessions}
            activeSessionId={activeSessionId}
            onSelectSession={handleSelectSession}
            account={account}
            isMac={isMac}
          />
        </ResizableSplit>

        <main
          className="zr-shell__main"
          data-view={activeView}
          data-wallpaper={wallpaper ? "true" : undefined}
        >
          {wallpaper}
          <div className="zr-shell__content">{children}</div>
        </main>

        {rightPanel && (fit.narrowTakeover ? fit.right : rightMounted) ? (
          <NarrowTakeoverContext.Provider value={fit.narrowTakeover}>
            {fit.narrowTakeover ? (
              <aside
                className="zr-shell__right"
                aria-label="Right panel"
                data-takeover="true"
              >
                {rightPanel}
              </aside>
            ) : (
              <ResizableSplit
                side="right"
                width={effectiveRightWidth}
                min={FIT_POLICY_CONSTANTS.rightPaneMin}
                max={availableRightRoom}
                onResize={setRightWidth}
                ariaLabel="Resize right panel"
                disabled={rightPanelExpanded}
                collapsed={!rightVisualOpen}
                className="zr-shell__right-split"
              >
                <aside className="zr-shell__right" aria-label="Right panel">
                  {rightPanel}
                </aside>
              </ResizableSplit>
            )}
          </NarrowTakeoverContext.Provider>
        ) : null}
      </div>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        sessions={sessions}
        isMac={isMac}
        onNewChat={handleNewChat}
        onNavigate={onNavigate}
        onSelectSession={handleSelectSession}
        onToggleSidebar={handleToggleSidebar}
        onToggleRightPanel={handleToggleRightPanel}
        onOpenAppshots={onOpenAppshots}
      />
    </div>
  );
}
