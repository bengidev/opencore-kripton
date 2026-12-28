import React, { useMemo, useState } from "react";
import { useBridge, useShared } from "../../../bridge/client";
import {
  BRIDGE_STORAGE_KEY,
  type BrowserHistoryEntry,
  type DeviceRecord,
  type InvitationRecord,
  type McpServerRecord,
  type MemberRecord,
  type ProjectRecord,
  type ProviderRecord,
  type SessionRecord,
  type SigningKeyRecord,
} from "../../../bridge/types";
import {
  Badge,
  Button,
  Icon,
  Input,
  Modal,
  SegmentedControl,
  Select,
  Switch,
} from "../../../ds";
import { useT } from "../../../i18n";
import { SETTINGS_SECTION_META, filterSettingsSections } from "../settingsFilter";
import {
  SettingsNote,
  SettingsPageHeader,
  SettingsRow,
  SettingsSectionBlock,
  useSectionPrefs,
} from "../settingsShared";

const EMPTY_PROJECTS: ProjectRecord[] = [];
const EMPTY_SESSIONS: SessionRecord[] = [];
const EMPTY_DEVICES: DeviceRecord[] = [];
const EMPTY_MEMBERS: MemberRecord[] = [];
const EMPTY_INVITATIONS: InvitationRecord[] = [];
const EMPTY_KEYS: SigningKeyRecord[] = [];
const EMPTY_HISTORY: BrowserHistoryEntry[] = [];
const EMPTY_EVENTS: Array<{ kind: string; path: string; timestamp: number }> = [];
const EMPTY_CAPTURES: Array<{
  id: string;
  windowTitle: string;
  appName: string;
  dimensions: string;
  capturedAt: string;
  extractedText?: string;
}> = [];
const EMPTY_MCP: McpServerRecord[] = [];
const EMPTY_AGENTS: ProviderRecord[] = [];

