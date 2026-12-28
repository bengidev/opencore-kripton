import React, { useMemo, useState } from "react";
import { useBridge, useShared } from "../../../bridge/client";
import type { AccountState, McpServerRecord } from "../../../bridge/types";
import {
  Badge,
  Button,
  Icon,
  Input,
  Modal,
  SegmentedControl,
  Switch,
  Textarea,
} from "../../../ds";
import { useT } from "../../../i18n";
import {
  SettingsNote,
  SettingsPageHeader,
  SettingsRow,
  SettingsSectionBlock,
} from "../settingsShared";

interface CuratedMcpEntry {
  id: string;
  name: string;
  icon: string;
  url: string;
  description: string;
  oauthRequired: boolean;
}

const CURATED_MCP_DIRECTORY: ReadonlyArray<CuratedMcpEntry> = [
  {
    id: "mcp-linear",
    name: "Linear",
    icon: "linear",
    url: "https://mcp.linear.app/sse",
    description: "Issues, cycles, and team roadmaps.",
    oauthRequired: true,
  },
  {
    id: "mcp-notion",
    name: "Notion",
    icon: "notion",
    url: "https://mcp.notion.com/mcp",
    description: "Pages, docs, and knowledge databases.",
    oauthRequired: true,
  },
  {
    id: "mcp-sentry",
    name: "Sentry",
    icon: "sentry",
    url: "https://mcp.sentry.dev/mcp",
    description: "Stack traces, issues, and release health.",
    oauthRequired: true,
  },
  {
    id: "mcp-stripe",
    name: "Stripe",
    icon: "stripe",
    url: "https://mcp.stripe.com",
    description: "Customers, invoices, and test payments.",
    oauthRequired: true,
  },
  {
    id: "mcp-vercel",
    name: "Vercel",
    icon: "vercel",
    url: "https://mcp.vercel.com",
    description: "Deployments, build logs, and env keys.",
    oauthRequired: true,
  },
  {
    id: "mcp-supabase",
    name: "Supabase",
    icon: "supabase",
    url: "https://mcp.supabase.com/mcp",
    description: "Schemas, SQL inspection, and edge logs.",
    oauthRequired: true,
  },
  {
    id: "mcp-cloudflare",
    name: "Cloudflare",
    icon: "cloudflare",
    url: "https://bindings.mcp.cloudflare.com/sse",
    description: "Workers, KV, D1, and R2 bindings.",
    oauthRequired: true,
  },
  {
    id: "mcp-atlassian",
    name: "Atlassian",
    icon: "atlassian",
    url: "https://mcp.atlassian.com/v1/sse",
    description: "Jira issues and Confluence spaces.",
    oauthRequired: true,
  },
  {
    id: "mcp-posthog",
    name: "PostHog",
    icon: "posthog",
    url: "https://mcp.posthog.com/sse",
    description: "Events, feature flags, and funnels.",
    oauthRequired: true,
  },
];

const EMPTY_SERVERS: McpServerRecord[] = [];
const EMPTY_AUTH: Record<string, { status?: string; accountLabel?: string }> = {};
const DEFAULT_ACCOUNT: AccountState = {
  state: "signed_out",
  name: "Local",
  email: null,
  username: null,
  title: null,
  orgs: [],
  activeOrgId: null,
  keepChatsLocal: true,
};

function parseEnvLines(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf("=");
    if (eq > 0) {
      out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
    }
  }
  return out;
}

function formatEnvLines(env?: Record<string, string>): string {
  if (!env) return "";
  return Object.entries(env)
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
}

function statusBadge(server: McpServerRecord): { tone: "success" | "warning" | "neutral"; label: string } {
  if (!server.enabled) return { tone: "neutral", label: "Off" };
  if (server.status === "connected") return { tone: "success", label: "Connected" };
  if (server.status === "auth_required") return { tone: "warning", label: "Not signed in" };
  return { tone: "neutral", label: "Disconnected" };
}

