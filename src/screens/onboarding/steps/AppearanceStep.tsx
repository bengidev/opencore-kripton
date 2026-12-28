import React from "react";
import { useBridge, useShared } from "../../../bridge/client";
import { Button, SegmentedControl } from "../../../ds";
import { useT } from "../../../i18n";
import {
  ACCENT_PRESETS,
  useTheme,
  type AccentId,
  type ThemeMode,
  type WindowMode,
} from "../../../theme/ThemeProvider";

export interface AppearanceStepProps {
  onBack: () => void;
  onNext: () => void;
}

function getAccentDisplayName(id: AccentId, label: string, t: (key: string) => string): string {
  if (id === "default") {
    return t("ds.look.accent.default");
  }
  const translated = t(`ds.look.accent.${id}`);
  if (translated !== `ds.look.accent.${id}`) {
    return translated;
  }
  return label;
}

function MiniWorkspacePreview({
  theme,
}: {
  theme: "dark" | "light";
}): React.JSX.Element {
  return (
    <div className="zr-mini-app" data-theme={theme}>
      <div className="zr-mini-app__sidebar">
        <span className="zr-mini-app__bar zr-mini-app__bar--strong" />
        <span className="zr-mini-app__bar zr-mini-app__bar--short" />
        <span className="zr-mini-app__bar" />
      </div>
      <div className="zr-mini-app__main">
        <div className="zr-mini-app__lines">
          <span className="zr-mini-app__bar zr-mini-app__bar--wide" />
          <span className="zr-mini-app__bar zr-mini-app__bar--mid" />
        </div>
        <div className="zr-mini-app__composer">
          <span className="zr-mini-app__dot" />
        </div>
      </div>
    </div>
  );
}

export function AppearanceStep({
  onBack,
  onNext,
}: AppearanceStepProps): React.JSX.Element {
  const bridge = useBridge();
  const theme = useTheme();
  const t = useT();

  const sharedMode = useShared<ThemeMode | undefined>("kripton.appearance.mode", undefined);
  const sharedWindowMode = useShared<WindowMode | undefined>("kripton.appearance.window", undefined);
  const sharedAccent = useShared<AccentId | undefined>("kripton.appearance.accent", undefined);

  const activeMode: ThemeMode = sharedMode ?? theme.mode;
  const activeWindowMode: WindowMode = sharedWindowMode ?? theme.windowMode;
  const activeAccent: AccentId = sharedAccent ?? theme.accent;

  const handleModeChange = (nextMode: ThemeMode) => {
    bridge.setShared("kripton.appearance.mode", nextMode);
    const prefersDark =
      typeof window !== "undefined" && typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
        : theme.resolvedTheme === "dark";
    const resolvedDark = nextMode === "system" ? prefersDark : nextMode === "dark";
    bridge.setShared("kripton.appearance.dark", resolvedDark);
  };

  const handleWindowModeChange = (nextWindowMode: WindowMode) => {
    bridge.setShared("kripton.appearance.window", nextWindowMode);
  };

  const handleAccentChange = (nextAccent: AccentId) => {
    bridge.setShared("kripton.appearance.accent", nextAccent);
  };

  const activePreset =
    ACCENT_PRESETS.find((preset) => preset.id === activeAccent) ?? ACCENT_PRESETS[0];
  const activeAccentLabel = getAccentDisplayName(activePreset.id, activePreset.label, t);

  const schemeOptions: Array<{ value: ThemeMode; label: string }> = [
    { value: "system", label: t("ds.appearance_picker.scheme.system") },
    { value: "light", label: t("ds.appearance_picker.scheme.light") },
    { value: "dark", label: t("ds.appearance_picker.scheme.dark") },
  ];

  return (
    <div className="zr-onboarding__step zr-appearance">
      <div className="zr-onboarding__header">
        <h1 className="zr-onboarding__title">{t("onboarding.appearance.title")}</h1>
        <p className="zr-onboarding__subtitle">{t("onboarding.appearance.body")}</p>
      </div>

      <div className="zr-appearance__schemes" role="radiogroup" aria-label={t("ds.appearance_picker.color_scheme")}>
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
              className="zr-scheme-card"
              onClick={() => handleModeChange(option.value)}
            >
              <div className="zr-scheme-card__thumb">
                {option.value === "system" ? (
                  <div className="zr-scheme-card__split">
                    <div className="zr-scheme-card__half zr-scheme-card__half--left">
                      <MiniWorkspacePreview theme="dark" />
                    </div>
                    <div className="zr-scheme-card__half zr-scheme-card__half--right">
                      <MiniWorkspacePreview theme="light" />
                    </div>
                  </div>
                ) : (
                  <MiniWorkspacePreview theme={option.value} />
                )}
              </div>
              <span className="zr-scheme-card__label">{option.label}</span>
            </button>
          );
        })}
      </div>

      <div className="zr-appearance__card">
        <div className="zr-appearance__row">
          <div className="zr-appearance__row-text">
            <div className="zr-appearance__row-title">{t("ds.appearance_picker.window")}</div>
            <div className="zr-appearance__row-desc">
              {activeWindowMode === "frosted"
                ? t("ds.appearance_picker.frosted_hint")
                : t("ds.appearance_picker.opaque_hint")}
            </div>
          </div>

          <SegmentedControl<WindowMode>
            value={activeWindowMode}
            onChange={handleWindowModeChange}
            size="sm"
            ariaLabel={t("ds.appearance_picker.window")}
            options={[
              { value: "frosted", label: t("ds.appearance_picker.frosted") },
              { value: "opaque", label: t("ds.appearance_picker.opaque") },
            ]}
          />
        </div>

        <div className="zr-appearance__divider" />

        <div className="zr-appearance__row">
          <div className="zr-appearance__row-text">
            <div className="zr-appearance__row-title">{t("ds.appearance_picker.accent")}</div>
            <div className="zr-appearance__row-desc">{activeAccentLabel}</div>
          </div>

          <div
            className="zr-appearance__swatches"
            role="radiogroup"
            aria-label={t("ds.appearance_picker.accent")}
          >
            {ACCENT_PRESETS.map((preset) => {
              const selected = activeAccent === preset.id;
              const label = getAccentDisplayName(preset.id, preset.label, t);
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
                  className="zr-swatch"
                  style={{ backgroundColor: `var(--kripton-accents-${preset.id})` }}
                  onClick={() => handleAccentChange(preset.id)}
                />
              );
            })}
          </div>
        </div>
      </div>

      <footer className="zr-onboarding__footer">
        <Button
          variant="ghost"
          size="md"
          icon="arrow-left"
          className="zr-onboarding__back-btn"
          onClick={onBack}
        >
          {t("ds.composer.back")}
        </Button>
        <Button
          variant="secondary"
          size="md"
          iconRight="arrow-right"
          className="zr-onboarding__pill-btn"
          onClick={onNext}
        >
          {t("common.continue")}
        </Button>
      </footer>
    </div>
  );
}
