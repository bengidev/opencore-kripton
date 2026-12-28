import type {
  BillingState,
  BridgeState,
  BrowserHistoryEntry,
  CloudState,
  InvitationRecord,
  MemberRecord,
  PluginRecord,
  PullRequestItem,
  SigningKeyRecord,
  WorkspaceState,
} from "./types.ts";
import {
  createEmptyWorkspaceState,
  workspaceFilesToTreeNodes,
  workspaceToGitState,
} from "./workspaceStore.ts";

export function createBuiltinPlugins(): PluginRecord[] {
  return [
    {
      id: "git",
      name: "Git",
      version: "1.0.0",
      description:
        "A chat's changes and history, on the device its checkout is on: stage, discard, commit, push and switch branches, as git does.",
      author: "OpenCore Kripton",
      builtin: true,
      enabled: true,
      tampered: false,
      needsConsent: false,
      permissions: [
        "ui.add",
        "sessions.read",
        "files.read",
        "panel.tabs",
        "service",
        "commands",
        "clipboard",
        "compose",
      ],
      commands: ["git"],
      values: {},
    },
    {
      id: "github",
      name: "GitHub",
      version: "1.0.0",
      description:
        "Your sessions' pull requests: each one's state beside its title in the sidebar, and the pull request itself in a chat's panel.",
      author: "OpenCore Kripton",
      builtin: true,
      enabled: true,
      tampered: false,
      needsConsent: false,
      permissions: [
        "ui.add",
        "sessions.read",
        "files.read",
        "panel.tabs",
        "navigate",
        "links.open",
        "pages.add",
        "notifications",
        "network",
        "github",
        "commands",
        "clipboard",
      ],
      commands: ["gh", "git"],
      settings: [
        {
          id: "open_pr_links",
          kind: "switch",
          label: "Open pull request links in OpenCore Kripton",
          description:
            "A pull request link in a chat opens here, beside the chat. Off, it opens where your other links do.",
          default: true,
        },
      ],
      values: { open_pr_links: true },
    },
    {
      id: "parallax-scenes",
      name: "Parallax scenes",
      version: "1.0.0",
      description:
        "OpenCore Kripton's member-card scenes behind a new chat, each layer moving with the pointer.",
      settingsDescription:
        "OpenCore Kripton's member-card scenes behind a new chat. Use it as the wallpaper here; OpenCore Kripton's effect is drawn over the scene.",
      author: "OpenCore Kripton",
      builtin: true,
      enabled: true,
      tampered: false,
      needsConsent: false,
      permissions: ["ui.change"],
      settings: [
        { kind: "wallpaper", section: "Wallpaper" },
        {
          id: "scene",
          kind: "choice",
          style: "select",
          section: "Scene",
          label: "Scene",
          description: "What a new chat opens on.",
          default: "violet-dusk",
          options: [
            {
              value: "shuffle",
              label: "Shuffle",
              description: "Another scene each time a new chat opens.",
            },
            { value: "violet-dusk", label: "Dusk" },
            { value: "aurora", label: "Aurora" },
            { value: "blossom", label: "Blossom" },
            { value: "lighthouse", label: "Lighthouse" },
            { value: "canyon", label: "Canyon" },
            { value: "lotus", label: "Lotus" },
            { value: "icebergs", label: "Icebergs" },
            { value: "wheat", label: "Wheat" },
            { value: "volcano", label: "Volcano" },
            { value: "terraces", label: "Terraces" },
            { value: "surf", label: "Surf" },
            { value: "saturnine", label: "Saturnine" },
            { value: "rooftops", label: "Rooftops" },
            { value: "station", label: "Station" },
          ],
        },
        {
          id: "parallax",
          kind: "choice",
          style: "segmented",
          section: "Motion",
          label: "Parallax",
          description: "How far the layers move with the pointer.",
          default: "normal",
          options: [
            { value: "off", label: "Off", description: "The scene holds still." },
            { value: "subtle", label: "Subtle" },
            { value: "normal", label: "Normal" },
            { value: "deep", label: "Deep" },
          ],
        },
      ],
      values: { scene: "violet-dusk", parallax: "normal" },
    },
  ];
}

