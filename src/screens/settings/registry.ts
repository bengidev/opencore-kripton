import type React from "react";
import {
  BillingSection,
  CloudSection,
  ProfileSection,
} from "./sections/AccountCloudSections";
import { AppearanceSection } from "./sections/AppearanceSection";
import {
  AboutSection,
  EngineSection,
  FilesSection,
  NotificationsSection,
  PrefsSection,
  ShortcutsSection,
  VoiceSection,
} from "./sections/CorePrefsSections";
import { GeneralSection } from "./sections/GeneralSection";
import { McpSection } from "./sections/McpSection";
import { ProvidersSection } from "./sections/ProvidersSection";
import { WallpaperSection } from "./sections/WallpaperSection";
import {
  ActivitySection,
  AppshotsSection,
  ArchivedSection,
  BrowserHistorySection,
  BrowserSection,
  DevicesSection,
  MembersSection,
  ProjectsSection,
  SearchSection,
  ShellSection,
  StoreSection,
} from "./sections/WorkspaceCrudSections";
import {
  SETTINGS_GROUPS,
  SETTINGS_SECTION_META,
  filterSettingsSections,
  resolveSectionTerms,
  resolveSectionTitle,
  type SettingsGroupId,
  type SettingsGroupMeta,
  type SettingsSectionMeta,
} from "./settingsFilter";

export {
  SETTINGS_GROUPS,
  SETTINGS_SECTION_META,
  filterSettingsSections,
  resolveSectionTerms,
  resolveSectionTitle,
  type SettingsGroupId,
  type SettingsGroupMeta,
  type SettingsSectionMeta,
};

export interface SettingsSectionDef {
  id: string;
  group: string;
  icon: string;
  titleKey: string;
  termsKey?: string;
  fallbackTitle?: string;
  fallbackTerms?: string;
  Component: React.ComponentType;
}

const SECTION_COMPONENTS: Record<string, React.ComponentType> = {
  general: GeneralSection,
  prefs: PrefsSection,
  search: SearchSection,
  notifications: NotificationsSection,
  shortcuts: ShortcutsSection,
  voice: VoiceSection,
  appearance: AppearanceSection,
  wallpaper: WallpaperSection,
  files: FilesSection,
  projects: ProjectsSection,
  shell: ShellSection,
  appshots: AppshotsSection,
  browser: BrowserSection,
  browser_history: BrowserHistorySection,
  activity: ActivitySection,
  archived: ArchivedSection,
  providers: ProvidersSection,
  mcp: McpSection,
  devices: DevicesSection,
  profile: ProfileSection,
  members: MembersSection,
  cloud: CloudSection,
  billing: BillingSection,
  engine: EngineSection,
  store: StoreSection,
  about: AboutSection,
};

export const SETTINGS_SECTIONS: ReadonlyArray<SettingsSectionDef> = SETTINGS_SECTION_META.map(
  (meta) => ({
    ...meta,
    Component: SECTION_COMPONENTS[meta.id] ?? GeneralSection,
  }),
);

export function getSettingsSection(id: string): SettingsSectionDef {
  return (
    SETTINGS_SECTIONS.find((section) => section.id === id) ?? SETTINGS_SECTIONS[0]
  );
}
