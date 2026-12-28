export const BRIDGE_STORAGE_KEY = "ok.kripton.bridge.v1";

export const BRIDGE_TOPICS = {
  chatToken: "chat.token",
  chatDone: "chat.done",
  terminalOutput: "terminal.output",
  dictationState: "dictation.state",
} as const;

export const RPC_NAMESPACES = [
  "about",
  "account",
  "acp_registry",
  "agents",
  "app",
  "appshots",
  "billing",
  "chat",
  "cloud",
  "devices",
  "dictation",
  "editor_menu",
  "engine",
  "errors",
  "favicon",
  "files",
  "fonts",
  "git",
  "github",
  "haptic",
  "home",
  "image",
  "math",
  "mcp",
  "members",
  "mermaid",
  "notifications",
  "plugins",
  "previews",
  "projects",
  "sessions",
  "settings",
  "signing_keys",
  "templates",
  "terminal",
  "themes",
  "updates",
  "visuals",
  "wallpaper",
  "window",
  "kripton",
] as const;

export type RpcNamespace = (typeof RPC_NAMESPACES)[number];

export const SHARED_KEYS = [
  "about",
  "account",
  "account.invitations",
  "account.members",
  "account.signing_keys",
  "acp_registry",
  "acp_registry.env",
  "agents",
  "agents.logins",
  "agents.on_device",
  "app.closing",
  "app.link",
  "app.menu_commands",
  "appshots.captured",
  "appshots.failed",
  "appshots.state",
  "billing.state",
  "browser.history",
  "chat.ask_details",
  "chat.asks",
  "chat.catalog",
  "chat.compact",
  "chat.composer.atoms",
  "chat.composer.cargo",
  "chat.composer.chips_made",
  "chat.composer.chosen",
  "chat.composer.drafts",
  "chat.composer.here",
  "chat.composer.open_model",
  "chat.composer.picks",
  "chat.composer.quotes",
  "chat.composer.shown",
  "chat.composer.text",
  "chat.draft",
  "chat.dropping",
  "chat.dropping_own",
  "chat.messages",
  "chat.pills.at_foot.page",
  "chat.session",
  "chat.subagents",
  "chat.transcript.anchor",
  "chat.transcript.offset",
  "chat.transcript.places",
  "chat.transcript.session",
  "chat.watching",
  "cloud.state",
  "consent",
  "dictation",
  "dictation_download",
  "dictation_levels",
  "engine.interface",
  "engine.update",
  "files.events",
  "files.git",
  "github",
  "mcp.auth",
  "mcp.servers",
  "onboarding.arrived",
  "onboarding.epoch",
  "onboarding.height",
  "onboarding.prepare_hidden",
  "onboarding.radius",
  "onboarding.replay",
  "onboarding.start.signin",
  "onboarding.welcome",
  "onboarding.width",
  "platform",
  "plugins",
  "plugins.drafts",
  "plugins.hide_emails",
  "plugins.menus",
  "plugins.new_chat_model",
  "plugins.pages",
  "plugins.profile",
  "plugins.remote",
  "plugins.request",
  "plugins.settings",
  "previews",
  "projects",
  "sessions",
  "sidebar.filter",
  "sidebar.filter_by",
  "sidebar.view",
  "split.dragging",
  "split.grouped",
  "template_consent",
  "templates",
  "themes.active",
  "themes.library",
  "trace.transcript",
  "updates",
  "visuals",
  "window.blur",
  "window.onboarding",
  "kripton.appearance.dark",
  "kripton.device",
  "kripton.devices",
  "kripton.draft",
  "kripton.language",
  "kripton.locale.en",
  "kripton.page_session",
  "kripton.profile_id",
  "kripton.project",
  "kripton.route",
  "kripton.session",
  "zgx.window.active",
  "zgx.window.shown",
] as const;

export type SharedKey = (typeof SHARED_KEYS)[number];

export interface AccountState {
  state: "signed_out" | "signed_in";
  name: string;
  email: string | null;
  username: string | null;
  title: string | null;
  orgs: Array<{ id: string; name: string; role: string }>;
  activeOrgId: string | null;
  keepChatsLocal: boolean;
}

export type SessionStatus =
  | "idle"
  | "working"
  | "waiting"
  | "input"
  | "approval"
  | "plan"
  | "done"
  | "failed";

