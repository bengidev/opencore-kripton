import React, { createContext, useCallback, useContext } from "react";
import { useBridge, useShared } from "../../bridge/client";
import type { BrandMode } from "../../config/brand";
import { Icon } from "../../ds";
import { useT } from "../../i18n";
import {
  resolveSectionTitle,
  type SettingsSectionMeta,
} from "./settingsFilter";

export interface SettingsNavContextValue {
  activeSection: string;
  navigateToSection: (sectionId: string) => void;
  onClose: () => void;
  brandMode: BrandMode;
}

const defaultNavContext: SettingsNavContextValue = {
  activeSection: "general",
  navigateToSection: () => {},
  onClose: () => {},
  brandMode: "kripton",
};

export const SettingsNavContext = createContext<SettingsNavContextValue>(defaultNavContext);

export function useSettingsNav(): SettingsNavContextValue {
  return useContext(SettingsNavContext);
}

export function useSectionPrefs<T extends Record<string, unknown>>(
  sharedKey: string,
  defaults: T,
): [T, <K extends keyof T>(key: K, value: T[K]) => void] {
  const bridge = useBridge();
  const stored = useShared<Partial<T> | undefined>(sharedKey, undefined);
  const current: T = stored && typeof stored === "object"
    ? { ...defaults, ...stored }
    : defaults;

  const update = useCallback(
    <K extends keyof T>(key: K, value: T[K]) => {
      const latest = bridge.getShared<Partial<T> | undefined>(sharedKey);
      const base = latest && typeof latest === "object" ? { ...defaults, ...latest } : defaults;
      bridge.setShared(sharedKey, { ...base, [key]: value });
    },
    [bridge, defaults, sharedKey],
  );

  return [current, update];
}

export function SettingsPageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}): React.JSX.Element {
  return (
    <header className="zr-settings-page__header">
      <div className="zr-settings-page__heading-group">
        <h1 className="zr-settings-page__title">{title}</h1>
        {description ? <p className="zr-settings-page__desc">{description}</p> : null}
      </div>
      {actions ? <div className="zr-settings-page__header-actions">{actions}</div> : null}
    </header>
  );
}

export function SettingsSectionBlock({
  title,
  description,
  children,
}: {
  title?: string;
  description?: string;
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <section className="zr-settings-block">
      {title || description ? (
        <div className="zr-settings-block__head">
          {title ? <h2 className="zr-settings-block__title">{title}</h2> : null}
          {description ? <p className="zr-settings-block__desc">{description}</p> : null}
        </div>
      ) : null}
      <div className="zr-settings-card">{children}</div>
    </section>
  );
}

export function SettingsRow({
  label,
  description,
  control,
  id,
  stacked = false,
}: {
  label: string;
  description?: string;
  control: React.ReactNode;
  id?: string;
  stacked?: boolean;
}): React.JSX.Element {
  return (
    <div
      className={stacked ? "zr-settings-row zr-settings-row--stacked" : "zr-settings-row"}
      data-setting-id={id}
    >
      <div className="zr-settings-row__text">
        <div className="zr-settings-row__label">{label}</div>
        {description ? <div className="zr-settings-row__desc">{description}</div> : null}
      </div>
      <div className="zr-settings-row__control">{control}</div>
    </div>
  );
}

export function SettingsNote({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "success" | "warning" | "danger";
  children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className={`zr-settings-note zr-settings-note--${tone}`} role="status">
      {children}
    </div>
  );
}

export function createPlaceholderSection(
  meta: SettingsSectionMeta,
): React.ComponentType {
  return function SettingsPlaceholderSection(): React.JSX.Element {
    const t = useT();
    const title = resolveSectionTitle(meta, t);

    return (
      <div className="zr-settings-page" data-section={meta.id}>
        <SettingsPageHeader title={title} />
        <div className="zr-settings-empty-card">
          <span className="zr-settings-empty-card__icon">
            <Icon name={meta.icon} size={18} />
          </span>
          <div className="zr-settings-empty-card__title">{title}</div>
          <p className="zr-settings-empty-card__desc">
            Local controls for this section are configured in Milestone 3 Task 2.
          </p>
        </div>
      </div>
    );
  };
}
