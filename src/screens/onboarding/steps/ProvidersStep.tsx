import React, { useId, useMemo, useState } from "react";
import { mergeAcpCatalog } from "../../../bridge/agentCatalog";
import { useBridge, useShared } from "../../../bridge/client";
import type { AcpRegistryEntry, ProviderRecord } from "../../../bridge/types";
import { Button, Icon } from "../../../ds";
import { useT } from "../../../i18n";
import "./providers.css";

export interface ProvidersStepProps {
  onBack: () => void;
  onNext: () => void;
}

interface AgentActionState {
  status: "pending" | "error";
}

interface GithubSharedState {
  connected?: boolean;
  user?: string | null;
}

const EMPTY_AGENTS: ProviderRecord[] = [];
const EMPTY_REGISTRY: AcpRegistryEntry[] = [];
const EMPTY_GITHUB: GithubSharedState = { connected: false, user: null };

const KRIPTON_TILE_LABELS: Record<string, string> = {
  "kripton-local": "Local",
  "kripton-cloud": "Cloud",
  "kripton-reviewer": "Reviewer",
  "kripton-architect": "Architect",
  "kripton-shell": "Shell",
  "kripton-docs": "Docs",
};

export function ProvidersStep({ onBack, onNext }: ProvidersStepProps): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const idPrefix = useId();
  const agents = useShared<ProviderRecord[]>("agents", EMPTY_AGENTS);
  const customRegistry = useShared<AcpRegistryEntry[]>("acp_registry", EMPTY_REGISTRY);
  const github = useShared<GithubSharedState>("github", EMPTY_GITHUB);

  const [agentActions, setAgentActions] = useState<Record<string, AgentActionState | undefined>>(
    {},
  );
  const [githubAction, setGithubAction] = useState<AgentActionState | null>(null);

  const entries = useMemo(() => mergeAcpCatalog(customRegistry, agents), [agents, customRegistry]);
  const agentsById = useMemo(() => new Map(agents.map((agent) => [agent.id, agent])), [agents]);

  const setAgentAction = (id: string, action: AgentActionState | undefined) => {
    setAgentActions((current) => {
      if (action === undefined) {
        const next = { ...current };
        delete next[id];
        return next;
      }
      return { ...current, [id]: action };
    });
  };

  const handleAgentClick = async (entry: AcpRegistryEntry) => {
    if (agentActions[entry.id]?.status === "pending") return;
    setAgentAction(entry.id, { status: "pending" });
    try {
      const installed = agentsById.get(entry.id);
      if (installed) {
        await bridge.call("agents.set_enabled", {
          id: installed.id,
          enabled: !installed.enabled,
        });
      } else {
        await bridge.call("acp_registry.add", {
          id: entry.id,
          name: entry.name,
          description: entry.description,
          command: entry.command,
          icon: entry.icon,
          version: "1.0.0",
          models: [`${entry.id}-default`],
        });
      }
      setAgentAction(entry.id, undefined);
    } catch {
      setAgentAction(entry.id, { status: "error" });
    }
  };

  const githubConnected = Boolean(github.connected);
  const githubPending = githubAction?.status === "pending";
  const githubError = githubAction?.status === "error";

  const handleGithubClick = async () => {
    if (githubPending) return;
    setGithubAction({ status: "pending" });
    try {
      await bridge.call(githubConnected ? "github.disconnect" : "github.connect");
      setGithubAction(null);
    } catch {
      setGithubAction({ status: "error" });
    }
  };

  const githubStatus = githubPending
    ? t("onboarding.providers.busy")
    : githubError
      ? t("onboarding.providers.error")
      : githubConnected
        ? t("onboarding.providers.connected")
        : t("onboarding.providers.connect");
  const githubNameId = `${idPrefix}-github-name`;
  const githubStatusId = `${idPrefix}-github-status`;

  return (
    <div className="zr-onboarding__step zr-providers">
      <h1 className="zr-onboarding__title zr-providers__title">
        <span>{t("onboarding.providers.lead")}</span>
        <span className="zr-providers__title-aside">{t("onboarding.providers.aside")}</span>
        <span>{t("onboarding.providers.tail")}</span>
      </h1>

      <div className="zr-providers__catalog">
        <div className="zr-providers__grid">
          {entries.map((entry, index) => {
            const statusId = `${idPrefix}-agent-${index}`;
            const installed = agentsById.get(entry.id);
            const action = agentActions[entry.id];
            const pending = action?.status === "pending";
            const failed = action?.status === "error";
            const visualName = KRIPTON_TILE_LABELS[entry.id] ?? entry.name;
            const statusText = pending
              ? t("onboarding.providers.busy")
              : failed
                ? t("onboarding.providers.error")
                : installed
                  ? t(
                      installed.enabled
                        ? "onboarding.providers.enabled"
                        : "onboarding.providers.disabled",
                    )
                  : t("onboarding.providers.add");

            return (
              <button
                key={entry.id}
                type="button"
                className="zr-onboarding__tile zr-providers__tile"
                aria-label={entry.name}
                aria-describedby={statusId}
                data-agent={entry.id}
                data-installed={installed ? "true" : "false"}
                data-enabled={installed ? (installed.enabled ? "true" : "false") : undefined}
                data-state={pending ? "pending" : failed ? "error" : undefined}
                disabled={pending}
                aria-busy={pending || undefined}
                aria-pressed={installed ? installed.enabled : undefined}
                onClick={() => {
                  void handleAgentClick(entry);
                }}
              >
                <span className="zr-providers__tile-top">
                  <span className="zr-providers__tile-icon" aria-hidden="true">
                    <Icon name={entry.icon ?? "bot"} size={22} />
                  </span>
                  <span className="zr-providers__tile-action" aria-hidden="true">
                    {pending ? (
                      <span className="zr-providers__spinner" />
                    ) : (
                      <Icon name={installed?.enabled ? "check" : "plus"} size={14} />
                    )}
                  </span>
                </span>
                <span className="zr-providers__tile-copy">
                  <span className="zr-providers__tile-name">{visualName}</span>
                  <span
                    id={statusId}
                    className="zr-providers__tile-status"
                    data-error={failed ? "true" : undefined}
                    role={failed ? "alert" : undefined}
                    aria-live="polite"
                  >
                    {statusText}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className="zr-onboarding__tile zr-providers__github"
          aria-labelledby={githubNameId}
          aria-describedby={githubStatusId}
          data-connected={githubConnected ? "true" : "false"}
          data-state={githubPending ? "pending" : githubError ? "error" : undefined}
          disabled={githubPending}
          aria-busy={githubPending || undefined}
          aria-pressed={githubConnected}
          onClick={() => {
            void handleGithubClick();
          }}
        >
          <span className="zr-providers__github-mark" aria-hidden="true" />
          <span className="zr-providers__github-copy">
            <span id={githubNameId} className="zr-providers__github-name">
              GitHub
            </span>
            <span
              id={githubStatusId}
              className="zr-providers__github-status"
              data-error={githubError ? "true" : undefined}
              role={githubError ? "alert" : undefined}
              aria-live="polite"
            >
              {githubStatus}
            </span>
          </span>
          <span className="zr-providers__github-action" aria-hidden="true">
            {githubPending ? (
              <span className="zr-providers__spinner" />
            ) : (
              <Icon name={githubConnected ? "check" : "plus"} size={14} />
            )}
          </span>
        </button>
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
