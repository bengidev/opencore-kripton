// GENERATED FILE — DO NOT EDIT. Run `pnpm tokens` to regenerate.

export type ThemeMode = "system" | "light" | "dark";
export type WindowMode = "frosted" | "opaque";
export type AccentId = string;

export const ACCENT_PRESETS: ReadonlyArray<{
  id: AccentId;
  label: string;
  dark: string;
  light: string;
}> = [
  {
    "id": "default",
    "label": "Default",
    "dark": "#9277b0",
    "light": "#7a55c4"
  },
  {
    "id": "kripton",
    "label": "Kripton",
    "dark": "#ad98fe",
    "light": "#7c5fd0"
  },
  {
    "id": "orange",
    "label": "Orange",
    "dark": "#f4925e",
    "light": "#c25a14"
  },
  {
    "id": "amber",
    "label": "Amber",
    "dark": "#e9a64b",
    "light": "#b47501"
  },
  {
    "id": "green",
    "label": "Green",
    "dark": "#73c580",
    "light": "#329248"
  },
  {
    "id": "cyan",
    "label": "Cyan",
    "dark": "#51bfce",
    "light": "#058a98"
  },
  {
    "id": "blue",
    "label": "Blue",
    "dark": "#74acfe",
    "light": "#3375d4"
  },
  {
    "id": "pink",
    "label": "Pink",
    "dark": "#ec83b7",
    "light": "#b84984"
  }
] as const;

export const FIT_POLICY_CONSTANTS: {
  sidebarMin: number;
  sidebarDefault: number;
  sidebarMax: number;
  filesMin: number;
  filesDefault: number;
  filesMax: number;
  rightPaneMin: number;
  rightPaneDefault: number;
  chatPanelMin: number;
  paneMin: number;
  pageEdges: number;
  titlebarHeight: number;
  titlebarToggleInset: number;
  titlebarFullscreenInset: number;
} = {
  sidebarMin: 242,
  sidebarDefault: 272,
  sidebarMax: 400,
  filesMin: 220,
  filesDefault: 286,
  filesMax: 440,
  rightPaneMin: 360,
  rightPaneDefault: 520,
  chatPanelMin: 300,
  paneMin: 288,
  pageEdges: 18,
  titlebarHeight: 38,
  titlebarToggleInset: 88,
  titlebarFullscreenInset: 12,
};

export const MOTION_CONSTANTS: Record<string, number | string> = {
  "motion.bounce.duration_ms": 220,
  "motion.bounce.ease": "cubic-bezier(.3333,0,.6667,1)",
  "motion.bounce.nudge": 5,
  "motion.bounce.out_fraction": 0.32,
  "motion.composer.dock.damping": 54,
  "motion.composer.dock.stiffness": 730,
  "motion.composer.glide.duration_ms": 260,
  "motion.composer.glide.ease": "cubic-bezier(0.215, 0.61, 0.355, 1)",
  "motion.composer.glide.snap_epsilon": 0.5,
  "motion.composer.hold.duration_ms": 260,
  "motion.composer.hold.ease": "cubic-bezier(0.215, 0.61, 0.355, 1)",
  "motion.composer_metrics.publish_defer_ms": 0,
  "motion.content.fade_ease": "cubic-bezier(.25,.1,.25,1)",
  "motion.content.fade_floor": 0.3,
  "motion.content.fade_ms": 150,
  "motion.content.sweep": 0.01,
  "motion.content.x_ease": "linear",
  "motion.content.x_ms": 280,
  "motion.core.base_ms": 180,
  "motion.core.ease": "cubic-bezier(.25,.1,.25,1)",
  "motion.core.fade_ms": 120,
  "motion.core.longest_ms": 240,
  "motion.core.sidebar_distance": 256,
  "motion.duration.fast": 120,
  "motion.duration.normal": 200,
  "motion.duration.slow": 320,
  "motion.ease.enter": "cubic-bezier(0, 0, 0, 1)",
  "motion.ease.exit": "cubic-bezier(0.3, 0, 1, 1)",
  "motion.ease.standard": "cubic-bezier(0.2, 0, 0, 1)",
  "motion.hover.duration_ms": 150,
  "motion.hover.ease": "cubic-bezier(.4,0,.2,1)",
  "motion.panel.duration_ms": 280,
  "motion.panel.ease": "cubic-bezier(.22, 1, .36, 1)",
  "motion.sidebar.duration_ms": 180,
  "motion.sidebar.ease": "cubic-bezier(.25,.1,.25,1)",
  "motion.snappy.close_ms": 200,
  "motion.snappy.ease": "cubic-bezier(0.25, 1, 0.5, 1)",
  "motion.snappy.open_ms": 250,
  "motion.snappy.zoom_ms": 200,
  "motion.tabs.edge": 32,
  "motion.tabs.edge_speed": 700,
  "motion.tabs.lift": 1.03,
  "motion.tabs.lift_duration_ms": 120,
  "motion.tabs.lift_ease": "cubic-bezier(0.215, 0.61, 0.355, 1)",
  "motion.tabs.slide_spring.damping": 49,
  "motion.tabs.slide_spring.stiffness": 600,
  "motion.tabs.spring.damping": 34,
  "motion.tabs.spring.stiffness": 420,
  "motion.titlebar.actions_island.height.duration_ms": 260,
  "motion.titlebar.actions_island.height.ease": "cubic-bezier(0.215, 0.61, 0.355, 1)",
  "motion.titlebar.actions_island.opacity.duration_ms": 220,
  "motion.titlebar.actions_island.opacity.ease": "cubic-bezier(0.215, 0.61, 0.355, 1)",
  "motion.titlebar.actions_island.top.duration_ms": 260,
  "motion.titlebar.actions_island.top.ease": "cubic-bezier(0.215, 0.61, 0.355, 1)",
  "motion.titlebar.follow.held_retry_delay_ms": 50,
  "motion.titlebar.full_screen_slide.duration_ms": 200,
  "motion.titlebar.full_screen_slide.ease": "cubic-bezier(0, 0, 0.58, 1)",
  "motion.titlebar.island.opacity.duration_ms": 220,
  "motion.titlebar.island.opacity.ease": "cubic-bezier(0.215, 0.61, 0.355, 1)"
};