export function McpSection(): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const servers = useShared<McpServerRecord[]>("mcp.servers", EMPTY_SERVERS);
  const authMap = useShared<Record<string, { status?: string; accountLabel?: string }>>(
    "mcp.auth",
    EMPTY_AUTH,
  );
  const account = useShared<AccountState>("account", DEFAULT_ACCOUNT);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [transport, setTransport] = useState<"http" | "stdio">("http");
  const [url, setUrl] = useState("");
  const [command, setCommand] = useState("npx");
  const [argsText, setArgsText] = useState("");
  const [description, setDescription] = useState("");
  const [accountLabel, setAccountLabel] = useState("");
  const [oauthRequired, setOauthRequired] = useState(false);
  const [envText, setEnvText] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const existingIds = useMemo(() => new Set(servers.map((s) => s.id)), [servers]);

  const openCreateModal = () => {
    setEditingId(null);
    setName("");
    setTransport("http");
    setUrl("");
    setCommand("npx");
    setArgsText("");
    setDescription("");
    setAccountLabel("");
    setOauthRequired(false);
    setEnvText("");
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (server: McpServerRecord) => {
    setEditingId(server.id);
    setName(server.name);
    setTransport(server.transport ?? (server.url ? "http" : "stdio"));
    setUrl(server.url ?? "");
    setCommand(server.command || "npx");
    setArgsText((server.args ?? []).join(" "));
    setDescription(server.description ?? "");
    setAccountLabel(server.accountLabel ?? "");
    setOauthRequired(Boolean(server.oauthRequired));
    setEnvText(formatEnvLines(server.env));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = () => {
    const cleanName = name.trim();
    if (!cleanName) {
      setFormError("Server name is required.");
      return;
    }
    if (transport === "http" && !url.trim()) {
      setFormError("Server URL is required for HTTP transport.");
      return;
    }
    if (transport === "stdio" && !command.trim()) {
      setFormError("Command is required for stdio transport.");
      return;
    }
    const payload = {
      id: editingId ?? undefined,
      name: cleanName,
      transport,
      url: transport === "http" ? url.trim() : "",
      command: transport === "stdio" ? command.trim() : "",
      args:
        transport === "stdio"
          ? argsText
              .trim()
              .split(/\s+/)
              .filter(Boolean)
          : [],
      description: description.trim(),
      accountLabel: accountLabel.trim(),
      oauthRequired,
      env: parseEnvLines(envText),
    };
    bridge.invoke("mcp.upsert", payload);
    setModalOpen(false);
    setNotice(editingId ? `Updated "${cleanName}".` : `Added "${cleanName}" locally.`);
  };

  const handleConnectCurated = (entry: CuratedMcpEntry) => {
    bridge.invoke("mcp.upsert", {
      id: entry.id,
      name: entry.name,
      transport: "http",
      url: entry.url,
      icon: entry.icon,
      description: entry.description,
      oauthRequired: entry.oauthRequired,
      enabled: true,
      status: "auth_required",
    });
    setNotice(`Added ${entry.name} to Your servers. Sign in locally to simulate Vault OAuth.`);
  };

  return (
    <div className="zr-settings-page" data-section="mcp">
      <SettingsPageHeader
        title={t("settings.mcp.title")}
        description={
          account.state === "signed_in"
            ? "Tools your agents can use across chats. Sign-ins are simulated locally for your account."
            : "Tools your agents can use across chats. Kept strictly on this device with zero network calls."
        }
        actions={
          <Button variant="primary" size="sm" icon="plus" onClick={openCreateModal}>
            Custom server
          </Button>
        }
      />

      {notice ? <SettingsNote tone="success">{notice}</SettingsNote> : null}

      <SettingsSectionBlock title="Your servers">
        {servers.length === 0 ? (
          <div className="zr-crud-inline-empty">
            <span className="zr-settings-empty-card__icon">
              <Icon name="plug-circle" size={18} />
            </span>
            <div className="zr-settings-empty-card__title">No MCP servers yet</div>
            <p className="zr-settings-empty-card__desc">
              Connect a curated server below or add a custom URL / stdio command.
            </p>
          </div>
        ) : (
          servers.map((server) => {
            const badge = statusBadge(server);
            const authInfo = authMap[server.id];
            const effectiveLabel = server.accountLabel ?? authInfo?.accountLabel;
            const isConfirmDelete = confirmDeleteId === server.id;
            const isHttp = (server.transport ?? (server.url ? "http" : "stdio")) === "http";

            return (
              <div key={server.id} className="zr-crud-item" data-mcp-id={server.id}>
                <div className="zr-crud-item__top">
                  <span className="zr-crud-icon-box">
                    {server.icon ? (
                      <Icon category="mcp" name={server.icon} size={18} />
                    ) : (
                      <Icon name="plug-circle" size={16} />
                    )}
                  </span>
                  <div className="zr-crud-item__info">
                    <div className="zr-crud-item__title-row">
                      <span className="zr-crud-item__title">{server.name}</span>
                      <Badge size="sm" tone="neutral">
                        {isHttp ? "HTTP" : "stdio"}
                      </Badge>
                      <Badge size="sm" tone={badge.tone} dot>
                        {badge.label}
                      </Badge>
                      {effectiveLabel ? (
                        <Badge size="sm" tone="accent">
                          {effectiveLabel}
                        </Badge>
                      ) : null}
                    </div>
                    {server.description ? (
                      <div className="zr-crud-item__meta">{server.description}</div>
                    ) : null}
                    <div className="zr-settings-mono">
                      {isHttp
                        ? server.url
                        : [server.command, ...(server.args ?? [])].filter(Boolean).join(" ")}
                    </div>
                  </div>
                  <Switch
                    ariaLabel={`Enable ${server.name}`}
                    checked={server.enabled}
                    onChange={(checked) => {
                      bridge.invoke("mcp.set_enabled", { id: server.id, enabled: checked });
                    }}
                  />
                </div>

                <div className="zr-crud-item__actions">
                  {server.status === "connected" ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        bridge.invoke("mcp.disconnect_auth", { id: server.id });
                        setNotice(`Disconnected local auth for ${server.name}.`);
                      }}
                    >
                      Disconnect
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        bridge.invoke("mcp.start_auth", {
                          id: server.id,
                          accountLabel: effectiveLabel ?? "local",
                        });
                        setNotice(`Connected ${server.name} locally (simulated OAuth).`);
                      }}
                    >
                      Sign in
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    icon="pen"
                    onClick={() => openEditModal(server)}
                  >
                    Edit
                  </Button>
                  {isConfirmDelete ? (
                    <span className="zr-settings-confirm-group">
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          bridge.invoke("mcp.delete", { id: server.id });
                          setConfirmDeleteId(null);
                          setNotice(`Removed ${server.name}.`);
                        }}
                      >
                        Confirm
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </Button>
                    </span>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon="trash-bin-minimalistic"
                      onClick={() => setConfirmDeleteId(server.id)}
                    >
                      Remove
                    </Button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </SettingsSectionBlock>

      <SettingsSectionBlock
        title="Add a server"
        description="Popular MCP connectors configured locally with zero outbound network requests."
      >
        <div className="zr-crud-dir-grid zr-crud-dir-grid--padded">
          {CURATED_MCP_DIRECTORY.map((entry) => {
            const added = existingIds.has(entry.id);
            return (
              <div key={entry.id} className="zr-crud-dir-card">
                <div className="zr-crud-dir-card__head">
                  <span className="zr-crud-icon-box">
                    <Icon category="mcp" name={entry.icon} size={18} />
                  </span>
                  <div className="zr-crud-dir-card__titles">
                    <div className="zr-crud-dir-card__name">{entry.name}</div>
                  </div>
                </div>
                <p className="zr-crud-dir-card__desc">{entry.description}</p>
                <Button
                  variant={added ? "ghost" : "secondary"}
                  size="sm"
                  disabled={added}
                  icon={added ? "check" : "plus"}
                  onClick={() => handleConnectCurated(entry)}
                >
                  {added ? "Added" : "Connect"}
                </Button>
              </div>
            );
          })}
        </div>

        <SettingsRow
          id="mcp_custom_row"
          label="Custom server"
          description="Any MCP server, by its URL or a command on this computer."
          control={
            <Button variant="secondary" size="sm" icon="plus" onClick={openCreateModal}>
              Add custom
            </Button>
          }
        />
      </SettingsSectionBlock>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        size="md"
        title={editingId ? "Edit MCP server" : "Add custom MCP server"}
        description="Stored locally under ok.kripton.bridge.v1. No external OAuth requests are sent."
        footer={
          <div className="zr-crud-form-actions">
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSave}>
              {editingId ? "Save changes" : "Add server"}
            </Button>
          </div>
        }
      >
        <div className="zr-crud-stack">
          {formError ? <SettingsNote tone="danger">{formError}</SettingsNote> : null}

          <label className="zr-crud-field">
            <span className="zr-crud-field__label">Name</span>
            <Input
              value={name}
              placeholder="e.g. Postgres Read-Only"
              onChange={(event) => setName(event.target.value)}
            />
          </label>

          <div className="zr-crud-field">
            <span className="zr-crud-field__label">Transport</span>
            <SegmentedControl<"http" | "stdio">
              size="sm"
              ariaLabel="MCP transport"
              value={transport}
              onChange={setTransport}
              options={[
                { value: "http", label: "HTTP / SSE URL" },
                { value: "stdio", label: "Local command (stdio)" },
              ]}
            />
          </div>

          {transport === "http" ? (
            <label className="zr-crud-field">
              <span className="zr-crud-field__label">Server URL</span>
              <Input
                monospace
                value={url}
                placeholder="https://mcp.example.com/sse"
                onChange={(event) => setUrl(event.target.value)}
              />
            </label>
          ) : (
            <>
              <label className="zr-crud-field">
                <span className="zr-crud-field__label">Command</span>
                <Input
                  monospace
                  value={command}
                  placeholder="npx"
                  onChange={(event) => setCommand(event.target.value)}
                />
              </label>
              <label className="zr-crud-field">
                <span className="zr-crud-field__label">Arguments (space-separated)</span>
                <Input
                  monospace
                  value={argsText}
                  placeholder="-y @modelcontextprotocol/server-filesystem ."
                  onChange={(event) => setArgsText(event.target.value)}
                />
              </label>
            </>
          )}

          <label className="zr-crud-field">
            <span className="zr-crud-field__label">Description</span>
            <Input
              value={description}
              placeholder="Optional summary shown in Your servers"
              onChange={(event) => setDescription(event.target.value)}
            />
          </label>

          <label className="zr-crud-field">
            <span className="zr-crud-field__label">Account label</span>
            <Input
              value={accountLabel}
              placeholder="work or personal (optional)"
              onChange={(event) => setAccountLabel(event.target.value)}
            />
          </label>

          <label className="zr-crud-field">
            <span className="zr-crud-field__label">Environment variables (KEY=VALUE per line)</span>
            <Textarea
              rows={3}
              monospace
              value={envText}
              placeholder="API_MODE=local"
              onChange={(event) => setEnvText(event.target.value)}
            />
          </label>

          <Switch
            label="Require simulated OAuth sign-in"
            checked={oauthRequired}
            onChange={setOauthRequired}
          />
        </div>
      </Modal>
    </div>
  );
}
