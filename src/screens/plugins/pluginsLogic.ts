import { canEnablePlugin, type CanEnableResult } from "../../bridge/pluginGuards.ts";
import type {
  PluginRecord,
  PluginSettingField,
  PluginSettingOption,
} from "../../bridge/types.ts";
import type { BrandMode } from "../../config/brand.ts";
import { applyBrandCopy } from "../../i18n/core.ts";
import {
  SCENE_IDS,
  type ConcreteSceneId,
  type ParallaxDepth,
  type SceneId,
} from "../../plugins/parallax-scenes/scenes.ts";

export {
  canEnablePlugin,
  type CanEnableResult,
  type PluginRecord,
  type PluginSettingField,
  type PluginSettingOption,
};

export type PluginsTab = "installed" | "yours";

export interface PermissionDescriptor {
  id: string;
  title: string;
  detail?: string;
  risk: "low" | "medium" | "high";
}

export interface PluginSettingsSectionGroup {
  section?: string;
  fields: PluginSettingField[];
}

const VALID_DEPTHS: ReadonlySet<string> = new Set<ParallaxDepth>([
  "off",
  "subtle",
  "normal",
  "deep",
]);

const PERMISSION_INFO: Readonly<
  Record<string, { title: string; detail?: string; risk: "low" | "medium" | "high" }>
> = {
  "ui.add": {
    title: "Add things to OpenCore Kripton's interface",
    risk: "low",
  },
  "ui.change": {
    title: "Change how part of OpenCore Kripton shows",
    detail: "It can hide, reorder, relabel or redraw what's there.",
    risk: "medium",
  },
  "ui.replace": {
    title: "Replace part of OpenCore Kripton with its own",
    detail: "Its code runs as part of OpenCore Kripton: it can do anything you can.",
    risk: "high",
  },
  "sessions.read": {
    title: "See your sessions' titles and status",
    risk: "low",
  },
  "messages.read": {
    title: "Read messages in the open chat",
    risk: "medium",
  },
  "messages.send": {
    title: "Send messages to your agents as you",
    detail: "It can send any chat a message, start new chats and answer their questions.",
    risk: "high",
  },
  "files.read": {
    title: "See file names and paths in your projects",
    risk: "medium",
  },
  files: {
    title: "Open and save files you choose",
    risk: "medium",
  },
  "panel.tabs": {
    title: "Open tabs in your chats' panels",
    risk: "low",
  },
  "pages.add": {
    title: "Add pages to the sidebar",
    risk: "low",
  },
  navigate: {
    title: "Open chats and pages",
    risk: "low",
  },
  "links.open": {
    title: "Open links",
    detail: "Opens links using your configured browser preference.",
    risk: "low",
  },
  notifications: {
    title: "Send you notifications",
    detail: "Like any other notification, set in Settings → Notifications.",
    risk: "low",
  },
  network: {
    title: "Connect to the internet",
    detail: "A named host can be on this computer or your network.",
    risk: "medium",
  },
  github: {
    title: "See your pull requests on GitHub",
    detail: "Through the GitHub CLI you're signed in to (gh). The plugin never sees your login.",
    risk: "medium",
  },
  "github.write": {
    title: "Comment on pull requests as you",
    risk: "high",
  },
  commands: {
    title: "Run programs on this computer as you",
    detail: "It can do whatever those commands can do with your sign-ins.",
    risk: "high",
  },
  native: {
    title: "Run its own program on this computer for your agents",
    detail: "It can do anything you can.",
    risk: "high",
  },
  service: {
    title: "Run in the background on this device",
    detail: "It does only what else you allow it.",
    risk: "medium",
  },
  clipboard: {
    title: "Read and change your clipboard",
    risk: "medium",
  },
  compose: {
    title: "Put text in the message box",
    detail: "It can add to what you've written or replace it. You still send it.",
    risk: "low",
  },
  draft: {
    title: "Read what you type in the message box, and set it aside",
    detail: "It sees your words in any chat before you send them. It never sends it.",
    risk: "medium",
  },
  tools: {
    title: "Give your agents tools",
    risk: "medium",
  },
  web: {
    title: "Show web pages",
    risk: "medium",
  },
  windows: {
    title: "Open windows of its own",
    risk: "medium",
  },
  devices: {
    title: "Send data between your own devices",
    risk: "medium",
  },
};

