import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import "@fontsource/geist/400.css";
import "@fontsource/geist/500.css";
import "@fontsource/geist/600.css";
import "@fontsource/geist/700.css";
import "@fontsource/geist-mono/400.css";
import "@fontsource/geist-mono/500.css";
import "@fontsource/geist-mono/600.css";
import "./generated/tokens.css";
import {
  ACCENT_PRESETS,
  FIT_POLICY_CONSTANTS,
  MOTION_CONSTANTS,
  type AccentId,
  type ThemeMode,
  type WindowMode,
} from "./generated/tokens";
import {
  TEXTURE_PRESETS,
  getTexturePreset,
  isTextureId,
  resolveTextureId,
  type TextureId,
  type TexturePreset,
} from "./textures";

export {
  ACCENT_PRESETS,
  FIT_POLICY_CONSTANTS,
  MOTION_CONSTANTS,
  TEXTURE_PRESETS,
  getTexturePreset,
  isTextureId,
  resolveTextureId,
  type AccentId,
  type TextureId,
  type TexturePreset,
  type ThemeMode,
  type WindowMode,
};

export interface ThemeContextValue {
  resolvedTheme: "dark" | "light";
  mode: ThemeMode;
  windowMode: WindowMode;
  accent: AccentId;
  reducedMotion: boolean;
  systemReducedMotion: boolean;
  accented: boolean;
  dither: boolean;
  texture: TextureId;
}

const ThemeContext = createContext<ThemeContextValue>({
  resolvedTheme: "dark",
  mode: "system",
  windowMode: "frosted",
  accent: "default",
  reducedMotion: false,
  systemReducedMotion: false,
  accented: false,
  dither: false,
  texture: "clean",
});

function getMediaMatches(query: string, fallback: boolean): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return fallback;
  }
  return window.matchMedia(query).matches;
}

function subscribeMedia(query: string, onChange: (matches: boolean) => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mql = window.matchMedia(query);
  const handler = (event: MediaQueryListEvent) => onChange(event.matches);
  mql.addEventListener("change", handler);
  return () => mql.removeEventListener("change", handler);
}

export interface ThemeProviderProps {
  children: React.ReactNode;
  mode?: ThemeMode;
  windowMode?: WindowMode;
  accent?: AccentId;
  customCssVars?: Record<string, string>;
  forceReducedMotion?: boolean;
  accented?: boolean;
  dither?: boolean;
  texture?: TextureId;
}

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

export function ThemeProvider({
  children,
  mode = "system",
  windowMode = "frosted",
  accent = "default",
  customCssVars,
  forceReducedMotion = false,
  accented = false,
  dither = false,
  texture,
}: ThemeProviderProps): React.JSX.Element {
  const [prefersDark, setPrefersDark] = useState<boolean>(() =>
    getMediaMatches("(prefers-color-scheme: dark)", true),
  );
  const [systemReducedMotion, setSystemReducedMotion] = useState<boolean>(() =>
    getMediaMatches("(prefers-reduced-motion: reduce)", false),
  );
  const appliedCustomKeysRef = useRef<string[]>([]);

  useEffect(() => {
    const unsubDark = subscribeMedia("(prefers-color-scheme: dark)", setPrefersDark);
    const unsubMotion = subscribeMedia(
      "(prefers-reduced-motion: reduce)",
      setSystemReducedMotion,
    );
    return () => {
      unsubDark();
      unsubMotion();
    };
  }, []);

  const reducedMotion = systemReducedMotion || Boolean(forceReducedMotion);
  const resolvedTheme: "dark" | "light" =
    mode === "system" ? (prefersDark ? "dark" : "light") : mode;
  const resolvedTexture: TextureId = resolveTextureId(texture, dither);
  const resolvedDither = resolvedTexture === "dither";

  useIsomorphicLayoutEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.dataset.theme = resolvedTheme;
    root.dataset.window = windowMode;
    root.dataset.accent = accent;
    if (reducedMotion) {
      root.dataset.reducedMotion = "true";
    } else {
      delete root.dataset.reducedMotion;
    }
    if (accented) {
      root.dataset.accented = "true";
    } else {
      delete root.dataset.accented;
    }
    if (resolvedTexture !== "clean") {
      root.dataset.texture = resolvedTexture;
    } else {
      delete root.dataset.texture;
    }
    if (resolvedDither) {
      root.dataset.dither = "true";
    } else {
      delete root.dataset.dither;
    }
  }, [resolvedTheme, windowMode, accent, reducedMotion, accented, resolvedTexture, resolvedDither]);

  useIsomorphicLayoutEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;

    for (const prevKey of appliedCustomKeysRef.current) {
      root.style.removeProperty(prevKey);
    }

    const nextKeys: string[] = [];
    if (customCssVars) {
      for (const [rawKey, value] of Object.entries(customCssVars)) {
        const cssKey = rawKey.startsWith("--") ? rawKey : `--${rawKey}`;
        root.style.setProperty(cssKey, value);
        nextKeys.push(cssKey);
      }
    }
    appliedCustomKeysRef.current = nextKeys;

    return () => {
      for (const key of nextKeys) {
        root.style.removeProperty(key);
      }
    };
  }, [customCssVars]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      resolvedTheme,
      mode,
      windowMode,
      accent,
      reducedMotion,
      systemReducedMotion,
      accented,
      dither: resolvedDither,
      texture: resolvedTexture,
    }),
    [
      resolvedTheme,
      mode,
      windowMode,
      accent,
      reducedMotion,
      systemReducedMotion,
      accented,
      resolvedDither,
      resolvedTexture,
    ],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext);
}
