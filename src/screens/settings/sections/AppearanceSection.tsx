import React, { useId } from "react";
import { useBridge, useShared } from "../../../bridge/client";
import { Button, Icon, SegmentedControl, Switch } from "../../../ds";
import { useT } from "../../../i18n";
import {
  getSceneById,
  SCENE_IDS,
  type ConcreteSceneId,
} from "../../../plugins/parallax-scenes/scenes";
import {
  ACCENT_PRESETS,
  TEXTURE_PRESETS,
  getTexturePreset,
  useTheme,
  type AccentId,
  type TextureId,
  type ThemeMode,
  type WindowMode,
} from "../../../theme/ThemeProvider";
import {
  PixelThumbMosaic,
  TextureThumbFilterDefs,
  getTextureFilterStyle,
  sanitizeFilterId,
  type TexturePreset,
} from "../../../theme/textures";
import {
  SettingsPageHeader,
  SettingsRow,
  SettingsSectionBlock,
  useSectionPrefs,
  useSettingsNav,
} from "../settingsShared";

interface AppearanceExtraPrefs extends Record<string, unknown> {
  reduce_motion: boolean;
  accented: boolean;
  dither: boolean;
  texture: TextureId;
}

const DEFAULT_APPEARANCE_PREFS: AppearanceExtraPrefs = {
  reduce_motion: false,
  accented: false,
  dither: false,
  texture: "clean",
};

const EMPTY_PLUGIN_SETTINGS: Record<string, Record<string, unknown>> = {};

function getAccentLabel(id: AccentId, fallback: string, t: (k: string) => string): string {
  const key = `ds.look.accent.${id}`;
  const value = t(key);
  return value !== key ? value : fallback;
}

function MiniSchemeThumb({ theme }: { theme: "dark" | "light" }): React.JSX.Element {
  return (
    <div className="zr-settings-mini-app" data-theme={theme}>
      <div className="zr-settings-mini-app__side">
        <span className="zr-settings-mini-app__bar zr-settings-mini-app__bar--strong" />
        <span className="zr-settings-mini-app__bar zr-settings-mini-app__bar--short" />
        <span className="zr-settings-mini-app__bar" />
      </div>
      <div className="zr-settings-mini-app__main">
        <div className="zr-settings-mini-app__bar" />
        <div className="zr-settings-mini-app__composer">
          <span className="zr-settings-mini-app__dot" />
        </div>
      </div>
    </div>
  );
}

const TextureCardThumb = React.memo(function TextureCardThumb({
  preset,
  filterId,
}: {
  preset: TexturePreset;
  filterId: string;
}): React.JSX.Element {
  return (
    <div className="zr-texture-card__thumb" data-tone={preset.tone}>
      {preset.id === "pixel" ? (
        <PixelThumbMosaic />
      ) : (
        <div
          className="zr-texture-card__art"
          style={getTextureFilterStyle(preset.id, filterId)}
        >
          <div
            className="zr-texture-card__art-inner"
            data-tone={preset.tone}
            data-motion={preset.id}
          />
        </div>
      )}
      {preset.id !== "clean" ? (
        <div
          className={`zr-texture-overlay zr-texture-overlay--thumb zr-texture-overlay--${preset.id}`}
          aria-hidden="true"
        />
      ) : null}
    </div>
  );
});

