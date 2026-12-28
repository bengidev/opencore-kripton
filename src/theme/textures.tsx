import React from "react";

export type TextureId =
  | "clean"
  | "grain"
  | "dither"
  | "halftone"
  | "smoke"
  | "ribbed-glass"
  | "silk"
  | "pixel"
  | "liquid-metal"
  | "thread";

export interface TexturePreset {
  readonly id: TextureId;
  readonly index: string;
  readonly label: string;
  readonly description: string;
  readonly labelKey?: string;
  readonly descriptionKey?: string;
  readonly tone: "dark" | "light";
}

export const TEXTURE_PRESETS: ReadonlyArray<TexturePreset> = [
  {
    id: "clean",
    index: "01",
    label: "Clean",
    description: "Smooth un-textured gradient and original artwork.",
    tone: "dark",
  },
  {
    id: "grain",
    index: "02",
    label: "Grain",
    description: "Fine stochastic analog film and risograph paper stipple.",
    tone: "light",
  },
  {
    id: "dither",
    index: "03",
    label: "Dither",
    description: "Rebuilds the artwork with a dithered color palette.",
    labelKey: "settings.appearance.effect.dither.label",
    descriptionKey: "settings.appearance.effect.dither.description",
    tone: "dark",
  },
  {
    id: "halftone",
    index: "04",
    label: "Halftone",
    description: "Angled circular screen-print dots scaled by tonal density.",
    labelKey: "settings.appearance.effect.halftone.label",
    descriptionKey: "settings.appearance.effect.halftone.description",
    tone: "light",
  },
  {
    id: "smoke",
    index: "05",
    label: "Smoke",
    description: "Soft billowing fractal cloud turbulence and hazy plumes.",
    tone: "dark",
  },
  {
    id: "ribbed-glass",
    index: "06",
    label: "Ribbed Glass",
    description: "Vertical fluted lenticular glass columns with bevel refraction.",
    tone: "light",
  },
  {
    id: "silk",
    index: "07",
    label: "Silk",
    description: "Glossy folded satin wave undulations with soft specular sheen.",
    tone: "dark",
  },
  {
    id: "pixel",
    index: "08",
    label: "Pixel",
    description: "Coarse square mosaic grid with crisp stair-stepped blocks.",
    tone: "light",
  },
  {
    id: "liquid-metal",
    index: "09",
    label: "Liquid Metal",
    description: "High-contrast warped chrome distortion and mirror specular folds.",
    tone: "dark",
  },
  {
    id: "thread",
    index: "10",
    label: "Thread",
    description: "Dense parallel wavy contour hatching with subtle engraved moiré.",
    tone: "light",
  },
];

const TEXTURE_ID_SET: ReadonlySet<string> = new Set<TextureId>(
  TEXTURE_PRESETS.map((preset) => preset.id),
);

export function isTextureId(value: unknown): value is TextureId {
  return typeof value === "string" && TEXTURE_ID_SET.has(value);
}

export function resolveTextureId(texture: unknown, legacyDither?: boolean): TextureId {
  if (isTextureId(texture)) {
    return texture;
  }
  return legacyDither === true ? "dither" : "clean";
}

export function getTexturePreset(id: TextureId): TexturePreset {
  return TEXTURE_PRESETS.find((preset) => preset.id === id) ?? TEXTURE_PRESETS[0];
}

export function sanitizeFilterId(rawId: string): string {
  return `zr-tex-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

export function getTextureFilterStyle(
  texture: TextureId,
  filterId: string,
): React.CSSProperties | undefined {
  switch (texture) {
    case "clean":
    case "pixel":
      return undefined;
    case "dither":
      return { filter: `url(#${filterId}) contrast(1.06) saturate(1.1)` };
    case "halftone":
      return { filter: `url(#${filterId}) contrast(1.08) saturate(1.06)` };
    case "grain":
      return { filter: `url(#${filterId}) contrast(1.04)` };
    case "silk":
      return { filter: `url(#${filterId}) contrast(1.1) saturate(1.08)` };
    case "liquid-metal":
      return { filter: `url(#${filterId}) contrast(1.12)` };
    default:
      return { filter: `url(#${filterId})` };
  }
}

const DISPLACEMENT_TEXTURES: ReadonlySet<TextureId> = new Set<TextureId>([
  "smoke",
  "ribbed-glass",
  "silk",
  "liquid-metal",
  "thread",
]);