const ROLE_OPTIONS: Array<{ value: "admin" | "member" | "viewer"; label: string }> = [
  { value: "admin", label: "Admin" },
  { value: "member", label: "Member" },
  { value: "viewer", label: "Viewer" },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(timestamp: number): string {
  if (!timestamp) return "—";
  try {
    return new Date(timestamp).toLocaleDateString();
  } catch {
    return "—";
  }
}

/* ---------- Signing Keys Sub-View ---------- */

export function SigningKeysSubView({ onBack }: { onBack?: () => void }): React.JSX.Element {
  const bridge = useBridge();
  const keys = useShared<SigningKeyRecord[]>("account.signing_keys", EMPTY_KEYS);
  const [newKeyName, setNewKeyName] = useState("");
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleCreate = () => {
    const label = newKeyName.trim();
    if (!label) return;
    bridge.invoke("signing_keys.create", { name: label });
    setNewKeyName("");
    setNotice(`Generated local signing key "${label}".`);
  };

  return (
    <div className="zr-settings-page" data-subview="signing_keys">
      <SettingsPageHeader
        title="Signing keys"
        description="Local commit and device signing keys stored strictly in browser storage."
        actions={
          onBack ? (
            <Button variant="ghost" size="sm" icon="arrow-left" onClick={onBack}>
              Back
            </Button>
          ) : undefined
        }
      />

      {notice ? <SettingsNote tone="success">{notice}</SettingsNote> : null}

      <SettingsSectionBlock title="Generate local key">
        <div className="zr-crud-subpanel">
          <div className="zr-crud-form-row">
            <Input
              size="sm"
              value={newKeyName}
              placeholder="e.g. MacBook Pro (2026)"
              aria-label="Signing key name"
              onChange={(event) => setNewKeyName(event.target.value)}
            />
            <Button
              variant="primary"
              size="sm"
              icon="plus"
              disabled={!newKeyName.trim()}
              onClick={handleCreate}
            >
              Add key
            </Button>
          </div>
        </div>
      </SettingsSectionBlock>

      <SettingsSectionBlock title="Registered keys">
        {keys.length === 0 ? (
          <div className="zr-crud-inline-empty">
            <span className="zr-settings-empty-card__icon">
              <Icon name="shield-check" size={18} />
            </span>
            <div className="zr-settings-empty-card__title">No signing keys yet</div>
            <p className="zr-settings-empty-card__desc">
              Create a simulated SSH/GPG signing key above to test revocation flows.
            </p>
          </div>
        ) : (
          keys.map((key) => (
            <div key={key.id} className="zr-crud-item" data-key-id={key.id}>
              <div className="zr-crud-item__top">
                <span className="zr-crud-icon-box">
                  <Icon name={key.revoked ? "danger-triangle" : "shield-check"} size={16} />
                </span>
                <div className="zr-crud-item__info">
                  <div className="zr-crud-item__title-row">
                    <span className="zr-crud-item__title">{key.name}</span>
                    <Badge size="sm" tone={key.revoked ? "danger" : "success"} dot>
                      {key.revoked ? "Revoked" : "Active"}
                    </Badge>
                  </div>
                  <div className="zr-settings-mono zr-crud-ellipsis">{key.fingerprint}</div>
                  <div className="zr-crud-item__meta">
                    Added {formatDate(key.createdAt)}
                    {key.lastUsedAt ? ` · Last used ${formatDate(key.lastUsedAt)}` : ""}
                  </div>
                </div>
                <div className="zr-crud-row-actions">
                  <Button
                    variant="ghost"
                    size="sm"
                    icon="copy"
                    onClick={() => {
                      if (typeof navigator !== "undefined" && navigator.clipboard) {
                        void navigator.clipboard.writeText(key.fingerprint).catch(() => {});
                      }
                      setNotice(`Copied fingerprint for "${key.name}".`);
                    }}
                  >
                    Copy
                  </Button>
                  {!key.revoked ? (
                    confirmRevokeId === key.id ? (
                      <span className="zr-settings-confirm-group">
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => {
                            bridge.invoke("signing_keys.revoke", { id: key.id });
                            setConfirmRevokeId(null);
                            setNotice(`Revoked "${key.name}".`);
                          }}
                        >
                          Confirm
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setConfirmRevokeId(null)}
                        >
                          Cancel
                        </Button>
                      </span>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmRevokeId(key.id)}
                      >
                        Revoke
                      </Button>
                    )
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon="trash-bin-minimalistic"
                      onClick={() => {
                        bridge.invoke("signing_keys.revoke", { id: key.id, delete: true });
                        setNotice(`Deleted revoked key "${key.name}".`);
                      }}
                    >
                      Delete
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </SettingsSectionBlock>
    </div>
  );
}

/* ---------- Projects Section ---------- */

export function ProjectsSection(): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const projects = useShared<ProjectRecord[]>("projects", EMPTY_PROJECTS);
  const activeProjectId = useShared<string | null>("kripton.project", null);
  const sessions = useShared<SessionRecord[]>("sessions", EMPTY_SESSIONS);

  const [query, setQuery] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newPath, setNewPath] = useState("");
  const [newRepo, setNewRepo] = useState("");
  const [newBranch, setNewBranch] = useState("main");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.path.toLowerCase().includes(q) ||
        (p.repo ?? "").toLowerCase().includes(q),
    );
  }, [projects, query]);

  const sessionCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const sess of sessions) {
      if (sess.projectId) {
        counts.set(sess.projectId, (counts.get(sess.projectId) ?? 0) + 1);
      }
    }
    return counts;
  }, [sessions]);

  const handleCreate = () => {
    const name = newName.trim();
    const path = newPath.trim();
    if (!name || !path) return;
    bridge.invoke("projects.create", {
      name,
      path,
      repo: newRepo.trim() || undefined,
      branch: newBranch.trim() || "main",
    });
    setNewName("");
    setNewPath("");
    setNewRepo("");
    setNewBranch("main");
    setAddOpen(false);
    setNotice(`Added project "${name}".`);
  };

  return (
    <div className="zr-settings-page" data-section="projects">
      <SettingsPageHeader
        title={t("settings.projects.title")}
        description="Folders your sessions work in across local and remote devices."
        actions={
          <Button variant="primary" size="sm" icon="plus" onClick={() => setAddOpen(true)}>
            Add project
          </Button>
        }
      />

      {notice ? <SettingsNote tone="success">{notice}</SettingsNote> : null}

      <Input
        size="sm"
        icon="search"
        value={query}
        placeholder="Find a project"
        aria-label="Find a project"
        onChange={(event) => setQuery(event.target.value)}
      />

      <SettingsSectionBlock title="Your projects">
        {filtered.length === 0 ? (
          <div className="zr-crud-inline-empty">
            <span className="zr-settings-empty-card__icon">
              <Icon name="folder-with-files" size={18} />
            </span>
            <div className="zr-settings-empty-card__title">
              {projects.length === 0 ? "No projects yet" : "No matching projects"}
            </div>
            <p className="zr-settings-empty-card__desc">
              {projects.length === 0
                ? "Register a workspace folder to group sessions and diffs."
                : "Try another name, path, or repository filter."}
            </p>
          </div>
        ) : (
          filtered.map((project) => {
            const isActive = activeProjectId === project.id;
            const count = sessionCounts.get(project.id) ?? 0;
            const isEditing = editingId === project.id;
            const isConfirmDelete = confirmDeleteId === project.id;

            return (
              <div key={project.id} className="zr-crud-item" data-project-id={project.id}>
                <div className="zr-crud-item__top">
                  <span className="zr-crud-icon-box">
                    <Icon name="folder-with-files" size={16} />
                  </span>
                  <div className="zr-crud-item__info">
                    <div className="zr-crud-item__title-row">
                      {isEditing ? (
                        <div className="zr-crud-inline-edit">
                          <Input
                            size="sm"
                            value={editName}
                            aria-label="Rename project"
                            onChange={(event) => setEditName(event.target.value)}
                          />
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={!editName.trim()}
                            onClick={() => {
                              const nextName = editName.trim();
                              if (!nextName) return;
                              bridge.invoke("sessions.rename_project", {
                                id: project.id,
                                name: nextName,
                              });
                              setEditingId(null);
                              setNotice(`Renamed project to "${nextName}".`);
                            }}
                          >
                            Save
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setEditingId(null)}>
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <>
                          <span className="zr-crud-item__title">{project.name}</span>
                          {isActive ? (
                            <Badge size="sm" tone="accent">
                              Active
                            </Badge>
                          ) : null}
                          <Badge size="sm" tone="neutral">
                            {count === 0 ? "No sessions" : `${count} ${count === 1 ? "session" : "sessions"}`}
                          </Badge>
                        </>
                      )}
                    </div>
                    <div className="zr-settings-mono zr-crud-ellipsis">{project.path}</div>
                    {project.repo || project.branch ? (
                      <div className="zr-crud-item__meta">
                        {project.repo ? `${project.repo}` : ""}
                        {project.repo && project.branch ? " · " : ""}
                        {project.branch ? project.branch : ""}
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="zr-crud-item__actions">
                  {!isActive ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        bridge.setShared("kripton.project", project.id);
                        setNotice(`Selected "${project.name}".`);
                      }}
                    >
                      Set active
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    icon="pen"
                    onClick={() => {
                      setEditingId(project.id);
                      setEditName(project.name);
                    }}
                  >
                    Rename
                  </Button>
                  {isConfirmDelete ? (
                    <span className="zr-settings-confirm-group">
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          bridge.invoke("projects.delete", project.id);
                          setConfirmDeleteId(null);
                          setNotice(
                            isActive
                              ? `Removed active project "${project.name}" and cleared active selection.`
                              : `Removed "${project.name}".`,
                          );
                        }}
                      >
                        Confirm
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setConfirmDeleteId(null)}>
                        Cancel
                      </Button>
                    </span>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon="trash-bin-minimalistic"
                      onClick={() => setConfirmDeleteId(project.id)}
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

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        size="md"
        title="Add project"
        footer={
          <div className="zr-crud-form-actions">
            <Button variant="ghost" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!newName.trim() || !newPath.trim()}
              onClick={handleCreate}
            >
              Add project
            </Button>
          </div>
        }
      >
        <div className="zr-crud-stack">
          <label className="zr-crud-field">
            <span className="zr-crud-field__label">Project name</span>
            <Input
              value={newName}
              placeholder="opencore-kripton"
              onChange={(event) => setNewName(event.target.value)}
            />
          </label>
          <label className="zr-crud-field">
            <span className="zr-crud-field__label">Folder path</span>
            <Input
              monospace
              value={newPath}
              placeholder="/Users/you/Projects/app"
              onChange={(event) => setNewPath(event.target.value)}
            />
          </label>
          <label className="zr-crud-field">
            <span className="zr-crud-field__label">Repository (optional)</span>
            <Input
              monospace
              value={newRepo}
              placeholder="owner/repo"
              onChange={(event) => setNewRepo(event.target.value)}
            />
          </label>
          <label className="zr-crud-field">
            <span className="zr-crud-field__label">Default branch</span>
            <Input
              monospace
              value={newBranch}
              placeholder="main"
              onChange={(event) => setNewBranch(event.target.value)}
            />
          </label>
        </div>
      </Modal>
    </div>
  );
}

/* ---------- Devices Section ---------- */

export function DevicesSection(): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const devices = useShared<DeviceRecord[]>("kripton.devices", EMPTY_DEVICES);
  const activeDeviceId = useShared<string>("kripton.device", "local");

  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<"remote" | "cloud">("remote");
  const [os, setOs] = useState("macos");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleAdd = () => {
    const clean = name.trim();
    if (!clean) return;
    bridge.invoke("devices.add", { name: clean, kind, os, online: true });
    setName("");
    setAddOpen(false);
    setNotice(`Added device "${clean}".`);
  };

  return (
    <div className="zr-settings-page" data-section="devices">
      <SettingsPageHeader
        title={t("settings.devices.title")}
        description="Computers and cloud runners your sessions can target locally."
        actions={
          <Button variant="primary" size="sm" icon="plus" onClick={() => setAddOpen(true)}>
            Add device
          </Button>
        }
      />

      {notice ? <SettingsNote tone="success">{notice}</SettingsNote> : null}

      <SettingsSectionBlock title="Your devices">
        {devices.length === 0 ? (
          <div className="zr-crud-inline-empty">
            <span className="zr-settings-empty-card__icon">
              <Icon name="laptop" size={18} />
            </span>
            <div className="zr-settings-empty-card__title">No devices yet</div>
            <p className="zr-settings-empty-card__desc">
              Add a simulated remote machine or cloud runner to test device switching.
            </p>
          </div>
        ) : (
          devices.map((device) => {
            const isLocal = device.id === "local";
            const isActive = activeDeviceId === device.id;
            const isEditing = editingId === device.id;
            const isConfirmRemove = confirmRemoveId === device.id;

            return (
              <div key={device.id} className="zr-crud-item" data-device-id={device.id}>
                <div className="zr-crud-item__top">
                  <span className="zr-crud-icon-box">
                    <Icon name={device.kind === "cloud" ? "cloud" : "laptop"} size={16} />
                  </span>
                  <div className="zr-crud-item__info">
                    <div className="zr-crud-item__title-row">
                      {isEditing ? (
                        <div className="zr-crud-inline-edit">
                          <Input
                            size="sm"
                            value={editName}
                            aria-label="Rename device"
                            onChange={(event) => setEditName(event.target.value)}
                          />
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={!editName.trim()}
                            onClick={() => {
                              const nextName = editName.trim();
                              if (!nextName) return;
                              bridge.invoke("sessions.rename_device", {
                                id: device.id,
                                name: nextName,
                              });
                              setEditingId(null);
                              setNotice(`Renamed device to "${nextName}".`);
                            }}
                          >
                            Save
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => setEditingId(null)}>
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <>
                          <span className="zr-crud-item__title">{device.name}</span>
                          {isLocal ? (
                            <Badge size="sm" tone="neutral">
                              This device
                            </Badge>
                          ) : null}
                          {isActive ? (
                            <Badge size="sm" tone="accent">
                              Selected
                            </Badge>
                          ) : null}
                          <Badge size="sm" tone={device.online ? "success" : "neutral"} dot>
                            {device.online ? "Online" : "Offline"}
                          </Badge>
                        </>
                      )}
                    </div>
                    <div className="zr-crud-item__meta">
                      {device.kind} · {device.os}
                    </div>
                  </div>
                </div>
                <div className="zr-crud-item__actions">
                  {!isActive ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        bridge.setShared("kripton.device", device.id);
                        setNotice(`Selected "${device.name}".`);
                      }}
                    >
                      Use device
                    </Button>
                  ) : null}
                  {!isLocal ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        bridge.invoke("devices.set_online", {
                          id: device.id,
                          online: !device.online,
                        });
                      }}
                    >
                      {device.online ? "Mark offline" : "Mark online"}
                    </Button>
                  ) : null}
                  <Button
                    variant="ghost"
                    size="sm"
                    icon="pen"
                    onClick={() => {
                      setEditingId(device.id);
                      setEditName(device.name);
                    }}
                  >
                    Rename
                  </Button>
                  {!isLocal ? (
                    isConfirmRemove ? (
                      <span className="zr-settings-confirm-group">
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => {
                            bridge.invoke("devices.remove", { id: device.id });
                            setConfirmRemoveId(null);
                            setNotice(`Removed device "${device.name}".`);
                          }}
                        >
                          Confirm
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setConfirmRemoveId(null)}>
                          Cancel
                        </Button>
                      </span>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon="trash-bin-minimalistic"
                        onClick={() => setConfirmRemoveId(device.id)}
                      >
                        Remove
                      </Button>
                    )
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </SettingsSectionBlock>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        size="sm"
        title="Add device"
        footer={
          <div className="zr-crud-form-actions">
            <Button variant="ghost" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" disabled={!name.trim()} onClick={handleAdd}>
              Add device
            </Button>
          </div>
        }
      >
        <div className="zr-crud-stack">
          <label className="zr-crud-field">
            <span className="zr-crud-field__label">Device name</span>
            <Input
              value={name}
              placeholder="Mac Studio"
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <div className="zr-crud-field">
            <span className="zr-crud-field__label">Kind</span>
            <SegmentedControl<"remote" | "cloud">
              size="sm"
              ariaLabel="Device kind"
              value={kind}
              onChange={setKind}
              options={[
                { value: "remote", label: "Remote" },
                { value: "cloud", label: "Cloud" },
              ]}
            />
          </div>
          <div className="zr-crud-field">
            <span className="zr-crud-field__label">Operating system</span>
            <Select
              ariaLabel="Operating system"
              value={os}
              onChange={setOs}
              options={[
                { value: "macos", label: "macOS" },
                { value: "linux", label: "Linux" },
                { value: "windows", label: "Windows" },
              ]}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* ---------- Members Section ---------- */

export function MembersSection(): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const members = useShared<MemberRecord[]>("account.members", EMPTY_MEMBERS);
  const invitations = useShared<InvitationRecord[]>("account.invitations", EMPTY_INVITATIONS);
  const hideEmails = useShared<boolean>("plugins.hide_emails", false);

  const [showSigningKeys, setShowSigningKeys] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "member" | "viewer">("member");
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (showSigningKeys) {
    return <SigningKeysSubView onBack={() => setShowSigningKeys(false)} />;
  }

  const maskEmail = (raw: string) => {
    if (!hideEmails) return raw;
    const [, domain] = raw.split("@");
    return domain ? `••••@${domain}` : "••••";
  };

  const handleInvite = () => {
    const clean = email.trim();
    if (!clean || !clean.includes("@")) {
      setInviteError("Enter a valid email address.");
      return;
    }
    bridge.invoke("members.invite", { email: clean, role });
    setEmail("");
    setRole("member");
    setInviteError(null);
    setInviteOpen(false);
    setNotice(`Queued local invitation for ${clean}.`);
  };

  return (
    <div className="zr-settings-page" data-section="members">
      <SettingsPageHeader
        title={t("settings.members.title")}
        description="Manage organization roles, invitations, and commit signing keys locally."
        actions={
          <div className="zr-crud-row-actions">
            <Button
              variant="secondary"
              size="sm"
              icon="shield-check"
              onClick={() => setShowSigningKeys(true)}
            >
              Signing keys
            </Button>
            <Button variant="primary" size="sm" icon="plus" onClick={() => setInviteOpen(true)}>
              Invite
            </Button>
          </div>
        }
      />

      {notice ? <SettingsNote tone="success">{notice}</SettingsNote> : null}

      <SettingsSectionBlock title="Members">
        {members.length === 0 ? (
          <div className="zr-crud-inline-empty">
            <span className="zr-settings-empty-card__icon">
              <Icon name="users-group-rounded" size={18} />
            </span>
            <div className="zr-settings-empty-card__title">No team members</div>
            <p className="zr-settings-empty-card__desc">
              This workspace is running solo locally. Invite teammates to preview role management.
            </p>
          </div>
        ) : (
          members.map((member) => {
            const isConfirmRemove = confirmRemoveId === member.id;
            return (
              <div key={member.id} className="zr-crud-item" data-member-id={member.id}>
                <div className="zr-crud-item__top">
                  <span className="zr-crud-icon-box">
                    <Icon name="user-rounded" size={16} />
                  </span>
                  <div className="zr-crud-item__info">
                    <div className="zr-crud-item__title-row">
                      <span className="zr-crud-item__title">{member.name}</span>
                      {member.title ? (
                        <Badge size="sm" tone="neutral">
                          {member.title}
                        </Badge>
                      ) : null}
                    </div>
                    <div className="zr-crud-item__meta">
                      {maskEmail(member.email)} · Joined {formatDate(member.joinedAt)}
                    </div>
                  </div>
                  <div className="zr-crud-row-actions">
                    <div className="zr-crud-role-select">
                      <Select<"admin" | "member" | "viewer">
                        size="sm"
                        ariaLabel={`Role for ${member.name}`}
                        value={member.role}
                        onChange={(next) => {
                          bridge.invoke("members.set_role", { id: member.id, role: next });
                          setNotice(`Updated ${member.name}'s role to ${next}.`);
                        }}
                        options={ROLE_OPTIONS}
                      />
                    </div>
                    {isConfirmRemove ? (
                      <span className="zr-settings-confirm-group">
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => {
                            bridge.invoke("members.remove", { id: member.id });
                            setConfirmRemoveId(null);
                            setNotice(`Removed ${member.name}.`);
                          }}
                        >
                          Confirm
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setConfirmRemoveId(null)}>
                          Cancel
                        </Button>
                      </span>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon="trash-bin-minimalistic"
                        onClick={() => setConfirmRemoveId(member.id)}
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </SettingsSectionBlock>

      <SettingsSectionBlock title="Pending invitations">
        {invitations.length === 0 ? (
          <div className="zr-settings-row">
            <span className="zr-settings-row__desc">No pending invitations.</span>
          </div>
        ) : (
          invitations.map((invite) => (
            <div key={invite.id} className="zr-crud-item" data-invite-id={invite.id}>
              <div className="zr-crud-item__top">
                <span className="zr-crud-icon-box">
                  <Icon name="inbox" size={16} />
                </span>
                <div className="zr-crud-item__info">
                  <div className="zr-crud-item__title-row">
                    <span className="zr-crud-item__title">{maskEmail(invite.email)}</span>
                    <Badge size="sm" tone="warning">
                      {invite.role}
                    </Badge>
                  </div>
                  <div className="zr-crud-item__meta">
                    Sent {formatDate(invite.sentAt)} · Local simulation
                  </div>
                </div>
                <div className="zr-crud-row-actions">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      bridge.invoke("members.resend_invite", { id: invite.id });
                      setNotice(`Resent local invitation to ${invite.email}.`);
                    }}
                  >
                    Resend
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      bridge.invoke("members.revoke_invite", { id: invite.id });
                      setNotice(`Revoked invitation for ${invite.email}.`);
                    }}
                  >
                    Revoke
                  </Button>
                </div>
              </div>
            </div>
          ))
        )}
      </SettingsSectionBlock>

      <Modal
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        size="sm"
        title="Invite member"
        description="Creates a local invitation record with zero outbound email."
        footer={
          <div className="zr-crud-form-actions">
            <Button variant="ghost" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleInvite}>
              Send invite
            </Button>
          </div>
        }
      >
        <div className="zr-crud-stack">
          {inviteError ? <SettingsNote tone="danger">{inviteError}</SettingsNote> : null}
          <label className="zr-crud-field">
            <span className="zr-crud-field__label">Email address</span>
            <Input
              type="email"
              value={email}
              placeholder="teammate@example.com"
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <div className="zr-crud-field">
            <span className="zr-crud-field__label">Role</span>
            <Select<"admin" | "member" | "viewer">
              ariaLabel="Invitation role"
              value={role}
              onChange={setRole}
              options={ROLE_OPTIONS}
            />
          </div>
        </div>
      </Modal>
    </div>
  );
}

