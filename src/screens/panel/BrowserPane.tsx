import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useBridge, useShared } from "../../bridge/client";
import type { PreviewItem } from "../../bridge/types";
import { Badge, Button, Icon, IconButton, Input } from "../../ds";
import { useTheme } from "../../theme/ThemeProvider";
import {
  DEFAULT_LOCAL_DEMO_URL,
  LOCAL_DEMO_PAGES,
  buildLocalDemoSrcDoc,
  classifyPreviewUrl,
  type PreviewUrlClassification,
  type PreviewUrlKind,
} from "./browserSafety";
import "./panel.css";

export { classifyPreviewUrl, type PreviewUrlClassification, type PreviewUrlKind };

export interface BrowserPaneProps {
  initialUrl?: string;
}

const EMPTY_PREVIEWS: PreviewItem[] = [];

export function BrowserPane({ initialUrl }: BrowserPaneProps = {}): React.JSX.Element {
  const bridge = useBridge();
  const { resolvedTheme } = useTheme();
  const sharedPreviews = useShared<PreviewItem[]>("previews", EMPTY_PREVIEWS);

  const previews = useMemo<PreviewItem[]>(() => {
    if (Array.isArray(sharedPreviews) && sharedPreviews.length > 0) {
      return sharedPreviews;
    }
    try {
      const listed = bridge.callSync<PreviewItem[]>("previews.list");
      return Array.isArray(listed) ? listed : [];
    } catch {
      return [];
    }
  }, [bridge, sharedPreviews]);

  const startingUrl = initialUrl ?? DEFAULT_LOCAL_DEMO_URL;
  const [nav, setNav] = useState<{ entries: string[]; index: number }>({
    entries: [startingUrl],
    index: 0,
  });
  const [draftUrl, setDraftUrl] = useState<string>(startingUrl);
  const [reloadNonce, setReloadNonce] = useState<number>(0);
  const [openError, setOpenError] = useState<string | null>(null);

  const currentUrl = nav.entries[nav.index] ?? DEFAULT_LOCAL_DEMO_URL;
  const classification = useMemo(() => classifyPreviewUrl(currentUrl), [currentUrl]);

  useEffect(() => {
    setDraftUrl(currentUrl);
  }, [currentUrl]);

  const canGoBack = nav.index > 0;
  const canGoForward = nav.index < nav.entries.length - 1;

  const matchedPreview = useMemo(
    () =>
      previews.find(
        (item) =>
          item.url === classification.normalized ||
          classifyPreviewUrl(item.url).normalized === classification.normalized,
      ),
    [classification.normalized, previews],
  );

  const navigateTo = useCallback((rawUrl: string) => {
    const next = rawUrl.trim();
    setOpenError(null);
    setNav((prev) => {
      const sliced = prev.entries.slice(0, prev.index + 1);
      sliced.push(next);
      return { entries: sliced, index: sliced.length - 1 };
    });
    setDraftUrl(next);
  }, []);

  const handleBack = useCallback(() => {
    if (!canGoBack) return;
    const nextIdx = nav.index - 1;
    setOpenError(null);
    setNav((prev) => (prev.index > 0 ? { ...prev, index: prev.index - 1 } : prev));
    setDraftUrl(nav.entries[nextIdx] ?? DEFAULT_LOCAL_DEMO_URL);
  }, [canGoBack, nav]);

  const handleForward = useCallback(() => {
    if (!canGoForward) return;
    const nextIdx = nav.index + 1;
    setOpenError(null);
    setNav((prev) =>
      prev.index < prev.entries.length - 1 ? { ...prev, index: prev.index + 1 } : prev,
    );
    setDraftUrl(nav.entries[nextIdx] ?? DEFAULT_LOCAL_DEMO_URL);
  }, [canGoForward, nav]);

  const handleReload = useCallback(() => {
    setOpenError(null);
    setReloadNonce((n) => n + 1);
  }, []);

  const handleSubmit = useCallback(
    (event: React.FormEvent) => {
      event.preventDefault();
      navigateTo(draftUrl);
    },
    [draftUrl, navigateTo],
  );

  const handleOpenExternal = useCallback(() => {
    if (classification.kind !== "external") return;
    setOpenError(null);
    void bridge
      .call<{ ok?: boolean; error?: string }>("open_url", classification.normalized)
      .then((res) => {
        if (res && res.ok === false) {
          setOpenError(res.error ?? "Unable to open URL externally.");
        }
      })
      .catch((err: unknown) => {
        setOpenError(err instanceof Error ? err.message : "Unable to open URL externally.");
      });
  }, [bridge, classification]);

  const localSrcDoc = useMemo(() => {
    if (classification.kind !== "local-demo") return "";
    return buildLocalDemoSrcDoc(classification.normalized, resolvedTheme);
  }, [classification, resolvedTheme]);

  const externalHost = useMemo(() => {
    if (classification.kind !== "external") return "";
    try {
      return new URL(classification.normalized).host;
    } catch {
      return classification.normalized;
    }
  }, [classification]);

  return (
    <section
      className="zr-browser"
      aria-label="Browser preview"
      data-url-kind={classification.kind}
      data-url={classification.normalized}
    >
      <header className="zr-browser__toolbar">
        <div className="zr-browser__nav">
          <IconButton
            icon="arrow-left"
            label="Back"
            size="sm"
            disabled={!canGoBack}
            onClick={handleBack}
          />
          <IconButton
            icon="arrow-right"
            label="Forward"
            size="sm"
            disabled={!canGoForward}
            onClick={handleForward}
          />
          <IconButton
            icon="refresh"
            label="Reload"
            size="sm"
            onClick={handleReload}
          />
        </div>

        <form className="zr-browser__address-form" onSubmit={handleSubmit}>
          <Input
            size="sm"
            monospace
            icon={
              classification.kind === "blocked"
                ? "danger-triangle"
                : classification.kind === "local-demo"
                  ? "shield-check"
                  : "global"
            }
            value={draftUrl}
            onChange={(event) => setDraftUrl(event.currentTarget.value)}
            aria-label="Preview URL"
            placeholder="local://preview/welcome or https://..."
            wrapperClassName="zr-browser__address-input"
          />
        </form>
      </header>

      <div className="zr-browser__presets" aria-label="Preview shortcuts">
        {LOCAL_DEMO_PAGES.map((page) => {
          const active = classification.normalized === page.url;
          return (
            <button
              key={page.url}
              type="button"
              className="zr-browser__preset"
              data-active={active ? "true" : undefined}
              onClick={() => navigateTo(page.url)}
            >
              <Icon name="shield-check" size={12} />
              <span>{page.label}</span>
            </button>
          );
        })}

        {previews.map((preview) => {
          const active = classification.normalized === classifyPreviewUrl(preview.url).normalized;
          return (
            <button
              key={preview.id}
              type="button"
              className="zr-browser__preset"
              data-active={active ? "true" : undefined}
              onClick={() => navigateTo(preview.url)}
              title={preview.url}
            >
              <Icon name="global" size={12} />
              <span>{preview.url}</span>
            </button>
          );
        })}
      </div>

      <div className="zr-browser__stage">
        {classification.kind === "local-demo" ? (
          <iframe
            key={`${classification.normalized}-${reloadNonce}`}
            title={`Sandboxed preview ${classification.normalized}`}
            sandbox="allow-scripts"
            srcDoc={localSrcDoc}
            className="zr-browser__iframe"
          />
        ) : classification.kind === "external" ? (
          <div className="zr-browser__card" data-preview-card="external">
            <div className="zr-browser__card-icon">
              <Icon name="global" size={20} />
            </div>
            <div className="zr-browser__card-badges">
              <Badge tone="info" size="sm" icon="global">
                external
              </Badge>
              {matchedPreview ? (
                <Badge
                  tone={matchedPreview.status === "running" ? "success" : "neutral"}
                  size="sm"
                  dot
                >
                  {matchedPreview.status === "running"
                    ? `Running${matchedPreview.port ? ` :${matchedPreview.port}` : ""}`
                    : "Stopped"}
                </Badge>
              ) : null}
            </div>
            <h3 className="zr-browser__card-title">
              {matchedPreview?.title || externalHost}
            </h3>
            <code className="zr-browser__card-url">{classification.normalized}</code>
            <p className="zr-browser__card-desc">
              External sites are never loaded inside the app frame. Open this page in your system
              browser to inspect it safely.
            </p>
            {openError ? <p className="zr-browser__error">{openError}</p> : null}
            <Button
              variant="primary"
              size="sm"
              icon="arrow-up-right"
              onClick={handleOpenExternal}
            >
              Open in external browser
            </Button>
          </div>
        ) : (
          <div className="zr-browser__card zr-browser__card--blocked" data-preview-card="blocked">
            <div className="zr-browser__card-icon zr-browser__card-icon--danger">
              <Icon name="danger-triangle" size={20} />
            </div>
            <Badge tone="danger" size="sm" icon="danger-triangle">
              Blocked
            </Badge>
            <h3 className="zr-browser__card-title">Unsafe or unsupported URL</h3>
            <code className="zr-browser__card-url">{classification.normalized || "(empty URL)"}</code>
            <p className="zr-browser__card-desc">
              Only sandboxed <code>local://preview/...</code> demos can render here, and only{" "}
              <code>http://</code> or <code>https://</code> links can open externally.
            </p>
            <Button
              variant="secondary"
              size="sm"
              icon="shield-check"
              onClick={() => navigateTo(DEFAULT_LOCAL_DEMO_URL)}
            >
              Return to local://preview/welcome
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
