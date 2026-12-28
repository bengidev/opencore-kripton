import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBridge, useShared } from "../../bridge/client";
import { BRIDGE_TOPICS, type TerminalLine } from "../../bridge/types";
import { Icon, IconButton, ScrollArea } from "../../ds";
import "./panel.css";

interface TerminalTabState {
  id: string;
  label: string;
  cwd: string;
  lines: TerminalLine[];
  history: string[];
  historyIndex: number;
  draft: string;
}

interface TerminalOutputPayload {
  command?: string;
  output?: string;
  lines?: string[];
  cwd?: string;
  clear?: boolean;
}

interface TerminalStatusResponse {
  ready?: boolean;
  cwd?: string;
}

interface GitSharedSlice {
  branch?: string;
}

const DEFAULT_GIT: GitSharedSlice = { branch: "main" };

function createLine(kind: TerminalLine["kind"], text: string, idSuffix: string): TerminalLine {
  return {
    id: `term-line-${idSuffix}`,
    kind,
    text,
    timestamp: Date.now(),
  };
}

function formatCwdDisplay(rootCwd: string, rawSubCwd?: string): string {
  const base = rootCwd.startsWith("/") ? rootCwd : `/${rootCwd || "workspace"}`;
  if (rawSubCwd === undefined) {
    return base;
  }
  const rootName = base.split("/").filter(Boolean)[0] || "workspace";
  return rawSubCwd ? `/${rootName}/${rawSubCwd}` : `/${rootName}`;
}

function createInitialTab(id: string, index: number, cwd: string): TerminalTabState {
  return {
    id,
    label: `Terminal ${index}`,
    cwd,
    lines: [
      createLine(
        "system",
        `Virtual shell ready in ${cwd}. Type 'help' for available commands.`,
        `${id}-welcome`,
      ),
    ],
    history: [],
    historyIndex: -1,
    draft: "",
  };
}

