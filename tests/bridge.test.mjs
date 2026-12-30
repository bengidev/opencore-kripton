import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const contracts = JSON.parse(
  fs.readFileSync(path.join(rootDir, "src/theme/tokens/contracts.json"), "utf8"),
);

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

test("local bridge persists state round-trip under ok.kripton.bridge.v1", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const { BRIDGE_STORAGE_KEY } = await import("../src/bridge/types.ts");

  assert.equal(BRIDGE_STORAGE_KEY, "ok.kripton.bridge.v1");

  const storage = createMemoryStorage();
  const bridgeA = createLocalBridgeProvider({ storage, search: "" });

  assert.deepEqual(bridgeA.getShared("sessions"), []);
  assert.equal(bridgeA.getShared("account").state, "signed_out");
  assert.equal(bridgeA.getShared("window.onboarding"), "onboarding");

  const created = await bridgeA.call("sessions.create", { title: "Bridge Roundtrip" });
  assert.ok(created?.id);
  bridgeA.setShared("kripton.appearance.dark", false);
  bridgeA.setShared("sidebar.filter", "active");

  const raw = storage.getItem("ok.kripton.bridge.v1");
  assert.ok(raw, "state must be written under ok.kripton.bridge.v1");
  const parsed = JSON.parse(raw);
  assert.equal(parsed.sessions.length, 1);

  const bridgeB = createLocalBridgeProvider({ storage, search: "" });
  const sessionsB = bridgeB.getShared("sessions");
  assert.equal(sessionsB.length, 1);
  assert.equal(sessionsB[0].title, "Bridge Roundtrip");
  assert.equal(bridgeB.getShared("kripton.appearance.dark"), false);
  assert.equal(bridgeB.getShared("sidebar.filter"), "active");
  assert.equal(bridgeB.getShared("window.onboarding"), "onboarding");
});

test("fresh launch starts onboarding, incomplete reload stays onboarding, completion persists done", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");

  const storage = createMemoryStorage();
  const firstLaunch = createLocalBridgeProvider({ storage, search: "" });
  assert.equal(firstLaunch.getShared("window.onboarding"), "onboarding");

  await firstLaunch.call("sessions.create", { title: "Incomplete Onboarding" });
  const reloadedIncomplete = createLocalBridgeProvider({ storage, search: "" });
  assert.equal(reloadedIncomplete.getShared("window.onboarding"), "onboarding");

  reloadedIncomplete.setShared("window.onboarding", "done");
  const reloadedComplete = createLocalBridgeProvider({ storage, search: "" });
  assert.equal(reloadedComplete.getShared("window.onboarding"), "done");
});

test("account.onboarded and app.open_main persist onboarding completion", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");

  const onboardedStorage = createMemoryStorage();
  const onboardedBridge = createLocalBridgeProvider({ storage: onboardedStorage, search: "" });
  assert.equal(onboardedBridge.getShared("window.onboarding"), "onboarding");
  await onboardedBridge.call("account.onboarded");
  assert.equal(onboardedBridge.getShared("window.onboarding"), "done");
  assert.equal(
    createLocalBridgeProvider({ storage: onboardedStorage, search: "" }).getShared("window.onboarding"),
    "done",
  );

  const openMainStorage = createMemoryStorage();
  const openMainBridge = createLocalBridgeProvider({ storage: openMainStorage, search: "" });
  await openMainBridge.call("app.open_main");
  assert.equal(openMainBridge.getShared("window.onboarding"), "done");
  assert.equal(
    createLocalBridgeProvider({ storage: openMainStorage, search: "" }).getShared("window.onboarding"),
    "done",
  );
});

test("fresh launch with no storage still starts onboarding", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");

  for (const storage of [undefined, createMemoryStorage()]) {
    const bridge = createLocalBridgeProvider({ storage, search: "" });
    assert.equal(bridge.getShared("window.onboarding"), "onboarding");
  }
});

test("?onboarding=1 forces the flow over saved done state and clears on completion", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");

  const storage = createMemoryStorage();
  const completed = createLocalBridgeProvider({ storage, search: "" });
  await completed.call("account.onboarded");
  assert.equal(completed.getShared("window.onboarding"), "done");

  const forced = createLocalBridgeProvider({
    storage,
    search: "?onboarding=1&step=providers&theme=dark",
  });
  assert.equal(forced.getShared("window.onboarding"), "onboarding");

  await forced.call("account.onboarded");
  const reloadedAfterCleanUrl = createLocalBridgeProvider({
    storage,
    search: "?theme=dark",
  });
  assert.equal(reloadedAfterCleanUrl.getShared("window.onboarding"), "done");
});

