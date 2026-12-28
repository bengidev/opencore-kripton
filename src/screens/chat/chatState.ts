import type { SessionRecord } from "../../bridge/types.ts";
import { MOTION_CONSTANTS } from "../../theme/generated/tokens.ts";

export const DOCK_CONSTANTS = {
  GAP: 8,
  FOOTER: 32,
  REST: 81,
  TITLE_H: 38,
  LIFT: 48,
  SIDES: 32,
  HERO_OFFSET: -29,
  PAGE_PAD: 40,
} as const;

export const COMPOSER_PLACEHOLDER = "Ask anything, @ to mention...";

export type AccessMode = "full" | "workspace" | "ask";

export interface MentionQuery {
  query: string;
  start: number;
  end: number;
}

export interface MentionCandidate {
  id: string;
  label: string;
  token: string;
  kind: "file" | "chat" | "attachment";
  subtitle?: string;
}

export interface AttachmentItem {
  id: string;
  name: string;
  kind: "file" | "image" | "quote";
  detail?: string;
}

export interface LaneItem {
  id: string;
  title: string;
  kind: "main" | "subagent";
  status?: SessionRecord["status"];
}

export interface LanesResolution {
  rootId: string | null;
  activeId: string | null;
  lanes: LaneItem[];
}

export type ParsedMarkdownBlock =
  | { type: "heading"; level: 1 | 2 | 3; text: string }
  | { type: "paragraph"; text: string }
  | { type: "code"; lang: string; code: string }
  | { type: "mermaid"; code: string }
  | { type: "blockquote"; text: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "hr" };

export type CodeTokenKind =
  | "plain"
  | "keyword"
  | "string"
  | "comment"
  | "number"
  | "function"
  | "type"
  | "operator"
  | "punctuation";

export interface CodeToken {
  kind: CodeTokenKind;
  value: string;
}

export interface MermaidEdgePreview {
  from: string;
  to: string;
}

const DEFAULT_GLIDE_MS = 260;

export function getComposerGlideMs(reducedMotion: boolean): number {
  if (reducedMotion) {
    return 0;
  }
  const tokenValue = Number(MOTION_CONSTANTS["motion.composer.glide.duration_ms"]);
  return Number.isFinite(tokenValue) && tokenValue >= 0 ? tokenValue : DEFAULT_GLIDE_MS;
}

export function getComposerDockOffsetPx(isNewChat: boolean): number {
  return isNewChat ? DOCK_CONSTANTS.HERO_OFFSET : 0;
}

export interface DictationAnchor {
  prefix: string;
  suffix: string;
}

export function isSessionStreaming(
  messages: ReadonlyArray<{ streaming?: boolean }>,
): boolean {
  return messages.some((message) => Boolean(message.streaming));
}

export function applyDictationTranscript(
  currentText: string,
  transcript: string,
  anchor: DictationAnchor | null,
): { text: string; anchor: DictationAnchor } {
  const nextAnchor: DictationAnchor = anchor ?? {
    prefix: currentText,
    suffix: "",
  };
  const separator =
    nextAnchor.prefix.length > 0 && transcript.length > 0 && !/\s$/.test(nextAnchor.prefix)
      ? " "
      : "";
  return {
    text: `${nextAnchor.prefix}${separator}${transcript}${nextAnchor.suffix}`,
    anchor: nextAnchor,
  };
}

export function isNewChatState(
  sessionId: string | null,
  messages: ReadonlyArray<{ id: string }>,
): boolean {
  if (!sessionId && messages.length === 0) {
    return true;
  }
  return messages.length === 0;
}

export function findMentionQuery(text: string, cursor: number): MentionQuery | null {
  const safeCursor = Math.max(0, Math.min(cursor, text.length));
  const before = text.slice(0, safeCursor);
  const atIndex = before.lastIndexOf("@");
  if (atIndex === -1) {
    return null;
  }
  const charBefore = atIndex > 0 ? before[atIndex - 1] : "";
  if (charBefore && !/\s/.test(charBefore)) {
    return null;
  }
  const query = before.slice(atIndex + 1);
  if (/\s/.test(query)) {
    return null;
  }
  return {
    query,
    start: atIndex,
    end: safeCursor,
  };
}

