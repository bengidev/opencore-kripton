export type ParallaxDepth = "off" | "subtle" | "normal" | "deep";

export type ConcreteSceneId =
  | "violet-dusk"
  | "aurora"
  | "blossom"
  | "lighthouse"
  | "canyon"
  | "lotus"
  | "icebergs"
  | "wheat"
  | "volcano"
  | "terraces"
  | "surf"
  | "saturnine"
  | "rooftops"
  | "station";

export type SceneId = "shuffle" | ConcreteSceneId;

export interface SceneLayer {
  readonly id: string;
  readonly file: string;
  readonly src: string;
}

export interface ParallaxScene {
  readonly id: ConcreteSceneId;
  readonly label: string;
  readonly layers: readonly SceneLayer[];
}

export const DEPTH_AMPLITUDES: Readonly<Record<ParallaxDepth, number>> = {
  off: 0,
  subtle: 10,
  normal: 22,
  deep: 38,
};

function makeLayers(sceneId: ConcreteSceneId, files: readonly string[]): readonly SceneLayer[] {
  return files.map((file) => ({
    id: file.replace(/\.webp$/, ""),
    file,
    src: `/kripton-assets/cards/${sceneId}/${file}`,
  }));
}

/** All 14 OpenCore Kripton member-card scenes with layers ordered back-to-front. */
export const PARALLAX_SCENES: readonly ParallaxScene[] = [
  {
    id: "violet-dusk",
    label: "Dusk",
    layers: makeLayers("violet-dusk", ["sky.webp", "far.webp", "near.webp"]),
  },
  {
    id: "aurora",
    label: "Aurora",
    layers: makeLayers("aurora", ["sky.webp", "far.webp", "near.webp"]),
  },
  {
    id: "blossom",
    label: "Blossom",
    layers: makeLayers("blossom", ["sky.webp", "far.webp", "near.webp", "detail.webp"]),
  },
  {
    id: "lighthouse",
    label: "Lighthouse",
    layers: makeLayers("lighthouse", ["sky.webp", "far.webp", "near.webp"]),
  },
  {
    id: "canyon",
    label: "Canyon",
    layers: makeLayers("canyon", ["back.webp", "mid.webp", "near.webp", "detail.webp"]),
  },
  {
    id: "lotus",
    label: "Lotus",
    layers: makeLayers("lotus", ["back.webp", "far.webp", "near.webp"]),
  },
  {
    id: "icebergs",
    label: "Icebergs",
    layers: makeLayers("icebergs", ["back.webp", "far.webp", "near.webp"]),
  },
  {
    id: "wheat",
    label: "Wheat",
    layers: makeLayers("wheat", ["back.webp", "far.webp", "near.webp"]),
  },
  {
    id: "volcano",
    label: "Volcano",
    layers: makeLayers("volcano", ["back.webp", "far.webp", "near.webp"]),
  },
  {
    id: "terraces",
    label: "Terraces",
    layers: makeLayers("terraces", ["back.webp", "far.webp", "near.webp"]),
  },
  {
    id: "surf",
    label: "Surf",
    layers: makeLayers("surf", ["back.webp", "far.webp", "near.webp"]),
  },
  {
    id: "saturnine",
    label: "Saturnine",
    layers: makeLayers("saturnine", ["back.webp", "far.webp", "near.webp", "detail.webp"]),
  },
  {
    id: "rooftops",
    label: "Rooftops",
    layers: makeLayers("rooftops", ["back.webp", "far.webp", "near.webp"]),
  },
  {
    id: "station",
    label: "Station",
    layers: makeLayers("station", ["back.webp", "far.webp", "near.webp"]),
  },
];

export const SCENE_IDS: readonly ConcreteSceneId[] = PARALLAX_SCENES.map((scene) => scene.id);

const SCENE_MAP: ReadonlyMap<ConcreteSceneId, ParallaxScene> = new Map(
  PARALLAX_SCENES.map((scene) => [scene.id, scene]),
);

/** Look up a concrete scene definition by ID, falling back to `violet-dusk`. */
export function getSceneById(id: ConcreteSceneId): ParallaxScene {
  return SCENE_MAP.get(id) ?? PARALLAX_SCENES[0];
}

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-1, Math.min(1, value));
}

function normalizeZero(value: number): number {
  return value === 0 ? 0 : value;
}

/**
 * Compute GPU translate3d pixel offset for a single parallax layer.
 * Pointer coordinates are clamped to `[-1, 1]`; foreground layers move
 * further than sky/back layers, and `off` or `reducedMotion` returns `{ x: 0, y: 0 }`.
 */
export function computeLayerOffset(
  pointerX: number,
  pointerY: number,
  layerIndex: number,
  layerCount: number,
  depth: ParallaxDepth,
  reducedMotion: boolean,
): { x: number; y: number } {
  const amplitude = DEPTH_AMPLITUDES[depth] ?? 0;
  if (reducedMotion || amplitude === 0 || layerCount <= 0 || layerIndex < 0) {
    return { x: 0, y: 0 };
  }

  const clampedX = clampUnit(pointerX);
  const clampedY = clampUnit(pointerY);
  const clampedIndex = Math.max(0, Math.min(layerCount - 1, layerIndex));
  const progress = layerCount > 1 ? clampedIndex / (layerCount - 1) : 1;
  // Back/sky layers retain 20% subtle drift while foreground reaches 100% amplitude.
  const layerWeight = 0.2 + 0.8 * progress;
  const shift = amplitude * layerWeight;

  return {
    x: normalizeZero(-clampedX * shift),
    y: normalizeZero(-clampedY * shift),
  };
}

/** Pick a concrete scene ID for `"shuffle"` mode, avoiding the current scene when possible. */
export function pickShuffleScene(
  current?: string,
  rng: () => number = Math.random,
): ConcreteSceneId {
  const candidates =
    current && SCENE_IDS.includes(current as ConcreteSceneId)
      ? SCENE_IDS.filter((id) => id !== current)
      : SCENE_IDS;
  const pool = candidates.length > 0 ? candidates : SCENE_IDS;
  const sample = rng();
  const clamped = Number.isFinite(sample) ? Math.max(0, Math.min(0.999999999999, sample)) : 0;
  const index = Math.floor(clamped * pool.length);
  return pool[index];
}
