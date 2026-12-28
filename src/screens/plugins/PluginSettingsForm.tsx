import React from "react";
import type { BrandMode } from "../../config/brand";
import { Icon, SegmentedControl, Select, Switch } from "../../ds";
import { applyBrandCopy, useI18n } from "../../i18n";
import { ParallaxWallpaper } from "../../plugins/parallax-scenes/ParallaxWallpaper";
import { getSceneById } from "../../plugins/parallax-scenes/scenes";
import {
  getPluginSettingValue,
  getPluginSettingsFields,
  groupSettingsBySection,
  readWallpaperState,
  type PluginRecord,
  type PluginSettingField,
} from "./pluginsLogic";

export interface PluginSettingsFormProps {
  plugin: PluginRecord;
  sharedSettings?: Record<string, Record<string, unknown>>;
  brandMode?: BrandMode;
  disabled?: boolean;
  onChange: (key: string, value: unknown) => void;
}

export function PluginSettingsForm({
  plugin,
  sharedSettings,
  brandMode: brandModeProp,
  disabled = false,
  onChange,
}: PluginSettingsFormProps): React.JSX.Element {
  const i18n = useI18n();
  const brandMode = brandModeProp ?? i18n.brandMode;
  const fields = getPluginSettingsFields(plugin);
  const groups = groupSettingsBySection(fields);
  const controlsDisabled = disabled || Boolean(plugin.tampered);

  const mergedWallpaperSettings: Record<string, Record<string, unknown>> = {
    ...(sharedSettings ?? {}),
    "parallax-scenes": {
      ...(plugin.id === "parallax-scenes" ? plugin.values : {}),
      ...(sharedSettings?.["parallax-scenes"] ?? {}),
    },
  };
  const wallpaperState = readWallpaperState(mergedWallpaperSettings);

  if (fields.length === 0) {
    return (
      <div className="zr-plugin-settings__empty">
        <Icon name="info-circle" size={14} />
        <span>No configurable settings for this plugin.</span>
      </div>
    );
  }

  const renderField = (field: PluginSettingField, index: number): React.JSX.Element | null => {
    const label = field.label ? applyBrandCopy(field.label, brandMode) : undefined;
    const description = field.description
      ? applyBrandCopy(field.description, brandMode)
      : undefined;

    if (field.kind === "wallpaper") {
      const sceneLabel =
        wallpaperState.scene === "shuffle"
          ? "Shuffle"
          : getSceneById(wallpaperState.scene).label;

      return (
        <div
          key={`wallpaper-${index}`}
          className="zr-plugin-settings__wallpaper-block"
          data-setting-kind="wallpaper"
        >
          <div
            className="zr-plugin-settings__wallpaper-preview"
            data-enabled={wallpaperState.enabled ? "true" : "false"}
          >
            <ParallaxWallpaper
              scene={wallpaperState.scene}
              depth={wallpaperState.depth}
            />
            <div className="zr-plugin-settings__wallpaper-badge">
              <Icon name="gallery" size={12} />
              <span>{sceneLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{wallpaperState.depth}</span>
            </div>
          </div>

          <div className="zr-plugin-settings__row">
            <div className="zr-plugin-settings__row-text">
              <div className="zr-plugin-settings__row-label">
                Show wallpaper behind new chats
              </div>
              <div className="zr-plugin-settings__row-desc">
                {applyBrandCopy(
                  "Renders the selected layered scene behind OpenCore Kripton's empty chat composer.",
                  brandMode,
                )}
              </div>
            </div>
            <div className="zr-plugin-settings__row-control">
              <Switch
                ariaLabel="Show wallpaper behind new chats"
                checked={wallpaperState.enabled}
                disabled={controlsDisabled}
                onChange={(checked) => onChange("enabled", checked)}
              />
            </div>
          </div>
        </div>
      );
    }

    const fieldId = field.id;
    if (!fieldId) return null;

    const currentValue = getPluginSettingValue(plugin, sharedSettings, field);

    if (field.kind === "switch") {
      const checked = Boolean(currentValue);
      return (
        <div
          key={fieldId}
          className="zr-plugin-settings__row"
          data-setting-id={fieldId}
          data-setting-kind="switch"
        >
          <div className="zr-plugin-settings__row-text">
            {label ? <div className="zr-plugin-settings__row-label">{label}</div> : null}
            {description ? (
              <div className="zr-plugin-settings__row-desc">{description}</div>
            ) : null}
          </div>
          <div className="zr-plugin-settings__row-control">
            <Switch
              ariaLabel={label ?? fieldId}
              checked={checked}
              disabled={controlsDisabled}
              onChange={(next) => onChange(fieldId, next)}
            />
          </div>
        </div>
      );
    }

    if (field.kind === "choice") {
      const options = (field.options ?? []).map((opt) => ({
        value: opt.value,
        label: applyBrandCopy(opt.label, brandMode),
        description: opt.description ? applyBrandCopy(opt.description, brandMode) : undefined,
      }));
      const selectedValue =
        typeof currentValue === "string"
          ? currentValue
          : (typeof field.default === "string" ? field.default : options[0]?.value ?? "");
      const activeOption = options.find((opt) => opt.value === selectedValue);

      if (field.style === "segmented") {
        return (
          <div
            key={fieldId}
            className="zr-plugin-settings__row"
            data-setting-id={fieldId}
            data-setting-kind="choice-segmented"
          >
            <div className="zr-plugin-settings__row-text">
              {label ? <div className="zr-plugin-settings__row-label">{label}</div> : null}
              {description ? (
                <div className="zr-plugin-settings__row-desc">{description}</div>
              ) : null}
              {activeOption?.description ? (
                <div className="zr-plugin-settings__row-hint">{activeOption.description}</div>
              ) : null}
            </div>
            <div className="zr-plugin-settings__row-control">
              <SegmentedControl<string>
                size="sm"
                ariaLabel={label ?? fieldId}
                value={selectedValue}
                disabled={controlsDisabled}
                options={options.map((opt) => ({
                  value: opt.value,
                  label: opt.label,
                }))}
                onChange={(next) => onChange(fieldId, next)}
              />
            </div>
          </div>
        );
      }

      return (
        <div
          key={fieldId}
          className="zr-plugin-settings__row"
          data-setting-id={fieldId}
          data-setting-kind="choice-select"
        >
          <div className="zr-plugin-settings__row-text">
            {label ? <div className="zr-plugin-settings__row-label">{label}</div> : null}
            {description ? (
              <div className="zr-plugin-settings__row-desc">{description}</div>
            ) : null}
          </div>
          <div className="zr-plugin-settings__row-control zr-plugin-settings__row-control--select">
            <Select<string>
              size="sm"
              ariaLabel={label ?? fieldId}
              value={selectedValue}
              disabled={controlsDisabled}
              options={options}
              onChange={(next) => onChange(fieldId, next)}
            />
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="zr-plugin-settings" data-plugin-settings={plugin.id}>
      {plugin.settingsDescription ? (
        <p className="zr-plugin-settings__intro">
          {applyBrandCopy(plugin.settingsDescription, brandMode)}
        </p>
      ) : null}

      {plugin.tampered ? (
        <div className="zr-plugin-banner zr-plugin-banner--danger" role="alert">
          <Icon name="danger-triangle" size={14} />
          <span>Settings are locked until this plugin is reinstalled or removed.</span>
        </div>
      ) : null}

      {groups.map((group, groupIndex) => (
        <div
          key={`${group.section ?? "default"}-${groupIndex}`}
          className="zr-plugin-settings__group"
        >
          {group.section ? (
            <h3 className="zr-plugin-settings__section-title">
              {applyBrandCopy(group.section, brandMode)}
            </h3>
          ) : null}
          <div className="zr-plugin-settings__group-card">
            {group.fields.map((field, fieldIndex) => renderField(field, fieldIndex))}
          </div>
        </div>
      ))}
    </div>
  );
}
