import React from "react";
import { useBridge, useShared } from "../../../bridge/client";
import type { AccountState, ProviderRecord } from "../../../bridge/types";
import { Button, Icon } from "../../../ds";
import { useT } from "../../../i18n";

export interface DoneStepProps {
  onBack: () => void;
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

export function DoneStep({ onBack, onFinish }: DoneStepProps): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const account = useShared<AccountState>("account", DEFAULT_ACCOUNT);
  const agents = useShared<ProviderRecord[]>("agents", EMPTY_AGENTS);

  const isSynced = account.state === "signed_in" && !account.keepChatsLocal;
  const enabledAgents = agents.filter((agent) => agent.enabled);

  const handleOpenApp = () => {
    bridge.setShared("onboardingDone", true);
    bridge.setShared("window.onboarding", "done");
    void bridge.call("account.onboarded").catch(() => undefined);
    onFinish();
  };

  return (
    <div className="zr-onboarding__step zr-done">
      <div className="zr-onboarding__header">
        <h1 className="zr-onboarding__title">{t("onboarding.done.title")}</h1>
        <p className="zr-onboarding__subtitle">{t("onboarding.done.body")}</p>
      </div>

      <div className="zr-done__list">
        <div className="zr-done__card">
          <div className="zr-done__check" aria-hidden="true">
            <Icon name="check-circle" size={18} />
          </div>
          <div className="zr-done__card-copy">
            <div className="zr-done__card-title">
              {isSynced ? t("onboarding.done.synced.label") : t("onboarding.done.local.label")}
            </div>
            <div className="zr-done__card-desc">
              {isSynced
                ? t("onboarding.done.synced.description")
                : t("onboarding.done.local.description")}
            </div>
          </div>
        </div>

        {enabledAgents.length > 0 ? (
          <div className="zr-done__card">
            <div className="zr-done__check" aria-hidden="true">
              <Icon name="check-circle" size={18} />
            </div>
            <div className="zr-done__card-copy">
              <div className="zr-done__card-title">
                {enabledAgents.length === 1
                  ? `${enabledAgents[0].name} enabled`
                  : `${enabledAgents.length} agents enabled`}
              </div>
              <div className="zr-done__card-desc">
                {enabledAgents.map((agent) => agent.name).join(", ")}
              </div>
            </div>
          </div>
        ) : null}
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
          onClick={handleOpenApp}
        >
          {t("onboarding.done.open_kripton")}
        </Button>
      </footer>
    </div>
  );
}