function renderTextureFilterElement(
  id: string,
  texture: TextureId,
  scale: "thumb" | "full",
): React.JSX.Element | null {
  if (texture === "clean" || texture === "pixel") {
    return null;
  }

  const isThumb = scale === "thumb";
  const isDisplacing = DISPLACEMENT_TEXTURES.has(texture);

  let body: React.ReactNode;
  switch (texture) {
    case "grain":
      body = (
        <>
          <feTurbulence
            type="fractalNoise"
            baseFrequency={isThumb ? "0.95" : "0.78"}
            numOctaves={3}
            stitchTiles="stitch"
            result="noise"
          />
          <feColorMatrix type="saturate" values="0" in="noise" result="mono" />
          <feComponentTransfer in="mono" result="grain">
            <feFuncA type="linear" slope={isThumb ? 0.42 : 0.32} />
          </feComponentTransfer>
          <feBlend in="SourceGraphic" in2="grain" mode="overlay" />
        </>
      );
      break;
    case "dither":
      body = (
        <feComponentTransfer>
          <feFuncR type="discrete" tableValues="0 0.2 0.4 0.6 0.8 1" />
          <feFuncG type="discrete" tableValues="0 0.2 0.4 0.6 0.8 1" />
          <feFuncB type="discrete" tableValues="0 0.2 0.4 0.6 0.8 1" />
        </feComponentTransfer>
      );
      break;
    case "halftone":
      body = (
        <feComponentTransfer>
          <feFuncR type="table" tableValues="0.02 0.18 0.38 0.6 0.82 1" />
          <feFuncG type="table" tableValues="0.02 0.18 0.38 0.6 0.82 1" />
          <feFuncB type="table" tableValues="0.02 0.18 0.38 0.6 0.82 1" />
        </feComponentTransfer>
      );
      break;
    case "smoke":
      body = (
        <>
          <feTurbulence
            type="fractalNoise"
            baseFrequency={isThumb ? "0.045 0.055" : "0.012 0.016"}
            numOctaves={4}
            seed={7}
            result="turb"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="turb"
            scale={isThumb ? 26 : 48}
            xChannelSelector="R"
            yChannelSelector="G"
            result="disp"
          />
          <feGaussianBlur in="disp" stdDeviation={isThumb ? 1.4 : 2.4} />
        </>
      );
      break;
    case "ribbed-glass":
      body = (
        <>
          <feTurbulence
            type="fractalNoise"
            baseFrequency={isThumb ? "0.14 0.002" : "0.045 0.001"}
            numOctaves={1}
            seed={2}
            result="ribs"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="ribs"
            scale={isThumb ? 14 : 26}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </>
      );
      break;
    case "silk":
      body = (
        <>
          <feTurbulence
            type="fractalNoise"
            baseFrequency={isThumb ? "0.025 0.06" : "0.008 0.02"}
            numOctaves={2}
            seed={3}
            result="wave"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="wave"
            scale={isThumb ? 12 : 22}
            xChannelSelector="R"
            yChannelSelector="G"
            result="folded"
          />
          <feGaussianBlur in="folded" stdDeviation={0.5} />
        </>
      );
      break;
    case "liquid-metal":
      body = (
        <>
          <feTurbulence
            type="fractalNoise"
            baseFrequency={isThumb ? "0.034 0.03" : "0.011 0.01"}
            numOctaves={3}
            seed={11}
            result="warp"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="warp"
            scale={isThumb ? 20 : 34}
            xChannelSelector="R"
            yChannelSelector="G"
            result="fluid"
          />
          <feGaussianBlur
            in="fluid"
            stdDeviation={isThumb ? 0.5 : 0.9}
            result="smooth"
          />
          <feColorMatrix
            type="saturate"
            values="0"
            in="smooth"
            result="mono"
          />
          <feComponentTransfer in="mono" result="chrome">
            <feFuncR type="table" tableValues="0.04 0.78 0.14 0.96 0.42 1" />
            <feFuncG type="table" tableValues="0.04 0.78 0.14 0.96 0.42 1" />
            <feFuncB type="table" tableValues="0.04 0.78 0.14 0.96 0.42 1" />
          </feComponentTransfer>
          <feColorMatrix
            type="matrix"
            in="chrome"
            values="0.95 0 0 0 0  0 0.98 0 0 0.01  0 0 1.05 0 0.03  0 0 0 1 0"
          />
        </>
      );
      break;
    case "thread":
      body = (
        <>
          <feTurbulence
            type="fractalNoise"
            baseFrequency={isThumb ? "0.02 0.08" : "0.007 0.024"}
            numOctaves={2}
            seed={5}
            result="weave"
          />
          <feDisplacementMap
            in="SourceGraphic"
            in2="weave"
            scale={isThumb ? 5 : 8}
            xChannelSelector="R"
            yChannelSelector="G"
          />
        </>
      );
      break;
  }

  return (
    <filter
      key={id}
      id={id}
      colorInterpolationFilters="sRGB"
      x={isDisplacing ? "-8%" : "0%"}
      y={isDisplacing ? "-8%" : "0%"}
      width={isDisplacing ? "116%" : "100%"}
      height={isDisplacing ? "116%" : "100%"}
    >
      {body}
    </filter>
  );
}