export function filterMentionCandidates(
  candidates: ReadonlyArray<MentionCandidate>,
  query: string,
): MentionCandidate[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return candidates.slice();
  }
  return candidates.filter((item) => {
    const haystack = `${item.label} ${item.token} ${item.subtitle ?? ""}`.toLowerCase();
    return haystack.includes(normalized);
  });
}

export function insertMention(
  text: string,
  cursor: number,
  token: string,
): { text: string; cursor: number } {
  const safeCursor = Math.max(0, Math.min(cursor, text.length));
  const normalizedToken = token.startsWith("@") ? token : `@${token}`;
  const active = findMentionQuery(text, safeCursor);

  if (active) {
    const prefix = text.slice(0, active.start);
    const suffix = text.slice(active.end);
    if (suffix.startsWith(" ")) {
      const inserted = `${normalizedToken} `;
      return {
        text: `${prefix}${inserted}${suffix.slice(1)}`,
        cursor: prefix.length + inserted.length,
      };
    }
    const inserted = `${normalizedToken} `;
    return {
      text: `${prefix}${inserted}${suffix}`,
      cursor: prefix.length + inserted.length,
    };
  }

  const prefix = text.slice(0, safeCursor);
  const suffix = text.slice(safeCursor);
  const needsLeadingSpace = prefix.length > 0 && !/\s$/.test(prefix);
  const needsTrailingSpace = suffix.length === 0 || !/^\s/.test(suffix);
  const inserted = `${needsLeadingSpace ? " " : ""}${normalizedToken}${needsTrailingSpace ? " " : ""}`;
  return {
    text: `${prefix}${inserted}${suffix}`,
    cursor: prefix.length + inserted.length + (needsTrailingSpace ? 0 : 1),
  };
}

export function buildLanes(
  activeSessionId: string | null,
  sessions: ReadonlyArray<SessionRecord>,
): LanesResolution {
  if (!activeSessionId) {
    return { rootId: null, activeId: null, lanes: [] };
  }

  const activeSession = sessions.find((s) => s.id === activeSessionId);
  if (!activeSession) {
    return { rootId: null, activeId: activeSessionId, lanes: [] };
  }

  const rootId = activeSession.parentSessionId ?? activeSession.id;
  const rootSession = sessions.find((s) => s.id === rootId) ?? activeSession;
  const children = sessions
    .filter((s) => !s.archived && s.parentSessionId === rootId)
    .slice()
    .sort((a, b) => a.createdAt - b.createdAt);

  if (children.length === 0) {
    return { rootId, activeId: activeSessionId, lanes: [] };
  }

  const lanes: LaneItem[] = [
    {
      id: rootSession.id,
      title: rootSession.title,
      kind: "main",
      status: rootSession.status,
    },
    ...children.map((child) => ({
      id: child.id,
      title: child.title,
      kind: "subagent" as const,
      status: child.status,
    })),
  ];

  return {
    rootId,
    activeId: activeSessionId,
    lanes,
  };
}

export function switchLane(lanes: ReadonlyArray<LaneItem>, targetLaneId: string): string | null {
  if (lanes.length === 0) {
    return null;
  }
  const found = lanes.find((lane) => lane.id === targetLaneId);
  return found ? found.id : lanes[0].id;
}

export function parseMarkdownBlocks(markdown: string): ParsedMarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: ParsedMarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code / mermaid blocks
    const fenceMatch = /^```([^\s`]*)/.exec(trimmed);
    if (fenceMatch) {
      const lang = fenceMatch[1].toLowerCase();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) {
        i += 1;
      }
      const code = codeLines.join("\n");
      if (lang === "mermaid") {
        blocks.push({ type: "mermaid", code });
      } else {
        blocks.push({ type: "code", lang: lang || "text", code });
      }
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,3})\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      blocks.push({ type: "heading", level, text: headingMatch[2].trim() });
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i += 1;
      }
      blocks.push({ type: "blockquote", text: quoteLines.join("\n") });
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ""));
        i += 1;
      }
      blocks.push({ type: "list", ordered: false, items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ""));
        i += 1;
      }
      blocks.push({ type: "list", ordered: true, items });
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (i < lines.length) {
      const current = lines[i].trim();
      if (
        !current ||
        current.startsWith("```") ||
        /^#{1,3}\s+/.test(current) ||
        current.startsWith(">") ||
        /^[-*]\s+/.test(current) ||
        /^\d+\.\s+/.test(current) ||
        /^(-{3,}|\*{3,}|_{3,})$/.test(current)
      ) {
        break;
      }
      paraLines.push(lines[i]);
      i += 1;
    }
    blocks.push({ type: "paragraph", text: paraLines.join("\n") });
  }

  return blocks;
}

