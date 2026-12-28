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

function createMemoryStorage() {
  const map = new Map();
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

test("insertMention replaces active @query and appends single trailing space", async () => {
  const { insertMention, findMentionQuery, filterMentionCandidates } = await import(
    "../src/screens/chat/chatState.ts"
  );

  assert.deepEqual(insertMention("fix @ap", 7, "@app.tsx"), {
    text: "fix @app.tsx ",
    cursor: 13,
  });

  assert.deepEqual(insertMention("@br", 3, "@brand.ts"), {
    text: "@brand.ts ",
    cursor: 10,
  });

  assert.deepEqual(insertMention("check @ap please", 9, "@app.tsx"), {
    text: "check @app.tsx please",
    cursor: 15,
  });

  assert.deepEqual(insertMention("open file", 9, "@README.md"), {
    text: "open file @README.md ",
    cursor: 21,
  });

  assert.deepEqual(findMentionQuery("fix @ap", 7), {
    query: "ap",
    start: 4,
    end: 7,
  });
  assert.equal(findMentionQuery("email@domain.com", 16), null);
  assert.equal(findMentionQuery("plain text", 10), null);

  const candidates = [
    { id: "1", label: "App.tsx", token: "@App.tsx", kind: "file", subtitle: "src/App.tsx" },
    { id: "2", label: "brand.ts", token: "@brand.ts", kind: "file", subtitle: "src/config/brand.ts" },
    { id: "3", label: "PR Review", token: "@PR Review", kind: "chat", subtitle: "Session" },
  ];
  assert.equal(filterMentionCandidates(candidates, "ap").length, 1);
  assert.equal(filterMentionCandidates(candidates, "config")[0].label, "brand.ts");
  assert.equal(filterMentionCandidates(candidates, "").length, 3);
});

test("getComposerGlideMs honors reduced motion and DOCK_CONSTANTS matches contracts.json", async () => {
  const { getComposerGlideMs, getComposerDockOffsetPx, DOCK_CONSTANTS, COMPOSER_PLACEHOLDER } =
    await import("../src/screens/chat/chatState.ts");

  assert.equal(getComposerGlideMs(true), 0);
  assert.equal(getComposerGlideMs(false), 260);
  assert.equal(getComposerDockOffsetPx(true), -29);
  assert.equal(getComposerDockOffsetPx(false), 0);
  assert.equal(COMPOSER_PLACEHOLDER, "Ask anything, @ to mention...");

  for (const [key, value] of Object.entries(contracts.dock)) {
    assert.equal(DOCK_CONSTANTS[key], value, `DOCK_CONSTANTS.${key} must match contracts.json`);
  }
});

test("lanes and new-chat state helpers handle subagent switching cleanly", async () => {
  const { isNewChatState, buildLanes, switchLane } = await import(
    "../src/screens/chat/chatState.ts"
  );

  assert.equal(isNewChatState(null, []), true);
  assert.equal(isNewChatState("sess-1", []), true);
  assert.equal(isNewChatState("sess-1", [{ id: "m1" }]), false);

  const sessions = [
    {
      id: "root",
      title: "Shell port",
      projectId: null,
      deviceId: "local",
      status: "working",
      archived: false,
      unread: false,
      updatedAt: 3,
      createdAt: 1,
      model: "kripton-code-1",
      access: "full",
      parentSessionId: null,
    },
    {
      id: "sub-1",
      title: "Audit tokens",
      projectId: null,
      deviceId: "local",
      status: "done",
      archived: false,
      unread: false,
      updatedAt: 2,
      createdAt: 2,
      model: "kripton-code-1",
      access: "full",
      parentSessionId: "root",
    },
    {
      id: "solo",
      title: "Solo chat",
      projectId: null,
      deviceId: "local",
      status: "idle",
      archived: false,
      unread: false,
      updatedAt: 1,
      createdAt: 1,
      model: "kripton-code-1",
      access: "full",
      parentSessionId: null,
    },
  ];

  assert.deepEqual(buildLanes("solo", sessions).lanes, []);
  const fromRoot = buildLanes("root", sessions);
  assert.equal(fromRoot.lanes.length, 2);
  assert.equal(fromRoot.lanes[0].kind, "main");
  assert.equal(fromRoot.lanes[1].id, "sub-1");

  const fromSub = buildLanes("sub-1", sessions);
  assert.equal(fromSub.rootId, "root");
  assert.equal(fromSub.activeId, "sub-1");
  assert.equal(fromSub.lanes.length, 2);

  assert.equal(switchLane(fromRoot.lanes, "sub-1"), "sub-1");
  assert.equal(switchLane(fromRoot.lanes, "missing"), "root");
});

test("parseMarkdownBlocks and tokenizeCode parse prose, code, and mermaid safely", async () => {
  const { parseMarkdownBlocks, tokenizeCode } = await import("../src/screens/chat/chatState.ts");

  const md = [
    "# Summary",
    "",
    "Mapped the `fitPolicy` constants.",
    "",
    "```ts",
    "const width = 272; // default",
    "```",
    "",
    "```mermaid",
    "flowchart LR",
    "  Composer --> Bridge",
    "```",
    "",
    "- First item",
    "- Second item",
    "",
    "> Quoted note",
  ].join("\n");

  const blocks = parseMarkdownBlocks(md);
  assert.equal(blocks[0].type, "heading");
  assert.equal(blocks[0].text, "Summary");
  assert.equal(blocks[1].type, "paragraph");
  assert.equal(blocks[2].type, "code");
  assert.equal(blocks[2].lang, "ts");
  assert.equal(blocks[3].type, "mermaid");
  assert.ok(blocks[3].code.includes("Composer --> Bridge"));
  assert.equal(blocks[4].type, "list");
  assert.equal(blocks[4].items.length, 2);
  assert.equal(blocks[5].type, "blockquote");

  const tokens = tokenizeCode('const width = 272; // default');
  assert.ok(tokens.some((t) => t.kind === "keyword" && t.value === "const"));
  assert.ok(tokens.some((t) => t.kind === "number" && t.value === "272"));
  assert.ok(tokens.some((t) => t.kind === "comment" && t.value === "// default"));
});

test("sending a message appends user message, flips isNewChat to false, and streams assistant deltas", async () => {
  const { createLocalBridgeProvider } = await import("../src/bridge/localProvider.ts");
  const { BRIDGE_TOPICS } = await import("../src/bridge/types.ts");
  const { isNewChatState } = await import("../src/screens/chat/chatState.ts");

  const bridge = createLocalBridgeProvider({ storage: createMemoryStorage(), search: "" });
  assert.equal(isNewChatState(bridge.getShared("kripton.session"), []), true);

  const deltas = [];
  let doneEvent = null;
  const unsubToken = bridge.subscribe(BRIDGE_TOPICS.chatToken, (payload) => {
    deltas.push(payload);
  });
  const unsubDone = bridge.subscribe(BRIDGE_TOPICS.chatDone, (payload) => {
    doneEvent = payload;
  });

  const result = await bridge.call("chat.send", { text: "Explain the dock glide" });
  assert.ok(result.sessionId);

  const initialMessages = bridge.getShared("chat.messages")[result.sessionId];
  assert.equal(initialMessages[0].role, "user");
  assert.equal(initialMessages[0].content, "Explain the dock glide");
  assert.equal(isNewChatState(result.sessionId, initialMessages), false);

  await new Promise((resolve) => setTimeout(resolve, 220));
  unsubToken();
  unsubDone();

  assert.ok(deltas.length > 0, "expected streamed assistant deltas via bridge.subscribe");
  assert.ok(doneEvent && doneEvent.done === true, "expected chat.done event");
  const finalMessages = bridge.getShared("chat.messages")[result.sessionId];
  const assistant = finalMessages.find((m) => m.id === result.messageId);
  assert.ok(assistant && assistant.streaming === false);
  assert.ok(assistant.content.includes("Explain the dock glide"));
});

test("applyDictationTranscript replaces cumulative interim segments and isSessionStreaming tracks message flags", async () => {
  const { applyDictationTranscript, isSessionStreaming } = await import(
    "../src/screens/chat/chatState.ts"
  );

  const step1 = applyDictationTranscript("Fix the bug", "in", null);
  assert.equal(step1.text, "Fix the bug in");

  const step2 = applyDictationTranscript(step1.text, "in the composer", step1.anchor);
  assert.equal(step2.text, "Fix the bug in the composer");

  const step3 = applyDictationTranscript(step2.text, "in the composer glide", step2.anchor);
  assert.equal(step3.text, "Fix the bug in the composer glide");

  const emptyStart = applyDictationTranscript("", "hello", null);
  assert.equal(emptyStart.text, "hello");
  const emptyUpdate = applyDictationTranscript(emptyStart.text, "hello world", emptyStart.anchor);
  assert.equal(emptyUpdate.text, "hello world");

  assert.equal(isSessionStreaming([]), false);
  assert.equal(isSessionStreaming([{ streaming: false }]), false);
  assert.equal(isSessionStreaming([{ streaming: false }, { streaming: true }]), true);
});

test("chat.css uses single frosted glass shell over wallpaper with flat inner divider", () => {
  const cssPath = path.join(rootDir, "src/screens/chat/chat.css");
  const css = fs.readFileSync(cssPath, "utf8");
  const innerRuleMatch = css.match(
    /\.zr-composer-wrap\[data-wallpaper="true"\]\s*\.zr-composer[^{]*\{([^}]+)\}/,
  );
  assert.ok(innerRuleMatch, "Expected wallpaper inner .zr-composer rule");
  const innerBody = innerRuleMatch[1];
  assert.ok(innerBody.includes("background: transparent"), "inner wallpaper composer must not paint second background");
  assert.ok(innerBody.includes("backdrop-filter: none"), "inner wallpaper composer must not apply second backdrop-filter");
  assert.ok(innerBody.includes("border-radius: 0"), "inner wallpaper composer must have flat divider (no bottom radius)");
  assert.ok(
    innerBody.includes("border-bottom: 1px solid var(--border-subtle)"),
    "inner wallpaper composer must render straight horizontal divider",
  );
});

test("chat.css uses zero raw hex colors and honors prefers-reduced-motion", () => {
  const cssPath = path.join(rootDir, "src/screens/chat/chat.css");
  const css = fs.readFileSync(cssPath, "utf8");
  const hexMatches = css.match(/#[0-9a-fA-F]{3,8}\b/g);
  assert.equal(hexMatches, null, `Expected zero raw hex colors in chat.css, found: ${hexMatches}`);
  assert.ok(css.includes("var(--kripton-composer-radius)"), "chat.css must use --kripton-composer-radius");
  assert.ok(
    css.includes("var(--motion-composer-glide-duration-ms)"),
    "chat.css must use --motion-composer-glide-duration-ms",
  );
  assert.ok(
    /@media\s*\(prefers-reduced-motion:\s*reduce\)/.test(css),
    "chat.css must include prefers-reduced-motion media query",
  );
  assert.ok(
    /transition-duration:\s*0ms/.test(css),
    "chat.css reduced-motion query must zero glide/transform duration",
  );
});

test("all UI icon literals in src/screens/chat/*.tsx exist in public/kripton-assets/icons/ui", () => {
  const chatDir = path.join(rootDir, "src/screens/chat");
  const files = fs.readdirSync(chatDir).filter((f) => f.endsWith(".tsx"));
  const iconDir = path.join(rootDir, "public/kripton-assets/icons/ui");
  const iconAttrRe = /\b(?:icon|name)="([a-z0-9-]+)"/g;
  const seen = [];

  for (const file of files) {
    const content = fs.readFileSync(path.join(chatDir, file), "utf8");
    let match;
    while ((match = iconAttrRe.exec(content)) !== null) {
      const name = match[1];
      // Skip non-icon HTML/input name attributes if any
      if (["message", "composer", "chat"].includes(name)) continue;
      seen.push(`${file}:${name}`);
      assert.equal(
        fs.existsSync(path.join(iconDir, `${name}.svg`)),
        true,
        `Icon "${name}" referenced in ${file} does not exist at public/kripton-assets/icons/ui/${name}.svg`,
      );
    }
  }

  assert.ok(seen.length >= 6, `Expected to validate multiple icon references, saw ${seen.length}`);
});
