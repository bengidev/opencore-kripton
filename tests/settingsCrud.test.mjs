import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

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

function withNoFetch(fn) {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;
  globalThis.fetch = (...args) => {
    fetchCalls += 1;
    throw new Error(`Unexpected external fetch call: ${String(args[0])}`);
  };
  return Promise.resolve()
    .then(fn)
    .then((result) => {
      assert.equal(fetchCalls, 0, "expected zero fetch calls");
      return result;
    })
    .finally(() => {
      globalThis.fetch = originalFetch;
    });
}

test("projects.delete clears active kripton.project and dangling session references (string or object param)", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const storage = createMemoryStorage();
  const bridgeA = createLocalBridgeProvider({ storage, search: "" });

  const proj = await bridgeA.call("projects.create", {
    name: "Alpha",
    path: "/tmp/alpha",
    branch: "main",
  });
  assert.equal(bridgeA.getShared("kripton.project"), proj.id);

  const sess = await bridgeA.call("sessions.create", {
    title: "Session in Alpha",
    projectId: proj.id,
  });
  assert.equal(sess.projectId, proj.id);

  // Delete using bare string ID as specified in task brief
  await bridgeA.call("projects.delete", proj.id);

  assert.equal(
    bridgeA.getShared("kripton.project"),
    null,
    "deleting active project must reset kripton.project to null",
  );
  assert.deepEqual(await bridgeA.call("projects.folders"), []);
  const sessionsAfter = bridgeA.getShared("sessions");
  assert.equal(
    sessionsAfter[0].projectId,
    null,
    "deleting project must clear dangling projectId on sessions",
  );

  // Verify persistence across fresh provider sharing the same Storage
  const bridgeB = createLocalBridgeProvider({ storage, search: "" });
  assert.equal(bridgeB.getShared("kripton.project"), null);
  assert.deepEqual(await bridgeB.call("projects.folders"), []);
  assert.deepEqual(bridgeB.getShared("projects"), []);

  // Also works with { id } param shape
  const proj2 = await bridgeB.call("projects.create", { name: "Beta", path: "/tmp/beta" });
  assert.equal(bridgeB.getShared("kripton.project"), proj2.id);
  await bridgeB.call("projects.delete", { id: proj2.id });
  assert.equal(bridgeB.getShared("kripton.project"), null);
});

