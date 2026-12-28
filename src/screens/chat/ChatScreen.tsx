import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBridge, useShared } from "../../bridge/client";
import {
  BRIDGE_TOPICS,
  type ChatMessage,
  type DeviceRecord,
  type ProjectRecord,
  type ProviderRecord,
  type SessionRecord,
  type VirtualFileNode,
} from "../../bridge/types";
import { Tabs, Toast, ToastViewport } from "../../ds";
import { useTheme } from "../../theme/ThemeProvider";
import { Composer, type DictationStatus } from "./Composer";
import { Transcript } from "./Transcript";
import {
  applyDictationTranscript,
  buildLanes,
  getComposerDockOffsetPx,
  getComposerGlideMs,
  isNewChatState,
  isSessionStreaming,
  switchLane,
  type AccessMode,
  type AttachmentItem,
  type DictationAnchor,
  type MentionCandidate,
} from "./chatState";
import "./chat.css";

const EMPTY_SESSIONS: SessionRecord[] = [];
const EMPTY_MESSAGES: Record<string, ChatMessage[]> = {};
const EMPTY_AGENTS: ProviderRecord[] = [];
const DEFAULT_DICTATION: DictationStatus = { active: false, state: "idle", text: "" };
const DEFAULT_DEVICES: DeviceRecord[] = [
  { id: "local", name: "Local", kind: "local", os: "macos", online: true },
];

export interface ChatScreenProps {
  onOpenProjectPicker: () => void;
  hasWallpaper?: boolean;
}

