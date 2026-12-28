import React, { useState } from "react";
import { useBridge, useShared } from "../../../bridge/client";
import { createSeedBridgeState } from "../../../bridge/seedData";
import { BRIDGE_STORAGE_KEY } from "../../../bridge/types";
import { getBrand } from "../../../config/brand";
import { Badge, Button, Icon, Select, Switch } from "../../../ds";
import { useT } from "../../../i18n";
import { detectIsMac } from "../../../shell/shortcuts";
import {
  SettingsNote,
  SettingsPageHeader,
  SettingsRow,
  SettingsSectionBlock,
  useSectionPrefs,
  useSettingsNav,
} from "../settingsShared";

/* ---------- Notifications ---------- */

interface NotificationExtraPrefs extends Record<string, unknown> {
  agent_updates: boolean;
  background_only: boolean;
  sound_done: string;
  sound_request: string;
  sound_attention: string;
}

const DEFAULT_NOTIFICATION_EXTRAS: NotificationExtraPrefs = {
  agent_updates: true,
  background_only: true,
  sound_done: "chime",
  sound_request: "ping",
  sound_attention: "alert",
};

const SOUND_OPTIONS = [
  { value: "none", label: "None" },
  { value: "chime", label: "Chime" },
  { value: "ping", label: "Ping" },
  { value: "alert", label: "Alert" },
];

export function NotificationsSection(): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const [extras, setExtra] = useSectionPrefs<NotificationExtraPrefs>(
    "settings.notifications",
    DEFAULT_NOTIFICATION_EXTRAS,
  );
  const [core, setCore] = useState<{ enabled: boolean; sound: boolean; badges: boolean }>(() => {
    try {
      const res = bridge.callSync<{ enabled?: boolean; sound?: boolean; badges?: boolean }>(
        "notifications.get",
      );
      return {
        enabled: res?.enabled ?? true,
        sound: res?.sound ?? false,
        badges: res?.badges ?? true,
      };
    } catch {
      return { enabled: true, sound: false, badges: true };
    }
  });

  const updateCore = (patch: Partial<{ enabled: boolean; sound: boolean; badges: boolean }>) => {
    const next = { ...core, ...patch };
    setCore(next);
    bridge.invoke("notifications.set", patch);
  };

  return (
    <div className="zr-settings-page" data-section="notifications">
      <SettingsPageHeader title={t("settings.notifications.title")} />

      <SettingsSectionBlock title={t("settings.notifications.desktop_section")}>
        <SettingsRow
          id="notifications_desktop"
          label={t("settings.notifications.desktop.label")}
          description={t("settings.notifications.desktop.description")}
          control={
            <Switch
              ariaLabel={t("settings.notifications.desktop.label")}
              checked={core.enabled}
              onChange={(checked) => updateCore({ enabled: checked })}
            />
          }
        />
        <SettingsRow
          id="notifications_agent_updates"
          label={t("settings.notifications.agent_updates.label")}
          description={t("settings.notifications.agent_updates.description")}
          control={
            <Switch
              ariaLabel={t("settings.notifications.agent_updates.label")}
              checked={extras.agent_updates}
              onChange={(checked) => setExtra("agent_updates", checked)}
            />
          }
        />
        <SettingsRow
          id="notifications_background_only"
          label={t("settings.notifications.background_only.label")}
          description={t("settings.notifications.background_only.description")}
          control={
            <Switch
              ariaLabel={t("settings.notifications.background_only.label")}
              checked={extras.background_only}
              onChange={(checked) => setExtra("background_only", checked)}
            />
          }
        />
        <SettingsRow
          id="notifications_badges"
          label="Dock and tab badges"
          description="Show unread counts on sessions awaiting input."
          control={
            <Switch
              ariaLabel="Dock and tab badges"
              checked={core.badges}
              onChange={(checked) => updateCore({ badges: checked })}
            />
          }
        />
      </SettingsSectionBlock>

      <SettingsSectionBlock title={t("settings.notifications.sounds_section")}>
        <SettingsRow
          id="notifications_sounds"
          label={t("settings.notifications.sounds.label")}
          control={
            <Switch
              ariaLabel={t("settings.notifications.sounds.label")}
              checked={core.sound}
              onChange={(checked) => updateCore({ sound: checked })}
            />
          }
        />
        <SettingsRow
          id="sound_done"
          label={t("settings.notifications.sound_done.label")}
          control={
            <div className="zr-settings-control-w">
              <Select
                ariaLabel={t("settings.notifications.sound_done.name")}
                disabled={!core.sound}
                value={extras.sound_done}
                onChange={(val) => setExtra("sound_done", val)}
                options={SOUND_OPTIONS}
              />
            </div>
          }
        />
        <SettingsRow
          id="sound_request"
          label={t("settings.notifications.sound_request.label")}
          control={
            <div className="zr-settings-control-w">
              <Select
                ariaLabel={t("settings.notifications.sound_request.name")}
                disabled={!core.sound}
                value={extras.sound_request}
                onChange={(val) => setExtra("sound_request", val)}
                options={SOUND_OPTIONS}
              />
            </div>
          }
        />
        <SettingsRow
          id="sound_attention"
          label={t("settings.notifications.sound_attention.label")}
          control={
            <div className="zr-settings-control-w">
              <Select
                ariaLabel={t("settings.notifications.sound_attention.name")}
                disabled={!core.sound}
                value={extras.sound_attention}
                onChange={(val) => setExtra("sound_attention", val)}
                options={SOUND_OPTIONS}
              />
            </div>
          }
        />
      </SettingsSectionBlock>
    </div>
  );
}

