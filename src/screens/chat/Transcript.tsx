import React, { useEffect, useMemo, useRef, useState } from "react";
import { useBridge } from "../../bridge/client";
import type { ChatMessage, ChatToolCall } from "../../bridge/types";
import { Badge, Icon, ScrollArea } from "../../ds";
import { useT } from "../../i18n";
import { parseMarkdownBlocks, parseMermaidEdges, tokenizeCode } from "./chatState";

function safeTranslate(
  t: (key: string) => string,
  key: string,
  fallback: string,
): string {
  const value = t(key);
  return value === key ? fallback : value;
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIndex = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code key={`ic-${keyIndex}`} className="zr-md__inline-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(<strong key={`b-${keyIndex}`}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(<em key={`i-${keyIndex}`}>{token.slice(1, -1)}</em>);
    }
    lastIndex = match.index + token.length;
    keyIndex += 1;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function CodeBlock({ lang, code }: { lang: string; code: string }): React.JSX.Element {
  const t = useT();
  const [copied, setCopied] = useState<boolean>(false);
  const tokens = useMemo(() => tokenizeCode(code), [code]);

  const handleCopy = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(code).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <div className="zr-code">
      <div className="zr-code__header">
        <span className="zr-code__lang">{lang}</span>
        <button type="button" className="zr-code__copy" onClick={handleCopy}>
          <Icon name={copied ? "check" : "copy"} size={13} />
          <span>
            {copied
              ? safeTranslate(t, "ds.markdown.copied", "Copied")
              : safeTranslate(t, "ds.markdown.copy_code", "Copy code")}
          </span>
        </button>
      </div>
      <pre className="zr-code__pre">
        <code>
          {tokens.map((tok, idx) => (
            <span key={idx} className={`zr-code__tok zr-code__tok--${tok.kind}`}>
              {tok.value}
            </span>
          ))}
        </code>
      </pre>
    </div>
  );
}

