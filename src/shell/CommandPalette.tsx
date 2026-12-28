import React, { useEffect, useMemo, useRef, useState } from "react";
import type { SessionRecord } from "../bridge/types";
import { Icon, Input, Modal, ScrollArea } from "../ds";
import { useT } from "../i18n";
import type { AppView } from "./AppShell";
import { formatShortcut } from "./shortcuts";

interface PaletteItem {
  id: string;
  group: "commands" | "sessions";
  label: string;
  description?: string;
  icon: string;
  shortcut?: string;
  onSelect: () => void;
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  sessions: SessionRecord[];
  isMac: boolean;
  onNewChat: () => void;
  onNavigate: (view: AppView) => void;
  onSelectSession: (id: string) => void;
  onToggleSidebar: () => void;
  onToggleRightPanel: () => void;
  onOpenAppshots?: () => void;
}

export function CommandPalette({
  open,
  onClose,
  sessions,
  isMac,
  onNewChat,
  onNavigate,
  onSelectSession,
  onToggleSidebar,
  onToggleRightPanel,
  onOpenAppshots,
}: CommandPaletteProps): React.JSX.Element {
  const t = useT();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery("");
      setActiveIndex(0);
      const id = window.setTimeout(() => inputRef.current?.focus(), 0);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [open]);

  const allItems = useMemo<PaletteItem[]>(() => {
    const commands: PaletteItem[] = [
      {
        id: "cmd-new-chat",
        group: "commands",
        label: t("ds.sidebar.new_chat"),
        icon: "plus",
        shortcut: formatShortcut("Mod+N", isMac),
        onSelect: onNewChat,
      },
      {
        id: "cmd-pulls",
        group: "commands",
        label: "Pull requests",
        icon: "pull-request",
        onSelect: () => onNavigate("pulls"),
      },
      {
        id: "cmd-plugins",
        group: "commands",
        label: "Plugins",
        icon: "plug-circle",
        onSelect: () => onNavigate("plugins"),
      },
      {
        id: "cmd-templates",
        group: "commands",
        label: "Templates",
        icon: "document",
        onSelect: () => onNavigate("templates"),
      },
      {
        id: "cmd-themes",
        group: "commands",
        label: "Themes",
        icon: "palette",
        onSelect: () => onNavigate("themes"),
      },
      {
        id: "cmd-settings",
        group: "commands",
        label: t("ds.sidebar.settings"),
        icon: "settings",
        shortcut: formatShortcut("Mod+,", isMac),
        onSelect: () => onNavigate("settings"),
      },
      {
        id: "cmd-toggle-sidebar",
        group: "commands",
        label: t("ds.title_bar.toggle_sidebar"),
        icon: "split-columns",
        onSelect: onToggleSidebar,
      },
      {
        id: "cmd-toggle-right",
        group: "commands",
        label: "Toggle right panel",
        icon: "split-columns",
        onSelect: onToggleRightPanel,
      },
      ...(onOpenAppshots
        ? [
            {
              id: "cmd-appshots",
              group: "commands" as const,
              label: "Appshots",
              description: "Capture preview & permissions",
              icon: "gallery",
              onSelect: onOpenAppshots,
            },
          ]
        : []),
    ];

    const sessionItems: PaletteItem[] = sessions
      .filter((session) => !session.archived)
      .slice()
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .map((session) => ({
        id: `session-${session.id}`,
        group: "sessions",
        label: session.title,
        description: session.branch ?? session.model,
        icon: "chat-round-line",
        onSelect: () => onSelectSession(session.id),
      }));

    return [...commands, ...sessionItems];
  }, [
    isMac,
    onNavigate,
    onNewChat,
    onOpenAppshots,
    onSelectSession,
    onToggleRightPanel,
    onToggleSidebar,
    sessions,
    t,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.description?.toLowerCase().includes(q) ?? false),
    );
  }, [allItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const runItem = (item: PaletteItem | undefined) => {
    if (!item) return;
    item.onSelect();
    onClose();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (filtered.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((idx) => (idx + 1) % filtered.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((idx) => (idx <= 0 ? filtered.length - 1 : idx - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      runItem(filtered[activeIndex] ?? filtered[0]);
    }
  };

  const commandResults = filtered.filter((item) => item.group === "commands");
  const sessionResults = filtered.filter((item) => item.group === "sessions");

  const activeItem = filtered[activeIndex];
  const activeOptionId = activeItem ? `zr-palette-opt-${activeItem.id}` : undefined;

  const renderRow = (item: PaletteItem) => {
    const flatIdx = filtered.indexOf(item);
    const active = flatIdx === activeIndex;
    return (
      <button
        key={item.id}
        id={`zr-palette-opt-${item.id}`}
        type="button"
        role="option"
        aria-selected={active}
        className="zr-palette__row"
        data-active={active ? "true" : undefined}
        onMouseEnter={() => setActiveIndex(flatIdx)}
        onClick={() => runItem(item)}
      >
        <span className="zr-palette__row-main">
          <Icon name={item.icon} size={15} className="zr-palette__row-icon" />
          <span className="zr-palette__row-text">
            <span className="zr-palette__row-label">{item.label}</span>
            {item.description ? (
              <span className="zr-palette__row-desc">{item.description}</span>
            ) : null}
          </span>
        </span>
        {item.shortcut ? <kbd className="zr-palette__shortcut">{item.shortcut}</kbd> : null}
      </button>
    );
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      instant={true}
      ariaLabel={t("ds.command_palette.label")}
      className="zr-palette-modal"
    >
      <div className="zr-palette" onKeyDown={handleKeyDown}>
        <div className="zr-palette__search">
          <Input
            ref={inputRef}
            icon="search"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            placeholder={t("ds.command_palette.placeholder")}
            aria-label={t("ds.command_palette.search")}
            aria-activedescendant={activeOptionId}
            className="zr-palette__input"
          />
        </div>

        <ScrollArea orientation="vertical" className="zr-palette__list">
          {filtered.length === 0 ? (
            <div className="zr-palette__empty">{t("ds.command_palette.empty.no_matches")}</div>
          ) : (
            <div role="listbox" aria-label={t("ds.command_palette.label")}>
              {commandResults.length > 0 ? (
                <div className="zr-palette__group">
                  <div className="zr-palette__group-title">
                    {t("ds.command_palette.scope.commands")}
                  </div>
                  {commandResults.map(renderRow)}
                </div>
              ) : null}
              {sessionResults.length > 0 ? (
                <div className="zr-palette__group">
                  <div className="zr-palette__group-title">
                    {t("ds.command_palette.scope.sessions")}
                  </div>
                  {sessionResults.map(renderRow)}
                </div>
              ) : null}
            </div>
          )}
        </ScrollArea>

        <div className="zr-palette__footer">
          <span>
            <kbd>↑↓</kbd> {t("ds.command_palette.navigate")}
          </span>
          <span>
            <kbd>↵</kbd> {t("ds.command_palette.verb.open")}
          </span>
          <span>
            <kbd>esc</kbd> {t("ds.command_palette.close")}
          </span>
        </div>
      </div>
    </Modal>
  );
}