/* ---------- Archived Section ---------- */

export function ArchivedSection(): React.JSX.Element {
  const bridge = useBridge();
  const sessions = useShared<SessionRecord[]>("sessions", EMPTY_SESSIONS);
  const [prefs, setPref] = useSectionPrefs("settings.archived", {
    auto_archive_days: "never",
  });
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const archivedSessions = useMemo(
    () => sessions.filter((s) => s.archived),
    [sessions],
  );

  return (
    <div className="zr-settings-page" data-section="archived">
      <SettingsPageHeader
        title="Archived"
        description="Chats removed from your sidebar. Restore them anytime or delete permanently."
      />

      {notice ? <SettingsNote tone="success">{notice}</SettingsNote> : null}

      <SettingsSectionBlock title="Policy">
        <SettingsRow
          id="auto_archive_days"
          label="Auto-archive idle chats"
          description="Pinned, working, and waiting chats always stay visible."
          control={
            <div className="zr-settings-control-w">
              <Select
                ariaLabel="Auto-archive idle chats"
                value={prefs.auto_archive_days}
                onChange={(next) => setPref("auto_archive_days", next)}
                options={[
                  { value: "never", label: "Never" },
                  { value: "7", label: "After 7 days" },
                  { value: "30", label: "After 30 days" },
                  { value: "90", label: "After 90 days" },
                ]}
              />
            </div>
          }
        />
      </SettingsSectionBlock>

      <SettingsSectionBlock title="Archived chats">
        {archivedSessions.length === 0 ? (
          <div className="zr-crud-inline-empty">
            <span className="zr-settings-empty-card__icon">
              <Icon name="archive-minimalistic" size={18} />
            </span>
            <div className="zr-settings-empty-card__title">Nothing archived</div>
            <p className="zr-settings-empty-card__desc">
              Archived sessions appear here so you can restore or remove them later.
            </p>
          </div>
        ) : (
          archivedSessions.map((sess) => {
            const isConfirm = confirmDeleteId === sess.id;
            return (
              <div key={sess.id} className="zr-crud-item" data-archived-id={sess.id}>
                <div className="zr-crud-item__top">
                  <span className="zr-crud-icon-box">
                    <Icon name="archive-minimalistic" size={16} />
                  </span>
                  <div className="zr-crud-item__info">
                    <div className="zr-crud-item__title">{sess.title}</div>
                    <div className="zr-crud-item__meta">
                      {sess.model} · Updated {formatDate(sess.updatedAt)}
                    </div>
                  </div>
                  <div className="zr-crud-row-actions">
                    <Button
                      variant="secondary"
                      size="sm"
                      icon="archive-up-minimalistic"
                      onClick={() => {
                        bridge.invoke("sessions.unarchive", { id: sess.id });
                        setNotice(`Restored "${sess.title}".`);
                      }}
                    >
                      Restore
                    </Button>
                    {isConfirm ? (
                      <span className="zr-settings-confirm-group">
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => {
                            bridge.invoke("sessions.delete", { id: sess.id });
                            setConfirmDeleteId(null);
                            setNotice(`Deleted "${sess.title}".`);
                          }}
                        >
                          Confirm
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setConfirmDeleteId(null)}>
                          Cancel
                        </Button>
                      </span>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        icon="trash-bin-minimalistic"
                        onClick={() => setConfirmDeleteId(sess.id)}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </SettingsSectionBlock>
    </div>
  );
}

/* ---------- Shell Section ---------- */

export function ShellSection(): React.JSX.Element {
  const [prefs, setPref] = useSectionPrefs("settings.shell", {
    shell_path: "/bin/zsh",
    login_shell: true,
    inherit_env: true,
    history_size: "1000",
    custom_path: "",
  });

  return (
    <div className="zr-settings-page" data-section="shell">
      <SettingsPageHeader
        title="Shell"
        description="Defaults for the integrated virtual terminal and command execution."
      />

      <SettingsSectionBlock title="Terminal environment">
        <SettingsRow
          id="shell_path"
          label="Default shell"
          description="Used when initializing new terminal sessions."
          control={
            <div className="zr-settings-control-w">
              <Select
                ariaLabel="Default shell"
                value={prefs.shell_path}
                onChange={(next) => setPref("shell_path", next)}
                options={[
                  { value: "/bin/zsh", label: "zsh (/bin/zsh)" },
                  { value: "/bin/bash", label: "bash (/bin/bash)" },
                  { value: "/opt/homebrew/bin/fish", label: "fish" },
                ]}
              />
            </div>
          }
        />
        <SettingsRow
          id="login_shell"
          label="Run as login shell"
          description="Loads profile scripts before running commands."
          control={
            <Switch
              ariaLabel="Run as login shell"
              checked={prefs.login_shell}
              onChange={(checked) => setPref("login_shell", checked)}
            />
          }
        />
        <SettingsRow
          id="inherit_env"
          label="Inherit environment variables"
          description="Expose non-sensitive workspace variables to commands."
          control={
            <Switch
              ariaLabel="Inherit environment variables"
              checked={prefs.inherit_env}
              onChange={(checked) => setPref("inherit_env", checked)}
            />
          }
        />
        <SettingsRow
          id="history_size"
          label="Scrollback lines"
          description="Maximum retained lines in the terminal buffer."
          control={
            <div className="zr-settings-control-w">
              <Select
                ariaLabel="Scrollback lines"
                value={prefs.history_size}
                onChange={(next) => setPref("history_size", next)}
                options={[
                  { value: "500", label: "500 lines" },
                  { value: "1000", label: "1,000 lines" },
                  { value: "5000", label: "5,000 lines" },
                ]}
              />
            </div>
          }
        />
        <SettingsRow
          id="custom_path"
          label="Extra PATH entries"
          description="Colon-separated directories prepended to PATH."
          stacked
          control={
            <Input
              monospace
              value={prefs.custom_path}
              placeholder="/opt/homebrew/bin:~/.cargo/bin"
              aria-label="Extra PATH entries"
              onChange={(event) => setPref("custom_path", event.target.value)}
            />
          }
        />
      </SettingsSectionBlock>
    </div>
  );
}

/* ---------- Search Section ---------- */

export function SearchSection(): React.JSX.Element {
  const t = useT();
  const projects = useShared<ProjectRecord[]>("projects", EMPTY_PROJECTS);
  const sessions = useShared<SessionRecord[]>("sessions", EMPTY_SESSIONS);
  const [prefs, setPref] = useSectionPrefs("settings.search", {
    index_workspace: true,
    include_hidden: false,
    respect_gitignore: true,
    max_results: "50",
    fuzzy_match: true,
  });
  const [testQuery, setTestQuery] = useState("");

  const sectionHits = useMemo(
    () => filterSettingsSections(SETTINGS_SECTION_META, testQuery, t),
    [t, testQuery],
  );

  return (
    <div className="zr-settings-page" data-section="search">
      <SettingsPageHeader
        title="Search"
        description="Control how local file, chat, and settings indexing behaves."
      />

      <SettingsSectionBlock title="Indexing">
        <SettingsRow
          id="index_workspace"
          label="Index workspace files"
          description="Enable fast filename and content search across virtual files."
          control={
            <Switch
              ariaLabel="Index workspace files"
              checked={prefs.index_workspace}
              onChange={(checked) => setPref("index_workspace", checked)}
            />
          }
        />
        <SettingsRow
          id="respect_gitignore"
          label="Respect .gitignore"
          description="Skip ignored build outputs and dependency directories."
          control={
            <Switch
              ariaLabel="Respect .gitignore"
              checked={prefs.respect_gitignore}
              onChange={(checked) => setPref("respect_gitignore", checked)}
            />
          }
        />
        <SettingsRow
          id="include_hidden"
          label="Include hidden dotfiles"
          description="Allow matches inside dot-prefixed configuration files."
          control={
            <Switch
              ariaLabel="Include hidden dotfiles"
              checked={prefs.include_hidden}
              onChange={(checked) => setPref("include_hidden", checked)}
            />
          }
        />
        <SettingsRow
          id="fuzzy_match"
          label="Fuzzy title matching"
          description="Match partial tokens across settings and command palette."
          control={
            <Switch
              ariaLabel="Fuzzy title matching"
              checked={prefs.fuzzy_match}
              onChange={(checked) => setPref("fuzzy_match", checked)}
            />
          }
        />
        <SettingsRow
          id="max_results"
          label="Max results"
          description="Cap displayed hits per search query."
          control={
            <div className="zr-settings-control-w">
              <Select
                ariaLabel="Max results"
                value={prefs.max_results}
                onChange={(next) => setPref("max_results", next)}
                options={[
                  { value: "25", label: "25 results" },
                  { value: "50", label: "50 results" },
                  { value: "100", label: "100 results" },
                ]}
              />
            </div>
          }
        />
      </SettingsSectionBlock>

      <SettingsSectionBlock title="Local index status">
        <SettingsRow
          label="Indexed scope"
          description={`${projects.length} projects · ${sessions.length} sessions · ${SETTINGS_SECTION_META.length} settings pages`}
          control={<Badge tone="success">Ready</Badge>}
        />
        <SettingsRow
          label="Test settings filter"
          description={`Matches ${sectionHits.length} of ${SETTINGS_SECTION_META.length} sections`}
          stacked
          control={
            <Input
              size="sm"
              icon="search"
              value={testQuery}
              placeholder="Try: oauth, parallax, voice..."
              aria-label="Test settings filter"
              onChange={(event) => setTestQuery(event.target.value)}
            />
          }
        />
      </SettingsSectionBlock>
    </div>
  );
}

/* ---------- Appshots Section ---------- */

export function AppshotsSection(): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const captured = useShared("appshots.captured", EMPTY_CAPTURES);
  const [prefs, setPref] = useSectionPrefs("settings.appshots", {
    enabled: true,
    screen_recording_ready: false,
    accessibility_ready: false,
  });
  const [notice, setNotice] = useState<string | null>(null);

  const handleCapture = () => {
    const id = `shot-${Date.now().toString(36)}`;
    const shot = {
      id,
      appName: "OpenCore Kripton",
      windowTitle: "Settings — Appshots",
      dimensions: "1280 × 800",
      capturedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      extractedText: prefs.accessibility_ready
        ? "Simulated local OCR text extracted from window preview."
        : undefined,
    };
    bridge.invoke("appshots.request");
    bridge.setShared("appshots.captured", [shot, ...captured].slice(0, 8));
    setNotice("Staged mock window capture locally.");
  };

  return (
    <div className="zr-settings-page" data-section="appshots">
      <SettingsPageHeader
        title={t("settings.appshots.title")}
        description="Capture local window previews to share context with agents. Permissions are simulated locally."
        actions={
          <Button
            variant="primary"
            size="sm"
            icon="monitor"
            disabled={!prefs.enabled || !prefs.screen_recording_ready}
            onClick={handleCapture}
          >
            Mock capture
          </Button>
        }
      />

      {notice ? <SettingsNote tone="success">{notice}</SettingsNote> : null}

      <SettingsSectionBlock title="Permissions (simulated)">
        <SettingsRow
          id="appshots_enabled"
          label="Enable Appshots"
          description="Allow staging local window screenshots into chats."
          control={
            <Switch
              ariaLabel="Enable Appshots"
              checked={prefs.enabled}
              onChange={(checked) => setPref("enabled", checked)}
            />
          }
        />
        <SettingsRow
          id="appshots_screen"
          label="Screen Recording permission"
          description="Required to stage window previews."
          control={
            <Switch
              ariaLabel="Screen Recording permission"
              checked={prefs.screen_recording_ready}
              onChange={(checked) => setPref("screen_recording_ready", checked)}
            />
          }
        />
        <SettingsRow
          id="appshots_ax"
          label="Accessibility permission"
          description="Optional: extracts readable UI text alongside captures."
          control={
            <Switch
              ariaLabel="Accessibility permission"
              checked={prefs.accessibility_ready}
              onChange={(checked) => setPref("accessibility_ready", checked)}
            />
          }
        />
      </SettingsSectionBlock>

      <SettingsSectionBlock title="Captured previews">
        {captured.length === 0 ? (
          <div className="zr-crud-inline-empty">
            <span className="zr-settings-empty-card__icon">
              <Icon name="monitor" size={18} />
            </span>
            <div className="zr-settings-empty-card__title">No captures yet</div>
            <p className="zr-settings-empty-card__desc">
              Enable Screen Recording permission above and click Mock capture to stage a preview.
            </p>
          </div>
        ) : (
          captured.map((shot) => (
            <div key={shot.id} className="zr-crud-item" data-appshot-id={shot.id}>
              <div className="zr-crud-item__top">
                <span className="zr-crud-icon-box">
                  <Icon name="monitor" size={16} />
                </span>
                <div className="zr-crud-item__info">
                  <div className="zr-crud-item__title">{shot.windowTitle}</div>
                  <div className="zr-crud-item__meta">
                    {shot.appName} · {shot.dimensions} · {shot.capturedAt}
                  </div>
                  {shot.extractedText ? (
                    <div className="zr-settings-mono">{shot.extractedText}</div>
                  ) : null}
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  icon="trash-bin-minimalistic"
                  onClick={() => {
                    bridge.setShared(
                      "appshots.captured",
                      captured.filter((c) => c.id !== shot.id),
                    );
                  }}
                >
                  Remove
                </Button>
              </div>
            </div>
          ))
        )}
      </SettingsSectionBlock>
    </div>
  );
}

/* ---------- Browser Section ---------- */

export function BrowserSection(): React.JSX.Element {
  const t = useT();
  const [prefs, setPref] = useSectionPrefs("settings.browser", {
    allow_localhost: true,
    block_popups: true,
    persist_cookies: false,
    external_open: "ask",
    user_agent: "desktop",
  });

  return (
    <div className="zr-settings-page" data-section="browser">
      <SettingsPageHeader
        title={t("settings.browser.title")}
        description="Privacy and safety preferences for the embedded preview browser."
      />

      <SettingsNote tone="neutral">
        The embedded browser allows only http/https URLs and keeps external navigation sandboxed with explicit open confirmation.
      </SettingsNote>

      <SettingsSectionBlock title="Safety & navigation">
        <SettingsRow
          id="browser_localhost"
          label="Allow localhost previews"
          description="Permit connecting to local dev servers started in your workspace."
          control={
            <Switch
              ariaLabel="Allow localhost previews"
              checked={prefs.allow_localhost}
              onChange={(checked) => setPref("allow_localhost", checked)}
            />
          }
        />
        <SettingsRow
          id="browser_popups"
          label="Block pop-up windows"
          description="Prevent embedded pages from spawning unsolicited tabs."
          control={
            <Switch
              ariaLabel="Block pop-up windows"
              checked={prefs.block_popups}
              onChange={(checked) => setPref("block_popups", checked)}
            />
          }
        />
        <SettingsRow
          id="browser_cookies"
          label="Persist cookies across reloads"
          description="Off keeps preview sessions isolated between launches."
          control={
            <Switch
              ariaLabel="Persist cookies across reloads"
              checked={prefs.persist_cookies}
              onChange={(checked) => setPref("persist_cookies", checked)}
            />
          }
        />
        <SettingsRow
          id="browser_external_open"
          label="External links"
          description="How links outside localhost are handled."
          control={
            <div className="zr-settings-control-w">
              <Select
                ariaLabel="External links"
                value={prefs.external_open}
                onChange={(next) => setPref("external_open", next)}
                options={[
                  { value: "ask", label: "Ask before opening" },
                  { value: "system", label: "System browser" },
                  { value: "block", label: "Stay sandboxed" },
                ]}
              />
            </div>
          }
        />
        <SettingsRow
          id="browser_ua"
          label="Viewport profile"
          description="Default user-agent layout presented to previews."
          control={
            <SegmentedControl
              size="sm"
              ariaLabel="Viewport profile"
              value={prefs.user_agent}
              onChange={(next) => setPref("user_agent", next)}
              options={[
                { value: "desktop", label: "Desktop" },
                { value: "mobile", label: "Mobile" },
              ]}
            />
          }
        />
      </SettingsSectionBlock>
    </div>
  );
}

/* ---------- Browser History Section ---------- */

export function BrowserHistorySection(): React.JSX.Element {
  const bridge = useBridge();
  const history = useShared<BrowserHistoryEntry[]>("browser.history", EMPTY_HISTORY);
  const [query, setQuery] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return history;
    return history.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.url.toLowerCase().includes(q),
    );
  }, [history, query]);

  return (
    <div className="zr-settings-page" data-section="browser_history">
      <SettingsPageHeader
        title="History"
        description="Local URLs opened inside the sandboxed preview browser."
        actions={
          history.length > 0 ? (
            confirmClear ? (
              <span className="zr-settings-confirm-group">
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    bridge.setShared("browser.history", []);
                    setConfirmClear(false);
                  }}
                >
                  Confirm clear
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmClear(false)}>
                  Cancel
                </Button>
              </span>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                icon="trash-bin-minimalistic"
                onClick={() => setConfirmClear(true)}
              >
                Clear history
              </Button>
            )
          ) : undefined
        }
      />

      <Input
        size="sm"
        icon="search"
        value={query}
        placeholder="Filter visited pages"
        aria-label="Filter visited pages"
        onChange={(event) => setQuery(event.target.value)}
      />

      <SettingsSectionBlock title="Visited pages">
        {filtered.length === 0 ? (
          <div className="zr-crud-inline-empty">
            <span className="zr-settings-empty-card__icon">
              <Icon name="clock-circle" size={18} />
            </span>
            <div className="zr-settings-empty-card__title">
              {history.length === 0 ? "No browsing history" : "No matching entries"}
            </div>
            <p className="zr-settings-empty-card__desc">
              {history.length === 0
                ? "Pages visited in the preview browser are recorded locally here."
                : "Adjust your search filter to view earlier pages."}
            </p>
          </div>
        ) : (
          filtered.map((entry) => (
            <div key={entry.id} className="zr-crud-item" data-history-id={entry.id}>
              <div className="zr-crud-item__top">
                <span className="zr-crud-icon-box">
                  <Icon name="global" size={16} />
                </span>
                <div className="zr-crud-item__info">
                  <div className="zr-crud-item__title">{entry.title}</div>
                  <div className="zr-settings-mono zr-crud-ellipsis">{entry.url}</div>
                </div>
                <div className="zr-crud-row-actions">
                  <span className="zr-crud-item__meta">{entry.visitedAt}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    icon="close"
                    aria-label={`Remove ${entry.title}`}
                    onClick={() => {
                      bridge.setShared(
                        "browser.history",
                        history.filter((h) => h.id !== entry.id),
                      );
                    }}
                  />
                </div>
              </div>
            </div>
          ))
        )}
      </SettingsSectionBlock>
    </div>
  );
}