test("app.onboard reopens onboarding from a completed workspace", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");

  const storage = createMemoryStorage();
  const bridge = createLocalBridgeProvider({ storage, search: "" });
  await bridge.call("account.onboarded");
  assert.equal(bridge.getShared("window.onboarding"), "done");

  await bridge.call("app.onboard");
  assert.equal(bridge.getShared("window.onboarding"), "onboarding");
  assert.equal(
    createLocalBridgeProvider({ storage, search: "" }).getShared("window.onboarding"),
    "onboarding",
  );
});

test("corrupt localStorage JSON recovers cleanly to fresh empty state", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");

  for (const corrupt of ["{not-valid-json", "null", "42", '"hello"', "[]"]) {
    const storage = createMemoryStorage({ "ok.kripton.bridge.v1": corrupt });
    const bridge = createLocalBridgeProvider({ storage, search: "" });
    assert.deepEqual(bridge.getShared("sessions"), []);
    assert.equal(bridge.getShared("account").state, "signed_out");
  }
});

test("?demo=1 loads seedData and ?onboarding=1 sets window.onboarding", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");

  const demoBridge = createLocalBridgeProvider({
    storage: createMemoryStorage(),
    search: "?demo=1",
  });
  assert.equal(demoBridge.getShared("window.onboarding"), "done");
  const demoSessions = demoBridge.getShared("sessions");
  assert.ok(Array.isArray(demoSessions) && demoSessions.length > 0, "demo mode should load sessions");
  const demoFiles = await demoBridge.call("files.list", {});
  assert.ok(Array.isArray(demoFiles) && demoFiles.length > 0, "demo mode should load files");
  const demoPulls = await demoBridge.call("github.load", {});
  assert.ok(demoPulls && Array.isArray(demoPulls.pulls) && demoPulls.pulls.length > 0, "demo mode should load PRs");

  const onboardingBridge = createLocalBridgeProvider({
    storage: createMemoryStorage(),
    search: "?onboarding=1",
  });
  assert.equal(onboardingBridge.getShared("window.onboarding"), "onboarding");
  assert.deepEqual(onboardingBridge.getShared("sessions"), []);

  const demoOnboardingBridge = createLocalBridgeProvider({
    storage: createMemoryStorage(),
    search: "?demo=1&onboarding=1",
  });
  assert.equal(demoOnboardingBridge.getShared("window.onboarding"), "onboarding");
  const demoOnboardingSessions = demoOnboardingBridge.getShared("sessions");
  assert.ok(
    Array.isArray(demoOnboardingSessions) && demoOnboardingSessions.length > 0,
    "forced onboarding must preserve the demo workspace",
  );
});

test("subscribe receives streamed tokens from chat.send and stops after unsubscribe", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const { BRIDGE_TOPICS } = await import("../src/bridge/types.ts");

  const bridge = createLocalBridgeProvider({
    storage: createMemoryStorage(),
    search: "",
  });

  const receivedAll = [];
  const receivedUntilUnsub = [];
  let unsub = () => {};

  bridge.subscribe(BRIDGE_TOPICS.chatToken, (payload) => {
    receivedAll.push(payload);
  });

  unsub = bridge.subscribe(BRIDGE_TOPICS.chatToken, (payload) => {
    receivedUntilUnsub.push(payload);
    if (receivedUntilUnsub.length === 2) {
      unsub();
    }
  });

  const sendResult = await bridge.call("chat.send", { text: "Hello Kripton" });
  assert.ok(sendResult?.sessionId);
  assert.ok(sendResult?.messageId);

  await new Promise((resolve) => setTimeout(resolve, 250));

  assert.ok(receivedAll.length >= 3, `expected >=3 streamed tokens, got ${receivedAll.length}`);
  assert.equal(receivedAll.at(-1).done, true, "final token event should have done: true");
  assert.equal(receivedUntilUnsub.length, 2, "unsubscribed listener must stop receiving tokens");
});

test("subscribeShared notifies listeners and stops after unsubscribe", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");

  const bridge = createLocalBridgeProvider({
    storage: createMemoryStorage(),
    search: "",
  });

  let calls = 0;
  const unsub = bridge.subscribeShared("kripton.route", () => {
    calls += 1;
  });

  bridge.setShared("kripton.route", "pulls");
  bridge.setShared("kripton.route", "chat");
  assert.equal(calls, 2);

  unsub();
  bridge.setShared("kripton.route", "settings");
  assert.equal(calls, 2);
});

