import React, { useEffect, useRef, useState } from "react";
import { useBridge } from "../../../bridge/client";
import type { AccountState } from "../../../bridge/types";
import { Button, Icon } from "../../../ds";
import { useT } from "../../../i18n";
import "./profile.css";

export interface SignInStepProps {
  onBack: () => void;
  onNext: () => void;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface FieldErrors {
  name?: string;
  email?: string;
}

export function SignInStep({ onBack, onNext }: SignInStepProps): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const [view, setView] = useState<"choose" | "email">("choose");
  const [busy, setBusy] = useState<"local" | "email" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const emailTileRef = useRef<HTMLButtonElement>(null);
  const restoreEmailFocus = useRef(false);

  useEffect(() => {
    if (view === "choose" && restoreEmailFocus.current) {
      restoreEmailFocus.current = false;
      emailTileRef.current?.focus();
    }
  }, [view]);

  const handleLocalProfile = async () => {
    if (busy !== null) {
      return;
    }
    setError(null);

    const existing = bridge.getShared<AccountState>("account");
    if (existing?.state === "signed_in") {
      onNext();
      return;
    }

    setBusy("local");
    try {
      await bridge.call("account.sign_in", {});
      onNext();
    } catch {
      setError(t("onboarding.signin.failed"));
    } finally {
      setBusy(null);
    }
  };

  const openEmailForm = () => {
    if (busy !== null) {
      return;
    }
    setError(null);
    setFieldErrors({});
    setView("email");
  };

  const closeEmailForm = () => {
    if (busy !== null) {
      return;
    }
    setError(null);
    setFieldErrors({});
    restoreEmailFocus.current = true;
    setView("choose");
  };