export function createEmptyBridgeState(): BridgeState {
  const plugins = createBuiltinPlugins();
  const account = {
    state: "signed_out" as const,
    name: "Local",
    email: null,
    username: null,
    title: null,
    orgs: [],
    activeOrgId: null,
    keepChatsLocal: true,
  };
  const devices = [
    {
      id: "local",
      name: "Local",
      kind: "local" as const,
      os: "macos",
      online: true,
    },
  ];
  const themes = [
    { id: "kripton-dark", name: "Dark", appearance: "dark" as const, builtin: true },
    { id: "kripton-light", name: "Light", appearance: "light" as const, builtin: true },
  ];

  const workspace = createEmptyWorkspaceState("workspace");

  const emptyBilling: BillingState = {
    plan: "local",
    status: "active",
    planCredits: 0,
    planCreditsTotal: 0,
    extraCredits: 0,
    renewsAt: "",
    cancelAtPeriodEnd: false,
    updatedAt: 0,
  };
  const emptyCloud: CloudState = {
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

  return {
    version: 1,
    account,
    sessions: [],
    projects: [],
    messages: {},
    pulls: [],
    files: [],
    git: {
      branch: "main",
      branches: ["main"],
      entries: [],
      commits: [],
    },
    workspace,
    devices,
    agents: [],
    mcpServers: [],
    plugins,
    templates: [],
    themes,
    homeActions: [],
    notifications: { enabled: true, sound: false, badges: true },
    errors: { reporting: false },
    shared: {
      account,
      "account.members": [] as MemberRecord[],
      "account.invitations": [] as InvitationRecord[],
      "account.signing_keys": [] as SigningKeyRecord[],
      sessions: [],
      projects: [],
      "billing.state": emptyBilling,
      "browser.history": [] as BrowserHistoryEntry[],
      "cloud.state": emptyCloud,
      "chat.messages": {},
      "chat.session": null,
      "chat.subagents": [],
      "chat.composer.text": "",
      "chat.composer.drafts": {},
      "chat.composer.picks": {},
      "chat.composer.quotes": [],
      "chat.composer.atoms": [],
      "chat.composer.cargo": [],
      "chat.composer.chips_made": [],
      "chat.composer.chosen": {},
      "chat.composer.here": null,
      "chat.composer.open_model": false,
      "chat.composer.shown": true,
      "chat.ask_details": {},
      "chat.asks": [],
      "chat.catalog": [],
      "chat.compact": false,
      "chat.draft": "",
      "chat.dropping": false,
      "chat.dropping_own": false,
      "chat.pills.at_foot.page": 0,
      "chat.transcript.anchor": null,
      "chat.transcript.offset": 0,
      "chat.transcript.places": {},
      "chat.transcript.session": null,
      "chat.watching": false,
      about: { version: "0.1.0", engineVersion: "0.1.0", channel: "stable" },
      "acp_registry": [],
      "acp_registry.env": {},
      agents: [],
      "agents.logins": {},
      "agents.on_device": [],
      "app.closing": false,
      "app.link": null,
      "app.menu_commands": [],
      "appshots.captured": [],
      "appshots.failed": null,
      "appshots.state": "idle",
      consent: null,
      dictation: { active: false, state: "idle", text: "" },
      dictation_download: null,
      dictation_levels: [],
      "engine.interface": { status: "ready", mode: "local" },
      "engine.update": null,
      "files.events": [],
      "files.git": { branch: "main", entries: [] },
      github: { connected: false, user: null, pulls: [] },
      "mcp.auth": {},
      "mcp.servers": [],
      "onboarding.arrived": false,
      "onboarding.epoch": 0,
      "onboarding.height": 500,
      "onboarding.prepare_hidden": false,
      "onboarding.radius": 16,
      "onboarding.replay": 0,
      "onboarding.start.signin": true,
      "onboarding.welcome": true,
      "onboarding.width": 680,
      platform: "macos",
      plugins,
      "plugins.drafts": {},
      "plugins.hide_emails": false,
      "plugins.menus": [],
      "plugins.new_chat_model": null,
      "plugins.pages": [],
      "plugins.profile": null,
      "plugins.remote": [],
      "plugins.request": null,
      "plugins.settings": {
        github: { open_pr_links: true },
        "parallax-scenes": { scene: "violet-dusk", parallax: "normal" },
      },
      previews: [],
      "sidebar.filter": "",
      "sidebar.filter_by": "all",
      "sidebar.view": "sessions",
      "split.dragging": false,
      "split.grouped": false,
      template_consent: null,
      templates: [],
      "themes.library": themes,
      "trace.transcript": false,
      updates: { status: "idle", available: null, checkedAt: null },
      visuals: {},
      "window.blur": false,
      "window.onboarding": "done",
      "kripton.appearance.dark": true,
      "kripton.device": "local",
      "kripton.devices": devices,
      "kripton.draft": "",
      "kripton.locale.en": true,
      "kripton.page_session": null,
      "kripton.profile_id": "local",
      "kripton.project": null,
      "kripton.route": "chat",
      "kripton.session": null,
      "zgx.window.active": true,
      "zgx.window.shown": true,
    },
  };
}

export function createSeedBridgeState(): BridgeState {
  const base = createEmptyBridgeState();
  const now = 1766889600000;

  const projects = [
    {
      id: "proj-kripton",
      name: "opencore-kripton",
      path: "/Users/beng/Documents/Tauri Projects/opencore-kripton",
      repo: "beng/opencore-kripton",
      branch: "feat/kripton-gui-port",
      icon: "cube",
    },
    {
      id: "proj-ui-kit",
      name: "kripton-ui-kit",
      path: "/Users/beng/Projects/kripton-ui-kit",
      repo: "kripton/ui-kit",
      branch: "main",
      icon: "layers",
    },
  ];

  const sessions = [
    {
      id: "sess-shell-port",
      title: "Port macOS overlay titlebar & fit policy",
      projectId: "proj-kripton",
      deviceId: "local",
      status: "working" as const,
      archived: false,
      unread: true,
      updatedAt: now - 120_000,
      createdAt: now - 1_800_000,
      model: "kripton-code-1",
      access: "full" as const,
      branch: "feat/kripton-gui-port",
      prNumber: 42,
      prState: "open" as const,
      parentSessionId: null,
    },
    {
      id: "sess-tokens",
      title: "Compile dark/light token presets",
      projectId: "proj-kripton",
      deviceId: "local",
      status: "done" as const,
      archived: false,
      unread: false,
      updatedAt: now - 3_600_000,
      createdAt: now - 7_200_000,
      model: "kripton-code-1",
      access: "workspace" as const,
      branch: "feat/kripton-gui-port",
      prNumber: 41,
      prState: "merged" as const,
      parentSessionId: null,
    },
    {
      id: "sess-parallax",
      title: "Smooth pointer parallax on 14 scenes",
      projectId: "proj-ui-kit",
      deviceId: "local",
      status: "waiting" as const,
      archived: false,
      unread: false,
      updatedAt: now - 86_400_000,
      createdAt: now - 90_000_000,
      model: "kripton-fast-1",
      access: "ask" as const,
      branch: "perf/parallax-raf",
      prNumber: 19,
      prState: "draft" as const,
      parentSessionId: null,
    },
  ];

  const messages = {
    "sess-shell-port": [
      {
        id: "msg-1",
        sessionId: "sess-shell-port",
        role: "user" as const,
        content: "Port `fitPolicy.ts` constants from `geometry-motion.json` and wire the resizable sidebar.",
        createdAt: now - 1_800_000,
      },
      {
        id: "msg-2",
        sessionId: "sess-shell-port",
        role: "assistant" as const,
        content:
          "Mapped the exact layout bounds (`SIDEBAR_MIN = 242`, `SIDEBAR_DEFAULT = 272`, `SIDEBAR_MAX = 400`, `CHAT_PANEL_MIN = 300`, narrow takeover below `660px`).\n\n```ts\nexport const FIT_POLICY = {\n  sidebarMin: 242,\n  sidebarDefault: 272,\n  sidebarMax: 400,\n  narrowTakeover: 660,\n} as const;\n```",
        createdAt: now - 1_750_000,
        toolCalls: [
          {
            id: "tool-1",
            name: "read_file",
            status: "done" as const,
            summary: "Read src/theme/tokens/geometry-motion.json",
            output: "Loaded layout.fit_policy.* and motion.* curves.",
          },
        ],
      },
    ],
    "sess-tokens": [
      {
        id: "msg-3",
        sessionId: "sess-tokens",
        role: "user" as const,
        content: "Compile all 5 token files into `tokens.css` and verify zero unresolved references.",
        createdAt: now - 7_200_000,
      },
      {
        id: "msg-4",
        sessionId: "sess-tokens",
        role: "assistant" as const,
        content: "Generated `src/theme/generated/tokens.css` and `tokens.ts` covering dark, light, frosted, opaque, and 8 accent presets.",
        createdAt: now - 7_100_000,
      },
    ],
  };

  const pulls: PullRequestItem[] = [
    {
      number: 42,
      title: "feat(shell): overlay titlebar, fit policy, and command palette",
      repo: "beng/opencore-kripton",
      projectId: "proj-kripton",
      author: "beng",
      role: "authored" as const,
      state: "open" as const,
      checks: "passing" as const,
      additions: 412,
      deletions: 38,
      branch: "feat/kripton-gui-port",
      baseBranch: "main",
      updatedAt: now - 300_000,
      url: "https://github.com/beng/opencore-kripton/pull/42",
      summary: "Implements the 38px macOS overlay chrome, resizable sidebar constraints, and ⌘K command palette.",
      reviewThreads: [
        {
          id: "thread-42-1",
          path: "src/shell/fitPolicy.ts",
          line: 54,
          resolved: false,
          comments: [
            {
              id: "c-42-1",
              author: "maya",
              body: "Confirm `narrowTakeover` triggers strictly below `660px` so the boundary stays crisp.",
              createdAt: now - 240_000,
            },
            {
              id: "c-42-2",
              author: "beng",
              body: "Verified in `tests/fitPolicy.test.mjs` — `660` keeps split mode and `659` enters takeover.",
              createdAt: now - 180_000,
            },
          ],
        },
        {
          id: "thread-42-2",
          path: "src/App.tsx",
          line: 3,
          resolved: true,
          comments: [
            {
              id: "c-42-3",
              author: "alex",
              body: "Looks clean with the frosted glass shell wrapper.",
              createdAt: now - 120_000,
            },
          ],
        },
      ],
    },
    {
      number: 41,
      title: "feat(theme): deterministic token compiler & ThemeProvider",
      repo: "beng/opencore-kripton",
      projectId: "proj-kripton",
      author: "beng",
      role: "authored" as const,
      state: "merged" as const,
      checks: "passing" as const,
      additions: 284,
      deletions: 12,
      branch: "feat/tokens",
      baseBranch: "main",
      updatedAt: now - 3_600_000,
      url: "https://github.com/beng/opencore-kripton/pull/41",
      summary: "Compiles palette, dark/light themes, components, and geometry-motion tokens into CSS custom properties.",
      reviewThreads: [],
    },
    {
      number: 19,
      title: "perf(parallax): reduce pointer layer repaints with translate3d",
      repo: "kripton/ui-kit",
      projectId: "proj-ui-kit",
      author: "maya",
      role: "reviewing" as const,
      state: "draft" as const,
      checks: "pending" as const,
      additions: 96,
      deletions: 54,
      branch: "perf/parallax-raf",
      baseBranch: "main",
      updatedAt: now - 86_400_000,
      url: "https://github.com/kripton/ui-kit/pull/19",
      summary: "Batches pointer parallax transforms via requestAnimationFrame and honors reduced motion.",
      reviewThreads: [
        {
          id: "thread-19-1",
          path: "src/plugins/parallax-scenes/scenes.ts",
          line: 41,
          resolved: false,
          comments: [
            {
              id: "c-19-1",
              author: "beng",
              body: "Ensure reduced motion zeroes the transform immediately on toggle.",
              createdAt: now - 43_200_000,
            },
          ],
        },
      ],
    },
  ];

  const headFiles: Record<string, string> = {
    "src/App.tsx":
      'import React from "react";\nexport function App() {\n  return <main>Prototype</main>;\n}\n',
    "src/shell/fitPolicy.ts":
      "export const FIT_POLICY = {\n  sidebarMin: 242,\n  sidebarDefault: 272,\n  sidebarMax: 400,\n  narrowTakeover: 660,\n} as const;\n",
    "src/bridge/types.ts":
      'export const BRIDGE_STORAGE_KEY = "ok.kripton.bridge.v1";\n',
    "package.json":
      '{\n  "name": "opencore-kripton",\n  "version": "0.1.0",\n  "private": true\n}\n',
    "README.md": "# OpenCore Kripton\n\nLocal-first AI coding workspace.\n",
  };

  const workingFiles: Record<string, string> = {
    ...headFiles,
    "src/config/brand.ts":
      'export type BrandMode = "kripton" | "kripton";\nexport const DEFAULT_BRAND_MODE: BrandMode = "kripton";\n',
    "src/App.tsx":
      'import React from "react";\nexport function App() {\n  return <main className="app-shell">OpenCore Kripton</main>;\n}\n',
  };

  const commits = [
    {
      hash: "dee5310abcdef1234567890abcdef1234567890a",
      shortHash: "dee5310",
      message: "feat(chat): implement M1 chat screen, composer, and streaming",
      author: "beng",
      date: "2026-12-28",
      parents: ["671cd81abcdef1234567890abcdef1234567890b"],
      filesChanged: ["src/App.tsx"],
    },
    {
      hash: "671cd81abcdef1234567890abcdef1234567890b",
      shortHash: "671cd81",
      message: "fix(theme): preserve curated palette tokens on default accent",
      author: "beng",
      date: "2026-12-28",
      parents: ["6289f84abcdef1234567890abcdef1234567890c"],
      filesChanged: ["src/shell/fitPolicy.ts"],
    },
    {
      hash: "6289f84abcdef1234567890abcdef1234567890c",
      shortHash: "6289f84",
      message: "feat(theme): add deterministic token compiler and ThemeProvider",
      author: "beng",
      date: "2026-12-28",
      parents: [],
      filesChanged: ["README.md", "package.json"],
    },
  ];

  const workspace: WorkspaceState = {
    rootName: "opencore-kripton",
    branch: "feat/kripton-gui-port",
    branches: ["main", "feat/kripton-gui-port", "perf/parallax-raf"],
    files: workingFiles,
    headFiles,
    stagedPaths: ["src/config/brand.ts"],
    commits,
    pullRequests: pulls,
    cwd: "",
    previews: [
      {
        id: "preview-vite",
        url: "http://localhost:5173",
        title: "OpenCore Kripton (Vite)",
        port: 5173,
        status: "running",
        updatedAt: now - 60_000,
      },
    ],
  };

  const files = workspaceFilesToTreeNodes(workspace.files);
  const git = workspaceToGitState(workspace);

  const agents = [
    {
      id: "kripton-local",
      name: "Kripton Local",
      enabled: true,
      installed: true,
      signedIn: true,
      version: "1.4.2",
      models: ["kripton-code-1", "kripton-reason-1"],
      hasKey: true,
      icon: "bot",
      description: "Local coding agent with native subagents and MCP.",
      command: "kripton",
    },
    {
      id: "kripton-cloud",
      name: "Kripton Cloud",
      enabled: true,
      installed: true,
      signedIn: false,
      version: "0.44.0",
      models: ["kripton-fast-1"],
      hasKey: false,
      icon: "cloud",
      description: "Cloud reasoning coding agent supporting workspace sandboxes.",
      command: "kripton-cloud",
    },
  ];

  const mcpServers = [
    {
      id: "mcp-fs",
      name: "filesystem",
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-filesystem"],
      enabled: true,
      status: "connected" as const,
      transport: "stdio" as const,
      description: "Read and write files inside approved workspace folders.",
    },
    {
      id: "mcp-linear",
      name: "Linear",
      command: "",
      args: [],
      enabled: true,
      status: "auth_required" as const,
      transport: "http" as const,
      url: "https://mcp.linear.app/sse",
      description: "Browse issues, cycles, and team roadmaps from any chat.",
      icon: "linear",
      oauthRequired: true,
    },
  ];

  const demoDevices = [
    ...base.devices,
    {
      id: "dev-studio",
      name: "Mac Studio",
      kind: "remote" as const,
      os: "macos",
      online: true,
    },
    {
      id: "dev-linux-box",
      name: "build-runner-01",
      kind: "cloud" as const,
      os: "linux",
      online: false,
    },
  ];

  const demoSessions = [
    ...sessions,
    {
      id: "sess-archived-audit",
      title: "Audit legacy CSS variables before migration",
      projectId: "proj-kripton",
      deviceId: "local",
      status: "done" as const,
      archived: true,
      unread: false,
      updatedAt: now - 172_800_000,
      createdAt: now - 259_200_000,
      model: "kripton-code-1",
      access: "workspace" as const,
      branch: "chore/css-audit",
      parentSessionId: null,
    },
  ];

  const demoMembers: MemberRecord[] = [
    {
      id: "mem-beng",
      name: "Ben G",
      email: "beng@example.com",
      role: "admin",
      title: "Maintainer",
      joinedAt: now - 7_776_000_000,
    },
    {
      id: "mem-maya",
      name: "Maya Lin",
      email: "maya@example.com",
      role: "member",
      title: "Design Engineer",
      joinedAt: now - 5_184_000_000,
    },
    {
      id: "mem-alex",
      name: "Alex Rivera",
      email: "alex@example.com",
      role: "viewer",
      title: "QA Reviewer",
      joinedAt: now - 2_592_000_000,
    },
  ];

  const demoInvitations: InvitationRecord[] = [
    {
      id: "inv-sam",
      email: "sam@example.com",
      role: "member",
      sentAt: now - 86_400_000,
      status: "pending",
    },
  ];

  const demoSigningKeys: SigningKeyRecord[] = [
    {
      id: "key-laptop",
      name: "MacBook Pro (2026)",
      fingerprint: "SHA256:9fA4k2mP8xQ1vR7tY3bN6cZ0wL5jD4hG2eS8uW1yK9A",
      createdAt: now - 5_184_000_000,
      lastUsedAt: now - 3_600_000,
      revoked: false,
    },
    {
      id: "key-old",
      name: "Intel iMac (Retired)",
      fingerprint: "SHA256:3dC7vB9nM2qW4eR6tY8uI0oP1aS5dF3gH7jK9lZ2xC4",
      createdAt: now - 15_552_000_000,
      lastUsedAt: now - 7_776_000_000,
      revoked: true,
    },
  ];

  const demoBilling: BillingState = {
    plan: "pro",
    status: "active",
    planCredits: 420,
    planCreditsTotal: 1000,
    extraCredits: 150,
    renewsAt: "2027-01-28",
    cancelAtPeriodEnd: false,
    updatedAt: now - 3_600_000,
  };

  const demoCloud: CloudState = {
    connected: true,
    status: "connected",
    githubConnected: true,
    githubUser: "beng",
    machineSize: "medium",
    reach: "org",
    repos: [
      {
        id: "repo-kripton",
        name: "beng/opencore-kripton",
        defaultBranch: "main",
        branches: ["main", "feat/kripton-gui-port", "chore/settings-polish"],
      },
      {
        id: "repo-uikit",
        name: "kripton/ui-kit",
        defaultBranch: "main",
        branches: ["main", "perf/parallax-raf"],
      },
    ],
    sessions: [
      {
        id: "csess-1",
        title: "Verify token contrast ratios",
        repo: "beng/opencore-kripton",
        branch: "feat/kripton-gui-port",
        state: "running",
        reach: "org",
      },
      {
        id: "csess-2",
        title: "Run nightly parallax regression checks",
        repo: "kripton/ui-kit",
        branch: "perf/parallax-raf",
        state: "sleeping",
        reach: "private",
      },
    ],
    usage: [
      { day: "Dec 15", credits: 28 },
      { day: "Dec 16", credits: 42 },
      { day: "Dec 17", credits: 19 },
      { day: "Dec 18", credits: 56 },
      { day: "Dec 19", credits: 64 },
      { day: "Dec 20", credits: 31 },
      { day: "Dec 21", credits: 14 },
      { day: "Dec 22", credits: 48 },
      { day: "Dec 23", credits: 52 },
      { day: "Dec 24", credits: 39 },
      { day: "Dec 25", credits: 22 },
      { day: "Dec 26", credits: 45 },
      { day: "Dec 27", credits: 67 },
      { day: "Dec 28", credits: 53 },
    ],
    minutesUsed: 580,
    minutesLimit: 1000,
  };

  const demoHistory: BrowserHistoryEntry[] = [
    {
      id: "hist-1",
      title: "OpenCore Kripton — Local Preview",
      url: "http://localhost:5173",
      visitedAt: "10:42",
    },
    {
      id: "hist-2",
      title: "React 19 Reference",
      url: "https://react.dev/reference",
      visitedAt: "09:18",
    },
    {
      id: "hist-3",
      title: "Vite Guide",
      url: "https://vite.dev/guide/",
      visitedAt: "Yesterday",
    },
  ];

  const demoAppshots = [
    {
      id: "shot-demo-1",
      appName: "OpenCore Kripton",
      windowTitle: "Settings — Appearance",
      dimensions: "1280 × 800",
      capturedAt: "10:35",
      extractedText: "Theme: Dark · Window: Frosted · Accent: Default",
    },
    {
      id: "shot-demo-2",
      appName: "Safari",
      windowTitle: "Tauri v2 Documentation",
      dimensions: "1440 × 900",
      capturedAt: "09:50",
    },
  ];

  const demoEvents = [
    { kind: "write", path: "src/App.tsx", timestamp: now - 90_000 },
    { kind: "git.stage", path: "src/config/brand.ts", timestamp: now - 180_000 },
    { kind: "git.commit", path: "dee5310", timestamp: now - 600_000 },
  ];

  const demoAccount = {
    state: "signed_in" as const,
    name: "Ben G",
    email: "beng@example.com",
    username: "beng",
    title: "Maintainer",
    orgs: [
      { id: "org-kripton", name: "OpenCore Kripton", role: "admin" },
      { id: "org-sandbox", name: "Local Sandbox", role: "member" },
    ],
    activeOrgId: "org-kripton",
    keepChatsLocal: true,
  };

  const demoPlugins: PluginRecord[] = [
    ...base.plugins,
    {
      id: "linear-sync",
      name: "Linear Sync",
      version: "0.4.2",
      description:
        "Link active chats to Linear issues and surface ticket status beside each session.",
      author: "community",
      builtin: false,
      enabled: false,
      tampered: false,
      needsConsent: true,
      sourceUrl: "https://github.com/example/linear-sync",
      permissions: ["sessions.read", "network", "notifications", "compose"],
      settings: [
        {
          id: "auto_link",
          kind: "switch",
          label: "Auto-link issue identifiers",
          description: "Detect keys like ENG-42 in chat titles and link them automatically.",
          default: true,
        },
      ],
      values: { auto_link: true },
    },
    {
      id: "snippet-vault",
      name: "Snippet Vault",
      version: "1.1.0",
      description:
        "Save reusable code snippets from chats and insert them straight into the message box.",
      author: "unverified",
      builtin: false,
      enabled: false,
      tampered: true,
      needsConsent: false,
      tamperedReason: "Digest mismatch detected in init.luau after you allowed version 1.1.0.",
      sourceUrl: "https://github.com/example/snippet-vault",
      permissions: ["ui.add", "files.read", "clipboard", "compose"],
      values: {},
    },
  ];

  const demoPluginsSettings: Record<string, Record<string, unknown>> = {
    ...(base.shared["plugins.settings"] as Record<string, Record<string, unknown>>),
    "linear-sync": { auto_link: true },
  };

  const templates = [
    {
      id: "tpl-review",
      name: "PR Code Review",
      description: "Inspect staged diffs for correctness, edge cases, and regressions.",
      prompt: "Review the current branch diff and call out any concrete bugs or edge cases.",
      category: "Engineering",
    },
  ];

  return {
    ...base,
    account: demoAccount,
    projects,
    sessions: demoSessions,
    devices: demoDevices,
    messages,
    pulls,
    files,
    git,
    workspace,
    agents,
    mcpServers,
    plugins: demoPlugins,
    templates,
    homeActions: [
      { id: "act-review", label: "Review diff", prompt: "Review my current changes." },
      { id: "act-tests", label: "Run tests", prompt: "Check which tests cover this module." },
    ],
    shared: {
      ...base.shared,
      account: demoAccount,
      "account.members": demoMembers,
      "account.invitations": demoInvitations,
      "account.signing_keys": demoSigningKeys,
      sessions: demoSessions,
      projects,
      "kripton.devices": demoDevices,
      "billing.state": demoBilling,
      "browser.history": demoHistory,
      "cloud.state": demoCloud,
      "appshots.captured": demoAppshots,
      "files.events": demoEvents,
      "chat.messages": messages,
      "chat.session": "sess-shell-port",
      "kripton.session": "sess-shell-port",
      "kripton.project": "proj-kripton",
      agents,
      "mcp.servers": mcpServers,
      plugins: demoPlugins,
      "plugins.settings": demoPluginsSettings,
      templates,
      "files.git": {
        branch: git.branch,
        branches: git.branches,
        entries: git.entries,
        commits: git.commits,
        stagedPaths: workspace.stagedPaths,
      },
      github: { connected: true, user: "beng", pulls },
      previews: workspace.previews ?? [],
    },
  };
}
