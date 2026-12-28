import type {
  DiffHunk,
  DiffLine,
  GitCommit,
  GitState,
  GitStatusEntry,
  PreviewItem,
  PullRequestItem,
  TerminalLine,
  VirtualFile,
  VirtualFileNode,
  WorkspaceState,
} from "./types.ts";

export type {
  DiffHunk,
  DiffLine,
  GitCommit,
  PreviewItem,
  PullRequestItem,
  TerminalLine,
  VirtualFile,
  WorkspaceState,
};

export const MAX_DIFF = 600 * 1024;
const MAX_LCS_CELLS = 250_000;

export type PathValidationResult =
  | { ok: true; normalized: string }
  | { ok: false; error: string };

export function validateVirtualPath(path: string): PathValidationResult {
  if (typeof path !== "string") {
    return { ok: false, error: "Path must be a string." };
  }
  const trimmed = path.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: "Path cannot be empty." };
  }
  if (/[\x00-\x1f\x7f]/.test(trimmed)) {
    return { ok: false, error: "Path contains invalid control characters." };
  }
  if (trimmed.startsWith("/") || trimmed.startsWith("\\") || /^[A-Za-z]:/.test(trimmed)) {
    return { ok: false, error: "Absolute paths are not allowed in virtual workspace." };
  }

  const slashNormalized = trimmed.replace(/\\/g, "/");
  const rawSegments = slashNormalized.split("/");
  const cleanSegments: string[] = [];

  for (const seg of rawSegments) {
    if (seg === "" || seg === ".") {
      continue;
    }
    if (seg === "..") {
      return { ok: false, error: "Path traversal ('..') is not allowed." };
    }
    cleanSegments.push(seg);
  }

  if (cleanSegments.length === 0) {
    return { ok: false, error: "Path cannot be empty." };
  }

  return { ok: true, normalized: cleanSegments.join("/") };
}

function splitLines(text: string): string[] {
  if (text.length === 0) return [];
  const lines = text.split(/\r?\n/);
  if (text.endsWith("\n") && lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }
  return lines;
}

export function computeUnifiedDiff(oldText: string, newText: string): DiffLine[] {
  if (oldText === newText) {
    return [];
  }

  if (oldText.length > MAX_DIFF || newText.length > MAX_DIFF) {
    return [
      {
        kind: "del",
        oldLine: 1,
        text: `[diff omitted: old size ${oldText.length} bytes exceeds ${MAX_DIFF} bytes limit]`,
      },
      {
        kind: "add",
        newLine: 1,
        text: `[diff omitted: new size ${newText.length} bytes exceeds ${MAX_DIFF} bytes limit]`,
      },
    ];
  }

  const oldLines = splitLines(oldText);
  const newLines = splitLines(newText);

  let prefix = 0;
  while (
    prefix < oldLines.length &&
    prefix < newLines.length &&
    oldLines[prefix] === newLines[prefix]
  ) {
    prefix += 1;
  }

  let suffix = 0;
  while (
    suffix < oldLines.length - prefix &&
    suffix < newLines.length - prefix &&
    oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]
  ) {
    suffix += 1;
  }

  const out: DiffLine[] = [];

  for (let i = 0; i < prefix; i += 1) {
    out.push({
      kind: "context",
      oldLine: i + 1,
      newLine: i + 1,
      text: oldLines[i],
    });
  }

  const midOld = oldLines.slice(prefix, oldLines.length - suffix);
  const midNew = newLines.slice(prefix, newLines.length - suffix);
  const m = midOld.length;
  const n = midNew.length;

  if (m === 0 && n === 0) {
    // Only line-ending or trailing-newline whitespace differed.
    const lastIdx = Math.max(1, oldLines.length);
    out.push({
      kind: "del",
      oldLine: lastIdx,
      text: oldLines[lastIdx - 1] ?? "",
    });
    out.push({
      kind: "add",
      newLine: lastIdx,
      text: newLines[lastIdx - 1] ?? "",
    });
    return out;
  }

  if (m === 0) {
    for (let j = 0; j < n; j += 1) {
      out.push({ kind: "add", newLine: prefix + j + 1, text: midNew[j] });
    }
  } else if (n === 0) {
    for (let i = 0; i < m; i += 1) {
      out.push({ kind: "del", oldLine: prefix + i + 1, text: midOld[i] });
    }
  } else if (m * n > MAX_LCS_CELLS) {
    for (let i = 0; i < m; i += 1) {
      out.push({ kind: "del", oldLine: prefix + i + 1, text: midOld[i] });
    }
    for (let j = 0; j < n; j += 1) {
      out.push({ kind: "add", newLine: prefix + j + 1, text: midNew[j] });
    }
  } else {
    const stride = n + 1;
    const dp = new Int32Array((m + 1) * stride);

    for (let i = m - 1; i >= 0; i -= 1) {
      const rowOffset = i * stride;
      const nextRowOffset = (i + 1) * stride;
      for (let j = n - 1; j >= 0; j -= 1) {
        if (midOld[i] === midNew[j]) {
          dp[rowOffset + j] = dp[nextRowOffset + j + 1] + 1;
        } else {
          const down = dp[nextRowOffset + j];
          const right = dp[rowOffset + j + 1];
          dp[rowOffset + j] = down >= right ? down : right;
        }
      }
    }

    let i = 0;
    let j = 0;
    while (i < m && j < n) {
      if (midOld[i] === midNew[j]) {
        out.push({
          kind: "context",
          oldLine: prefix + i + 1,
          newLine: prefix + j + 1,
          text: midOld[i],
        });
        i += 1;
        j += 1;
      } else if (dp[(i + 1) * stride + j] >= dp[i * stride + j + 1]) {
        out.push({
          kind: "del",
          oldLine: prefix + i + 1,
          text: midOld[i],
        });
        i += 1;
      } else {
        out.push({
          kind: "add",
          newLine: prefix + j + 1,
          text: midNew[j],
        });
        j += 1;
      }
    }
    while (i < m) {
      out.push({ kind: "del", oldLine: prefix + i + 1, text: midOld[i] });
      i += 1;
    }
    while (j < n) {
      out.push({ kind: "add", newLine: prefix + j + 1, text: midNew[j] });
      j += 1;
    }
  }

  const oldTailStart = oldLines.length - suffix;
  const newTailStart = newLines.length - suffix;
  for (let k = 0; k < suffix; k += 1) {
    out.push({
      kind: "context",
      oldLine: oldTailStart + k + 1,
      newLine: newTailStart + k + 1,
      text: oldLines[oldTailStart + k],
    });
  }

  return out;
}

