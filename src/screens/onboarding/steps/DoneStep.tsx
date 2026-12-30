import React from "react";
import { useShared } from "../../../bridge/client";
import type { AccountState, ProviderRecord } from "../../../bridge/types";
import { Button, getAvatarInitials, Icon } from "../../../ds";
import { useT } from "../../../i18n";
import "./profile.css";

export interface DoneStepProps {
  onBack: () => void;
  onAppearance: () => void;
  onFinish: () => void;
}

const DEFAULT_ACCOUNT: AccountState = {
  state: "signed_out",
  name: "Local",
  email: null,
  username: null,
  title: null,
  orgs: [],
  activeOrgId: null,
  keepChatsLocal: true,
};

const EMPTY_AGENTS: ProviderRecord[] = [];

export function DoneStep({ onBack, onAppearance, onFinish }: DoneStepProps): React.JSX.Element {
  const t = useT();
  const account = useShared<AccountState>("account", DEFAULT_ACCOUNT);
  const agents = useShared<ProviderRecord[]>("agents", EMPTY_AGENTS);

  const signedIn = account.state === "signed_in";
  const isSynced = signedIn && !account.keepChatsLocal;
  const enabledAgents = agents.filter((agent) => agent.enabled);
  const initial = getAvatarInitials(account.name);

  return (
    <div className="zr-onboarding__step zr-profile zr-profile--done">
      <div className="zr-profile__head">
        <p className="zr-profile__kicker">
          <Icon name="kripton-logo" size={11} className="zr-profile__kicker-mark" />
          {t("onboarding.done.kicker")}
        </p>
        <h1 className="zr-onboarding__title zr-profile__title">
          {signedIn ? t("onboarding.done.as", { name: account.name }) : t("onboarding.done.guest")}
        </h1>
      </div>

      <div className="zr-profile__wide-tiles">
        <button
          type="button"
          className="zr-onboarding__tile zr-profile__tile zr-profile__tile--wide zr-profile__tile--primary"
          onClick={onFinish}
        >
          <span className="zr-profile__tile-top">
            <span className="zr-profile__avatar" aria-hidden="true">
              {signedIn ? initial : <Icon name="user-rounded" size={15} />}
            </span>
            <Icon name="arrow-up-right" size={14} className="zr-profile__tile-arrow" />
          </span>
          <span className="zr-profile__tile-body">
            <span className="zr-profile__tile-label">{t("onboarding.done.open_kripton")}</span>
            {signedIn && account.email ? (
              <span className="zr-profile__tile-sub">{account.email}</span>
            ) : null}
          </span>
        </button>

        <button
          type="button"
          className="zr-onboarding__tile zr-profile__tile zr-profile__tile--wide zr-profile__tile--change"
          onClick={onBack}
        >
          <span className="zr-profile__tile-top">
            <Icon name="users-group-rounded" size={24} />
          </span>
          <span className="zr-profile__tile-body">
            <span className="zr-profile__tile-label">{t("onboarding.done.change")}</span>
          </span>
        </button>
      </div>

      <ul className="zr-profile__summary">
        <li className="zr-profile__summary-item">
          <Icon
            name={isSynced ? "check-circle" : "monitor"}
            size={15}
            className="zr-profile__summary-icon"
          />
          <span>
            {isSynced ? t("onboarding.done.synced.label") : t("onboarding.done.local.label")}
          </span>
        </li>
        <li className="zr-profile__summary-item">
          <Icon name="bot" size={15} className="zr-profile__summary-icon" />
          <span>{t("onboarding.done.agents", { n: enabledAgents.length })}</span>
        </li>
      </ul>

      <footer className="zr-onboarding__footer">
        <Button
          variant="secondary"
          size="sm"
          icon="palette"
          className="zr-profile__appearance-btn"
          onClick={onAppearance}
        >
          {t("onboarding.done.appearance")}
        </Button>
      </footer>
    </div>
  );
}
