import React from "react";
import { useBridge, useShared } from "../../../bridge/client";
import type { AccountState } from "../../../bridge/types";
import { SegmentedControl, Select, Switch } from "../../../ds";
import { useI18n, type LocaleCode } from "../../../i18n";
import { detectIsMac } from "../../../shell/shortcuts";
import {
  SettingsPageHeader,
  SettingsRow,
  SettingsSectionBlock,
  useSectionPrefs,
} from "../settingsShared";

interface GeneralPrefs extends Record<string, unknown> {
  send_with: "enter" | "mod_enter";
  escape_stops: boolean;
  close_panel: boolean;
  commit_credit: boolean;
  keep_running: boolean;
}

const DEFAULT_GENERAL_PREFS: GeneralPrefs = {
  send_with: "enter",
  escape_stops: true,
  close_panel: false,
  commit_credit: true,
  keep_running: false,
};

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

const DEFAULT_ERRORS = { reporting: false };

export function GeneralSection(): React.JSX.Element {
  const bridge = useBridge();
  const { locale: contextLocale, t } = useI18n();
  const isMac = detectIsMac();
  const modEnterLabel = isMac ? "⌘Enter" : "Ctrl+Enter";

  const [prefs, setPref] = useSectionPrefs<GeneralPrefs>("settings.general", DEFAULT_GENERAL_PREFS);
  const compactMode = useShared<boolean>("chat.compact", false);
  const hideEmails = useShared<boolean>("plugins.hide_emails", false);
  const account = useShared<AccountState>("account", DEFAULT_ACCOUNT);

  const [errorReporting, setErrorReporting] = React.useState<boolean>(() => {
    try {
      const res = bridge.callSync<{ reporting?: boolean }>("errors.get") ?? DEFAULT_ERRORS;
      return Boolean(res.reporting);
    } catch {
      return false;
    }
  });

  const activeLocale: LocaleCode = contextLocale;

  const handleLanguageChange = (nextLocale: LocaleCode) => {
    bridge.setShared("kripton.language", nextLocale);
    bridge.setShared("kripton.locale.en", nextLocale === "en");
  };

  const handleKeepChatsLocal = (enabled: boolean) => {
    bridge.invoke("account.keep_chats_local", { enabled });
  };

  const handleErrorReporting = (enabled: boolean) => {
    setErrorReporting(enabled);
    bridge.invoke("errors.set", { enabled });
  };

  return (
    <div className="zr-settings-page" data-section="general">
      <SettingsPageHeader title={t("settings.general.title")} />

      <SettingsSectionBlock>
        <SettingsRow
          id="language"
          label={t("settings.general.language.label")}
          description={t("settings.general.language.chosen")}
          control={
            <div className="zr-settings-control-w">
              <Select<LocaleCode>
                ariaLabel={t("settings.general.language.label")}
                value={activeLocale}
                onChange={handleLanguageChange}
                options={[
                  { value: "en", label: t("language.en") },
                  { value: "zh-Hans", label: t("language.zh_hans") },
                ]}
              />
            </div>
          }
        />

        <SettingsRow
          id="send_with"
          label={t("settings.general.send_with.label")}
          description={
            prefs.send_with === "enter"
              ? t("settings.general.send_with.enter")
              : t("settings.general.send_with.mod_enter")
          }
          control={
            <SegmentedControl<"enter" | "mod_enter">
              size="sm"
              ariaLabel={t("settings.general.send_with.label")}
              value={prefs.send_with}
              onChange={(next) => setPref("send_with", next)}
              options={[
                { value: "enter", label: t("settings.prefs.send_with.enter") },
                {
                  value: "mod_enter",
                  label: t("settings.prefs.send_with.mod_enter", { key: modEnterLabel }),
                },
              ]}
            />
          }
        />

        <SettingsRow
          id="compact_mode"
          label={t("settings.general.compact_mode.label")}
          description={t("settings.general.compact_mode.description")}
          control={
            <Switch
              ariaLabel={t("settings.general.compact_mode.label")}
              checked={compactMode}
              onChange={(checked) => bridge.setShared("chat.compact", checked)}
            />
          }
        />

        <SettingsRow
          id="escape_stops"
          label={t("settings.general.escape_stops.label")}
          description={t("settings.general.escape_stops.description")}
          control={
            <Switch
              ariaLabel={t("settings.general.escape_stops.label")}
              checked={prefs.escape_stops}
              onChange={(checked) => setPref("escape_stops", checked)}
            />
          }
        />

        <SettingsRow
          id="close_panel"
          label={t("settings.general.close_panel.label")}
          description={t("settings.general.close_panel.description")}
          control={
            <Switch
              ariaLabel={t("settings.general.close_panel.label")}
              checked={prefs.close_panel}
              onChange={(checked) => setPref("close_panel", checked)}
            />
          }
        />
      </SettingsSectionBlock>

      <SettingsSectionBlock title={t("settings.general.privacy")}>
        <SettingsRow
          id="hide_emails"
          label={t("settings.general.hide_emails.label")}
          description={t("settings.general.hide_emails.description")}
          control={
            <Switch
              ariaLabel={t("settings.general.hide_emails.label")}
              checked={hideEmails}
              onChange={(checked) => bridge.setShared("plugins.hide_emails", checked)}
            />
          }
        />

        <SettingsRow
          id="keep_chats_local"
          label={t("settings.general.keep_chats_local.label")}
          description={t("settings.general.keep_chats_local.description")}
          control={
            <Switch
              ariaLabel={t("settings.general.keep_chats_local.label")}
              checked={Boolean(account.keepChatsLocal)}
              onChange={handleKeepChatsLocal}
            />
          }
        />

        <SettingsRow
          id="error_reporting"
          label={t("settings.general.error_reporting.label")}
          description={t("settings.general.error_reporting.description")}
          control={
            <Switch
              ariaLabel={t("settings.general.error_reporting.label")}
              checked={errorReporting}
              onChange={handleErrorReporting}
            />
          }
        />
      </SettingsSectionBlock>

      <SettingsSectionBlock
        title={t("settings.general.git")}
        description={t("settings.general.git_description")}
      >
        <SettingsRow
          id="commit_credit"
          label={t("settings.general.commit_credit.label")}
          description={
            prefs.commit_credit
              ? t("settings.general.commit_credit.on")
              : "Agents' commits do not add a co-author trailer."
          }
          control={
            <Switch
              ariaLabel={t("settings.general.commit_credit.label")}
              checked={prefs.commit_credit}
              onChange={(checked) => setPref("commit_credit", checked)}
            />
          }
        />

        <SettingsRow
          id="keep_running"
          label={t("settings.general.keep_running.label")}
          description={
            prefs.keep_running
              ? t("settings.general.keep_running.on")
              : t("settings.general.keep_running.off")
          }
          control={
            <Switch
              ariaLabel={t("settings.general.keep_running.label")}
              checked={prefs.keep_running}
              onChange={(checked) => setPref("keep_running", checked)}
            />
          }
        />
      </SettingsSectionBlock>
    </div>
  );
}
