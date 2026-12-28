import React, { createContext, useContext, useMemo } from "react";
import { DEFAULT_BRAND_MODE, type BrandMode } from "../config/brand.ts";
import enMessages from "../../public/kripton-assets/locales/en.json";
import zhHansMessages from "../../public/kripton-assets/locales/zh-Hans.json";
import {
  applyBrandCopy,
  createTranslator,
  formatMessage,
  resolveLocaleKey,
  type LocaleCode,
  type LocaleDictionary,
  type LocaleParams,
  type TranslateFn,
} from "./core.ts";

export {
  applyBrandCopy,
  createTranslator,
  formatMessage,
  resolveLocaleKey,
  type LocaleCode,
  type LocaleDictionary,
  type LocaleParams,
  type TranslateFn,
};

const BUNDLED_DICTIONARIES: Record<LocaleCode, LocaleDictionary> = {
  en: enMessages as LocaleDictionary,
  "zh-Hans": zhHansMessages as LocaleDictionary,
};

export interface I18nContextValue {
  locale: LocaleCode;
  brandMode: BrandMode;
  t: TranslateFn;
}

const defaultTranslate: TranslateFn = createTranslator("en", BUNDLED_DICTIONARIES, DEFAULT_BRAND_MODE);

const I18nContext = createContext<I18nContextValue>({
  locale: "en",
  brandMode: DEFAULT_BRAND_MODE,
  t: defaultTranslate,
});

export interface I18nProviderProps {
  children: React.ReactNode;
  locale: LocaleCode;
  brandMode?: BrandMode;
}

export function I18nProvider({
  children,
  locale,
  brandMode = DEFAULT_BRAND_MODE,
}: I18nProviderProps): React.JSX.Element {
  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      brandMode,
      t: createTranslator(locale, BUNDLED_DICTIONARIES, brandMode),
    }),
    [locale, brandMode],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

export function useT(): TranslateFn {
  return useContext(I18nContext).t;
}