test("MCP server upsert, toggle, local auth, and delete persist across fresh provider with zero fetch", async () => {
  await withNoFetch(async () => {
    const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
    const storage = createMemoryStorage();
    const bridgeA = createLocalBridgeProvider({ storage, search: "" });

    const created = await bridgeA.call("mcp.upsert", {
      name: "Linear",
      transport: "http",
      url: "https://mcp.linear.app/sse",
      description: "Issues and cycles",
      icon: "linear",
      enabled: true,
      oauthRequired: true,
    });
    assert.ok(created.id);
    assert.equal(created.transport, "http");
    assert.equal(created.url, "https://mcp.linear.app/sse");

    // Edit name without losing URL/transport/icon
    const updated = await bridgeA.call("mcp.upsert", {
      id: created.id,
      name: "Linear Work",
    });
    assert.equal(updated.name, "Linear Work");
    assert.equal(updated.url, "https://mcp.linear.app/sse");
    assert.equal(updated.transport, "http");
    assert.equal(updated.icon, "linear");

    // Toggle off
    await bridgeA.call("mcp.set_enabled", { id: created.id, enabled: false });

    // Local auth stub (zero fetch)
    await bridgeA.call("mcp.start_auth", { id: created.id, accountLabel: "work" });

    // Rehydrate with fresh provider sharing same Storage
    const bridgeB = createLocalBridgeProvider({ storage, search: "" });
    const listB = await bridgeB.call("mcp.refresh");
    assert.equal(listB.length, 1);
    assert.equal(listB[0].name, "Linear Work");
    assert.equal(listB[0].enabled, false);
    assert.equal(listB[0].status, "connected");
    assert.equal(listB[0].url, "https://mcp.linear.app/sse");

    // Clearing accountLabel on a connected server (WITHOUT disconnecting auth first) clears mcp.auth[id].accountLabel too
    assert.equal(bridgeB.getShared("mcp.auth")[created.id].accountLabel, "work");
    await bridgeB.call("mcp.upsert", {
      id: created.id,
      accountLabel: "",
    });
    const bridgeAfterClear = createLocalBridgeProvider({ storage, search: "" });
    assert.equal((await bridgeAfterClear.call("mcp.refresh"))[0].status, "connected");
    assert.equal((await bridgeAfterClear.call("mcp.refresh"))[0].accountLabel, undefined);
    assert.equal(
      bridgeAfterClear.getShared("mcp.auth")[created.id].accountLabel,
      undefined,
      "clearing accountLabel on a connected server must clear mcp.auth[id].accountLabel",
    );

    // Updating accountLabel while connected syncs mcp.auth[id].accountLabel
    await bridgeAfterClear.call("mcp.upsert", {
      id: created.id,
      accountLabel: "personal",
    });
    assert.equal(bridgeAfterClear.getShared("mcp.auth")[created.id].accountLabel, "personal");

    // Disconnect auth
    await bridgeAfterClear.call("mcp.disconnect_auth", { id: created.id });
    const listAfterDisconnect = await bridgeAfterClear.call("mcp.refresh");
    assert.equal(listAfterDisconnect[0].status, "auth_required");

    // Clearing optional metadata and switching HTTP -> stdio clears stale url/description/accountLabel
    await bridgeAfterClear.call("mcp.upsert", {
      id: created.id,
      name: "Linear Local",
      transport: "stdio",
      url: "",
      command: "npx",
      args: ["-y", "linear-mcp"],
      description: "",
      accountLabel: "",
    });
    const bridgeB2 = createLocalBridgeProvider({ storage, search: "" });
    const switched = (await bridgeB2.call("mcp.refresh"))[0];
    assert.equal(switched.transport, "stdio");
    assert.equal(switched.url, undefined, "switching HTTP->stdio must clear stale url");
    assert.equal(switched.description, undefined, "explicit empty description must clear field");
    assert.equal(switched.accountLabel, undefined, "explicit empty accountLabel must clear field");
    assert.equal(switched.command, "npx");

    // Delete server
    await bridgeB2.call("mcp.delete", { id: created.id });
    const bridgeC = createLocalBridgeProvider({ storage, search: "" });
    assert.deepEqual(await bridgeC.call("mcp.refresh"), []);
    assert.equal(bridgeC.getShared("mcp.auth")[created.id], undefined);
  });
});

test("account.claim_username enforces the same validation rules as account.check_username", async () => {
  await withNoFetch(async () => {
    const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
    const storage = createMemoryStorage();
    const bridge = createLocalBridgeProvider({ storage, search: "" });

    await bridge.call("account.sign_in", {
      name: "Dev User",
      email: "dev@example.com",
      username: "valid_user",
    });

    for (const invalid of ["", "ab", "bad space", "bad!handle", "a".repeat(25)]) {
      const check = await bridge.call("account.check_username", { username: invalid });
      assert.equal(check.ok, false);
      const claim = await bridge.call("account.claim_username", { username: invalid });
      assert.equal(claim.ok, false, `expected claim_username to reject '${invalid}'`);
      assert.ok(claim.error);
      assert.equal(bridge.getShared("account").username, "valid_user");
    }

    const accepted = await bridge.call("account.claim_username", { username: "  New_Handle-9 " });
    assert.equal(accepted.ok, true);
    assert.equal(accepted.username, "new_handle-9");
    assert.equal(bridge.getShared("account").username, "new_handle-9");
  });
});

