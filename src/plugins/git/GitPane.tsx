import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useBridge, useShared } from "../../bridge/client";
import type { DiffLine, GitCommit, GitStatusEntry } from "../../bridge/types";
import {
  Badge,
  Button,
  Icon,
  IconButton,
  Input,
  Popover,
  ScrollArea,
  Tabs,
  Textarea,
} from "../../ds";
import { resolveFileIconName } from "../../screens/panel/FilesPane";
import { DiffViewer } from "./DiffViewer";
import { HistoryGraph } from "./HistoryGraph";
import { discardUnstagedEntries, validateBranchName } from "./gitUtils";
import "./git.css";

export interface GitPaneProps {
  initialSelectedPath?: string | null;
  initialSubTab?: "changes" | "history";
  initialDiffMode?: "inline" | "split";
}

interface GitSharedSlice {
  branch?: string;
  branches?: string[];
  entries?: GitStatusEntry[];
  commits?: GitCommit[];
  stagedPaths?: string[];
}

interface GitStatusRpcResponse {
  branch?: string;
  branches?: string[];
  entries?: GitStatusEntry[];
  commits?: GitCommit[];
}

const EMPTY_GIT: GitSharedSlice = {
  branch: "main",
  branches: ["main"],
  entries: [],
  commits: [],
};

function statusLetter(status: GitStatusEntry["status"]): string {
  switch (status) {
    case "added":
      return "A";
    case "untracked":
      return "U";
    case "deleted":
      return "D";
    case "renamed":
      return "R";
    case "modified":
    default:
      return "M";
  }
}

