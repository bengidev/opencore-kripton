export type BrandMode = "kripton";

export const DEFAULT_BRAND_MODE: BrandMode = "kripton";

export interface BrandInfo {
  appName: string;
  shortName: string;
  tagline: string;
  repoUrl: string;
  copyright: string;
  version: string;
}

const BRAND_CONFIG: BrandInfo = {
  appName: "OpenCore Kripton",
  shortName: "Kripton",
  tagline: "Local-first AI coding workspace",
  repoUrl: "https://github.com/bengidev/opencore-kripton",
  copyright: "© 2026 OpenCore Kripton",
  version: "0.1.0",
};

export function getBrand(_mode: BrandMode = DEFAULT_BRAND_MODE): BrandInfo {
  return BRAND_CONFIG;
}
