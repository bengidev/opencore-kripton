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

function collectDefinedCssVars(cssText) {
  const defined = new Set();
  for (const match of cssText.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)) {
    defined.add(match[1]);
  }
  return defined;
}

test("canEnablePlugin enforces tamper guard and capability consent precedence", async () => {
  const { canEnablePlugin } = await import("../src/screens/plugins/pluginsLogic.ts");

  const base = {
    id: "sample-plugin",
    name: "Sample Plugin",
    version: "1.0.0",
    description: "Test plugin",
    builtin: false,
    enabled: false,
    permissions: ["ui.add"],
    values: {},
  };

  assert.deepEqual(canEnablePlugin(base), { ok: true });
  assert.deepEqual(canEnablePlugin({ ...base, tampered: true }), {
    ok: false,
    reason: "tampered",
  });
  assert.deepEqual(canEnablePlugin({ ...base, needsConsent: true }), {
    ok: false,
    reason: "needs_consent",
  });
  assert.deepEqual(
    canEnablePlugin({ ...base, tampered: true, needsConsent: true }),
    { ok: false, reason: "tampered" },
    "tampered must take precedence over needs_consent",
  );
});

test("filterPlugins handles tabs, substring queries, and special regex characters safely", async () => {
  const { filterPlugins } = await import("../src/screens/plugins/pluginsLogic.ts");

  const items = [
    {
      id: "git",
      name: "Git",
      version: "1.0.0",
      description: "Changes and history",
      builtin: true,
      enabled: true,
      permissions: ["commands"],
      values: {},
    },
    {
      id: "linear-sync",
      name: "Linear Sync",
      version: "0.4.2",
      description: "Link Linear issues",
      builtin: false,
      enabled: false,
      needsConsent: true,
      author: "community",
      permissions: ["network", "sessions.read"],
      values: {},
    },
  ];

  assert.equal(filterPlugins(items, "", "installed").length, 2);
  assert.deepEqual(
    filterPlugins(items, "", "yours").map((p) => p.id),
    ["linear-sync"],
  );
  assert.deepEqual(
    filterPlugins(items, "sessions.read", "installed").map((p) => p.id),
    ["linear-sync"],
  );
  assert.deepEqual(filterPlugins(items, "[abc(", "installed"), []);
});

test("describePermission and formatAuthorLabel apply brand mode copy cleanly", async () => {
  const { describePermission, formatAuthorLabel } = await import(
    "../src/screens/plugins/pluginsLogic.ts"
  );

  const uiAddKripton = describePermission("ui.add", "kripton");
  assert.match(uiAddKripton.title, /OpenCore Kripton/);

  const builtin = {
    id: "git",
    name: "Git",
    version: "1.0.0",
    description: "Git integration",
    builtin: true,
    enabled: true,
    permissions: [],
    values: {},
  };
  assert.equal(formatAuthorLabel(builtin, "kripton"), "by OpenCore Kripton");
  assert.equal(formatAuthorLabel(builtin, "kripton"), "by OpenCore Kripton");
  assert.equal(
    formatAuthorLabel({ ...builtin, builtin: false, author: "unverified" }, "kripton"),
    "Unverified",
  );
});

test("plugins.set_off refuses tampered plugins until plugins.reinstall clears tamper state", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const storage = createMemoryStorage();
  const bridge = createLocalBridgeProvider({ storage, search: "?demo=1" });

  const initialPlugins = await bridge.call("plugins.menu");
  const tampered = initialPlugins.find((p) => p.tampered === true);
  assert.ok(tampered, "demo mode must seed at least one tampered plugin");
  assert.equal(tampered.enabled, false);

  const refused = await bridge.call("plugins.set_off", {
    id: tampered.id,
    off: false,
  });
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, "tampered");

  const stillTampered = (await bridge.call("plugins.menu")).find((p) => p.id === tampered.id);
  assert.equal(stillTampered.enabled, false, "tampered plugin must remain disabled");
  assert.equal(stillTampered.tampered, true);

  // plugins.decide must also refuse allowing a tampered plugin
  const decideRefused = await bridge.call("plugins.decide", {
    id: tampered.id,
    allow: true,
  });
  assert.equal(decideRefused.ok, false);
  assert.equal(decideRefused.reason, "tampered");

  // Reinstall clears tamper flag, allowing subsequent enable
  const reinstalled = await bridge.call("plugins.reinstall", { id: tampered.id });
  assert.equal(reinstalled.ok, true);
  assert.equal(reinstalled.plugin.tampered, false);

  const enabled = await bridge.call("plugins.set_off", {
    id: tampered.id,
    off: false,
  });
  assert.equal(enabled.ok, true);
  const afterEnable = (await bridge.call("plugins.menu")).find((p) => p.id === tampered.id);
  assert.equal(afterEnable.enabled, true);
  assert.equal(afterEnable.tampered, false);
});

