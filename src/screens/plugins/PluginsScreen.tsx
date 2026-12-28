import React, { useCallback, useMemo, useState } from "react";
import { useBridge, useShared } from "../../bridge/client";
import {
  Badge,
  Button,
  Icon,
  Input,
  Modal,
  ScrollArea,
  Switch,
  Tabs,
  Toast,
  ToastViewport,
} from "../../ds";
import { applyBrandCopy, useI18n } from "../../i18n";
import { PluginConsentModal } from "./PluginConsentModal";
import { PluginSettingsForm } from "./PluginSettingsForm";
import {
  canEnablePlugin,
  filterPlugins,
  formatAuthorLabel,
  getPluginIconName,
  getPluginSettingsFields,
  type PluginRecord,
  type PluginSettingField,
  type PluginsTab,
} from "./pluginsLogic";
import "./plugins.css";

export { canEnablePlugin, type PluginRecord, type PluginSettingField };

const EMPTY_PLUGINS: PluginRecord[] = [];
const EMPTY_PLUGIN_SETTINGS: Record<string, Record<string, unknown>> = {};

const TAB_ITEMS: Array<{ value: PluginsTab; label: string }> = [
  { value: "installed", label: "Installed" },
  { value: "yours", label: "Yours" },
];

const INSTALL_PERMISSION_OPTIONS = [
  { id: "ui.add", label: "Add UI controls" },
  { id: "sessions.read", label: "Read session titles" },
  { id: "files.read", label: "Read project file names" },
  { id: "network", label: "Connect to the internet" },
  { id: "compose", label: "Insert text in message box" },
];

export interface PluginsScreenProps {
  initialPluginId?: string;
  initialModalMode?: "consent" | "tampered" | "review";
}

interface PluginRpcResponse {
  ok?: boolean;
  error?: string;
  reason?: string;
}

interface ToastState {
  tone: "neutral" | "success" | "warning" | "danger";
  message: string;
}

