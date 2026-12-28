import React, { useEffect } from "react";
import { useBridge, useShared } from "../../../bridge/client";
import type { ProviderRecord } from "../../../bridge/types";
import { Badge, Button, Icon, Switch } from "../../../ds";
import { useT } from "../../../i18n";

export interface ProvidersStepProps {
  onBack: () => void;
  onNext: () => void;
}

const EMPTY_AGENTS: ProviderRecord[] = [];

const SUPPORTED_CATALOG: ReadonlyArray<{
  id: string;
  name: string;
  detail: string;
}> = [
  { id: "kripton-local", name: "Kripton Local", detail: "Local workspace coding agent" },
  { id: "kripton-cloud", name: "Kripton Cloud", detail: "Cloud reasoning coding agent" },
  { id: "kripton-cli", name: "Kripton CLI", detail: "Terminal command execution agent" },
  { id: "acp-custom", name: "Custom ACP Agent", detail: "Bring any ACP-compatible local command" },
];

function AgentMark({ id }: { id: string }): React.JSX.Element {
  if (id === "kripton-cloud") {
    return <Icon name="cloud" size={18} />;
  }
  if (id === "kripton-cli") {
    return <Icon name="terminal" size={18} />;
  }
  if (id === "acp-custom") {
    return <Icon name="settings" size={18} />;
  }
  return <Icon name="bot" size={18} />;
}

export function ProvidersStep({
  onBack,
  onNext,
}: ProvidersStepProps): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const agents = useShared<ProviderRecord[]>("agents", EMPTY_AGENTS);

  useEffect(() => {
    void bridge.call<ProviderRecord[]>("agents.load").catch(() => undefined);
  }, [bridge]);

  const handleToggleAgent = (agent: ProviderRecord, enabled: boolean) => {
    void bridge.call("agents.set_enabled", { id: agent.id, enabled }).catch(() => undefined);
  };

  const subtitle =
    agents.length > 0
      ? t("onboarding.providers.found", { n: agents.length })
      : t("onboarding.providers.unavailable");

  return (
    <div className="zr-onboarding__step zr-providers">
      <div className="zr-onboarding__header">
        <h1 className="zr-onboarding__title">{t("onboarding.providers.title")}</h1>
        <p className="zr-onboarding__subtitle">{subtitle}</p>
      </div>

      <div className="zr-providers__card" role="list" aria-label={t("onboarding.providers.title")}>
        {agents.length > 0
          ? agents.map((agent) => (
              <div key={agent.id} className="zr-provider-row" role="listitem">
                <div className="zr-provider-row__icon">
                  <AgentMark id={agent.id} />
                </div>

                <div className="zr-provider-row__info">
                  <div className="zr-provider-row__name-row">
                    <span className="zr-provider-row__name">{agent.name}</span>
                    {agent.version ? (
                      <span className="zr-provider-row__version">v{agent.version}</span>
                    ) : null}
                  </div>
                  <div className="zr-provider-row__detail">
                    {agent.models.length > 0
                      ? agent.models.join(" · ")
                      : agent.signedIn
                        ? "Signed in"
                        : "Ready on this computer"}
                  </div>
                </div>

                <div className="zr-provider-row__actions">
                  <Badge tone={agent.signedIn ? "success" : "neutral"} size="sm">
                    {agent.signedIn ? "Signed in" : "Detected"}
                  </Badge>
                  <Switch
                    checked={agent.enabled}
                    onChange={(enabled) => handleToggleAgent(agent, enabled)}
                    aria-label={`Enable ${agent.name}`}
                  />
                </div>
              </div>
            ))
          : SUPPORTED_CATALOG.map((item) => (
              <div key={item.id} className="zr-provider-row" role="listitem">
                <div className="zr-provider-row__icon">
                  <AgentMark id={item.id} />
                </div>

                <div className="zr-provider-row__info">
                  <div className="zr-provider-row__name-row">
                    <span className="zr-provider-row__name">{item.name}</span>
                  </div>
                  <div className="zr-provider-row__detail">{item.detail}</div>
                </div>

                <div className="zr-provider-row__actions">
                  <Badge tone="neutral" size="sm">
                    Not detected
                  </Badge>
                </div>
              </div>
            ))}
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