export interface SessionRecord {
  id: string;
  title: string;
  projectId: string | null;
  deviceId: string;
  status: SessionStatus;
  archived: boolean;
  unread: boolean;
  updatedAt: number;
  createdAt: number;
  model: string;
  access: "full" | "workspace" | "ask";
  branch?: string;
  prNumber?: number;
  prState?: "open" | "draft" | "merged" | "closed";
  parentSessionId?: string | null;
}

export interface ChatToolCall {
  id: string;
  name: string;
  status: "running" | "done" | "error";
  summary: string;
  output?: string;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: "user" | "assistant" | "system";
  content: string;
  createdAt: number;
  streaming?: boolean;
  toolCalls?: ChatToolCall[];
}

export interface ChatTokenEvent {
  sessionId: string;
  messageId: string;
  token: string;
  text: string;
  done: boolean;
}

export interface ProjectRecord {
  id: string;
  name: string;
  path: string;
  repo?: string;
  branch?: string;
  icon?: string;
}

export interface PullRequestReviewComment {
  id: string;
  author: string;
  body: string;
  createdAt: number;
}

export interface PullRequestReviewThread {
  id: string;
  path: string;
  line: number;
  resolved: boolean;
  comments: PullRequestReviewComment[];
}

export interface PullRequestRecord {
  number: number;
  title: string;
  repo: string;
  projectId: string;
  author: string;
  role: "authored" | "reviewing" | "other";
  state: "open" | "draft" | "merged" | "closed";
  checks: "passing" | "pending" | "failing";
  additions: number;
  deletions: number;
  branch: string;
  baseBranch: string;
  updatedAt: number;
  url: string;
  summary: string;
  reviewThreads?: PullRequestReviewThread[];
}

export type PullRequestItem = PullRequestRecord;

export interface VirtualFile {
  path: string;
  name: string;
  content: string;
  language?: string;
}

export interface DiffLine {
  kind: "context" | "add" | "del";
  oldLine?: number;
  newLine?: number;
  text: string;
}

export interface DiffHunk {
  oldStart: number;
  oldCount: number;
  newStart: number;
  newCount: number;
  header: string;
  lines: DiffLine[];
}

export interface GitCommit {
  hash: string;
  shortHash: string;
  message: string;
  author: string;
  date: string;
  parents: string[];
  filesChanged?: string[];
}

export interface TerminalLine {
  id: string;
  kind: "input" | "output" | "error" | "system";
  text: string;
  timestamp: number;
}

export interface PreviewItem {
  id: string;
  url: string;
  title: string;
  port?: number;
  status: "running" | "stopped";
  updatedAt: number;
}

export interface WorkspaceState {
  rootName: string;
  branch: string;
  branches: string[];
  files: Record<string, string>;
  headFiles: Record<string, string>;
  stagedPaths: string[];
  commits: GitCommit[];
  pullRequests: PullRequestItem[];
  cwd?: string;
  previews?: PreviewItem[];
}

export interface VirtualFileNode {
  path: string;
  name: string;
  kind: "file" | "folder";
  language?: string;
  content?: string;
}

export interface GitStatusEntry {
  path: string;
  status: "modified" | "added" | "untracked" | "deleted" | "renamed";
  staged: boolean;
  diff: string;
}

export interface GitCommitRecord {
  hash: string;
  shortHash: string;
  message: string;
  author: string;
  date: string;
  parents: string[];
}

export interface GitState {
  branch: string;
  branches: string[];
  entries: GitStatusEntry[];
  commits: GitCommitRecord[];
}

export interface DeviceRecord {
  id: string;
  name: string;
  kind: "local" | "remote" | "cloud";
  os: string;
  online: boolean;
}

export interface ProviderRecord {
  id: string;
  name: string;
  enabled: boolean;
  installed: boolean;
  signedIn: boolean;
  version: string;
  models: string[];
  hasKey: boolean;
  icon?: string;
  description?: string;
  command?: string;
  env?: Record<string, string>;
}

export interface McpServerRecord {
  id: string;
  name: string;
  command: string;
  args: string[];
  enabled: boolean;
  status: "connected" | "disconnected" | "auth_required";
  transport?: "stdio" | "http";
  url?: string;
  description?: string;
  icon?: string;
  env?: Record<string, string>;
  accountLabel?: string;
  oauthRequired?: boolean;
  clientId?: string;
}

export interface MemberRecord {
  id: string;
  name: string;
  email: string;
  role: "admin" | "member" | "viewer";
  joinedAt: number;
  title?: string;
}

