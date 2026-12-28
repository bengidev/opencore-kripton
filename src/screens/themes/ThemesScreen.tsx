import React, { useCallback, useMemo, useRef, useState } from "react";
import { useBridge, useShared } from "../../bridge/client";
import type { ThemeRecord } from "../../bridge/types";
import {
  Badge,
  Button,
  Icon,
  Input,
  Modal,
  ScrollArea,
  Tabs,
  Textarea,
  Toast,
  ToastViewport,
} from "../../ds";
import { applyBrandCopy, useI18n } from "../../i18n";
import { useTheme } from "../../theme/ThemeProvider";
import {
  getActiveThemeCssVars,
  parseVscodeThemeJson,
} from "./vscodeThemeImporter";
import "./themes.css";

export { getActiveThemeCssVars, parseVscodeThemeJson };

type ThemeFilterTab = "all" | "dark" | "light" | "custom";

const EMPTY_THEMES: ThemeRecord[] = [];

const FILTER_TABS: Array<{ value: ThemeFilterTab; label: string }> = [
  { value: "all", label: "All" },
  { value: "dark", label: "Dark" },
  { value: "light", label: "Light" },
  { value: "custom", label: "Custom" },
];

const SWATCH_LABELS: ReadonlyArray<readonly [cssVar: string, label: string]> = [
  ["--kripton-window", "Window"],
  ["--kripton-sidebar-tint", "Sidebar"],
  ["--text-primary", "Text"],
  ["--accent", "Accent"],
  ["--selection", "Selection"],
  ["--kripton-syntax-keyword", "Keyword"],
  ["--kripton-syntax-string", "String"],
  ["--kripton-syntax-function", "Function"],
  ["--kripton-syntax-number", "Number"],
];

interface ToastState {
  tone: "neutral" | "success" | "warning" | "danger";
  message: string;
}

interface RenameRpcResponse {
  ok?: boolean;
  error?: string;
}

export interface ThemesScreenProps {
  onApplyCustomCssVars?: (cssVars: Record<string, string> | undefined) => void;
  initialImportOpen?: boolean;
}

function toInlineVars(cssVars?: Record<string, string>): React.CSSProperties | undefined {
  if (!cssVars || Object.keys(cssVars).length === 0) {
    return undefined;
  }
  return { ...cssVars } as React.CSSProperties;
}