export function buildDiffHunks(lines: DiffLine[], contextLines = 3): DiffHunk[] {
  const changeIndices: number[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].kind !== "context") {
      changeIndices.push(i);
    }
  }
  if (changeIndices.length === 0) {
    return [];
  }

  const ranges: Array<{ start: number; end: number }> = [];
  for (const idx of changeIndices) {
    const start = Math.max(0, idx - contextLines);
    const end = Math.min(lines.length - 1, idx + contextLines);
    const prev = ranges[ranges.length - 1];
    if (prev && start <= prev.end + 1) {
      prev.end = Math.max(prev.end, end);
    } else {
      ranges.push({ start, end });
    }
  }

  return ranges.map(({ start, end }) => {
    const slice = lines.slice(start, end + 1);
    let oldCount = 0;
    let newCount = 0;
    let oldStart = 0;
    let newStart = 0;

    for (const line of slice) {
      if (line.kind === "context" || line.kind === "del") {
        if (oldStart === 0 && line.oldLine !== undefined) oldStart = line.oldLine;
        oldCount += 1;
      }
      if (line.kind === "context" || line.kind === "add") {
        if (newStart === 0 && line.newLine !== undefined) newStart = line.newLine;
        newCount += 1;
      }
    }

    const header = `@@ -${oldStart},${oldCount} +${newStart},${newCount} @@`;
    return {
      oldStart,
      oldCount,
      newStart,
      newCount,
      header,
      lines: slice,
    };
  });
}

export function formatUnifiedDiff(path: string, lines: DiffLine[]): string {
  if (lines.length === 0) return "";
  const hunks = buildDiffHunks(lines, 3);
  if (hunks.length === 0) return "";
  const out = [`--- a/${path}`, `+++ b/${path}`];
  for (const hunk of hunks) {
    out.push(hunk.header);
    for (const line of hunk.lines) {
      const prefix = line.kind === "add" ? "+" : line.kind === "del" ? "-" : " ";
      out.push(`${prefix}${line.text}`);
    }
  }
  return out.join("\n");
}

