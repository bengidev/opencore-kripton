import { canEnablePlugin } from "./pluginGuards.ts";
import { createEmptyBridgeState, createSeedBridgeState } from "./seedData.ts";
import { isForbiddenKey, sanitizeThemeCssVars } from "./themeGuards.ts";
import {
  BRIDGE_STORAGE_KEY,
  BRIDGE_TOPICS,
  type AccountState,
  type AcpRegistryEntry,
  type BillingPlanId,
  type BillingState,
  type BridgeClient,
  type BridgeState,
  type ChatMessage,
  type ChatTokenEvent,
  type CloudState,
  type DeviceRecord,
  type InvitationRecord,
  type McpServerRecord,
  type MemberRecord,
  type NamespaceHandlerMap,
  type PreviewItem,
  type ProjectRecord,
  type ProviderRecord,
  type PullRequestItem,
  type RpcNamespace,
  type SessionRecord,
  type SigningKeyRecord,
  type WorkspaceState,
} from "./types.ts";
import {
  computeUnifiedDiff,
  createEmptyWorkspaceState,
  createWorkspaceActions,
  evaluateTerminalCommand,
  formatUnifiedDiff,
  inferLanguageFromPath,
  validateVirtualPath,
  workspaceFilesToTreeNodes,
  workspaceToGitState,
} from "./workspaceStore.ts";

export interface LocalBridgeOptions {
  storage?: Storage;
  search?: string;
}

type TopicListener = (payload: unknown) => void;
type SharedListener = () => void;

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function extractId(params: unknown): string {
  if (typeof params === "string") return params;
  const p = asRecord(params);
  return asString(p.id ?? p.projectId ?? p.sessionId ?? p.keyId ?? p.serverId);
}

function makeFakeFingerprint(seed: string): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz0123456789";
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let out = "";
  let state = Math.abs(hash) + 7;
  for (let i = 0; i < 42; i += 1) {
    state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff;
    out += chars[state % chars.length];
  }
  return `SHA256:${out}`;
}

function futureDateString(daysFromNow: number): string {
  const d = new Date(Date.now() + daysFromNow * 86_400_000);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

const PLAN_CREDITS: Record<BillingPlanId, number> = {
  local: 0,
  pro: 1000,
  team: 5000,
};

function parseSearchParams(search: string): URLSearchParams {
  const normalized = search.startsWith("?") ? search.slice(1) : search;
  return new URLSearchParams(normalized);
}

function defaultStorage(): Storage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

function defaultSearch(): string {
  if (typeof window === "undefined" || !window.location) return "";
  return window.location.search ?? "";
}

function hydrateWorkspace(
  candidate: Partial<BridgeState>,
  base: BridgeState,
): WorkspaceState {
  const empty = createEmptyWorkspaceState(
    Array.isArray(candidate.projects) && candidate.projects[0]?.name
      ? candidate.projects[0].name
      : "workspace",
  );
  const raw = candidate.workspace;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const files =
      raw.files && typeof raw.files === "object" && !Array.isArray(raw.files)
        ? (raw.files as Record<string, string>)
        : empty.files;
    const headFiles =
      raw.headFiles && typeof raw.headFiles === "object" && !Array.isArray(raw.headFiles)
        ? (raw.headFiles as Record<string, string>)
        : { ...files };
    return {
      rootName: typeof raw.rootName === "string" ? raw.rootName : empty.rootName,
      branch: typeof raw.branch === "string" ? raw.branch : empty.branch,
      branches: Array.isArray(raw.branches) ? raw.branches : empty.branches,
      files,
      headFiles,
      stagedPaths: Array.isArray(raw.stagedPaths) ? raw.stagedPaths : [],
      commits: Array.isArray(raw.commits) ? raw.commits : [],
      pullRequests: Array.isArray(raw.pullRequests)
        ? raw.pullRequests
        : Array.isArray(candidate.pulls)
          ? candidate.pulls
          : base.pulls,
      cwd: typeof raw.cwd === "string" ? raw.cwd : "",
      previews: Array.isArray(raw.previews) ? raw.previews : [],
    };
  }

  // Fallback migration from M1 persisted files/git/pulls
  const legacyFiles: Record<string, string> = {};
  if (Array.isArray(candidate.files)) {
    for (const node of candidate.files) {
      if (node && node.kind === "file" && typeof node.path === "string") {
        legacyFiles[node.path] = typeof node.content === "string" ? node.content : "";
      }
    }
  }
  const legacyGit =
    candidate.git && typeof candidate.git === "object" && !Array.isArray(candidate.git)
      ? candidate.git
      : base.git;

  return {
    ...empty,
    branch: typeof legacyGit.branch === "string" ? legacyGit.branch : empty.branch,
    branches: Array.isArray(legacyGit.branches) ? legacyGit.branches : empty.branches,
    files: legacyFiles,
    headFiles: { ...legacyFiles },
    stagedPaths: Array.isArray(legacyGit.entries)
      ? legacyGit.entries.filter((e) => e.staged).map((e) => e.path)
      : [],
    commits: Array.isArray(legacyGit.commits) ? legacyGit.commits : [],
    pullRequests: Array.isArray(candidate.pulls) ? candidate.pulls : base.pulls,
  };
}

function loadPersistedState(storage: Storage | undefined): BridgeState | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(BRIDGE_STORAGE_KEY);
    if (typeof raw !== "string") return null;
    const parsed: unknown = JSON.parse(raw, (key, value) =>
      isForbiddenKey(key) ? undefined : value,
    );
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const candidate = parsed as Partial<BridgeState>;
    if (candidate.version !== 1) return null;
    if (!Array.isArray(candidate.sessions)) return null;
    if (
      !candidate.account ||
      typeof candidate.account !== "object" ||
      Array.isArray(candidate.account) ||
      typeof candidate.account.state !== "string"
    ) {
      return null;
    }

    const base = createEmptyBridgeState();
    const workspace = hydrateWorkspace(candidate, base);
    const derivedFiles = workspaceFilesToTreeNodes(workspace.files);
    const derivedGit = workspaceToGitState(workspace);
    const hydratedProjects = Array.isArray(candidate.projects) ? candidate.projects : base.projects;
    const hydratedMessages =
      candidate.messages && typeof candidate.messages === "object" && !Array.isArray(candidate.messages)
        ? candidate.messages
        : base.messages;
    const hydratedDevices = Array.isArray(candidate.devices) ? candidate.devices : base.devices;
    const hydratedAgents = Array.isArray(candidate.agents) ? candidate.agents : base.agents;
    const hydratedMcpServers = Array.isArray(candidate.mcpServers)
      ? candidate.mcpServers
      : base.mcpServers;
    const hydratedPlugins = Array.isArray(candidate.plugins) ? candidate.plugins : base.plugins;
    const hydratedTemplates = Array.isArray(candidate.templates) ? candidate.templates : base.templates;
    const hydratedThemes = Array.isArray(candidate.themes)
      ? candidate.themes.map((theme) =>
          theme && typeof theme === "object" && theme.cssVars
            ? { ...theme, cssVars: sanitizeThemeCssVars(theme.cssVars) }
            : theme,
        )
      : base.themes;
    const mergedShared: Record<string, unknown> = {
      ...base.shared,
      ...(candidate.shared && typeof candidate.shared === "object" && !Array.isArray(candidate.shared)
        ? candidate.shared
        : {}),
      sessions: candidate.sessions,
      projects: hydratedProjects,
      "chat.messages": hydratedMessages,
      "kripton.devices": hydratedDevices,
      account: candidate.account,
      agents: hydratedAgents,
      "mcp.servers": hydratedMcpServers,
      plugins: hydratedPlugins,
      templates: hydratedTemplates,
      "themes.library": hydratedThemes,
      "files.git": {
        branch: derivedGit.branch,
        branches: derivedGit.branches,
        entries: derivedGit.entries,
        commits: derivedGit.commits,
        stagedPaths: workspace.stagedPaths,
      },
      previews: workspace.previews ?? [],
    };

    return {
      ...base,
      ...candidate,
      version: 1,
      account: candidate.account as AccountState,
      sessions: candidate.sessions as SessionRecord[],
      projects: hydratedProjects,
      messages: hydratedMessages,
      pulls: workspace.pullRequests,
      files: derivedFiles,
      git: derivedGit,
      workspace,
      devices: hydratedDevices,
      agents: hydratedAgents,
      mcpServers: hydratedMcpServers,
      plugins: hydratedPlugins,
      templates: hydratedTemplates,
      themes: hydratedThemes,
      homeActions: Array.isArray(candidate.homeActions) ? candidate.homeActions : base.homeActions,
      shared: mergedShared,
    };
  } catch {
    return null;
  }
}

function splitMethod(fullMethod: string): { namespace: string; action: string } {
  const dot = fullMethod.indexOf(".");
  if (dot <= 0 || dot === fullMethod.length - 1) {
    return { namespace: fullMethod, action: "" };
  }
  return {
    namespace: fullMethod.slice(0, dot),
    action: fullMethod.slice(dot + 1),
  };
}

let idCounter = 1;
function nextId(prefix: string): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

const STREAM_CHUNKS = [
  "I checked ",
  "your local workspace ",
  "and updated ",
  "the bridge state.\n\n",
  "Everything is persisted locally under `ok.kripton.bridge.v1`.",
];

