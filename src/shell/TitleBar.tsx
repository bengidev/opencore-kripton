import React, { useRef, useState } from "react";
import { ContextMenu, IconButton, type ContextMenuItem } from "../ds";
import { useT } from "../i18n";
import type { AppView } from "./AppShell";
import { formatShortcut } from "./shortcuts";

export interface TitleBarProps {
  activeView: AppView;
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onBack: () => void;
  onForward: () => void;
  rightPanelOpen: boolean;
  onToggleRightPanel: () => void;
  hasWallpaper: boolean;
  isFullscreen?: boolean;
  isMac: boolean;
  onNewChat: () => void;
  onOpenCommandPalette: () => void;
  onOpenAppshots?: () => void;
  onNavigate: (view: AppView) => void;
}

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function TitleBar({
  activeView,
  sidebarOpen,
  onToggleSidebar,
  canGoBack,
  canGoForward,
  onBack,
  onForward,
  rightPanelOpen,
  onToggleRightPanel,
  hasWallpaper,
  isFullscreen = false,
  isMac,
  onNewChat,
  onOpenCommandPalette,
  onOpenAppshots,
  onNavigate,
}: TitleBarProps): React.JSX.Element {
  const t = useT();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ x: number; y: number }>({ x: 88, y: 38 });
  const moreBtnRef = useRef<HTMLButtonElement>(null);

  const showSimulatedLights = !isTauriRuntime() && !isFullscreen;

  const openMoreMenu = () => {
    if (menuOpen) {
      setMenuOpen(false);
      return;
    }
    const rect = moreBtnRef.current?.getBoundingClientRect();
    if (rect) {
      setMenuPos({ x: Math.round(rect.left), y: Math.round(rect.bottom + 4) });
    }
    setMenuOpen(true);
  };

  const menuItems: ContextMenuItem[] = [
    {
      id: "new-chat",
      label: t("ds.sidebar.new_chat"),
      icon: "plus",
      shortcut: formatShortcut("Mod+N", isMac),
      onSelect: onNewChat,
    },
    {
      id: "search",
      label: t("ds.command_palette.label"),
      icon: "search",
      shortcut: formatShortcut("Mod+K", isMac),
      onSelect: onOpenCommandPalette,
    },
    { id: "sep-views", type: "separator", label: "" },
    { id: "heading-views", type: "heading", label: "Views" },
    {
      id: "view-chat",
      label: t("shell.sidebar.chats"),
      icon: "chat-round-line",
      disabled: activeView === "chat",
      onSelect: () => onNavigate("chat"),
    },
    {
      id: "view-pulls",
      label: "Pull requests",
      icon: "pull-request",
      disabled: activeView === "pulls",
      onSelect: () => onNavigate("pulls"),
    },
    {
      id: "view-plugins",
      label: "Plugins",
      icon: "plug-circle",
      disabled: activeView === "plugins",
      onSelect: () => onNavigate("plugins"),
    },
    {
      id: "view-templates",
      label: "Templates",
      icon: "document",
      disabled: activeView === "templates",
      onSelect: () => onNavigate("templates"),
    },
    {
      id: "view-themes",
      label: "Themes",
      icon: "palette",
      disabled: activeView === "themes",
      onSelect: () => onNavigate("themes"),
    },
    {
      id: "view-settings",
      label: t("ds.sidebar.settings"),
      icon: "settings",
      shortcut: formatShortcut("Mod+,", isMac),
      disabled: activeView === "settings",
      onSelect: () => onNavigate("settings"),
    },
    { id: "sep-layout", type: "separator", label: "" },
    {
      id: "toggle-sidebar",
      label: t("ds.title_bar.toggle_sidebar"),
      icon: "split-columns",
      onSelect: onToggleSidebar,
    },
    {
      id: "toggle-right",
      label: "Toggle right panel",
      icon: "split-columns",
      onSelect: onToggleRightPanel,
    },
    ...(onOpenAppshots
      ? [
          {
            id: "open-appshots",
            label: "Appshots",
            icon: "gallery",
            onSelect: onOpenAppshots,
          } satisfies ContextMenuItem,
        ]
      : []),
  ];

  return (
    <header
      className="zr-titlebar"
      data-tauri-drag-region=""
      data-wallpaper={hasWallpaper ? "true" : undefined}
      data-fullscreen={isFullscreen ? "true" : undefined}
    >
      <div className="zr-titlebar__left" data-tauri-drag-region="">
        {showSimulatedLights ? (
          <div className="zr-titlebar__lights" aria-hidden="true">
            <span className="zr-titlebar__light zr-titlebar__light--close" />
            <span className="zr-titlebar__light zr-titlebar__light--minimize" />
            <span className="zr-titlebar__light zr-titlebar__light--zoom" />
          </div>
        ) : null}

        <div className="zr-titlebar__controls" data-no-drag="">
          <IconButton
            icon="split-columns"
            label={t("ds.title_bar.toggle_sidebar")}
            size="sm"
            active={sidebarOpen}
            className="zr-titlebar__btn"
            onClick={onToggleSidebar}
          />
          <div className="zr-titlebar__group">
            <IconButton
              icon="arrow-left"
              label="Back"
              size="sm"
              disabled={!canGoBack}
              className="zr-titlebar__btn"
              onClick={onBack}
            />
            <IconButton
              icon="arrow-right"
              label={t("ds.title_bar.forward")}
              size="sm"
              disabled={!canGoForward}
              className="zr-titlebar__btn"
              onClick={onForward}
            />
          </div>
          <IconButton
            ref={moreBtnRef}
            icon="more-horizontal"
            label="More actions"
            size="sm"
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            className="zr-titlebar__btn"
            onClick={openMoreMenu}
          />
        </div>
      </div>

      <div className="zr-titlebar__spacer" data-tauri-drag-region="" />

      <div className="zr-titlebar__right" data-tauri-drag-region="">
        <div
          className={
            hasWallpaper
              ? "zr-titlebar__actions zr-titlebar__actions-island"
              : "zr-titlebar__actions"
          }
          data-no-drag=""
        >
          <IconButton
            icon="split-columns"
            label="Toggle right panel"
            size="sm"
            active={rightPanelOpen}
            className="zr-titlebar__btn"
            onClick={onToggleRightPanel}
          />
        </div>
      </div>

      <ContextMenu
        open={menuOpen}
        x={menuPos.x}
        y={menuPos.y}
        items={menuItems}
        onClose={() => setMenuOpen(false)}
        ariaLabel="Shell actions"
      />
    </header>
  );
}