/* ---------- Files ---------- */

interface FilesPrefs extends Record<string, unknown> {
  autosave: boolean;
  autosave_delay: string;
  word_wrap: boolean;
  show_all: boolean;
}

const DEFAULT_FILES_PREFS: FilesPrefs = {
  autosave: true,
  autosave_delay: "500",
  word_wrap: false,
  show_all: false,
};

export function FilesSection(): React.JSX.Element {
  const t = useT();
  const isMac = detectIsMac();
  const [prefs, setPref] = useSectionPrefs<FilesPrefs>("settings.files", DEFAULT_FILES_PREFS);

  return (
    <div className="zr-settings-page" data-section="files">
      <SettingsPageHeader
        title={t("settings.files.title")}
        description={t("settings.files.description")}
      />

      <SettingsSectionBlock title={t("settings.files.editor")}>
        <SettingsRow
          id="files_autosave"
          label={t("settings.files.autosave.label")}
          description={t("settings.files.autosave.description")}
          control={
            <Switch
              ariaLabel={t("settings.files.autosave.label")}
              checked={prefs.autosave}
              onChange={(checked) => setPref("autosave", checked)}
            />
          }
        />
        <SettingsRow
          id="files_autosave_delay"
          label={t("settings.files.autosave_delay.label")}
          description={t("settings.files.autosave_delay.description")}
          control={
            <div className="zr-settings-control-w">
              <Select
                ariaLabel={t("settings.files.autosave_delay.label")}
                disabled={!prefs.autosave}
                value={prefs.autosave_delay}
                onChange={(value) => setPref("autosave_delay", value)}
                options={[
                  { value: "250", label: t("settings.prefs.milliseconds", { n: 250 }) },
                  { value: "500", label: t("settings.prefs.milliseconds", { n: 500 }) },
                  { value: "1000", label: t("settings.prefs.seconds", { n: 1 }) },
                  { value: "2000", label: t("settings.prefs.seconds", { n: 2 }) },
                ]}
              />
            </div>
          }
        />
        <SettingsRow
          id="files_word_wrap"
          label={t("settings.files.word_wrap.label")}
          description={t("settings.files.word_wrap.description", {
            key: isMac ? "⌥Z" : "Alt+Z",
          })}
          control={
            <Switch
              ariaLabel={t("settings.files.word_wrap.label")}
              checked={prefs.word_wrap}
              onChange={(checked) => setPref("word_wrap", checked)}
            />
          }
        />
      </SettingsSectionBlock>

      <SettingsSectionBlock title={t("settings.files.tree")}>
        <SettingsRow
          id="files_show_all"
          label={t("settings.files.show_all.label")}
          description={t("settings.files.show_all.description")}
          control={
            <Switch
              ariaLabel={t("settings.files.show_all.label")}
              checked={prefs.show_all}
              onChange={(checked) => setPref("show_all", checked)}
            />
          }
        />
      </SettingsSectionBlock>
    </div>
  );
}