export function PluginsScreen({
  initialPluginId,
  initialModalMode,
}: PluginsScreenProps): React.JSX.Element {
  const bridge = useBridge();
  const { brandMode } = useI18n();
  const plugins = useShared<PluginRecord[]>("plugins", EMPTY_PLUGINS);
  const sharedSettings = useShared<Record<string, Record<string, unknown>>>(
    "plugins.settings",
    EMPTY_PLUGIN_SETTINGS,
  );

  const [tab, setTab] = useState<PluginsTab>("installed");
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(initialPluginId ?? null);
  const [modalPluginId, setModalPluginId] = useState<string | null>(
    initialModalMode && initialPluginId ? initialPluginId : null,
  );
  const [modalMode, setModalMode] = useState<"consent" | "tampered" | "review" | undefined>(
    initialModalMode,
  );
  const [installOpen, setInstallOpen] = useState(false);
  const [installName, setInstallName] = useState("");
  const [installDescription, setInstallDescription] = useState("");
  const [installSource, setInstallSource] = useState("");
  const [installPerms, setInstallPerms] = useState<string[]>(["ui.add"]);
  const [toast, setToast] = useState<ToastState | null>(null);

  const visiblePlugins = useMemo(
    () => filterPlugins(plugins, query, tab),
    [plugins, query, tab],
  );

  const activeModalPlugin = useMemo(
    () =>
      modalPluginId
        ? (plugins.find((pl) => pl.id === modalPluginId) ?? null)
        : null,
    [modalPluginId, plugins],
  );

  const openModal = useCallback(
    (plugin: PluginRecord, explicitMode?: "consent" | "tampered" | "review") => {
      const resolvedMode =
        explicitMode ??
        (plugin.tampered
          ? "tampered"
          : plugin.needsConsent
            ? "consent"
            : "review");
      setModalPluginId(plugin.id);
      setModalMode(resolvedMode);
      bridge.invoke("plugins.review", { id: plugin.id });
    },
    [bridge],
  );

  const closeModal = useCallback(() => {
    setModalPluginId(null);
    setModalMode(undefined);
    if (bridge.getShared("plugins.request") != null) {
      bridge.setShared("plugins.request", null);
    }
  }, [bridge]);

  const handleToggle = useCallback(
    (plugin: PluginRecord, nextEnabled: boolean) => {
      if (nextEnabled) {
        const guard = canEnablePlugin(plugin);
        if (!guard.ok) {
          openModal(plugin, guard.reason === "tampered" ? "tampered" : "consent");
          setToast({
            tone: guard.reason === "tampered" ? "danger" : "warning",
            message:
              guard.reason === "tampered"
                ? `${plugin.name} is locked because it changed after you allowed it.`
                : `Review and allow ${plugin.name} before turning it on.`,
          });
          return;
        }
      }

      const result = bridge.callSync<PluginRpcResponse>("plugins.set_off", {
        id: plugin.id,
        off: !nextEnabled,
      });

      if (result && result.ok === false) {
        openModal(plugin, result.reason === "tampered" ? "tampered" : "consent");
        setToast({
          tone: "danger",
          message: result.error ?? `Couldn't turn ${plugin.name} on or off.`,
        });
        return;
      }

      setToast({
        tone: "success",
        message: `${plugin.name} ${nextEnabled ? "enabled" : "turned off"}.`,
      });
    },
    [bridge, openModal],
  );

  const handleAllow = useCallback(
    (pluginId: string) => {
      const plugin = plugins.find((pl) => pl.id === pluginId);
      const result = bridge.callSync<PluginRpcResponse>("plugins.decide", {
        id: pluginId,
        allow: true,
      });
      if (result && result.ok === false) {
        setToast({
          tone: "danger",
          message: result.error ?? "Couldn't allow plugin.",
        });
        return;
      }
      closeModal();
      setToast({
        tone: "success",
        message: `${plugin?.name ?? "Plugin"} allowed and enabled.`,
      });
    },
    [bridge, closeModal, plugins],
  );

  const handleDeny = useCallback(
    (pluginId: string) => {
      const plugin = plugins.find((pl) => pl.id === pluginId);
      bridge.invoke("plugins.decide", { id: pluginId, allow: false });
      closeModal();
      setToast({
        tone: "neutral",
        message: `${plugin?.name ?? "Plugin"} left turned off.`,
      });
    },
    [bridge, closeModal, plugins],
  );

  const handleReinstall = useCallback(
    (pluginId: string) => {
      const plugin = plugins.find((pl) => pl.id === pluginId);
      const result = bridge.callSync<PluginRpcResponse & { plugin?: PluginRecord }>(
        "plugins.reinstall",
        {
          id: pluginId,
        },
      );
      if (result && result.ok === false) {
        setToast({
          tone: "danger",
          message: result.error ?? "Couldn't reinstall plugin.",
        });
        return;
      }
      closeModal();
      if (result?.plugin?.needsConsent === true) {
        setToast({
          tone: "warning",
          message: `${plugin?.name ?? "Plugin"} reinstalled cleanly. Review and allow it before turning it on.`,
        });
      } else {
        setToast({
          tone: "success",
          message: `${plugin?.name ?? "Plugin"} reinstalled cleanly. You can turn it back on now.`,
        });
      }
    },
    [bridge, closeModal, plugins],
  );

  const handleRemove = useCallback(
    (pluginId: string) => {
      const plugin = plugins.find((pl) => pl.id === pluginId);
      if (!plugin) return;
      const method = plugin.tampered ? "plugins.remove_tampered" : "plugins.remove";
      const result = bridge.callSync<PluginRpcResponse>(method, { id: pluginId });
      if (result && result.ok === false) {
        setToast({
          tone: "danger",
          message: result.error ?? `Couldn't remove ${plugin.name}.`,
        });
        return;
      }
      if (expandedId === pluginId) {
        setExpandedId(null);
      }
      closeModal();
      setToast({
        tone: "neutral",
        message: `Removed ${plugin.name}.`,
      });
    },
    [bridge, closeModal, expandedId, plugins],
  );

  const handleSettingChange = useCallback(
    (pluginId: string, key: string, value: unknown) => {
      const result = bridge.callSync<PluginRpcResponse>("plugins.setting_set", {
        pluginId,
        key,
        value,
      });
      if (result && result.ok === false) {
        setToast({
          tone: "danger",
          message: result.error ?? "Couldn't save plugin setting.",
        });
      }
    },
    [bridge],
  );

  const handleCheckUpdates = useCallback(() => {
    bridge.invoke("plugins.check_updates", {});
    setToast({
      tone: "neutral",
      message: "All installed plugins are up to date.",
    });
  }, [bridge]);

  const handleInstallSubmit = useCallback(() => {
    const trimmedName = installName.trim();
    if (!trimmedName) return;
    const result = bridge.callSync<PluginRpcResponse & { plugin?: PluginRecord }>(
      "plugins.install",
      {
        name: trimmedName,
        description: installDescription.trim(),
        sourceUrl: installSource.trim() || undefined,
        permissions: installPerms,
      },
    );
    if (result && result.ok === false) {
      setToast({
        tone: "danger",
        message: result.error ?? "Couldn't install the plugin.",
      });
      return;
    }
    setInstallOpen(false);
    setInstallName("");
    setInstallDescription("");
    setInstallSource("");
    setInstallPerms(["ui.add"]);
    setToast({
      tone: "warning",
      message: `Installed ${trimmedName}. Review its permissions before enabling.`,
    });
    if (result?.plugin) {
      openModal(result.plugin, "consent");
    }
  }, [bridge, installDescription, installName, installPerms, installSource, openModal]);

  const toggleInstallPerm = (permId: string) => {
    setInstallPerms((prev) =>
      prev.includes(permId) ? prev.filter((item) => item !== permId) : [...prev, permId],
    );
  };

  return (
    <section
      className="zr-plugins-screen"
      aria-label={applyBrandCopy("Plugins", brandMode)}
    >
      <header className="zr-plugins-header">
        <div className="zr-plugins-header__titles">
          <h1 className="zr-plugins-header__title">Plugins</h1>
          <p className="zr-plugins-header__desc">
            {applyBrandCopy(
              "What plugins add to OpenCore Kripton on each of your computers, and the tools they give your agents.",
              brandMode,
            )}
          </p>
        </div>
        <div className="zr-plugins-header__actions">
          <Button
            variant="ghost"
            size="sm"
            icon="refresh"
            onClick={handleCheckUpdates}
          >
            Check updates
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon="plus"
            onClick={() => setInstallOpen(true)}
          >
            Install
          </Button>
        </div>
      </header>

      <div className="zr-plugins-toolbar">
        <Tabs<PluginsTab>
          items={TAB_ITEMS}
          value={tab}
          onChange={setTab}
          ariaLabel="Plugins"
        />
        <div className="zr-plugins-search">
          <Input
            size="sm"
            icon="search"
            value={query}
            placeholder="Search plugins"
            aria-label="Search plugins"
            onChange={(event) => setQuery(event.target.value)}
            trailing={
              query ? (
                <button
                  type="button"
                  className="zr-plugins-search__clear"
                  aria-label="Clear search"
                  onClick={() => setQuery("")}
                >
                  <Icon name="close" size={12} />
                </button>
              ) : null
            }
          />
        </div>
      </div>

      <ScrollArea className="zr-plugins-scroll">
        <div className="zr-plugins-list">
          {visiblePlugins.length === 0 ? (
            <div className="zr-plugins-empty">
              <span className="zr-plugins-empty__icon">
                <Icon name="plug-circle" size={20} />
              </span>
              <h2 className="zr-plugins-empty__title">
                {query
                  ? "No matching plugins"
                  : tab === "yours"
                    ? "None of yours yet"
                    : "No plugins yet"}
              </h2>
              <p className="zr-plugins-empty__desc">
                {query
                  ? "Try a different name, author, or permission keyword."
                  : "Install a local plugin to review its capabilities and manage settings here."}
              </p>
            </div>
          ) : (
            visiblePlugins.map((plugin) => {
              const fields = getPluginSettingsFields(plugin);
              const isExpanded = expandedId === plugin.id;
              const isTampered = plugin.tampered === true;
              const needsConsent = !isTampered && plugin.needsConsent === true;
              const enableCheck = canEnablePlugin(plugin);
              const authorLabel = formatAuthorLabel(plugin, brandMode);
              const permissionCount = new Set([
                ...plugin.permissions,
                ...(plugin.pendingPermissions ?? []),
              ]).size;

              return (
                <article
                  key={plugin.id}
                  className={[
                    "zr-plugin-card",
                    isTampered ? "zr-plugin-card--tampered" : "",
                    needsConsent ? "zr-plugin-card--consent" : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  data-plugin-id={plugin.id}
                  data-plugin-state={
                    isTampered
                      ? "tampered"
                      : needsConsent
                        ? "needs-consent"
                        : plugin.enabled
                          ? "enabled"
                          : "disabled"
                  }
                >
                  <div className="zr-plugin-card__main">
                    <span className="zr-plugin-card__icon" aria-hidden="true">
                      <Icon name={getPluginIconName(plugin)} size={18} />
                    </span>

                    <div className="zr-plugin-card__info">
                      <div className="zr-plugin-card__title-row">
                        <h2 className="zr-plugin-card__name">{plugin.name}</h2>
                        <Badge tone="neutral" variant="outline" size="sm">
                          v{plugin.version}
                        </Badge>
                        {plugin.builtin ? (
                          <Badge tone="accent" size="sm">
                            Built-in
                          </Badge>
                        ) : null}
                        {isTampered ? (
                          <Badge tone="danger" icon="danger-triangle" size="sm">
                            Tampered
                          </Badge>
                        ) : needsConsent ? (
                          <Badge tone="warning" icon="shield-check" size="sm">
                            Review required
                          </Badge>
                        ) : (
                          <Badge tone={plugin.enabled ? "success" : "neutral"} size="sm">
                            {plugin.enabled ? "On" : "Off"}
                          </Badge>
                        )}
                      </div>

                      <div className="zr-plugin-card__meta">
                        <span>{authorLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {permissionCount === 1
                            ? "1 permission"
                            : `${permissionCount} permissions`}
                        </span>
                      </div>

                      <p className="zr-plugin-card__desc">
                        {applyBrandCopy(plugin.description, brandMode)}
                      </p>
                    </div>

                    <div className="zr-plugin-card__controls">
                      {fields.length > 0 ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon="settings"
                          aria-expanded={isExpanded}
                          onClick={() =>
                            setExpandedId((prev) =>
                              prev === plugin.id ? null : plugin.id,
                            )
                          }
                        >
                          Settings
                        </Button>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="sm"
                        icon="shield-check"
                        onClick={() => openModal(plugin)}
                      >
                        Review
                      </Button>
                      <Switch
                        ariaLabel={`Toggle ${plugin.name}`}
                        checked={plugin.enabled}
                        disabled={!plugin.enabled && !enableCheck.ok && isTampered}
                        onChange={(checked) => handleToggle(plugin, checked)}
                      />
                    </div>
                  </div>

                  {isTampered ? (
                    <div className="zr-plugin-banner zr-plugin-banner--danger" role="alert">
                      <Icon name="danger-triangle" size={16} />
                      <div className="zr-plugin-banner__body">
                        <strong>Changed since you allowed it</strong>
                        <span>
                          {plugin.tamperedReason
                            ? applyBrandCopy(plugin.tamperedReason, brandMode)
                            : "This plugin is locked until you reinstall or remove it."}
                        </span>
                      </div>
                      <div className="zr-plugin-banner__actions">
                        <Button
                          variant="secondary"
                          size="sm"
                          icon="refresh"
                          onClick={() => handleReinstall(plugin.id)}
                        >
                          Reinstall
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          icon="trash-bin-minimalistic"
                          onClick={() => handleRemove(plugin.id)}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  ) : needsConsent ? (
                    <div className="zr-plugin-banner zr-plugin-banner--warning" role="status">
                      <Icon name="shield-check" size={16} />
                      <div className="zr-plugin-banner__body">
                        <strong>Waiting for you to allow it</strong>
                        <span>
                          Review its requested capabilities before enabling it on this computer.
                        </span>
                      </div>
                      <div className="zr-plugin-banner__actions">
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => openModal(plugin, "consent")}
                        >
                          Review &amp; allow
                        </Button>
                        {!plugin.builtin ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRemove(plugin.id)}
                          >
                            Remove
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

                  {isExpanded && fields.length > 0 ? (
                    <div className="zr-plugin-card__settings">
                      <PluginSettingsForm
                        plugin={plugin}
                        sharedSettings={sharedSettings}
                        brandMode={brandMode}
                        disabled={isTampered}
                        onChange={(key, value) =>
                          handleSettingChange(plugin.id, key, value)
                        }
                      />
                    </div>
                  ) : null}
                </article>
              );
            })
          )}
        </div>
      </ScrollArea>

      <PluginConsentModal
        open={Boolean(activeModalPlugin)}
        plugin={activeModalPlugin}
        mode={modalMode}
        onClose={closeModal}
        onAllow={handleAllow}
        onDeny={handleDeny}
        onReinstall={handleReinstall}
        onRemove={handleRemove}
      />

      <Modal
        open={installOpen}
        onClose={() => setInstallOpen(false)}
        size="sm"
        title="Install a plugin"
        description={applyBrandCopy(
          "Register a local plugin package to test capability consent. OpenCore Kripton checks permissions before it runs.",
          brandMode,
        )}
        footer={
          <div className="zr-plugin-modal__footer-row">
            <Button variant="secondary" size="sm" onClick={() => setInstallOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!installName.trim()}
              onClick={handleInstallSubmit}
            >
              Install
            </Button>
          </div>
        }
      >
        <div className="zr-plugin-install-form">
          <label className="zr-plugin-install-form__field">
            <span className="zr-plugin-install-form__label">Name</span>
            <Input
              size="sm"
              value={installName}
              placeholder="My plugin"
              aria-label="Plugin name"
              onChange={(event) => setInstallName(event.target.value)}
            />
          </label>
          <label className="zr-plugin-install-form__field">
            <span className="zr-plugin-install-form__label">Description</span>
            <Input
              size="sm"
              value={installDescription}
              placeholder="Short summary of what it does"
              aria-label="Plugin description"
              onChange={(event) => setInstallDescription(event.target.value)}
            />
          </label>
          <label className="zr-plugin-install-form__field">
            <span className="zr-plugin-install-form__label">Source link (optional)</span>
            <Input
              size="sm"
              value={installSource}
              placeholder="https://github.com/owner/repo"
              aria-label="Plugin source link"
              onChange={(event) => setInstallSource(event.target.value)}
            />
          </label>
          <fieldset className="zr-plugin-install-form__perms">
            <legend className="zr-plugin-install-form__label">Requested permissions</legend>
            {INSTALL_PERMISSION_OPTIONS.map((perm) => (
              <label key={perm.id} className="zr-plugin-install-form__perm-option">
                <input
                  type="checkbox"
                  checked={installPerms.includes(perm.id)}
                  onChange={() => toggleInstallPerm(perm.id)}
                />
                <span>{perm.label}</span>
              </label>
            ))}
          </fieldset>
        </div>
      </Modal>

      {toast ? (
        <ToastViewport>
          <Toast
            tone={toast.tone}
            title={toast.message}
            onDismiss={() => setToast(null)}
          />
        </ToastViewport>
      ) : null}
    </section>
  );
}
