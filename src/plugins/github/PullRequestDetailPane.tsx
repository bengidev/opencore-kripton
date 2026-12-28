import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useBridge, useShared } from "../../bridge/client";
import type { GitStatusEntry, PullRequestRecord, VirtualFileNode } from "../../bridge/types";
import { Badge, Button, Icon, IconButton, Input, ScrollArea, Textarea } from "../../ds";
import { formatRelativeTime } from "../../screens/pulls/pullsState";
import { DiffViewer } from "../git/DiffViewer";
import "../git/git.css";
import { PrStatusBadge } from "./PrStatusBadge";
import {
  buildPrChangedFiles,
  getChecksBadgeTone,
  getChecksIcon,
  getChecksLabel,
  parsePrNumber,
} from "./githubUtils";
import "./github.css";

export interface PullRequestDetailPaneProps {
  prId?: string;
  onBackToList?: () => void;
}

interface GithubSharedState {
  connected?: boolean;
  user?: string | null;
  pulls?: PullRequestRecord[];
}

interface GitSharedSlice {
  entries?: GitStatusEntry[];
}

const DEFAULT_GITHUB: GithubSharedState = {
  connected: false,
  user: null,
  pulls: [],
};

const EMPTY_GIT: GitSharedSlice = {
  entries: [],
};

