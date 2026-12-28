import React, { useEffect, useMemo, useState } from "react";
import { useBridge, useShared } from "../../../bridge/client";
import type {
  AccountState,
  BillingPlanId,
  BillingState,
  CloudState,
  SigningKeyRecord,
} from "../../../bridge/types";
import {
  Avatar,
  Badge,
  Button,
  Icon,
  Input,
  Modal,
  SegmentedControl,
  Select,
} from "../../../ds";
import { useT } from "../../../i18n";
import {
  SettingsNote,
  SettingsPageHeader,
  SettingsRow,
  SettingsSectionBlock,
  useSettingsNav,
} from "../settingsShared";
import { SigningKeysSubView } from "./WorkspaceCrudSections";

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

const DEFAULT_BILLING: BillingState = {
  plan: "local",
  status: "active",
  planCredits: 0,
  planCreditsTotal: 0,
  extraCredits: 0,
  renewsAt: "",
  cancelAtPeriodEnd: false,
  updatedAt: 0,
};

const DEFAULT_CLOUD: CloudState = {
  connected: false,
  status: "offline",
  githubConnected: false,
  githubUser: null,
  machineSize: "small",
  reach: "private",
  repos: [],
  sessions: [],
  usage: [],
  minutesUsed: 0,
  minutesLimit: 0,
};

const EMPTY_KEYS: SigningKeyRecord[] = [];

const PLAN_OPTIONS: ReadonlyArray<{
  id: BillingPlanId;
  name: string;
  price: string;
  credits: string;
  summary: string;
}> = [
  {
    id: "local",
    name: "Local",
    price: "$0",
    credits: "0 cloud credits",
    summary: "Run all agents and workspaces offline on this device.",
  },
  {
    id: "pro",
    name: "Pro",
    price: "$20 / mo",
    credits: "1,000 credits / mo",
    summary: "Simulated individual plan with ~16 small-machine hours.",
  },
  {
    id: "team",
    name: "Team",
    price: "$60 / mo",
    credits: "5,000 credits / mo",
    summary: "Simulated shared pool with org roles and cloud sandboxes.",
  },
];

const CREDIT_PACKS = [
  { credits: 250, label: "+250 credits", price: "$5 (sim)" },
  { credits: 1000, label: "+1,000 credits", price: "$18 (sim)" },
  { credits: 2500, label: "+2,500 credits", price: "$40 (sim)" },
];

/* ---------- Profile / Account Section ---------- */

