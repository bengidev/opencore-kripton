import React, { useMemo, useState } from "react";
import { useBridge, useShared } from "../../../bridge/client";
import type { AcpRegistryEntry, ProviderRecord } from "../../../bridge/types";
import {
  Badge,
  Button,
  Icon,
  Input,
  Modal,
  SegmentedControl,
  Select,
  Switch,
  Tabs,
} from "../../../ds";
import { useT } from "../../../i18n";
import {
  SettingsNote,
  SettingsPageHeader,
  SettingsRow,
  SettingsSectionBlock,
  useSectionPrefs,
} from "../settingsShared";

interface AgentLoginHint {
  signedIn?: boolean;
  hasKey?: boolean;
  keyHint?: string;
}

interface ProviderGlobalPrefs extends Record<string, unknown> {
  native_subagents: boolean;
  code_mode: boolean;
  update_policy: "auto" | "notify" | "manual";
  skills_dollar: boolean;
  skills_separate: boolean;
}

const EMPTY_AGENTS: ProviderRecord[] = [];
const EMPTY_LOGINS: Record<string, AgentLoginHint> = {};
const EMPTY_POLICIES: Record<string, string> = {};
const EMPTY_REGISTRY: AcpRegistryEntry[] = [];

const DEFAULT_PROVIDER_PREFS: ProviderGlobalPrefs = {
  native_subagents: true,
  code_mode: false,
  update_policy: "auto",
  skills_dollar: true,
  skills_separate: false,
};

const UPDATE_POLICY_OPTIONS = [
  { value: "auto", label: "Automatic" },
  { value: "notify", label: "Notify only" },
  { value: "manual", label: "Manual" },
];

