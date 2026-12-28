import React from "react";
import { Badge, Button, Icon, Modal } from "../../ds";
import { applyBrandCopy, useI18n } from "../../i18n";
import {
  describePermission,
  formatAuthorLabel,
  type PluginRecord,
} from "./pluginsLogic";

export interface PluginConsentModalProps {
  open: boolean;
  plugin: PluginRecord | null;
  mode?: "consent" | "tampered" | "review";
  onClose: () => void;
  onAllow: (pluginId: string) => void;
  onDeny: (pluginId: string) => void;
  onReinstall: (pluginId: string) => void;
  onRemove: (pluginId: string) => void;
}

const RISK_TONE: Record<"low" | "medium" | "high", "neutral" | "warning" | "danger"> = {
  low: "neutral",
  medium: "warning",
  high: "danger",
};

const RISK_LABEL: Record<"low" | "medium" | "high", string> = {
  low: "Standard",
  medium: "Elevated",
  high: "Sensitive",
};

export function PluginConsentModal({
  open,
  plugin,
  mode,
  onClose,
  onAllow,
  onDeny,
  onReinstall,
  onRemove,
}: PluginConsentModalProps): React.JSX.Element | null {
  const { brandMode } = useI18n();

  if (!open || !plugin) {
    return null;
  }

  const isTampered = plugin.tampered === true || mode === "tampered";
  const isConsentPrompt = !isTampered && (plugin.needsConsent === true || mode === "consent");
  const unverified =
    !plugin.builtin &&
    (!plugin.author || plugin.author.trim().toLowerCase() === "unverified");
  const authorLabel = formatAuthorLabel(plugin, brandMode);

  const title = isTampered
    ? "Changed since you allowed it"
    : isConsentPrompt
      ? `Allow ${plugin.name}?`
      : `${plugin.name} permissions`;

  const description = isTampered
    ? applyBrandCopy(
        "It changed after you allowed it, so it won't run. Remove it, or install it again from where it came from.",
        brandMode,
      )
    : applyBrandCopy(plugin.description, brandMode);

  const footer = isTampered ? (
    <div className="zr-plugin-modal__footer-row">
      <Button variant="ghost" size="sm" onClick={onClose}>
        Close
      </Button>
      <div className="zr-plugin-modal__footer-actions">
        <Button
          variant="destructive"
          size="sm"
          icon="trash-bin-minimalistic"
          onClick={() => onRemove(plugin.id)}
        >
          Remove
        </Button>
        <Button
          variant="primary"
          size="sm"
          icon="refresh"
          onClick={() => onReinstall(plugin.id)}
        >
          Reinstall
        </Button>
      </div>
    </div>
  ) : isConsentPrompt ? (
    <div className="zr-plugin-modal__footer-row">
      <Button variant="secondary" size="sm" onClick={() => onDeny(plugin.id)}>
        Not now
      </Button>
      <Button
        variant="primary"
        size="sm"
        icon="shield-check"
        onClick={() => onAllow(plugin.id)}
      >
        Allow
      </Button>
    </div>
  ) : (
    <div className="zr-plugin-modal__footer-row">
      {!plugin.builtin ? (
        <Button
          variant="destructive"
          size="sm"
          icon="trash-bin-minimalistic"
          onClick={() => onRemove(plugin.id)}
        >
          Remove
        </Button>
      ) : (
        <span />
      )}
      <Button variant="secondary" size="sm" onClick={onClose}>
        Close
      </Button>
    </div>
  );

  const allPermissions = Array.from(
    new Set([...plugin.permissions, ...(plugin.pendingPermissions ?? [])]),
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={title}
      description={description}
      footer={footer}
      className="zr-plugin-consent-modal"
    >
      <div className="zr-plugin-consent">
        <div className="zr-plugin-consent__meta">
          <Badge tone={unverified ? "warning" : "neutral"} size="sm">
            {authorLabel}
          </Badge>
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
              Locked
            </Badge>
          ) : null}
        </div>

        {isTampered ? (
          <div className="zr-plugin-banner zr-plugin-banner--danger" role="alert">
            <Icon name="danger-triangle" size={16} />
            <div className="zr-plugin-banner__body">
              <strong>Integrity check failed</strong>
              <span>
                {plugin.tamperedReason
                  ? applyBrandCopy(plugin.tamperedReason, brandMode)
                  : applyBrandCopy(
                      "Files in this plugin no longer match what OpenCore Kripton verified when you allowed it.",
                      brandMode,
                    )}
              </span>
            </div>
          </div>
        ) : unverified && isConsentPrompt ? (
          <div className="zr-plugin-banner zr-plugin-banner--warning" role="status">
            <Icon name="info-circle" size={16} />
            <span>
              {applyBrandCopy(
                "OpenCore Kripton can't confirm who made this. Allow it only if you trust where it came from.",
                brandMode,
              )}
            </span>
          </div>
        ) : null}

        {plugin.sourceUrl ? (
          <div className="zr-plugin-consent__source">
            <span className="zr-plugin-consent__source-label">Source</span>
            <code className="zr-plugin-consent__source-url">{plugin.sourceUrl}</code>
          </div>
        ) : null}

        <div className="zr-plugin-consent__perms">
          <div className="zr-plugin-consent__perms-title">
            {isTampered ? "Previously requested capabilities" : "It asks to:"}
          </div>

          {allPermissions.length === 0 ? (
            <div className="zr-plugin-consent__empty">
              <Icon name="check-circle" size={14} />
              <span>It asks for nothing beyond running in its own space.</span>
            </div>
          ) : (
            <ul className="zr-plugin-consent__list">
              {allPermissions.map((permission) => {
                const desc = describePermission(permission, brandMode);
                const isNew = Boolean(plugin.pendingPermissions?.includes(permission));
                return (
                  <li key={permission} className="zr-plugin-consent__item">
                    <div className="zr-plugin-consent__item-head">
                      <span className="zr-plugin-consent__item-title">
                        {desc.title}
                        {isNew ? (
                          <Badge tone="warning" size="sm">
                            New
                          </Badge>
                        ) : null}
                      </span>
                      <Badge tone={RISK_TONE[desc.risk]} size="sm">
                        {RISK_LABEL[desc.risk]}
                      </Badge>
                    </div>
                    {desc.detail ? (
                      <div className="zr-plugin-consent__item-detail">{desc.detail}</div>
                    ) : null}
                    <code className="zr-plugin-consent__item-id">{permission}</code>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Modal>
  );
}
