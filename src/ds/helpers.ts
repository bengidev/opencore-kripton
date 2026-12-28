export type IconCategory = "ui" | "mcp" | "registry" | "files";
export type IconTheme = "dark" | "light";
export type IconKind = "file" | "folder";

export interface ResolveIconOptions {
  category?: IconCategory;
  theme?: IconTheme;
  kind?: IconKind;
}

const KNOWN_CATEGORIES = new Set<string>(["ui", "mcp", "registry", "files"]);

function sanitizeSegments(raw: string): string[] {
  return raw
    .replace(/\\/g, "/")
    .split("/")
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part !== "." && part !== "..");
}

function stripSvgExtension(name: string): string {
  return name.toLowerCase().endsWith(".svg") ? name.slice(0, -4) : name;
}

/**
 * Resolves a logical icon name into a normalized `/kripton-assets/icons/...` URL
 * with zero duplicate slashes and no path traversal segments.
 */
export function resolveIconPath(name: string, options: ResolveIconOptions = {}): string {
  const parts = sanitizeSegments(name);

  if (parts[0] === "kripton-assets") {
    parts.shift();
  }
  if (parts[0] === "icons") {
    parts.shift();
  }

  if (parts.length === 0) {
    return "/kripton-assets/icons/ui/info-circle.svg";
  }

  const lastIndex = parts.length - 1;
  parts[lastIndex] = stripSvgExtension(parts[lastIndex]);

  const first = parts[0];
  let category: IconCategory;
  let rest: string[];

  if (KNOWN_CATEGORIES.has(first) && parts.length > 1) {
    category = first as IconCategory;
    rest = parts.slice(1);
  } else {
    category = options.category ?? "ui";
    rest = parts;
  }

  if (category === "files") {
    if (
      rest.length >= 3 &&
      (rest[0] === "dark" || rest[0] === "light") &&
      (rest[1] === "files" || rest[1] === "folders")
    ) {
      return `/kripton-assets/icons/files/${rest.join("/")}.svg`;
    }

    const theme: IconTheme = options.theme ?? "dark";
    const fileName = rest[rest.length - 1];
    const kindDir =
      options.kind === "folder" || (options.kind === undefined && fileName.startsWith("folder-"))
        ? "folders"
        : "files";
    const cleanName = rest.length > 1 && (rest[0] === "files" || rest[0] === "folders")
      ? rest.slice(1)
      : rest;
    return `/kripton-assets/icons/files/${theme}/${kindDir}/${cleanName.join("/")}.svg`;
  }

  return `/kripton-assets/icons/${category}/${rest.join("/")}.svg`;
}

/**
 * Multi-color icon sets (`files/` and `mcp/`) render via `<img>`,
 * while monochrome sets (`ui/` and `registry/`) render via CSS `mask-image`.
 */
export function isColorIcon(iconPath: string): boolean {
  return iconPath.includes("/icons/files/") || iconPath.includes("/icons/mcp/");
}

export function clampSplitWidth(value: number, min: number, max: number): number {
  const lo = Math.min(min, max);
  const hi = Math.max(min, max);
  if (!Number.isFinite(value)) {
    return lo;
  }
  return Math.min(hi, Math.max(lo, value));
}

export function computeResizedWidth(
  side: "left" | "right",
  startWidth: number,
  deltaX: number,
  min: number,
  max: number,
): number {
  const next = side === "left" ? startWidth + deltaX : startWidth - deltaX;
  return clampSplitWidth(next, min, max);
}

export function getAvatarInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0);
  if (words.length === 0) {
    return "?";
  }
  if (words.length === 1) {
    return words[0].slice(0, 1).toUpperCase();
  }
  return `${words[0][0]}${words[words.length - 1][0]}`.toUpperCase();
}

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

export type EscapeHandler = () => void;

export interface EscapeStackController {
  push: (handler: EscapeHandler) => () => void;
  dispatch: () => boolean;
  size: () => number;
}

/**
 * LIFO Escape stack so nested overlays (Modal, Popover, ContextMenu, Select, Tooltip)
 * close strictly from innermost/most-recently-opened outward.
 */
export function createEscapeStack(): EscapeStackController {
  const stack: Array<{ handler: EscapeHandler }> = [];

  return {
    push(handler: EscapeHandler): () => void {
      const entry = { handler };
      stack.push(entry);
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        const idx = stack.indexOf(entry);
        if (idx !== -1) {
          stack.splice(idx, 1);
        }
      };
    },
    dispatch(): boolean {
      const top = stack[stack.length - 1];
      if (!top) {
        return false;
      }
      top.handler();
      return true;
    },
    size(): number {
      return stack.length;
    },
  };
}

const globalEscapeStack = createEscapeStack();
let globalEscapeListenerCount = 0;

function handleGlobalEscape(event: KeyboardEvent): void {
  if (event.key !== "Escape" || event.defaultPrevented) {
    return;
  }
  if (globalEscapeStack.dispatch()) {
    event.preventDefault();
  }
}

export function registerEscapeHandler(handler: EscapeHandler): () => void {
  const remove = globalEscapeStack.push(handler);
  const canListen = typeof document !== "undefined";
  if (canListen) {
    if (globalEscapeListenerCount === 0) {
      document.addEventListener("keydown", handleGlobalEscape);
    }
    globalEscapeListenerCount += 1;
  }

  let disposed = false;
  return () => {
    if (disposed) return;
    disposed = true;
    remove();
    if (canListen) {
      globalEscapeListenerCount = Math.max(0, globalEscapeListenerCount - 1);
      if (globalEscapeListenerCount === 0) {
        document.removeEventListener("keydown", handleGlobalEscape);
      }
    }
  };
}