function MermaidCard({ code }: { code: string }): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const [showSource, setShowSource] = useState<boolean>(false);
  const [renderMeta, setRenderMeta] = useState<{ ready: boolean; hasSvg: boolean }>({
    ready: false,
    hasSvg: false,
  });

  useEffect(() => {
    let cancelled = false;
    bridge
      .call<{ svg?: string; source?: string }>("mermaid.render", { source: code })
      .then((res) => {
        if (!cancelled) {
          setRenderMeta({
            ready: true,
            hasSvg: Boolean(res && typeof res.svg === "string" && res.svg.trim().length > 0),
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRenderMeta({ ready: true, hasSvg: false });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [bridge, code]);

  const edges = useMemo(() => parseMermaidEdges(code), [code]);

  return (
    <div className="zr-mermaid" data-rendered={renderMeta.ready ? "true" : "false"}>
      <div className="zr-mermaid__header">
        <span className="zr-mermaid__title">
          <Icon name="widget" size={14} />
          <span>{safeTranslate(t, "ds.mermaid.name", "Mermaid diagram")}</span>
        </span>
        <button
          type="button"
          className="zr-mermaid__toggle"
          onClick={() => setShowSource((prev) => !prev)}
        >
          {showSource
            ? safeTranslate(t, "ds.mermaid.show_diagram", "Show diagram")
            : safeTranslate(t, "ds.mermaid.show_source", "Show source")}
        </button>
      </div>

      {showSource ? (
        <pre className="zr-mermaid__source">
          <code>{code}</code>
        </pre>
      ) : (
        <div className="zr-mermaid__canvas">
          {edges.length > 0 ? (
            <div className="zr-mermaid__flow" aria-label="Diagram preview">
              {edges.map((edge, idx) => (
                <div key={idx} className="zr-mermaid__edge">
                  <span className="zr-mermaid__node">{edge.from}</span>
                  <Icon name="alt-arrow-right" size={12} className="zr-mermaid__arrow" />
                  <span className="zr-mermaid__node">{edge.to}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="zr-mermaid__placeholder">
              {renderMeta.hasSvg ? "Diagram rendered" : "Diagram preview placeholder"}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function MarkdownContent({ content }: { content: string }): React.JSX.Element {
  const blocks = useMemo(() => parseMarkdownBlocks(content), [content]);

  return (
    <div className="zr-md">
      {blocks.map((block, idx) => {
        switch (block.type) {
          case "heading": {
            const cls = `zr-md__h${block.level}`;
            if (block.level === 1) return <h2 key={idx} className={cls}>{renderInlineMarkdown(block.text)}</h2>;
            if (block.level === 2) return <h3 key={idx} className={cls}>{renderInlineMarkdown(block.text)}</h3>;
            return <h4 key={idx} className={cls}>{renderInlineMarkdown(block.text)}</h4>;
          }
          case "paragraph":
            return (
              <p key={idx} className="zr-md__p">
                {renderInlineMarkdown(block.text)}
              </p>
            );
          case "code":
            return <CodeBlock key={idx} lang={block.lang} code={block.code} />;
          case "mermaid":
            return <MermaidCard key={idx} code={block.code} />;
          case "blockquote":
            return (
              <blockquote key={idx} className="zr-md__quote">
                {renderInlineMarkdown(block.text)}
              </blockquote>
            );
          case "list": {
            const ListTag = block.ordered ? "ol" : "ul";
            return (
              <ListTag key={idx} className="zr-md__list">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx}>{renderInlineMarkdown(item)}</li>
                ))}
              </ListTag>
            );
          }
          case "hr":
            return <hr key={idx} className="zr-md__hr" />;
        }
      })}
    </div>
  );
}

function ToolCallCard({ tool }: { tool: ChatToolCall }): React.JSX.Element {
  const [expanded, setExpanded] = useState<boolean>(false);
  const statusIcon =
    tool.status === "error"
      ? "status-failed"
      : tool.status === "running"
        ? "status-working"
        : "status-done";
  const tone =
    tool.status === "error" ? "danger" : tool.status === "running" ? "accent" : "success";

  return (
    <div className="zr-disclosure" data-status={tool.status}>
      <button
        type="button"
        className="zr-disclosure__trigger"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
      >
        <span className="zr-disclosure__lead">
          <Icon name={statusIcon} size={14} className={`zr-disclosure__status--${tool.status}`} />
          <Icon name="terminal" size={13} className="zr-disclosure__icon" />
          <span className="zr-disclosure__name">{tool.name}</span>
          <span className="zr-disclosure__summary">{tool.summary}</span>
        </span>
        <span className="zr-disclosure__trail">
          <Badge tone={tone} size="sm">
            {tool.status}
          </Badge>
          <Icon name={expanded ? "alt-arrow-up" : "alt-arrow-down"} size={13} />
        </span>
      </button>
      {expanded && tool.output ? (
        <pre className="zr-disclosure__body">
          <code>{tool.output}</code>
        </pre>
      ) : null}
    </div>
  );
}

function ThinkingCard({
  streaming,
  hasToolCalls,
}: {
  streaming: boolean;
  hasToolCalls: boolean;
}): React.JSX.Element {
  const t = useT();
  const [expanded, setExpanded] = useState<boolean>(false);

  return (
    <div className="zr-disclosure zr-disclosure--thinking">
      <button
        type="button"
        className="zr-disclosure__trigger"
        aria-expanded={expanded}
        onClick={() => setExpanded((prev) => !prev)}
      >
        <span className="zr-disclosure__lead">
          <Icon name="lightbulb-minimalistic" size={14} className="zr-disclosure__icon" />
          <span className="zr-disclosure__name">
            {safeTranslate(t, "ds.working.words.thinking", "Thinking")}
          </span>
          {streaming ? (
            <span className="zr-disclosure__summary">Working…</span>
          ) : null}
        </span>
        <Icon name={expanded ? "alt-arrow-up" : "alt-arrow-down"} size={13} />
      </button>
      {expanded ? (
        <div className="zr-disclosure__body zr-disclosure__body--prose">
          {streaming
            ? "Streaming response deltas from the local bridge provider."
            : hasToolCalls
              ? "Inspected workspace context and completed tool calls before replying."
              : "Prepared response from local workspace context."}
        </div>
      ) : null}
    </div>
  );
}

function MessageCopyButton({ content }: { content: string }): React.JSX.Element {
  const t = useT();
  const [copied, setCopied] = useState<boolean>(false);

  const handleCopy = () => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(content).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1400);
  };

  return (
    <button
      type="button"
      className="zr-msg__action"
      aria-label={safeTranslate(t, "ds.transcript.copy_message", "Copy message")}
      onClick={handleCopy}
    >
      <Icon name={copied ? "check" : "copy"} size={13} />
      <span>
        {copied
          ? safeTranslate(t, "ds.markdown.copied", "Copied")
          : safeTranslate(t, "ds.transcript.copy_message", "Copy message")}
      </span>
    </button>
  );
}

export interface TranscriptProps {
  messages: ChatMessage[];
}

export function Transcript({ messages }: TranscriptProps): React.JSX.Element {
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (endRef.current && typeof endRef.current.scrollIntoView === "function") {
      endRef.current.scrollIntoView({ block: "end" });
    }
  }, [messages.length, messages[messages.length - 1]?.content]);

  return (
    <ScrollArea orientation="vertical" className="zr-transcript" aria-label="Conversation">
      <div className="zr-transcript__inner">
        {messages.map((message) => {
          if (message.role === "user") {
            return (
              <article key={message.id} className="zr-msg zr-msg--user">
                <div className="zr-msg__bubble">{message.content}</div>
              </article>
            );
          }

          if (message.role === "system") {
            return (
              <article key={message.id} className="zr-msg zr-msg--system">
                <p>{message.content}</p>
              </article>
            );
          }

          const hasTools = Boolean(message.toolCalls && message.toolCalls.length > 0);
          const showThinking = Boolean(message.streaming || hasTools);

          return (
            <article
              key={message.id}
              className="zr-msg zr-msg--assistant"
              data-streaming={message.streaming ? "true" : undefined}
            >
              {showThinking ? (
                <ThinkingCard streaming={Boolean(message.streaming)} hasToolCalls={hasTools} />
              ) : null}

              {message.toolCalls && message.toolCalls.length > 0 ? (
                <div className="zr-msg__tools">
                  {message.toolCalls.map((tool) => (
                    <ToolCallCard key={tool.id} tool={tool} />
                  ))}
                </div>
              ) : null}

              {message.content ? (
                <MarkdownContent content={message.content} />
              ) : message.streaming ? (
                <div className="zr-msg__streaming-placeholder">
                  <span className="zr-transcript__spinner" aria-hidden="true" />
                  <span>Generating…</span>
                </div>
              ) : null}

              {!message.streaming && message.content ? (
                <div className="zr-msg__actions">
                  <MessageCopyButton content={message.content} />
                </div>
              ) : null}
            </article>
          );
        })}
        <div ref={endRef} />
      </div>
    </ScrollArea>
  );
}
