import React from "react";
import { Button, Icon } from "../../../ds";
import { useT, type TranslateFn } from "../../../i18n";
import "./tour.css";

export interface TourStepProps {
  onNext: () => void;
  onBack: () => void;
}

type BotTone = "green" | "blue" | "violet" | "orange";

function BotAvatar({
  tone,
  size = "sm",
}: {
  tone: BotTone;
  size?: "xs" | "sm";
}): React.JSX.Element {
  return (
    <span className={`zr-tour__bot zr-tour__bot--${tone} zr-tour__bot--${size}`} aria-hidden="true">
      <Icon name="bot" size={size === "xs" ? 7 : 9} />
    </span>
  );
}

function ChatMiniature({ t }: { t: TranslateFn }): React.JSX.Element {
  return (
    <div className="zr-tour__chat">
      <div className="zr-tour__bubble">{t("onboarding.tour.request")}</div>
      <div className="zr-tour__meta">
        <BotAvatar tone="green" size="xs" />
        <span>{t("onboarding.tour.progress")}</span>
      </div>
      <div className="zr-tour__bubble">{t("onboarding.tour.retry")}</div>
      <div className="zr-tour__meta">
        <BotAvatar tone="green" size="xs" />
        <span>{t("onboarding.tour.upload")}</span>
      </div>
      <div className="zr-tour__reply">
        <div className="zr-tour__reply-line">
          <Icon
            name="check-circle"
            size={9}
            className="zr-tour__reply-icon zr-tour__reply-icon--ok"
          />
          <span className="zr-tour__reply-task">{t("onboarding.tour.progress")}</span>
          <span className="zr-tour__reply-status zr-tour__reply-status--ok">
            {t("onboarding.tour.ready")}
          </span>
        </div>
        <div className="zr-tour__reply-line">
          <Icon
            name="close-circle"
            size={9}
            className="zr-tour__reply-icon zr-tour__reply-icon--warn"
          />
          <span className="zr-tour__reply-task">{t("onboarding.tour.upload")}</span>
          <span className="zr-tour__reply-status zr-tour__reply-status--warn">
            {t("onboarding.tour.working")}
          </span>
        </div>
      </div>
    </div>
  );
}

function PullsMiniature({ t }: { t: TranslateFn }): React.JSX.Element {
  return (
    <div className="zr-tour__pr">
      <div className="zr-tour__pr-head">
        <BotAvatar tone="blue" size="xs" />
        <span className="zr-tour__pr-task">{t("onboarding.tour.progress")}</span>
        <span className="zr-tour__pr-status">{t("onboarding.tour.ready")}</span>
      </div>

      <div className="zr-tour__preview">
        <span className="zr-tour__preview-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
        <span className="zr-tour__preview-label">{t("onboarding.tour.upload")}</span>
        <span className="zr-tour__preview-progress">
          <span className="zr-tour__preview-progress-fill" />
        </span>
        <span className="zr-tour__play">
          <Icon name="action-play" size={9} />
        </span>
        <span className="zr-tour__duration">
          <span className="zr-tour__duration-bar" />
        </span>
      </div>

      <div className="zr-tour__merge-row">
        <BotAvatar tone="green" size="sm" />
        <span className="zr-tour__merge-copy">
          <span className="zr-tour__merge-task">{t("onboarding.tour.progress")}</span>
          <span className="zr-tour__merge-sub">{t("onboarding.tour.ready")}</span>
        </span>
        <span className="zr-tour__merge-btn">{t("onboarding.tour.merge")}</span>
      </div>
    </div>
  );
}

function WaitingMiniature({ t }: { t: TranslateFn }): React.JSX.Element {
  return (
    <div className="zr-tour__waiting">
      <div className="zr-tour__waiting-head">
        <span>{t("onboarding.tour.review")}</span>
        <Icon name="close" size={7} />
      </div>

      <div className="zr-tour__waiting-row">
        <BotAvatar tone="green" size="sm" />
        <span className="zr-tour__waiting-copy">
          <span className="zr-tour__waiting-title">{t("onboarding.tour.upload")}</span>
          <span className="zr-tour__waiting-sub">{t("onboarding.tour.retry")}</span>
        </span>
        <span className="zr-tour__waiting-age" />
      </div>

      <div className="zr-tour__waiting-row">
        <BotAvatar tone="orange" size="sm" />
        <span className="zr-tour__waiting-copy">
          <span className="zr-tour__waiting-title">{t("onboarding.tour.progress")}</span>
          <span className="zr-tour__waiting-sub">{t("onboarding.tour.ready")}</span>
        </span>
        <span className="zr-tour__waiting-merge">{t("onboarding.tour.merge")}</span>
      </div>
    </div>
  );
}

