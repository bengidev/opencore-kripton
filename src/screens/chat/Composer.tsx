import React, { useMemo, useRef, useState } from "react";
import type { DeviceRecord } from "../../bridge/types";
import { Icon, IconButton, Popover, cx } from "../../ds";
import { useT } from "../../i18n";
import {
  COMPOSER_PLACEHOLDER,
  filterMentionCandidates,
  findMentionQuery,
  insertMention,
  type AccessMode,
  type AttachmentItem,
  type MentionCandidate,
} from "./chatState";

const WAVE_BARS = [0.35, 0.72, 0.52, 0.94, 0.64, 0.44, 0.88, 0.6, 0.76, 0.42, 0.68, 0.36];

interface AccessOption {
  value: AccessMode;
  icon: string;
  labelKey: string;
  fallbackLabel: string;
  hintKey: string;
  fallbackHint: string;
}

const ACCESS_OPTIONS: AccessOption[] = [
  {
    value: "ask",
    icon: "access-supervised",
    labelKey: "ds.composer.access.supervised",
    fallbackLabel: "Supervised",
    hintKey: "ds.composer.access.supervised_hint",
    fallbackHint: "Ask before commands and file changes.",
  },
  {
    value: "workspace",
    icon: "access-edits",
    labelKey: "ds.composer.access.edits",
    fallbackLabel: "Auto-accept edits",
    hintKey: "ds.composer.access.edits_hint",
    fallbackHint: "Apply edits, ask before other actions.",
  },
  {
    value: "full",
    icon: "access-full",
    labelKey: "ds.composer.access.full",
    fallbackLabel: "Full access",
    hintKey: "ds.composer.access.full_hint",
    fallbackHint: "Run commands and edits without asking.",
  },
];

export interface DictationStatus {
  active: boolean;
  state: string;
  text: string;
}

export interface ComposerProps {
  text: string;
  onTextChange: (nextText: string) => void;
  attachments: AttachmentItem[];
  onAddAttachment: (item: AttachmentItem) => void;
  onRemoveAttachment: (id: string) => void;
  onSend: () => void;
  onInterrupt: () => void;
  isStreaming: boolean;
  isNewChat: boolean;
  hasWallpaper?: boolean;
  accessMode: AccessMode;
  onAccessChange: (mode: AccessMode) => void;
  devices: DeviceRecord[];
  activeDeviceId: string;
  onDeviceChange: (deviceId: string) => void;
  projectName: string | null;
  onOpenProjectPicker: () => void;
  models: string[];
  selectedModel: string | null;
  onModelChange: (model: string | null) => void;
  mentionCandidates: MentionCandidate[];
  dictation: DictationStatus;
  onDictationAction: (action: "start" | "stop" | "cancel") => void;
}

function safeTranslate(
  t: (key: string) => string,
  key: string,
  fallback: string,
): string {
  const value = t(key);
  return value === key ? fallback : value;
}

function deviceIcon(kind: DeviceRecord["kind"]): string {
  if (kind === "cloud") return "cloud";
  if (kind === "remote") return "remote-server";
  return "laptop";
}

function attachmentIcon(kind: AttachmentItem["kind"]): string {
  if (kind === "image") return "gallery";
  if (kind === "quote") return "document";
  return "file-code";
}

function mentionIcon(kind: MentionCandidate["kind"]): string {
  if (kind === "chat") return "chat-round-line";
  if (kind === "attachment") return "paperclip";
  return "file-code";
}