/* ---------- Activity Section ---------- */

export function ActivitySection(): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const events = useShared("files.events", EMPTY_EVENTS);
  const [filter, setFilter] = useState<"all" | "files" | "git">("all");
  const [prefs, setPref] = useSectionPrefs("settings.activity", {
    track_edits: true,
    track_git: true,
    retention_days: "30",
  });

  const filtered = useMemo(() => {
    if (filter === "all") return events;
    if (filter === "git") return events.filter((e) => e.kind.startsWith("git."));
    return events.filter((e) => !e.kind.startsWith("git."));
  }, [events, filter]);

  return (
    <div className="zr-settings-page" data-section="activity">
      <SettingsPageHeader
        title={t("settings.activity.title")}
        description="Local workspace event log covering virtual file edits and git operations."
        actions={
          events.length > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => bridge.setShared("files.events", [])}
            >
              Clear log
            </Button>
          ) : undefined
        }
      />

      <SettingsSectionBlock title="Tracking">
        <SettingsRow
          id="activity_edits"
          label="Record file edits"
          description="Log create, write, move, and delete operations locally."
          control={
            <Switch
              ariaLabel="Record file edits"
              checked={prefs.track_edits}
              onChange={(checked) => setPref("track_edits", checked)}
            />
          }
        />
        <SettingsRow
          id="activity_git"
          label="Record git actions"
          description="Log stage, commit, discard, and branch checkouts."
          control={
            <Switch
              ariaLabel="Record git actions"
              checked={prefs.track_git}
              onChange={(checked) => setPref("track_git", checked)}
            />
          }
        />
        <SettingsRow
          id="activity_retention"
          label="Log retention"
          description="How long local activity records stay in storage."
          control={
            <div className="zr-settings-control-w">
              <Select
                ariaLabel="Log retention"
                value={prefs.retention_days}
                onChange={(next) => setPref("retention_days", next)}
                options={[
                  { value: "7", label: "7 days" },
                  { value: "30", label: "30 days" },
                  { value: "90", label: "90 days" },
                ]}
              />
            </div>
          }
        />
      </SettingsSectionBlock>

      <div className="zr-crud-modal-bar">
        <SegmentedControl<"all" | "files" | "git">
          size="sm"
          ariaLabel="Filter activity events"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: `All (${events.length})` },
            { value: "files", label: "Files" },
            { value: "git", label: "Git" },
          ]}
        />
      </div>

      <SettingsSectionBlock title="Recent events">
        {filtered.length === 0 ? (
          <div className="zr-crud-inline-empty">
            <span className="zr-settings-empty-card__icon">
              <Icon name="inbox" size={18} />
            </span>
            <div className="zr-settings-empty-card__title">No activity yet</div>
            <p className="zr-settings-empty-card__desc">
              Edit files or run git commands in the workspace to populate this local log.
            </p>
          </div>
        ) : (
          filtered.map((evt, idx) => (
            <div key={`${evt.kind}-${evt.timestamp}-${idx}`} className="zr-settings-row">
              <div className="zr-settings-row__text">
                <div className="zr-crud-item__title-row">
                  <Badge size="sm" tone={evt.kind.startsWith("git.") ? "accent" : "info"}>
                    {evt.kind}
                  </Badge>
                  <span className="zr-settings-mono">{evt.path}</span>
                </div>
              </div>
              <span className="zr-crud-item__meta">{formatDate(evt.timestamp)}</span>
            </div>
          ))
        )}
      </SettingsSectionBlock>
    </div>
  );
}