export function AppearanceSection(): React.JSX.Element {
  const bridge = useBridge();
  const theme = useTheme();
  const t = useT();
  const { navigateToSection } = useSettingsNav();
  const rawFilterPrefix = useId();
  const filterPrefix = sanitizeFilterId(rawFilterPrefix);

  const sharedMode = useShared<ThemeMode | undefined>("kripton.appearance.mode", undefined);
  const sharedWindow = useShared<WindowMode | undefined>("kripton.appearance.window", undefined);
  const sharedAccent = useShared<AccentId | undefined>("kripton.appearance.accent", undefined);
  const pluginSettings = useShared<Record<string, Record<string, unknown>>>(
    "plugins.settings",
    EMPTY_PLUGIN_SETTINGS,
  );
  const [extraPrefs, setExtraPref] = useSectionPrefs<AppearanceExtraPrefs>(
    "settings.appearance",
    DEFAULT_APPEARANCE_PREFS,
  );

  const activeMode: ThemeMode = sharedMode ?? theme.mode;
  const activeWindow: WindowMode = sharedWindow ?? theme.windowMode;
  const activeAccent: AccentId = sharedAccent ?? theme.accent;
  const activeTexture: TextureId = theme.texture;
  const activeTexturePreset = getTexturePreset(activeTexture);
  const activeTextureLabel = activeTexturePreset.labelKey
    ? t(activeTexturePreset.labelKey)
    : activeTexturePreset.label;
  const activeTextureDesc = activeTexturePreset.descriptionKey
    ? t(activeTexturePreset.descriptionKey)
    : activeTexturePreset.description;

  const activePreset =
    ACCENT_PRESETS.find((preset) => preset.id === activeAccent) ?? ACCENT_PRESETS[0];
  const activeAccentLabel = getAccentLabel(activePreset.id, activePreset.label, t);

  const parallaxConfig = pluginSettings["parallax-scenes"];
  const rawScene = parallaxConfig?.scene;
  const wallpaperEnabled = parallaxConfig?.enabled === true;
  const currentSceneLabel =
    rawScene === "shuffle"
      ? "Shuffle"
      : typeof rawScene === "string" && SCENE_IDS.includes(rawScene as ConcreteSceneId)
        ? getSceneById(rawScene as ConcreteSceneId).label
        : getSceneById("violet-dusk").label;

  const handleModeChange = (nextMode: ThemeMode) => {
    bridge.setShared("kripton.appearance.mode", nextMode);
    const prefersDark =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
        : theme.resolvedTheme === "dark";
    bridge.setShared(
      "kripton.appearance.dark",
      nextMode === "system" ? prefersDark : nextMode === "dark",
    );
  };

  const handleWindowChange = (nextWindow: WindowMode) => {
    bridge.setShared("kripton.appearance.window", nextWindow);
  };

  const handleAccentChange = (nextAccent: AccentId) => {
    bridge.setShared("kripton.appearance.accent", nextAccent);
  };

  const handleTextureChange = (nextTexture: TextureId) => {
    const nextPrefs: AppearanceExtraPrefs = {
      ...extraPrefs,
      texture: nextTexture,
      dither: nextTexture === "dither",
    };
    bridge.setShared("settings.appearance", nextPrefs);
  };

  const schemeOptions: Array<{ value: ThemeMode; label: string }> = [
    { value: "system", label: t("settings.appearance.scheme.system") },
    { value: "light", label: t("settings.appearance.scheme.light") },
    { value: "dark", label: t("settings.appearance.scheme.dark") },
  ];

  return (
    <div className="zr-settings-page" data-section="appearance">
      <SettingsPageHeader
        title={t("settings.appearance.title")}
        description={t("settings.appearance.description")}
      />

      <SettingsSectionBlock title={t("settings.appearance.scheme.label")}>
        <div
          className="zr-settings-schemes"
          role="radiogroup"
          aria-label={t("settings.appearance.scheme.label")}
        >
          {schemeOptions.map((option) => {
            const selected = activeMode === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                data-selected={selected ? "true" : undefined}
                data-scheme={option.value}
                className="zr-settings-scheme-card"
                onClick={() => handleModeChange(option.value)}
              >
                <div className="zr-settings-scheme-thumb">
                  {option.value === "system" ? (
                    <div className="zr-settings-scheme-split">
                      <div className="zr-settings-scheme-half zr-settings-scheme-half--left">
                        <MiniSchemeThumb theme="dark" />
                      </div>
                      <div className="zr-settings-scheme-half zr-settings-scheme-half--right">
                        <MiniSchemeThumb theme="light" />
                      </div>
                    </div>
                  ) : (
                    <MiniSchemeThumb theme={option.value} />
                  )}
                </div>
                <span className="zr-settings-scheme-label">{option.label}</span>
              </button>
            );
          })}
        </div>

        <SettingsRow
          id="window"
          label={t("settings.appearance.glass.label")}
          description={
            activeWindow === "frosted"
              ? t("ds.appearance_picker.frosted_hint")
              : t("ds.appearance_picker.opaque_hint")
          }
          control={
            <SegmentedControl<WindowMode>
              size="sm"
              ariaLabel={t("ds.appearance_picker.window")}
              value={activeWindow}
              onChange={handleWindowChange}
              options={[
                { value: "frosted", label: t("ds.appearance_picker.frosted") },
                { value: "opaque", label: t("ds.appearance_picker.opaque") },
              ]}
            />
          }
        />

        <SettingsRow
          id="accent"
          label={t("settings.appearance.accent.label")}
          description={activeAccentLabel}
          control={
            <div
              className="zr-settings-swatches"
              role="radiogroup"
              aria-label={t("settings.appearance.accent.label")}
            >
              {ACCENT_PRESETS.map((preset) => {
                const selected = activeAccent === preset.id;
                const label = getAccentLabel(preset.id, preset.label, t);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={label}
                    title={label}
                    data-accent-id={preset.id}
                    data-selected={selected ? "true" : undefined}
                    className="zr-settings-swatch"
                    style={{ backgroundColor: `var(--kripton-accents-${preset.id})` }}
                    onClick={() => handleAccentChange(preset.id)}
                  />
                );
              })}
            </div>
          }
        />

        <SettingsRow
          id="accented"
          label={t("settings.appearance.accented.label")}
          description={t("settings.appearance.accented.description")}
          control={
            <Switch
              ariaLabel={t("settings.appearance.accented.label")}
              checked={extraPrefs.accented}
              onChange={(checked) => setExtraPref("accented", checked)}
            />
          }
        />
      </SettingsSectionBlock>

      <SettingsSectionBlock
        title={t("settings.appearance.effect.label")}
        description={`${activeTextureLabel} — ${activeTextureDesc}`}
      >
        <TextureThumbFilterDefs prefix={filterPrefix} />
        <div
          className="zr-texture-grid"
          role="radiogroup"
          aria-label={t("settings.appearance.effect.label")}
        >
          {TEXTURE_PRESETS.map((preset) => {
            const selected = activeTexture === preset.id;
            const label = preset.labelKey ? t(preset.labelKey) : preset.label;
            const description = preset.descriptionKey
              ? t(preset.descriptionKey)
              : preset.description;
            const filterId = `${filterPrefix}-${preset.id}`;
            return (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={`${label}: ${description}`}
                title={`${label} — ${description}`}
                data-texture-id={preset.id}
                data-selected={selected ? "true" : undefined}
                className="zr-texture-card"
                onClick={() => handleTextureChange(preset.id)}
              >
                <TextureCardThumb preset={preset} filterId={filterId} />
                <div className="zr-texture-card__meta">
                  <span className="zr-texture-card__label">
                    <span className="zr-texture-card__index">{preset.index}</span>
                    <span className="zr-texture-card__name">{label}</span>
                  </span>
                  <span
                    className="zr-texture-card__check"
                    data-visible={selected ? "true" : "false"}
                    aria-hidden="true"
                  >
                    <Icon name="check" size={12} />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </SettingsSectionBlock>

      <SettingsSectionBlock title={t("settings.appearance.motion")}>
        <SettingsRow
          id="reduce_motion"
          label={t("settings.appearance.reduce_motion.label")}
          description={
            theme.systemReducedMotion
              ? t("settings.appearance.reduce_motion.system_on")
              : t("settings.appearance.reduce_motion.description")
          }
          control={
            <Switch
              ariaLabel={t("settings.appearance.reduce_motion.label")}
              checked={theme.systemReducedMotion || extraPrefs.reduce_motion}
              disabled={theme.systemReducedMotion}
              onChange={(checked) => setExtraPref("reduce_motion", checked)}
            />
          }
        />
      </SettingsSectionBlock>

      <SettingsSectionBlock
        title={t("settings.appearance.new_chat")}
        description={t("settings.appearance.new_chat_description")}
      >
        <SettingsRow
          id="wallpaper_shortcut"
          label={t("settings.appearance.wallpaper.label")}
          description={
            wallpaperEnabled
              ? `${currentSceneLabel} · Parallax scenes`
              : t("settings.appearance.wallpaper.none_description")
          }
          control={
            <Button
              variant="secondary"
              size="sm"
              icon="gallery"
              iconRight="arrow-right"
              onClick={() => navigateToSection("wallpaper")}
            >
              {t("settings.appearance.wallpaper.label")}
            </Button>
          }
        />
      </SettingsSectionBlock>
    </div>
  );
}