export function getPluginSettingsFields(plugin: PluginRecord): PluginSettingField[] {
  if (Array.isArray(plugin.settingsSchema)) {
    return plugin.settingsSchema;
  }
  if (Array.isArray(plugin.settings)) {
    return plugin.settings;
  }
  return [];
}

export function getPluginSettingValue(
  plugin: PluginRecord,
  sharedSettings: Record<string, Record<string, unknown>> | undefined,
  field: PluginSettingField,
): unknown {
  const key = field.id;
  if (!key) return field.default;

  const sharedBucket = sharedSettings?.[plugin.id];
  if (sharedBucket && Object.prototype.hasOwnProperty.call(sharedBucket, key)) {
    return sharedBucket[key];
  }
  if (plugin.values && Object.prototype.hasOwnProperty.call(plugin.values, key)) {
    return plugin.values[key];
  }
  return field.default;
}

export function readWallpaperState(
  pluginSettings: Record<string, Record<string, unknown>> | undefined,
): { enabled: boolean; scene: SceneId; depth: ParallaxDepth } {
  const bucket = pluginSettings?.["parallax-scenes"];
  const rawScene = bucket?.scene;
  const rawDepth = bucket?.parallax;

  let scene: SceneId = "violet-dusk";
  if (rawScene === "shuffle") {
    scene = "shuffle";
  } else if (typeof rawScene === "string" && SCENE_IDS.includes(rawScene as ConcreteSceneId)) {
    scene = rawScene as ConcreteSceneId;
  }

  const depth: ParallaxDepth =
    typeof rawDepth === "string" && VALID_DEPTHS.has(rawDepth)
      ? (rawDepth as ParallaxDepth)
      : "normal";

  return {
    enabled: bucket?.enabled === true,
    scene,
    depth,
  };
}

export function describePermission(
  permission: string,
  brandMode: BrandMode = "kripton",
): PermissionDescriptor {
  const entry = PERMISSION_INFO[permission];
  if (!entry) {
    return {
      id: permission,
      title: applyBrandCopy(`Use capability "${permission}"`, brandMode),
      risk: "medium",
    };
  }
  return {
    id: permission,
    title: applyBrandCopy(entry.title, brandMode),
    detail: entry.detail ? applyBrandCopy(entry.detail, brandMode) : undefined,
    risk: entry.risk,
  };
}

export function formatAuthorLabel(
  plugin: PluginRecord,
  brandMode: BrandMode = "kripton",
): string {
  if (plugin.builtin) {
    return applyBrandCopy("by OpenCore Kripton", brandMode);
  }
  const author = (plugin.author ?? "").trim();
  if (!author || author.toLowerCase() === "unverified") {
    return "Unverified";
  }
  if (author.toLowerCase() === "you") {
    return "by you";
  }
  if (author.toLowerCase() === "kripton") {
    return applyBrandCopy("by OpenCore Kripton", brandMode);
  }
  return `by @${author.replace(/^@+/, "")}`;
}

export function filterPlugins(
  plugins: readonly PluginRecord[],
  query: string,
  tab: PluginsTab = "installed",
): PluginRecord[] {
  const normalized = query.trim().toLowerCase();
  return plugins.filter((plugin) => {
    if (tab === "yours" && plugin.builtin) {
      return false;
    }
    if (!normalized) {
      return true;
    }
    const haystack = [
      plugin.id,
      plugin.name,
      plugin.description,
      plugin.author ?? "",
      plugin.permissions.join(" "),
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(normalized);
  });
}

export function groupSettingsBySection(
  fields: readonly PluginSettingField[],
): PluginSettingsSectionGroup[] {
  const groups: PluginSettingsSectionGroup[] = [];
  for (const field of fields) {
    const prev = groups[groups.length - 1];
    if (prev && prev.section === field.section) {
      prev.fields.push(field);
    } else {
      groups.push({ section: field.section, fields: [field] });
    }
  }
  return groups;
}

export function getPluginIconName(plugin: PluginRecord): string {
  if (plugin.tampered === true) return "danger-triangle";
  if (plugin.id === "git") return "git-branch";
  if (plugin.id === "github") return "pull-request";
  if (plugin.id === "parallax-scenes") return "gallery";
  return "plug-circle";
}