test("providers, devices, members, and signing_keys CRUD persist locally with zero fetch", async () => {
  await withNoFetch(async () => {
    const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
    const storage = createMemoryStorage();
    const bridgeA = createLocalBridgeProvider({ storage, search: "" });

    // Agents / Providers
    const installed = await bridgeA.call("agents.install", {
      id: "kripton-cli",
      name: "Kripton CLI",
      version: "0.9.0",
      models: ["kripton-2.5-pro"],
    });
    assert.equal(installed.id, "kripton-cli");
    await bridgeA.call("agents.set_key", { id: "kripton-cli", key: "sk-local-demo-key" });
    await bridgeA.call("agents.set_enabled", { id: "kripton-cli", enabled: false });
    await bridgeA.call("agents.sign_in", { id: "kripton-cli" });

    // Devices
    const dev = await bridgeA.call("devices.add", {
      name: "Studio Mac",
      kind: "remote",
      os: "macos",
    });
    bridgeA.setShared("kripton.device", dev.id);
    await bridgeA.call("sessions.rename_device", { id: dev.id, name: "Studio Mac M4" });
    const refusedLocal = await bridgeA.call("devices.remove", { id: "local" });
    assert.equal(refusedLocal.ok, false);

    // Members & invitations
    const invite = await bridgeA.call("members.invite", {
      email: "maya@example.com",
      role: "member",
    });
    assert.equal(invite.email, "maya@example.com");
    await bridgeA.call("members.set_role", { id: "nonexistent", role: "admin" });

    // Signing keys
    const key = await bridgeA.call("signing_keys.create", { name: "Laptop Key" });
    assert.ok(key.fingerprint.startsWith("SHA256:"));
    await bridgeA.call("account.revoke_key", { id: key.id });

    // Rehydrate
    const bridgeB = createLocalBridgeProvider({ storage, search: "" });
    const agentsB = await bridgeB.call("agents.load");
    assert.equal(agentsB.length, 1);
    assert.equal(agentsB[0].hasKey, true);
    assert.equal(agentsB[0].enabled, false);
    assert.equal(agentsB[0].signedIn, true);

    const devicesB = await bridgeB.call("devices.list");
    assert.equal(devicesB.find((d) => d.id === dev.id)?.name, "Studio Mac M4");
    await bridgeB.call("devices.remove", { id: dev.id });
    assert.equal(bridgeB.getShared("kripton.device"), "local");

    const invitesB = await bridgeB.call("account.invitations");
    assert.equal(invitesB.length, 1);
    await bridgeB.call("members.revoke_invite", { id: invite.id });
    assert.equal((await bridgeB.call("account.invitations")).length, 0);

    const keysB = await bridgeB.call("account.signing_keys");
    assert.equal(keysB.length, 1);
    assert.equal(keysB[0].revoked, true);

    await bridgeB.call("agents.remove", { id: "kripton-cli" });
    assert.equal((await bridgeB.call("agents.load")).length, 0);
  });
});

test("billing.checkout and cloud.* update local state without any fetch call and persist", async () => {
  await withNoFetch(async () => {
    const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
    const storage = createMemoryStorage();
    const bridgeA = createLocalBridgeProvider({ storage, search: "" });

    const before = await bridgeA.call("billing.status");
    assert.equal(before.plan, "local");

    const upgraded = await bridgeA.call("billing.checkout", { plan: "pro" });
    assert.equal(upgraded.plan, "pro");
    assert.equal(upgraded.status, "active");
    assert.equal(upgraded.planCreditsTotal, 1000);
    assert.equal(upgraded.planCredits, 1000);

    const toppedUp = await bridgeA.call("billing.checkout", { addCredits: 250 });
    assert.equal(toppedUp.extraCredits, 250);

    const canceled = await bridgeA.call("billing.portal", { action: "cancel" });
    assert.equal(canceled.ok, true);
    assert.equal(canceled.billing.cancelAtPeriodEnd, true);

    await bridgeA.call("cloud.set_machine", { machineSize: "medium" });
    await bridgeA.call("cloud.set_reach", { reach: "org" });

    const bridgeB = createLocalBridgeProvider({ storage, search: "" });
    const billingB = await bridgeB.call("billing.status");
    assert.equal(billingB.plan, "pro");
    assert.equal(billingB.extraCredits, 250);
    assert.equal(billingB.cancelAtPeriodEnd, true);

    const cloudB = await bridgeB.call("cloud.status");
    assert.equal(cloudB.machineSize, "medium");
    assert.equal(cloudB.reach, "org");
  });
});

test("settings sections directory contains zero fetch() calls", () => {
  const sectionsDir = path.join(rootDir, "src/screens/settings");
  const stack = [sectionsDir];
  while (stack.length > 0) {
    const dir = stack.pop();
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
        const text = fs.readFileSync(full, "utf8");
        assert.equal(
          /\bfetch\s*\(/.test(text),
          false,
          `Unexpected fetch() call inside ${path.relative(rootDir, full)}`,
        );
      }
    }
  }
});