function SessionsMiniature({ t }: { t: TranslateFn }): React.JSX.Element {
  return (
    <div className="zr-tour__sessions">
      <div className="zr-tour__session">
        <BotAvatar tone="green" size="xs" />
        <span className="zr-tour__session-copy">
          <span className="zr-tour__session-title">{t("onboarding.tour.upload")}</span>
          <span className="zr-tour__session-sub zr-tour__session-sub--warn">
            {t("onboarding.tour.review")}
          </span>
        </span>
      </div>

      <div className="zr-tour__session">
        <BotAvatar tone="violet" size="xs" />
        <span className="zr-tour__session-copy">
          <span className="zr-tour__session-title">{t("onboarding.tour.docs")}</span>
          <span className="zr-tour__session-sub">{t("onboarding.tour.working")}</span>
        </span>
      </div>

      <div className="zr-tour__session zr-tour__session--active">
        <BotAvatar tone="orange" size="xs" />
        <span className="zr-tour__session-title zr-tour__session-title--single">
          {t("onboarding.tour.request")}
        </span>
        <span className="zr-tour__session-tag zr-tour__session-tag--red">
          {t("onboarding.tour.review")}
        </span>
      </div>

      <div className="zr-tour__session">
        <span className="zr-tour__session-ghost" aria-hidden="true" />
        <span className="zr-tour__session-title zr-tour__session-title--single">
          {t("onboarding.tour.retry")}
        </span>
      </div>

      <div className="zr-tour__session">
        <BotAvatar tone="green" size="xs" />
        <span className="zr-tour__session-title zr-tour__session-title--single">
          {t("onboarding.tour.progress")}
        </span>
        <span className="zr-tour__session-tag zr-tour__session-tag--ok">
          {t("onboarding.tour.ready")}
        </span>
      </div>
    </div>
  );
}

export function TourStep({ onNext, onBack }: TourStepProps): React.JSX.Element {
  const t = useT();

  return (
    <div className="zr-onboarding__step zr-tour">
      <header className="zr-tour__intro">
        <div className="zr-tour__brand">
          <span className="zr-tour__brand-icon" aria-hidden="true">
            <Icon name="bot" size={26} color="var(--ob-highlight, var(--kripton-accents-blue))" />
          </span>
          <h1 className="zr-onboarding__title zr-tour__title">{t("onboarding.tour.title")}</h1>
        </div>
        <div className="zr-tour__quote">
          <span className="zr-tour__quote-mark" aria-hidden="true">
            &ldquo;
          </span>
          <p className="zr-tour__body">{t("onboarding.tour.body")}</p>
        </div>
      </header>

      <div className="zr-tour__grid">
        <figure className="zr-tour__panel">
          <div className="zr-tour__stage" aria-hidden="true">
            <ChatMiniature t={t} />
          </div>
          <figcaption className="zr-tour__caption">{t("onboarding.tour.chat")}</figcaption>
        </figure>

        <figure className="zr-tour__panel">
          <div className="zr-tour__stage" aria-hidden="true">
            <PullsMiniature t={t} />
          </div>
          <figcaption className="zr-tour__caption">{t("onboarding.tour.pulls")}</figcaption>
        </figure>

        <figure className="zr-tour__panel">
          <div className="zr-tour__stage" aria-hidden="true">
            <WaitingMiniature t={t} />
          </div>
          <figcaption className="zr-tour__caption">{t("onboarding.tour.waiting")}</figcaption>
        </figure>

        <figure className="zr-tour__panel">
          <div className="zr-tour__stage" aria-hidden="true">
            <SessionsMiniature t={t} />
          </div>
          <figcaption className="zr-tour__caption">{t("onboarding.tour.sessions")}</figcaption>
        </figure>
      </div>

      <footer className="zr-onboarding__footer zr-tour__footer">
        <Button
          variant="ghost"
          size="sm"
          icon="arrow-left"
          className="zr-onboarding__back-btn zr-tour__back"
          onClick={onBack}
        >
          {t("ds.composer.back")}
        </Button>
        <button
          type="button"
          className="zr-onboarding__pill-btn zr-tour__continue"
          onClick={onNext}
        >
          <span>{t("common.continue")}</span>
          <Icon name="arrow-right" size={18} className="zr-tour__continue-arrow" />
        </button>
      </footer>
    </div>
  );
}