export function createLocalBridgeProvider(options?: LocalBridgeOptions): BridgeClient {
  const storage = options && "storage" in options ? options.storage : defaultStorage();
  const search = options?.search ?? defaultSearch();
  const query = parseSearchParams(search);
  const demoMode = query.get("demo") === "1";
  const onboardingMode = query.get("onboarding") === "1";

  const persisted = demoMode ? null : loadPersistedState(storage);
  const state: BridgeState = demoMode
    ? createSeedBridgeState()
    : (persisted ?? createEmptyBridgeState());

  if ((!demoMode && !persisted) || onboardingMode) {
    state.shared["window.onboarding"] = "onboarding";
  }

  const shared = new Map<string, unknown>(Object.entries(state.shared));
  const sharedListeners = new Map<string, Set<SharedListener>>();
  const topicListeners = new Map<string, Set<TopicListener>>();
  const activeTimers = new Map<string, Array<ReturnType<typeof setTimeout>>>();

  function persist(): void {
    if (!storage) return;
    try {
      const snapshotShared: Record<string, unknown> = {};
      for (const [k, v] of shared.entries()) {
        snapshotShared[k] = v;
      }
      state.shared = snapshotShared;
      storage.setItem(BRIDGE_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota or serialization errors in restricted environments.
    }
  }

  function emitTopic(topic: string, payload: unknown): void {
    const listeners = topicListeners.get(topic);
    if (!listeners || listeners.size === 0) return;
    for (const listener of Array.from(listeners)) {
      listener(payload);
    }
  }

  function notifyShared(key: string): void {
    const listeners = sharedListeners.get(key);
    if (!listeners || listeners.size === 0) return;
    for (const listener of Array.from(listeners)) {
      listener();
    }
  }

  function syncCoreSliceFromShared(key: string, value: unknown): void {
    switch (key) {
      case "sessions":
        if (Array.isArray(value)) state.sessions = value as SessionRecord[];
        break;
      case "projects":
        if (Array.isArray(value)) state.projects = value as ProjectRecord[];
        break;
      case "kripton.devices":
        if (Array.isArray(value)) state.devices = value as DeviceRecord[];
        break;
      case "account":
        if (value && typeof value === "object") state.account = value as AccountState;
        break;
      case "chat.messages":
        if (value && typeof value === "object" && !Array.isArray(value)) {
          state.messages = value as Record<string, ChatMessage[]>;
        }
        break;
      case "agents":
        if (Array.isArray(value)) state.agents = value as BridgeState["agents"];
        break;
      case "mcp.servers":
        if (Array.isArray(value)) state.mcpServers = value as BridgeState["mcpServers"];
        break;
      case "plugins":
        if (Array.isArray(value)) state.plugins = value as BridgeState["plugins"];
        break;
      case "templates":
        if (Array.isArray(value)) state.templates = value as BridgeState["templates"];
        break;
      case "themes.library":
        if (Array.isArray(value)) state.themes = value as BridgeState["themes"];
        break;
      default:
        break;
    }
  }

  function setShared<T = unknown>(key: string, value: T): void {
    shared.set(key, value);
    state.shared[key] = value;
    syncCoreSliceFromShared(key, value);
    persist();
    notifyShared(key);
  }

  function getShared<T = unknown>(key: string): T {
    return shared.get(key) as T;
  }

  function syncWorkspaceState(fileEvent?: { kind: string; path: string }): void {
    state.files = workspaceFilesToTreeNodes(state.workspace.files);
    state.git = workspaceToGitState(state.workspace);
    state.pulls = state.workspace.pullRequests;

    setShared("files.git", {
      branch: state.git.branch,
      branches: state.git.branches,
      entries: state.git.entries,
      commits: state.git.commits,
      stagedPaths: state.workspace.stagedPaths,
    });

    const currentGithub = asRecord(getShared("github"));
    setShared("github", {
      ...currentGithub,
      pulls: state.workspace.pullRequests,
    });

    setShared("previews", state.workspace.previews ?? []);

    if (fileEvent) {
      const prevEvents = Array.isArray(getShared("files.events"))
        ? (getShared<Array<Record<string, unknown>>>("files.events") ?? [])
        : [];
      const nextEvents = [
        { ...fileEvent, timestamp: Date.now() },
        ...prevEvents,
      ].slice(0, 30);
      setShared("files.events", nextEvents);
    }
  }

  function updatePullRequestState(
    prNumber: number,
    nextState: PullRequestItem["state"],
  ): { ok: true; pulls: PullRequestItem[] } | { ok: false; error: string } {
    if (!state.workspace.pullRequests.some((pr) => pr.number === prNumber)) {
      return { ok: false, error: "Pull request not found." };
    }
    const now = Date.now();
    const nextPulls: PullRequestItem[] = state.workspace.pullRequests.map((pr) =>
      pr.number === prNumber ? { ...pr, state: nextState, updatedAt: now } : pr,
    );
    state.workspace = { ...state.workspace, pullRequests: nextPulls };
    if (state.sessions.some((s) => s.prNumber === prNumber)) {
      setShared(
        "sessions",
        state.sessions.map((s) =>
          s.prNumber === prNumber ? { ...s, prState: nextState } : s,
        ),
      );
    }
    syncWorkspaceState();
    return { ok: true, pulls: nextPulls };
  }

  const workspaceActions = createWorkspaceActions(
    () => state.workspace,
    (next) => {
      state.workspace = next;
    },
  );

  function resolveWorkspacePath(rawPath: string, allowRelativeToCwd = false): string {
    const candidate =
      allowRelativeToCwd && state.workspace.cwd && !rawPath.includes("/")
        ? `${state.workspace.cwd}/${rawPath}`
        : rawPath;
    const check = validateVirtualPath(candidate);
    if (!check.ok) {
      throw new Error(check.error);
    }
    return check.normalized;
  }

  function runTerminalLine(rawCommand: string): {
    output: string;
    lines: string[];
    cwd: string;
    clear?: boolean;
  } {
    const trimmed = rawCommand.trim();
    const cwd = state.workspace.cwd ?? "";
    if (!trimmed) {
      return { output: "", lines: [], cwd };
    }

    const tokens = trimmed.split(/\s+/);
    const cmd = tokens[0];
    const args = tokens.slice(1);

    // Handle stateful workspace mutations from terminal so Files/Git panes stay coupled.
    if (cmd === "touch" && args[0]) {
      try {
        const target = resolveWorkspacePath(args[0], true);
        if (!Object.prototype.hasOwnProperty.call(state.workspace.files, target)) {
          workspaceActions.writeFile(target, "");
          syncWorkspaceState({ kind: "create", path: target });
        }
        return { output: "", lines: [], cwd };
      } catch (err) {
        const msg = `touch: ${err instanceof Error ? err.message : String(err)}`;
        return { output: msg, lines: [msg], cwd };
      }
    }

    if (cmd === "rm" && args[0]) {
      try {
        const target = resolveWorkspacePath(args[0], true);
        if (!Object.prototype.hasOwnProperty.call(state.workspace.files, target)) {
          const msg = `rm: ${args[0]}: No such file or directory`;
          return { output: msg, lines: [msg], cwd };
        }
        workspaceActions.deleteFile(target);
        syncWorkspaceState({ kind: "delete", path: target });
        return { output: "", lines: [], cwd };
      } catch (err) {
        const msg = `rm: ${err instanceof Error ? err.message : String(err)}`;
        return { output: msg, lines: [msg], cwd };
      }
    }

    if (cmd === "git" && args[0] === "add" && args[1]) {
      try {
        if (args[1] === "." || args[1] === "-A" || args[1] === "--all") {
          const st = workspaceActions.getStatus();
          for (const p of [...st.modified, ...st.untracked]) {
            workspaceActions.stage(p);
          }
          syncWorkspaceState({ kind: "git.stage", path: "*" });
          return { output: "", lines: [], cwd };
        }
        const target = resolveWorkspacePath(args[1], true);
        workspaceActions.stage(target);
        syncWorkspaceState({ kind: "git.stage", path: target });
        return { output: "", lines: [], cwd };
      } catch (err) {
        const msg = `git add: ${err instanceof Error ? err.message : String(err)}`;
        return { output: msg, lines: [msg], cwd };
      }
    }

    if (cmd === "git" && (args[0] === "reset" || args[0] === "restore") && args[1]) {
      try {
        const target = resolveWorkspacePath(args[1], true);
        if (args[0] === "reset") {
          workspaceActions.unstage(target);
          syncWorkspaceState({ kind: "git.unstage", path: target });
        } else {
          workspaceActions.discard(target);
          syncWorkspaceState({ kind: "git.discard", path: target });
        }
        return { output: "", lines: [], cwd };
      } catch (err) {
        const msg = `git ${args[0]}: ${err instanceof Error ? err.message : String(err)}`;
        return { output: msg, lines: [msg], cwd };
      }
    }

    if (cmd === "git" && args[0] === "commit") {
      const mMatch = trimmed.match(/git\s+commit\s+-m\s+(?:"([^"]+)"|'([^']+)'|(\S+))/);
      const message = (mMatch?.[1] ?? mMatch?.[2] ?? mMatch?.[3] ?? "").trim();
      if (!message) {
        const msg = 'usage: git commit -m "message"';
        return { output: msg, lines: [msg], cwd };
      }
      try {
        const committed = workspaceActions.commit(message);
        syncWorkspaceState({ kind: "git.commit", path: committed.shortHash });
        const line = `[${state.workspace.branch} ${committed.shortHash}] ${committed.message}`;
        return { output: line, lines: [line], cwd };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return { output: msg, lines: [msg], cwd };
      }
    }

    if (cmd === "git" && args[0] === "checkout" && args[1]) {
      const create = args[1] === "-b";
      const branchName = create ? args[2] : args[1];
      if (!branchName) {
        const msg = "usage: git checkout [-b] <branch>";
        return { output: msg, lines: [msg], cwd };
      }
      try {
        workspaceActions.checkout(branchName, create);
        syncWorkspaceState({ kind: "git.checkout", path: branchName });
        const line = `Switched to ${create ? "a new " : ""}branch '${branchName}'`;
        return { output: line, lines: [line], cwd };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return { output: msg, lines: [msg], cwd };
      }
    }

    const res = evaluateTerminalCommand(state.workspace, trimmed);
    if (res.nextCwd !== undefined) {
      state.workspace = { ...state.workspace, cwd: res.nextCwd };
      persist();
    }
    const nextCwd = res.nextCwd !== undefined ? res.nextCwd : cwd;
    return {
      output: res.lines.join("\n"),
      lines: res.lines,
      cwd: nextCwd,
      clear: res.clear,
    };
  }

  function subscribeShared(key: string, listener: SharedListener): () => void {
    let set = sharedListeners.get(key);
    if (!set) {
      set = new Set();
      sharedListeners.set(key, set);
    }
    set.add(listener);
    return () => {
      const current = sharedListeners.get(key);
      if (!current) return;
      current.delete(listener);
      if (current.size === 0) sharedListeners.delete(key);
    };
  }

  function subscribe<T = unknown>(topic: string, listener: (payload: T) => void): () => void {
    const wrapped = listener as TopicListener;
    let set = topicListeners.get(topic);
    if (!set) {
      set = new Set();
      topicListeners.set(topic, set);
    }
    set.add(wrapped);
    return () => {
      const current = topicListeners.get(topic);
      if (!current) return;
      current.delete(wrapped);
      if (current.size === 0) topicListeners.delete(topic);
    };
  }

  function clearStreamTimers(sessionId?: string): void {
    if (sessionId) {
      const timers = activeTimers.get(sessionId);
      if (timers) {
        for (const timer of timers) clearTimeout(timer);
        activeTimers.delete(sessionId);
      }
      return;
    }
    for (const timers of activeTimers.values()) {
      for (const timer of timers) clearTimeout(timer);
    }
    activeTimers.clear();
  }

  function finalizeStreamingMessages(sessionId?: string): void {
    const targetIds = sessionId ? [sessionId] : Object.keys(state.messages);
    const finalized: ChatTokenEvent[] = [];
    let nextMessages: Record<string, ChatMessage[]> | null = null;

    for (const id of targetIds) {
      const list = state.messages[id];
      if (!list || !list.some((m) => m.streaming)) continue;
      if (!nextMessages) nextMessages = { ...state.messages };
      nextMessages[id] = list.map((m) => {
        if (!m.streaming) return m;
        finalized.push({
          sessionId: id,
          messageId: m.id,
          token: "",
          text: m.content,
          done: true,
        });
        return { ...m, streaming: false };
      });
    }

    if (nextMessages) {
      setShared("chat.messages", nextMessages);
      for (const event of finalized) {
        emitTopic(BRIDGE_TOPICS.chatDone, event);
      }
    }
  }

  function ensureSession(sessionId?: string, titleHint?: string): SessionRecord {
    const targetId = sessionId || (getShared<string | null>("kripton.session") ?? "");
    const existing = state.sessions.find((s) => s.id === targetId);
    if (existing) return existing;

    const now = Date.now();
    const record: SessionRecord = {
      id: targetId || nextId("sess"),
      title: (titleHint ?? "New chat").slice(0, 64) || "New chat",
      projectId: getShared<string | null>("kripton.project") ?? null,
      deviceId: getShared<string>("kripton.device") || "local",
      status: "idle",
      archived: false,
      unread: false,
      updatedAt: now,
      createdAt: now,
      model: "kripton-code-1",
      access: "full",
      parentSessionId: null,
    };
    const nextSessions = [record, ...state.sessions];
    setShared("sessions", nextSessions);
    setShared("kripton.session", record.id);
    setShared("chat.session", record.id);
    return record;
  }

  function startSimulatedReply(sessionId: string, prompt: string): string {
    clearStreamTimers(sessionId);
    const messageId = nextId("msg");
    const createdAt = Date.now();
    const initial: ChatMessage = {
      id: messageId,
      sessionId,
      role: "assistant",
      content: "",
      createdAt,
      streaming: true,
    };
    const currentList = state.messages[sessionId] ?? [];
    const nextMessages = {
      ...state.messages,
      [sessionId]: [...currentList, initial],
    };
    setShared("chat.messages", nextMessages);

    const chunks = prompt.trim()
      ? [`Regarding "${prompt.trim().slice(0, 48)}": `, ...STREAM_CHUNKS]
      : [...STREAM_CHUNKS];

    let accumulated = "";
    const timers: Array<ReturnType<typeof setTimeout>> = [];

    chunks.forEach((chunk, index) => {
      const done = index === chunks.length - 1;
      const timer = setTimeout(() => {
        accumulated += chunk;
        const list = (state.messages[sessionId] ?? []).map((m) =>
          m.id === messageId ? { ...m, content: accumulated, streaming: !done } : m,
        );
        setShared("chat.messages", { ...state.messages, [sessionId]: list });

        const event: ChatTokenEvent = {
          sessionId,
          messageId,
          token: chunk,
          text: accumulated,
          done,
        };
        emitTopic(BRIDGE_TOPICS.chatToken, event);
        if (done) {
          emitTopic(BRIDGE_TOPICS.chatDone, event);
          activeTimers.delete(sessionId);
        }
      }, (index + 1) * 18);
      timers.push(timer);
    });

    activeTimers.set(sessionId, timers);
    return messageId;
  }

  function getMembers(): MemberRecord[] {
    const raw = getShared<MemberRecord[] | undefined>("account.members");
    return Array.isArray(raw) ? raw : [];
  }

  function getInvitations(): InvitationRecord[] {
    const raw = getShared<InvitationRecord[] | undefined>("account.invitations");
    return Array.isArray(raw) ? raw : [];
  }

  function getSigningKeys(): SigningKeyRecord[] {
    const raw = getShared<SigningKeyRecord[] | undefined>("account.signing_keys");
    return Array.isArray(raw) ? raw : [];
  }

  function getBillingState(): BillingState {
    const raw = getShared<BillingState | undefined>("billing.state");
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      return raw;
    }
    return {
      plan: "local",
      status: "active",
      planCredits: 0,
      planCreditsTotal: 0,
      extraCredits: 0,
      renewsAt: "",
      cancelAtPeriodEnd: false,
      updatedAt: 0,
    };
  }

  function getCloudState(): CloudState {
    const raw = getShared<CloudState | undefined>("cloud.state");
    if (raw && typeof raw === "object" && !Array.isArray(raw)) {
      return raw;
    }
    return {
      connected: false,
      status: "offline",
      githubConnected: false,
      githubUser: null,
      machineSize: "small",
      reach: "private",
      repos: [],
      sessions: [],
      usage: [],
      minutesUsed: 0,
      minutesLimit: 0,
    };
  }

  function normalizeRole(raw: unknown): "admin" | "member" | "viewer" {
    return raw === "admin" || raw === "viewer" ? raw : "member";
  }

  function addDevice(params: unknown): DeviceRecord {
    const p = asRecord(params);
    const kind = p.kind === "remote" || p.kind === "cloud" ? p.kind : "local";
    const record: DeviceRecord = {
      id: asString(p.id, nextId("dev")),
      name: asString(p.name, "New Device").trim() || "New Device",
      kind,
      os: asString(p.os, "macos"),
      online: p.online !== false,
    };
    const next = [...state.devices.filter((d) => d.id !== record.id), record];
    setShared("kripton.devices", next);
    return record;
  }

  function renameDevice(params: unknown): { ok: boolean; devices: DeviceRecord[] } {
    const p = asRecord(params);
    const id = extractId(params);
    const name = asString(p.name).trim();
    if (!id || !name) return { ok: false, devices: state.devices };
    const next = state.devices.map((d) => (d.id === id ? { ...d, name } : d));
    setShared("kripton.devices", next);
    return { ok: true, devices: next };
  }

  function removeDevice(params: unknown): { ok: boolean; error?: string; devices: DeviceRecord[] } {
    const id = extractId(params);
    if (!id) return { ok: false, error: "Device id is required.", devices: state.devices };
    if (id === "local") {
      return { ok: false, error: "Cannot remove this device.", devices: state.devices };
    }
    const next = state.devices.filter((d) => d.id !== id);
    setShared("kripton.devices", next);
    if (getShared("kripton.device") === id) {
      setShared("kripton.device", "local");
    }
    return { ok: true, devices: next };
  }

  function inviteMember(params: unknown): InvitationRecord | { ok: false; error: string } {
    const p = asRecord(params);
    const email = asString(p.email).trim().toLowerCase();
    if (!email || !email.includes("@")) {
      return { ok: false, error: "A valid email address is required." };
    }
    const record: InvitationRecord = {
      id: asString(p.id, nextId("inv")),
      email,
      role: normalizeRole(p.role),
      sentAt: Date.now(),
      status: "pending",
    };
    const next = [record, ...getInvitations().filter((i) => i.email !== email)];
    setShared("account.invitations", next);
    return record;
  }

  function removeMember(params: unknown): { ok: true; members: MemberRecord[] } {
    const id = extractId(params);
    const next = getMembers().filter((m) => m.id !== id);
    setShared("account.members", next);
    return { ok: true, members: next };
  }

  function setMemberRole(params: unknown): { ok: true; members: MemberRecord[] } {
    const p = asRecord(params);
    const id = extractId(params);
    const role = normalizeRole(p.role);
    const next = getMembers().map((m) => (m.id === id ? { ...m, role } : m));
    setShared("account.members", next);
    return { ok: true, members: next };
  }

  function resendInvite(params: unknown): { ok: true; invitations: InvitationRecord[] } {
    const id = extractId(params);
    const next = getInvitations().map((i) => (i.id === id ? { ...i, sentAt: Date.now() } : i));
    setShared("account.invitations", next);
    return { ok: true, invitations: next };
  }

  function revokeInvite(params: unknown): { ok: true; invitations: InvitationRecord[] } {
    const id = extractId(params);
    const next = getInvitations().filter((i) => i.id !== id);
    setShared("account.invitations", next);
    return { ok: true, invitations: next };
  }

  function createSigningKey(params: unknown): SigningKeyRecord {
    const p = asRecord(params);
    const name = asString(p.name, "Workspace Key").trim() || "Workspace Key";
    const id = asString(p.id, nextId("key"));
    const record: SigningKeyRecord = {
      id,
      name,
      fingerprint: asString(p.fingerprint, makeFakeFingerprint(`${id}:${name}:${Date.now()}`)),
      createdAt: Date.now(),
      revoked: false,
    };
    const next = [record, ...getSigningKeys()];
    setShared("account.signing_keys", next);
    return record;
  }

  function revokeSigningKey(params: unknown): { ok: true; keys: SigningKeyRecord[] } {
    const p = asRecord(params);
    const id = extractId(params);
    const keys = getSigningKeys();
    const next = p.delete === true
      ? keys.filter((k) => k.id !== id)
      : keys.map((k) => (k.id === id ? { ...k, revoked: true } : k));
    setShared("account.signing_keys", next);
    return { ok: true, keys: next };
  }

  // Namespace-organized RPC handler maps so M2 (workspaceStore) and M3 (settings CRUD)
  // can replace or extend individual namespaces without modifying BridgeClient.
  const handlers: Record<RpcNamespace, NamespaceHandlerMap> = {
    about: {
      check: () => ({
        version: "0.1.0",
        engineVersion: "0.1.0",
        upToDate: true,
        checkedAt: Date.now(),
      }),
      apply: () => ({ ok: true }),
    },
    account: {
      me: () => state.account,
      card: () => ({
        name: state.account.name,
        username: state.account.username,
        title: state.account.title,
        email: state.account.email,
      }),
      sign_in: (params) => {
        const p = asRecord(params);
        const name = asString(p.name, state.account.name === "Local" ? "Local User" : state.account.name);
        const email = asString(p.email, state.account.email ?? "local@example.com");
        const username = asString(p.username, state.account.username ?? "local");
        const next: AccountState = {
          ...state.account,
          state: "signed_in",
          name,
          email,
          username,
          orgs:
            state.account.orgs.length > 0
              ? state.account.orgs
              : [{ id: "org-local", name: "Local Workspace", role: "admin" }],
          activeOrgId: state.account.activeOrgId ?? "org-local",
        };
        setShared("account", next);
        return next;
      },
      sign_out: () => {
        const next: AccountState = {
          ...state.account,
          state: "signed_out",
          name: "Local",
          email: null,
          username: null,
          title: null,
        };
        setShared("account", next);
        return next;
      },
      delete: () => {
        const next: AccountState = {
          state: "signed_out",
          name: "Local",
          email: null,
          username: null,
          title: null,
          orgs: [],
          activeOrgId: null,
          keepChatsLocal: true,
        };
        setShared("account", next);
        setShared("account.signing_keys", []);
        return { ok: true, account: next };
      },
      onboarded: () => {
        setShared("window.onboarding", "done");
        return { ok: true };
      },
      onboarding: () => getShared("window.onboarding"),
      keep_chats_local: (params) => {
        const p = asRecord(params);
        const next = { ...state.account, keepChatsLocal: Boolean(p.enabled ?? p.value ?? true) };
        setShared("account", next);
        return next;
      },
      keeps_chats_local: () => state.account.keepChatsLocal,
      rename: (params) => {
        const p = asRecord(params);
        const name = asString(p.name, state.account.name).trim();
        const next = { ...state.account, name: name || state.account.name };
        setShared("account", next);
        return next;
      },
      set_title: (params) => {
        const p = asRecord(params);
        const rawTitle = asString(p.title).trim();
        const next = { ...state.account, title: rawTitle || null };
        setShared("account", next);
        return next;
      },
      username: () => state.account.username,
      check_username: (params) => {
        const username = asString(asRecord(params).username).trim().toLowerCase();
        const valid = /^[a-z0-9_-]{3,24}$/.test(username);
        return { ok: valid, available: valid, username };
      },
      claim_username: (params) => {
        const username = asString(asRecord(params).username).trim().toLowerCase();
        if (!/^[a-z0-9_-]{3,24}$/.test(username)) {
          return {
            ok: false,
            error: "Username must be 3–24 characters using letters, numbers, '-' or '_'.",
          };
        }
        const next = { ...state.account, username };
        setShared("account", next);
        return { ok: true, ...next };
      },
      orgs: () => state.account.orgs,
      create_org: (params) => {
        const name = asString(asRecord(params).name, "New Team").trim() || "New Team";
        const org = { id: nextId("org"), name, role: "admin" };
        const next: AccountState = {
          ...state.account,
          orgs: [...state.account.orgs, org],
          activeOrgId: org.id,
        };
        setShared("account", next);
        return org;
      },
      choose_org: (params) => {
        const id = extractId(params);
        if (state.account.orgs.some((o) => o.id === id)) {
          const next = { ...state.account, activeOrgId: id };
          setShared("account", next);
          return next;
        }
        return state.account;
      },
      rename_org: (params) => {
        const p = asRecord(params);
        const id = asString(p.id, state.account.activeOrgId ?? "");
        const name = asString(p.name).trim();
        if (!name) return state.account;
        const next: AccountState = {
          ...state.account,
          orgs: state.account.orgs.map((o) => (o.id === id ? { ...o, name } : o)),
        };
        setShared("account", next);
        return next;
      },
      set_photo: () => ({ ok: true }),
      remove_photo: () => ({ ok: true }),
      members: () => getMembers(),
      invite: (params) => inviteMember(params),
      remove_member: (params) => removeMember(params),
      set_role: (params) => setMemberRole(params),
      invitations: () => getInvitations(),
      resend_invite: (params) => resendInvite(params),
      revoke_invite: (params) => revokeInvite(params),
      signing_keys: () => getSigningKeys(),
      revoke_key: (params) => revokeSigningKey(params),
    },
    acp_registry: {
      load: () => getShared("acp_registry") ?? [],
      add: (params) => {
        const p = asRecord(params);
        const id = asString(p.id, nextId("agent"));
        const name = asString(p.name, id);
        const installed: ProviderRecord = {
          id,
          name,
          enabled: true,
          installed: true,
          signedIn: false,
          version: asString(p.version, "1.0.0"),
          models: Array.isArray(p.models) ? p.models.map(String) : ["default"],
          hasKey: false,
          icon: typeof p.icon === "string" ? p.icon : undefined,
          description: typeof p.description === "string" ? p.description : undefined,
          command: typeof p.command === "string" ? p.command : id,
        };
        const nextAgents = [...state.agents.filter((a) => a.id !== id), installed];
        setShared("agents", nextAgents);
        return installed;
      },
      add_own: (params) => {
        const p = asRecord(params);
        const id = asString(p.id, nextId("acp"));
        const entry: AcpRegistryEntry = {
          id,
          name: asString(p.name, "Custom Agent").trim() || "Custom Agent",
          description: asString(p.description, "Custom local ACP command."),
          command: asString(p.command, "npx"),
          args: Array.isArray(p.args) ? p.args.map(String) : [],
          custom: true,
          installed: true,
        };
        const current = Array.isArray(getShared("acp_registry"))
          ? (getShared<AcpRegistryEntry[]>("acp_registry") ?? [])
          : [];
        setShared("acp_registry", [...current.filter((e) => e.id !== id), entry]);
        const installed: ProviderRecord = {
          id,
          name: entry.name,
          enabled: true,
          installed: true,
          signedIn: false,
          version: "custom",
          models: ["custom"],
          hasKey: false,
          description: entry.description,
          command: entry.command,
        };
        setShared("agents", [...state.agents.filter((a) => a.id !== id), installed]);
        return installed;
      },
      remove: (params) => {
        const id = extractId(params);
        const current = Array.isArray(getShared("acp_registry"))
          ? (getShared<AcpRegistryEntry[]>("acp_registry") ?? [])
          : [];
        setShared("acp_registry", current.filter((e) => e.id !== id));
        return { ok: true };
      },
      env_get: (params) => {
        const id = extractId(params);
        const envMap = asRecord(getShared("acp_registry.env"));
        return id ? asRecord(envMap[id]) : envMap;
      },
      env_set: (params) => {
        const p = asRecord(params);
        const id = extractId(params);
        const envMap = asRecord(getShared("acp_registry.env"));
        const nextEnv = p.env && typeof p.env === "object" && !Array.isArray(p.env)
          ? (p.env as Record<string, string>)
          : {};
        setShared("acp_registry.env", { ...envMap, [id]: nextEnv });
        return { ok: true, env: nextEnv };
      },
    },
    agents: {
      load: () => state.agents,
      install: (params) => {
        const p = asRecord(params);
        const id = asString(p.id, nextId("agent"));
        const existing = state.agents.find((a) => a.id === id);
        const record: ProviderRecord = {
          id,
          name: asString(p.name, existing?.name ?? id),
          enabled: true,
          installed: true,
          signedIn: existing?.signedIn ?? false,
          version: asString(p.version, existing?.version ?? "1.0.0"),
          models: Array.isArray(p.models)
            ? p.models.map(String)
            : existing?.models ?? ["default"],
          hasKey: existing?.hasKey ?? false,
          icon: typeof p.icon === "string" ? p.icon : existing?.icon,
          description: typeof p.description === "string" ? p.description : existing?.description,
          command: typeof p.command === "string" ? p.command : existing?.command,
        };
        setShared("agents", [...state.agents.filter((a) => a.id !== id), record]);
        return record;
      },
      remove: (params) => {
        const id = extractId(params);
        setShared("agents", state.agents.filter((a) => a.id !== id));
        const logins = { ...asRecord(getShared("agents.logins")) };
        if (id in logins) {
          delete logins[id];
          setShared("agents.logins", logins);
        }
        return { ok: true };
      },
      rename: (params) => {
        const p = asRecord(params);
        const id = extractId(params);
        const name = asString(p.name).trim();
        if (!id || !name) return { ok: false };
        const next = state.agents.map((a) => (a.id === id ? { ...a, name } : a));
        setShared("agents", next);
        return { ok: true, agents: next };
      },
      set_enabled: (params) => {
        const p = asRecord(params);
        const id = extractId(params);
        const next = state.agents.map((a) =>
          a.id === id ? { ...a, enabled: Boolean(p.enabled) } : a,
        );
        setShared("agents", next);
        return next;
      },
      add_key: (params) => {
        const p = asRecord(params);
        const id = extractId(params);
        const key = asString(p.key).trim();
        if (!id) return { ok: false };
        const next = state.agents.map((a) => (a.id === id ? { ...a, hasKey: Boolean(key) } : a));
        setShared("agents", next);
        const logins = { ...asRecord(getShared("agents.logins")) };
        if (key) {
          const hint = key.length > 4 ? `••••${key.slice(-4)}` : "••••";
          logins[id] = { ...asRecord(logins[id]), keyHint: hint, hasKey: true };
        } else {
          const prev = { ...asRecord(logins[id]) };
          delete prev.keyHint;
          prev.hasKey = false;
          logins[id] = prev;
        }
        setShared("agents.logins", logins);
        return { ok: true, hasKey: Boolean(key) };
      },
      set_key: (params) => {
        const p = asRecord(params);
        const id = extractId(params);
        const key = asString(p.key).trim();
        if (!id) return { ok: false };
        const next = state.agents.map((a) => (a.id === id ? { ...a, hasKey: Boolean(key) } : a));
        setShared("agents", next);
        const logins = { ...asRecord(getShared("agents.logins")) };
        if (key) {
          const hint = key.length > 4 ? `••••${key.slice(-4)}` : "••••";
          logins[id] = { ...asRecord(logins[id]), keyHint: hint, hasKey: true };
        } else {
          const prev = { ...asRecord(logins[id]) };
          delete prev.keyHint;
          prev.hasKey = false;
          logins[id] = prev;
        }
        setShared("agents.logins", logins);
        return { ok: true, hasKey: Boolean(key) };
      },
      sign_in: (params) => {
        const id = extractId(params);
        const next = state.agents.map((a) => (a.id === id ? { ...a, signedIn: true } : a));
        setShared("agents", next);
        const logins = { ...asRecord(getShared("agents.logins")) };
        logins[id] = { ...asRecord(logins[id]), signedIn: true, updatedAt: Date.now() };
        setShared("agents.logins", logins);
        return { ok: true, signedIn: true };
      },
      sign_out: (params) => {
        const id = extractId(params);
        const next = state.agents.map((a) => (a.id === id ? { ...a, signedIn: false } : a));
        setShared("agents", next);
        const logins = { ...asRecord(getShared("agents.logins")) };
        logins[id] = { ...asRecord(logins[id]), signedIn: false, updatedAt: Date.now() };
        setShared("agents.logins", logins);
        return { ok: true, signedIn: false };
      },
      set_update_policy: (params) => {
        const p = asRecord(params);
        const id = asString(p.id, "_default");
        const policy = asString(p.policy, "auto");
        const policies = { ...asRecord(getShared("settings.providers.policies")), [id]: policy };
        setShared("settings.providers.policies", policies);
        return { ok: true, policies };
      },
      update: (params) => {
        const id = extractId(params);
        return { ok: true, id, updatedAt: Date.now() };
      },
    },
    app: {
      onboard: () => {
        setShared("window.onboarding", "onboarding");
        return { ok: true };
      },
      open_main: () => {
        setShared("window.onboarding", "done");
        return { ok: true };
      },
      quit_words: () => ({ title: "Quit OpenCore Kripton", confirm: "Quit" }),
    },
    appshots: {
      refresh: () => getShared("appshots.captured") ?? [],
      request: () => ({ ok: true, id: nextId("shot") }),
    },
    billing: {
      status: () => getBillingState(),
      checkout: (params) => {
        const p = typeof params === "string" ? { plan: params } : asRecord(params);
        const current = getBillingState();
        let next: BillingState = { ...current, updatedAt: Date.now() };
        if (p.plan === "local" || p.plan === "pro" || p.plan === "team") {
          const total = PLAN_CREDITS[p.plan];
          next = {
            ...next,
            plan: p.plan,
            status: "active",
            cancelAtPeriodEnd: false,
            planCreditsTotal: total,
            planCredits: total,
            renewsAt: p.plan === "local" ? "" : futureDateString(30),
          };
        }
        const addCredits = typeof p.addCredits === "number" ? p.addCredits : 0;
        if (Number.isFinite(addCredits) && addCredits > 0) {
          next = {
            ...next,
            extraCredits: next.extraCredits + Math.round(addCredits),
          };
        }
        setShared("billing.state", next);
        return next;
      },
      portal: (params) => {
        const p = asRecord(params);
        const current = getBillingState();
        let next = current;
        if (p.action === "cancel") {
          next = { ...current, cancelAtPeriodEnd: true, updatedAt: Date.now() };
          setShared("billing.state", next);
        } else if (p.action === "resume") {
          next = { ...current, cancelAtPeriodEnd: false, status: "active", updatedAt: Date.now() };
          setShared("billing.state", next);
        }
        return { ok: true, local: true, url: null, billing: next };
      },
    },
    devices: {
      list: () => state.devices,
      add: (params) => addDevice(params),
      create: (params) => addDevice(params),
      rename: (params) => renameDevice(params),
      remove: (params) => removeDevice(params),
      set_online: (params) => {
        const p = asRecord(params);
        const id = extractId(params);
        const next = state.devices.map((d) =>
          d.id === id ? { ...d, online: Boolean(p.online) } : d,
        );
        setShared("kripton.devices", next);
        return { ok: true, devices: next };
      },
    },
    members: {
      list: () => getMembers(),
      invitations: () => getInvitations(),
      invite: (params) => inviteMember(params),
      remove: (params) => removeMember(params),
      set_role: (params) => setMemberRole(params),
      resend_invite: (params) => resendInvite(params),
      revoke_invite: (params) => revokeInvite(params),
    },
    signing_keys: {
      list: () => getSigningKeys(),
      create: (params) => createSigningKey(params),
      revoke: (params) => revokeSigningKey(params),
    },
    chat: {
      send: (params) => {
        const p = asRecord(params);
        const text = asString(p.text ?? p.message ?? p.content);
        const session = ensureSession(
          typeof p.sessionId === "string" ? p.sessionId : undefined,
          text || "New chat",
        );
        const now = Date.now();
        const userMessage: ChatMessage = {
          id: nextId("msg"),
          sessionId: session.id,
          role: "user",
          content: text,
          createdAt: now,
        };
        setShared(
          "sessions",
          state.sessions.map((s) => (s.id === session.id ? { ...s, updatedAt: now } : s)),
        );
        const currentList = state.messages[session.id] ?? [];
        setShared("chat.messages", {
          ...state.messages,
          [session.id]: [...currentList, userMessage],
        });
        const assistantMessageId = startSimulatedReply(session.id, text);
        return {
          sessionId: session.id,
          userMessageId: userMessage.id,
          messageId: assistantMessageId,
        };
      },
      interrupt: (params) => {
        const p = asRecord(params);
        const sessionId = typeof p.sessionId === "string" ? p.sessionId : undefined;
        clearStreamTimers(sessionId);
        finalizeStreamingMessages(sessionId);
        return { ok: true };
      },
      open: (params) => {
        const p = asRecord(params);
        const sessionId = asString(p.sessionId ?? p.id);
        if (sessionId) {
          setShared("kripton.session", sessionId);
          setShared("chat.session", sessionId);
        }
        return { ok: true, sessionId };
      },
      catalog: () => getShared("chat.catalog") ?? [],
      invocations: () => [],
      queue: () => [],
      refs: () => [],
      reply_blocks: () => [],
    },
    cloud: {
      status: () => getCloudState(),
      repos: () => getCloudState().repos,
      branches: (params) => {
        const repo = asString(asRecord(params).repo);
        const repos = getCloudState().repos;
        if (repo) {
          return repos.find((r) => r.name === repo || r.id === repo)?.branches ?? [];
        }
        return Array.from(new Set(repos.flatMap((r) => r.branches)));
      },
      sessions: () => getCloudState().sessions,
      usage: (params) => {
        const current = getCloudState();
        const range = asString(asRecord(params).range, "14d");
        return {
          range,
          minutesUsed: current.minutesUsed,
          minutesLimit: current.minutesLimit,
          points: current.usage,
        };
      },
      set_machine: (params) => {
        const p = asRecord(params);
        const size = p.machineSize === "small" || p.machineSize === "large" ? p.machineSize : "medium";
        const next = { ...getCloudState(), machineSize: size };
        setShared("cloud.state", next);
        return next;
      },
      set_reach: (params) => {
        const p = asRecord(params);
        const reach = p.reach === "private" || p.reach === "public" ? p.reach : "org";
        const next = { ...getCloudState(), reach };
        setShared("cloud.state", next);
        return next;
      },
      set_session_reach: (params) => {
        const p = asRecord(params);
        const id = extractId(params);
        const reach = p.reach === "org" ? "org" : "private";
        const current = getCloudState();
        const next = {
          ...current,
          sessions: current.sessions.map((s) => (s.id === id ? { ...s, reach } : s)),
        };
        setShared("cloud.state", next);
        return next;
      },
      sleep: (params) => {
        const id = extractId(params);
        const current = getCloudState();
        const next = {
          ...current,
          sessions: current.sessions.map((s) =>
            s.id === id ? { ...s, state: "sleeping" as const } : s,
          ),
        };
        setShared("cloud.state", next);
        return next;
      },
      wake: (params) => {
        const id = extractId(params);
        const current = getCloudState();
        const next = {
          ...current,
          sessions: current.sessions.map((s) =>
            s.id === id ? { ...s, state: "running" as const } : s,
          ),
        };
        setShared("cloud.state", next);
        return next;
      },
      retry: (params) => {
        const id = extractId(params);
        const current = getCloudState();
        const next = {
          ...current,
          connected: true,
          status: "connected" as const,
          sessions: current.sessions.map((s) =>
            s.id === id ? { ...s, state: "running" as const } : s,
          ),
        };
        setShared("cloud.state", next);
        return next;
      },
    },
    dictation: {
      call: (params) => {
        const p = asRecord(params);
        const active = asString(p.action) === "start";
        const next = { active, state: active ? "listening" : "idle", text: "" };
        setShared("dictation", next);
        emitTopic(BRIDGE_TOPICS.dictationState, next);
        return next;
      },
    },
    editor_menu: {},
    engine: {
      restart: () => ({ ok: true, status: "ready" }),
    },
    errors: {
      get: () => state.errors,
      set: (params) => {
        const p = asRecord(params);
        state.errors = { reporting: Boolean(p.reporting ?? p.enabled) };
        persist();
        return state.errors;
      },
    },
    favicon: {
      fetch: () => null,
    },
    files: {
      list: () => state.files,
      read: (params) => {
        const p = asRecord(params);
        if (typeof p.path !== "string") return null;
        const normalized = resolveWorkspacePath(p.path);
        if (!Object.prototype.hasOwnProperty.call(state.workspace.files, normalized)) {
          return null;
        }
        return {
          path: normalized,
          content: state.workspace.files[normalized],
          language: inferLanguageFromPath(normalized),
        };
      },
      write: (params) => {
        const p = asRecord(params);
        if (typeof p.path !== "string") {
          return { ok: false, error: "Path is required." };
        }
        const normalized = resolveWorkspacePath(p.path);
        const content = asString(p.content);
        workspaceActions.writeFile(normalized, content);
        syncWorkspaceState({ kind: "write", path: normalized });
        return { ok: true, path: normalized };
      },
      create: (params) => {
        const p = asRecord(params);
        if (typeof p.path !== "string") {
          return { ok: false, error: "Path is required." };
        }
        const normalized = resolveWorkspacePath(p.path);
        const content = asString(p.content);
        workspaceActions.writeFile(normalized, content);
        syncWorkspaceState({ kind: "create", path: normalized });
        return { ok: true, path: normalized };
      },
      delete: (params) => {
        const p = asRecord(params);
        if (typeof p.path !== "string") {
          return { ok: false, error: "Path is required." };
        }
        const normalized = resolveWorkspacePath(p.path);
        workspaceActions.deleteFile(normalized);
        syncWorkspaceState({ kind: "delete", path: normalized });
        return { ok: true, path: normalized };
      },
      move: (params) => {
        const p = asRecord(params);
        const rawFrom = p.from ?? p.oldPath;
        const rawTo = p.to ?? p.newPath;
        if (typeof rawFrom !== "string" || typeof rawTo !== "string") {
          return { ok: false, error: "Source and destination paths are required." };
        }
        const from = resolveWorkspacePath(rawFrom);
        const to = resolveWorkspacePath(rawTo);
        if (!Object.prototype.hasOwnProperty.call(state.workspace.files, from)) {
          return { ok: false, error: `Source file not found: ${from}` };
        }
        const content = state.workspace.files[from];
        workspaceActions.deleteFile(from);
        workspaceActions.writeFile(to, content);
        syncWorkspaceState({ kind: "move", path: to });
        return { ok: true, from, to };
      },
      search: (params) => {
        const q = asString(asRecord(params).query).toLowerCase();
        return q
          ? state.files.filter((f) => f.path.toLowerCase().includes(q))
          : state.files;
      },
      search_content: (params) => {
        const q = asString(asRecord(params).query).toLowerCase();
        if (!q) return [];
        const matches: Array<{ path: string; line: number; text: string }> = [];
        for (const [filePath, content] of Object.entries(state.workspace.files)) {
          const lines = content.split(/\r?\n/);
          lines.forEach((lineText, idx) => {
            if (lineText.toLowerCase().includes(q)) {
              matches.push({ path: filePath, line: idx + 1, text: lineText });
            }
          });
        }
        return matches;
      },
    },
    fonts: {
      list: () => ["Geist", "Geist Mono", "SF Pro Text", "SF Mono"],
    },
    git: {
      status: () => ({
        branch: state.workspace.branch,
        branches: state.workspace.branches,
        ...workspaceActions.getStatus(),
        entries: state.git.entries,
        commits: state.workspace.commits,
      }),
      diff: (params) => {
        const p = asRecord(params);
        if (typeof p.path === "string" && p.path.trim()) {
          const normalized = resolveWorkspacePath(p.path);
          const oldText = state.workspace.headFiles[normalized] ?? "";
          const newText = state.workspace.files[normalized] ?? "";
          const lines = computeUnifiedDiff(oldText, newText);
          return {
            path: normalized,
            lines,
            unified: formatUnifiedDiff(normalized, lines),
          };
        }
        return {
          entries: state.git.entries.map((entry) => {
            const oldText = state.workspace.headFiles[entry.path] ?? "";
            const newText = state.workspace.files[entry.path] ?? "";
            return {
              ...entry,
              lines: computeUnifiedDiff(oldText, newText),
            };
          }),
        };
      },
      stage: (params) => {
        const p = asRecord(params);
        if (p.all === true) {
          const st = workspaceActions.getStatus();
          for (const filePath of [...st.modified, ...st.untracked]) {
            workspaceActions.stage(filePath);
          }
          syncWorkspaceState({ kind: "git.stage", path: "*" });
          return workspaceActions.getStatus();
        }
        if (typeof p.path !== "string") {
          return { ok: false, error: "Path is required." };
        }
        const normalized = resolveWorkspacePath(p.path);
        workspaceActions.stage(normalized);
        syncWorkspaceState({ kind: "git.stage", path: normalized });
        return workspaceActions.getStatus();
      },
      unstage: (params) => {
        const p = asRecord(params);
        if (p.all === true) {
          for (const filePath of [...state.workspace.stagedPaths]) {
            workspaceActions.unstage(filePath);
          }
          syncWorkspaceState({ kind: "git.unstage", path: "*" });
          return workspaceActions.getStatus();
        }
        if (typeof p.path !== "string") {
          return { ok: false, error: "Path is required." };
        }
        const normalized = resolveWorkspacePath(p.path);
        workspaceActions.unstage(normalized);
        syncWorkspaceState({ kind: "git.unstage", path: normalized });
        return workspaceActions.getStatus();
      },
      discard: (params) => {
        const p = asRecord(params);
        if (p.all === true) {
          const st = workspaceActions.getStatus();
          for (const filePath of [...st.staged, ...st.modified, ...st.untracked]) {
            workspaceActions.discard(filePath);
          }
          syncWorkspaceState({ kind: "git.discard", path: "*" });
          return workspaceActions.getStatus();
        }
        if (typeof p.path !== "string") {
          return { ok: false, error: "Path is required." };
        }
        const normalized = resolveWorkspacePath(p.path);
        workspaceActions.discard(normalized);
        syncWorkspaceState({ kind: "git.discard", path: normalized });
        return workspaceActions.getStatus();
      },
      commit: (params) => {
        const p = asRecord(params);
        if (typeof p.message !== "string" || !p.message.trim()) {
          return { ok: false, error: "Commit message is required." };
        }
        const commit = workspaceActions.commit(p.message);
        syncWorkspaceState({ kind: "git.commit", path: commit.shortHash });
        return { ok: true, commit };
      },
      checkout: (params) => {
        const p = asRecord(params);
        if (typeof p.branch !== "string" || !p.branch.trim()) {
          return { ok: false, error: "Branch name is required." };
        }
        workspaceActions.checkout(p.branch, Boolean(p.create));
        syncWorkspaceState({ kind: "git.checkout", path: state.workspace.branch });
        return { ok: true, branch: state.workspace.branch, branches: state.workspace.branches };
      },
      log: () => state.workspace.commits,
      branches: () => ({ current: state.workspace.branch, branches: state.workspace.branches }),
      push: () => ({ ok: true, branch: state.workspace.branch }),
    },
    github: {
      load: () => ({
        connected: Boolean((getShared<{ connected?: boolean }>("github") ?? {}).connected),
        user: (getShared<{ user?: string | null }>("github") ?? {}).user ?? null,
        pulls: state.workspace.pullRequests,
      }),
      connect: () => {
        const next = { connected: true, user: "local", pulls: state.workspace.pullRequests };
        setShared("github", next);
        return next;
      },
      disconnect: () => {
        const next = { connected: false, user: null, pulls: state.workspace.pullRequests };
        setShared("github", next);
        return next;
      },
      open: (params) => {
        const prNumber = Number(asRecord(params).number);
        const found = state.workspace.pullRequests.find((pr) => pr.number === prNumber) ?? null;
        return { ok: Boolean(found), pull: found };
      },
      choose: (params) => {
        const prNumber = Number(asRecord(params).number);
        const found = state.workspace.pullRequests.find((pr) => pr.number === prNumber) ?? null;
        return { ok: Boolean(found), pull: found };
      },
      comment: (params) => {
        const p = asRecord(params);
        const prNumber = Number(p.number);
        const threadId = asString(p.threadId);
        const body = asString(p.body).trim();
        if (!body || Number.isNaN(prNumber)) {
          return { ok: false, error: "PR number and comment body are required." };
        }
        const author = state.account.username || state.account.name || "local";
        const createdAt = Date.now();
        const nextPulls: PullRequestItem[] = state.workspace.pullRequests.map((pr) => {
          if (pr.number !== prNumber) return pr;
          const threads = pr.reviewThreads ?? [];
          if (threadId && threads.some((t) => t.id === threadId)) {
            return {
              ...pr,
              updatedAt: createdAt,
              reviewThreads: threads.map((t) =>
                t.id === threadId
                  ? {
                      ...t,
                      comments: [
                        ...t.comments,
                        { id: nextId("c"), author, body, createdAt },
                      ],
                    }
                  : t,
              ),
            };
          }
          const newThread = {
            id: threadId || nextId("thread"),
            path: asString(p.path, "README.md"),
            line: typeof p.line === "number" ? p.line : 1,
            resolved: false,
            comments: [{ id: nextId("c"), author, body, createdAt }],
          };
          return {
            ...pr,
            updatedAt: createdAt,
            reviewThreads: [...threads, newThread],
          };
        });
        state.workspace = { ...state.workspace, pullRequests: nextPulls };
        syncWorkspaceState();
        return { ok: true, pulls: nextPulls };
      },
      resolve_thread: (params) => {
        const p = asRecord(params);
        const prNumber = Number(p.number);
        const threadId = asString(p.threadId);
        const resolved = p.resolved !== undefined ? Boolean(p.resolved) : true;
        const nextPulls: PullRequestItem[] = state.workspace.pullRequests.map((pr) => {
          if (pr.number !== prNumber) return pr;
          return {
            ...pr,
            reviewThreads: (pr.reviewThreads ?? []).map((t) =>
              t.id === threadId ? { ...t, resolved } : t,
            ),
          };
        });
        state.workspace = { ...state.workspace, pullRequests: nextPulls };
        syncWorkspaceState();
        return { ok: true, pulls: nextPulls };
      },
      merge: (params) => updatePullRequestState(Number(asRecord(params).number), "merged"),
      close: (params) => updatePullRequestState(Number(asRecord(params).number), "closed"),
      reopen: (params) => updatePullRequestState(Number(asRecord(params).number), "open"),
      checkout: (params) => {
        const prNumber = Number(asRecord(params).number);
        const pr = state.workspace.pullRequests.find((item) => item.number === prNumber);
        if (!pr) return { ok: false, error: "Pull request not found." };
        workspaceActions.checkout(pr.branch, true);
        syncWorkspaceState({ kind: "git.checkout", path: pr.branch });
        return { ok: true, branch: pr.branch };
      },
    },
    haptic: {},
    home: {
      actions: () => state.homeActions,
      save_action: (params) => {
        const p = asRecord(params);
        const action = {
          id: asString(p.id, nextId("act")),
          label: asString(p.label, "Action"),
          prompt: asString(p.prompt),
        };
        state.homeActions = [...state.homeActions.filter((a) => a.id !== action.id), action];
        persist();
        return action;
      },
      delete_action: (params) => {
        const id = asString(asRecord(params).id);
        state.homeActions = state.homeActions.filter((a) => a.id !== id);
        persist();
        return { ok: true };
      },
    },
    image: {},
    math: {},
    mcp: {
      refresh: () => state.mcpServers,
      upsert: (params) => {
        const p = asRecord(params);
        const requestedId = typeof p.id === "string" && p.id.trim() ? p.id.trim() : "";
        const existing = requestedId
          ? state.mcpServers.find((s) => s.id === requestedId)
          : undefined;
        const transport: "stdio" | "http" =
          p.transport === "http" || p.transport === "stdio"
            ? p.transport
            : typeof p.url === "string" && p.url.trim()
              ? "http"
              : existing?.transport ?? "stdio";
        const optionalText = (value: unknown, fallback: string | undefined): string | undefined =>
          typeof value === "string" ? (value.trim() || undefined) : fallback;
        const nextAccountLabel = optionalText(p.accountLabel, existing?.accountLabel);
        const server: McpServerRecord = {
          id: requestedId || nextId("mcp"),
          name: asString(p.name, existing?.name ?? "Server").trim() || "Server",
          command: typeof p.command === "string" ? p.command : (existing?.command ?? (transport === "http" ? "" : "npx")),
          args: Array.isArray(p.args) ? p.args.map(String) : (existing?.args ?? []),
          enabled: p.enabled !== undefined ? Boolean(p.enabled) : (existing?.enabled ?? true),
          status:
            p.status === "connected" || p.status === "disconnected" || p.status === "auth_required"
              ? p.status
              : (existing?.status ?? (p.oauthRequired ? "auth_required" : "disconnected")),
          transport,
          url: transport === "stdio" ? undefined : optionalText(p.url, existing?.url),
          description: optionalText(p.description, existing?.description),
          icon: optionalText(p.icon, existing?.icon),
          env:
            p.env && typeof p.env === "object" && !Array.isArray(p.env)
              ? (p.env as Record<string, string>)
              : existing?.env,
          accountLabel: nextAccountLabel,
          oauthRequired: p.oauthRequired !== undefined ? Boolean(p.oauthRequired) : existing?.oauthRequired,
          clientId: optionalText(p.clientId, existing?.clientId),
        };
        const next = existing
          ? state.mcpServers.map((s) => (s.id === server.id ? server : s))
          : [...state.mcpServers, server];
        setShared("mcp.servers", next);
        if (Object.prototype.hasOwnProperty.call(p, "accountLabel") && typeof p.accountLabel === "string") {
          const auth = { ...asRecord(getShared("mcp.auth")) };
          const existingAuth = auth[server.id];
          if (existingAuth && typeof existingAuth === "object" && !Array.isArray(existingAuth)) {
            const nextAuth = { ...(existingAuth as Record<string, unknown>) };
            if (nextAccountLabel === undefined) {
              delete nextAuth.accountLabel;
            } else {
              nextAuth.accountLabel = nextAccountLabel;
            }
            auth[server.id] = nextAuth;
            setShared("mcp.auth", auth);
          }
        }
        return server;
      },
      delete: (params) => {
        const id = extractId(params);
        setShared("mcp.servers", state.mcpServers.filter((s) => s.id !== id));
        const auth = { ...asRecord(getShared("mcp.auth")) };
        if (id in auth) {
          delete auth[id];
          setShared("mcp.auth", auth);
        }
        return { ok: true };
      },
      set_enabled: (params) => {
        const p = asRecord(params);
        const id = extractId(params);
        const next = state.mcpServers.map((s) =>
          s.id === id ? { ...s, enabled: Boolean(p.enabled) } : s,
        );
        setShared("mcp.servers", next);
        return next;
      },
      start_auth: (params) => {
        const p = asRecord(params);
        const id = extractId(params);
        const accountLabel = asString(p.accountLabel, "local").trim() || "local";
        const auth = { ...asRecord(getShared("mcp.auth")) };
        auth[id] = { status: "connected", accountLabel, connectedAt: Date.now() };
        setShared("mcp.auth", auth);
        const next = state.mcpServers.map((s) =>
          s.id === id ? { ...s, status: "connected" as const, accountLabel } : s,
        );
        setShared("mcp.servers", next);
        return { ok: true, status: "connected", accountLabel };
      },
      cancel_auth: (params) => {
        const id = extractId(params);
        const auth = { ...asRecord(getShared("mcp.auth")) };
        delete auth[id];
        setShared("mcp.auth", auth);
        const next = state.mcpServers.map((s) =>
          s.id === id ? { ...s, status: "auth_required" as const } : s,
        );
        setShared("mcp.servers", next);
        return { ok: true };
      },
      disconnect_auth: (params) => {
        const id = extractId(params);
        const auth = { ...asRecord(getShared("mcp.auth")) };
        delete auth[id];
        setShared("mcp.auth", auth);
        const next = state.mcpServers.map((s) =>
          s.id === id ? { ...s, status: "auth_required" as const } : s,
        );
        setShared("mcp.servers", next);
        return { ok: true, status: "auth_required" };
      },
      resolve_request: () => ({ ok: true }),
    },
    mermaid: {
      render: (params) => ({ svg: "", source: asString(asRecord(params).code ?? asRecord(params).source) }),
    },
    notifications: {
      get: () => state.notifications,
      set: (params) => {
        const p = asRecord(params);
        state.notifications = {
          enabled: p.enabled !== undefined ? Boolean(p.enabled) : state.notifications.enabled,
          sound: p.sound !== undefined ? Boolean(p.sound) : state.notifications.sound,
          badges: p.badges !== undefined ? Boolean(p.badges) : state.notifications.badges,
        };
        persist();
        return state.notifications;
      },
    },
    plugins: {
      menu: () => state.plugins,
      set_off: (params) => {
        const p = asRecord(params);
        const id = asString(p.id);
        const off = Boolean(p.off);
        const target = state.plugins.find((pl) => pl.id === id);
        if (!target) {
          return { ok: false, error: "Plugin not found." };
        }
        if (!off) {
          const check = canEnablePlugin(target);
          if (!check.ok) {
            return {
              ok: false,
              reason: check.reason,
              error:
                check.reason === "tampered"
                  ? "This plugin changed after you allowed it. Reinstall or remove it first."
                  : "Review and allow this plugin's permissions before enabling it.",
              plugins: state.plugins,
            };
          }
        }
        const next = state.plugins.map((pl) =>
          pl.id === id ? { ...pl, enabled: !off } : pl,
        );
        setShared("plugins", next);
        const updated = next.find((pl) => pl.id === id) ?? target;
        return { ok: true, plugin: updated, plugins: next };
      },
      setting_set: (params) => {
        const p = asRecord(params);
        const pluginId = asString(p.pluginId ?? p.id);
        const key = asString(p.key);
        const value = p.value;
        if (!pluginId || !key || isForbiddenKey(pluginId) || isForbiddenKey(key)) {
          return { ok: false, error: "Invalid plugin setting key." };
        }
        const target = state.plugins.find((pl) => pl.id === pluginId);
        if (!target) {
          return { ok: false, error: "Plugin not found." };
        }
        if (target.tampered) {
          return {
            ok: false,
            reason: "tampered",
            error: "Cannot change settings on a tampered plugin.",
          };
        }
        const next = state.plugins.map((pl) =>
          pl.id === pluginId ? { ...pl, values: { ...pl.values, [key]: value } } : pl,
        );
        setShared("plugins", next);
        const currentSettings = asRecord(getShared("plugins.settings"));
        setShared("plugins.settings", {
          ...currentSettings,
          [pluginId]: { ...asRecord(currentSettings[pluginId]), [key]: value },
        });
        return { ok: true };
      },
      review: (params) => {
        const id = asString(asRecord(params).id);
        const target = state.plugins.find((pl) => pl.id === id);
        if (!target) {
          return { ok: false, error: "Plugin not found." };
        }
        const reason = target.tampered
          ? "tampered"
          : target.needsConsent
            ? "needs_consent"
            : "review";
        setShared("plugins.request", { id: target.id, reason });
        return { ok: true, plugin: target, reason };
      },
      decide: (params) => {
        const p = asRecord(params);
        const id = asString(p.id);
        const allow = Boolean(p.allow);
        const target = state.plugins.find((pl) => pl.id === id);
        if (!target) {
          return { ok: false, error: "Plugin not found." };
        }
        if (allow && target.tampered) {
          return {
            ok: false,
            reason: "tampered",
            error: "Tampered plugins must be reinstalled or removed before allowing.",
            plugins: state.plugins,
          };
        }
        const activeRequest = asRecord(getShared("plugins.request"));
        if (activeRequest.id === id) {
          setShared("plugins.request", null);
        }
        if (!allow) {
          return { ok: true, plugin: target, plugins: state.plugins };
        }
        const mergedPermissions = Array.isArray(target.pendingPermissions)
          ? Array.from(new Set([...target.permissions, ...target.pendingPermissions]))
          : target.permissions;
        const next = state.plugins.map((pl) =>
          pl.id === id
            ? {
                ...pl,
                needsConsent: false,
                enabled: true,
                permissions: mergedPermissions,
                pendingPermissions: undefined,
              }
            : pl,
        );
        setShared("plugins", next);
        const updated = next.find((pl) => pl.id === id) ?? target;
        return { ok: true, plugin: updated, plugins: next };
      },
      reinstall: (params) => {
        const id = asString(asRecord(params).id);
        const target = state.plugins.find((pl) => pl.id === id);
        if (!target) {
          return { ok: false, error: "Plugin not found." };
        }
        const next = state.plugins.map((pl) =>
          pl.id === id
            ? {
                ...pl,
                tampered: false,
                tamperedReason: undefined,
                needsConsent: Boolean(
                  pl.needsConsent || (pl.pendingPermissions?.length ?? 0) > 0,
                ),
                enabled: false,
              }
            : pl,
        );
        setShared("plugins", next);
        const activeRequest = asRecord(getShared("plugins.request"));
        if (activeRequest.id === id) {
          setShared("plugins.request", null);
        }
        const updated = next.find((pl) => pl.id === id) ?? target;
        return { ok: true, plugin: updated, plugins: next };
      },
      remove_tampered: (params) => {
        const id = asString(asRecord(params).id);
        const target = state.plugins.find((pl) => pl.id === id);
        if (!target) {
          return { ok: false, error: "Plugin not found." };
        }
        if (!target.tampered) {
          return { ok: false, error: "Plugin is not tampered." };
        }
        const next = state.plugins.filter((pl) => pl.id !== id);
        setShared("plugins", next);
        const currentSettings = { ...asRecord(getShared("plugins.settings")) };
        if (id in currentSettings) {
          delete currentSettings[id];
          setShared("plugins.settings", currentSettings);
        }
        const activeRequest = asRecord(getShared("plugins.request"));
        if (activeRequest.id === id) {
          setShared("plugins.request", null);
        }
        return { ok: true, removedId: id, plugins: next };
      },
      remove: (params) => {
        const id = asString(asRecord(params).id);
        const target = state.plugins.find((pl) => pl.id === id);
        if (!target) {
          return { ok: false, error: "Plugin not found." };
        }
        if (target.builtin) {
          return { ok: false, error: "Built-in plugins cannot be removed." };
        }
        const next = state.plugins.filter((pl) => pl.id !== id);
        setShared("plugins", next);
        const currentSettings = { ...asRecord(getShared("plugins.settings")) };
        if (id in currentSettings) {
          delete currentSettings[id];
          setShared("plugins.settings", currentSettings);
        }
        const activeRequest = asRecord(getShared("plugins.request"));
        if (activeRequest.id === id) {
          setShared("plugins.request", null);
        }
        return { ok: true, removedId: id, plugins: next };
      },
      install: (params) => {
        const p = asRecord(params);
        const name = asString(p.name).trim();
        if (!name) {
          return { ok: false, error: "Plugin name is required." };
        }
        const slug = name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "");
        const baseId = asString(p.id).trim() || slug || nextId("plugin");
        const id = state.plugins.some((pl) => pl.id === baseId)
          ? nextId(baseId)
          : baseId;
        const permissions = Array.isArray(p.permissions)
          ? p.permissions.map(String).filter(Boolean)
          : ["ui.add"];
        const sourceUrl = asString(p.sourceUrl).trim() || undefined;
        const plugin = {
          id,
          name,
          version: asString(p.version, "0.1.0"),
          description: asString(p.description).trim() || "Local plugin awaiting review.",
          author: asString(p.author).trim() || "unverified",
          builtin: false,
          enabled: false,
          tampered: false,
          needsConsent: true,
          sourceUrl,
          permissions,
          values: {},
        };
        const next = [...state.plugins, plugin];
        setShared("plugins", next);
        return { ok: true, plugin, plugins: next };
      },
      new: (params) => {
        const p = asRecord(params);
        const name = asString(p.name).trim() || "My plugin";
        const slug = name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "");
        const id = state.plugins.some((pl) => pl.id === slug) ? nextId(slug || "plugin") : (slug || nextId("plugin"));
        const plugin = {
          id,
          name,
          version: "0.1.0",
          description: "A local plugin draft you can customize.",
          author: "you",
          builtin: false,
          enabled: false,
          tampered: false,
          needsConsent: false,
          permissions: ["ui.add"],
          values: {},
        };
        const next = [...state.plugins, plugin];
        setShared("plugins", next);
        return { ok: true, plugin, plugins: next };
      },
      sign: (params) => {
        const id = asString(asRecord(params).id);
        const target = state.plugins.find((pl) => pl.id === id);
        if (!target) {
          return { ok: false, error: "Plugin not found." };
        }
        if (target.builtin) {
          return { ok: false, error: "Built-in plugins cannot be re-signed." };
        }
        if (target.tampered) {
          return {
            ok: false,
            reason: "tampered",
            error: "Tampered plugins cannot be signed. Reinstall or remove it first.",
          };
        }
        const next = state.plugins.map((pl) =>
          pl.id === id ? { ...pl, author: "you" } : pl,
        );
        setShared("plugins", next);
        return { ok: true, plugin: next.find((pl) => pl.id === id) ?? target };
      },
      check_updates: () => ({ ok: true, updates: [] }),
      update: (params) => {
        const id = asString(asRecord(params).id);
        const target = state.plugins.find((pl) => pl.id === id);
        if (!target) {
          return { ok: false, error: "Plugin not found." };
        }
        if (!target.updateAvailable) {
          return { ok: true, updated: false, plugin: target };
        }
        const next = state.plugins.map((pl) =>
          pl.id === id
            ? { ...pl, version: pl.updateAvailable ?? pl.version, updateAvailable: undefined }
            : pl,
        );
        setShared("plugins", next);
        return { ok: true, updated: true, plugin: next.find((pl) => pl.id === id) ?? target };
      },
      open_folder: () => ({ ok: true }),
      setting_folder: () => ({ ok: true }),
      target: () => ({ ok: true, deviceId: getShared<string>("kripton.device") || "local" }),
    },
    previews: {
      list: () => state.workspace.previews ?? [],
      refresh: () => state.workspace.previews ?? [],
      watch: (params) => {
        const p = asRecord(params);
        const current = state.workspace.previews ?? [];
        const url = asString(p.url);
        const id = asString(p.id);
        if (!url && !id) {
          return { ok: true, previews: current };
        }
        const entry: PreviewItem = {
          id: id || nextId("preview"),
          url: url || "http://localhost:5173",
          title: asString(p.title, url || "Local Preview"),
          port: typeof p.port === "number" ? p.port : undefined,
          status: "running",
          updatedAt: Date.now(),
        };
        const next = [...current.filter((item) => item.id !== entry.id && item.url !== entry.url), entry];
        state.workspace = { ...state.workspace, previews: next };
        syncWorkspaceState();
        return { ok: true, preview: entry, previews: next };
      },
      unwatch: (params) => {
        const p = asRecord(params);
        const id = asString(p.id);
        const url = asString(p.url);
        const current = state.workspace.previews ?? [];
        const next = current.filter((item) => (id ? item.id !== id : url ? item.url !== url : true));
        state.workspace = { ...state.workspace, previews: next };
        syncWorkspaceState();
        return { ok: true, previews: next };
      },
    },
    projects: {
      create: (params) => {
        const p = asRecord(params);
        const record: ProjectRecord = {
          id: asString(p.id, nextId("proj")),
          name: asString(p.name, "Untitled Project").trim() || "Untitled Project",
          path: asString(p.path, "/"),
          repo: typeof p.repo === "string" ? p.repo : undefined,
          branch: typeof p.branch === "string" ? p.branch : "main",
          icon: typeof p.icon === "string" ? p.icon : undefined,
        };
        const next = [...state.projects.filter((proj) => proj.id !== record.id), record];
        setShared("projects", next);
        setShared("kripton.project", record.id);
        return record;
      },
      clone: (params) => {
        const p = asRecord(params);
        const repo = asString(p.repo, "").trim();
        const fallbackName = repo.split("/").filter(Boolean).pop() || "cloned-repo";
        const name = asString(p.name, fallbackName).trim() || fallbackName;
        const record: ProjectRecord = {
          id: asString(p.id, nextId("proj")),
          name,
          path: asString(p.path, `/workspace/${name}`),
          repo: repo || undefined,
          branch: asString(p.branch, "main"),
        };
        const next = [...state.projects, record];
        setShared("projects", next);
        setShared("kripton.project", record.id);
        return record;
      },
      delete: (params) => {
        const id = extractId(params);
        if (id) {
          const next = state.projects.filter((proj) => proj.id !== id);
          setShared("projects", next);
          if (getShared("kripton.project") === id) {
            setShared("kripton.project", null);
          }
          if (getShared("chat.composer.here") === id) {
            setShared("chat.composer.here", null);
          }
          if (state.sessions.some((s) => s.projectId === id)) {
            setShared(
              "sessions",
              state.sessions.map((s) => (s.projectId === id ? { ...s, projectId: null } : s)),
            );
          }
        }
        return { ok: true };
      },
      search_home: (params) => {
        const q = asString(asRecord(params).query).toLowerCase().trim();
        if (!q) return state.projects;
        return state.projects.filter(
          (proj) =>
            proj.name.toLowerCase().includes(q) ||
            proj.path.toLowerCase().includes(q) ||
            (proj.repo ?? "").toLowerCase().includes(q),
        );
      },
      release_home: () => ({ ok: true }),
      folders: () => state.projects,
      drives: () => [{ id: "local", name: "Macintosh HD", path: "/" }],
    },
    sessions: {
      create: (params) => {
        const p = asRecord(params);
        const now = Date.now();
        const record: SessionRecord = {
          id: asString(p.id, nextId("sess")),
          title: asString(p.title, "New chat"),
          projectId: typeof p.projectId === "string" ? p.projectId : getShared<string | null>("kripton.project") ?? null,
          deviceId: asString(p.deviceId, getShared<string>("kripton.device") || "local"),
          status: "idle",
          archived: false,
          unread: false,
          updatedAt: now,
          createdAt: now,
          model: asString(p.model, "kripton-code-1"),
          access: (p.access === "workspace" || p.access === "ask" ? p.access : "full"),
          parentSessionId: typeof p.parentSessionId === "string" ? p.parentSessionId : null,
        };
        setShared("sessions", [record, ...state.sessions]);
        setShared("kripton.session", record.id);
        setShared("chat.session", record.id);
        return record;
      },
      delete: (params) => {
        const id = asString(asRecord(params).id ?? asRecord(params).sessionId);
        if (id) {
          clearStreamTimers(id);
          if (Object.prototype.hasOwnProperty.call(state.messages, id)) {
            const nextMessages = { ...state.messages };
            delete nextMessages[id];
            setShared("chat.messages", nextMessages);
          }
          setShared("sessions", state.sessions.filter((s) => s.id !== id));
          if (getShared("kripton.session") === id) {
            setShared("kripton.session", null);
          }
          if (getShared("chat.session") === id) {
            setShared("chat.session", null);
          }
        }
        return { ok: true };
      },
      archive: (params) => {
        const id = asString(asRecord(params).id ?? asRecord(params).sessionId);
        setShared(
          "sessions",
          state.sessions.map((s) => (s.id === id ? { ...s, archived: true } : s)),
        );
        return { ok: true };
      },
      unarchive: (params) => {
        const id = asString(asRecord(params).id ?? asRecord(params).sessionId);
        setShared(
          "sessions",
          state.sessions.map((s) => (s.id === id ? { ...s, archived: false } : s)),
        );
        return { ok: true };
      },
      rename: (params) => {
        const p = asRecord(params);
        const id = asString(p.id ?? p.sessionId);
        const title = asString(p.title);
        setShared(
          "sessions",
          state.sessions.map((s) => (s.id === id ? { ...s, title } : s)),
        );
        return { ok: true };
      },
      seen: (params) => {
        const id = asString(asRecord(params).id ?? asRecord(params).sessionId);
        setShared(
          "sessions",
          state.sessions.map((s) => (s.id === id ? { ...s, unread: false } : s)),
        );
        return { ok: true };
      },
      rename_project: (params) => {
        const p = asRecord(params);
        const id = extractId(params);
        const name = asString(p.name).trim();
        if (!id || !name) return { ok: false };
        setShared(
          "projects",
          state.projects.map((proj) => (proj.id === id ? { ...proj, name } : proj)),
        );
        return { ok: true };
      },
      set_project_icon: (params) => {
        const p = asRecord(params);
        const id = extractId(params);
        const icon = asString(p.icon).trim();
        setShared(
          "projects",
          state.projects.map((proj) => (proj.id === id ? { ...proj, icon: icon || undefined } : proj)),
        );
        return { ok: true };
      },
      rename_device: (params) => renameDevice(params),
      remove_device: (params) => removeDevice(params),
      places: () => state.devices,
    },
    settings: {
      engine: () => getShared("engine.interface"),
    },
    templates: {
      list: () => state.templates,
      use: (params) => {
        const p = asRecord(params);
        const id = asString(p.id);
        const found = state.templates.find((t) => t.id === id) ?? null;
        if (found && p.insert === true) {
          const prev = getShared<string>("chat.composer.text") ?? "";
          const next = prev ? `${prev}\n${found.prompt}` : found.prompt;
          setShared("chat.composer.text", next);
        }
        return found;
      },
      create: (params) => {
        const p = asRecord(params);
        const record = {
          id: asString(p.id, nextId("tpl")),
          name: asString(p.name, "Template").trim() || "Template",
          description: asString(p.description).trim(),
          prompt: asString(p.prompt),
          category: asString(p.category, "General").trim() || "General",
        };
        setShared("templates", [...state.templates, record]);
        return record;
      },
      duplicate: (params) => {
        const id = asString(asRecord(params).id);
        const found = state.templates.find((t) => t.id === id);
        if (!found) return null;
        const copy = {
          ...found,
          id: nextId("tpl"),
          name: `${found.name} (Copy)`,
        };
        setShared("templates", [...state.templates, copy]);
        return copy;
      },
      import: (params) => {
        const p = asRecord(params);
        let items: unknown[] = [];

        if (typeof p.rawJson === "string") {
          const trimmed = p.rawJson.trim();
          if (!trimmed) {
            return { ok: false, error: "Template JSON is empty." };
          }
          if (trimmed.length > 1_000_000) {
            return { ok: false, error: "Template JSON exceeds the 1 MB size limit." };
          }
          let parsed: unknown;
          try {
            parsed = JSON.parse(trimmed, (key, value) =>
              isForbiddenKey(key) ? undefined : value,
            );
          } catch (err) {
            const detail = err instanceof Error ? err.message : "Invalid JSON.";
            return { ok: false, error: `Malformed template JSON: ${detail}` };
          }
          items = Array.isArray(parsed) ? parsed : [parsed];
        } else if (Array.isArray(p.templates)) {
          items = p.templates;
        } else if (p.template && typeof p.template === "object") {
          items = [p.template];
        } else {
          return { ok: true, imported: [], templates: state.templates };
        }

        const imported = [];
        const existingIds = new Set(state.templates.map((t) => t.id));
        for (const rawItem of items) {
          if (!rawItem || typeof rawItem !== "object" || Array.isArray(rawItem)) {
            return { ok: false, error: "Each template entry must be a JSON object." };
          }
          const rec = rawItem as Record<string, unknown>;
          const name = asString(rec.name).trim();
          const prompt = asString(rec.prompt);
          if (!name || !prompt.trim()) {
            return {
              ok: false,
              error: "Each imported template must include a non-empty name and prompt.",
            };
          }
          const requestedId = asString(rec.id).trim();
          const id =
            requestedId && !existingIds.has(requestedId) ? requestedId : nextId("tpl");
          existingIds.add(id);
          imported.push({
            id,
            name,
            description: asString(rec.description).trim(),
            prompt,
            category: asString(rec.category, "General").trim() || "General",
          });
        }

        const next = [...state.templates, ...imported];
        setShared("templates", next);
        return { ok: true, imported, templates: next };
      },
      export: (params) => {
        const id = asString(asRecord(params).id);
        if (id) {
          const found = state.templates.find((t) => t.id === id);
          if (!found) {
            return { ok: false, error: "Template not found." };
          }
          const slug = found.name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "");
          return {
            ok: true,
            filename: `${slug || "template"}.json`,
            json: JSON.stringify(found, null, 2),
          };
        }
        return {
          ok: true,
          filename: "templates.json",
          json: JSON.stringify(state.templates, null, 2),
          templates: state.templates,
        };
      },
      delete: (params) => {
        const id = asString(asRecord(params).id);
        setShared("templates", state.templates.filter((t) => t.id !== id));
        return { ok: true };
      },
    },
    terminal: {
      start: () => ({
        id: nextId("term"),
        cwd: state.workspace.cwd
          ? `/${state.workspace.rootName}/${state.workspace.cwd}`
          : `/${state.workspace.rootName}`,
      }),
      command: (params) => {
        const cmd = asString(asRecord(params).command).trim();
        const result = runTerminalLine(cmd);
        emitTopic(BRIDGE_TOPICS.terminalOutput, {
          command: cmd,
          output: result.output,
          lines: result.lines,
          cwd: result.cwd,
          clear: result.clear,
        });
        return result;
      },
      write: (params) => {
        const p = asRecord(params);
        const cmd = asString(p.command ?? p.data ?? p.text).trim();
        if (!cmd) return { ok: true, output: "", lines: [] };
        const result = runTerminalLine(cmd);
        emitTopic(BRIDGE_TOPICS.terminalOutput, {
          command: cmd,
          output: result.output,
          lines: result.lines,
          cwd: result.cwd,
          clear: result.clear,
        });
        return result;
      },
      status: () => ({
        ready: true,
        cwd: state.workspace.cwd
          ? `/${state.workspace.rootName}/${state.workspace.cwd}`
          : `/${state.workspace.rootName}`,
      }),
      close: () => ({ ok: true }),
      claimed: () => ({ claimed: false }),
    },
    themes: {
      list: () => state.themes,
      active: () =>
        getShared<string | undefined>("themes.active") ??
        (getShared("kripton.appearance.dark") === false ? "kripton-light" : "kripton-dark"),
      choose: (params) => {
        const id = asString(asRecord(params).id);
        const found = state.themes.find((t) => t.id === id);
        if (found) {
          setShared("themes.active", found.id);
          setShared("kripton.appearance.dark", found.appearance === "dark");
          setShared("kripton.appearance.mode", found.appearance);
        }
        return found ?? null;
      },
      import: (params) => {
        const p = asRecord(params);
        const requestedId = asString(p.id).trim();
        const existingCustom = requestedId
          ? state.themes.find((t) => t.id === requestedId && !t.builtin)
          : undefined;
        const id = existingCustom
          ? existingCustom.id
          : requestedId && !state.themes.some((t) => t.id === requestedId)
            ? requestedId
            : nextId("theme");
        const record = {
          id,
          name: asString(p.name, "Imported Theme").trim() || "Imported Theme",
          appearance: (p.appearance === "light" ? "light" : "dark") as "dark" | "light",
          builtin: false,
          cssVars: sanitizeThemeCssVars(p.cssVars),
        };
        const next = existingCustom
          ? state.themes.map((t) => (t.id === id ? record : t))
          : [...state.themes, record];
        setShared("themes.library", next);
        return record;
      },
      rename: (params) => {
        const p = asRecord(params);
        const id = asString(p.id).trim();
        const name = asString(p.name).trim();
        if (!id || !name) {
          return { ok: false, error: "Theme id and non-empty name are required." };
        }
        const target = state.themes.find((t) => t.id === id);
        if (!target) {
          return { ok: false, error: "Theme not found." };
        }
        if (target.builtin) {
          return { ok: false, error: "Built-in themes cannot be renamed." };
        }
        const next = state.themes.map((t) => (t.id === id ? { ...t, name } : t));
        setShared("themes.library", next);
        return {
          ok: true,
          theme: next.find((t) => t.id === id) ?? target,
          themes: next,
        };
      },
      remove: (params) => {
        const id = asString(asRecord(params).id);
        const target = state.themes.find((t) => t.id === id);
        if (!target) {
          return { ok: true };
        }
        if (target.builtin) {
          return { ok: false, error: "Built-in themes cannot be removed." };
        }
        const next = state.themes.filter((t) => t.id !== id);
        setShared("themes.library", next);
        if (getShared("themes.active") === id) {
          const fallback =
            next.find((t) => t.builtin && t.appearance === target.appearance) ??
            next.find((t) => t.id === "kripton-dark") ??
            next[0];
          if (fallback) {
            setShared("themes.active", fallback.id);
            setShared("kripton.appearance.dark", fallback.appearance === "dark");
            setShared("kripton.appearance.mode", fallback.appearance);
          } else {
            setShared("themes.active", null);
          }
        }
        return { ok: true };
      },
    },
    updates: {
      run: () => ({ ok: true, status: "up_to_date" }),
      apply_kripton: () => ({ ok: true }),
    },
    visuals: {},
    wallpaper: {
      keep: (params) => ({ ok: true, kept: asRecord(params) }),
    },
    window: {
      switching: () => ({ ok: true }),
    },
    kripton: {
      open: (params) => {
        const route = asString(asRecord(params).route);
        if (route) setShared("kripton.route", route);
        return { ok: true, route };
      },
      "compose.insert": (params) => {
        const text = asString(asRecord(params).text);
        const prev = getShared<string>("chat.composer.text") ?? "";
        const next = prev ? `${prev}${text}` : text;
        setShared("chat.composer.text", next);
        return { ok: true, text: next };
      },
    },
  };

  function dispatch(method: string, params?: unknown): unknown {
    if (method === "open_url") {
      const rawUrl = typeof params === "string" ? params : asString(asRecord(params).url);
      const trimmed = rawUrl.trim().replace(/[\u0000-\u001f\u007f]/g, "");
      if (!/^https?:\/\//i.test(trimmed)) {
        return {
          ok: false,
          error: "Only http:// and https:// URLs can be opened externally.",
        };
      }
      let safeUrl = trimmed;
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          return {
            ok: false,
            error: "Only http:// and https:// URLs can be opened externally.",
          };
        }
        const bareOrigin =
          parsed.pathname === "/" &&
          !parsed.search &&
          !parsed.hash &&
          !trimmed.endsWith("/");
        safeUrl = bareOrigin ? parsed.origin : parsed.href;
      } catch {
        return { ok: false, error: "Invalid external URL." };
      }

      if (typeof window !== "undefined" && "__TAURI_INTERNALS__" in window) {
        return import("@tauri-apps/plugin-opener")
          .then(async (mod) => {
            await mod.openUrl(safeUrl);
            return { ok: true, url: safeUrl, target: "tauri-opener" };
          })
          .catch((err: unknown) => ({
            ok: false,
            error: err instanceof Error ? err.message : "Failed to open external URL.",
          }));
      }
      if (typeof window !== "undefined" && typeof window.open === "function") {
        window.open(safeUrl, "_blank", "noopener,noreferrer");
      }
      return { ok: true, url: safeUrl, target: "external" };
    }

    const { namespace, action } = splitMethod(method);
    const nsMap = (handlers as Record<string, NamespaceHandlerMap | undefined>)[namespace];
    if (!nsMap) {
      throw new Error(`Unknown RPC namespace: ${namespace} (method: ${method})`);
    }
    const handler = nsMap[action];
    if (handler) {
      return handler(params);
    }
    return { ok: true, stubbed: true, method };
  }

  return {
    call<T = unknown>(method: string, params?: unknown): Promise<T> {
      try {
        return Promise.resolve(dispatch(method, params) as T);
      } catch (err) {
        return Promise.reject(err);
      }
    },
    callSync<T = unknown>(method: string, params?: unknown): T {
      return dispatch(method, params) as T;
    },
    invoke(method: string, params?: unknown): void {
      try {
        dispatch(method, params);
      } catch {
        // Fire-and-forget invoke swallows dispatch errors safely.
      }
    },
    subscribe,
    getShared,
    setShared,
    subscribeShared,
  };
}