export function Composer({
  text,
  onTextChange,
  attachments,
  onAddAttachment,
  onRemoveAttachment,
  onSend,
  onInterrupt,
  isStreaming,
  isNewChat,
  hasWallpaper = false,
  accessMode,
  onAccessChange,
  devices,
  activeDeviceId,
  onDeviceChange,
  projectName,
  onOpenProjectPicker,
  models,
  selectedModel,
  onModelChange,
  mentionCandidates,
  dictation,
  onDictationAction,
}: ComposerProps): React.JSX.Element {
  const t = useT();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [cursor, setCursor] = useState<number>(text.length);
  const [mentionIndex, setMentionIndex] = useState<number>(0);
  const [mentionDismissedAt, setMentionDismissedAt] = useState<number | null>(null);
  const [attachOpen, setAttachOpen] = useState<boolean>(false);
  const [accessOpen, setAccessOpen] = useState<boolean>(false);
  const [deviceOpen, setDeviceOpen] = useState<boolean>(false);
  const [modelOpen, setModelOpen] = useState<boolean>(false);

  const activeMention = useMemo(() => findMentionQuery(text, cursor), [text, cursor]);
  const filteredMentions = useMemo(() => {
    if (!activeMention) return [];
    return filterMentionCandidates(mentionCandidates, activeMention.query);
  }, [activeMention, mentionCandidates]);

  const mentionOpen =
    !dictation.active &&
    activeMention !== null &&
    mentionDismissedAt !== activeMention.start;

  const activeAccess =
    ACCESS_OPTIONS.find((opt) => opt.value === accessMode) ?? ACCESS_OPTIONS[2];
  const activeDevice = devices.find((d) => d.id === activeDeviceId) ?? {
    id: "local",
    name: safeTranslate(t, "shell.sidebar.local", "Local"),
    kind: "local" as const,
    os: "macos",
    online: true,
  };

  const canSend = text.trim().length > 0 || attachments.length > 0;
  const popoverSide = isNewChat ? "bottom" : "top";

  const applyMention = (candidate: MentionCandidate) => {
    const result = insertMention(text, cursor, candidate.token);
    onTextChange(result.text);
    setCursor(result.cursor);
    setMentionIndex(0);
    setMentionDismissedAt(null);
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(() => {
        const el = textareaRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(result.cursor, result.cursor);
        }
      });
    }
  };

  const handleTextareaChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const nextValue = event.currentTarget.value;
    const nextCursor = event.currentTarget.selectionStart ?? nextValue.length;
    onTextChange(nextValue);
    setCursor(nextCursor);
    setMentionIndex(0);
    setMentionDismissedAt(null);
  };

  const handleTextareaSelect = (event: React.SyntheticEvent<HTMLTextAreaElement>) => {
    setCursor(event.currentTarget.selectionStart ?? text.length);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionOpen && filteredMentions.length > 0) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setMentionIndex((prev) => (prev + 1) % filteredMentions.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setMentionIndex((prev) => (prev - 1 + filteredMentions.length) % filteredMentions.length);
        return;
      }
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        applyMention(filteredMentions[mentionIndex] ?? filteredMentions[0]);
        return;
      }
    }

    if (event.key === "Escape") {
      if (mentionOpen && activeMention) {
        event.preventDefault();
        setMentionDismissedAt(activeMention.start);
        return;
      }
      if (isStreaming) {
        event.preventDefault();
        onInterrupt();
        return;
      }
    }

    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (canSend && !isStreaming) {
        onSend();
      }
    }
  };

  const handleFileInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.currentTarget.files;
    if (!files) return;
    for (const file of Array.from(files)) {
      const isImage = file.type.startsWith("image/");
      onAddAttachment({
        id: `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
        name: file.name,
        kind: isImage ? "image" : "file",
        detail: `${Math.max(1, Math.round(file.size / 1024))} KB`,
      });
    }
    event.currentTarget.value = "";
    setAttachOpen(false);
  };

  const handleAttachQuickSample = (kind: "file" | "image") => {
    onAddAttachment({
      id: `att-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      name: kind === "image" ? "screenshot.png" : "context-note.md",
      kind,
      detail: kind === "image" ? "Image" : "Attachment",
    });
    setAttachOpen(false);
  };

  const accessLabel = safeTranslate(t, activeAccess.labelKey, activeAccess.fallbackLabel);
  const projectLabel =
    projectName ?? safeTranslate(t, "ds.composer.project.none", "No project");
  const modelLabel = selectedModel ?? safeTranslate(t, "ds.select.placeholder", "Choose…");

  return (
    <div
      className="zr-composer-wrap"
      data-docked={isNewChat ? "false" : "true"}
      data-wallpaper={hasWallpaper ? "true" : undefined}
    >
      {mentionOpen ? (
        <div
          className="zr-mention-popover"
          role="listbox"
          aria-label="Mention suggestions"
        >
          {filteredMentions.length === 0 ? (
            <div className="zr-mention-popover__empty">
              {safeTranslate(t, "ds.mention_launcher.empty.all", "Nothing to mention yet")}
            </div>
          ) : (
            filteredMentions.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={idx === mentionIndex}
                className="zr-mention-popover__row"
                data-active={idx === mentionIndex ? "true" : undefined}
                onMouseEnter={() => setMentionIndex(idx)}
                onClick={() => applyMention(item)}
              >
                <Icon name={mentionIcon(item.kind)} size={14} className="zr-mention-popover__icon" />
                <span className="zr-mention-popover__label">{item.label}</span>
                {item.subtitle ? (
                  <span className="zr-mention-popover__sub">{item.subtitle}</span>
                ) : null}
              </button>
            ))
          )}
        </div>
      ) : null}

      <div className="zr-composer" data-wallpaper={hasWallpaper ? "true" : undefined}>
        <input
          ref={fileInputRef}
          type="file"
          multiple
          hidden
          onChange={handleFileInput}
        />

        {attachments.length > 0 ? (
          <div className="zr-composer__chips" aria-label="Attachments">
            {attachments.map((att) => (
              <span key={att.id} className="zr-chip">
                <Icon name={attachmentIcon(att.kind)} size={14} className="zr-chip__icon" />
                <span className="zr-chip__label">{att.name}</span>
                <button
                  type="button"
                  className="zr-chip__remove"
                  aria-label={`Remove ${att.name}`}
                  onClick={() => onRemoveAttachment(att.id)}
                >
                  <Icon name="close-thin" size={12} />
                </button>
              </span>
            ))}
          </div>
        ) : null}

        {dictation.active ? (
          <div className="zr-dictation" role="status" aria-live="polite">
            <div className="zr-dictation__wave" aria-hidden="true">
              {WAVE_BARS.map((height, idx) => (
                <span
                  key={idx}
                  className="zr-dictation__bar"
                  style={{
                    height: `${Math.round(height * 100)}%`,
                    animationDelay: `${idx * 70}ms`,
                  }}
                />
              ))}
            </div>
            <span className="zr-dictation__label">
              {safeTranslate(t, "ds.composer.listening", "Listening")}
            </span>
          </div>
        ) : (
          <textarea
            ref={textareaRef}
            value={text}
            onChange={handleTextareaChange}
            onSelect={handleTextareaSelect}
            onKeyDown={handleKeyDown}
            rows={isNewChat ? 2 : 1}
            placeholder={COMPOSER_PLACEHOLDER}
            aria-label="Message composer"
            className="zr-composer__input"
          />
        )}

        <div className="zr-composer__toolbar">
          <div className="zr-composer__left">
            {dictation.active ? (
              <IconButton
                icon="close-thin"
                label={safeTranslate(t, "ds.composer.cancel_dictation", "Cancel dictation")}
                size="sm"
                className="zr-composer__attach"
                onClick={() => onDictationAction("cancel")}
              />
            ) : (
              <Popover
                open={attachOpen}
                onOpenChange={setAttachOpen}
                side={popoverSide}
                align="start"
                ariaLabel="Attach menu"
                contentClassName="zr-composer-menu"
                trigger={
                  <button
                    type="button"
                    aria-label={safeTranslate(t, "ds.composer.attach", "Attach")}
                    aria-expanded={attachOpen}
                    className="zr-composer__attach"
                    onClick={() => setAttachOpen((prev) => !prev)}
                  >
                    <Icon name="plus" size={16} />
                  </button>
                }
              >
                <button
                  type="button"
                  className="zr-composer-menu__item"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Icon name="paperclip" size={14} />
                  <span>{safeTranslate(t, "chat.composer.attach_files", "Attach files")}</span>
                </button>
                <button
                  type="button"
                  className="zr-composer-menu__item"
                  onClick={() => handleAttachQuickSample("file")}
                >
                  <Icon name="file-code" size={14} />
                  <span>Attach workspace note</span>
                </button>
                <button
                  type="button"
                  className="zr-composer-menu__item"
                  onClick={() => handleAttachQuickSample("image")}
                >
                  <Icon name="gallery" size={14} />
                  <span>Attach image sample</span>
                </button>
              </Popover>
            )}
          </div>

          <div className="zr-composer__right">
            {dictation.active ? (
              <button
                type="button"
                aria-label={safeTranslate(t, "ds.composer.stop_dictating", "Stop dictating")}
                className="zr-composer__send zr-composer__send--active"
                onClick={() => onDictationAction("stop")}
              >
                <Icon name="stop" size={13} />
              </button>
            ) : (
              <>
                <button
                  type="button"
                  aria-label={safeTranslate(t, "ds.composer.dictate", "Dictate")}
                  aria-pressed={dictation.active}
                  className="zr-composer__mic"
                  onClick={() => onDictationAction("start")}
                >
                  <Icon name="microphone" size={16} />
                </button>

                {isStreaming ? (
                  <button
                    type="button"
                    aria-label={safeTranslate(t, "ds.composer.stop", "Stop")}
                    className="zr-composer__send zr-composer__send--stop"
                    onClick={onInterrupt}
                  >
                    <Icon name="stop" size={12} />
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label={safeTranslate(t, "ds.composer.send_message", "Send message")}
                    disabled={!canSend}
                    className={cx("zr-composer__send", canSend && "zr-composer__send--active")}
                    onClick={onSend}
                  >
                    <Icon name="arrow-up" size={15} />
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      <div className="zr-composer-meta" data-wallpaper={hasWallpaper ? "true" : undefined}>
        <div className="zr-composer-meta__left">
          <Popover
            open={accessOpen}
            onOpenChange={setAccessOpen}
            side={popoverSide}
            align="start"
            ariaLabel={safeTranslate(t, "ds.composer.access.label", "Access")}
            contentClassName="zr-composer-menu zr-composer-menu--wide"
            trigger={
              <button
                type="button"
                className="zr-composer-meta__btn"
                aria-expanded={accessOpen}
                onClick={() => setAccessOpen((prev) => !prev)}
              >
                <Icon name={activeAccess.icon} size={13} />
                <span>{accessLabel}</span>
              </button>
            }
          >
            {ACCESS_OPTIONS.map((opt) => {
              const selected = opt.value === accessMode;
              return (
                <button
                  key={opt.value}
                  type="button"
                  className="zr-composer-menu__item zr-composer-menu__item--stack"
                  data-selected={selected ? "true" : undefined}
                  onClick={() => {
                    onAccessChange(opt.value);
                    setAccessOpen(false);
                  }}
                >
                  <span className="zr-composer-menu__row">
                    <Icon name={opt.icon} size={14} />
                    <span>{safeTranslate(t, opt.labelKey, opt.fallbackLabel)}</span>
                    {selected ? <Icon name="check" size={13} className="zr-composer-menu__check" /> : null}
                  </span>
                  <span className="zr-composer-menu__hint">
                    {safeTranslate(t, opt.hintKey, opt.fallbackHint)}
                  </span>
                </button>
              );
            })}
          </Popover>

          <div className="zr-composer-meta__location">
            <Popover
              open={deviceOpen}
              onOpenChange={setDeviceOpen}
              side={popoverSide}
              align="start"
              ariaLabel={safeTranslate(t, "ds.composer.device.label", "Device")}
              contentClassName="zr-composer-menu"
              trigger={
                <button
                  type="button"
                  className="zr-composer-meta__btn"
                  aria-expanded={deviceOpen}
                  onClick={() => setDeviceOpen((prev) => !prev)}
                >
                  <Icon name="folder" size={13} />
                  <span>{activeDevice.name}</span>
                </button>
              }
            >
              {devices.map((device) => (
                <button
                  key={device.id}
                  type="button"
                  className="zr-composer-menu__item"
                  data-selected={device.id === activeDeviceId ? "true" : undefined}
                  onClick={() => {
                    onDeviceChange(device.id);
                    setDeviceOpen(false);
                  }}
                >
                  <Icon name={deviceIcon(device.kind)} size={14} />
                  <span>{device.name}</span>
                  {device.id === activeDeviceId ? (
                    <Icon name="check" size={13} className="zr-composer-menu__check" />
                  ) : null}
                </button>
              ))}
            </Popover>

            <Icon name="alt-arrow-right" size={11} className="zr-composer-meta__sep" />

            <button
              type="button"
              className="zr-composer-meta__btn"
              onClick={onOpenProjectPicker}
            >
              <span>{projectLabel}</span>
            </button>
          </div>
        </div>

        <Popover
          open={modelOpen}
          onOpenChange={setModelOpen}
          side={popoverSide}
          align="end"
          ariaLabel="Model picker"
          contentClassName="zr-composer-menu"
          trigger={
            <button
              type="button"
              className="zr-composer-meta__btn zr-composer-meta__choose"
              aria-expanded={modelOpen}
              onClick={() => setModelOpen((prev) => !prev)}
            >
              <span>{modelLabel}</span>
            </button>
          }
        >
          {models.length === 0 ? (
            <div className="zr-composer-menu__empty">No providers configured</div>
          ) : (
            models.map((model) => (
              <button
                key={model}
                type="button"
                className="zr-composer-menu__item"
                data-selected={model === selectedModel ? "true" : undefined}
                onClick={() => {
                  onModelChange(model);
                  setModelOpen(false);
                }}
              >
                <Icon name="bot" size={14} />
                <span>{model}</span>
                {model === selectedModel ? (
                  <Icon name="check" size={13} className="zr-composer-menu__check" />
                ) : null}
              </button>
            ))
          )}
        </Popover>
      </div>
    </div>
  );
}