/* ---------- Shortcuts ---------- */

interface ShortcutRowDef {
  id: string;
  label: string;
  mac: string;
  other: string;
}

const SHORTCUT_DEFS: ReadonlyArray<ShortcutRowDef> = [
  { id: "new_chat", label: "New chat", mac: "⌘N", other: "Ctrl+N" },
  { id: "command_palette", label: "Command palette", mac: "⌘K", other: "Ctrl+K" },
  { id: "settings", label: "Open settings", mac: "⌘,", other: "Ctrl+," },
  { id: "toggle_sidebar", label: "Toggle sidebar", mac: "⌘B", other: "Ctrl+B" },
  { id: "toggle_panel", label: "Toggle right panel", mac: "⌘\\", other: "Ctrl+\\" },
  { id: "stop_agent", label: "Stop active agent", mac: "Esc", other: "Esc" },
];

export function ShortcutsSection(): React.JSX.Element {
  const t = useT();
  const isMac = detectIsMac();
  const { navigateToSection } = useSettingsNav();
  const [restored, setRestored] = useState(false);

  const handleRestore = () => {
    setRestored(true);
  };

  return (
    <div className="zr-settings-page" data-section="shortcuts">
      <SettingsPageHeader
        title={t("settings.shortcuts.title")}
        description={t("settings.shortcuts.description")}
        actions={
          <Button variant="secondary" size="sm" onClick={handleRestore}>
            {t("settings.shortcuts.restore")}
          </Button>
        }
      />

      {restored ? (
        <SettingsNote tone="success">All shortcuts are set to defaults.</SettingsNote>
      ) : null}

      <SettingsSectionBlock title={t("settings.shortcuts.title")}>
        {SHORTCUT_DEFS.map((item) => (
          <SettingsRow
            key={item.id}
            id={item.id}
            label={item.label}
            control={<kbd className="zr-kbd">{isMac ? item.mac : item.other}</kbd>}
          />
        ))}
      </SettingsSectionBlock>

      <SettingsSectionBlock title={t("settings.shortcuts.appshot.section")}>
        <SettingsRow
          id="appshot_shortcut"
          label={t("settings.shortcuts.appshot.label")}
          description={t("settings.shortcuts.appshot.description")}
          control={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => navigateToSection("appshots")}
            >
              {t("settings.shortcuts.appshot.change")}
            </Button>
          }
        />
      </SettingsSectionBlock>
    </div>
  );
}

/* ---------- Voice ---------- */

interface VoicePrefs extends Record<string, unknown> {
  dictation: boolean;
  microphone: string;
  clean_hesitations: boolean;
  keep_ready: string;
}

const DEFAULT_VOICE_PREFS: VoicePrefs = {
  dictation: false,
  microphone: "system",
  clean_hesitations: true,
  keep_ready: "m5",
};