export function TerminalPane(): React.JSX.Element {
  const bridge = useBridge();
  const sharedGit = useShared<GitSharedSlice>("files.git", DEFAULT_GIT);
  const activeProjectId = useShared<string | null>("kripton.project", null);

  const initialCwd = useMemo(() => {
    try {
      const status = bridge.callSync<TerminalStatusResponse>("terminal.status");
      if (typeof status?.cwd === "string" && status.cwd.trim()) {
        return status.cwd;
      }
    } catch {
      // Fallback to default virtual workspace label when bridge status is unavailable
    }
    return "/workspace";
  }, [bridge]);

  const tabCounterRef = useRef<number>(1);
  const lineCounterRef = useRef<number>(1);

  const [tabs, setTabs] = useState<TerminalTabState[]>(() => [
    createInitialTab("term-1", 1, initialCwd),
  ]);
  const [activeTabId, setActiveTabId] = useState<string>("term-1");
  const [inputValue, setInputValue] = useState<string>("");

  const activeTabIdRef = useRef<string>(activeTabId);
  activeTabIdRef.current = activeTabId;

  const inputRef = useRef<HTMLInputElement>(null);
  const outputRef = useRef<HTMLDivElement>(null);

  const activeTab = useMemo(
    () => tabs.find((tab) => tab.id === activeTabId) ?? tabs[0],
    [tabs, activeTabId],
  );

  const branchName = sharedGit?.branch || "main";

  const nextLineId = useCallback(() => {
    lineCounterRef.current += 1;
    return `l-${lineCounterRef.current}`;
  }, []);

  useEffect(() => {
    // Sync cwd when workspace project changes
    try {
      const status = bridge.callSync<TerminalStatusResponse>("terminal.status");
      if (typeof status?.cwd === "string" && status.cwd.trim()) {
        const nextCwd = status.cwd;
        setTabs((prev) =>
          prev.map((tab) => (tab.id === activeTabIdRef.current ? { ...tab, cwd: nextCwd } : tab)),
        );
      }
    } catch {
      // Ignore unavailable status
    }
  }, [bridge, activeProjectId]);

  useEffect(() => {
    const unsubscribe = bridge.subscribe<TerminalOutputPayload>(
      BRIDGE_TOPICS.terminalOutput,
      (payload) => {
        const targetId = activeTabIdRef.current;
        setTabs((prev) =>
          prev.map((tab) => {
            if (tab.id !== targetId) return tab;
            const nextCwd =
              payload.cwd !== undefined
                ? formatCwdDisplay(tab.cwd, payload.cwd)
                : tab.cwd;
            if (payload.clear) {
              return { ...tab, cwd: nextCwd, lines: [] };
            }
            const rawLines = Array.isArray(payload.lines)
              ? payload.lines
              : typeof payload.output === "string" && payload.output.length > 0
                ? payload.output.split("\n")
                : [];
            if (rawLines.length === 0) {
              return nextCwd === tab.cwd ? tab : { ...tab, cwd: nextCwd };
            }
            const appended = rawLines.map((text) =>
              createLine("output", text, nextLineId()),
            );
            return {
              ...tab,
              cwd: nextCwd,
              lines: [...tab.lines, ...appended],
            };
          }),
        );
      },
    );
    return unsubscribe;
  }, [bridge, nextLineId]);

  useEffect(() => {
    const el = outputRef.current;
    if (el && typeof el.scrollHeight === "number") {
      el.scrollTop = el.scrollHeight;
    }
  }, [activeTab?.lines.length, activeTabId]);

  const handleCreateTab = useCallback(() => {
    const outgoingId = activeTabIdRef.current;
    tabCounterRef.current += 1;
    const index = tabCounterRef.current;
    const newId = `term-${index}`;
    const cwd = activeTab?.cwd || initialCwd;
    setTabs((prev) => [
      ...prev.map((tab) => (tab.id === outgoingId ? { ...tab, draft: inputValue } : tab)),
      createInitialTab(newId, index, cwd),
    ]);
    setActiveTabId(newId);
    setInputValue("");
  }, [activeTab?.cwd, initialCwd, inputValue]);

  const handleSelectTab = useCallback(
    (id: string) => {
      const outgoingId = activeTabIdRef.current;
      if (id === outgoingId) return;
      const target = tabs.find((tab) => tab.id === id);
      setTabs((prev) =>
        prev.map((tab) => (tab.id === outgoingId ? { ...tab, draft: inputValue } : tab)),
      );
      setActiveTabId(id);
      if (target) {
        setInputValue(target.draft);
      }
    },
    [inputValue, tabs],
  );

  const handleCloseTab = useCallback(
    (id: string) => {
      if (tabs.length <= 1) return;
      const outgoingId = activeTabIdRef.current;
      const idx = tabs.findIndex((tab) => tab.id === id);
      const next = tabs
        .filter((tab) => tab.id !== id)
        .map((tab) => (tab.id === outgoingId ? { ...tab, draft: inputValue } : tab));
      setTabs(next);
      if (outgoingId === id) {
        const fallback = next[Math.max(0, idx - 1)] ?? next[0];
        setActiveTabId(fallback.id);
        setInputValue(fallback.draft);
      }
    },
    [inputValue, tabs],
  );

  const handleClearActiveTab = useCallback(() => {
    const targetId = activeTabIdRef.current;
    setTabs((prev) =>
      prev.map((tab) => (tab.id === targetId ? { ...tab, lines: [] } : tab)),
    );
  }, []);

  const handleSubmit = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      const raw = inputValue;
      const trimmed = raw.trim();
      const targetId = activeTabIdRef.current;
      const promptPrefix = `${activeTab?.cwd ?? initialCwd} (${branchName}) $`;

      setInputValue("");
      setTabs((prev) =>
        prev.map((tab) => {
          if (tab.id !== targetId) return tab;
          const echoLine = createLine(
            "input",
            trimmed ? `${promptPrefix} ${trimmed}` : promptPrefix,
            nextLineId(),
          );
          const nextHistory =
            trimmed && tab.history[tab.history.length - 1] !== trimmed
              ? [...tab.history, trimmed]
              : tab.history;
          return {
            ...tab,
            lines: [...tab.lines, echoLine],
            history: nextHistory,
            historyIndex: -1,
            draft: "",
          };
        }),
      );

      if (!trimmed) {
        return;
      }

      void bridge.call("terminal.command", { command: trimmed }).catch((err: unknown) => {
        const msg = err instanceof Error ? err.message : String(err);
        setTabs((prev) =>
          prev.map((tab) =>
            tab.id === targetId
              ? { ...tab, lines: [...tab.lines, createLine("error", msg, nextLineId())] }
              : tab,
          ),
        );
      });
    },
    [activeTab?.cwd, branchName, bridge, initialCwd, inputValue, nextLineId],
  );

  const handleKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key !== "ArrowUp" && event.key !== "ArrowDown") {
        return;
      }
      if (!activeTab || activeTab.history.length === 0) {
        return;
      }
      event.preventDefault();

      if (event.key === "ArrowUp") {
        const nextIndex =
          activeTab.historyIndex === -1
            ? activeTab.history.length - 1
            : Math.max(0, activeTab.historyIndex - 1);
        const nextDraft = activeTab.historyIndex === -1 ? inputValue : activeTab.draft;
        setTabs((prev) =>
          prev.map((tab) =>
            tab.id === activeTab.id
              ? { ...tab, historyIndex: nextIndex, draft: nextDraft }
              : tab,
          ),
        );
        setInputValue(activeTab.history[nextIndex]);
      } else {
        if (activeTab.historyIndex === -1) return;
        const nextIndex = activeTab.historyIndex + 1;
        if (nextIndex >= activeTab.history.length) {
          setTabs((prev) =>
            prev.map((tab) =>
              tab.id === activeTab.id ? { ...tab, historyIndex: -1 } : tab,
            ),
          );
          setInputValue(activeTab.draft);
        } else {
          setTabs((prev) =>
            prev.map((tab) =>
              tab.id === activeTab.id ? { ...tab, historyIndex: nextIndex } : tab,
            ),
          );
          setInputValue(activeTab.history[nextIndex]);
        }
      }
    },
    [activeTab, inputValue],
  );

  const activeCwd = activeTab?.cwd ?? initialCwd;

  return (
    <section
      className="zr-terminal"
      aria-label="Mock terminal"
      data-cwd={activeCwd}
      data-branch={branchName}
    >
      <div className="zr-terminal__tabbar">
        <div className="zr-terminal__tabs" role="tablist" aria-label="Terminal tabs">
          {tabs.map((tab) => {
            const selected = tab.id === activeTab?.id;
            return (
              <div
                key={tab.id}
                className="zr-terminal__tab"
                data-selected={selected ? "true" : undefined}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  className="zr-terminal__tab-btn"
                  onClick={() => handleSelectTab(tab.id)}
                >
                  <Icon name="terminal" size={12} />
                  <span>{tab.label}</span>
                </button>
                {tabs.length > 1 ? (
                  <button
                    type="button"
                    aria-label={`Close ${tab.label}`}
                    className="zr-terminal__tab-close"
                    onClick={() => handleCloseTab(tab.id)}
                  >
                    <Icon name="close-thin" size={12} />
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="zr-terminal__tab-actions">
          <IconButton
            icon="plus"
            label="New terminal tab"
            size="sm"
            onClick={handleCreateTab}
          />
          <IconButton
            icon="trash-bin-minimalistic"
            label="Clear terminal output"
            size="sm"
            onClick={handleClearActiveTab}
          />
        </div>
      </div>

      <ScrollArea
        ref={outputRef}
        orientation="both"
        className="zr-terminal__screen"
        onClick={() => inputRef.current?.focus()}
      >
        <div className="zr-terminal__lines" role="log" aria-live="polite">
          {(activeTab?.lines ?? []).map((line) => (
            <div
              key={line.id}
              className={`zr-terminal__line zr-terminal__line--${line.kind}`}
            >
              {line.text}
            </div>
          ))}
        </div>
      </ScrollArea>

      <form className="zr-terminal__prompt-bar" onSubmit={handleSubmit}>
        <label htmlFor={`zr-term-input-${activeTab?.id ?? "1"}`} className="zr-terminal__prompt">
          <span className="zr-terminal__prompt-cwd">{activeCwd}</span>
          <span className="zr-terminal__prompt-branch">({branchName})</span>
          <span className="zr-terminal__prompt-sigil">$</span>
        </label>
        <input
          id={`zr-term-input-${activeTab?.id ?? "1"}`}
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={(event) => setInputValue(event.currentTarget.value)}
          onKeyDown={handleKeyDown}
          placeholder="Type a command (e.g. help, ls, git status)..."
          aria-label="Terminal command input"
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          className="zr-terminal__input"
        />
      </form>
    </section>
  );
}