export function ThemesScreen({
  onApplyCustomCssVars,
  initialImportOpen = false,
}: ThemesScreenProps): React.JSX.Element {
  const bridge = useBridge();
  const { brandMode } = useI18n();
  const { resolvedTheme } = useTheme();
  const themes = useShared<ThemeRecord[]>("themes.library", EMPTY_THEMES);
  const storedActiveId = useShared<string | null | undefined>(
    "themes.active",
    undefined,
  );

  const activeThemeId = useMemo(() => {
    if (storedActiveId && themes.some((t) => t.id === storedActiveId)) {
      return storedActiveId;
    }
    const fallbackId = resolvedTheme === "light" ? "kripton-light" : "kripton-dark";
    return themes.find((t) => t.id === fallbackId)?.id ?? themes[0]?.id ?? "";
  }, [resolvedTheme, storedActiveId, themes]);

  const activeTheme = useMemo(
    () => themes.find((t) => t.id === activeThemeId) ?? themes[0] ?? null,
    [activeThemeId, themes],
  );

  const [tab, setTab] = useState<ThemeFilterTab>("all");
  const [query, setQuery] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [importOpen, setImportOpen] = useState(initialImportOpen);
  const [importJson, setImportJson] = useState("");
  const [importNameOverride, setImportNameOverride] = useState("");
  const [toast, setToast] = useState<ToastState | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parsedImport = useMemo(
    () => (importJson.trim() ? parseVscodeThemeJson(importJson) : null),
    [importJson],
  );

  const visibleThemes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return themes.filter((theme) => {
      if (tab === "dark" && theme.appearance !== "dark") return false;
      if (tab === "light" && theme.appearance !== "light") return false;
      if (tab === "custom" && theme.builtin) return false;
      if (q && !theme.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [query, tab, themes]);

  const handleChoose = useCallback(
    (theme: ThemeRecord) => {
      const chosen = bridge.callSync<ThemeRecord | null>("themes.choose", {
        id: theme.id,
      });
      if (!chosen) {
        setToast({ tone: "danger", message: "Could not switch theme." });
        return;
      }
      onApplyCustomCssVars?.(
        chosen.builtin ? undefined : getActiveThemeCssVars([chosen], chosen.id),
      );
      setToast({ tone: "success", message: `Applied ${chosen.name}.` });
    },
    [bridge, onApplyCustomCssVars],
  );

  const handleStartRename = useCallback((theme: ThemeRecord) => {
    setRenamingId(theme.id);
    setRenameDraft(theme.name);
  }, []);

  const handleSaveRename = useCallback(
    (themeId: string) => {
      const trimmed = renameDraft.trim();
      if (!trimmed) {
        setToast({ tone: "warning", message: "Enter a non-empty theme name." });
        return;
      }
      const res = bridge.callSync<RenameRpcResponse>("themes.rename", {
        id: themeId,
        name: trimmed,
      });
      if (res && res.ok === false) {
        setToast({ tone: "danger", message: res.error ?? "Could not rename theme." });
        return;
      }
      setRenamingId(null);
      setRenameDraft("");
      setToast({ tone: "success", message: `Renamed theme to ${trimmed}.` });
    },
    [bridge, renameDraft],
  );

  const handleRemove = useCallback(
    (theme: ThemeRecord) => {
      const wasActive = theme.id === activeThemeId;
      const res = bridge.callSync<RenameRpcResponse>("themes.remove", {
        id: theme.id,
      });
      if (res && res.ok === false) {
        setToast({ tone: "danger", message: res.error ?? "Could not remove theme." });
        return;
      }
      if (wasActive) {
        const nextActiveId = bridge.getShared<string | undefined>("themes.active");
        const nextLibrary = bridge.getShared<ThemeRecord[]>("themes.library") ?? [];
        onApplyCustomCssVars?.(getActiveThemeCssVars(nextLibrary, nextActiveId));
      }
      if (renamingId === theme.id) {
        setRenamingId(null);
        setRenameDraft("");
      }
      setToast({ tone: "neutral", message: `Removed ${theme.name}.` });
    },
    [activeThemeId, bridge, onApplyCustomCssVars, renamingId],
  );

  const handleFileChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;
      void file
        .text()
        .then((text) => {
          setImportJson(text);
        })
        .catch(() => {
          setToast({ tone: "danger", message: "Could not read selected JSON file." });
        });
      event.target.value = "";
    },
    [],
  );

  const handleImportSubmit = useCallback(() => {
    if (!parsedImport || !parsedImport.ok) return;
    const finalName = importNameOverride.trim() || parsedImport.name;
    const imported = bridge.callSync<ThemeRecord>("themes.import", {
      name: finalName,
      appearance: parsedImport.type,
      cssVars: parsedImport.cssVars,
    });
    bridge.callSync("themes.choose", { id: imported.id });
    onApplyCustomCssVars?.(imported.cssVars);
    setImportOpen(false);
    setImportJson("");
    setImportNameOverride("");
    setToast({
      tone: "success",
      message: `Imported and applied ${imported.name}.`,
    });
  }, [bridge, importNameOverride, onApplyCustomCssVars, parsedImport]);

  return (
    <section
      className="zr-themes-screen"
      aria-label={applyBrandCopy("Themes", brandMode)}
    >
      <header className="zr-themes-header">
        <div className="zr-themes-header__titles">
          <h1 className="zr-themes-header__title">Themes</h1>
          <p className="zr-themes-header__desc">
            {applyBrandCopy(
              "Switch between built-in appearances or import VS Code color themes as live CSS token overrides in OpenCore Kripton.",
              brandMode,
            )}
          </p>
        </div>
        <div className="zr-themes-header__actions">
          <Button
            variant="primary"
            size="sm"
            icon="upload-minimalistic"
            onClick={() => setImportOpen(true)}
          >
            Import VS Code theme
          </Button>
        </div>
      </header>

      <div className="zr-themes-toolbar">
        <Tabs<ThemeFilterTab>
          items={FILTER_TABS}
          value={tab}
          onChange={setTab}
          ariaLabel="Filter themes"
        />
        <div className="zr-themes-search">
          <Input
            size="sm"
            icon="search"
            value={query}
            placeholder="Search themes"
            aria-label="Search themes"
            onChange={(event) => setQuery(event.target.value)}
            trailing={
              query ? (
                <button
                  type="button"
                  className="zr-themes-search__clear"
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

      <ScrollArea className="zr-themes-scroll">
        <div className="zr-themes-content">
          {activeTheme ? (
            <div
              className="zr-theme-preview"
              data-active-theme-id={activeTheme.id}
            >
              <div className="zr-theme-preview__head">
                <div className="zr-theme-preview__title-row">
                  <h2 className="zr-theme-preview__title">{activeTheme.name}</h2>
                  <Badge tone="accent" size="sm" icon="check">
                    Active
                  </Badge>
                  <Badge
                    tone="neutral"
                    size="sm"
                    icon={activeTheme.appearance === "light" ? "sun" : "moon"}
                  >
                    {activeTheme.appearance === "light" ? "Light" : "Dark"}
                  </Badge>
                  <Badge tone="neutral" variant="outline" size="sm">
                    {activeTheme.builtin ? "Built-in" : "Custom"}
                  </Badge>
                </div>
                <p className="zr-theme-preview__hint">
                  Colors apply live through ThemeProvider and persist locally.
                </p>
              </div>

              <div
                className="zr-theme-preview__stage"
                data-theme={activeTheme.appearance}
                style={activeTheme.builtin ? undefined : toInlineVars(activeTheme.cssVars)}
              >
                <div className="zr-theme-preview__sidebar" aria-hidden="true">
                  <span className="zr-theme-preview__side-label">Workspace</span>
                  <span className="zr-theme-preview__side-item zr-theme-preview__side-item--accent" />
                  <span className="zr-theme-preview__side-item" />
                  <span className="zr-theme-preview__side-item zr-theme-preview__side-item--short" />
                </div>
                <div className="zr-theme-preview__code" aria-label="Syntax preview">
                  <div>
                    <span className="zr-tok-comment">{"// Theme preview"}</span>
                  </div>
                  <div>
                    <span className="zr-tok-keyword">export const</span>{" "}
                    <span className="zr-tok-variable">theme</span>
                    <span className="zr-tok-operator">:</span>{" "}
                    <span className="zr-tok-type">Palette</span>{" "}
                    <span className="zr-tok-operator">=</span>{" "}
                    <span className="zr-tok-function">createTheme</span>
                    {"({"}
                  </div>
                  <div>
                    {"  "}
                    <span className="zr-theme-preview__selection">
                      <span className="zr-tok-string">{`"${activeTheme.name}"`}</span>
                    </span>
                    {", "}
                    <span className="zr-tok-number">1</span>
                    {" });"}
                  </div>
                </div>
              </div>

              <div className="zr-theme-preview__swatches">
                {SWATCH_LABELS.map(([cssVar, label]) => (
                  <span key={cssVar} className="zr-theme-swatch-chip">
                    <span
                      className="zr-theme-swatch-dot"
                      style={{
                        backgroundColor:
                          activeTheme.cssVars?.[cssVar] ?? `var(${cssVar})`,
                      }}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </span>
                ))}
              </div>
            </div>
          ) : null}

          {visibleThemes.length === 0 ? (
            <div className="zr-themes-empty">
              <span className="zr-themes-empty__icon">
                <Icon name="palette" size={20} />
              </span>
              <h2 className="zr-themes-empty__title">No matching themes</h2>
              <p className="zr-themes-empty__desc">
                {tab === "custom"
                  ? "Import a VS Code theme JSON file to add your first custom theme."
                  : "Try another search term or switch filter tabs."}
              </p>
            </div>
          ) : (
            <div className="zr-themes-grid">
              {visibleThemes.map((theme) => {
                const isActive = theme.id === activeThemeId;
                const isRenaming = renamingId === theme.id;
                const mappedCount = theme.cssVars ? Object.keys(theme.cssVars).length : 0;

                return (
                  <article
                    key={theme.id}
                    className={[
                      "zr-theme-card",
                      isActive ? "zr-theme-card--active" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    data-theme-id={theme.id}
                    data-theme-active={isActive ? "true" : undefined}
                  >
                    <div
                      className="zr-theme-card__strip"
                      data-theme={theme.appearance}
                      style={theme.builtin ? undefined : toInlineVars(theme.cssVars)}
                      aria-hidden="true"
                    >
                      <div className="zr-theme-card__strip-side" />
                      <div className="zr-theme-card__strip-main">
                        <span className="zr-theme-card__bar zr-theme-card__bar--accent" />
                        <span className="zr-theme-card__bar zr-theme-card__bar--kw" />
                        <span className="zr-theme-card__bar zr-theme-card__bar--str" />
                        <span className="zr-theme-card__bar zr-theme-card__bar--fn" />
                      </div>
                    </div>

                    <div className="zr-theme-card__header">
                      {isRenaming ? (
                        <div className="zr-theme-card__rename">
                          <Input
                            size="sm"
                            aria-label={`Rename ${theme.name}`}
                            value={renameDraft}
                            onChange={(event) => setRenameDraft(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                handleSaveRename(theme.id);
                              } else if (event.key === "Escape") {
                                setRenamingId(null);
                                setRenameDraft("");
                              }
                            }}
                          />
                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleSaveRename(theme.id)}
                          >
                            Save
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setRenamingId(null);
                              setRenameDraft("");
                            }}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <div className="zr-theme-card__title-row">
                          <h3 className="zr-theme-card__name">{theme.name}</h3>
                        </div>
                      )}

                      <div className="zr-theme-card__badges">
                        <Badge
                          tone="neutral"
                          size="sm"
                          icon={theme.appearance === "light" ? "sun" : "moon"}
                        >
                          {theme.appearance === "light" ? "Light" : "Dark"}
                        </Badge>
                        <Badge tone="neutral" variant="outline" size="sm">
                          {theme.builtin ? "Built-in" : "Custom"}
                        </Badge>
                        {!theme.builtin ? (
                          <Badge tone="neutral" variant="outline" size="sm">
                            {mappedCount} tokens
                          </Badge>
                        ) : null}
                      </div>
                    </div>

                    <div className="zr-theme-card__actions">
                      <Button
                        variant={isActive ? "secondary" : "primary"}
                        size="sm"
                        icon={isActive ? "check" : undefined}
                        disabled={isActive}
                        onClick={() => handleChoose(theme)}
                      >
                        {isActive ? "Active" : "Use theme"}
                      </Button>
                      {!theme.builtin ? (
                        <div className="zr-theme-card__custom-actions">
                          <Button
                            variant="ghost"
                            size="sm"
                            icon="pen"
                            onClick={() => handleStartRename(theme)}
                          >
                            Rename
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            icon="trash-bin-minimalistic"
                            onClick={() => handleRemove(theme)}
                          >
                            Remove
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </ScrollArea>

      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        size="md"
        title="Import VS Code theme JSON"
        description="Paste a VS Code color theme JSON (or JSONC) file. Only valid hex colors are accepted; unsafe keys are ignored."
        footer={
          <div className="zr-theme-import__footer">
            <Button variant="secondary" size="sm" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!parsedImport || !parsedImport.ok}
              onClick={handleImportSubmit}
            >
              Import theme
            </Button>
          </div>
        }
      >
        <div className="zr-theme-import">
          <div className="zr-theme-import__upload-row">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="zr-theme-import__file-input"
              aria-label="Upload VS Code theme JSON file"
              onChange={handleFileChange}
            />
            <Button
              variant="secondary"
              size="sm"
              icon="upload-minimalistic"
              onClick={() => fileInputRef.current?.click()}
            >
              Choose JSON file
            </Button>
          </div>

          <label className="zr-theme-import__field">
            <span className="zr-theme-import__label">Theme name (optional override)</span>
            <Input
              size="sm"
              value={importNameOverride}
              placeholder={
                parsedImport && parsedImport.ok ? parsedImport.name : "Uses JSON name"
              }
              aria-label="Theme name override"
              onChange={(event) => setImportNameOverride(event.target.value)}
            />
          </label>

          <label className="zr-theme-import__field">
            <span className="zr-theme-import__label">Theme JSON</span>
            <Textarea
              rows={9}
              monospace={true}
              error={Boolean(parsedImport && !parsedImport.ok)}
              value={importJson}
              placeholder={
                '{\n  "name": "My Theme",\n  "type": "dark",\n  "colors": {\n    "editor.background": "#161821",\n    "editor.foreground": "#e2e4ec"\n  },\n  "tokenColors": []\n}'
              }
              aria-label="VS Code theme JSON"
              onChange={(event) => setImportJson(event.target.value)}
            />
          </label>

          {parsedImport ? (
            parsedImport.ok ? (
              <div
                className="zr-theme-import__status zr-theme-import__status--ok"
                role="status"
              >
                <div className="zr-theme-import__status-head">
                  <Icon name="check-circle" size={14} />
                  <span>
                    Ready: {importNameOverride.trim() || parsedImport.name} ({parsedImport.type}) ·{" "}
                    {Object.keys(parsedImport.cssVars).length} CSS variables mapped
                  </span>
                </div>
                <div className="zr-theme-preview__swatches">
                  {Object.entries(parsedImport.cssVars)
                    .slice(0, 8)
                    .map(([cssVar, color]) => (
                      <span key={cssVar} className="zr-theme-swatch-chip">
                        <span
                          className="zr-theme-swatch-dot"
                          style={{ backgroundColor: color }}
                          aria-hidden="true"
                        />
                        <span>{cssVar.replace(/^--/, "")}</span>
                      </span>
                    ))}
                </div>
              </div>
            ) : (
              <div
                className="zr-theme-import__status zr-theme-import__status--error"
                role="alert"
              >
                <div className="zr-theme-import__status-head">
                  <Icon name="danger-triangle" size={14} />
                  <span>{parsedImport.error}</span>
                </div>
              </div>
            )
          ) : null}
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