/* ---------- Store Section ---------- */

export function StoreSection(): React.JSX.Element {
  const bridge = useBridge();
  const projects = useShared<ProjectRecord[]>("projects", EMPTY_PROJECTS);
  const sessions = useShared<SessionRecord[]>("sessions", EMPTY_SESSIONS);
  const mcpServers = useShared<McpServerRecord[]>("mcp.servers", EMPTY_MCP);
  const agents = useShared<ProviderRecord[]>("agents", EMPTY_AGENTS);
  const [prefs, setPref] = useSectionPrefs("settings.store", {
    auto_prune_days: "90",
    compress_history: false,
  });
  const [confirmClearCaches, setConfirmClearCaches] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const storageBytes = useMemo(() => {
    if (typeof window === "undefined") return 0;
    try {
      const raw = window.localStorage.getItem(BRIDGE_STORAGE_KEY) ?? "";
      return raw.length * 2;
    } catch {
      return 0;
    }
  }, [agents.length, mcpServers.length, projects.length, sessions.length]);

  const handleClearCaches = () => {
    bridge.setShared("files.events", []);
    bridge.setShared("browser.history", []);
    bridge.setShared("appshots.captured", []);
    setConfirmClearCaches(false);
    setNotice("Cleared local caches (events, browser history, and appshot previews).");
  };

  return (
    <div className="zr-settings-page" data-section="store">
      <SettingsPageHeader
        title="Store"
        description={`Inspect and manage data persisted locally under ${BRIDGE_STORAGE_KEY}.`}
      />

      {notice ? <SettingsNote tone="success">{notice}</SettingsNote> : null}

      <SettingsSectionBlock title="Local snapshot">
        <SettingsRow
          label="Storage key"
          description="Single versioned JSON envelope for offline state."
          control={<span className="zr-settings-mono">{BRIDGE_STORAGE_KEY}</span>}
        />
        <SettingsRow
          label="Estimated size"
          description="Calculated from persisted browser storage."
          control={<Badge tone="neutral">{formatBytes(storageBytes)}</Badge>}
        />
        <SettingsRow
          label="Records"
          description={`${projects.length} projects · ${sessions.length} sessions · ${agents.length} agents · ${mcpServers.length} MCP servers`}
          control={<Badge tone="success">Local</Badge>}
        />
      </SettingsSectionBlock>

      <SettingsSectionBlock title="Maintenance">
        <SettingsRow
          id="store_prune"
          label="Auto-prune event logs"
          description="Trim older local activity entries automatically."
          control={
            <div className="zr-settings-control-w">
              <Select
                ariaLabel="Auto-prune event logs"
                value={prefs.auto_prune_days}
                onChange={(next) => setPref("auto_prune_days", next)}
                options={[
                  { value: "30", label: "30 days" },
                  { value: "90", label: "90 days" },
                  { value: "never", label: "Never" },
                ]}
              />
            </div>
          }
        />
        <SettingsRow
          id="store_compress"
          label="Compact snapshots"
          description="Prefer trimmed diffs inside local history checkpoints."
          control={
            <Switch
              ariaLabel="Compact snapshots"
              checked={prefs.compress_history}
              onChange={(checked) => setPref("compress_history", checked)}
            />
          }
        />
        <SettingsRow
          label="Clear transient caches"
          description="Clears activity events, browser history, and appshots without removing projects or chats."
          control={
            confirmClearCaches ? (
              <span className="zr-settings-confirm-group">
                <Button variant="destructive" size="sm" onClick={handleClearCaches}>
                  Confirm clear
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setConfirmClearCaches(false)}>
                  Cancel
                </Button>
              </span>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                icon="trash-bin-minimalistic"
                onClick={() => setConfirmClearCaches(true)}
              >
                Clear caches
              </Button>
            )
          }
        />
      </SettingsSectionBlock>
    </div>
  );
}