export function ProfileSection(): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const account = useShared<AccountState>("account", DEFAULT_ACCOUNT);
  const signingKeys = useShared<SigningKeyRecord[]>("account.signing_keys", EMPTY_KEYS);
  const hideEmails = useShared<boolean>("plugins.hide_emails", false);

  const [showKeys, setShowKeys] = useState(false);
  const [signInName, setSignInName] = useState("Local Developer");
  const [signInEmail, setSignInEmail] = useState("dev@example.com");
  const [signInUsername, setSignInUsername] = useState("dev");
  const [nameDraft, setNameDraft] = useState(account.name);
  const [titleDraft, setTitleDraft] = useState(account.title ?? "");
  const [usernameDraft, setUsernameDraft] = useState(account.username ?? "");
  const [orgModalOpen, setOrgModalOpen] = useState(false);
  const [newOrgName, setNewOrgName] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeTone, setNoticeTone] = useState<"success" | "danger">("success");

  useEffect(() => {
    setNameDraft(account.name);
  }, [account.state, account.name]);

  useEffect(() => {
    setTitleDraft(account.title ?? "");
  }, [account.state, account.title]);

  useEffect(() => {
    setUsernameDraft(account.username ?? "");
  }, [account.state, account.username]);

  const showNotice = (message: string, tone: "success" | "danger" = "success") => {
    setNoticeTone(tone);
    setNotice(message);
  };

  if (showKeys) {
    return <SigningKeysSubView onBack={() => setShowKeys(false)} />;
  }

  const activeKeysCount = signingKeys.filter((k) => !k.revoked).length;
  const displayedEmail = account.email
    ? hideEmails
      ? `••••@${account.email.split("@")[1] ?? "example.com"}`
      : account.email
    : "Local only";

  const handleSignIn = () => {
    const cleanName = signInName.trim() || "Local User";
    const cleanEmail = signInEmail.trim() || "local@example.com";
    const cleanUser = signInUsername.trim() || "local";
    bridge.invoke("account.sign_in", {
      name: cleanName,
      email: cleanEmail,
      username: cleanUser,
    });
    setNameDraft(cleanName);
    setTitleDraft("");
    setUsernameDraft(cleanUser);
    showNotice("Signed in locally (simulated WorkOS flow, zero network requests).");
  };

  return (
    <div className="zr-settings-page" data-section="profile">
      <SettingsPageHeader
        title={t("settings.profile.title")}
        description="Local profile identity, organization switching, and commit signing keys."
      />

      {notice ? <SettingsNote tone={noticeTone}>{notice}</SettingsNote> : null}

      {account.state === "signed_out" ? (
        <SettingsSectionBlock
          title="Local sign-in (WorkOS stub)"
          description="Simulates account authentication strictly inside browser storage."
        >
          <div className="zr-crud-subpanel">
            <div className="zr-crud-stack">
              <label className="zr-crud-field">
                <span className="zr-crud-field__label">Display name</span>
                <Input
                  value={signInName}
                  onChange={(event) => setSignInName(event.target.value)}
                />
              </label>
              <label className="zr-crud-field">
                <span className="zr-crud-field__label">Email</span>
                <Input
                  type="email"
                  value={signInEmail}
                  onChange={(event) => setSignInEmail(event.target.value)}
                />
              </label>
              <label className="zr-crud-field">
                <span className="zr-crud-field__label">Username</span>
                <Input
                  monospace
                  value={signInUsername}
                  onChange={(event) => setSignInUsername(event.target.value)}
                />
              </label>
              <div className="zr-crud-form-actions">
                <Button variant="primary" icon="user-rounded" onClick={handleSignIn}>
                  Sign in locally
                </Button>
              </div>
            </div>
          </div>
        </SettingsSectionBlock>
      ) : (
        <>
          <SettingsSectionBlock>
            <div className="zr-account-hero">
              <Avatar name={account.name} size="lg" status="online" />
              <div className="zr-account-hero__copy">
                <div className="zr-account-hero__name">{account.name}</div>
                <div className="zr-account-hero__meta">
                  {displayedEmail}
                  {account.username ? ` · @${account.username}` : ""}
                </div>
                {account.title ? (
                  <div className="zr-crud-item__meta">{account.title}</div>
                ) : null}
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  bridge.invoke("account.sign_out");
                  setNameDraft("Local");
                  setTitleDraft("");
                  setUsernameDraft("");
                  showNotice("Signed out locally.");
                }}
              >
                Sign out
              </Button>
            </div>
          </SettingsSectionBlock>

          <SettingsSectionBlock title="Identity">
            <SettingsRow
              label="Name"
              description="Shown on your card and across local chats."
              control={
                <div className="zr-crud-inline-edit">
                  <Input
                    size="sm"
                    value={nameDraft}
                    aria-label="Profile name"
                    onChange={(event) => setNameDraft(event.target.value)}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      bridge.invoke("account.rename", { name: nameDraft });
                      showNotice("Saved display name.");
                    }}
                  >
                    Save
                  </Button>
                </div>
              }
            />
            <SettingsRow
              label="Title"
              description="Optional role shown below your name."
              control={
                <div className="zr-crud-inline-edit">
                  <Input
                    size="sm"
                    value={titleDraft}
                    placeholder="What you do"
                    aria-label="Job title"
                    onChange={(event) => setTitleDraft(event.target.value)}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      bridge.invoke("account.set_title", { title: titleDraft });
                      showNotice("Saved title.");
                    }}
                  >
                    Save
                  </Button>
                </div>
              }
            />
            <SettingsRow
              label="Username"
              description="Handle used on your local profile card."
              control={
                <div className="zr-crud-inline-edit">
                  <Input
                    size="sm"
                    monospace
                    value={usernameDraft}
                    placeholder="handle"
                    aria-label="Username"
                    onChange={(event) => setUsernameDraft(event.target.value)}
                  />
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const res = bridge.callSync<{ ok?: boolean; error?: string }>(
                        "account.claim_username",
                        { username: usernameDraft },
                      );
                      if (res?.ok === false) {
                        showNotice(res.error ?? "Invalid username.", "danger");
                        return;
                      }
                      showNotice("Saved username.");
                    }}
                  >
                    Save
                  </Button>
                </div>
              }
            />
          </SettingsSectionBlock>

          <SettingsSectionBlock title="Organization">
            <SettingsRow
              label="Active organization"
              description="Switch between local workspace organizations."
              control={
                <div className="zr-crud-row-actions">
                  <div className="zr-crud-role-select">
                    <Select
                      size="sm"
                      ariaLabel="Active organization"
                      value={account.activeOrgId ?? account.orgs[0]?.id ?? ""}
                      onChange={(next) => {
                        bridge.invoke("account.choose_org", { id: next });
                      }}
                      options={account.orgs.map((org) => ({
                        value: org.id,
                        label: `${org.name} (${org.role})`,
                      }))}
                    />
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon="plus"
                    onClick={() => setOrgModalOpen(true)}
                  >
                    New org
                  </Button>
                </div>
              }
            />
          </SettingsSectionBlock>
        </>
      )}

      <SettingsSectionBlock title="Security">
        <SettingsRow
          label="Signing keys"
          description={`${activeKeysCount} active ${activeKeysCount === 1 ? "key" : "keys"} stored locally.`}
          control={
            <Button
              variant="secondary"
              size="sm"
              icon="shield-check"
              onClick={() => setShowKeys(true)}
            >
              Manage keys
            </Button>
          }
        />
        {account.state === "signed_in" ? (
          <SettingsRow
            label="Reset local account"
            description="Signs out and clears local signing keys. Chats remain intact."
            control={
              confirmDelete ? (
                <span className="zr-settings-confirm-group">
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => {
                      bridge.invoke("account.delete");
                      setNameDraft("Local");
                      setTitleDraft("");
                      setUsernameDraft("");
                      setConfirmDelete(false);
                      showNotice("Cleared local account state.");
                    }}
                  >
                    Confirm
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(false)}>
                    Cancel
                  </Button>
                </span>
              ) : (
                <Button variant="ghost" size="sm" onClick={() => setConfirmDelete(true)}>
                  Delete account
                </Button>
              )
            }
          />
        ) : null}
      </SettingsSectionBlock>

      <Modal
        open={orgModalOpen}
        onClose={() => setOrgModalOpen(false)}
        size="sm"
        title="Create local organization"
        footer={
          <div className="zr-crud-form-actions">
            <Button variant="ghost" onClick={() => setOrgModalOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!newOrgName.trim()}
              onClick={() => {
                bridge.invoke("account.create_org", { name: newOrgName.trim() });
                setNewOrgName("");
                setOrgModalOpen(false);
                showNotice("Created local organization.");
              }}
            >
              Create
            </Button>
          </div>
        }
      >
        <label className="zr-crud-field">
          <span className="zr-crud-field__label">Organization name</span>
          <Input
            value={newOrgName}
            placeholder="Acme Engineering"
            onChange={(event) => setNewOrgName(event.target.value)}
          />
        </label>
      </Modal>
    </div>
  );
}