export function ChatScreen({
  onOpenProjectPicker,
  hasWallpaper = false,
}: ChatScreenProps): React.JSX.Element {
  const bridge = useBridge();
  const { reducedMotion } = useTheme();

  const sessions = useShared<SessionRecord[]>("sessions", EMPTY_SESSIONS);
  const activeSessionId = useShared<string | null>("kripton.session", null);
  const allMessages = useShared<Record<string, ChatMessage[]>>("chat.messages", EMPTY_MESSAGES);
  const composerText = useShared<string>("chat.composer.text", "");
  const activeProjectId = useShared<string | null>("kripton.project", null);
  const activeDeviceId = useShared<string>("kripton.device", "local");
  const agents = useShared<ProviderRecord[]>("agents", EMPTY_AGENTS);
  const dictation = useShared<DictationStatus>("dictation", DEFAULT_DICTATION);

  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [accessMode, setAccessMode] = useState<AccessMode>("full");
  const [selectedModel, setSelectedModel] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const dictationAnchorRef = useRef<DictationAnchor | null>(null);
  const isSendingRef = useRef<boolean>(false);

  const messages = useMemo<ChatMessage[]>(() => {
    if (!activeSessionId) return [];
    return allMessages[activeSessionId] ?? [];
  }, [activeSessionId, allMessages]);

  const activeSession = useMemo(
    () => (activeSessionId ? sessions.find((s) => s.id === activeSessionId) ?? null : null),
    [activeSessionId, sessions],
  );

  useEffect(() => {
    if (activeSession) {
      setAccessMode(activeSession.access);
    }
  }, [activeSession?.id, activeSession?.access]);

  const devices = useMemo<DeviceRecord[]>(() => {
    try {
      const result = bridge.callSync<DeviceRecord[]>("sessions.places");
      return Array.isArray(result) && result.length > 0 ? result : DEFAULT_DEVICES;
    } catch {
      return DEFAULT_DEVICES;
    }
  }, [bridge]);

  const projects = useMemo<ProjectRecord[]>(() => {
    try {
      const result = bridge.callSync<ProjectRecord[]>("projects.folders");
      return Array.isArray(result) ? result : [];
    } catch {
      return [];
    }
  }, [bridge, activeProjectId]);

  const files = useMemo<VirtualFileNode[]>(() => {
    try {
      const result = bridge.callSync<VirtualFileNode[]>("files.list");
      return Array.isArray(result) ? result : [];
    } catch {
      return [];
    }
  }, [bridge]);

  const models = useMemo<string[]>(() => {
    const out: string[] = [];
    for (const agent of agents) {
      if (!agent.enabled) continue;
      for (const model of agent.models) {
        if (!out.includes(model)) out.push(model);
      }
    }
    return out;
  }, [agents]);

  const projectName = useMemo<string | null>(() => {
    if (!activeProjectId) return null;
    return projects.find((proj) => proj.id === activeProjectId)?.name ?? null;
  }, [activeProjectId, projects]);

  const mentionCandidates = useMemo<MentionCandidate[]>(() => {
    const items: MentionCandidate[] = [];
    for (const file of files) {
      if (file.kind === "file") {
        items.push({
          id: `file:${file.path}`,
          label: file.name,
          token: `@${file.name}`,
          kind: "file",
          subtitle: file.path,
        });
      }
    }
    for (const session of sessions) {
      if (!session.archived && session.id !== activeSessionId) {
        items.push({
          id: `chat:${session.id}`,
          label: session.title,
          token: `@${session.title}`,
          kind: "chat",
          subtitle: "Chat",
        });
      }
    }
    for (const att of attachments) {
      items.push({
        id: `att:${att.id}`,
        label: att.name,
        token: `@${att.name}`,
        kind: "attachment",
        subtitle: att.detail ?? "Attachment",
      });
    }
    return items;
  }, [files, sessions, activeSessionId, attachments]);

  useEffect(() => {
    const unsubDictation = bridge.subscribe<DictationStatus>(
      BRIDGE_TOPICS.dictationState,
      (payload) => {
        if (!payload) return;
        if (payload.text) {
          const current = bridge.getShared<string>("chat.composer.text") ?? "";
          const result = applyDictationTranscript(
            current,
            payload.text,
            dictationAnchorRef.current,
          );
          dictationAnchorRef.current = result.anchor;
          bridge.setShared("chat.composer.text", result.text);
        }
        if (!payload.active) {
          dictationAnchorRef.current = null;
        }
      },
    );
    return () => {
      unsubDictation();
    };
  }, [bridge]);

  const isStreaming = isSessionStreaming(messages);
  const isNewChat = isNewChatState(activeSessionId, messages);
  const glideMs = getComposerGlideMs(reducedMotion);
  const dockOffsetPx = getComposerDockOffsetPx(isNewChat);

  const laneState = useMemo(
    () => buildLanes(activeSessionId, sessions),
    [activeSessionId, sessions],
  );

  const handleTextChange = useCallback(
    (nextText: string) => {
      dictationAnchorRef.current = null;
      bridge.setShared("chat.composer.text", nextText);
    },
    [bridge],
  );

  const handleSend = useCallback(() => {
    if (isSendingRef.current) return;
    const prevText = composerText;
    const prevAttachments = attachments;
    const trimmed = prevText.trim();
    if (!trimmed && prevAttachments.length === 0) return;
    const content = trimmed || prevAttachments.map((a) => `@${a.name}`).join(" ");
    isSendingRef.current = true;
    setSendError(null);
    dictationAnchorRef.current = null;

    void bridge
      .call<{ sessionId: string }>("chat.send", {
        sessionId: activeSessionId ?? undefined,
        text: content,
        attachments: prevAttachments,
        access: accessMode,
        model: selectedModel ?? undefined,
      })
      .then(() => {
        const latestText = bridge.getShared<string>("chat.composer.text") ?? "";
        if (latestText === prevText) {
          bridge.setShared("chat.composer.text", "");
        }
        setAttachments((current) =>
          current.filter((item) => !prevAttachments.some((sent) => sent.id === item.id)),
        );
      })
      .catch((error: unknown) => {
        const detail = error instanceof Error ? error.message : "Failed to send message.";
        console.error("chat.send failed:", error);
        bridge.setShared("chat.composer.text", prevText);
        setAttachments(prevAttachments);
        setSendError(detail);
      })
      .finally(() => {
        isSendingRef.current = false;
      });
  }, [accessMode, activeSessionId, attachments, bridge, composerText, selectedModel]);

  const handleInterrupt = useCallback(() => {
    void bridge.call("chat.interrupt", { sessionId: activeSessionId ?? undefined });
  }, [activeSessionId, bridge]);

  const handleDictationAction = useCallback(
    (action: "start" | "stop" | "cancel") => {
      if (action === "start") {
        dictationAnchorRef.current = {
          prefix: bridge.getShared<string>("chat.composer.text") ?? "",
          suffix: "",
        };
      } else if (action === "cancel") {
        const anchor = dictationAnchorRef.current;
        if (anchor) {
          bridge.setShared("chat.composer.text", `${anchor.prefix}${anchor.suffix}`);
        }
        dictationAnchorRef.current = null;
      }
      void bridge.call("dictation.call", { action });
    },
    [bridge],
  );

  const handleDeviceChange = useCallback(
    (deviceId: string) => {
      bridge.setShared("kripton.device", deviceId);
    },
    [bridge],
  );

  const handleLaneChange = useCallback(
    (laneId: string) => {
      const target = switchLane(laneState.lanes, laneId);
      if (!target) return;
      void bridge.call("chat.open", { sessionId: target });
    },
    [bridge, laneState.lanes],
  );

  const dockStyle = useMemo(
    () =>
      ({
        "--zr-composer-glide-ms": `${glideMs}ms`,
        "--zr-composer-offset-y": `${dockOffsetPx}px`,
      }) as React.CSSProperties,
    [dockOffsetPx, glideMs],
  );

  return (
    <section
      className="zr-chat"
      data-docked={isNewChat ? "false" : "true"}
      data-wallpaper={hasWallpaper ? "true" : undefined}
      style={dockStyle}
    >
      {laneState.lanes.length > 0 ? (
        <div className="zr-chat__lanes">
          <Tabs
            value={laneState.activeId ?? laneState.lanes[0].id}
            onChange={handleLaneChange}
            variant="pill"
            ariaLabel="Session lanes"
            items={laneState.lanes.map((lane) => ({
              value: lane.id,
              label: lane.title,
              icon: lane.kind === "main" ? "chat-round-line" : "bot",
            }))}
          />
        </div>
      ) : null}

      {!isNewChat ? <Transcript messages={messages} /> : null}

      <div
        className="zr-chat__dock"
        data-docked={isNewChat ? "false" : "true"}
      >
        <Composer
          text={composerText}
          onTextChange={handleTextChange}
          attachments={attachments}
          onAddAttachment={(item) => setAttachments((prev) => [...prev, item])}
          onRemoveAttachment={(id) =>
            setAttachments((prev) => prev.filter((item) => item.id !== id))
          }
          onSend={handleSend}
          onInterrupt={handleInterrupt}
          isStreaming={isStreaming}
          isNewChat={isNewChat}
          hasWallpaper={hasWallpaper}
          accessMode={accessMode}
          onAccessChange={setAccessMode}
          devices={devices}
          activeDeviceId={activeDeviceId}
          onDeviceChange={handleDeviceChange}
          projectName={projectName}
          onOpenProjectPicker={onOpenProjectPicker}
          models={models}
          selectedModel={selectedModel}
          onModelChange={setSelectedModel}
          mentionCandidates={mentionCandidates}
          dictation={dictation}
          onDictationAction={handleDictationAction}
        />
      </div>

      {sendError ? (
        <ToastViewport>
          <Toast
            tone="danger"
            title="Your message didn't send"
            description={sendError}
            onDismiss={() => setSendError(null)}
          />
        </ToastViewport>
      ) : null}
    </section>
  );
}
