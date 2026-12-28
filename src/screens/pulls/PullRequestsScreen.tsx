import React, { useCallback, useMemo, useState } from "react";
import { useBridge, useShared } from "../../bridge/client";
import type { ProjectRecord, PullRequestRecord } from "../../bridge/types";
import { Badge, Icon, IconButton, Popover, ScrollArea, Tabs } from "../../ds";
import {
  filterPullRequests,
  formatRelativeTime,
  getChecksIcon,
  getPullStateIcon,
  type PullsTab,
} from "./pullsState";
import "./pulls.css";

export interface PullRequestsScreenProps {
  selectedPrId?: string;
  onSelectPr?: (prId: string) => void;
}

interface GithubSharedState {
  connected?: boolean;
  user?: string | null;
  pulls?: PullRequestRecord[];
}

const DEFAULT_GITHUB: GithubSharedState = {
  connected: false,
  user: null,
  pulls: [],
};

const TAB_ITEMS: Array<{ value: PullsTab; label: string }> = [
  { value: "authored", label: "Authored" },
  { value: "reviewing", label: "Reviewing" },
  { value: "all", label: "All" },
];

export function PullRequestsScreen({
  selectedPrId,
  onSelectPr,
}: PullRequestsScreenProps): React.JSX.Element {
  const bridge = useBridge();
  const activeProjectId = useShared<string | null>("kripton.project", null);
  const githubShared = useShared<GithubSharedState>("github", DEFAULT_GITHUB);

  const [tab, setTab] = useState<PullsTab>("authored");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  const projects = useMemo<ProjectRecord[]>(() => {
    try {
      const result = bridge.callSync<ProjectRecord[]>("projects.folders");
      return Array.isArray(result) ? result : [];
    } catch {
      return [];
    }
  }, [bridge, activeProjectId]);

  const activeProject = useMemo(
    () => (activeProjectId ? projects.find((p) => p.id === activeProjectId) ?? null : null),
    [projects, activeProjectId],
  );

  const allPulls = useMemo<PullRequestRecord[]>(() => {
    if (Array.isArray(githubShared.pulls) && githubShared.pulls.length > 0) {
      return githubShared.pulls;
    }
    try {
      const loaded = bridge.callSync<{ pulls?: PullRequestRecord[] }>("github.load");
      return Array.isArray(loaded?.pulls) ? loaded.pulls : [];
    } catch {
      return [];
    }
  }, [bridge, githubShared.pulls, refreshTick]);

  const visiblePulls = useMemo(
    () => filterPullRequests(allPulls, activeProjectId, tab),
    [allPulls, activeProjectId, tab],
  );

  const handleRefresh = useCallback(() => {
    setRefreshing(true);
    void bridge
      .call("github.load")
      .catch(() => undefined)
      .finally(() => {
        setRefreshing(false);
        setRefreshTick((tick) => tick + 1);
      });
  }, [bridge]);

  const handleSelectProject = useCallback(
    (projectId: string | null) => {
      bridge.setShared("kripton.project", projectId);
      setPickerOpen(false);
    },
    [bridge],
  );

  return (
    <section className="zr-pulls" aria-label="Pull requests">
      <header className="zr-pulls__header">
        <div className="zr-pulls__heading-block">
          <h1 className="zr-pulls__title">Pull requests</h1>
          <div className="zr-pulls__project-row">
            <Popover
              open={pickerOpen}
              onOpenChange={setPickerOpen}
              align="start"
              trigger={
                <button
                  type="button"
                  className="zr-pulls__project-trigger"
                  aria-expanded={pickerOpen}
                >
                  <Icon name="folder" size={14} />
                  <span>{activeProject ? activeProject.name : "Choose a project"}</span>
                </button>
              }
            >
              <div className="zr-pulls__project-menu" role="menu" aria-label="Projects">
                <button
                  type="button"
                  role="menuitem"
                  className="zr-pulls__project-option"
                  data-selected={activeProjectId === null ? "true" : undefined}
                  onClick={() => handleSelectProject(null)}
                >
                  <span>No project</span>
                  {activeProjectId === null ? <Icon name="check" size={14} /> : null}
                </button>
                {projects.length === 0 ? (
                  <div className="zr-pulls__project-empty">No projects added yet.</div>
                ) : (
                  projects.map((project) => {
                    const selected = project.id === activeProjectId;
                    return (
                      <button
                        key={project.id}
                        type="button"
                        role="menuitem"
                        className="zr-pulls__project-option"
                        data-selected={selected ? "true" : undefined}
                        onClick={() => handleSelectProject(project.id)}
                      >
                        <span className="zr-pulls__project-option-name">{project.name}</span>
                        {selected ? <Icon name="check" size={14} /> : null}
                      </button>
                    );
                  })
                )}
              </div>
            </Popover>

            <span className="zr-pulls__project-hint">
              {activeProject?.repo
                ? activeProject.repo
                : "Open pull requests in a project's repository on GitHub."}
            </span>
          </div>
        </div>

        <IconButton
          icon="refresh"
          label="Refresh"
          size="md"
          className={refreshing ? "zr-pulls__refresh zr-pulls__refresh--spinning" : "zr-pulls__refresh"}
          onClick={handleRefresh}
        />
      </header>

      <div className="zr-pulls__tabs-bar">
        <Tabs
          value={tab}
          onChange={setTab}
          variant="underline"
          ariaLabel="Pull request filters"
          className="zr-pulls__tabs"
          items={TAB_ITEMS}
        />
      </div>

      {!activeProjectId ? (
        <div className="zr-pulls__empty">
          <div className="zr-pulls__empty-card">
            <Icon name="pull-request" size={20} className="zr-pulls__empty-icon" />
          </div>
          <h2 className="zr-pulls__empty-title">Choose a project</h2>
          <p className="zr-pulls__empty-desc">Choose a project to see its pull requests.</p>
        </div>
      ) : visiblePulls.length === 0 ? (
        <div className="zr-pulls__empty">
          <div className="zr-pulls__empty-card">
            <Icon name="pull-request" size={20} className="zr-pulls__empty-icon" />
          </div>
          <h2 className="zr-pulls__empty-title">No pull requests</h2>
          <p className="zr-pulls__empty-desc">
            No {tab === "all" ? "" : `${tab} `}pull requests found for{" "}
            {activeProject?.name ?? "this project"}.
          </p>
        </div>
      ) : (
        <ScrollArea orientation="vertical" className="zr-pulls__scroll">
          <ul className="zr-pulls__list" aria-label="Pull request list">
            {visiblePulls.map((pr) => (
              <li key={pr.number}>
                <button
                  type="button"
                  className="zr-pulls__row"
                  data-selected={selectedPrId === String(pr.number) ? "true" : undefined}
                  onClick={() => onSelectPr?.(String(pr.number))}
                >
                  <span
                    className={`zr-pulls__state zr-pulls__state--${pr.state}`}
                    aria-hidden="true"
                  >
                    <Icon name={getPullStateIcon(pr.state)} size={16} />
                  </span>

                  <div className="zr-pulls__row-main">
                    <div className="zr-pulls__row-top">
                      <span className="zr-pulls__row-title">{pr.title}</span>
                      <span className="zr-pulls__row-number">#{pr.number}</span>
                    </div>
                    <div className="zr-pulls__row-meta">
                      <span className="zr-pulls__branch">
                        <Icon name="git-branch" size={12} />
                        <span>
                          {pr.branch} → {pr.baseBranch}
                        </span>
                      </span>
                      <span>·</span>
                      <span>{pr.author}</span>
                      <span>·</span>
                      <span>{formatRelativeTime(pr.updatedAt)}</span>
                    </div>
                  </div>

                  <div className="zr-pulls__row-right">
                    <span className="zr-pulls__diff">
                      <span className="zr-pulls__diff-add">+{pr.additions}</span>
                      <span className="zr-pulls__diff-del">-{pr.deletions}</span>
                    </span>
                    <Badge
                      tone={
                        pr.checks === "passing"
                          ? "success"
                          : pr.checks === "failing"
                            ? "danger"
                            : "warning"
                      }
                      size="sm"
                    >
                      <Icon name={getChecksIcon(pr.checks)} size={12} />
                      <span>{pr.checks}</span>
                    </Badge>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </ScrollArea>
      )}
    </section>
  );
}