test("all RPC namespaces and methods in contracts.json resolve without throwing", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");

  const bridge = createLocalBridgeProvider({
    storage: createMemoryStorage(),
    search: "?demo=1",
  });

  const namespaces = Object.entries(contracts.rpcNamespaces);
  assert.ok(namespaces.length >= 31, "contracts.json should cover at least 31 namespaces");

  for (const [namespace, methods] of namespaces) {
    for (const method of methods) {
      const fullName = `${namespace}.${method}`;
      // Should resolve cleanly without throwing
      await bridge.call(fullName, {});
    }
  }

  // Cancel the simulated stream started by chat.send during the loop above.
  await bridge.call("chat.interrupt", {});

  // callSync and invoke work cleanly
  const syncMe = bridge.callSync("account.me", {});
  assert.equal(syncMe.state, "signed_out");
  assert.doesNotThrow(() => bridge.invoke("haptic.step", { kind: "soft" }));

  // Verify all sharedKeys are defined in contracts and readable without throwing
  for (const key of contracts.sharedKeys) {
    assert.doesNotThrow(() => bridge.getShared(key));
  }

  // Truly unknown namespace throws clearly
  await assert.rejects(() => bridge.call("unknown_ns.noop", {}), /unknown rpc namespace/i);
});

test("chat.interrupt clears streaming flag, persists chat.messages, and emits chat.done", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const { BRIDGE_STORAGE_KEY, BRIDGE_TOPICS } = await import("../src/bridge/types.ts");

  const storage = createMemoryStorage();
  const bridge = createLocalBridgeProvider({ storage, search: "" });

  const doneEvents = [];
  const tokenEvents = [];
  bridge.subscribe(BRIDGE_TOPICS.chatDone, (payload) => doneEvents.push(payload));
  bridge.subscribe(BRIDGE_TOPICS.chatToken, (payload) => tokenEvents.push(payload));

  const sent = await bridge.call("chat.send", { text: "Interrupt me" });
  const before = bridge.getShared("chat.messages")[sent.sessionId];
  const assistantBefore = before.find((m) => m.id === sent.messageId);
  assert.equal(assistantBefore.streaming, true);

  await bridge.call("chat.interrupt", { sessionId: sent.sessionId });

  const after = bridge.getShared("chat.messages")[sent.sessionId];
  const assistantAfter = after.find((m) => m.id === sent.messageId);
  assert.equal(assistantAfter.streaming, false, "interrupt must clear streaming flag");
  assert.equal(doneEvents.length, 1, "interrupt must emit chat.done");
  assert.equal(doneEvents[0].sessionId, sent.sessionId);
  assert.equal(doneEvents[0].messageId, sent.messageId);
  assert.equal(doneEvents[0].done, true);

  const persisted = JSON.parse(storage.getItem(BRIDGE_STORAGE_KEY));
  const persistedMsg = persisted.messages[sent.sessionId].find((m) => m.id === sent.messageId);
  assert.equal(persistedMsg.streaming, false, "cleared streaming flag must be persisted");

  await new Promise((resolve) => setTimeout(resolve, 180));
  assert.equal(tokenEvents.length, 0, "interrupted stream must not emit further tokens");
});

test("sessions.delete cancels stream, removes orphaned messages, and clears active session pointers", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const { BRIDGE_STORAGE_KEY, BRIDGE_TOPICS } = await import("../src/bridge/types.ts");

  const storage = createMemoryStorage();
  const bridge = createLocalBridgeProvider({ storage, search: "" });

  const tokenEvents = [];
  bridge.subscribe(BRIDGE_TOPICS.chatToken, (payload) => tokenEvents.push(payload));

  const sent = await bridge.call("chat.send", { text: "Delete while streaming" });
  assert.equal(bridge.getShared("kripton.session"), sent.sessionId);
  assert.equal(bridge.getShared("chat.session"), sent.sessionId);
  assert.ok(bridge.getShared("chat.messages")[sent.sessionId]);

  await bridge.call("sessions.delete", { id: sent.sessionId });

  assert.equal(bridge.getShared("sessions").length, 0);
  assert.equal(bridge.getShared("kripton.session"), null);
  assert.equal(bridge.getShared("chat.session"), null);
  assert.equal(bridge.getShared("chat.messages")[sent.sessionId], undefined);

  const persisted = JSON.parse(storage.getItem(BRIDGE_STORAGE_KEY));
  assert.equal(persisted.messages[sent.sessionId], undefined);

  await new Promise((resolve) => setTimeout(resolve, 180));
  assert.equal(tokenEvents.length, 0, "deleted streaming session must not emit further tokens");
});

