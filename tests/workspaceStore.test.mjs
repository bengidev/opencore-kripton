import assert from "node:assert/strict";
import test from "node:test";

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    key(index) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key) {
      map.delete(key);
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
  };
}

test("validateVirtualPath rejects traversal, absolute, and empty paths and normalizes valid paths", async () => {
  const { validateVirtualPath } = await import("../src/bridge/workspaceStore.ts");

  for (const invalid of ["../secret", "a/../../secret", "/etc/passwd", "\\windows\\system32", "", "   ", ".", "./", "C:\\foo"]) {
    const res = validateVirtualPath(invalid);
    assert.equal(res.ok, false, `expected ${JSON.stringify(invalid)} to be rejected`);
    assert.ok(typeof res.error === "string" && res.error.length > 0);
  }

  assert.deepEqual(validateVirtualPath("src/a.ts"), { ok: true, normalized: "src/a.ts" });
  assert.deepEqual(validateVirtualPath("./src//nested/./a.ts"), {
    ok: true,
    normalized: "src/nested/a.ts",
  });
});

test("workspace actions handle writeFile, diff, stage, unstage, discard, commit, and checkout", async () => {
  const {
    computeUnifiedDiff,
    createWorkspaceActions,
  } = await import("../src/bridge/workspaceStore.ts");

  let state = {
    rootName: "demo-repo",
    branch: "main",
    branches: ["main"],
    files: { "src/a.ts": "const x = 1;\nconst y = 2;\n" },
    headFiles: { "src/a.ts": "const x = 1;\nconst y = 2;\n" },
    stagedPaths: [],
    commits: [
      {
        hash: "1111111111111111111111111111111111111111",
        shortHash: "1111111",
        message: "chore: init",
        author: "beng",
        date: "2026-12-28",
        parents: [],
      },
    ],
    pullRequests: [],
  };

  const actions = createWorkspaceActions(
    () => state,
    (next) => {
      state = next;
    },
  );

  // Clean initially
  assert.deepEqual(actions.getStatus(), { modified: [], untracked: [], staged: [] });
  assert.deepEqual(computeUnifiedDiff(state.headFiles["src/a.ts"], state.files["src/a.ts"]), []);

  // Write modified file -> appears in modified with non-empty diff
  actions.writeFile("src/a.ts", "new");
  assert.deepEqual(actions.getStatus(), {
    modified: ["src/a.ts"],
    untracked: [],
    staged: [],
  });
  const diff = computeUnifiedDiff(state.headFiles["src/a.ts"], state.files["src/a.ts"]);
  assert.ok(diff.length > 0, "computeUnifiedDiff should be non-empty after writeFile");
  assert.ok(diff.some((line) => line.kind === "del" && line.text === "const x = 1;"));
  assert.ok(diff.some((line) => line.kind === "add" && line.text === "new"));

  // Stage moves it from modified to staged
  actions.stage("src/a.ts");
  assert.deepEqual(actions.getStatus(), {
    modified: [],
    untracked: [],
    staged: ["src/a.ts"],
  });

  // Unstage moves it back to modified
  actions.unstage("src/a.ts");
  assert.deepEqual(actions.getStatus(), {
    modified: ["src/a.ts"],
    untracked: [],
    staged: [],
  });

  // Discard restores original headFiles content
  actions.discard("src/a.ts");
  assert.equal(state.files["src/a.ts"], "const x = 1;\nconst y = 2;\n");
  assert.deepEqual(actions.getStatus(), { modified: [], untracked: [], staged: [] });

  // Write, stage, commit updates headFiles, clears status, prepends commit
  actions.writeFile("src/a.ts", "new");
  actions.writeFile("src/new.ts", "export const ok = true;\n");
  assert.deepEqual(actions.getStatus(), {
    modified: ["src/a.ts"],
    untracked: ["src/new.ts"],
    staged: [],
  });

  actions.stage("src/a.ts");
  const commit = actions.commit("feat: update");
  assert.equal(commit.message, "feat: update");
  assert.equal(state.commits[0].hash, commit.hash);
  assert.equal(state.commits.length, 2);
  assert.equal(state.headFiles["src/a.ts"], "new");
  assert.deepEqual(actions.getStatus(), {
    modified: [],
    untracked: ["src/new.ts"],
    staged: [],
  });

  // Stage and commit the untracked file too so working tree is completely clean
  actions.stage("src/new.ts");
  actions.commit("feat: add new.ts");
  assert.deepEqual(actions.getStatus(), { modified: [], untracked: [], staged: [] });

  // Checkout creates and switches branches
  actions.checkout("feat/panel", true);
  assert.equal(state.branch, "feat/panel");
  assert.ok(state.branches.includes("feat/panel"));

  // Reject invalid paths inside actions
  assert.throws(() => actions.writeFile("../escape.ts", "nope"));
  assert.throws(() => actions.deleteFile("/etc/passwd"));
});

