export type SettingsGroupId =
  | "general"
  | "appearance"
  | "workspace"
  | "agents"
  | "account"
  | "system";

export interface SettingsGroupMeta {
  readonly id: SettingsGroupId;
  readonly label: string;
}

export interface SettingsSectionMeta {
  readonly id: string;
  readonly group: SettingsGroupId;
  readonly icon: string;
  readonly titleKey: string;
  readonly termsKey?: string;
  readonly extraTermsKeys?: readonly string[];
  readonly fallbackTitle?: string;
  readonly fallbackTerms?: string;
}

export const SETTINGS_GROUPS: ReadonlyArray<SettingsGroupMeta> = [
  { id: "general", label: "General" },
  { id: "appearance", label: "Appearance" },
  { id: "workspace", label: "Workspace" },
  { id: "agents", label: "Agents & Tools" },
  { id: "account", label: "Account & Cloud" },
  { id: "system", label: "System" },
];

export const SETTINGS_SECTION_META: ReadonlyArray<SettingsSectionMeta> = [
  // General
  {
    id: "general",
    group: "general",
    icon: "settings-minimalistic",
    titleKey: "settings.general.title",
    termsKey: "settings.general.terms",
  },
  {
    id: "prefs",
    group: "general",
    icon: "tuning",
    titleKey: "settings.prefs.title",
    termsKey: "settings.prefs.terms",
    fallbackTitle: "Preferences",
    fallbackTerms: "defaults timing delay send browser links naming",
  },
  {
    id: "search",
    group: "general",
    icon: "search",
    titleKey: "settings.search.title",
    termsKey: "settings.search.terms",
    fallbackTitle: "Search",
    fallbackTerms: "find query index filter settings",
  },
  {
    id: "notifications",
    group: "general",
    icon: "bell",
    titleKey: "settings.notifications.title",
    termsKey: "settings.notifications.terms",
  },
  {
    id: "shortcuts",
    group: "general",
    icon: "keyboard",
    titleKey: "settings.shortcuts.title",
    termsKey: "settings.shortcuts.terms",
  },
  {
    id: "voice",
    group: "general",
    icon: "microphone",
    titleKey: "settings.voice.title",
    termsKey: "settings.voice.terms",
  },

  // Appearance
  {
    id: "appearance",
    group: "appearance",
    icon: "palette",
    titleKey: "settings.appearance.title",
    termsKey: "settings.appearance.terms",
    extraTermsKeys: ["settings.appearance.effect.terms"],
    fallbackTerms:
      "texture clean grain dither halftone smoke ribbed glass silk pixel liquid metal thread",
  },
  {
    id: "wallpaper",
    group: "appearance",
    icon: "gallery",
    titleKey: "settings.appearance.wallpaper.label",
    termsKey: "settings.appearance.wallpaper.terms",
    fallbackTitle: "Wallpaper",
    fallbackTerms: "background image picture scene parallax shuffle",
  },

  // Workspace
  {
    id: "files",
    group: "workspace",
    icon: "folder",
    titleKey: "settings.files.title",
    termsKey: "settings.files.terms",
  },
  {
    id: "projects",
    group: "workspace",
    icon: "folder-with-files",
    titleKey: "settings.projects.title",
    termsKey: "settings.projects.terms",
  },
  {
    id: "shell",
    group: "workspace",
    icon: "terminal",
    titleKey: "settings.shell.title",
    termsKey: "settings.shell.terms",
    fallbackTitle: "Shell",
    fallbackTerms: "terminal command path environment",
  },
  {
    id: "appshots",
    group: "workspace",
    icon: "monitor",
    titleKey: "settings.appshots.title",
    termsKey: "settings.appshots.terms",
  },
  {
    id: "browser",
    group: "workspace",
    icon: "global",
    titleKey: "settings.browser.title",
    termsKey: "settings.browser.terms",
  },
  {
    id: "browser_history",
    group: "workspace",
    icon: "clock-circle",
    titleKey: "settings.browser_history.title",
    termsKey: "settings.browser_history.terms",
    fallbackTitle: "History",
    fallbackTerms: "browser visited pages urls history",
  },
  {
    id: "activity",
    group: "workspace",
    icon: "inbox",
    titleKey: "settings.activity.title",
    termsKey: "settings.activity.terms",
  },
  {
    id: "archived",
    group: "workspace",
    icon: "archive-minimalistic",
    titleKey: "settings.archived.title",
    termsKey: "settings.archived.terms",
    fallbackTitle: "Archived",
    fallbackTerms: "archived hidden restore sessions delete",
  },

  // Agents & Tools
  {
    id: "providers",
    group: "agents",
    icon: "bot",
    titleKey: "settings.providers.title",
    termsKey: "settings.providers.terms",
  },
  {
    id: "mcp",
    group: "agents",
    icon: "plug-circle",
    titleKey: "settings.mcp.title",
    termsKey: "settings.mcp.terms",
  },
  {
    id: "devices",
    group: "agents",
    icon: "laptop",
    titleKey: "settings.devices.title",
    termsKey: "settings.devices.terms",
  },

  // Account & Cloud
  {
    id: "profile",
    group: "account",
    icon: "user-rounded",
    titleKey: "settings.profile.title",
    termsKey: "settings.profile.terms",
  },
  {
    id: "members",
    group: "account",
    icon: "users-group-rounded",
    titleKey: "settings.members.title",
    termsKey: "settings.members.terms",
  },
  {
    id: "cloud",
    group: "account",
    icon: "cloud",
    titleKey: "settings.cloud.title",
    termsKey: "settings.cloud.terms",
  },
  {
    id: "billing",
    group: "account",
    icon: "wallet",
    titleKey: "settings.billing.title",
    termsKey: "settings.billing.terms",
  },

  // System
  {
    id: "engine",
    group: "system",
    icon: "restart",
    titleKey: "settings.engine.title",
    termsKey: "settings.engine.terms",
    fallbackTitle: "Engine",
    fallbackTerms: "runtime daemon restart status local version",
  },
  {
    id: "store",
    group: "system",
    icon: "widget",
    titleKey: "settings.store.title",
    termsKey: "settings.store.terms",
    fallbackTitle: "Store",
    fallbackTerms: "storage persistence cache local data",
  },
  {
    id: "about",
    group: "system",
    icon: "info-circle",
    titleKey: "settings.about.title",
    termsKey: "settings.about.terms",
  },
];