/* ---------- Cloud Section ---------- */

export function CloudSection(): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const { navigateToSection } = useSettingsNav();
  const cloud = useShared<CloudState>("cloud.state", DEFAULT_CLOUD);
  const billing = useShared<BillingState>("billing.state", DEFAULT_BILLING);

  const [range, setRange] = useState<"7d" | "14d" | "30d">("14d");

  const visibleUsage = useMemo(() => {
    if (range === "7d") return cloud.usage.slice(-7);
    if (range === "30d") return cloud.usage;
    return cloud.usage.slice(-14);
  }, [cloud.usage, range]);

  const maxCredits = useMemo(
    () => Math.max(10, ...visibleUsage.map((pt) => pt.credits)),
    [visibleUsage],
  );

  const rangeTotal = useMemo(
    () => visibleUsage.reduce((sum, pt) => sum + pt.credits, 0),
    [visibleUsage],
  );

  const toggleGithub = () => {
    bridge.setShared("cloud.state", {
      ...cloud,
      githubConnected: !cloud.githubConnected,
      githubUser: !cloud.githubConnected ? "local-user" : null,
      connected: !cloud.githubConnected || cloud.connected,
      status: !cloud.githubConnected || cloud.connected ? "connected" : "offline",
    });
  };

  return (
    <div className="zr-settings-page" data-section="cloud">
      <SettingsPageHeader
        title={t("settings.cloud.title")}
        description="Simulated remote sandboxes, GitHub repository links, and credit usage history."
        actions={
          <Badge tone={cloud.connected ? "success" : "neutral"} dot>
            {cloud.connected ? "Simulated online" : "Offline"}
          </Badge>
        }
      />

      <SettingsSectionBlock title="Usage">
        <div className="zr-cloud-usage-head">
          <div>
            <div className="zr-settings-row__label">
              {rangeTotal.toLocaleString()} credits used
            </div>
            <div className="zr-settings-row__desc">
              {billing.planCredits + billing.extraCredits > 0
                ? `${(billing.planCredits + billing.extraCredits).toLocaleString()} credits left in Billing`
                : "Offline local mode — add a simulated plan in Billing to preview credits."}
            </div>
          </div>
          <div className="zr-crud-row-actions">
            <Select<"7d" | "14d" | "30d">
              size="sm"
              ariaLabel="Usage range"
              value={range}
              onChange={setRange}
              options={[
                { value: "7d", label: "Last 7 days" },
                { value: "14d", label: "Last 14 days" },
                { value: "30d", label: "Last 30 days" },
              ]}
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigateToSection("billing")}
            >
              Billing
            </Button>
          </div>
        </div>

        {visibleUsage.length === 0 ? (
          <div className="zr-crud-inline-empty">
            <span className="zr-settings-empty-card__icon">
              <Icon name="cloud" size={18} />
            </span>
            <div className="zr-settings-empty-card__title">No cloud usage recorded</div>
            <p className="zr-settings-empty-card__desc">
              Open with ?demo=1 to inspect a 14-day simulated credit usage bar chart.
            </p>
          </div>
        ) : (
          <div className="zr-cloud-chart-wrap">
            <svg
              className="zr-cloud-chart"
              viewBox={`0 0 ${Math.max(visibleUsage.length * 42, 280)} 148`}
              role="img"
              aria-label={`Credit usage bar chart showing ${rangeTotal} credits across ${visibleUsage.length} days`}
            >
              <line x1="0" y1="118" x2={Math.max(visibleUsage.length * 42, 280)} y2="118" className="zr-cloud-chart__axis" />
              {visibleUsage.map((pt, idx) => {
                const barH = Math.max(4, Math.round((pt.credits / maxCredits) * 100));
                const x = idx * 42 + 9;
                const y = 118 - barH;
                return (
                  <g key={pt.day}>
                    <title>{`${pt.day} · ${pt.credits} credits`}</title>
                    <rect
                      x={x}
                      y={y}
                      width="24"
                      height={barH}
                      rx="4"
                      className="zr-cloud-chart__bar"
                    />
                    {idx % Math.max(1, Math.floor(visibleUsage.length / 5)) === 0 ||
                    idx === visibleUsage.length - 1 ? (
                      <text
                        x={x + 12}
                        y="138"
                        textAnchor="middle"
                        className="zr-cloud-chart__label"
                      >
                        {pt.day}
                      </text>
                    ) : null}
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </SettingsSectionBlock>

      <SettingsSectionBlock title="Defaults & GitHub">
        <SettingsRow
          label="GitHub connection (simulated)"
          description={
            cloud.githubConnected
              ? `Connected locally as @${cloud.githubUser ?? "local-user"}.`
              : "Connect locally to simulate cloning and pushing cloud branches."
          }
          control={
            <Button
              variant={cloud.githubConnected ? "secondary" : "primary"}
              size="sm"
              onClick={toggleGithub}
            >
              {cloud.githubConnected ? "Disconnect" : "Connect"}
            </Button>
          }
        />
        <SettingsRow
          label="Default machine size"
          description="Sandbox compute profile for new cloud sessions."
          control={
            <SegmentedControl<"small" | "medium" | "large">
              size="sm"
              ariaLabel="Default machine size"
              value={cloud.machineSize}
              onChange={(next) => bridge.invoke("cloud.set_machine", { machineSize: next })}
              options={[
                { value: "small", label: "Small" },
                { value: "medium", label: "Medium" },
                { value: "large", label: "Large" },
              ]}
            />
          }
        />
        <SettingsRow
          label="Default session reach"
          description="Controls who can inspect newly created cloud sessions."
          control={
            <div className="zr-settings-control-w">
              <Select<"private" | "org" | "public">
                ariaLabel="Default session reach"
                value={cloud.reach}
                onChange={(next) => bridge.invoke("cloud.set_reach", { reach: next })}
                options={[
                  { value: "private", label: "Private" },
                  { value: "org", label: "Organization" },
                  { value: "public", label: "Public" },
                ]}
              />
            </div>
          }
        />
      </SettingsSectionBlock>

      <SettingsSectionBlock title="Cloud sessions">
        {cloud.sessions.length === 0 ? (
          <div className="zr-settings-row">
            <span className="zr-settings-row__desc">No simulated cloud sessions running.</span>
          </div>
        ) : (
          cloud.sessions.map((sess) => (
            <div key={sess.id} className="zr-crud-item" data-cloud-session-id={sess.id}>
              <div className="zr-crud-item__top">
                <span className="zr-crud-icon-box">
                  <Icon name="cloud" size={16} />
                </span>
                <div className="zr-crud-item__info">
                  <div className="zr-crud-item__title-row">
                    <span className="zr-crud-item__title">{sess.title}</span>
                    <Badge
                      size="sm"
                      tone={sess.state === "running" ? "success" : "neutral"}
                      dot
                    >
                      {sess.state}
                    </Badge>
                  </div>
                  <div className="zr-settings-mono">
                    {sess.repo} · {sess.branch}
                  </div>
                </div>
                <div className="zr-crud-row-actions">
                  {sess.state === "running" ? (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon="stop"
                      onClick={() => bridge.invoke("cloud.sleep", { id: sess.id })}
                    >
                      Sleep
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon="action-play"
                      onClick={() => bridge.invoke("cloud.wake", { id: sess.id })}
                    >
                      Wake
                    </Button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </SettingsSectionBlock>

      <SettingsSectionBlock title="Connected repositories">
        {cloud.repos.length === 0 ? (
          <div className="zr-settings-row">
            <span className="zr-settings-row__desc">No repositories linked.</span>
          </div>
        ) : (
          cloud.repos.map((repo) => (
            <div key={repo.id} className="zr-settings-row">
              <div className="zr-settings-row__text">
                <div className="zr-settings-row__label">{repo.name}</div>
                <div className="zr-settings-mono">
                  {repo.branches.join(", ")}
                </div>
              </div>
              <Badge size="sm" tone="neutral" icon="git-branch">
                {repo.defaultBranch}
              </Badge>
            </div>
          ))
        )}
      </SettingsSectionBlock>
    </div>
  );
}

/* ---------- Billing Section ---------- */

export function BillingSection(): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const billing = useShared<BillingState>("billing.state", DEFAULT_BILLING);
  const [notice, setNotice] = useState<string | null>(null);

  const planPercent =
    billing.planCreditsTotal > 0
      ? Math.min(100, Math.round((billing.planCredits / billing.planCreditsTotal) * 100))
      : 0;
  const totalAvailable = billing.planCredits + billing.extraCredits;

  const handleChoosePlan = (plan: BillingPlanId) => {
    bridge.invoke("billing.checkout", { plan });
    setNotice(`Switched local billing simulation to ${plan.toUpperCase()} (zero network calls).`);
  };

  const handleAddCredits = (credits: number) => {
    bridge.invoke("billing.checkout", { addCredits: credits });
    setNotice(`Added ${credits.toLocaleString()} simulated extra credits.`);
  };

  return (
    <div className="zr-settings-page" data-section="billing">
      <SettingsPageHeader
        title={t("settings.billing.title")}
        description="Local-only billing simulation. Plan switches and top-ups never contact Stripe or send network requests."
      />

      {notice ? <SettingsNote tone="success">{notice}</SettingsNote> : null}

      <SettingsSectionBlock title="Credits">
        <div className="zr-billing-meters">
          <div className="zr-billing-meter">
            <div className="zr-billing-meter__head">
              <span className="zr-settings-row__label">Plan credits</span>
              <span className="zr-settings-mono">
                {billing.planCreditsTotal > 0
                  ? `${billing.planCredits.toLocaleString()} / ${billing.planCreditsTotal.toLocaleString()}`
                  : "No active cloud plan"}
              </span>
            </div>
            <div className="zr-billing-bar">
              <div
                className="zr-billing-bar__fill"
                style={{
                  transform: `scaleX(${Math.max(0, Math.min(1, planPercent / 100))})`,
                }}
              />
            </div>
            <div className="zr-settings-row__desc">
              {billing.cancelAtPeriodEnd && billing.renewsAt
                ? `Plan will end on ${billing.renewsAt}. Credits remain available until then.`
                : billing.renewsAt
                  ? `Simulated renewal on ${billing.renewsAt}.`
                  : "Choose a simulated plan below to preview monthly credits."}
            </div>
          </div>

          <div className="zr-billing-meter">
            <div className="zr-billing-meter__head">
              <span className="zr-settings-row__label">Extra credits</span>
              <span className="zr-settings-mono">
                {billing.extraCredits.toLocaleString()}
              </span>
            </div>
            <div className="zr-settings-row__desc">
              Never expire. Total balance: {totalAvailable.toLocaleString()} credits.
            </div>
          </div>
        </div>
      </SettingsSectionBlock>

      <SettingsSectionBlock title="Plans">
        <div className="zr-billing-plans">
          {PLAN_OPTIONS.map((plan) => {
            const isCurrent = billing.plan === plan.id;
            return (
              <div
                key={plan.id}
                className={
                  isCurrent
                    ? "zr-billing-plan-card zr-billing-plan-card--current"
                    : "zr-billing-plan-card"
                }
                data-plan-id={plan.id}
              >
                <div className="zr-billing-plan-card__head">
                  <span className="zr-billing-plan-card__name">{plan.name}</span>
                  {isCurrent ? (
                    <Badge size="sm" tone="accent">
                      Current
                    </Badge>
                  ) : null}
                </div>
                <div className="zr-billing-plan-card__price">{plan.price}</div>
                <div className="zr-settings-mono">{plan.credits}</div>
                <p className="zr-crud-dir-card__desc">{plan.summary}</p>
                <Button
                  variant={isCurrent ? "ghost" : "primary"}
                  size="sm"
                  disabled={isCurrent}
                  fullWidth
                  onClick={() => handleChoosePlan(plan.id)}
                >
                  {isCurrent ? "Active plan" : `Select ${plan.name}`}
                </Button>
              </div>
            );
          })}
        </div>
      </SettingsSectionBlock>

      <SettingsSectionBlock
        title="Add extra credits"
        description="Top up your simulated balance locally."
      >
        <div className="zr-billing-packs">
          {CREDIT_PACKS.map((pack) => (
            <div key={pack.credits} className="zr-settings-row">
              <div className="zr-settings-row__text">
                <div className="zr-settings-row__label">{pack.label}</div>
                <div className="zr-settings-row__desc">{pack.price}</div>
              </div>
              <Button
                variant="secondary"
                size="sm"
                icon="plus"
                onClick={() => handleAddCredits(pack.credits)}
              >
                Add locally
              </Button>
            </div>
          ))}
        </div>
      </SettingsSectionBlock>

      {billing.plan !== "local" ? (
        <SettingsSectionBlock title="Subscription">
          <SettingsRow
            label={billing.cancelAtPeriodEnd ? "Renewal paused" : "Auto-renewal active"}
            description="Simulated Stripe portal actions update local state only."
            control={
              billing.cancelAtPeriodEnd ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    bridge.invoke("billing.portal", { action: "resume" });
                    setNotice("Simulated renewal resumed.");
                  }}
                >
                  Resume renewal
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    bridge.invoke("billing.portal", { action: "cancel" });
                    setNotice("Simulated renewal paused at period end.");
                  }}
                >
                  Cancel renewal
                </Button>
              )
            }
          />
        </SettingsSectionBlock>
      ) : null}
    </div>
  );
}