export function VoiceSection(): React.JSX.Element {
  const t = useT();
  const [prefs, setPref] = useSectionPrefs<VoicePrefs>("settings.voice", DEFAULT_VOICE_PREFS);

  return (
    <div className="zr-settings-page" data-section="voice">
      <SettingsPageHeader
        title={t("settings.voice.title")}
        description={t("settings.voice.description")}
      />

      <SettingsSectionBlock>
        <SettingsRow
          id="voice_dictation"
          label={t("settings.voice.dictation.label")}
          description={t("settings.voice.dictation.description")}
          control={
            <Switch
              ariaLabel={t("settings.voice.dictation.label")}
              checked={prefs.dictation}
              onChange={(checked) => setPref("dictation", checked)}
            />
          }
        />
        <SettingsRow
          id="voice_microphone"
          label={t("settings.voice.microphone")}
          control={
            <div className="zr-settings-control-w">
              <Select
                ariaLabel={t("settings.voice.microphone")}
                value={prefs.microphone}
                onChange={(val) => setPref("microphone", val)}
                options={[
                  { value: "system", label: t("settings.voice.system_default") },
                ]}
              />
            </div>
          }
        />
        <SettingsRow
          id="voice_clean"
          label={t("settings.voice.clean.label")}
          description={t("settings.voice.clean.description")}
          control={
            <Switch
              ariaLabel={t("settings.voice.clean.label")}
              checked={prefs.clean_hesitations}
              onChange={(checked) => setPref("clean_hesitations", checked)}
            />
          }
        />
        <SettingsRow
          id="voice_keep"
          label={t("settings.voice.keep.label")}
          control={
            <div className="zr-settings-control-w">
              <Select
                ariaLabel={t("settings.voice.keep.label")}
                value={prefs.keep_ready}
                onChange={(val) => setPref("keep_ready", val)}
                options={[
                  { value: "instant", label: t("settings.voice.keep.instant") },
                  { value: "s15", label: t("settings.voice.keep.s15") },
                  { value: "m1", label: t("settings.voice.keep.m1") },
                  { value: "m5", label: t("settings.voice.keep.m5") },
                  { value: "m15", label: t("settings.voice.keep.m15") },
                  { value: "h1", label: t("settings.voice.keep.h1") },
                  { value: "always", label: t("settings.voice.keep.always") },
                ]}
              />
            </div>
          }
        />
      </SettingsSectionBlock>

      <SettingsSectionBlock title={t("settings.voice.model.title")}>
        <SettingsRow
          id="voice_models"
          label="On-device speech models"
          description="Local model downloads are not bundled in this browser preview."
          control={<Badge tone="neutral">Offline preview</Badge>}
        />
      </SettingsSectionBlock>
    </div>
  );
}

/* ---------- Prefs ---------- */

interface WorkspacePrefs extends Record<string, unknown> {
  open_links: "tab" | "external";
  thread_naming: "session_agent" | "model";
  default_browser: string;
}

const DEFAULT_WORKSPACE_PREFS: WorkspacePrefs = {
  open_links: "tab",
  thread_naming: "session_agent",
  default_browser: "default",
};

export function PrefsSection(): React.JSX.Element {
  const t = useT();
  const { navigateToSection } = useSettingsNav();
  const [prefs, setPref] = useSectionPrefs<WorkspacePrefs>(
    "settings.prefs",
    DEFAULT_WORKSPACE_PREFS,
  );

  return (
    <div className="zr-settings-page" data-section="prefs">
      <SettingsPageHeader
        title="Preferences"
        description="Defaults for links, thread naming, and workspace behavior."
      />

      <SettingsSectionBlock title="Links & naming">
        <SettingsRow
          id="open_links"
          label={t("settings.general.open_links.label")}
          description={
            prefs.open_links === "tab"
              ? t("settings.general.links_in.tab")
              : t("settings.general.links_in.external")
          }
          control={
            <div className="zr-settings-control-w">
              <Select<"tab" | "external">
                ariaLabel={t("settings.general.open_links.label")}
                value={prefs.open_links}
                onChange={(val) => setPref("open_links", val)}
                options={[
                  { value: "tab", label: "In-app tab" },
                  { value: "external", label: t("settings.prefs.default_browser") },
                ]}
              />
            </div>
          }
        />

        <SettingsRow
          id="thread_naming"
          label={t("settings.general.thread_naming.label")}
          description={
            prefs.thread_naming === "session_agent"
              ? t("settings.general.thread_naming.auto")
              : t("settings.general.thread_naming.model")
          }
          control={
            <div className="zr-settings-control-w">
              <Select<"session_agent" | "model">
                ariaLabel={t("settings.general.thread_naming.label")}
                value={prefs.thread_naming}
                onChange={(val) => setPref("thread_naming", val)}
                options={[
                  {
                    value: "session_agent",
                    label: t("settings.general.thread_naming.session_agent"),
                  },
                  { value: "model", label: "Small model" },
                ]}
              />
            </div>
          }
        />
      </SettingsSectionBlock>

      <SettingsSectionBlock title="Quick links">
        <SettingsRow
          id="prefs_files_link"
          label={t("settings.files.title")}
          description={t("settings.files.description")}
          control={
            <Button variant="secondary" size="sm" onClick={() => navigateToSection("files")}>
              Open
            </Button>
          }
        />
        <SettingsRow
          id="prefs_appearance_link"
          label={t("settings.appearance.title")}
          description={t("settings.appearance.description")}
          control={
            <Button variant="secondary" size="sm" onClick={() => navigateToSection("appearance")}>
              Open
            </Button>
          }
        />
      </SettingsSectionBlock>
    </div>
  );
}

