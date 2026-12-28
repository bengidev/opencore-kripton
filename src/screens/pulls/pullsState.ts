import type { PullRequestRecord } from "../../bridge/types.ts";

export type PullsTab = "authored" | "reviewing" | "all";

export function filterPullRequests(
  pulls: ReadonlyArray<PullRequestRecord>,
  projectId: string | null,
  tab: PullsTab,
): PullRequestRecord[] {
  if (!projectId) {
    return [];
  }

  return pulls
    .filter((pr) => pr.projectId === projectId)
    .filter((pr) => {
      if (tab === "all") return true;
      return pr.role === tab;
    })
    .slice()
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function getPullStateIcon(state: PullRequestRecord["state"]): string {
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

export function formatRelativeTime(timestamp: number, now: number = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 60) return "now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}
