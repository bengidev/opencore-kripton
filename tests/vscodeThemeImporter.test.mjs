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

test("parseVscodeThemeJson maps valid VS Code colors and tokenColors to CSS vars", async () => {
  const { parseVscodeThemeJson } = await import(
    "../src/screens/themes/vscodeThemeImporter.ts"
  );

  const raw = JSON.stringify({
    name: "Nordic Slate",
    type: "dark",
    colors: {
      "editor.background": "#1e222a",
      "editor.foreground": "#d8dee9",
      "sideBar.background": "#181b21",
      "editor.selectionBackground": "#3b4252aa",
      "textLink.foreground": "#88c0d0",
    },
    tokenColors: [
      { scope: "comment", settings: { foreground: "#616e88", fontStyle: "italic" } },
      { scope: ["keyword", "storage.type"], settings: { foreground: "#81a1c1" } },
      { scope: "string", settings: { foreground: "#a3be8c" } },
      { scope: "entity.name.function", settings: { foreground: "#88c0d0" } },
      { scope: "constant.numeric", settings: { foreground: "#b48ead" } },
      { scope: "entity.name.type", settings: { foreground: "#ebcb8b" } },
      { scope: "variable", settings: { foreground: "#d8dee9" } },
      { scope: "operator", settings: { foreground: "#81a1c1" } },
    ],
  });

  const result = parseVscodeThemeJson(raw);
  assert.equal(result.ok, true);
  assert.equal(result.name, "Nordic Slate");
  assert.equal(result.type, "dark");
  assert.equal(result.cssVars["--kripton-window"], "#1e222a");
  assert.equal(result.cssVars["--text-primary"], "#d8dee9");
  assert.equal(result.cssVars["--kripton-sidebar-tint"], "#181b21");
  assert.equal(result.cssVars["--surface-base"], "#181b21");
  assert.equal(result.cssVars["--selection"], "#3b4252aa");
  assert.equal(result.cssVars["--accent"], "#88c0d0");
  assert.equal(result.cssVars["--kripton-syntax-comment"], "#616e88");
  assert.equal(result.cssVars["--kripton-syntax-keyword"], "#81a1c1");
  assert.equal(result.cssVars["--kripton-syntax-string"], "#a3be8c");
  assert.equal(result.cssVars["--kripton-syntax-function"], "#88c0d0");
  assert.equal(result.cssVars["--kripton-syntax-number"], "#b48ead");
  assert.equal(result.cssVars["--kripton-syntax-type"], "#ebcb8b");
  assert.equal(result.cssVars["--kripton-syntax-variable"], "#d8dee9");
  assert.equal(result.cssVars["--kripton-syntax-operator"], "#81a1c1");
});

test("parseVscodeThemeJson supports light themes and JSONC comments/trailing commas", async () => {
  const { parseVscodeThemeJson } = await import(
    "../src/screens/themes/vscodeThemeImporter.ts"
  );

  const raw = `{
    // Line comment describing theme
    "name": "Paper Light",
    "type": "light",
    /* Block comment */
    "colors": {
      "editor.background": "#fafafa",
      "editor.foreground": "#222",
    },
    "tokenColors": [
      {
        "scope": "comment.line.double-slash",
        "settings": { "foreground": "#777777" },
      },
    ],
  }`;

  const result = parseVscodeThemeJson(raw);
  assert.equal(result.ok, true);
  assert.equal(result.name, "Paper Light");
  assert.equal(result.type, "light");
  assert.equal(result.cssVars["--kripton-window"], "#fafafa");
  assert.equal(result.cssVars["--text-primary"], "#222");
  assert.equal(result.cssVars["--kripton-syntax-comment"], "#777777");
});

test("parseVscodeThemeJson rejects malformed JSON and empty theme objects", async () => {
  const { parseVscodeThemeJson } = await import(
    "../src/screens/themes/vscodeThemeImporter.ts"
  );

  assert.equal(parseVscodeThemeJson("{not valid json").ok, false);
  assert.equal(parseVscodeThemeJson("").ok, false);
  assert.equal(parseVscodeThemeJson("[]").ok, false);
  assert.equal(parseVscodeThemeJson("{}").ok, false);
  assert.equal(parseVscodeThemeJson('{"name":"Empty","colors":{}}').ok, false);
  assert.equal(parseVscodeThemeJson('{"colors":{"editor.background":"#111"} /* unclosed').ok, false);
});

test("parseVscodeThemeJson rejects non-hex color injection values", async () => {
  const { parseVscodeThemeJson } = await import(
    "../src/screens/themes/vscodeThemeImporter.ts"
  );

  const badValues = [
    "url(evil)",
    "url(https://attacker.example/x.png)",
    "expression(alert(1))",
    "javascript:alert(1)",
    "#12345",
    "#gggggg",
    "rgb(0, 0, 0)",
    "red; background-image: url(evil)",
  ];

  for (const bad of badValues) {
    const res = parseVscodeThemeJson(
      JSON.stringify({
        name: "Evil Theme",
        type: "dark",
        colors: { "editor.background": bad },
      }),
    );
    assert.equal(res.ok, false, `Expected rejection for color value: ${bad}`);
  }

  const badTokenRes = parseVscodeThemeJson(
    JSON.stringify({
      name: "Evil Token",
      type: "dark",
      colors: { "editor.background": "#101010" },
      tokenColors: [
        { scope: "comment", settings: { foreground: "url(evil)" } },
      ],
    }),
  );
  assert.equal(badTokenRes.ok, false, "Expected rejection for invalid tokenColors foreground");
});