export function GitPane({
  initialSelectedPath = null,
  initialSubTab = "changes",
  initialDiffMode = "inline",
}: GitPaneProps = {}): React.JSX.Element {
  const bridge = useBridge();
  const sharedGit = useShared<GitSharedSlice>("files.git", EMPTY_GIT);

  const [subTab, setSubTab] = useState<"changes" | "history">(initialSubTab);
  const [diffMode, setDiffMode] = useState<"inline" | "split">(initialDiffMode);
  const [selectedPath, setSelectedPath] = useState<string | null>(initialSelectedPath);
  const [commitMessage, setCommitMessage] = useState("");
  const [commitError, setCommitError] = useState<string | null>(null);

  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [creatingBranch, setCreatingBranch] = useState(false);
  const [newBranchName, setNewBranchName] = useState("");
  const [branchError, setBranchError] = useState<string | null>(null);

  useEffect(() => {
    if (initialSelectedPath) {
      setSelectedPath(initialSelectedPath);
      setSubTab("changes");
    }
  }, [initialSelectedPath]);

  const gitSnapshot = useMemo(() => {
    try {
      const res = bridge.callSync<GitStatusRpcResponse>("git.status");
      if (res && typeof res === "object") {
        return {
          branch: res.branch ?? sharedGit.branch ?? "main",
          branches: Array.isArray(res.branches)
            ? res.branches
            : (sharedGit.branches ?? [res.branch ?? "main"]),
          entries: Array.isArray(res.entries) ? res.entries : (sharedGit.entries ?? []),
          commits: Array.isArray(res.commits) ? res.commits : (sharedGit.commits ?? []),
        };
      }
    } catch {
      // Fallback to shared snapshot
    }
    return {
      branch: sharedGit.branch ?? "main",
      branches: sharedGit.branches ?? [sharedGit.branch ?? "main"],
      entries: sharedGit.entries ?? [],
      commits: sharedGit.commits ?? [],
    };
  }, [bridge, sharedGit]);

  const { branch, branches, entries, commits } = gitSnapshot;

  const stagedEntries = useMemo(() => entries.filter((entry) => entry.staged), [entries]);
  const unstagedEntries = useMemo(() => entries.filter((entry) => !entry.staged), [entries]);

  const activePath = useMemo<string | null>(() => {
    if (selectedPath && entries.some((entry) => entry.path === selectedPath)) {
      return selectedPath;
    }
    if (initialSelectedPath && entries.some((entry) => entry.path === initialSelectedPath)) {
      return initialSelectedPath;
    }
    return unstagedEntries[0]?.path ?? stagedEntries[0]?.path ?? null;
  }, [selectedPath, initialSelectedPath, entries, unstagedEntries, stagedEntries]);

  const diffLines = useMemo<DiffLine[]>(() => {
    if (!activePath) return [];
    try {
      const res = bridge.callSync<{ path?: string; lines?: DiffLine[] }>("git.diff", {
        path: activePath,
      });
      return Array.isArray(res?.lines) ? res.lines : [];
    } catch {
      return [];
    }
  }, [bridge, activePath, sharedGit]);

  const handleStage = useCallback(
    (path: string) => {
      bridge.callSync("git.stage", { path });
      setSelectedPath(path);
    },
    [bridge],
  );

  const handleUnstage = useCallback(
    (path: string) => {
      bridge.callSync("git.unstage", { path });
      setSelectedPath(path);
    },
    [bridge],
  );

  const handleDiscard = useCallback(
    (path: string) => {
      bridge.callSync("git.discard", { path });
    },
    [bridge],
  );

  const handleStageAll = useCallback(() => {
    bridge.callSync("git.stage", { all: true });
  }, [bridge]);

  const handleUnstageAll = useCallback(() => {
    bridge.callSync("git.unstage", { all: true });
  }, [bridge]);

  const handleDiscardAll = useCallback(() => {
    discardUnstagedEntries(bridge, unstagedEntries);
  }, [bridge, unstagedEntries]);

  const canCommit = commitMessage.trim().length > 0 && stagedEntries.length > 0;

  const handleCommit = useCallback(
    (event?: React.FormEvent) => {
      event?.preventDefault();
      if (!canCommit) return;
      try {
        bridge.callSync("git.commit", { message: commitMessage });
        setCommitMessage("");
        setCommitError(null);
      } catch (err) {
        setCommitError(err instanceof Error ? err.message : String(err));
      }
    },
    [bridge, canCommit, commitMessage],
  );

  const handleCheckout = useCallback(
    (targetBranch: string) => {
      bridge.callSync("git.checkout", { branch: targetBranch, create: false });
      setBranchMenuOpen(false);
      setCreatingBranch(false);
      setBranchError(null);
    },
    [bridge],
  );

  const handleCreateBranch = useCallback(
    (event?: React.FormEvent) => {
      event?.preventDefault();
      const check = validateBranchName(newBranchName);
      if (!check.ok) {
        setBranchError(check.error);
        return;
      }
      try {
        bridge.callSync("git.checkout", { branch: check.branch, create: true });
        setNewBranchName("");
        setBranchError(null);
        setCreatingBranch(false);
        setBranchMenuOpen(false);
      } catch (err) {
        setBranchError(err instanceof Error ? err.message : String(err));
      }
    },
    [bridge, newBranchName],
  );

  const renderEntryRow = (entry: GitStatusEntry, group: "staged" | "unstaged") => {
    const selected = entry.path === activePath;
    const fileName = entry.path.split("/").pop() ?? entry.path;

    return (
      <li key={`${group}:${entry.path}`} className="zr-git__entry-item">
        <div
          className="zr-git__entry-row"
          data-selected={selected ? "true" : undefined}
        >
          <button
            type="button"
            className="zr-git__entry-main"
            onClick={() => setSelectedPath(entry.path)}
          >
            <Icon
              name={resolveFileIconName(fileName)}
              category="files"
              kind="file"
              size={14}
            />
            <span className="zr-git__entry-path" title={entry.path}>
              {entry.path}
            </span>
            <span
              className={`zr-git__status zr-git__status--${entry.status}`}
              aria-label={entry.status}
            >
              {statusLetter(entry.status)}
            </span>
          </button>

          <div className="zr-git__entry-actions">
            {group === "staged" ? (
              <IconButton
                icon="minus"
                label={`Unstage ${entry.path}`}
                size="sm"
                onClick={() => handleUnstage(entry.path)}
              />
            ) : (
              <IconButton
                icon="plus"
                label={`Stage ${entry.path}`}
                size="sm"
                onClick={() => handleStage(entry.path)}
              />
            )}
            <IconButton
              icon="restart"
              label={`Discard ${entry.path}`}
              size="sm"
              onClick={() => handleDiscard(entry.path)}
            />
          </div>
        </div>
      </li>
    );
  };

  return (
    <div className="zr-git" data-subtab={subTab}>
      <header className="zr-git__topbar">
        <Popover
          open={branchMenuOpen}
          onOpenChange={(open) => {
            setBranchMenuOpen(open);
            if (!open) {
              setCreatingBranch(false);
              setBranchError(null);
            }
          }}
          align="start"
          ariaLabel="Switch or create branch"
          trigger={
            <button
              type="button"
              className="zr-git__branch-trigger"
              aria-haspopup="menu"
              aria-expanded={branchMenuOpen}
              onClick={() => setBranchMenuOpen((prev) => !prev)}
            >
              <Icon name="git-branch" size={14} />
              <span className="zr-git__branch-name">{branch}</span>
              <Icon name="alt-arrow-down" size={12} />
            </button>
          }
          contentClassName="zr-git__branch-popover"
        >
          <div className="zr-git__branch-menu" role="menu" aria-label="Branches">
            <div className="zr-git__branch-list">
              {branches.map((b) => {
                const isCurrent = b === branch;
                return (
                  <button
                    key={b}
                    type="button"
                    role="menuitemradio"
                    aria-checked={isCurrent}
                    className="zr-git__branch-option"
                    data-active={isCurrent ? "true" : undefined}
                    onClick={() => handleCheckout(b)}
                  >
                    <Icon name="git-branch" size={13} />
                    <span className="zr-git__branch-option-label">{b}</span>
                    {isCurrent ? <Icon name="check" size={13} /> : null}
                  </button>
                );
              })}
            </div>

            <div className="zr-git__branch-divider" />

            {creatingBranch ? (
              <form className="zr-git__branch-create" onSubmit={handleCreateBranch}>
                <Input
                  size="sm"
                  monospace
                  placeholder="feat/new-branch"
                  aria-label="New branch name"
                  value={newBranchName}
                  error={Boolean(branchError)}
                  onChange={(event) => {
                    setNewBranchName(event.target.value);
                    if (branchError) setBranchError(null);
                  }}
                  autoFocus
                />
                {branchError ? (
                  <p className="zr-git__error" role="alert">
                    {branchError}
                  </p>
                ) : null}
                <div className="zr-git__branch-create-actions">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setCreatingBranch(false);
                      setBranchError(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm">
                    Create
                  </Button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                role="menuitem"
                className="zr-git__branch-option zr-git__branch-option--create"
                onClick={() => {
                  setCreatingBranch(true);
                  setBranchError(null);
                }}
              >
                <Icon name="plus" size={13} />
                <span>Create branch…</span>
              </button>
            )}
          </div>
        </Popover>

        <Tabs<"changes" | "history">
          variant="underline"
          ariaLabel="Git view"
          value={subTab}
          onChange={setSubTab}
          className="zr-git__subtabs"
          items={[
            {
              value: "changes",
              label: "Changes",
              badge:
                entries.length > 0 ? <Badge tone="neutral">{entries.length}</Badge> : undefined,
            },
            {
              value: "history",
              label: "History",
              badge:
                commits.length > 0 ? <Badge tone="neutral">{commits.length}</Badge> : undefined,
            },
          ]}
        />
      </header>

      {subTab === "history" ? (
        <div className="zr-git__history-view">
          <HistoryGraph commits={commits} />
        </div>
      ) : (
        <div className="zr-git__changes-layout">
          <div className="zr-git__sidebar">
            <form className="zr-git__commit-box" onSubmit={handleCommit}>
              <Textarea
                rows={2}
                resize="none"
                placeholder="Commit message..."
                aria-label="Commit message"
                value={commitMessage}
                onChange={(event) => {
                  setCommitMessage(event.target.value);
                  if (commitError) setCommitError(null);
                }}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter" && canCommit) {
                    event.preventDefault();
                    handleCommit();
                  }
                }}
              />
              {commitError ? (
                <p className="zr-git__error" role="alert">
                  {commitError}
                </p>
              ) : null}
              <div className="zr-git__commit-actions">
                <span className="zr-git__commit-hint">
                  {stagedEntries.length > 0
                    ? `${stagedEntries.length} staged`
                    : "Stage files to commit"}
                </span>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  icon="git-commit"
                  disabled={!canCommit}
                >
                  Commit
                </Button>
              </div>
            </form>

            <ScrollArea className="zr-git__groups">
              {entries.length === 0 ? (
                <div className="zr-git__clean" data-empty="true">
                  <div className="zr-git__clean-icon">
                    <Icon name="check-circle" size={18} />
                  </div>
                  <p className="zr-git__clean-title">Working tree clean</p>
                  <p className="zr-git__clean-desc">
                    No staged or modified files on <code>{branch}</code>.
                  </p>
                </div>
              ) : (
                <div className="zr-git__group-stack">
                  <section className="zr-git__group" aria-label="Staged changes">
                    <div className="zr-git__group-header">
                      <span className="zr-git__group-title">
                        Staged changes
                        <Badge tone={stagedEntries.length > 0 ? "success" : "neutral"}>
                          {stagedEntries.length}
                        </Badge>
                      </span>
                      {stagedEntries.length > 0 ? (
                        <IconButton
                          icon="minus"
                          label="Unstage all"
                          size="sm"
                          onClick={handleUnstageAll}
                        />
                      ) : null}
                    </div>
                    {stagedEntries.length === 0 ? (
                      <p className="zr-git__group-empty">No staged changes</p>
                    ) : (
                      <ul className="zr-git__entry-list">
                        {stagedEntries.map((entry) => renderEntryRow(entry, "staged"))}
                      </ul>
                    )}
                  </section>

                  <section className="zr-git__group" aria-label="Unstaged changes">
                    <div className="zr-git__group-header">
                      <span className="zr-git__group-title">
                        Unstaged changes
                        <Badge tone={unstagedEntries.length > 0 ? "warning" : "neutral"}>
                          {unstagedEntries.length}
                        </Badge>
                      </span>
                      {unstagedEntries.length > 0 ? (
                        <div className="zr-git__group-actions">
                          <IconButton
                            icon="plus"
                            label="Stage all"
                            size="sm"
                            onClick={handleStageAll}
                          />
                          <IconButton
                            icon="restart"
                            label="Discard all"
                            size="sm"
                            onClick={handleDiscardAll}
                          />
                        </div>
                      ) : null}
                    </div>
                    {unstagedEntries.length === 0 ? (
                      <p className="zr-git__group-empty">No unstaged changes</p>
                    ) : (
                      <ul className="zr-git__entry-list">
                        {unstagedEntries.map((entry) => renderEntryRow(entry, "unstaged"))}
                      </ul>
                    )}
                  </section>
                </div>
              )}
            </ScrollArea>
          </div>

          <div className="zr-git__diff-pane">
            <DiffViewer
              path={activePath ?? ""}
              lines={diffLines}
              mode={diffMode}
              onModeChange={setDiffMode}
            />
          </div>
        </div>
      )}
    </div>
  );
}
