import React from "react";
import { Icon, IconButton, Tabs, type TabItem } from "../../ds";
import { useNarrowTakeover } from "../../shell/AppShell";
import { FilesPane } from "./FilesPane";
import "./panel.css";

export type PanelTabId = "files" | "git" | "pr" | "terminal" | "browser";

export interface RightPanelProps {
  open: boolean;
  activeTab: PanelTabId;
  expanded: boolean;
  selectedPrId?: string;
  onTabChange: (tab: PanelTabId) => void;
  onToggleExpand: () => void;
  onClose: () => void;
  slots?: Partial<Record<PanelTabId, React.ReactNode>>;
  onOpenDiff?: (path: string) => void;
  narrowTakeover?: boolean;
  className?: string;
}

const PANEL_TABS: Array<TabItem<PanelTabId>> = [
  { value: "files", label: "Files", icon: "folder" },
  { value: "git", label: "Git", icon: "git-branch" },
  { value: "pr", label: "PR", icon: "pull-request" },
  { value: "terminal", label: "Terminal", icon: "terminal" },
  { value: "browser", label: "Browser", icon: "global" },
];

interface PlaceholderConfig {
  icon: string;
  title: string;
  description: string;
}

function getPlaceholderMeta(tab: Exclude<PanelTabId, "files">, selectedPrId?: string): PlaceholderConfig {
  switch (tab) {
    case "git":
      return {
        icon: "git-branch",
        title: "Source control",
        description: "Stage, inspect diffs, switch branches, and commit workspace changes.",
      };
    case "pr":
      return {
        icon: "pull-request",
        title: selectedPrId ? `Pull request #${selectedPrId}` : "Pull request",
        description: "Review threads, status checks, and merge controls.",
      };
    case "terminal":
      return {
        icon: "terminal",
        title: "Terminal",
        description: "Run commands against the local virtual workspace.",
      };
    case "browser":
      return {
        icon: "global",
        title: "Browser preview",
        description: "Inspect running local preview servers and live pages.",
      };
  }
}

export function RightPanel({
  open,
  activeTab,
  expanded,
  selectedPrId,
  onTabChange,
  onToggleExpand,
  onClose,
  slots,
  onOpenDiff,
  narrowTakeover,
  className,
}: RightPanelProps): React.JSX.Element | null {
  const contextTakeover = useNarrowTakeover();
  const effectiveTakeover = narrowTakeover ?? contextTakeover;

  if (!open) {
    return null;
  }

  let body: React.ReactNode;
  if (slots && slots[activeTab] !== undefined) {
    body = slots[activeTab];
  } else if (activeTab === "files") {
    body = <FilesPane onOpenDiff={onOpenDiff} />;
  } else {
    const meta = getPlaceholderMeta(activeTab, selectedPrId);
    body = (
      <div className="zr-panel-placeholder" data-placeholder={activeTab}>
        <div className="zr-panel-placeholder__icon">
          <Icon name={meta.icon} size={18} />
        </div>
        <h3 className="zr-panel-placeholder__title">{meta.title}</h3>
        <p className="zr-panel-placeholder__desc">{meta.description}</p>
      </div>
    );
  }

  const rootClass = className ? `zr-right-panel ${className}` : "zr-right-panel";

  return (
    <section
      className={rootClass}
      aria-label="Workspace panel"
      data-tab={activeTab}
      data-expanded={expanded ? "true" : "false"}
      data-takeover={effectiveTakeover ? "true" : "false"}
      data-selected-pr={selectedPrId}
    >
      <header className="zr-right-panel__header">
        <Tabs<PanelTabId>
          value={activeTab}
          onChange={onTabChange}
          items={PANEL_TABS}
          variant="pill"
          ariaLabel="Right panel tabs"
          className="zr-right-panel__tabs"
        />
        <div className="zr-right-panel__actions">
          <IconButton
            icon={expanded ? "collapse-arrows" : "expand-arrows"}
            label={expanded ? "Restore panel width" : "Expand panel"}
            size="sm"
            active={expanded}
            onClick={onToggleExpand}
          />
          <IconButton
            icon="close-thin"
            label="Close right panel"
            size="sm"
            onClick={onClose}
          />
        </div>
      </header>

      <div
        role="tabpanel"
        tabIndex={0}
        className="zr-right-panel__body"
        aria-label={`${activeTab} panel`}
      >
        {body}
      </div>
    </section>
  );
}