export function inferLanguageFromPath(path: string): string | undefined {
  const lower = path.toLowerCase();
  if (lower.endsWith(".tsx")) return "tsx";
  if (lower.endsWith(".ts")) return "typescript";
  if (lower.endsWith(".jsx")) return "jsx";
  if (lower.endsWith(".js") || lower.endsWith(".mjs") || lower.endsWith(".cjs")) return "javascript";
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".css")) return "css";
  if (lower.endsWith(".md")) return "markdown";
  if (lower.endsWith(".rs")) return "rust";
  if (lower.endsWith(".toml")) return "toml";
  if (lower.endsWith(".html")) return "html";
  if (lower.endsWith(".yml") || lower.endsWith(".yaml")) return "yaml";
  return undefined;
}

export function createEmptyWorkspaceState(rootName = "workspace"): WorkspaceState {
  return {
    rootName,
    branch: "main",
    branches: ["main"],
    files: {},
    headFiles: {},
    stagedPaths: [],
    commits: [],
    pullRequests: [],
    cwd: "",
    previews: [],
  };
}

export function workspaceFilesToTreeNodes(files: Record<string, string>): VirtualFileNode[] {
  const folderSet = new Set<string>();
  const filePaths = Object.keys(files).sort();

  for (const filePath of filePaths) {
    const parts = filePath.split("/");
    for (let i = 1; i < parts.length; i += 1) {
      folderSet.add(parts.slice(0, i).join("/"));
    }
  }

  const folders: VirtualFileNode[] = Array.from(folderSet)
    .sort()
    .map((folderPath) => ({
      path: folderPath,
      name: folderPath.split("/").pop() || folderPath,
      kind: "folder" as const,
    }));

  const fileNodes: VirtualFileNode[] = filePaths.map((filePath) => ({
    path: filePath,
    name: filePath.split("/").pop() || filePath,
    kind: "file" as const,
    language: inferLanguageFromPath(filePath),
    content: files[filePath],
  }));

  return [...folders, ...fileNodes];
}

function computeStatusFromState(state: WorkspaceState): {
  modified: string[];
  untracked: string[];
  staged: string[];
} {
  const stagedSet = new Set(state.stagedPaths);
  const allPaths = new Set([
    ...Object.keys(state.files),
    ...Object.keys(state.headFiles),
  ]);

  const modified: string[] = [];
  const untracked: string[] = [];
  const staged: string[] = [];

  for (const p of Array.from(allPaths).sort()) {
    const inWorking = Object.prototype.hasOwnProperty.call(state.files, p);
    const inHead = Object.prototype.hasOwnProperty.call(state.headFiles, p);
    const workContent = inWorking ? state.files[p] : undefined;
    const headContent = inHead ? state.headFiles[p] : undefined;

    if (workContent === headContent) {
      continue;
    }

    if (stagedSet.has(p)) {
      staged.push(p);
    } else if (inHead) {
      modified.push(p);
    } else {
      untracked.push(p);
    }
  }

  return { modified, untracked, staged };
}

export function workspaceToGitState(state: WorkspaceState): GitState {
  const status = computeStatusFromState(state);
  const stagedSet = new Set(status.staged);
  const entries: GitStatusEntry[] = [];

  const dirtyPaths = [...status.staged, ...status.modified, ...status.untracked].sort();
  for (const p of dirtyPaths) {
    const inWorking = Object.prototype.hasOwnProperty.call(state.files, p);
    const inHead = Object.prototype.hasOwnProperty.call(state.headFiles, p);
    const oldText = inHead ? state.headFiles[p] : "";
    const newText = inWorking ? state.files[p] : "";
    const diffLines = computeUnifiedDiff(oldText, newText);
    const diff = formatUnifiedDiff(p, diffLines);

    let entryStatus: GitStatusEntry["status"];
    if (!inHead && inWorking) {
      entryStatus = stagedSet.has(p) ? "added" : "untracked";
    } else if (inHead && !inWorking) {
      entryStatus = "deleted";
    } else {
      entryStatus = "modified";
    }

    entries.push({
      path: p,
      status: entryStatus,
      staged: stagedSet.has(p),
      diff,
    });
  }

  return {
    branch: state.branch,
    branches: [...state.branches],
    entries,
    commits: [...state.commits],
  };
}

function generateCommitHash(seed: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seed.length; i += 1) {
    const code = seed.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  const parts: string[] = [];
  for (let i = 0; i < 5; i += 1) {
    h1 = Math.imul(h1 ^ (h2 >>> 3), 0x27d4eb2d) >>> 0;
    h2 = Math.imul(h2 ^ (h1 >>> 5), 0x165667b1) >>> 0;
    parts.push((h1 ^ h2).toString(16).padStart(8, "0"));
  }
  return parts.join("").slice(0, 40);
}