test("plugins.remove_tampered removes tampered plugin and refuses non-tampered plugins", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const storage = createMemoryStorage();
  const bridge = createLocalBridgeProvider({ storage, search: "?demo=1" });

  const initialPlugins = await bridge.call("plugins.menu");
  const tampered = initialPlugins.find((p) => p.tampered === true);
  assert.ok(tampered);

  const refuseBuiltin = await bridge.call("plugins.remove_tampered", { id: "git" });
  assert.equal(refuseBuiltin.ok, false);

  const removed = await bridge.call("plugins.remove_tampered", { id: tampered.id });
  assert.equal(removed.ok, true);

  const remaining = await bridge.call("plugins.menu");
  assert.equal(
    remaining.some((p) => p.id === tampered.id),
    false,
    "tampered plugin must be removed from plugins list",
  );
});

test("plugins.set_off blocks plugins needing consent until plugins.decide allows them", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const storage = createMemoryStorage();
  const bridge = createLocalBridgeProvider({ storage, search: "?demo=1" });

  const initialPlugins = await bridge.call("plugins.menu");
  const unconsented = initialPlugins.find((p) => p.needsConsent === true && !p.tampered);
  assert.ok(unconsented, "demo mode must seed at least one plugin needing consent");

  const refused = await bridge.call("plugins.set_off", {
    id: unconsented.id,
    off: false,
  });
  assert.equal(refused.ok, false);
  assert.equal(refused.reason, "needs_consent");

  // Denying keeps disabled
  const denied = await bridge.call("plugins.decide", {
    id: unconsented.id,
    allow: false,
  });
  assert.equal(denied.ok, true);
  assert.equal(denied.plugin.enabled, false);

  // Allowing clears needsConsent and enables plugin
  const allowed = await bridge.call("plugins.decide", {
    id: unconsented.id,
    allow: true,
  });
  assert.equal(allowed.ok, true);
  assert.equal(allowed.plugin.enabled, true);
  assert.equal(allowed.plugin.needsConsent, false);
});

test("plugins.reinstall preserves needsConsent when consent or pendingPermissions remain", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const storage = createMemoryStorage();
  const bridge = createLocalBridgeProvider({ storage, search: "?demo=1" });

  // Unconsented demo plugin (linear-sync) must stay gated after reinstall
  const unconsented = (await bridge.call("plugins.menu")).find(
    (p) => p.needsConsent === true && !p.tampered,
  );
  assert.ok(unconsented);

  const afterReinstall = await bridge.call("plugins.reinstall", { id: unconsented.id });
  assert.equal(afterReinstall.ok, true);
  assert.equal(afterReinstall.plugin.needsConsent, true);
  assert.equal(afterReinstall.plugin.enabled, false);

  const blocked = await bridge.call("plugins.set_off", { id: unconsented.id, off: false });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, "needs_consent");

  // Tampered plugin with pendingPermissions also retains needsConsent after reinstall
  const all = bridge.getShared("plugins");
  bridge.setShared(
    "plugins",
    all.map((p) =>
      p.id === "snippet-vault" ? { ...p, pendingPermissions: ["network"] } : p,
    ),
  );
  const reinstalledPending = await bridge.call("plugins.reinstall", { id: "snippet-vault" });
  assert.equal(reinstalledPending.ok, true);
  assert.equal(reinstalledPending.plugin.tampered, false);
  assert.equal(reinstalledPending.plugin.needsConsent, true);

  const blockedPending = await bridge.call("plugins.set_off", {
    id: "snippet-vault",
    off: false,
  });
  assert.equal(blockedPending.ok, false);
  assert.equal(blockedPending.reason, "needs_consent");
});

test("plugins.sign rejects builtin and tampered plugins and preserves needsConsent", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const storage = createMemoryStorage();
  const bridge = createLocalBridgeProvider({ storage, search: "?demo=1" });

  const builtinRes = await bridge.call("plugins.sign", { id: "git" });
  assert.equal(builtinRes.ok, false);

  const tamperedBefore = (await bridge.call("plugins.menu")).find((p) => p.tampered === true);
  assert.ok(tamperedBefore);
  const tamperedRes = await bridge.call("plugins.sign", { id: tamperedBefore.id });
  assert.equal(tamperedRes.ok, false);
  assert.equal(tamperedRes.reason, "tampered");

  const tamperedAfter = (await bridge.call("plugins.menu")).find((p) => p.id === tamperedBefore.id);
  assert.equal(tamperedAfter.tampered, true, "tampered flag must not be cleared by sign");
  assert.equal(tamperedAfter.author, tamperedBefore.author);

  // Signing an unconsented third-party plugin sets author="you" but keeps needsConsent=true
  const unconsented = (await bridge.call("plugins.menu")).find(
    (p) => p.needsConsent === true && !p.tampered,
  );
  assert.ok(unconsented);
  const signedUnconsented = await bridge.call("plugins.sign", { id: unconsented.id });
  assert.equal(signedUnconsented.ok, true);
  assert.equal(signedUnconsented.plugin.author, "you");
  assert.equal(signedUnconsented.plugin.needsConsent, true);
});

