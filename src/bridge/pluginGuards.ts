import type { PluginRecord } from "./types.ts";

export type CanEnableResult =
  | { ok: true }
  | { ok: false; reason: "tampered" | "needs_consent" };

export function canEnablePlugin(plugin: PluginRecord): CanEnableResult {
  if (plugin.tampered === true) {
    return { ok: false, reason: "tampered" };
  }
  if (plugin.needsConsent === true) {
    return { ok: false, reason: "needs_consent" };
  }
  return { ok: true };
}
