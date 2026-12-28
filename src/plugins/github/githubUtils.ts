import type {
  DiffLine,
  GitStatusEntry,
  PullRequestRecord,
  SessionRecord,
} from "../../bridge/types.ts";
import { computeUnifiedDiff } from "../../bridge/workspaceStore.ts";

export type PrState = "open" | "merged" | "closed" | "draft";

export const PR_STATE_TOKEN_MAP: Record<PrState, string> = {
  open: "--kripton-pr-open",
  merged: "--kripton-pr-merged",
  closed: "--kripton-pr-closed",
  draft: "--kripton-pr-draft",
};

export function getPrTokenVar(state: PrState): string {
  return PR_STATE_TOKEN_MAP[state];
}

export function getPrStateIcon(state: PrState): string {
  switch (state) {
    case "merged":
      return "git-merge";
    case "closed":
      return "pull-request-closed";
    case "draft":
      return "pull-request-draft";
    case "open":
    default:
      return "pull-request";
  }
}

export function getPrStateLabel(state: PrState): string {
  switch (state) {
    case "merged":
      return "Merged";
    case "closed":
      return "Closed";
    case "draft":
      return "Draft";
    case "open":
    default:
      return "Open";
  }
}

export function getChecksIcon(checks: PullRequestRecord["checks"]): string {
  switch (checks) {
    case "passing":
      return "check-circle";
    case "failing":
      return "close-circle";
    case "pending":
    default:
      return "clock-circle";
  }
}

export function getChecksBadgeTone(
  checks: PullRequestRecord["checks"],
): "success" | "danger" | "warning" {
  switch (checks) {
    case "passing":
      return "success";
    case "failing":
      return "danger";
    case "pending":
    default:
      return "warning";
  }
}

export function getChecksLabel(checks: PullRequestRecord["checks"]): string {
  switch (checks) {
    case "passing":
      return "Checks passing";
    case "failing":
      return "Checks failing";
    case "pending":
    default:
      return "Checks pending";
  }
}

/**
 * Parses a PR identifier ("42", "#42", or numeric string) into a positive integer.
 */
export function parsePrNumber(prId?: string | number | null): number | null {
  if (typeof prId === "number") {
    return Number.isInteger(prId) && prId > 0 ? prId : null;
  }
  if (typeof prId !== "string") {
    return null;
  }
  const trimmed = prId.trim().replace(/^#/, "");
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const num = Number(trimmed);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

export interface SessionPrBadgeInfo {
  state: PrState;
  number?: number;
}

/**
 * Resolves the PR badge state and number for a sidebar session, preferring live
 * state from `github.pulls` when available.
 */
export function resolveSessionPrBadge(
  session: SessionRecord & { prId?: string | number },
  pulls: ReadonlyArray<PullRequestRecord>,
): SessionPrBadgeInfo | null {
  const explicitNumber = parsePrNumber(session.prNumber ?? session.prId);
  if (explicitNumber !== null) {
    const livePr = pulls.find((pr) => pr.number === explicitNumber);
    return {
      state: livePr?.state ?? session.prState ?? "open",
      number: explicitNumber,
    };
  }

  if (session.prState) {
    return {
      state: session.prState,
      number: undefined,
    };
  }

  if (session.branch) {
    const matchingPr = pulls.find((pr) => pr.branch === session.branch);
    if (matchingPr) {
      return {
        state: matchingPr.state,
        number: matchingPr.number,
      };
    }
  }

  return null;
}

export interface PrChangedFile {
  path: string;
  lines: DiffLine[];
  additions: number;
  deletions: number;
}

/**
 * Builds the list of changed files and unified diff lines for a PR detail view,
 * combining uncommitted workspace changes with files referenced by review threads.
 */
export function buildPrChangedFiles(
  pr: PullRequestRecord,
  workspaceFiles: Record<string, string>,
  headFiles: Record<string, string>,
  gitEntries: ReadonlyArray<Pick<GitStatusEntry, "path" | "status">> = [],
): PrChangedFile[] {
  const seen = new Set<string>();
  const orderedPaths: string[] = [];

  for (const entry of gitEntries) {
    if (!seen.has(entry.path)) {
      seen.add(entry.path);
      orderedPaths.push(entry.path);
    }
  }

  for (const thread of pr.reviewThreads ?? []) {
    if (thread.path && !seen.has(thread.path)) {
      seen.add(thread.path);
      orderedPaths.push(thread.path);
    }
  }

  const result: PrChangedFile[] = [];
  for (const filePath of orderedPaths) {
    const oldText = headFiles[filePath] ?? "";
    const newText = workspaceFiles[filePath] ?? "";
    let lines = computeUnifiedDiff(oldText, newText);

    if (lines.length === 0 && typeof workspaceFiles[filePath] === "string") {
      const fileLines = workspaceFiles[filePath].split(/\r?\n/);
      if (fileLines.length > 0 && fileLines[fileLines.length - 1] === "") {
        fileLines.pop();
      }
      lines = fileLines.slice(0, 24).map((text, idx) => ({
        kind: "context" as const,
        oldLine: idx + 1,
        newLine: idx + 1,
        text,
      }));
    }

    let additions = 0;
    let deletions = 0;
    for (const line of lines) {
      if (line.kind === "add") additions += 1;
      else if (line.kind === "del") deletions += 1;
    }

    result.push({
      path: filePath,
      lines,
      additions,
      deletions,
    });
  }

  // Sort files with actual diffs first so the initial diff view shows changes immediately.
  result.sort((a, b) => {
    const aHasDiff = a.additions + a.deletions > 0 ? 1 : 0;
    const bHasDiff = b.additions + b.deletions > 0 ? 1 : 0;
    return bHasDiff - aHasDiff;
  });

  return result;
}