/* ---------- Engine ---------- */

const DEFAULT_ENGINE = { status: "ready", mode: "local" };
const DEFAULT_ABOUT = { version: "0.1.0", engineVersion: "0.1.0", channel: "stable" };

export function EngineSection(): React.JSX.Element {
  const bridge = useBridge();
  const engineState = useShared<{ status?: string; mode?: string }>(
    "engine.interface",
    DEFAULT_ENGINE,
  );
  const about = useShared<{ version?: string; engineVersion?: string }>("about", DEFAULT_ABOUT);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleRestart = async () => {
    try {
      const res = await bridge.call<{ status?: string }>("engine.restart");
      setStatusMessage(`Engine restarted (${res?.status ?? "ready"}).`);
    } catch {
      setStatusMessage("Couldn't restart the local engine.");
    }
  };

  return (
    <div className="zr-settings-page" data-section="engine">
      <SettingsPageHeader
        title="Engine"
        description="Local workspace bridge and runtime state on this device."
      />

      {statusMessage ? <SettingsNote tone="success">{statusMessage}</SettingsNote> : null}

      <SettingsSectionBlock title="Status">
        <SettingsRow
          id="engine_status"
          label="Runtime status"
          description="Persists local sessions, files, and settings under ok.kripton.bridge.v1."
          control={
            <Badge tone="success" dot>
              {engineState.status ?? "ready"}
            </Badge>
          }
        />
        <SettingsRow
          id="engine_mode"
          label="Mode"
          control={<span className="zr-settings-mono">{engineState.mode ?? "local"}</span>}
        />
        <SettingsRow
          id="engine_version"
          label="Engine version"
          control={<span className="zr-settings-mono">{about.engineVersion ?? "0.1.0"}</span>}
        />
        <SettingsRow
          id="engine_restart"
          label="Restart engine"
          description="Re-initializes the local provider without clearing saved data."
          control={
            <Button variant="secondary" size="sm" icon="restart" onClick={() => void handleRestart()}>
              Restart engine
            </Button>
          }
        />
      </SettingsSectionBlock>
    </div>
  );
}

/* ---------- About ---------- */

interface AboutPrefs extends Record<string, unknown> {
  beta_updates: boolean;
}

const DEFAULT_ABOUT_PREFS: AboutPrefs = {
  beta_updates: false,
};

