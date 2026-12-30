import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button, Icon, Input, ScrollArea, cx } from "../../ds";
import { useI18n } from "../../i18n";
import { useTheme } from "../../theme/ThemeProvider";
import {
  SETTINGS_GROUPS,
  SETTINGS_SECTIONS,
  filterSettingsSections,
  getSettingsSection,
  resolveSectionTitle,
  type SettingsSectionDef,
} from "./registry";
import { SettingsNavContext } from "./settingsShared";
import "./settings.css";

export interface SettingsShellProps {
  initialSection?: string;
  onClose: () => void;
}

type SectionView = {
  section: SettingsSectionDef;
  direction?: "up" | "down";
};

export function SettingsShell({
  initialSection = "general",
  onClose,
}: SettingsShellProps): React.JSX.Element {
  const { brandMode, t } = useI18n();
  const { reducedMotion } = useTheme();
  const pointerClick = useRef(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const [{ section: activeSection, direction }, setView] = useState<SectionView>(() => ({
    section: getSettingsSection(initialSection),
  }));
  const [query, setQuery] = useState<string>("");

  useEffect(() => {
    const section = getSettingsSection(initialSection);
    setView((current) => (current.section === section ? current : { section }));
  }, [initialSection]);

  const filteredSections = useMemo(
    () => filterSettingsSections(SETTINGS_SECTIONS, query, t),
    [query, t],
  );

  const groupedSections = useMemo(() => {
    const byGroup = new Map<string, SettingsSectionDef[]>();
    for (const section of filteredSections) {
      const list = byGroup.get(section.group) ?? [];
      list.push(section);
      byGroup.set(section.group, list);
    }
    return SETTINGS_GROUPS.map((group) => ({
      ...group,
      sections: byGroup.get(group.id) ?? [],
    })).filter((group) => group.sections.length > 0);
  }, [filteredSections]);

  useLayoutEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = 0;
  }, [activeSection.id]);

  const ActiveComponent = activeSection.Component;

  const navValue = useMemo(
    () => ({
      activeSection: activeSection.id,
      navigateToSection: (nextId: string) => {
        const section = getSettingsSection(nextId);
        if (section === activeSection) return;
        if (!pointerClick.current || reducedMotion) {
          setView({ section });
          return;
        }
        // Use the full rail order even when search hides the previous section.
        const down = SETTINGS_SECTIONS.indexOf(section) > SETTINGS_SECTIONS.indexOf(activeSection);
        setView({ section, direction: down ? "down" : "up" });
      },
      onClose,
      brandMode,
    }),
    [activeSection, brandMode, onClose, reducedMotion],
  );

  const trimmedQuery = query.trim();

  return (
    <SettingsNavContext.Provider value={navValue}>
      <div
        className="zr-settings-shell"
        data-section={activeSection.id}
        onClickCapture={(event) => {
          pointerClick.current = event.detail > 0;
        }}
      >
        <aside className="zr-settings-nav" aria-label={t("settings.shell.heading")}>
          <div className="zr-settings-nav__top">
            <Button
              variant="ghost"
              size="sm"
              icon="arrow-left"
              className="zr-settings-nav__back"
              onClick={onClose}
            >
              {t("settings.shell.back")}
            </Button>
            <div className="zr-settings-nav__heading">{t("settings.shell.heading")}</div>
            <Input
              size="sm"
              icon="search"
              value={query}
              placeholder={t("settings.search.placeholder")}
              aria-label={t("settings.search.placeholder")}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape" && query) {
                  event.stopPropagation();
                  setQuery("");
                }
              }}
              trailing={
                query ? (
                  <button
                    type="button"
                    className="zr-settings-search-clear"
                    aria-label={t("common.clear")}
                    onClick={() => setQuery("")}
                  >
                    <Icon name="close" size={12} />
                  </button>
                ) : undefined
              }
            />
            {trimmedQuery ? (
              <div className="zr-settings-nav__count" role="status">
                {filteredSections.length > 0
                  ? `${filteredSections.length} · ${t("settings.search.results")}`
                  : t("settings.search.empty")}
              </div>
            ) : null}
          </div>

          <ScrollArea className="zr-settings-nav__scroll">
            <nav className="zr-settings-nav__groups">
              {groupedSections.length === 0 ? (
                <div className="zr-settings-nav__empty">{t("settings.search.empty")}</div>
              ) : (
                groupedSections.map((group) => (
                  <div key={group.id} className="zr-settings-nav__group">
                    <div className="zr-settings-nav__group-label">{group.label}</div>
                    {group.sections.map((section) => {
                      const isActive = section.id === activeSection.id;
                      const label = resolveSectionTitle(section, t);
                      return (
                        <button
                          key={section.id}
                          type="button"
                          data-section-nav={section.id}
                          aria-current={isActive ? "page" : undefined}
                          className={cx(
                            "zr-settings-nav__item",
                            isActive && "zr-settings-nav__item--active",
                          )}
                          onClick={() => navValue.navigateToSection(section.id)}
                        >
                          <Icon name={section.icon} size={15} className="zr-settings-nav__item-icon" />
                          <span className="zr-settings-nav__item-label">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </nav>
          </ScrollArea>
        </aside>

        <ScrollArea ref={contentRef} className="zr-settings-content">
          <div key={activeSection.id} className="zr-settings-content__inner" data-direction={direction}>
            <ActiveComponent />
          </div>
        </ScrollArea>
      </div>
    </SettingsNavContext.Provider>
  );
}
