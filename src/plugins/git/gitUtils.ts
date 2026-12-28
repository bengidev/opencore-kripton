import type { BridgeClient, DiffLine, GitCommit, GitStatusEntry } from "../../bridge/types";

export interface SplitDiffRow {
  left: DiffLine | null;
  right: DiffLine | null;
}

/**
 * Pairs contiguous deletion and addition blocks side-by-side for split diff view,
 * while rendering context lines symmetrically on both sides.
 */
export function buildSplitDiffRows(lines: DiffLine[]): SplitDiffRow[] {
  const rows: SplitDiffRow[] = [];
  let i = 0;

  while (i < lines.length) {
    const current = lines[i];
    if (current.kind === "context") {
      rows.push({ left: current, right: current });
      i += 1;
      continue;
    }

    const dels: DiffLine[] = [];
    const adds: DiffLine[] = [];

    while (i < lines.length && lines[i].kind === "del") {
      dels.push(lines[i]);
      i += 1;
    }
    while (i < lines.length && lines[i].kind === "add") {
      adds.push(lines[i]);
      i += 1;
    }

    const count = Math.max(dels.length, adds.length);
    for (let k = 0; k < count; k += 1) {
      rows.push({
        left: dels[k] ?? null,
        right: adds[k] ?? null,
      });
    }
  }

  return rows;
}

export function countDiffStats(lines: DiffLine[]): { additions: number; deletions: number } {
  let additions = 0;
  let deletions = 0;
  for (const line of lines) {
    if (line.kind === "add") additions += 1;
    else if (line.kind === "del") deletions += 1;
  }
  return { additions, deletions };
}

export interface HistoryGraphRow {
  commit: GitCommit;
  lane: number;
  maxLane: number;
  parentLanes: number[];
  continuingLanes: number[];
}

/**
 * Assigns deterministic lane columns for commit history rows so linear chains
 * stay in lane 0 and branches/merges fan out cleanly across SVG rails.
 */
export function buildHistoryGraphRows(commits: GitCommit[]): HistoryGraphRow[] {
  if (!Array.isArray(commits) || commits.length === 0) {
    return [];
  }

  const activeHashes: Array<string | null> = [];
  const rows: HistoryGraphRow[] = [];

  for (const commit of commits) {
    let lane = activeHashes.indexOf(commit.hash);
    if (lane === -1) {
      const freeSlot = activeHashes.indexOf(null);
      if (freeSlot !== -1) {
        lane = freeSlot;
      } else {
        lane = activeHashes.length;
        activeHashes.push(commit.hash);
      }
    }

    const continuingLanes: number[] = [];
    for (let idx = 0; idx < activeHashes.length; idx += 1) {
      if (idx !== lane && activeHashes[idx] !== null) {
        continuingLanes.push(idx);
      }
    }

    activeHashes[lane] = null;

    const parents = Array.isArray(commit.parents) ? commit.parents : [];
    const parentLanes: number[] = [];

    parents.forEach((parentHash, pIdx) => {
      const existingLane = activeHashes.indexOf(parentHash);
      if (existingLane !== -1) {
        parentLanes.push(existingLane);
      } else if (pIdx === 0 && activeHashes[lane] === null) {
        activeHashes[lane] = parentHash;
        parentLanes.push(lane);
      } else {
        const free = activeHashes.indexOf(null);
        const targetLane = free !== -1 ? free : activeHashes.length;
        activeHashes[targetLane] = parentHash;
        parentLanes.push(targetLane);
      }
    });

    while (activeHashes.length > 0 && activeHashes[activeHashes.length - 1] === null) {
      activeHashes.pop();
    }

    const maxLane = Math.max(
      lane,
      ...continuingLanes,
      ...parentLanes,
      0,
    );

    rows.push({
      commit,
      lane,
      maxLane,
      parentLanes,
      continuingLanes,
    });
  }

  return rows;
}

export function validateBranchName(
  raw: string,
): { ok: true; branch: string } | { ok: false; error: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: false, error: "Branch name cannot be empty." };
  }
  if (/\s/.test(trimmed) || trimmed.includes("..") || trimmed.startsWith("/") || trimmed.endsWith("/")) {
    return { ok: false, error: "Branch name contains invalid characters." };
  }
  return { ok: true, branch: trimmed };
}

/**
 * Discards only unstaged entries so staged changes remain intact in the index.
 */
export function discardUnstagedEntries(
  bridge: Pick<BridgeClient, "callSync">,
  entries: ReadonlyArray<Pick<GitStatusEntry, "path" | "staged">>,
): void {
  for (const entry of entries) {
    if (!entry.staged) {
      bridge.callSync("git.discard", { path: entry.path });
    }
  }
}
