import React, { useCallback, useMemo, useRef, useState } from "react";
import { useBridge, useShared } from "../../bridge/client";
import type { TemplateRecord } from "../../bridge/types";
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
import "./templates.css";

const EMPTY_TEMPLATES: TemplateRecord[] = [];

interface ToastState {
  tone: "neutral" | "success" | "warning" | "danger";
  message: string;
}

interface ImportTemplatesResponse {
  ok?: boolean;
  error?: string;
  imported?: TemplateRecord[];
}

interface ExportTemplatesResponse {
  ok?: boolean;
  error?: string;
  filename?: string;
  json?: string;
}

export interface TemplatesScreenProps {
  onUseTemplate?: (template: TemplateRecord) => void;
  initialCreateOpen?: boolean;
}

function downloadJsonFile(filename: string, content: string): boolean {
  if (
    typeof document === "undefined" ||
    typeof Blob === "undefined" ||
    typeof URL === "undefined" ||
    typeof URL.createObjectURL !== "function"
  ) {
    return false;
  }
  const blob = new Blob([content], { type: "application/json;charset=utf-8" });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1000);
  return true;
}

export function TemplatesScreen({
  onUseTemplate,
  initialCreateOpen = false,
}: TemplatesScreenProps): React.JSX.Element {
  const bridge = useBridge();
  const { brandMode } = useI18n();
  const templates = useShared<TemplateRecord[]>("templates", EMPTY_TEMPLATES);

  const [categoryTab, setCategoryTab] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [createOpen, setCreateOpen] = useState(initialCreateOpen);
  const [draftName, setDraftName] = useState("");
  const [draftCategory, setDraftCategory] = useState("General");
  const [draftDescription, setDraftDescription] = useState("");
  const [draftPrompt, setDraftPrompt] = useState("");

  const [importOpen, setImportOpen] = useState(false);
  const [importJson, setImportJson] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const categoryItems = useMemo(() => {
    const unique = Array.from(
      new Set(templates.map((t) => t.category.trim()).filter(Boolean)),
    ).sort();
    return [
      { value: "all", label: "All" },
      ...unique.map((cat) => ({ value: cat, label: cat })),
    ];
  }, [templates]);

  const effectiveCategory = useMemo(
    () =>
      categoryItems.some((item) => item.value === categoryTab)
        ? categoryTab
        : "all",
    [categoryItems, categoryTab],
  );

  const visibleTemplates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((tpl) => {
      if (effectiveCategory !== "all" && tpl.category !== effectiveCategory) {
        return false;
      }
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q) ||
        tpl.prompt.toLowerCase().includes(q)
      );
    });
  }, [effectiveCategory, query, templates]);

  const resetCreateDraft = useCallback(() => {
    setDraftName("");
    setDraftCategory("General");
    setDraftDescription("");
    setDraftPrompt("");
  }, []);

  const handleCreateSubmit = useCallback(() => {
    const name = draftName.trim();
    const prompt = draftPrompt.trim();
    if (!name || !prompt) return;

    const created = bridge.callSync<TemplateRecord>("templates.create", {
      name,
      category: draftCategory.trim() || "General",
      description: draftDescription.trim(),
      prompt,
    });
    setCreateOpen(false);
    resetCreateDraft();
    setToast({ tone: "success", message: `Created ${created.name}.` });
  }, [
    bridge,
    draftCategory,
    draftDescription,
    draftName,
    draftPrompt,
    resetCreateDraft,
  ]);

  const handleUse = useCallback(
    (tpl: TemplateRecord) => {
      const used = bridge.callSync<TemplateRecord | null>("templates.use", {
        id: tpl.id,
        insert: true,
      });
      if (!used) {
        setToast({ tone: "danger", message: "Template could not be found." });
        return;
      }
      onUseTemplate?.(used);
      setToast({
        tone: "success",
        message: `Inserted "${used.name}" into the composer.`,
      });
    },
    [bridge, onUseTemplate],
  );

  const handleDuplicate = useCallback(
    (tpl: TemplateRecord) => {
      const copy = bridge.callSync<TemplateRecord | null>("templates.duplicate", {
        id: tpl.id,
      });
      if (!copy) {
        setToast({ tone: "danger", message: "Could not duplicate template." });
        return;
      }
      setToast({ tone: "success", message: `Duplicated as ${copy.name}.` });
    },
    [bridge],
  );

  const handleExportOne = useCallback(
    (tpl: TemplateRecord) => {
      const res = bridge.callSync<ExportTemplatesResponse>("templates.export", {
        id: tpl.id,
      });
      if (!res?.ok || !res.json) {
        setToast({ tone: "danger", message: res?.error ?? "Export failed." });
        return;
      }
      const downloaded = downloadJsonFile(
        res.filename ?? "template.json",
        res.json,
      );
      setToast({
        tone: "success",
        message: downloaded
          ? `Exported ${res.filename ?? "template.json"}.`
          : `Prepared ${res.filename ?? "template.json"} for export.`,
      });
    },
    [bridge],
  );

  const handleExportAll = useCallback(() => {
    const res = bridge.callSync<ExportTemplatesResponse>("templates.export", {});
    if (!res?.ok || !res.json) {
      setToast({ tone: "danger", message: res?.error ?? "Export failed." });
      return;
    }
    const downloaded = downloadJsonFile(
      res.filename ?? "templates.json",
      res.json,
    );
    setToast({
      tone: "success",
      message: downloaded
        ? `Exported ${templates.length} ${templates.length === 1 ? "template" : "templates"} to ${res.filename ?? "templates.json"}.`
        : "Prepared templates JSON export.",
    });
  }, [bridge, templates.length]);

  const handleDelete = useCallback(
    (tpl: TemplateRecord) => {
      bridge.callSync("templates.delete", { id: tpl.id });
      setToast({ tone: "neutral", message: `Deleted ${tpl.name}.` });
    },
    [bridge],
  );

  const handleImportFileChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;
      void file
        .text()
        .then((text) => {
          setImportJson(text);
          setImportError(null);
        })
        .catch(() => {
          setImportError("Could not read the selected JSON file.");
        });
      event.target.value = "";
    },
    [],
  );

  const handleImportSubmit = useCallback(() => {
    setImportError(null);
    const res = bridge.callSync<ImportTemplatesResponse>("templates.import", {
      rawJson: importJson,
    });
    if (!res || res.ok === false) {
      setImportError(res?.error ?? "Could not import templates JSON.");
      return;
    }
    const count = res.imported?.length ?? 0;
    setImportOpen(false);
    setImportJson("");
    setToast({
      tone: "success",
      message:
        count === 1 ? "Imported 1 template." : `Imported ${count} templates.`,
    });
  }, [bridge, importJson]);

  return (
    <section
      className="zr-templates-screen"
      aria-label={applyBrandCopy("Templates", brandMode)}
    >
      <header className="zr-templates-header">
        <div className="zr-templates-header__titles">
          <h1 className="zr-templates-header__title">Templates</h1>
          <p className="zr-templates-header__desc">
            {applyBrandCopy(
              "Save reusable prompt templates in OpenCore Kripton, duplicate them, and import or export JSON bundles.",
              brandMode,
            )}
          </p>
        </div>
        <div className="zr-templates-header__actions">
          <Button
            variant="ghost"
            size="sm"
            icon="upload-minimalistic"
            onClick={() => {
              setImportError(null);
              setImportOpen(true);
            }}
          >
            Import JSON
          </Button>
          <Button
            variant="ghost"
            size="sm"
            icon="download"
            disabled={templates.length === 0}
            onClick={handleExportAll}
          >
            Export all
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon="plus"
            onClick={() => setCreateOpen(true)}
          >
            New template
          </Button>
        </div>
      </header>

      <div className="zr-templates-toolbar">
        <Tabs<string>
          items={categoryItems}
          value={effectiveCategory}
          onChange={setCategoryTab}
          ariaLabel="Template categories"
        />
        <div className="zr-templates-search">
          <Input
            size="sm"
            icon="search"
            value={query}
            placeholder="Search templates"
            aria-label="Search templates"
            onChange={(event) => setQuery(event.target.value)}
            trailing={
              query ? (
                <button
                  type="button"
                  className="zr-templates-search__clear"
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

      <ScrollArea className="zr-templates-scroll">
        <div className="zr-templates-list">
          {visibleTemplates.length === 0 ? (
            <div className="zr-templates-empty">
              <span className="zr-templates-empty__icon">
                <Icon name="document-add" size={20} />
              </span>
              <h2 className="zr-templates-empty__title">
                {templates.length === 0 ? "No templates yet" : "No matching templates"}
              </h2>
              <p className="zr-templates-empty__desc">
                {templates.length === 0
                  ? "Create a reusable prompt template or import a JSON file to get started."
                  : "Try a different keyword or switch back to All categories."}
              </p>
              {templates.length === 0 ? (
                <Button
                  variant="primary"
                  size="sm"
                  icon="plus"
                  onClick={() => setCreateOpen(true)}
                >
                  Create template
                </Button>
              ) : null}
            </div>
          ) : (
            visibleTemplates.map((tpl) => (
              <article
                key={tpl.id}
                className="zr-template-card"
                data-template-id={tpl.id}
              >
                <div className="zr-template-card__top">
                  <span className="zr-template-card__icon" aria-hidden="true">
                    <Icon name="document" size={16} />
                  </span>
                  <div className="zr-template-card__meta">
                    <div className="zr-template-card__title-row">
                      <h2 className="zr-template-card__name">{tpl.name}</h2>
                      <Badge tone="neutral" variant="outline" size="sm">
                        {tpl.category}
                      </Badge>
                    </div>
                    {tpl.description ? (
                      <p className="zr-template-card__desc">{tpl.description}</p>
                    ) : null}
                  </div>
                </div>

                <pre className="zr-template-card__prompt">{tpl.prompt}</pre>

                <div className="zr-template-card__actions">
                  <Button
                    variant="primary"
                    size="sm"
                    icon="action-play"
                    onClick={() => handleUse(tpl)}
                  >
                    Use
                  </Button>
                  <div className="zr-template-card__secondary-actions">
                    <Button
                      variant="ghost"
                      size="sm"
                      icon="copy"
                      onClick={() => handleDuplicate(tpl)}
                    >
                      Duplicate
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon="download"
                      onClick={() => handleExportOne(tpl)}
                    >
                      Export
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon="trash-bin-minimalistic"
                      onClick={() => handleDelete(tpl)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </ScrollArea>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        size="md"
        title="Create template"
        description="Save a prompt so you can insert it into any chat composer with one click."
        footer={
          <div className="zr-template-form__footer">
            <Button variant="secondary" size="sm" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!draftName.trim() || !draftPrompt.trim()}
              onClick={handleCreateSubmit}
            >
              Create template
            </Button>
          </div>
        }
      >
        <div className="zr-template-form">
          <label className="zr-template-form__field">
            <span className="zr-template-form__label">Name</span>
            <Input
              size="sm"
              value={draftName}
              placeholder="PR Code Review"
              aria-label="Template name"
              onChange={(event) => setDraftName(event.target.value)}
            />
          </label>
          <label className="zr-template-form__field">
            <span className="zr-template-form__label">Category</span>
            <Input
              size="sm"
              value={draftCategory}
              placeholder="General"
              aria-label="Template category"
              onChange={(event) => setDraftCategory(event.target.value)}
            />
          </label>
          <label className="zr-template-form__field">
            <span className="zr-template-form__label">Description</span>
            <Input
              size="sm"
              value={draftDescription}
              placeholder="Short summary of when to use this prompt"
              aria-label="Template description"
              onChange={(event) => setDraftDescription(event.target.value)}
            />
          </label>
          <label className="zr-template-form__field">
            <span className="zr-template-form__label">Prompt</span>
            <Textarea
              rows={6}
              value={draftPrompt}
              placeholder="Write the reusable prompt text..."
              aria-label="Template prompt"
              onChange={(event) => setDraftPrompt(event.target.value)}
            />
          </label>
        </div>
      </Modal>

      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        size="md"
        title="Import templates JSON"
        description="Upload or paste a single template object or a JSON array of templates."
        footer={
          <div className="zr-template-form__footer">
            <Button variant="secondary" size="sm" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!importJson.trim()}
              onClick={handleImportSubmit}
            >
              Import templates
            </Button>
          </div>
        }
      >
        <div className="zr-template-form">
          <div className="zr-template-form__upload-row">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="zr-template-form__file-input"
              aria-label="Upload templates JSON file"
              onChange={handleImportFileChange}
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

          <label className="zr-template-form__field">
            <span className="zr-template-form__label">Templates JSON</span>
            <Textarea
              rows={8}
              monospace={true}
              error={Boolean(importError)}
              value={importJson}
              placeholder={
                '[\n  {\n    "name": "Bug Triage",\n    "category": "Support",\n    "description": "Summarize repro steps",\n    "prompt": "Triage this issue and list repro steps."\n  }\n]'
              }
              aria-label="Templates JSON"
              onChange={(event) => {
                setImportJson(event.target.value);
                setImportError(null);
              }}
            />
          </label>

          {importError ? (
            <div className="zr-template-form__error" role="alert">
              <Icon name="danger-triangle" size={14} />
              <span>{importError}</span>
            </div>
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