export interface TextureSvgFilterProps {
  id: string;
  texture: TextureId;
  scale?: "thumb" | "full";
}

export function TextureSvgFilter({
  id,
  texture,
  scale = "full",
}: TextureSvgFilterProps): React.JSX.Element | null {
  const filterEl = renderTextureFilterElement(id, texture, scale);
  if (!filterEl) {
    return null;
  }

  return (
    <svg
      className="zr-tex-svg-defs"
      width="0"
      height="0"
      aria-hidden="true"
      focusable="false"
    >
      <defs>{filterEl}</defs>
    </svg>
  );
}

export interface TextureThumbFilterDefsProps {
  prefix: string;
}

export const TextureThumbFilterDefs = React.memo(function TextureThumbFilterDefs({
  prefix,
}: TextureThumbFilterDefsProps): React.JSX.Element {
  return (
    <svg
      className="zr-tex-svg-defs"
      width="0"
      height="0"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        {TEXTURE_PRESETS.map((preset) =>
          renderTextureFilterElement(`${prefix}-${preset.id}`, preset.id, "thumb"),
        )}
      </defs>
    </svg>
  );
});

export function computeAmbientTextureOffset(
  texture: TextureId,
  elapsedSec: number,
): { x: number; y: number } {
  const t = Number.isFinite(elapsedSec) ? elapsedSec : 0;
  let x = 0;
  let y = 0;

  switch (texture) {
    case "clean":
      x = Math.sin(t * 0.35) * 0.14;
      y = Math.cos(t * 0.28) * 0.1;
      break;
    case "grain":
      x = Math.sin(t * 0.45) * 0.16;
      y = Math.cos(t * 0.36) * 0.12;
      break;
    case "dither":
      x = Math.sin(t * 0.65) * 0.28;
      y = Math.cos(t * 0.52) * 0.22;
      break;
    case "halftone":
      x = Math.sin(t * 0.5) * 0.24;
      y = Math.cos(t * 0.4) * 0.18;
      break;
    case "smoke":
      x = Math.sin(t * 0.55) * 0.38;
      y = Math.sin(t * 0.42 + 1.1) * 0.32;
      break;
    case "ribbed-glass":
      x = Math.sin(t * 0.85) * 0.54;
      y = Math.sin(t * 0.3) * 0.06;
      break;
    case "silk":
      x = Math.sin(t * 0.7) * 0.36;
      y = Math.sin(t * 1.4) * 0.22;
      break;
    case "pixel":
      x = Math.sin(t * 0.6) * 0.32;
      y = Math.cos(t * 0.45) * 0.22;
      break;
    case "liquid-metal":
      x = Math.sin(t * 0.9) * 0.42 + Math.cos(t * 0.45) * 0.16;
      y = Math.cos(t * 0.75) * 0.36;
      break;
    case "thread":
      x = Math.sin(t * 0.6) * 0.22;
      y = Math.sin(t * 0.6 + 0.5) * 0.16;
      break;
  }

  return {
    x: Math.max(-1, Math.min(1, x)),
    y: Math.max(-1, Math.min(1, y)),
  };
}

const PIXEL_COLS = 14;
const PIXEL_ROWS = 18;