export function PullRequestDetailPane({
  prId,
  onBackToList,
}: PullRequestDetailPaneProps): React.JSX.Element {
  const bridge = useBridge();
  const githubShared = useShared<GithubSharedState>("github", DEFAULT_GITHUB);
  const sharedGit = useShared<GitSharedSlice>("files.git", EMPTY_GIT);

  const [diffMode, setDiffMode] = useState<"inline" | "split">("inline");
  const [selectedFilePath, setSelectedFilePath] = useState<string | null>(null);
  const [threadReplies, setThreadReplies] = useState<Record<string, string>>({});
  const [newCommentBody, setNewCommentBody] = useState("");
  const [checkedOutBranch, setCheckedOutBranch] = useState<string | null>(null);
  const [openUrlError, setOpenUrlError] = useState<string | null>(null);

  const prNumber = useMemo(() => parsePrNumber(prId), [prId]);

  const pulls = useMemo<PullRequestRecord[]>(() => {
    if (Array.isArray(githubShared.pulls) && githubShared.pulls.length > 0) {
      return githubShared.pulls;
    }
    try {
      const loaded = bridge.callSync<{ pulls?: PullRequestRecord[] }>("github.load");
      return Array.isArray(loaded?.pulls) ? loaded.pulls : [];
    } catch {
      return [];
    }
  }, [bridge, githubShared.pulls]);

  const pr = useMemo<PullRequestRecord | null>(() => {
    if (prNumber === null) return null;
    return pulls.find((item) => item.number === prNumber) ?? null;
  }, [pulls, prNumber]);

  const changedFiles = useMemo(() => {
    if (!pr) return [];
    const workspaceFiles: Record<string, string> = {};
    const headFiles: Record<string, string> = {};
    let entries: GitStatusEntry[] = Array.isArray(sharedGit.entries) ? sharedGit.entries : [];

    try {
      const filesList = bridge.callSync<VirtualFileNode[]>("files.list");
      if (Array.isArray(filesList)) {
        for (const node of filesList) {
          if (node.kind === "file" && typeof node.content === "string") {
            workspaceFiles[node.path] = node.content;
            headFiles[node.path] = node.content;
          }
        }
      }
    } catch {
      // Ignore bridge read failures when inspecting empty workspaces
    }

    try {
      const gitStatus = bridge.callSync<{ entries?: GitStatusEntry[] }>("git.status");
      if (Array.isArray(gitStatus?.entries)) {
        entries = gitStatus.entries;
      }
    } catch {
      // Keep shared entries fallback
    }

    // Populate actual unified diff lines for workspace entries
    const directDiffs = new Map<string, ReturnType<typeof buildPrChangedFiles>[number]["lines"]>();
    for (const entry of entries) {
      try {
        const diffRes = bridge.callSync<{ lines?: ReturnType<typeof buildPrChangedFiles>[number]["lines"] }>(
          "git.diff",
          { path: entry.path },
        );
        if (Array.isArray(diffRes?.lines)) {
          directDiffs.set(entry.path, diffRes.lines);
        }
      } catch {
        // Ignore individual diff lookup failure
      }
    }

    const built = buildPrChangedFiles(pr, workspaceFiles, headFiles, entries);
    return built.map((item) => {
      const overrideLines = directDiffs.get(item.path);
      if (!overrideLines || overrideLines.length === 0) {
        return item;
      }
      let additions = 0;
      let deletions = 0;
      for (const line of overrideLines) {
        if (line.kind === "add") additions += 1;
        else if (line.kind === "del") deletions += 1;
      }
      return {
        ...item,
        lines: overrideLines,
        additions,
        deletions,
      };
    });
  }, [bridge, pr, sharedGit.entries]);

  useEffect(() => {
    setSelectedFilePath(null);
    setCheckedOutBranch(null);
    setThreadReplies({});
    setNewCommentBody("");
    setOpenUrlError(null);
  }, [prNumber]);

  const activeFile = useMemo(() => {
    if (changedFiles.length === 0) return null;
    if (selectedFilePath) {
      const match = changedFiles.find((f) => f.path === selectedFilePath);
      if (match) return match;
    }
    return changedFiles[0];
  }, [changedFiles, selectedFilePath]);

  const handleMerge = useCallback(() => {
    if (!pr) return;
    bridge.callSync("github.merge", { number: pr.number });
  }, [bridge, pr]);

  const handleClose = useCallback(() => {
    if (!pr) return;
    bridge.callSync("github.close", { number: pr.number });
  }, [bridge, pr]);

  const handleReopen = useCallback(() => {
    if (!pr) return;
    bridge.callSync("github.reopen", { number: pr.number });
  }, [bridge, pr]);

  const handleCheckout = useCallback(() => {
    if (!pr) return;
    const res = bridge.callSync<{ ok?: boolean; branch?: string }>("github.checkout", {
      number: pr.number,
    });
    if (res?.branch) {
      setCheckedOutBranch(res.branch);
    }
  }, [bridge, pr]);

  const handleToggleResolve = useCallback(
    (threadId: string, resolved: boolean) => {
      if (!pr) return;
      bridge.callSync("github.resolve_thread", {
        number: pr.number,
        threadId,
        resolved: !resolved,
      });
    },
    [bridge, pr],
  );

  const handleReplySubmit = useCallback(
    (threadId: string, event: React.FormEvent) => {
      event.preventDefault();
      if (!pr) return;
      const body = (threadReplies[threadId] ?? "").trim();
      if (!body) return;
      bridge.callSync("github.comment", {
        number: pr.number,
        threadId,
        body,
      });
      setThreadReplies((prev) => ({ ...prev, [threadId]: "" }));
    },
    [bridge, pr, threadReplies],
  );

  const handleNewCommentSubmit = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      if (!pr) return;
      const body = newCommentBody.trim();
      if (!body) return;
      bridge.callSync("github.comment", {
        number: pr.number,
        path: activeFile?.path ?? "README.md",
        line: 1,
        body,
      });
      setNewCommentBody("");
    },
    [activeFile?.path, bridge, newCommentBody, pr],
  );

  const handleOpenExternal = useCallback(() => {
    if (!pr?.url) return;
    setOpenUrlError(null);
    void bridge
      .call<{ ok?: boolean; error?: string }>("open_url", pr.url)
      .then((res) => {
        if (res && res.ok === false) {
          setOpenUrlError(res.error ?? "Unable to open URL externally.");
        }
      })
      .catch((err: unknown) => {
        setOpenUrlError(
          err instanceof Error ? err.message : "Unable to open URL externally.",
        );
      });
  }, [bridge, pr?.url]);

  if (!pr) {
    return (
      <section className="zr-pr-detail zr-pr-detail--empty" data-empty="true" aria-label="Pull request detail">
        <div className="zr-pr-detail__empty">
          <div className="zr-pr-detail__empty-icon">
            <Icon name="pull-request" size={18} />
          </div>
          <h3 className="zr-pr-detail__empty-title">
            {prId ? `Pull request #${prNumber ?? prId} not found` : "No pull request selected"}
          </h3>
          <p className="zr-pr-detail__empty-desc">
            Select a pull request from the Pull requests list or a linked session to inspect checks,
            review threads, and diffs.
          </p>
          {onBackToList ? (
            <Button variant="secondary" size="sm" icon="arrow-left" onClick={onBackToList}>
              Back to Pull requests
            </Button>
          ) : null}
        </div>
      </section>
    );
  }

  const threads = pr.reviewThreads ?? [];
  const checkTone = getChecksBadgeTone(pr.checks);
  const checkIcon = getChecksIcon(pr.checks);
  const checkLabel = getChecksLabel(pr.checks);

  return (
    <section
      className="zr-pr-detail"
      aria-label={`Pull request #${pr.number}`}
      data-pr-number={pr.number}
      data-pr-state={pr.state}
    >
      <header className="zr-pr-detail__header">
        <div className="zr-pr-detail__header-top">
          <div className="zr-pr-detail__header-badges">
            {onBackToList ? (
              <IconButton
                icon="arrow-left"
                label="Back to pull requests"
                size="sm"
                onClick={onBackToList}
              />
            ) : null}
            <PrStatusBadge state={pr.state} number={pr.number} />
            <Badge tone={checkTone} size="sm" icon={checkIcon}>
              {checkLabel}
            </Badge>
            <span className="zr-pr-detail__stats" aria-label="Line diff totals">
              <span className="zr-pr-detail__stat-add">+{pr.additions}</span>
              <span className="zr-pr-detail__stat-del">-{pr.deletions}</span>
            </span>
          </div>

          <div className="zr-pr-detail__header-links">
            <Button
              variant="ghost"
              size="sm"
              icon="git-branch"
              onClick={handleCheckout}
              title={`Checkout ${pr.branch}`}
            >
              {checkedOutBranch === pr.branch ? "Checked out" : "Checkout"}
            </Button>
            {pr.url ? (
              <IconButton
                icon="arrow-up-right"
                label="Open on GitHub"
                size="sm"
                onClick={handleOpenExternal}
              />
            ) : null}
          </div>
        </div>

        <h2 className="zr-pr-detail__title">{pr.title}</h2>

        <div className="zr-pr-detail__meta">
          <span className="zr-pr-detail__repo">{pr.repo}</span>
          <span>·</span>
          <span>{pr.author}</span>
          <span>·</span>
          <span className="zr-pr-detail__branch">
            <Icon name="git-branch" size={12} />
            <span>
              {pr.branch} → {pr.baseBranch}
            </span>
          </span>
          <span>·</span>
          <span>{formatRelativeTime(pr.updatedAt)}</span>
        </div>

        {pr.summary ? <p className="zr-pr-detail__summary">{pr.summary}</p> : null}

        <div className="zr-pr-detail__checks-row" aria-label="CI checks">
          <Badge tone={checkTone} size="sm" icon={checkIcon} dot>
            CI: {pr.checks}
          </Badge>
          <Badge tone={checkTone} size="sm" variant="outline">
            typecheck · {pr.checks}
          </Badge>
          <Badge tone={checkTone} size="sm" variant="outline">
            tests · {pr.checks}
          </Badge>
        </div>

        {openUrlError ? (
          <p className="zr-pr-detail__error" role="alert">
            {openUrlError}
          </p>
        ) : null}

        <div className="zr-pr-detail__actions">
          {pr.state === "open" || pr.state === "draft" ? (
            <>
              <Button
                variant="primary"
                size="sm"
                icon="git-merge"
                disabled={pr.state === "draft"}
                onClick={handleMerge}
                title={pr.state === "draft" ? "Draft pull requests cannot be merged" : "Merge pull request"}
              >
                Merge
              </Button>
              <Button
                variant="secondary"
                size="sm"
                icon="pull-request-closed"
                onClick={handleClose}
              >
                Close
              </Button>
            </>
          ) : null}
          {pr.state === "closed" ? (
            <Button
              variant="secondary"
              size="sm"
              icon="pull-request"
              onClick={handleReopen}
            >
              Reopen
            </Button>
          ) : null}
          {pr.state === "merged" ? (
            <span className="zr-pr-detail__merged-note">
              <Icon name="git-merge" size={13} />
              <span>Pull request merged into {pr.baseBranch}</span>
            </span>
          ) : null}
        </div>
      </header>

      <ScrollArea orientation="vertical" className="zr-pr-detail__scroll">
        <div className="zr-pr-detail__sections">
          <section className="zr-pr-detail__section" aria-label="Review threads">
            <div className="zr-pr-detail__section-header">
              <span className="zr-pr-detail__section-title">
                <Icon name="chat-round-line" size={14} />
                <span>Review threads</span>
                <Badge tone="neutral" size="sm">
                  {threads.length}
                </Badge>
              </span>
            </div>

            {threads.length === 0 ? (
              <p className="zr-pr-detail__threads-empty">No review threads yet.</p>
            ) : (
              <ul className="zr-pr-detail__threads">
                {threads.map((thread) => {
                  const replyValue = threadReplies[thread.id] ?? "";
                  return (
                    <li
                      key={thread.id}
                      className="zr-pr-detail__thread"
                      data-resolved={thread.resolved ? "true" : "false"}
                    >
                      <div className="zr-pr-detail__thread-header">
                        <button
                          type="button"
                          className="zr-pr-detail__thread-file"
                          onClick={() => setSelectedFilePath(thread.path)}
                          title={`Inspect ${thread.path}`}
                        >
                          <Icon name="file-diff" size={12} />
                          <span>
                            {thread.path}:{thread.line}
                          </span>
                        </button>

                        <Button
                          variant="ghost"
                          size="sm"
                          icon={thread.resolved ? "check-circle" : "check"}
                          onClick={() => handleToggleResolve(thread.id, thread.resolved)}
                        >
                          {thread.resolved ? "Resolved" : "Resolve"}
                        </Button>
                      </div>

                      <ul className="zr-pr-detail__comments">
                        {thread.comments.map((comment) => (
                          <li key={comment.id} className="zr-pr-detail__comment">
                            <div className="zr-pr-detail__comment-meta">
                              <span className="zr-pr-detail__comment-author">
                                {comment.author}
                              </span>
                              <span className="zr-pr-detail__comment-time">
                                {formatRelativeTime(comment.createdAt)}
                              </span>
                            </div>
                            <p className="zr-pr-detail__comment-body">{comment.body}</p>
                          </li>
                        ))}
                      </ul>

                      <form
                        className="zr-pr-detail__reply-form"
                        onSubmit={(e) => handleReplySubmit(thread.id, e)}
                      >
                        <Input
                          size="sm"
                          placeholder="Reply to thread..."
                          aria-label={`Reply to thread on ${thread.path}`}
                          value={replyValue}
                          onChange={(e) =>
                            setThreadReplies((prev) => ({
                              ...prev,
                              [thread.id]: e.target.value,
                            }))
                          }
                          wrapperClassName="zr-pr-detail__reply-input"
                        />
                        <Button
                          type="submit"
                          variant="secondary"
                          size="sm"
                          disabled={!replyValue.trim()}
                        >
                          Reply
                        </Button>
                      </form>
                    </li>
                  );
                })}
              </ul>
            )}

            <form className="zr-pr-detail__new-comment" onSubmit={handleNewCommentSubmit}>
              <Textarea
                rows={2}
                resize="none"
                placeholder="Add a review comment..."
                aria-label="Add a review comment"
                value={newCommentBody}
                onChange={(e) => setNewCommentBody(e.target.value)}
              />
              <div className="zr-pr-detail__new-comment-bar">
                <span className="zr-pr-detail__new-comment-target">
                  Target: <code>{activeFile?.path ?? "README.md"}</code>
                </span>
                <Button
                  type="submit"
                  variant="secondary"
                  size="sm"
                  icon="plus"
                  disabled={!newCommentBody.trim()}
                >
                  Comment
                </Button>
              </div>
            </form>
          </section>

          <section className="zr-pr-detail__section" aria-label="Changed files">
            <div className="zr-pr-detail__section-header">
              <span className="zr-pr-detail__section-title">
                <Icon name="file-diff" size={14} />
                <span>Changed files</span>
                <Badge tone="neutral" size="sm">
                  {changedFiles.length}
                </Badge>
              </span>
            </div>

            {changedFiles.length > 0 ? (
              <div className="zr-pr-detail__file-pills" role="list" aria-label="Changed file selector">
                {changedFiles.map((file) => {
                  const selected = activeFile?.path === file.path;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      className="zr-pr-detail__file-pill"
                      data-selected={selected ? "true" : undefined}
                      onClick={() => setSelectedFilePath(file.path)}
                    >
                      <span className="zr-pr-detail__file-pill-name">{file.path}</span>
                      {file.additions > 0 || file.deletions > 0 ? (
                        <span className="zr-pr-detail__file-pill-stats">
                          <span className="zr-pr-detail__stat-add">+{file.additions}</span>
                          <span className="zr-pr-detail__stat-del">-{file.deletions}</span>
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : null}

            <div className="zr-pr-detail__diff-box">
              <DiffViewer
                path={activeFile?.path ?? ""}
                lines={activeFile?.lines ?? []}
                mode={diffMode}
                onModeChange={setDiffMode}
              />
            </div>
          </section>
        </div>
      </ScrollArea>
    </section>
  );
}