  const handleEmailSubmit = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy !== null) {
      return;
    }
    setError(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const nextErrors: FieldErrors = {};
    if (!trimmedName) {
      nextErrors.name = t("onboarding.signin.name_error");
    }
    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      nextErrors.email = t("onboarding.signin.email_error");
    }
    setFieldErrors(nextErrors);

    if (nextErrors.name) {
      nameRef.current?.focus();
      return;
    }
    if (nextErrors.email) {
      emailRef.current?.focus();
      return;
    }

    const username =
      trimmedEmail
        .split("@")[0]
        ?.toLowerCase()
        .replace(/[^a-z0-9._-]/g, "") || "local";

    setBusy("email");
    try {
      await bridge.call("account.sign_in", {
        name: trimmedName,
        email: trimmedEmail,
        username,
      });
      onNext();
    } catch {
      setError(t("onboarding.signin.failed"));
    } finally {
      setBusy(null);
    }
  };

  const handleSkip = () => {
    if (busy !== null) {
      return;
    }
    onNext();
  };

  const header = (
    <div className="zr-profile__head">
      <p className="zr-profile__kicker">
        <Icon name="kripton-logo" size={11} className="zr-profile__kicker-mark" />
        {t("onboarding.signin.kicker")}
      </p>
      <h1 className="zr-onboarding__title zr-profile__title">{t("onboarding.signin.title")}</h1>
    </div>
  );

  if (view === "email") {
    const emailBusy = busy === "email";
    return (
      <div className="zr-onboarding__step zr-profile zr-profile--email">
        {header}

        <form
          className="zr-profile__form"
          onSubmit={handleEmailSubmit}
          onKeyDown={(event) => {
            if (event.key === "Escape" && busy === null) {
              event.preventDefault();
              closeEmailForm();
            }
          }}
          noValidate
        >
          <p className="zr-profile__notice" role="note">
            <Icon name="info-circle" size={15} className="zr-profile__notice-icon" />
            <span>{t("onboarding.signin.notice")}</span>
          </p>

          <div className="zr-profile__fields">
            <label className="zr-profile__field">
              <span className="zr-profile__label">{t("onboarding.signin.name")}</span>
              <input
                ref={nameRef}
                className="zr-profile__input"
                type="text"
                id="zr-profile-display-name"
                autoComplete="name"
                placeholder={t("onboarding.signin.name_placeholder")}
                value={name}
                disabled={emailBusy}
                aria-invalid={fieldErrors.name ? true : undefined}
                aria-describedby={fieldErrors.name ? "zr-profile-name-error" : undefined}
                onChange={(event) => {
                  setName(event.target.value);
                  if (fieldErrors.name) {
                    setFieldErrors((current) => ({ ...current, name: undefined }));
                  }
                }}
                autoFocus
              />
              {fieldErrors.name ? (
                <span id="zr-profile-name-error" className="zr-profile__field-error" role="alert">
                  {fieldErrors.name}
                </span>
              ) : null}
            </label>

            <label className="zr-profile__field">
              <span className="zr-profile__label">{t("onboarding.signin.email_label")}</span>
              <input
                ref={emailRef}
                className="zr-profile__input"
                type="email"
                id="zr-profile-email"
                inputMode="email"
                autoComplete="email"
                spellCheck={false}
                placeholder="you@example.com"
                value={email}
                disabled={emailBusy}
                aria-invalid={fieldErrors.email ? true : undefined}
                aria-describedby={fieldErrors.email ? "zr-profile-email-error" : undefined}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((current) => ({ ...current, email: undefined }));
                  }
                }}
              />
              {fieldErrors.email ? (
                <span id="zr-profile-email-error" className="zr-profile__field-error" role="alert">
                  {fieldErrors.email}
                </span>
              ) : null}
            </label>
          </div>

          {error ? (
            <p className="zr-profile__error" role="alert">
              {error}
            </p>
          ) : null}

          <footer className="zr-onboarding__footer">
            <Button
              variant="ghost"
              size="md"
              icon="arrow-left"
              className="zr-onboarding__back-btn"
              disabled={emailBusy}
              onClick={closeEmailForm}
            >
              {t("ds.composer.back")}
            </Button>
            <Button
              type="submit"
              variant="secondary"
              size="md"
              iconRight="arrow-right"
              className="zr-onboarding__pill-btn"
              loading={emailBusy}
            >
              {t("common.continue")}
            </Button>
          </footer>
        </form>
      </div>
    );
  }

  const localBusy = busy === "local";

  return (
    <div className="zr-onboarding__step zr-profile zr-profile--choose">
      {header}

      <div className="zr-profile__tiles">
        <button
          type="button"
          className="zr-onboarding__tile zr-profile__tile"
          disabled={busy !== null}
          aria-busy={localBusy || undefined}
          onClick={() => void handleLocalProfile()}
        >
          <span className="zr-profile__tile-top">
            <Icon name="laptop" size={24} />
            {localBusy ? (
              <span className="zr-profile__spinner" aria-hidden="true" />
            ) : (
              <Icon name="arrow-up-right" size={14} className="zr-profile__tile-arrow" />
            )}
          </span>
          <span className="zr-profile__tile-label">{t("onboarding.signin.local")}</span>
        </button>

        <button
          ref={emailTileRef}
          type="button"
          className="zr-onboarding__tile zr-profile__tile"
          disabled={busy !== null}
          onClick={openEmailForm}
        >
          <span className="zr-profile__tile-top">
            <Icon name="inbox" size={24} />
            <Icon name="arrow-up-right" size={14} className="zr-profile__tile-arrow" />
          </span>
          <span className="zr-profile__tile-label">{t("onboarding.signin.email")}</span>
        </button>

        <button
          type="button"
          className="zr-onboarding__tile zr-profile__tile"
          disabled={busy !== null}
          onClick={handleSkip}
        >
          <span className="zr-profile__tile-top">
            <Icon name="arrow-right" size={24} />
            <Icon name="arrow-up-right" size={14} className="zr-profile__tile-arrow" />
          </span>
          <span className="zr-profile__tile-label">{t("onboarding.skip_for_now")}</span>
        </button>
      </div>

      {error ? (
        <p className="zr-profile__error" role="alert">
          {error}
        </p>
      ) : null}

      <footer className="zr-onboarding__footer">
        <Button
          variant="ghost"
          size="md"
          icon="arrow-left"
          className="zr-onboarding__back-btn"
          disabled={busy !== null}
          onClick={onBack}
        >
          {t("ds.composer.back")}
        </Button>
      </footer>
    </div>
  );
}