function translateWithFallback(
  t: (k: string) => string,
  key: string | undefined,
  fallback: string | undefined,
): string {
  if (key) {
    const resolved = t(key);
    if (resolved && resolved !== key) {
      return resolved;
    }
  }
  return fallback ?? "";
}

export function resolveSectionTitle(
  section: Pick<SettingsSectionMeta, "id" | "titleKey" | "fallbackTitle">,
  t: (k: string) => string,
): string {
  return translateWithFallback(t, section.titleKey, section.fallbackTitle ?? section.id);
}

export function resolveSectionTerms(
  section: Pick<SettingsSectionMeta, "termsKey" | "extraTermsKeys" | "fallbackTerms">,
  t: (k: string) => string,
): string {
  const parts: string[] = [];
  const primary = translateWithFallback(t, section.termsKey, section.fallbackTerms);
  if (primary) parts.push(primary);
  if (section.extraTermsKeys) {
    for (const key of section.extraTermsKeys) {
      const extra = translateWithFallback(t, key, undefined);
      if (extra) parts.push(extra);
    }
  }
  return parts.join(" ");
}

export function filterSettingsSections<
  T extends Pick<SettingsSectionMeta, "id" | "titleKey" | "termsKey" | "extraTermsKeys"> & {
    fallbackTitle?: string;
    fallbackTerms?: string;
  },
>(sections: ReadonlyArray<T>, query: string, t: (k: string) => string): T[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) {
    return [...sections];
  }
  const tokens = trimmed.split(/\s+/).filter(Boolean);

  return sections.filter((section) => {
    const title = resolveSectionTitle(section, t).toLowerCase();
    const terms = resolveSectionTerms(section, t).toLowerCase();
    const id = section.id.toLowerCase();
    const haystack = `${title} ${terms} ${id}`;
    return tokens.every((token) => haystack.includes(token));
  });
}
