import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BridgeProvider, createLocalBridgeProvider } from "../src/bridge/client";
import type { ChatMessage, SessionRecord } from "../src/bridge/types";
import { I18nProvider } from "../src/i18n";
import { ChatScreen } from "../src/screens/chat/ChatScreen";
import { ThemeProvider } from "../src/theme/ThemeProvider";

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? (map.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

function renderChat(
  options?: {
    hasWallpaper?: boolean;
    setup?: (bridge: ReturnType<typeof createLocalBridgeProvider>) => void;
    mode?: "dark" | "light";
  },
): string {
  const bridge = createLocalBridgeProvider({ storage: createMemoryStorage(), search: "" });
  options?.setup?.(bridge);
  return renderToStaticMarkup(
    <ThemeProvider mode={options?.mode ?? "dark"}>
      <I18nProvider locale="en" brandMode="kripton">
        <BridgeProvider client={bridge}>
          <ChatScreen onOpenProjectPicker={() => {}} hasWallpaper={options?.hasWallpaper} />
        </BridgeProvider>
      </I18nProvider>
    </ThemeProvider>,
  );
}

describe("ChatScreen SSR & visual contracts", () => {
  it("renders fresh empty workspace matching fresh-dark.png with NO hero headline", () => {
    const html = renderChat();

    expect(html).toContain('placeholder="Ask anything, @ to mention..."');
    expect(html).toContain('aria-label="Attach"');
    expect(html).toContain('data-icon="plus"');
    expect(html).toContain('aria-label="Dictate"');
    expect(html).toContain('data-icon="microphone"');
    expect(html).toContain('aria-label="Send message"');
    expect(html).toContain('data-icon="arrow-up"');
    expect(html).toContain("Full access");
    expect(html).toContain('data-icon="access-full"');
    expect(html).toContain("Local");
    expect(html).toContain('data-icon="folder"');
    expect(html).toContain("No project");
    expect(html).toContain("Choose…");
    expect(html).toContain('data-docked="false"');

    // No extra hero headline above composer in fresh mode
    expect(html).not.toContain("<h1");
    expect(html).not.toContain("How can I help?");
    expect(html).not.toContain("Ask anything, or start with a project.");
  });

  it("enables translucent glass markers when hasWallpaper is true", () => {
    const html = renderChat({ hasWallpaper: true });
    expect(html).toContain('data-wallpaper="true"');
  });

  it("renders active transcript with markdown, syntax tokens, collapsible tool calls, mermaid placeholder, and lanes", () => {
    const html = renderChat({
      setup: (bridge) => {
        const now = Date.now();
        const sessions: SessionRecord[] = [
          {
            id: "sess-main",
            title: "Main task",
            projectId: "proj-1",
            deviceId: "local",
            status: "working",
            archived: false,
            unread: false,
            updatedAt: now,
            createdAt: now - 1000,
            model: "kripton-code-1",
            access: "full",
            parentSessionId: null,
          },
          {
            id: "sess-sub",
            title: "Subagent audit",
            projectId: "proj-1",
            deviceId: "local",
            status: "done",
            archived: false,
            unread: false,
            updatedAt: now,
            createdAt: now - 500,
            model: "kripton-code-1",
            access: "full",
            parentSessionId: "sess-main",
          },
        ];
        const messages: Record<string, ChatMessage[]> = {
          "sess-main": [
            {
              id: "m-user",
              sessionId: "sess-main",
              role: "user",
              content: "Inspect the composer glide and draw the flow.",
              createdAt: now - 800,
            },
            {
              id: "m-asst",
              sessionId: "sess-main",
              role: "assistant",
              streaming: true,
              content: [
                "## Architecture",
                "",
                "Use `getComposerGlideMs` for motion safety.",
                "",
                "```ts",
                "const glideMs = 260;",
                "```",
                "",
                "```mermaid",
                "flowchart LR",
                "  Draft --> Transcript",
                "```",
              ].join("\n"),
              createdAt: now - 400,
              toolCalls: [
                {
                  id: "t-1",
                  name: "read_file",
                  status: "done",
                  summary: "Read contracts.json",
                  output: "Loaded dock constants",
                },
              ],
            },
          ],
        };
        bridge.setShared("sessions", sessions);
        bridge.setShared("kripton.session", "sess-main");
        bridge.setShared("chat.session", "sess-main");
        bridge.setShared("chat.messages", messages);
      },
    });

    expect(html).toContain('data-docked="true"');
    expect(html).toContain('role="tablist"');
    expect(html).toContain("Main task");
    expect(html).toContain("Subagent audit");
    expect(html).toContain("Architecture");
    expect(html).toContain("zr-code__tok--keyword");
    expect(html).toContain("zr-code__tok--number");
    expect(html).toContain("Read contracts.json");
    expect(html).toContain("Mermaid diagram");
    expect(html).toContain("Show source");
    expect(html).toContain("Thinking");
    expect(html).toContain('aria-label="Stop"');
    expect(html).toContain('data-icon="stop"');
  });

  it("renders dictation waveform and stop controls when listening", () => {
    const html = renderChat({
      setup: (bridge) => {
        bridge.setShared("dictation", { active: true, state: "listening", text: "" });
      },
    });

    expect(html).toContain("Listening");
    expect(html).toContain("zr-dictation__wave");
    expect(html).toContain('aria-label="Stop dictating"');
    expect(html).toContain('aria-label="Cancel dictation"');
  });
});
