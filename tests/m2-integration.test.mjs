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

test("M2 e2e coupling: files.write -> git changes -> git.stage & git.commit -> terminal git status clean", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const { BRIDGE_STORAGE_KEY, BRIDGE_TOPICS } = await import("../src/bridge/types.ts");

  const storage = createMemoryStorage();
  const bridge = createLocalBridgeProvider({ storage, search: "?demo=1" });

  // Capture initial commit count and verify demo seed starts with staged brand.ts + unstaged App.tsx
  const initialStatus = await bridge.call("git.status");
  const initialCommits = await bridge.call("git.log");
  assert.equal(initialStatus.commits.length, initialCommits.length);
  const initialCommitCount = initialCommits.length;
  assert.ok(initialCommitCount >= 1, "demo seed should include initial commits");

  const sharedGitUpdates = [];
  const unsubscribeGit = bridge.subscribeShared("files.git", () => {
    sharedGitUpdates.push(bridge.getShared("files.git"));
  });

  const terminalEvents = [];
  const unsubscribeTerm = bridge.subscribe(BRIDGE_TOPICS.terminalOutput, (payload) => {
    terminalEvents.push(payload);
  });

  try {
    // 1. Edit an existing file via files.write
    const editedPath = "src/App.tsx";
    const updatedSource =
      'import React from "react";\nexport function App() {\n  return <main className="app-shell">M2 Verified</main>;\n}\n';
    await bridge.call("files.write", { path: editedPath, content: updatedSource });

    const readBack = await bridge.call("files.read", { path: editedPath });
    assert.equal(readBack.content, updatedSource);

    // 2. Verify git changes includes the edited file (both RPC and shared state)
    const dirtyStatus = await bridge.call("git.status");
    const dirtyEntry = dirtyStatus.entries.find((entry) => entry.path === editedPath);
    assert.ok(dirtyEntry, "git.status entries should include the edited file");
    assert.equal(dirtyEntry.staged, false);
    assert.ok(sharedGitUpdates.length >= 1, "files.git subscriber should receive updates");

    const diffRes = await bridge.call("git.diff", { path: editedPath });
    assert.ok(
      diffRes.lines.some((line) => line.kind === "add" && line.text.includes("M2 Verified")),
      "git.diff should reflect the updated file line",
    );

    // 3. Stage the edited file and commit all staged changes (demo seed brand.ts + edited App.tsx)
    await bridge.call("git.stage", { path: editedPath });
    const stagedStatus = await bridge.call("git.status");
    assert.equal(
      stagedStatus.entries.find((entry) => entry.path === editedPath)?.staged,
      true,
      "edited file should be staged before commit",
    );

    const commitRes = await bridge.call("git.commit", {
      message: "test(m2): verify cross-pane coupling",
    });
    assert.equal(commitRes.ok, true);
    assert.equal(commitRes.commit.message, "test(m2): verify cross-pane coupling");

    // 4. Verify terminal `git status` reports a clean working tree and commits length incremented by 1
    const cleanStatus = await bridge.call("git.status");
    assert.equal(cleanStatus.entries.length, 0, "git.status should have zero pending entries");

    const afterCommits = await bridge.call("git.log");
    assert.equal(afterCommits.length, initialCommitCount + 1);
    assert.equal(afterCommits[0].hash, commitRes.commit.hash);

    const termRes = await bridge.call("terminal.command", { command: "git status" });
    assert.match(termRes.output, /working tree clean/i);
    assert.equal(terminalEvents.length, 1);

    // 5. Verify a brand-new untracked file flows through the exact same loop and persists
    const newPath = "src/m2-coupled.ts";
    await bridge.call("files.write", { path: newPath, content: "export const m2 = true;\n" });

    const untrackedTerm = await bridge.call("terminal.command", { command: "git status" });
    assert.ok(untrackedTerm.output.includes(newPath));

    await bridge.call("git.stage", { path: newPath });
    const secondCommit = await bridge.call("git.commit", {
      message: "feat(m2): add coupled probe file",
    });
    assert.equal(secondCommit.ok, true);

    const finalTerm = await bridge.call("terminal.command", { command: "git status" });
    assert.match(finalTerm.output, /working tree clean/i);

    const finalCommits = await bridge.call("git.log");
    assert.equal(finalCommits.length, initialCommitCount + 2);
    assert.ok(storage.getItem(BRIDGE_STORAGE_KEY), "workspace changes should persist");

    // Confirm a fresh non-demo bridge reloads the committed workspace cleanly
    const reloaded = createLocalBridgeProvider({ storage, search: "" });
    const reloadedCommits = await reloaded.call("git.log");
    assert.equal(reloadedCommits.length, initialCommitCount + 2);
    const reloadedStatus = await reloaded.call("terminal.command", { command: "git status" });
    assert.match(reloadedStatus.output, /working tree clean/i);
  } finally {
    unsubscribeGit();
    unsubscribeTerm();
  }
});