export interface WorkspaceActions {
  writeFile(path: string, content: string): void;
  deleteFile(path: string): void;
  stage(path: string): void;
  unstage(path: string): void;
  discard(path: string): void;
  commit(message: string): GitCommit;
  checkout(branch: string, create?: boolean): void;
  getStatus(): { modified: string[]; untracked: string[]; staged: string[] };
}

export function createWorkspaceActions(
  getState: () => WorkspaceState,
  setState: (next: WorkspaceState) => void,
): WorkspaceActions {
  let commitSeq = 0;

  return {
    writeFile(path: string, content: string): void {
      const check = validateVirtualPath(path);
      if (!check.ok) {
        throw new Error(check.error);
      }
      const state = getState();
      const normalized = check.normalized;
      const nextFiles = { ...state.files, [normalized]: content };
      const matchesHead =
        Object.prototype.hasOwnProperty.call(state.headFiles, normalized) &&
        state.headFiles[normalized] === content;
      const nextStaged = matchesHead
        ? state.stagedPaths.filter((p) => p !== normalized)
        : state.stagedPaths;

      setState({
        ...state,
        files: nextFiles,
        stagedPaths: nextStaged,
      });
    },

    deleteFile(path: string): void {
      const check = validateVirtualPath(path);
      if (!check.ok) {
        throw new Error(check.error);
      }
      const state = getState();
      const normalized = check.normalized;
      const nextFiles = { ...state.files };
      delete nextFiles[normalized];

      const inHead = Object.prototype.hasOwnProperty.call(state.headFiles, normalized);
      const nextStaged = inHead
        ? state.stagedPaths
        : state.stagedPaths.filter((p) => p !== normalized);

      setState({
        ...state,
        files: nextFiles,
        stagedPaths: nextStaged,
      });
    },

    stage(path: string): void {
      const check = validateVirtualPath(path);
      if (!check.ok) {
        throw new Error(check.error);
      }
      const state = getState();
      const normalized = check.normalized;
      const inWorking = Object.prototype.hasOwnProperty.call(state.files, normalized);
      const inHead = Object.prototype.hasOwnProperty.call(state.headFiles, normalized);
      if (!inWorking && !inHead) return;
      if (inWorking && inHead && state.files[normalized] === state.headFiles[normalized]) {
        return;
      }
      if (state.stagedPaths.includes(normalized)) return;

      setState({
        ...state,
        stagedPaths: [...state.stagedPaths, normalized],
      });
    },

    unstage(path: string): void {
      const check = validateVirtualPath(path);
      if (!check.ok) {
        throw new Error(check.error);
      }
      const state = getState();
      const normalized = check.normalized;
      if (!state.stagedPaths.includes(normalized)) return;

      setState({
        ...state,
        stagedPaths: state.stagedPaths.filter((p) => p !== normalized),
      });
    },

    discard(path: string): void {
      const check = validateVirtualPath(path);
      if (!check.ok) {
        throw new Error(check.error);
      }
      const state = getState();
      const normalized = check.normalized;
      const nextFiles = { ...state.files };
      if (Object.prototype.hasOwnProperty.call(state.headFiles, normalized)) {
        nextFiles[normalized] = state.headFiles[normalized];
      } else {
        delete nextFiles[normalized];
      }

      setState({
        ...state,
        files: nextFiles,
        stagedPaths: state.stagedPaths.filter((p) => p !== normalized),
      });
    },

    commit(message: string): GitCommit {
      const trimmed = message.trim();
      if (!trimmed) {
        throw new Error("Commit message cannot be empty.");
      }
      const state = getState();
      const status = computeStatusFromState(state);
      if (status.staged.length === 0) {
        throw new Error("Nothing staged to commit.");
      }

      const nextHeadFiles = { ...state.headFiles };
      for (const p of status.staged) {
        if (Object.prototype.hasOwnProperty.call(state.files, p)) {
          nextHeadFiles[p] = state.files[p];
        } else {
          delete nextHeadFiles[p];
        }
      }

      commitSeq += 1;
      const hash = generateCommitHash(
        `${state.branch}:${trimmed}:${state.commits.length}:${commitSeq}:${Date.now()}:${status.staged.join(",")}`,
      );
      const commitRecord: GitCommit = {
        hash,
        shortHash: hash.slice(0, 7),
        message: trimmed,
        author: "local",
        date: new Date().toISOString().slice(0, 10),
        parents: state.commits[0] ? [state.commits[0].hash] : [],
        filesChanged: [...status.staged],
      };

      setState({
        ...state,
        headFiles: nextHeadFiles,
        stagedPaths: [],
        commits: [commitRecord, ...state.commits],
      });

      return commitRecord;
    },

    checkout(branch: string, create = false): void {
      const trimmed = branch.trim();
      if (!trimmed || /\s/.test(trimmed) || trimmed.includes("..")) {
        throw new Error(`Invalid branch name: '${branch}'.`);
      }
      const state = getState();
      const exists = state.branches.includes(trimmed);
      if (!exists && !create) {
        throw new Error(`Branch '${trimmed}' does not exist.`);
      }

      const nextBranches = exists ? state.branches : [...state.branches, trimmed];
      setState({
        ...state,
        branch: trimmed,
        branches: nextBranches,
      });
    },

    getStatus(): { modified: string[]; untracked: string[]; staged: string[] } {
      return computeStatusFromState(getState());
    },
  };
}

