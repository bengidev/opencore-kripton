import React, { useState } from "react";
import { useBridge } from "../../../bridge/client";
import { Button } from "../../../ds";
import { useT } from "../../../i18n";

export interface SignInStepProps {
  onNext: () => void;
  brandSlug?: string;
}

export function SignInStep({
  onNext,
  brandSlug = "kripton",
}: SignInStepProps): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async (mode: "existing" | "create") => {
    setBusy(true);
    setError(null);
    try {
      await bridge.call("account.sign_in", {
        name: mode === "create" ? "Graham" : "Local User",
        username: mode === "create" ? "graham" : "local",
      });
      onNext();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not sign in. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const titleLines = t("onboarding.signin.title").split("\n");

  return (
    <div className="zr-onboarding__step zr-signin">
      <div className="zr-signin__body">
        <div className="zr-signin__copy">
          <h1 className="zr-signin__title">
            {titleLines.map((line, index) => (
              <React.Fragment key={`${line}-${index}`}>
                {index > 0 ? <br /> : null}
                {line}
              </React.Fragment>
            ))}
          </h1>

          <div className="zr-signin__lines">
            <p>{t("onboarding.signin.lines.phone")}</p>
            <p>{t("onboarding.signin.lines.machines")}</p>
            <p>{t("onboarding.signin.lines.cloud")}</p>
            {error ? (
              <p role="alert" style={{ color: "var(--danger)" }}>
                {error}
              </p>
            ) : null}
          </div>
        </div>

        <div className="zr-signin__cards" aria-hidden="true">
          <div className="zr-member-card zr-member-card--primary">
            <div className="zr-member-card__sheen" />
            <div className="zr-member-card__top">
              <span className="zr-member-card__brand">{brandSlug}</span>
              <span className="zr-member-card__num">000·001</span>
            </div>
            <div className="zr-member-card__bottom">
              <div className="zr-member-card__name">Graham</div>
              <span className="zr-member-card__date">Oct 4, 2023</span>
            </div>
          </div>

          <div className="zr-member-card zr-member-card--peek">
            <div className="zr-member-card__top">
              <span className="zr-member-card__brand">{brandSlug}</span>
              <span className="zr-member-card__num">000·002</span>
            </div>
          </div>
        </div>
      </div>

      <footer className="zr-onboarding__footer zr-signin__footer">
        <button
          type="button"
          className="zr-onboarding__text-btn"
          disabled={busy}
          onClick={() => void handleSignIn("existing")}
        >
          {t("onboarding.signin.have_account")}
        </button>

        <div className="zr-onboarding__footer-actions">
          <button
            type="button"
            className="zr-onboarding__text-btn"
            disabled={busy}
            onClick={onNext}
          >
            {t("onboarding.skip_for_now")}
          </button>
          <Button
            variant="secondary"
            size="md"
            iconRight="arrow-right"
            className="zr-onboarding__pill-btn"
            disabled={busy}
            onClick={() => void handleSignIn("create")}
          >
            {t("onboarding.signin.create")}
          </Button>
        </div>
      </footer>
    </div>
  );
}
