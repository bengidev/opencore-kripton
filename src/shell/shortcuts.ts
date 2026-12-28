type ModifierKey = "ctrl" | "alt" | "shift" | "meta";

const MAC_MOD_ORDER: readonly ModifierKey[] = ["ctrl", "alt", "shift", "meta"];

const MAC_MOD_SYMBOLS: Record<ModifierKey, string> = {
  ctrl: "⌃",
  alt: "⌥",
  shift: "⇧",
  meta: "⌘",
};

const OTHER_MOD_LABELS: Record<ModifierKey, string> = {
  ctrl: "Ctrl",
  alt: "Alt",
  shift: "Shift",
  meta: "Super",
};

const MAC_KEY_SYMBOLS: Record<string, string> = {
  enter: "↵",
  return: "↵",
  backspace: "⌫",
  delete: "⌫",
  escape: "⎋",
  esc: "⎋",
  tab: "⇥",
  space: "␣",
  arrowup: "↑",
  arrowdown: "↓",
  arrowleft: "←",
  arrowright: "→",
};

const OTHER_KEY_LABELS: Record<string, string> = {
  enter: "Enter",
  return: "Enter",
  backspace: "Backspace",
  delete: "Delete",
  escape: "Esc",
  esc: "Esc",
  tab: "Tab",
  space: "Space",
  arrowup: "Up",
  arrowdown: "Down",
  arrowleft: "Left",
  arrowright: "Right",
};

export function detectIsMac(): boolean {
  if (typeof navigator === "undefined") {
    return true;
  }
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  const platform = nav.userAgentData?.platform ?? navigator.platform ?? navigator.userAgent ?? "";
  return /mac|iphone|ipad|ipod/i.test(platform);
}

interface ParsedShortcut {
  modifiers: Set<ModifierKey>;
  key: string;
}

function parseShortcut(combo: string, isMac: boolean): ParsedShortcut {
  const tokens = combo
    .split("+")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);

  const modifiers = new Set<ModifierKey>();
  let key = "";

  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (lower === "mod") {
      modifiers.add(isMac ? "meta" : "ctrl");
    } else if (lower === "meta" || lower === "cmd" || lower === "command") {
      modifiers.add("meta");
    } else if (lower === "ctrl" || lower === "control") {
      modifiers.add("ctrl");
    } else if (lower === "alt" || lower === "option" || lower === "opt") {
      modifiers.add("alt");
    } else if (lower === "shift") {
      modifiers.add("shift");
    } else {
      key = token;
    }
  }

  return { modifiers, key };
}

export function formatShortcut(combo: string, isMac: boolean = detectIsMac()): string {
  const { modifiers, key } = parseShortcut(combo, isMac);
  const lowerKey = key.toLowerCase();

  if (isMac) {
    const modPrefix = MAC_MOD_ORDER.filter((mod) => modifiers.has(mod))
      .map((mod) => MAC_MOD_SYMBOLS[mod])
      .join("");
    const keyLabel = MAC_KEY_SYMBOLS[lowerKey] ?? (key.length === 1 ? key.toUpperCase() : key);
    return `${modPrefix}${keyLabel}`;
  }

  const parts = MAC_MOD_ORDER.filter((mod) => modifiers.has(mod)).map(
    (mod) => OTHER_MOD_LABELS[mod],
  );
  if (key) {
    parts.push(OTHER_KEY_LABELS[lowerKey] ?? (key.length === 1 ? key.toUpperCase() : key));
  }
  return parts.join("+");
}

export function matchesShortcut(
  event: KeyboardEvent,
  combo: string,
  isMac: boolean = detectIsMac(),
): boolean {
  const { modifiers, key } = parseShortcut(combo, isMac);
  if (event.metaKey !== modifiers.has("meta")) return false;
  if (event.ctrlKey !== modifiers.has("ctrl")) return false;
  if (event.altKey !== modifiers.has("alt")) return false;
  if (event.shiftKey !== modifiers.has("shift")) return false;
  if (!key || !event.key) return false;
  return event.key.toLowerCase() === key.toLowerCase();
}