test("src/bridge/localProvider.ts does not import from src/screens/plugins/", () => {
  const localProviderSrc = fs.readFileSync(
    path.join(rootDir, "src/bridge/localProvider.ts"),
    "utf8",
  );
  assert.doesNotMatch(localProviderSrc, /screens\/plugins/);
});

test("parallax-scenes setting_set persists scene/parallax/enabled into plugins.settings and plugin values", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const { readWallpaperState } = await import("../src/screens/plugins/pluginsLogic.ts");
  const storage = createMemoryStorage();
  const bridgeA = createLocalBridgeProvider({ storage, search: "" });

  await bridgeA.call("plugins.setting_set", {
    pluginId: "parallax-scenes",
    key: "scene",
    value: "aurora",
  });
  await bridgeA.call("plugins.setting_set", {
    pluginId: "parallax-scenes",
    key: "parallax",
    value: "deep",
  });
  await bridgeA.call("plugins.setting_set", {
    pluginId: "parallax-scenes",
    key: "enabled",
    value: true,
  });

  const wpA = readWallpaperState(bridgeA.getShared("plugins.settings"));
  assert.deepEqual(wpA, { enabled: true, scene: "aurora", depth: "deep" });

  // Verify persistence across reload
  const bridgeB = createLocalBridgeProvider({ storage, search: "" });
  const wpB = readWallpaperState(bridgeB.getShared("plugins.settings"));
  assert.deepEqual(wpB, { enabled: true, scene: "aurora", depth: "deep" });

  const parallaxRecord = (await bridgeB.call("plugins.menu")).find(
    (p) => p.id === "parallax-scenes",
  );
  assert.equal(parallaxRecord.values.scene, "aurora");
  assert.equal(parallaxRecord.values.parallax, "deep");
  assert.equal(parallaxRecord.values.enabled, true);
});

test("plugins.css uses only defined OpenCore Kripton CSS tokens, zero hex colors, and honors prefers-reduced-motion", () => {
  const cssPath = path.join(rootDir, "src/screens/plugins/plugins.css");
  assert.equal(fs.existsSync(cssPath), true, "src/screens/plugins/plugins.css must exist");

  const tokensCss = fs.readFileSync(
    path.join(rootDir, "src/theme/generated/tokens.css"),
    "utf8",
  );
  const pluginsCss = fs.readFileSync(cssPath, "utf8");

  const definedVars = new Set([
    ...collectDefinedCssVars(tokensCss),
    ...collectDefinedCssVars(pluginsCss),
  ]);

  assert.equal(
    /#[0-9a-fA-F]{3,8}\b/.test(pluginsCss),
    false,
    "plugins.css must contain zero raw hex colors",
  );

  for (const match of pluginsCss.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)/g)) {
    const token = match[1];
    assert.equal(
      definedVars.has(token),
      true,
      `plugins.css references undefined CSS variable ${token}`,
    );
  }

  assert.match(pluginsCss, /prefers-reduced-motion:\s*reduce/);
});

test("all UI icon names referenced in src/screens/plugins/* exist in public/kripton-assets/icons/ui", () => {
  const pluginsDir = path.join(rootDir, "src/screens/plugins");
  const uiIconsDir = path.join(rootDir, "public/kripton-assets/icons/ui");
  const available = new Set(
    fs
      .readdirSync(uiIconsDir)
      .filter((name) => name.endsWith(".svg"))
      .map((name) => name.replace(/\.svg$/, "")),
  );

  const files = fs
    .readdirSync(pluginsDir)
    .filter((f) => f.endsWith(".ts") || f.endsWith(".tsx"));
  const iconLiterals = new Set();

  for (const file of files) {
    const content = fs.readFileSync(path.join(pluginsDir, file), "utf8");
    for (const m of content.matchAll(/\bicon\s*=\s*"([^"]+)"/g)) {
      iconLiterals.add(m[1]);
    }
    for (const m of content.matchAll(/\biconName\s*=\s*"([^"]+)"/g)) {
      iconLiterals.add(m[1]);
    }
    for (const m of content.matchAll(/return\s+"(git-branch|pull-request|gallery|danger-triangle|plug-circle|shield-check)"/g)) {
      iconLiterals.add(m[1]);
    }
  }

  assert.ok(iconLiterals.size > 0, "Expected UI icon references in src/screens/plugins");
  for (const name of iconLiterals) {
    assert.equal(available.has(name), true, `Missing UI icon: ${name}.svg`);
  }
});