test("loadPersistedState mirrors top-level plugins, agents, mcpServers, and messages into shared and sanitizes builtin theme cssVars", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const { BRIDGE_STORAGE_KEY } = await import("../src/bridge/types.ts");

  const persisted = {
    version: 1,
    account: {
      state: "signed_out",
      name: "Local",
      email: null,
      username: null,
      title: null,
      orgs: [],
      activeOrgId: null,
      keepChatsLocal: true,
    },
    sessions: [],
    projects: [],
    messages: {
      "s-1": [
        { id: "m-1", sessionId: "s-1", role: "user", content: "Hydrated message", createdAt: 10 },
      ],
    },
    agents: [
      { id: "agent-1", name: "Kripton Local", kind: "cli", enabled: true, status: "ready", models: ["sonnet"] },
    ],
    mcpServers: [
      { id: "mcp-1", name: "Linear", transport: "stdio", command: "linear-mcp", enabled: true, status: "connected" },
    ],
    plugins: [
      { id: "plug-1", name: "Demo Plugin", version: "1.0.0", description: "d", builtin: false, enabled: true, permissions: ["ui.add"], values: {} },
    ],
    themes: [
      {
        id: "kripton-dark",
        name: "OpenCore Kripton Dark",
        appearance: "dark",
        builtin: true,
        cssVars: {
          "--accent": "#123456",
          "--bad": "url(javascript:alert(1))",
          badKey: "#abcdef",
        },
      },
    ],
    shared: {
      "chat.messages": {},
      agents: [],
      "mcp.servers": [],
      plugins: [],
    },
  };

  const storage = createMemoryStorage({ [BRIDGE_STORAGE_KEY]: JSON.stringify(persisted) });
  const bridge = createLocalBridgeProvider({ storage, search: "" });

  assert.equal(bridge.getShared("chat.messages")["s-1"][0].content, "Hydrated message");
  assert.equal(bridge.getShared("agents")[0].id, "agent-1");
  assert.equal(bridge.getShared("mcp.servers")[0].id, "mcp-1");
  assert.equal(bridge.getShared("plugins")[0].id, "plug-1");

  const hydratedTheme = bridge.getShared("themes.library").find((t) => t.id === "kripton-dark");
  assert.deepEqual(Object.assign({}, hydratedTheme.cssVars), { "--accent": "#123456" });
});

test("plugins.setting_set rejects unknown pluginId and forbidden keys", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const bridge = createLocalBridgeProvider({ storage: createMemoryStorage(), search: "?demo=1" });

  const unknownPlugin = await bridge.call("plugins.setting_set", {
    pluginId: "does-not-exist",
    key: "scene",
    value: "aurora",
  });
  assert.equal(unknownPlugin.ok, false);

  const protoId = await bridge.call("plugins.setting_set", {
    pluginId: "__proto__",
    key: "polluted",
    value: true,
  });
  assert.equal(protoId.ok, false);

  const protoKey = await bridge.call("plugins.setting_set", {
    pluginId: "parallax-scenes",
    key: "constructor",
    value: true,
  });
  assert.equal(protoKey.ok, false);
});

test("files.move rejects missing source path without creating destination file", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const bridge = createLocalBridgeProvider({ storage: createMemoryStorage(), search: "?demo=1" });

  const res = await bridge.call("files.move", {
    from: "does-not-exist.ts",
    to: "ghost-copy.ts",
  });
  assert.equal(res.ok, false);

  const files = await bridge.call("files.list");
  assert.equal(
    files.some((node) => node.path === "ghost-copy.ts"),
    false,
    "failed files.move must not create an empty file at destination",
  );
});

test("updatePullRequestState returns ok: false for unknown PR number", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const bridge = createLocalBridgeProvider({ storage: createMemoryStorage(), search: "?demo=1" });

  for (const method of ["github.merge", "github.close", "github.reopen"]) {
    const res = await bridge.call(method, { number: 999999 });
    assert.equal(res.ok, false, `${method} must reject unknown PR number`);
  }
});

test("chat.send bumps existing session updatedAt", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const bridge = createLocalBridgeProvider({ storage: createMemoryStorage(), search: "" });

  const created = await bridge.call("sessions.create", { title: "Older Session" });
  const oldTime = 1_000_000;
  bridge.setShared(
    "sessions",
    bridge.getShared("sessions").map((s) => (s.id === created.id ? { ...s, updatedAt: oldTime } : s)),
  );

  await bridge.call("chat.send", { sessionId: created.id, text: "Bump timestamp" });
  await bridge.call("chat.interrupt", { sessionId: created.id });

  const updated = bridge.getShared("sessions").find((s) => s.id === created.id);
  assert.ok(updated.updatedAt > oldTime, `Expected updatedAt > ${oldTime}, got ${updated.updatedAt}`);
});
