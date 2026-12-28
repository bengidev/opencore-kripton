import React, { useMemo, useState } from "react";
import { useBridge, useShared } from "../bridge/client";
import type { AccountState, PullRequestRecord, SessionRecord } from "../bridge/types";
import { getBrand, type BrandMode } from "../config/brand";
import { Avatar, Badge, Icon, IconButton, ScrollArea } from "../ds";
import { useT } from "../i18n";
import { PrStatusBadge } from "../plugins/github/PrStatusBadge";
import { resolveSessionPrBadge } from "../plugins/github/githubUtils";
import "../plugins/github/github.css";
import type { AppView } from "./AppShell";
import { formatShortcut } from "./shortcuts";

const DEFAULT_GITHUB: { pulls?: PullRequestRecord[] } = { pulls: [] };
const EMPTY_PULLS: PullRequestRecord[] = [];

const PROMO_DISMISSED_KEY = "ok.kripton.promo.dismissed";

function readPromoDismissed(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  try {
    return window.localStorage.getItem(PROMO_DISMISSED_KEY) === "1";
  } catch {
    return false;
  }
}

function writePromoDismissed(dismissed: boolean): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    if (dismissed) {
      window.localStorage.setItem(PROMO_DISMISSED_KEY, "1");
    } else {
      window.localStorage.removeItem(PROMO_DISMISSED_KEY);
    }
  } catch {
    // Ignore storage quota or sandbox errors
  }
}

export interface SidebarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onNewChat: () => void;
  onOpenSearch: () => void;
  sessions: SessionRecord[];
  activeSessionId: string | null;
  onSelectSession: (id: string) => void;
  account: AccountState;
  isMac: boolean;
  brandMode?: BrandMode;
}

export function Sidebar({
  activeView,
  onNavigate,
  onNewChat,
  onOpenSearch,
  sessions,
  activeSessionId,
  onSelectSession,
  account,
  isMac,
  brandMode,
}: SidebarProps): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const [promoDismissed, setPromoDismissed] = useState<boolean>(readPromoDismissed);
  const githubShared = useShared<{ pulls?: PullRequestRecord[] }>("github", DEFAULT_GITHUB);
  const pulls = Array.isArray(githubShared.pulls) ? githubShared.pulls : EMPTY_PULLS;

  const visibleSessions = useMemo(
    () =>
      sessions
        .filter((session) => !session.archived)
        .slice()
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [sessions],
  );

  const activeCount = useMemo(
    () =>
      visibleSessions.filter(
        (s) => s.status === "working" || s.status === "input" || s.status === "approval",
      ).length,
    [visibleSessions],
  );

  const accountLabel =
    account.state === "signed_in" && account.name ? account.name : t("shell.sidebar.local");

  const brand = getBrand(brandMode);

  const handleDismissPromo = () => {
    setPromoDismissed(true);
    writePromoDismissed(true);
  };

  const handleStarClick = () => {
    void bridge.call("open_url", brand.repoUrl).catch(() => {});
  };

  return (
    <aside className="zr-sidebar" aria-label="Sidebar">
      <nav className="zr-sidebar__nav" aria-label="Primary navigation">
        <button type="button" className="zr-sidebar__item" onClick={onNewChat}>
          <span className="zr-sidebar__item-main">
            <Icon name="plus" size={15} className="zr-sidebar__item-icon" />
            <span className="zr-sidebar__item-label">{t("ds.sidebar.new_chat")}</span>
          </span>
          <kbd className="zr-sidebar__kbd">{formatShortcut("Mod+N", isMac)}</kbd>
        </button>

        <button type="button" className="zr-sidebar__item" onClick={onOpenSearch}>
          <span className="zr-sidebar__item-main">
            <Icon name="search" size={15} className="zr-sidebar__item-icon" />
            <span className="zr-sidebar__item-label">{t("ds.sidebar.search")}</span>
          </span>
          <kbd className="zr-sidebar__kbd">{formatShortcut("Mod+K", isMac)}</kbd>
        </button>

        <button
          type="button"
          className="zr-sidebar__item"
          data-active={activeView === "pulls" ? "true" : undefined}
          onClick={() => onNavigate("pulls")}
        >
          <span className="zr-sidebar__item-main">
            <Icon name="pull-request" size={15} className="zr-sidebar__item-icon" />
            <span className="zr-sidebar__item-label">Pull requests</span>
          </span>
        </button>
      </nav>

      <ScrollArea orientation="vertical" className="zr-sidebar__scroll">
        {visibleSessions.length === 0 ? (
          <div className="zr-sidebar__empty">{t("ds.sidebar.empty")}</div>
        ) : (
          <ul className="zr-sidebar__sessions" aria-label={t("ds.sidebar.sessions")}>
            {visibleSessions.map((session) => {
              const selected = activeView === "chat" && session.id === activeSessionId;
              const prBadge = resolveSessionPrBadge(session, pulls);
              return (
                <li key={session.id}>
                  <button
                    type="button"
                    className="zr-sidebar__session"
                    data-active={selected ? "true" : undefined}
                    onClick={() => onSelectSession(session.id)}
                  >
                    <span
                      className={`zr-sidebar__status zr-sidebar__status--${session.status}`}
                      aria-hidden="true"
                    />
                    <span className="zr-sidebar__session-title">{session.title}</span>
                    {prBadge ? (
                      <PrStatusBadge
                        state={prBadge.state}
                        number={prBadge.number}
                        className="zr-sidebar__pr-badge"
                      />
                    ) : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="zr-sidebar__activity">
          <span className="zr-sidebar__section-label">{t("ds.sidebar.activity")}</span>
          {activeCount > 0 ? (
            <Badge tone="accent" size="sm" dot>
              {activeCount}
            </Badge>
          ) : null}
        </div>
      </ScrollArea>

      <div className="zr-sidebar__footer">
        {!promoDismissed ? (
          <div className="zr-promo-pill">
            <button type="button" className="zr-promo-pill__cta" onClick={handleStarClick}>
              <Icon name="star-bold" size={14} className="zr-promo-pill__star" />
              <span>{t("shell.sidebar.star")}</span>
            </button>
            <IconButton
              icon="close-thin"
              label="Dismiss"
              size="sm"
              className="zr-promo-pill__close"
              onClick={handleDismissPromo}
            />
          </div>
        ) : null}

        <div className="zr-sidebar__account">
          <button
            type="button"
            className="zr-sidebar__account-btn"
            onClick={() => onNavigate("settings")}
          >
            <Avatar name={accountLabel} size={24} className="zr-sidebar__avatar" />
            <span className="zr-sidebar__account-name">{accountLabel}</span>
          </button>
          <IconButton
            icon="settings"
            label={t("ds.sidebar.settings")}
            size="sm"
            active={activeView === "settings"}
            className="zr-sidebar__settings-btn"
            onClick={() => onNavigate("settings")}
          />
        </div>
      </div>
    </aside>
  );
}