export function AboutSection(): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const { brandMode } = useSettingsNav();
  const brand = getBrand(brandMode);
  const about = useShared<{ version?: string; engineVersion?: string }>("about", DEFAULT_ABOUT);
  const [aboutPrefs, setAboutPref] = useSectionPrefs<AboutPrefs>(
    "settings.about",
    DEFAULT_ABOUT_PREFS,
  );
  const [notice, setNotice] = useState<{
    tone: "neutral" | "success" | "warning" | "danger";
    text: string;
  } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const versionText = `${brand.appName} ${about.version ?? brand.version} (engine ${about.engineVersion ?? "0.1.0"})`;

  const handleCheckUpdates = async () => {
    try {
      const res = await bridge.call<{ upToDate?: boolean; version?: string }>("about.check");
      setNotice({
        tone: "success",
        text: res?.upToDate
          ? `${brand.appName} is up to date (${res.version ?? brand.version}).`
          : "Update check completed.",
      });
    } catch {
      setNotice({ tone: "warning", text: "Couldn't check for updates." });
    }
  };

  const handleCopyVersion = async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(versionText);
      }
      setNotice({ tone: "success", text: t("settings.about.version_info.copied") });
    } catch {
      setNotice({ tone: "neutral", text: versionText });
    }
  };

  const handleResetOnboarding = () => {
    bridge.setShared("window.onboarding", "onboarding");
    bridge.invoke("app.onboard");
    setNotice({
      tone: "success",
      text: "Onboarding has been reset. It will open next time onboarding is checked or on reload.",
    });
  };

  const handleSeedDemo = () => {
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(BRIDGE_STORAGE_KEY, JSON.stringify(createSeedBridgeState()));
        setNotice({
          tone: "success",
          text: "Demo workspace written to local storage. Reloading…",
        });
        window.location.reload();
      } catch {
        setNotice({
          tone: "danger",
          text: "Couldn't write demo workspace to local storage.",
        });
      }
    }
  };

  const handleClearLocalData = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    setConfirmClear(false);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(BRIDGE_STORAGE_KEY);
        setNotice({ tone: "warning", text: "Local data cleared. Reloading…" });
        window.location.reload();
      } catch {
        setNotice({
          tone: "danger",
          text: "Couldn't clear local storage.",
        });
      }
    }
  };

  return (
    <div className="zr-settings-page" data-section="about">
      <SettingsPageHeader
        title={t("settings.about.title")}
        description={t("settings.about.description")}
      />

      {notice ? <SettingsNote tone={notice.tone}>{notice.text}</SettingsNote> : null}

      <SettingsSectionBlock>
        <div className="zr-about-hero">
          <div className="zr-about-hero__mark">
            <Icon name="kripton-logo" size={26} />
          </div>
          <div className="zr-about-hero__copy">
            <div className="zr-about-hero__name">{brand.appName}</div>
            <div className="zr-about-hero__tagline">{brand.tagline}</div>
            <div className="zr-about-hero__meta">
              {`v${about.version ?? brand.version} · engine ${about.engineVersion ?? "0.1.0"} · ${brand.copyright}`}
            </div>
          </div>
        </div>
      </SettingsSectionBlock>

      <SettingsSectionBlock title={t("settings.about.updates_section")}>
        <SettingsRow
          id="about_updates"
          label={t("settings.about.updates.label")}
          description={t("settings.about.updates_description")}
          control={
            <Button variant="secondary" size="sm" onClick={() => void handleCheckUpdates()}>
              {t("settings.about.state.check")}
            </Button>
          }
        />
        <SettingsRow
          id="about_beta"
          label={t("settings.about.beta.label")}
          description={
            aboutPrefs.beta_updates
              ? t("settings.about.beta.on")
              : t("settings.about.beta.off_any")
          }
          control={
            <Switch
              ariaLabel={t("settings.about.beta.label")}
              checked={aboutPrefs.beta_updates}
              onChange={(checked) => setAboutPref("beta_updates", checked)}
            />
          }
        />
        <SettingsRow
          id="about_copy_version"
          label={t("settings.about.version_info.label")}
          description={t("settings.about.version_info.description")}
          control={
            <Button variant="secondary" size="sm" icon="copy" onClick={() => void handleCopyVersion()}>
              {t("settings.about.copy_version.label")}
            </Button>
          }
        />
      </SettingsSectionBlock>

      <SettingsSectionBlock
        title="Local workspace"
        description="Manage onboarding and locally persisted workspace data (ok.kripton.bridge.v1)."
      >
        <SettingsRow
          id="about_reset_onboarding"
          label="Reset onboarding"
          description="Show the 4-step welcome flow again."
          control={
            <Button variant="secondary" size="sm" onClick={handleResetOnboarding}>
              Reset onboarding
            </Button>
          }
        />
        <SettingsRow
          id="about_seed_demo"
          label="Seed demo workspace"
          description="Populate sample projects, sessions, diffs, and pull requests."
          control={
            <Button variant="secondary" size="sm" onClick={handleSeedDemo}>
              Seed demo workspace
            </Button>
          }
        />
        <SettingsRow
          id="about_clear_data"
          label="Clear local data"
          description="Remove all locally saved sessions, settings, and workspace files."
          control={
            confirmClear ? (
              <div className="zr-settings-confirm-group">
                <Button variant="ghost" size="sm" onClick={() => setConfirmClear(false)}>
                  Cancel
                </Button>
                <Button variant="destructive" size="sm" onClick={handleClearLocalData}>
                  Confirm clear
                </Button>
              </div>
            ) : (
              <Button variant="destructive" size="sm" onClick={handleClearLocalData}>
                Clear local data
              </Button>
            )
          }
        />
      </SettingsSectionBlock>
    </div>
  );
}