const CURATED_ACP_REGISTRY: ReadonlyArray<AcpRegistryEntry> = [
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

function ProviderMark({ agent }: { agent: Pick<ProviderRecord, "id" | "icon" | "name"> }): React.JSX.Element {
  const iconName = agent.icon && !agent.icon.endsWith("-mark") ? agent.icon : "bot";
  return (
    <span className="zr-crud-icon-box">
      <Icon name={iconName} size={16} />
    </span>
  );
}

export function ProvidersSection(): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const agents = useShared<ProviderRecord[]>("agents", EMPTY_AGENTS);
  const logins = useShared<Record<string, AgentLoginHint>>("agents.logins", EMPTY_LOGINS);
  const policies = useShared<Record<string, string>>("settings.providers.policies", EMPTY_POLICIES);
  const customRegistry = useShared<AcpRegistryEntry[]>("acp_registry", EMPTY_REGISTRY);
  const [prefs, setPref] = useSectionPrefs<ProviderGlobalPrefs>(
    "settings.providers",
    DEFAULT_PROVIDER_PREFS,
  );

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addTab, setAddTab] = useState<"registry" | "custom">("registry");
  const [registryFilter, setRegistryFilter] = useState("");
  const [expandedKeyId, setExpandedKeyId] = useState<string | null>(null);
  const [keyDraft, setKeyDraft] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Custom agent form state
  const [customName, setCustomName] = useState("");
  const [customCommand, setCustomCommand] = useState("");
  const [customArgs, setCustomArgs] = useState("");
  const [customModels, setCustomModels] = useState("");
  const [customDesc, setCustomDesc] = useState("");
  const [customError, setCustomError] = useState<string | null>(null);

  const installedIds = useMemo(() => new Set(agents.map((a) => a.id)), [agents]);

  const combinedRegistry = useMemo(() => {
    const merged = [...CURATED_ACP_REGISTRY];
    for (const custom of customRegistry) {
      if (!merged.some((item) => item.id === custom.id)) {
        merged.push(custom);
      }
    }
    const q = registryFilter.trim().toLowerCase();
    if (!q) return merged;
    return merged.filter(
      (entry) =>
        entry.name.toLowerCase().includes(q) ||
        entry.description.toLowerCase().includes(q) ||
        entry.command.toLowerCase().includes(q),
    );
  }, [customRegistry, registryFilter]);

  const handleInstallFromRegistry = (entry: AcpRegistryEntry) => {
    bridge.invoke("acp_registry.add", {
      id: entry.id,
      name: entry.name,
      description: entry.description,
      command: entry.command,
      icon: entry.icon,
      version: "1.0.0",
      models: [`${entry.id}-default`],
    });
    setStatusMessage(`Added ${entry.name} locally.`);
  };

  const handleAddCustomAgent = () => {
    const name = customName.trim();
    const command = customCommand.trim();
    if (!name || !command) {
      setCustomError("Name and command are required.");
      return;
    }
    const args = customArgs
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    const models = customModels
      .split(",")
      .map((m) => m.trim())
      .filter(Boolean);
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || `agent-${Date.now()}`;
    bridge.invoke("acp_registry.add_own", {
      id,
      name,
      command,
      args,
      description: customDesc.trim() || "Custom local ACP command.",
    });
    if (models.length > 0) {
      bridge.invoke("agents.install", {
        id,
        name,
        command,
        description: customDesc.trim() || "Custom local ACP command.",
        models,
        version: "custom",
      });
    }
    setCustomName("");
    setCustomCommand("");
    setCustomArgs("");
    setCustomModels("");
    setCustomDesc("");
    setCustomError(null);
    setAddModalOpen(false);
    setStatusMessage(`Added custom agent "${name}" locally.`);
  };

  const handleSaveKey = (agentId: string) => {
    bridge.invoke("agents.set_key", { id: agentId, key: keyDraft.trim() });
    setKeyDraft("");
    setExpandedKeyId(null);
    setStatusMessage("Updated local API key stub.");
  };

  const handleClearKey = (agentId: string) => {
    bridge.invoke("agents.set_key", { id: agentId, key: "" });
    setKeyDraft("");
    setExpandedKeyId(null);
    setStatusMessage("Cleared local API key stub.");
  };

  const title = t("settings.providers.title");

  return (
    <div className="zr-settings-page" data-section="providers">
      <SettingsPageHeader
        title={title}
        description="Configure coding agents, local API key stubs, and execution defaults. Nothing leaves this device."
        actions={
          <Button
            variant="primary"
            size="sm"
            icon="plus"
            onClick={() => {
              setAddTab("registry");
              setAddModalOpen(true);
            }}
          >
            Add agent
          </Button>
        }
      />

      {statusMessage ? (
        <SettingsNote tone="success">{statusMessage}</SettingsNote>
      ) : null}

      <SettingsSectionBlock
        title="Your agents"
        description="Enable, authenticate, or remove local agent providers."
      >
        {agents.length === 0 ? (
          <div className="zr-crud-inline-empty">
            <span className="zr-settings-empty-card__icon">
              <Icon name="bot" size={18} />
            </span>
            <div className="zr-settings-empty-card__title">No agents configured</div>
            <p className="zr-settings-empty-card__desc">
              Add an agent from the local ACP registry or register a custom CLI command.
            </p>
            <Button
              variant="secondary"
              size="sm"
              icon="plus"
              onClick={() => {
                setAddTab("registry");
                setAddModalOpen(true);
              }}
            >
              Add agent
            </Button>
          </div>
        ) : (
          agents.map((agent) => {
            const login = logins[agent.id];
            const isKeyOpen = expandedKeyId === agent.id;
            const isConfirmRemove = confirmRemoveId === agent.id;
            const policy = policies[agent.id] ?? prefs.update_policy;

            return (
              <div key={agent.id} className="zr-crud-item" data-agent-id={agent.id}>
                <div className="zr-crud-item__top">
                  <ProviderMark agent={agent} />
                  <div className="zr-crud-item__info">
                    <div className="zr-crud-item__title-row">
                      <span className="zr-crud-item__title">{agent.name}</span>
                      <Badge size="sm" tone="neutral">
                        v{agent.version}
                      </Badge>
                      <Badge
                        size="sm"
                        tone={agent.signedIn ? "success" : "warning"}
                        dot
                      >
                        {agent.signedIn ? "Signed in" : "Signed out"}
                      </Badge>
                      {agent.hasKey ? (
                        <Badge size="sm" tone="info" icon="shield-check">
                          {login?.keyHint ? `Key ${login.keyHint}` : "Key saved"}
                        </Badge>
                      ) : null}
                    </div>
                    {agent.description ? (
                      <div className="zr-crud-item__meta">{agent.description}</div>
                    ) : null}
                    <div className="zr-crud-item__tags">
                      {agent.models.map((model) => (
                        <span key={model} className="zr-crud-chip">
                          {model}
                        </span>
                      ))}
                      {agent.command ? (
                        <span className="zr-settings-mono">{agent.command}</span>
                      ) : null}
                    </div>
                  </div>
                  <Switch
                    ariaLabel={`Enable ${agent.name}`}
                    checked={agent.enabled}
                    onChange={(checked) => {
                      bridge.invoke("agents.set_enabled", { id: agent.id, enabled: checked });
                    }}
                  />
                </div>

                <div className="zr-crud-item__actions">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      bridge.invoke(agent.signedIn ? "agents.sign_out" : "agents.sign_in", {
                        id: agent.id,
                      });
                      setStatusMessage(
                        agent.signedIn
                          ? `Signed out of ${agent.name} locally.`
                          : `Signed in to ${agent.name} locally (simulated).`,
                      );
                    }}
                  >
                    {agent.signedIn ? "Sign out" : "Sign in"}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon="lock-keyhole-unlocked"
                    onClick={() => {
                      setExpandedKeyId(isKeyOpen ? null : agent.id);
                      setKeyDraft("");
                    }}
                  >
                    {agent.hasKey ? "Update key" : "Add API key"}
                  </Button>
                  <div className="zr-crud-policy-select">
                    <Select
                      size="sm"
                      ariaLabel={`${agent.name} update policy`}
                      value={policy}
                      onChange={(next) => {
                        bridge.invoke("agents.set_update_policy", { id: agent.id, policy: next });
                      }}
                      options={UPDATE_POLICY_OPTIONS}
                    />
                  </div>
                  {isConfirmRemove ? (
                    <span className="zr-settings-confirm-group">
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          bridge.invoke("agents.remove", { id: agent.id });
                          setConfirmRemoveId(null);
                          setStatusMessage(`Removed ${agent.name}.`);
                        }}
                      >
                        Confirm
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmRemoveId(null)}
                      >
                        Cancel
                      </Button>
                    </span>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon="trash-bin-minimalistic"
                      onClick={() => setConfirmRemoveId(agent.id)}
                    >
                      Remove
                    </Button>
                  )}
                </div>

                {isKeyOpen ? (
                  <div className="zr-crud-subpanel">
                    <div className="zr-crud-form-row">
                      <Input
                        size="sm"
                        type="password"
                        monospace
                        value={keyDraft}
                        placeholder="sk-local-..."
                        aria-label={`API key for ${agent.name}`}
                        onChange={(event) => setKeyDraft(event.target.value)}
                      />
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleSaveKey(agent.id)}
                      >
                        Save locally
                      </Button>
                      {agent.hasKey ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleClearKey(agent.id)}
                        >
                          Clear key
                        </Button>
                      ) : null}
                    </div>
                    <p className="zr-crud-subpanel__hint">
                      Local stub only: stores a masked suffix hint in browser storage and never transmits keys over the network.
                    </p>
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </SettingsSectionBlock>

      <SettingsSectionBlock title="Agent settings">
        <SettingsRow
          id="native_subagents"
          label="Native subagents"
          description="Off, agents delegate through side chats."
          control={
            <Switch
              ariaLabel="Native subagents"
              checked={prefs.native_subagents}
              onChange={(checked) => setPref("native_subagents", checked)}
            />
          }
        />
        <SettingsRow
          id="code_mode"
          label="Code mode"
          description="Run multi-step tool calls as code in one turn."
          control={
            <Switch
              ariaLabel="Code mode"
              checked={prefs.code_mode}
              onChange={(checked) => setPref("code_mode", checked)}
            />
          }
        />
        <SettingsRow
          id="update_policy"
          label="Default update policy"
          description="Controls how newly added agents check for updates locally."
          control={
            <div className="zr-settings-control-w">
              <Select<"auto" | "notify" | "manual">
                ariaLabel="Default update policy"
                value={prefs.update_policy}
                onChange={(next) => setPref("update_policy", next)}
                options={UPDATE_POLICY_OPTIONS as Array<{ value: "auto" | "notify" | "manual"; label: string }>}
              />
            </div>
          }
        />
        <SettingsRow
          id="skills_dollar"
          label="Use $ for skills"
          description="Type $ in the composer to pick a skill."
          control={
            <Switch
              ariaLabel="Use $ for skills"
              checked={prefs.skills_dollar}
              onChange={(checked) => setPref("skills_dollar", checked)}
            />
          }
        />
        <SettingsRow
          id="skills_separate"
          label="Separate / commands"
          description="Keep skills out of the / slash menu."
          control={
            <Switch
              ariaLabel="Separate / commands"
              checked={prefs.skills_separate}
              onChange={(checked) => setPref("skills_separate", checked)}
            />
          }
        />
      </SettingsSectionBlock>

      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        size="lg"
        title="Add agent"
        description="Install an agent from the bundled ACP directory or register your own local command."
      >
        <div className="zr-crud-modal-body" data-subview="add_agent">
          <div className="zr-crud-modal-bar">
            <Tabs<"registry" | "custom">
              value={addTab}
              onChange={setAddTab}
              items={[
                { value: "registry", label: "ACP Directory" },
                { value: "custom", label: "Custom command" },
              ]}
            />
            {addTab === "registry" ? (
              <SegmentedControl<"all" | "local">
                size="sm"
                ariaLabel="Catalog mode"
                value="all"
                onChange={() => {}}
                options={[{ value: "all", label: `${combinedRegistry.length} local` }]}
              />
            ) : null}
          </div>

          {addTab === "registry" ? (
            <div className="zr-crud-stack">
              <Input
                size="sm"
                icon="search"
                value={registryFilter}
                placeholder="Filter agents..."
                aria-label="Filter ACP directory"
                onChange={(event) => setRegistryFilter(event.target.value)}
              />
              <div className="zr-crud-dir-grid">
                {combinedRegistry.map((entry) => {
                  const isInstalled = installedIds.has(entry.id);
                  return (
                    <div key={entry.id} className="zr-crud-dir-card">
                      <div className="zr-crud-dir-card__head">
                        <span className="zr-crud-icon-box">
                          <Icon name={entry.icon ?? "bot"} size={16} />
                        </span>
                        <div className="zr-crud-dir-card__titles">
                          <div className="zr-crud-dir-card__name">{entry.name}</div>
                          <div className="zr-settings-mono">{entry.command}</div>
                        </div>
                      </div>
                      <p className="zr-crud-dir-card__desc">{entry.description}</p>
                      <Button
                        variant={isInstalled ? "ghost" : "secondary"}
                        size="sm"
                        disabled={isInstalled}
                        icon={isInstalled ? "check" : "plus"}
                        onClick={() => handleInstallFromRegistry(entry)}
                      >
                        {isInstalled ? "Added" : "Install"}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="zr-crud-stack">
              {customError ? <SettingsNote tone="danger">{customError}</SettingsNote> : null}
              <label className="zr-crud-field">
                <span className="zr-crud-field__label">Display name</span>
                <Input
                  value={customName}
                  placeholder="My Local Agent"
                  onChange={(event) => setCustomName(event.target.value)}
                />
              </label>
              <label className="zr-crud-field">
                <span className="zr-crud-field__label">Command</span>
                <Input
                  monospace
                  value={customCommand}
                  placeholder="npx"
                  onChange={(event) => setCustomCommand(event.target.value)}
                />
              </label>
              <label className="zr-crud-field">
                <span className="zr-crud-field__label">Arguments (space-separated)</span>
                <Input
                  monospace
                  value={customArgs}
                  placeholder="-y @example/acp-agent"
                  onChange={(event) => setCustomArgs(event.target.value)}
                />
              </label>
              <label className="zr-crud-field">
                <span className="zr-crud-field__label">Models (comma-separated)</span>
                <Input
                  monospace
                  value={customModels}
                  placeholder="model-a, model-b"
                  onChange={(event) => setCustomModels(event.target.value)}
                />
              </label>
              <label className="zr-crud-field">
                <span className="zr-crud-field__label">Description</span>
                <Input
                  value={customDesc}
                  placeholder="Optional short note"
                  onChange={(event) => setCustomDesc(event.target.value)}
                />
              </label>
              <div className="zr-crud-form-actions">
                <Button variant="ghost" onClick={() => setAddModalOpen(false)}>
                  Cancel
                </Button>
                <Button variant="primary" icon="plus" onClick={handleAddCustomAgent}>
                  Add custom agent
                </Button>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}