const CODE_KEYWORDS = new Set([
  "as",
  "async",
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "default",
  "else",
  "enum",
  "export",
  "extends",
  "false",
  "finally",
  "fn",
  "for",
  "from",
  "function",
  "if",
  "import",
  "in",
  "interface",
  "let",
  "match",
  "new",
  "null",
  "of",
  "pub",
  "return",
  "struct",
  "switch",
  "throw",
  "true",
  "try",
  "type",
  "typeof",
  "undefined",
  "var",
  "void",
  "while",
]);

function pushToken(tokens: CodeToken[], kind: CodeTokenKind, value: string): void {
  if (!value) return;
  const prev = tokens[tokens.length - 1];
  if (prev && prev.kind === kind) {
    prev.value += value;
  } else {
    tokens.push({ kind, value });
  }
}

export function tokenizeCode(code: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  let i = 0;

  while (i < code.length) {
    const ch = code[i];
    const next = code[i + 1] ?? "";

    // Line comments
    if ((ch === "/" && next === "/") || (ch === "#" && (i === 0 || code[i - 1] === "\n"))) {
      let end = code.indexOf("\n", i);
      if (end === -1) end = code.length;
      pushToken(tokens, "comment", code.slice(i, end));
      i = end;
      continue;
    }

    // Block comments
    if (ch === "/" && next === "*") {
      const end = code.indexOf("*/", i + 2);
      const stop = end === -1 ? code.length : end + 2;
      pushToken(tokens, "comment", code.slice(i, stop));
      i = stop;
      continue;
    }

    // Strings
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      let j = i + 1;
      while (j < code.length) {
        if (code[j] === "\\") {
          j += 2;
          continue;
        }
        if (code[j] === quote) {
          j += 1;
          break;
        }
        j += 1;
      }
      pushToken(tokens, "string", code.slice(i, j));
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch)) {
      let j = i + 1;
      while (j < code.length && /[0-9._a-fA-FxXoObB]/.test(code[j])) {
        j += 1;
      }
      pushToken(tokens, "number", code.slice(i, j));
      i = j;
      continue;
    }

    // Identifiers / keywords / types / functions
    if (/[A-Za-z_$]/.test(ch)) {
      let j = i + 1;
      while (j < code.length && /[A-Za-z0-9_$]/.test(code[j])) {
        j += 1;
      }
      const word = code.slice(i, j);
      if (CODE_KEYWORDS.has(word)) {
        pushToken(tokens, "keyword", word);
      } else if (code[j] === "(") {
        pushToken(tokens, "function", word);
      } else if (/^[A-Z]/.test(word)) {
        pushToken(tokens, "type", word);
      } else {
        pushToken(tokens, "plain", word);
      }
      i = j;
      continue;
    }

    // Operators
    if ("=+-*/<>!&|?:%~".includes(ch)) {
      pushToken(tokens, "operator", ch);
      i += 1;
      continue;
    }

    // Punctuation
    if ("()[]{}.,;".includes(ch)) {
      pushToken(tokens, "punctuation", ch);
      i += 1;
      continue;
    }

    pushToken(tokens, "plain", ch);
    i += 1;
  }

  return tokens;
}

function cleanMermaidLabel(raw: string): string {
  return raw
    .trim()
    .replace(/\[([^\]]+)\]/g, " ($1)")
    .replace(/\{([^}]+)\}/g, " ($1)")
    .replace(/^["']|["']$/g, "")
    .trim();
}

export function parseMermaidEdges(source: string): MermaidEdgePreview[] {
  const edges: MermaidEdgePreview[] = [];
  for (const line of source.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("%%")) continue;
    const match = /^(.+?)\s*(?:-->|==>|\.\.>|->)\s*(.+)$/.exec(trimmed);
    if (!match) continue;
    const from = cleanMermaidLabel(match[1]);
    const to = cleanMermaidLabel(match[2].replace(/^\|[^|]*\|\s*/, ""));
    if (from && to) {
      edges.push({ from, to });
    }
    if (edges.length >= 6) break;
  }
  return edges;
}