export interface InvitationRecord {
  id: string;
  email: string;
  role: "admin" | "member" | "viewer";
  sentAt: number;
  status: "pending";
}

export interface SigningKeyRecord {
  id: string;
  name: string;
  fingerprint: string;
  createdAt: number;
  lastUsedAt?: number;
  revoked: boolean;
}

export type BillingPlanId = "local" | "pro" | "team";

export interface BillingState {
  plan: BillingPlanId;
  status: "active" | "canceled" | "past_due";
  planCredits: number;
  planCreditsTotal: number;
  extraCredits: number;
  renewsAt: string;
  cancelAtPeriodEnd: boolean;
  updatedAt: number;
}

export interface CloudUsagePoint {
  day: string;
  credits: number;
}

export interface CloudRepoRecord {
  id: string;
  name: string;
  defaultBranch: string;
  branches: string[];
}

export interface CloudSessionRecord {
  id: string;
  title: string;
  repo: string;
  branch: string;
  state: "running" | "sleeping" | "stopped";
  reach: "private" | "org";
}

export interface CloudState {
  connected: boolean;
  status: "offline" | "connected";
  githubConnected: boolean;
  githubUser: string | null;
  machineSize: "small" | "medium" | "large";
  reach: "private" | "org" | "public";
  repos: CloudRepoRecord[];
  sessions: CloudSessionRecord[];
  usage: CloudUsagePoint[];
  minutesUsed: number;
  minutesLimit: number;
}

export interface BrowserHistoryEntry {
  id: string;
  title: string;
  url: string;
  visitedAt: string;
}

export interface AcpRegistryEntry {
  id: string;
  name: string;
  description: string;
  command: string;
  args?: string[];
  icon?: string;
  custom?: boolean;
  installed?: boolean;
}

export interface PluginSettingOption {
  value: string;
  label: string;
  description?: string;
}

export interface PluginSettingSchema {
  id?: string;
  kind: "switch" | "choice" | "wallpaper";
  style?: "select" | "segmented";
  section?: string;
  label?: string;
  description?: string;
  default?: unknown;
  options?: PluginSettingOption[];
}

export type PluginSettingField = PluginSettingSchema;

export interface PluginRecord {
  id: string;
  name: string;
  version: string;
  description: string;
  builtin: boolean;
  enabled: boolean;
  tampered?: boolean;
  needsConsent?: boolean;
  permissions: string[];
  pendingPermissions?: string[];
  author?: string;
  commands?: string[];
  settings?: PluginSettingSchema[];
  settingsSchema?: PluginSettingField[];
  settingsDescription?: string;
  tamperedReason?: string;
  sourceUrl?: string;
  updateAvailable?: string;
  values: Record<string, unknown>;
}

export interface TemplateRecord {
  id: string;
  name: string;
  description: string;
  prompt: string;
  category: string;
}

export interface ThemeRecord {
  id: string;
  name: string;
  appearance: "dark" | "light";
  builtin: boolean;
  cssVars?: Record<string, string>;
}

export interface HomeActionRecord {
  id: string;
  label: string;
  prompt: string;
  icon?: string;
}

export interface BridgeState {
  version: 1;
  account: AccountState;
  sessions: SessionRecord[];
  projects: ProjectRecord[];
  messages: Record<string, ChatMessage[]>;
  pulls: PullRequestRecord[];
  files: VirtualFileNode[];
  git: GitState;
  workspace: WorkspaceState;
  devices: DeviceRecord[];
  agents: ProviderRecord[];
  mcpServers: McpServerRecord[];
  plugins: PluginRecord[];
  templates: TemplateRecord[];
  themes: ThemeRecord[];
  homeActions: HomeActionRecord[];
  notifications: { enabled: boolean; sound: boolean; badges: boolean };
  errors: { reporting: boolean };
  shared: Record<string, unknown>;
}

export interface BridgeClient {
  call<T = unknown>(method: string, params?: unknown): Promise<T>;
  callSync<T = unknown>(method: string, params?: unknown): T;
  invoke(method: string, params?: unknown): void;
  subscribe<T = unknown>(topic: string, listener: (payload: T) => void): () => void;
  getShared<T = unknown>(key: string): T;
  setShared<T = unknown>(key: string, value: T): void;
  subscribeShared(key: string, listener: () => void): () => void;
}

export type RpcHandler = (params: unknown) => unknown;
export type NamespaceHandlerMap = Record<string, RpcHandler>;