interface PixelCell {
  readonly x: number;
  readonly y: number;
  readonly fill: string;
  readonly glint?: 1 | 2 | 3;
}

function mixPalette(first: string, second: string, firstPct: number): string {
  const clamped = Math.max(0, Math.min(100, Math.round(firstPct)));
  return `color-mix(in srgb, var(--palette-${first}) ${clamped}%, var(--palette-${second}))`;
}

function pickPixelCellFill(col: number, row: number): string {
  const u = (col + 0.5) / PIXEL_COLS;
  const v = (row + 0.5) / PIXEL_ROWS;

  // Warm radial core matching .zr-texture-card__art-inner[data-tone="light"]
  const warmDx = (u - 0.54) / 0.5;
  const warmDy = (v - 0.7) / 0.34;
  const warmDist = Math.hypot(warmDx, warmDy);

  // Indigo upper crescent matching .zr-texture-card__art-inner[data-tone="light"]
  const coolDx = (u - 0.46) / 0.54;
  const coolDy = (v - 0.46) / 0.28;
  const coolDist = Math.hypot(coolDx, coolDy);

  if (warmDist < 0.28) return mixPalette("amber-200", "orange-400", 55);
  if (warmDist < 0.48) return mixPalette("orange-400", "orange-500", 72);
  if (warmDist < 0.66) return mixPalette("orange-500", "red-500", 62);
  if (warmDist < 0.84) return mixPalette("red-500", "orange-500", 72);
  if (warmDist < 1.0) return mixPalette("red-500", "blue-950", 48);

  if (coolDist < 0.46) return mixPalette("blue-950", "blue-600", 76);
  if (coolDist < 0.68) return mixPalette("blue-950", "blue-600", 44);
  if (coolDist < 0.88) return mixPalette("blue-600", "amber-200", 58);
  if (coolDist < 1.02) return mixPalette("blue-600", "amber-50", 30);

  if (v < 0.22 || v > 0.9) return "var(--palette-amber-50)";
  return mixPalette("amber-200", "amber-50", 64);
}

function pickPixelCellGlint(col: number, row: number): 1 | 2 | 3 | undefined {
  // Deterministic ~16 subtle shimmer cells on highlight/edge transitions
  const u = (col + 0.5) / PIXEL_COLS;
  const v = (row + 0.5) / PIXEL_ROWS;
  const warmDist = Math.hypot((u - 0.54) / 0.5, (v - 0.7) / 0.34);
  const coolDist = Math.hypot((u - 0.46) / 0.54, (v - 0.46) / 0.28);
  const hash = (col * 37 + row * 59) % 29;
  const onHighlight = warmDist < 0.42 && hash < 5;
  const onEdge = (warmDist >= 0.74 && warmDist <= 0.98 && hash < 4) || (coolDist >= 0.56 && coolDist <= 0.82 && hash === 7);
  if (!onHighlight && !onEdge) {
    return undefined;
  }
  const slot = ((col * 13 + row * 7) % 3) + 1;
  return slot as 1 | 2 | 3;
}

const PIXEL_MOSAIC_CELLS: ReadonlyArray<PixelCell> = (() => {
  const cells: PixelCell[] = [];
  for (let row = 0; row < PIXEL_ROWS; row += 1) {
    for (let col = 0; col < PIXEL_COLS; col += 1) {
      cells.push({
        x: col,
        y: row,
        fill: pickPixelCellFill(col, row),
        glint: pickPixelCellGlint(col, row),
      });
    }
  }
  return cells;
})();

export const PixelThumbMosaic = React.memo(function PixelThumbMosaic(): React.JSX.Element {
  return (
    <svg
      className="zr-texture-pixel-mosaic"
      viewBox={`0 0 ${PIXEL_COLS} ${PIXEL_ROWS}`}
      preserveAspectRatio="none"
      shapeRendering="crispEdges"
      aria-hidden="true"
      focusable="false"
    >
      {PIXEL_MOSAIC_CELLS.map((cell) => (
        <rect
          key={`${cell.x}-${cell.y}`}
          x={cell.x}
          y={cell.y}
          width="1"
          height="1"
          fill={cell.fill}
          className={
            cell.glint
              ? `zr-texture-pixel-cell--glint zr-texture-pixel-cell--g${cell.glint}`
              : undefined
          }
        />
      ))}
    </svg>
  );
});