test("parseVscodeThemeJson ignores __proto__, constructor, and prototype keys safely", async () => {
  const { parseVscodeThemeJson } = await import(
    "../src/screens/themes/vscodeThemeImporter.ts"
  );

  const raw = `{
    "name": "Proto Test",
    "type": "dark",
    "__proto__": { "polluted": true },
    "constructor": { "prototype": { "polluted": true } },
    "colors": {
      "__proto__": "#ff0000",
      "constructor": "#00ff00",
      "prototype": "#0000ff",
      "editor.background": "#121212",
      "editor.foreground": "#eeeeee"
    },
    "tokenColors": [
      {
        "scope": "comment",
        "__proto__": { "polluted": true },
        "settings": { "foreground": "#888888" }
      }
    ]
  }`;

  const result = parseVscodeThemeJson(raw);
  assert.equal(result.ok, true);
  assert.equal(({}).polluted, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(result.cssVars, "__proto__"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(result.cssVars, "constructor"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(result.cssVars, "prototype"), false);
  assert.equal(Object.getPrototypeOf(result.cssVars), null);
  assert.equal(result.cssVars["--kripton-window"], "#121212");
  assert.equal(result.cssVars["--text-primary"], "#eeeeee");
  assert.equal(result.cssVars["--kripton-syntax-comment"], "#888888");
});

test("bridge templates.* and themes.* handlers persist create, duplicate, import, export, rename, choose, and remove", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const storage = createMemoryStorage();
  const bridge = createLocalBridgeProvider({ storage, search: "" });

  // Templates lifecycle
  const created = bridge.callSync("templates.create", {
    name: "Bug Triage",
    description: "Summarize repro steps",
    prompt: "Triage this issue and list concrete repro steps.",
    category: "Support",
  });
  assert.ok(created?.id);

  const dup = bridge.callSync("templates.duplicate", { id: created.id });
  assert.ok(dup?.id && dup.id !== created.id);
  assert.match(dup.name, /Bug Triage/);

  const exported = bridge.callSync("templates.export", { id: created.id });
  assert.equal(exported.ok, true);
  assert.ok(exported.json.includes("Bug Triage"));

  const imported = bridge.callSync("templates.import", {
    rawJson: `[
      {
        "name": "Release Notes",
        "description": "Draft changelog",
        "prompt": "Summarize commits into release notes.",
        "category": "Docs",
        "__proto__": { "polluted": true },
        "constructor": { "prototype": { "polluted": true } }
      }
    ]`,
  });
  assert.equal(imported.ok, true);
  assert.equal(imported.imported.length, 1);
  assert.equal(({}).polluted, undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(imported.imported[0], "__proto__"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(imported.imported[0], "constructor"), false);

  const used = bridge.callSync("templates.use", { id: created.id, insert: true });
  assert.equal(used.id, created.id);
  assert.equal(bridge.getShared("chat.composer.text"), created.prompt);

  bridge.callSync("templates.delete", { id: dup.id });
  assert.equal(bridge.getShared("templates").some((t) => t.id === dup.id), false);

  // Themes lifecycle
  const importedTheme = bridge.callSync("themes.import", {
    name: "Custom Dusk",
    appearance: "dark",
    cssVars: {
      "--kripton-window": "#111118",
      "--accent": "url(evil)",
      "--text-primary": "#ededf2",
      "__proto__": "#ff0000",
    },
  });
  assert.ok(importedTheme?.id);
  assert.equal(importedTheme.cssVars["--kripton-window"], "#111118");
  assert.equal(importedTheme.cssVars["--text-primary"], "#ededf2");
  assert.equal(importedTheme.cssVars["--accent"], undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(importedTheme.cssVars, "__proto__"), false);

  const chosen = bridge.callSync("themes.choose", { id: importedTheme.id });
  assert.equal(chosen.id, importedTheme.id);
  assert.equal(bridge.getShared("themes.active"), importedTheme.id);
  assert.equal(bridge.getShared("kripton.appearance.mode"), "dark");

  const renamed = bridge.callSync("themes.rename", { id: importedTheme.id, name: "Midnight Dusk" });
  assert.equal(renamed.ok, true);
  assert.equal(renamed.theme.name, "Midnight Dusk");

  const blankRename = bridge.callSync("themes.rename", { id: importedTheme.id, name: "   " });
  assert.equal(blankRename.ok, false);

  const builtinRename = bridge.callSync("themes.rename", { id: "kripton-dark", name: "No" });
  assert.equal(builtinRename.ok, false);

  const builtinRemove = bridge.callSync("themes.remove", { id: "kripton-dark" });
  assert.equal(builtinRemove.ok, false);

  // Reload from storage to verify persistence
  const bridgeReloaded = createLocalBridgeProvider({ storage, search: "" });
  assert.equal(bridgeReloaded.getShared("themes.active"), importedTheme.id);
  assert.ok(
    bridgeReloaded.getShared("themes.library").some((t) => t.id === importedTheme.id && t.name === "Midnight Dusk"),
  );
  assert.ok(
    bridgeReloaded.getShared("templates").some((t) => t.name === "Release Notes"),
  );

  // Removing active custom theme falls back to a built-in theme
  bridgeReloaded.callSync("themes.remove", { id: importedTheme.id });
  assert.equal(bridgeReloaded.getShared("themes.active"), "kripton-dark");
});

test("parseVscodeThemeJson does not leak specialized scopes into parent syntax vars", async () => {
  const { parseVscodeThemeJson } = await import(
    "../src/screens/themes/vscodeThemeImporter.ts"
  );

  const raw = JSON.stringify({
    name: "Specialized Scopes",
    type: "dark",
    tokenColors: [
      { scope: "keyword.operator", settings: { foreground: "#56b6c2" } },
      { scope: "string.regexp.ts", settings: { foreground: "#98c379" } },
      { scope: "constant.numeric.hex", settings: { foreground: "#d19a66" } },
      { scope: "support.type.property-name.json", settings: { foreground: "#e06c75" } },
      { scope: "variable.other.property.js", settings: { foreground: "#e5c07b" } },
    ],
  });

  const result = parseVscodeThemeJson(raw);
  assert.equal(result.ok, true);
  assert.equal(result.cssVars["--kripton-syntax-operator"], "#56b6c2");
  assert.equal(result.cssVars["--kripton-syntax-keyword"], undefined);
  assert.equal(result.cssVars["--kripton-syntax-regex"], "#98c379");
  assert.equal(result.cssVars["--kripton-syntax-string"], undefined);
  assert.equal(result.cssVars["--kripton-syntax-number"], "#d19a66");
  assert.equal(result.cssVars["--kripton-syntax-constant"], undefined);
  assert.equal(result.cssVars["--kripton-syntax-property"], "#e06c75");
  assert.equal(result.cssVars["--kripton-syntax-type"], undefined);
  assert.equal(result.cssVars["--kripton-syntax-variable"], undefined);
});

test("loadPersistedState sanitizes tampered themes in both themes and shared['themes.library']", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const { BRIDGE_STORAGE_KEY } = await import("../src/bridge/types.ts");

  const storage = createMemoryStorage();
  const seedBridge = createLocalBridgeProvider({ storage, search: "" });
  const baselineAccount = seedBridge.getShared("account");
  const baselineThemes = seedBridge.getShared("themes.library");

  // Inject raw JSON containing __proto__, constructor, and url(evil) into persisted state
  const tamperedThemeJson = `{
    "id": "theme-tampered",
    "name": "Tampered",
    "appearance": "dark",
    "builtin": false,
    "cssVars": {
      "--kripton-window": "#101218",
      "--accent": "url(evil)",
      "--text-primary": "expression(alert(1))",
      "__proto__": { "polluted": true },
      "constructor": "#ff0000"
    }
  }`;
  const straySharedJson = `{
    "id": "theme-stray-shared",
    "name": "Stray Shared",
    "appearance": "dark",
    "builtin": false,
    "cssVars": {
      "--kripton-window": "url(evil)",
      "__proto__": { "polluted": true }
    }
  }`;

  const rawPersisted = `{
    "version": 1,
    "account": ${JSON.stringify(baselineAccount)},
    "sessions": [],
    "projects": [],
    "themes": [${JSON.stringify(baselineThemes[0])}, ${JSON.stringify(baselineThemes[1])}, ${tamperedThemeJson}],
    "shared": {
      "themes.library": [${JSON.stringify(baselineThemes[0])}, ${JSON.stringify(baselineThemes[1])}, ${tamperedThemeJson}, ${straySharedJson}]
    }
  }`;
  storage.setItem(BRIDGE_STORAGE_KEY, rawPersisted);

  const reloaded = createLocalBridgeProvider({ storage, search: "" });
  const library = reloaded.getShared("themes.library");

  assert.equal(({}).polluted, undefined);
  assert.equal(library.some((t) => t.id === "theme-stray-shared"), false);

  const tampered = library.find((t) => t.id === "theme-tampered");
  assert.ok(tampered);
  assert.equal(tampered.cssVars["--kripton-window"], "#101218");
  assert.equal(tampered.cssVars["--accent"], undefined);
  assert.equal(tampered.cssVars["--text-primary"], undefined);
  assert.equal(Object.prototype.hasOwnProperty.call(tampered.cssVars, "__proto__"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(tampered.cssVars, "constructor"), false);
});
