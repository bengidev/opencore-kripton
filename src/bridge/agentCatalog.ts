import type { AcpRegistryEntry, ProviderRecord } from "./types.ts";

export const CURATED_ACP_REGISTRY: ReadonlyArray<AcpRegistryEntry> = [
  {
    id: "kripton-local",
    name: "Kripton Local",
    description: "Fast on-device coding agent for edits, tests, and workspace navigation.",
    command: "kripton",
    icon: "bot",
  },
  {
    id: "kripton-cloud",
    name: "Kripton Cloud",
    description: "High-reasoning coding agent for architecture and multi-file refactors.",
    command: "kripton-cloud",
    icon: "cloud",
  },
  {
    id: "kripton-reviewer",
    name: "Kripton Reviewer",
    description: "Focused code-review agent for diffs, security checks, and regressions.",
    command: "kripton-review",
    icon: "shield-check",
  },
  {
    id: "kripton-architect",
    name: "Kripton Architect",
    description: "Structured planning agent for design specs and task decomposition.",
    command: "kripton-plan",
    icon: "command",
  },
  {
    id: "kripton-shell",
    name: "Kripton Shell",
    description: "Terminal automation agent for build pipelines and diagnostics.",
    command: "kripton-shell",
    icon: "terminal",
  },
  {
    id: "kripton-docs",
    name: "Kripton Docs",
    description: "Documentation agent for API references, guides, and changelogs.",
    command: "kripton-docs",
    icon: "document",
  },
];

type InstalledAgentExtra = Pick<ProviderRecord, "id" | "name"> &
  Partial<Pick<ProviderRecord, "description" | "command" | "icon">>;

/**
 * Curated agents first, followed by custom registry entries and any installed
 * agents that are not part of the curated list. Every id appears once.
 */
export function mergeAcpCatalog(
  extras: ReadonlyArray<AcpRegistryEntry> = [],
  installedAgents: ReadonlyArray<InstalledAgentExtra> = [],
): AcpRegistryEntry[] {
  const merged: AcpRegistryEntry[] = [];
  const seen = new Set<string>();

  for (const entry of CURATED_ACP_REGISTRY) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    merged.push(entry);
  }

  for (const entry of extras) {
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    merged.push(entry);
  }

  for (const agent of installedAgents) {
    if (seen.has(agent.id)) continue;
    seen.add(agent.id);
    merged.push({
      id: agent.id,
      name: agent.name,
      description: agent.description ?? "",
      command: agent.command ?? agent.id,
      icon: agent.icon,
      installed: true,
    });
  }

  return merged;
}
