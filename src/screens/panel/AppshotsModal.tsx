import React, { useCallback, useState } from "react";
import { useBridge, useShared } from "../../bridge/client";
import { Badge, Button, Icon, Modal, Switch } from "../../ds";
import { useT } from "../../i18n";
import "./panel.css";

export interface AppshotsModalProps {
  open: boolean;
  onClose: () => void;
}

interface CapturedAppshot {
  id: string;
  windowTitle: string;
  appName: string;
  dimensions: string;
  capturedAt: string;
  extractedText?: string;
}

const EMPTY_CAPTURES: CapturedAppshot[] = [];

export function AppshotsModal({ open, onClose }: AppshotsModalProps): React.JSX.Element | null {
  const bridge = useBridge();
  const t = useT();
  const captured = useShared<CapturedAppshot[]>("appshots.captured", EMPTY_CAPTURES);

  const [captureEnabled, setCaptureEnabled] = useState<boolean>(true);
  const [screenRecordingReady, setScreenRecordingReady] = useState<boolean>(false);
  const [accessibilityReady, setAccessibilityReady] = useState<boolean>(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);
  const [previewShot, setPreviewShot] = useState<CapturedAppshot | null>(
    () => (captured.length > 0 ? captured[0] : null),
  );

  const handleCheckAgain = useCallback(() => {
    void bridge
      .call("appshots.refresh")
      .then(() => {
        const nextSummary = screenRecordingReady
          ? accessibilityReady
            ? "Screen Recording and Accessibility are ready."
            : "Screen Recording is ready. Accessibility is optional."
          : "Screen Recording permission is still required.";
        setStatusNote(nextSummary);
      })
      .catch(() => {
        setStatusNote("Unable to refresh Appshots status.");
      });
  }, [accessibilityReady, bridge, screenRecordingReady]);

  const handleOpenSettings = useCallback(() => {
    setStatusNote(
      "Simulated: System Settings → Privacy & Security. Toggle a permission card below, then click Check again.",
    );
  }, []);

  const handleCapturePreview = useCallback(() => {
    if (!screenRecordingReady || !captureEnabled) return;
    void bridge
      .call<{ ok?: boolean; id?: string }>("appshots.request")
      .then((res) => {
        const shotId = res?.id ?? `shot-${Date.now().toString(36)}`;
        const shot: CapturedAppshot = {
          id: shotId,
          appName: "OpenCore Kripton",
          windowTitle: "feat/kripton-gui-port — Workspace Preview",
          dimensions: "1280 × 800",
          capturedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          extractedText: accessibilityReady
            ? "Title: Workspace Preview · Branch: feat/kripton-gui-port · Active pane: Browser (sandboxed)"
            : undefined,
        };
        setPreviewShot(shot);
        const latest = bridge.getShared<CapturedAppshot[] | undefined>("appshots.captured") ?? [];
        bridge.setShared("appshots.captured", [shot, ...latest].slice(0, 6));
        setStatusNote("Mock window capture staged locally for review.");
      })
      .catch(() => {
        setStatusNote(t("chat.appshots.couldnt_capture"));
      });
  }, [accessibilityReady, bridge, captureEnabled, screenRecordingReady, t]);

  const handleRemovePreview = useCallback(
    (shotId: string) => {
      const next = captured.filter((item) => item.id !== shotId);
      bridge.setShared("appshots.captured", next);
      setPreviewShot((current) => (current?.id === shotId ? next[0] ?? null : current));
    },
    [bridge, captured],
  );

  if (!open) {
    return null;
  }

  const activeShot = previewShot ?? captured[0] ?? null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={t("settings.appshots.title")}
      description={t("settings.appshots.description")}
      footer={
        <div className="zr-appshots__footer">
          <span className="zr-appshots__footer-note">
            {t("settings.appshots.changed")}
          </span>
          <div className="zr-appshots__footer-actions">
            <Button variant="secondary" size="sm" icon="refresh" onClick={handleCheckAgain}>
              {t("settings.appshots.check_again")}
            </Button>
            <Button variant="primary" size="sm" onClick={onClose}>
              Done
            </Button>
          </div>
        </div>
      }
    >
      <div className="zr-appshots">
        <section className="zr-appshots__section" aria-label={t("settings.appshots.capture_section")}>
          <Switch
            checked={captureEnabled}
            onChange={setCaptureEnabled}
            label={t("settings.appshots.enabled.label")}
            description={t("settings.appshots.enabled.description")}
          />
        </section>

        <section className="zr-appshots__section" aria-label={t("settings.appshots.permissions")}>
          <div className="zr-appshots__section-head">
            <h3 className="zr-appshots__heading">{t("settings.appshots.permissions")}</h3>
            <Button
              variant="ghost"
              size="sm"
              icon="settings"
              onClick={handleOpenSettings}
            >
              {t("settings.appshots.open_system_settings")}
            </Button>
          </div>
          <p className="zr-appshots__help">{t("settings.appshots.permissions_description")}</p>

          <div className="zr-appshots__cards">
            <article
              className="zr-appshots__card"
              data-permission="screen-recording"
              data-ready={screenRecordingReady ? "true" : "false"}
            >
              <div className="zr-appshots__card-head">
                <div className="zr-appshots__card-title-row">
                  <Icon name="monitor" size={16} />
                  <h4 className="zr-appshots__card-title">
                    {t("settings.appshots.capture.label")}
                  </h4>
                </div>
                <Badge
                  tone={screenRecordingReady ? "success" : "warning"}
                  size="sm"
                  icon={screenRecordingReady ? "check-circle" : "clock-circle"}
                >
                  {screenRecordingReady
                    ? t("settings.appshots.ready")
                    : t("settings.appshots.required")}
                </Badge>
              </div>
              <p className="zr-appshots__card-desc">
                {t("settings.appshots.capture.description")}
              </p>
              <div className="zr-appshots__card-foot">
                <span className="zr-appshots__perm-name">Screen Recording</span>
                <Button
                  variant={screenRecordingReady ? "secondary" : "primary"}
                  size="sm"
                  onClick={() => setScreenRecordingReady((prev) => !prev)}
                >
                  {screenRecordingReady
                    ? "Simulate revoke"
                    : t("settings.appshots.capture.allow")}
                </Button>
              </div>
            </article>

            <article
              className="zr-appshots__card"
              data-permission="accessibility"
              data-ready={accessibilityReady ? "true" : "false"}
            >
              <div className="zr-appshots__card-head">
                <div className="zr-appshots__card-title-row">
                  <Icon name="shield-check" size={16} />
                  <h4 className="zr-appshots__card-title">
                    {t("settings.appshots.text.label")}
                  </h4>
                </div>
                <Badge
                  tone={accessibilityReady ? "success" : "neutral"}
                  size="sm"
                  icon={accessibilityReady ? "check-circle" : "info-circle"}
                >
                  {accessibilityReady ? t("settings.appshots.ready") : "Optional"}
                </Badge>
              </div>
              <p className="zr-appshots__card-desc">
                {t("settings.appshots.text.description")}
              </p>
              <div className="zr-appshots__card-foot">
                <span className="zr-appshots__perm-name">Accessibility</span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setAccessibilityReady((prev) => !prev)}
                >
                  {accessibilityReady
                    ? "Simulate revoke"
                    : t("settings.appshots.text.allow")}
                </Button>
              </div>
            </article>
          </div>
        </section>

        <section className="zr-appshots__section" aria-label="Mock window capture preview">
          <div className="zr-appshots__section-head">
            <h3 className="zr-appshots__heading">Mock window capture</h3>
            <Button
              variant="secondary"
              size="sm"
              icon="gallery"
              disabled={!captureEnabled || !screenRecordingReady}
              onClick={handleCapturePreview}
            >
              Capture preview
            </Button>
          </div>

          {statusNote ? <p className="zr-appshots__note">{statusNote}</p> : null}

          {activeShot ? (
            <div className="zr-appshots__preview">
              <div className="zr-appshots__wireframe" aria-hidden="true">
                <div className="zr-appshots__wireframe-bar">
                  <span className="zr-appshots__wireframe-dot" />
                  <span className="zr-appshots__wireframe-dot" />
                  <span className="zr-appshots__wireframe-dot" />
                  <span className="zr-appshots__wireframe-title">{activeShot.windowTitle}</span>
                </div>
                <div className="zr-appshots__wireframe-body">
                  <div className="zr-appshots__wireframe-sidebar" />
                  <div className="zr-appshots__wireframe-canvas">
                    <div className="zr-appshots__wireframe-line zr-appshots__wireframe-line--wide" />
                    <div className="zr-appshots__wireframe-line" />
                    <div className="zr-appshots__wireframe-line zr-appshots__wireframe-line--short" />
                  </div>
                </div>
              </div>

              <div className="zr-appshots__preview-meta">
                <div className="zr-appshots__preview-info">
                  <strong>{activeShot.appName}</strong>
                  <span>
                    {activeShot.dimensions} · {activeShot.capturedAt}
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  icon="trash-bin-minimalistic"
                  onClick={() => handleRemovePreview(activeShot.id)}
                >
                  Remove
                </Button>
              </div>

              {activeShot.extractedText ? (
                <div className="zr-appshots__extracted">
                  <span className="zr-appshots__extracted-label">
                    Application text (Accessibility)
                  </span>
                  <code className="zr-appshots__extracted-text">{activeShot.extractedText}</code>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="zr-appshots__empty">
              <Icon name="gallery" size={18} />
              <span>
                {screenRecordingReady
                  ? "Click Capture preview to stage a simulated window screenshot."
                  : "Enable simulated Screen Recording above to preview a mock window capture."}
              </span>
            </div>
          )}
        </section>
      </div>
    </Modal>
  );
}