function resolveRelativePath(cwd: string, target: string): PathValidationResult {
  if (!target || target === ".") {
    return cwd ? { ok: true, normalized: cwd } : { ok: true, normalized: "" };
  }
  const combined = cwd ? `${cwd}/${target}` : target;
  return validateVirtualPath(combined);
}

function hasDirectory(files: Record<string, string>, dirPath: string): boolean {
  if (dirPath === "") return true;
  const prefix = `${dirPath}/`;
  return Object.keys(files).some((p) => p.startsWith(prefix));
}

function listDirectory(files: Record<string, string>, dirPath: string): string[] {
  const prefix = dirPath ? `${dirPath}/` : "";
  const entries = new Set<string>();
  for (const filePath of Object.keys(files)) {
    if (!filePath.startsWith(prefix)) continue;
    const rest = filePath.slice(prefix.length);
    const slash = rest.indexOf("/");
    if (slash === -1) {
      entries.add(rest);
    } else {
      entries.add(`${rest.slice(0, slash)}/`);
    }
  }
  return Array.from(entries).sort((a, b) => {
    const aDir = a.endsWith("/");
    const bDir = b.endsWith("/");
    if (aDir !== bDir) return aDir ? -1 : 1;
    return a.localeCompare(b);
  });
}

export function evaluateTerminalCommand(
  state: WorkspaceState,
  rawCommand: string,
): { lines: string[]; nextCwd?: string; clear?: boolean } {
  const trimmed = rawCommand.trim();
  if (!trimmed) {
    return { lines: [] };
  }

  const cwd = state.cwd ?? "";
  const tokens = trimmed.split(/\s+/);
  const cmd = tokens[0];
  const args = tokens.slice(1);

  if (cmd === "clear") {
    return { lines: [], clear: true };
  }

  if (cmd === "help") {
    return {
      lines: [
        "Available commands:",
        "  pwd, ls [dir], cd [dir], cat <file>, echo <text>",
        "  git status, git branch, git log, git diff [path]",
        "  git add <path|.>, git reset <path>, git commit -m <msg>, git checkout [-b] <branch>",
        "  touch <file>, rm <file>, pnpm test, clear",
      ],
    };
  }

  if (cmd === "pwd") {
    return { lines: [cwd ? `/${state.rootName}/${cwd}` : `/${state.rootName}`] };
  }

  if (cmd === "whoami") {
    return { lines: ["local"] };
  }

  if (cmd === "uname") {
    return { lines: ["Darwin"] };
  }

  if (cmd === "echo") {
    return { lines: [trimmed.slice(4).trim()] };
  }

  if (cmd === "ls") {
    const targetArg = args[0];
    if (!targetArg || targetArg === ".") {
      return { lines: listDirectory(state.files, cwd) };
    }
    if (targetArg === "/" || targetArg === "~") {
      return { lines: listDirectory(state.files, "") };
    }
    const resolved = resolveRelativePath(cwd, targetArg);
    if (!resolved.ok) {
      return { lines: [`ls: ${targetArg}: ${resolved.error}`] };
    }
    if (Object.prototype.hasOwnProperty.call(state.files, resolved.normalized)) {
      return { lines: [resolved.normalized] };
    }
    if (hasDirectory(state.files, resolved.normalized)) {
      return { lines: listDirectory(state.files, resolved.normalized) };
    }
    return { lines: [`ls: ${targetArg}: No such file or directory`] };
  }

  if (cmd === "cd") {
    const targetArg = args[0] ?? "";
    if (!targetArg || targetArg === "/" || targetArg === "~") {
      return { lines: [], nextCwd: "" };
    }
    if (targetArg === "..") {
      if (!cwd) return { lines: [], nextCwd: "" };
      const parts = cwd.split("/");
      parts.pop();
      return { lines: [], nextCwd: parts.join("/") };
    }
    const resolved = resolveRelativePath(cwd, targetArg);
    if (!resolved.ok) {
      return { lines: [`cd: ${targetArg}: ${resolved.error}`] };
    }
    if (!hasDirectory(state.files, resolved.normalized)) {
      return { lines: [`cd: no such directory: ${targetArg}`] };
    }
    return { lines: [], nextCwd: resolved.normalized };
  }

  if (cmd === "cat") {
    const targetArg = args[0];
    if (!targetArg) {
      return { lines: ["cat: missing file operand"] };
    }
    const resolved = resolveRelativePath(cwd, targetArg);
    if (!resolved.ok) {
      return { lines: [`cat: ${targetArg}: ${resolved.error}`] };
    }
    if (!Object.prototype.hasOwnProperty.call(state.files, resolved.normalized)) {
      return { lines: [`cat: ${targetArg}: No such file or directory`] };
    }
    return { lines: splitLines(state.files[resolved.normalized]) };
  }

  if (cmd === "git") {
    const sub = args[0] ?? "status";
    if (sub === "status") {
      const status = computeStatusFromState(state);
      const lines = [`On branch ${state.branch}`];
      if (status.staged.length === 0 && status.modified.length === 0 && status.untracked.length === 0) {
        lines.push("nothing to commit, working tree clean");
        return { lines };
      }
      if (status.staged.length > 0) {
        lines.push("Changes to be committed:");
        for (const p of status.staged) {
          const inHead = Object.prototype.hasOwnProperty.call(state.headFiles, p);
          const inWork = Object.prototype.hasOwnProperty.call(state.files, p);
          const label = !inHead ? "new file" : !inWork ? "deleted" : "modified";
          lines.push(`  ${label}:   ${p}`);
        }
      }
      if (status.modified.length > 0) {
        lines.push("Changes not staged for commit:");
        for (const p of status.modified) {
          const inWork = Object.prototype.hasOwnProperty.call(state.files, p);
          const label = !inWork ? "deleted" : "modified";
          lines.push(`  ${label}:   ${p}`);
        }
      }
      if (status.untracked.length > 0) {
        lines.push("Untracked files:");
        for (const p of status.untracked) {
          lines.push(`  ${p}`);
        }
      }
      return { lines };
    }

    if (sub === "branch") {
      return {
        lines: state.branches.map((b) => (b === state.branch ? `* ${b}` : `  ${b}`)),
      };
    }

    if (sub === "log") {
      if (state.commits.length === 0) {
        return { lines: ["No commits yet."] };
      }
      return {
        lines: state.commits.map(
          (c) => `${c.shortHash} ${c.message} (${c.author}, ${c.date})`,
        ),
      };
    }

    if (sub === "diff") {
      const target = args[1];
      const status = computeStatusFromState(state);
      const candidates = target
        ? [resolveRelativePath(cwd, target)].flatMap((r) => (r.ok ? [r.normalized] : []))
        : [...status.staged, ...status.modified];
      const lines: string[] = [];
      for (const p of candidates) {
        const oldText = state.headFiles[p] ?? "";
        const newText = state.files[p] ?? "";
        const formatted = formatUnifiedDiff(p, computeUnifiedDiff(oldText, newText));
        if (formatted) {
          lines.push(...formatted.split("\n"));
        }
      }
      return { lines: lines.length > 0 ? lines : ["(no diff)"] };
    }
  }

  if (
    (cmd === "pnpm" || cmd === "npm") &&
    args[0] === "test"
  ) {
    const fileCount = Object.keys(state.files).length;
    return {
      lines: [
        `> ${state.rootName}@0.1.0 test`,
        `✓ virtual workspace checks passed (${fileCount} file(s) on ${state.branch})`,
      ],
    };
  }

  if (cmd === "vitest") {
    return {
      lines: [
        `RUN  ${state.rootName}`,
        `✓ ${Object.keys(state.files).length} workspace files verified`,
      ],
    };
  }

  return { lines: [`zsh: command not found: ${cmd}`] };
}