test("evaluateTerminalCommand reflects dirty vs clean git status and supports fs commands", async () => {
  const { evaluateTerminalCommand } = await import("../src/bridge/workspaceStore.ts");

  const cleanState = {
    rootName: "opencore-kripton",
    branch: "main",
    branches: ["main"],
    files: { "README.md": "# Kripton\n", "src/App.tsx": "export function App() {}\n" },
    headFiles: { "README.md": "# Kripton\n", "src/App.tsx": "export function App() {}\n" },
    stagedPaths: [],
    commits: [
      {
        hash: "abc1234000000000000000000000000000000000",
        shortHash: "abc1234",
        message: "initial",
        author: "beng",
        date: "2026-12-28",
        parents: [],
      },
    ],
    pullRequests: [],
  };

  const cleanStatus = evaluateTerminalCommand(cleanState, "git status");
  assert.ok(cleanStatus.lines.join("\n").includes("On branch main"));
  assert.ok(cleanStatus.lines.join("\n").toLowerCase().includes("clean"));

  const dirtyState = {
    ...cleanState,
    files: { ...cleanState.files, "src/App.tsx": "export function App() { return null; }\n" },
  };
  const dirtyStatus = evaluateTerminalCommand(dirtyState, "git status");
  const dirtyText = dirtyStatus.lines.join("\n");
  assert.ok(dirtyText.includes("src/App.tsx"));
  assert.ok(!dirtyText.toLowerCase().includes("clean"));

  const lsRes = evaluateTerminalCommand(cleanState, "ls");
  assert.ok(lsRes.lines.join(" ").includes("README.md"));
  assert.ok(lsRes.lines.join(" ").includes("src/"));

  const clearRes = evaluateTerminalCommand(cleanState, "clear");
  assert.equal(clearRes.clear, true);
});

test("computeUnifiedDiff caps cleanly at MAX_DIFF (600 * 1024)", async () => {
  const { computeUnifiedDiff, MAX_DIFF } = await import("../src/bridge/workspaceStore.ts");
  assert.equal(MAX_DIFF, 600 * 1024);

  const hugeA = "a\n".repeat(310 * 1024);
  const hugeB = "b\n".repeat(310 * 1024);
  const diff = computeUnifiedDiff(hugeA, hugeB);
  assert.ok(Array.isArray(diff) && diff.length > 0 && diff.length <= 10);
});

test("localProvider couples files, git, terminal, github, previews and persists under ok.kripton.bridge.v1", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const { BRIDGE_STORAGE_KEY, BRIDGE_TOPICS } = await import("../src/bridge/types.ts");

  const storage = createMemoryStorage();
  const bridge = createLocalBridgeProvider({ storage, search: "?demo=1" });

  let gitNotifications = 0;
  bridge.subscribeShared("files.git", () => {
    gitNotifications += 1;
  });

  const terminalEvents = [];
  bridge.subscribe(BRIDGE_TOPICS.terminalOutput, (payload) => {
    terminalEvents.push(payload);
  });

  // Write a file via files.write -> updates files.list, files.git, and terminal git status
  await bridge.call("files.write", { path: "src/hello.ts", content: "export const hi = 1;\n" });
  const fileRead = await bridge.call("files.read", { path: "src/hello.ts" });
  assert.equal(fileRead.content, "export const hi = 1;\n");
  assert.ok(gitNotifications >= 1);

  const termDirty = await bridge.call("terminal.command", { command: "git status" });
  assert.ok(termDirty.output.includes("src/hello.ts"));
  assert.equal(terminalEvents.length, 1);

  // Stage and commit via virtual git.* RPC
  await bridge.call("git.stage", { path: "src/hello.ts" });
  const commitRes = await bridge.call("git.commit", { message: "feat: hello" });
  assert.equal(commitRes.ok, true);
  assert.equal(commitRes.commit.message, "feat: hello");

  const gitState = bridge.getShared("files.git");
  assert.equal(gitState.entries.find((e) => e.path === "src/hello.ts"), undefined);

  // Previews watch & unwatch (demo seed starts with 1 preview)
  const initialPreviews = bridge.getShared("previews");
  assert.equal(initialPreviews.length, 1);
  await bridge.call("previews.watch", { id: "dev-3000", url: "http://localhost:3000", title: "Vite Dev" });
  assert.equal(bridge.getShared("previews").length, 2);
  await bridge.call("previews.unwatch", { id: "dev-3000" });
  assert.equal(bridge.getShared("previews").length, 1);

  // GitHub review comment, resolve, and checkout coupling
  await bridge.call("github.comment", {
    number: 42,
    threadId: "thread-42-1",
    body: "Looks good now",
  });
  await bridge.call("github.resolve_thread", {
    number: 42,
    threadId: "thread-42-1",
    resolved: true,
  });
  const pr42 = (await bridge.call("github.open", { number: 42 })).pull;
  const thread1 = pr42.reviewThreads.find((t) => t.id === "thread-42-1");
  assert.equal(thread1.resolved, true);
  assert.equal(thread1.comments.at(-1).body, "Looks good now");

  await bridge.call("github.checkout", { number: 19 });
  assert.equal(bridge.getShared("files.git").branch, "perf/parallax-raf");

  // Non-demo provider loads persisted workspace from ok.kripton.bridge.v1
  const persistedBridge = createLocalBridgeProvider({ storage, search: "" });
  const persistedRead = await persistedBridge.call("files.read", { path: "src/hello.ts" });
  assert.equal(persistedRead.content, "export const hi = 1;\n");
  const persistedLog = await persistedBridge.call("git.log", {});
  assert.equal(persistedLog[0].message, "feat: hello");
  assert.equal(persistedBridge.getShared("files.git").branch, "perf/parallax-raf");
  assert.ok(storage.getItem(BRIDGE_STORAGE_KEY));
});
