import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import { useTheme } from "../../theme/ThemeProvider";
import {
  TextureSvgFilter,
  computeAmbientTextureOffset,
  getTextureFilterStyle,
  sanitizeFilterId,
} from "../../theme/textures";
import {
  computeLayerOffset,
  getSceneById,
  pickShuffleScene,
  type ConcreteSceneId,
  type ParallaxDepth,
  type SceneId,
} from "./scenes";
import "./parallax.css";

export interface ParallaxWallpaperProps {
  scene: SceneId;
  depth: ParallaxDepth;
  className?: string;
}

const POINTER_LERP = 0.14;
const POINTER_EPSILON = 0.001;
const PIXEL_CELL = 12;
const LAYER_BLEED_PX = 48;
const PIXEL_IDLE_INTERVAL_MS = 66;

function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(-1, Math.min(1, value));
}

export function ParallaxWallpaper({
  scene,
  depth,
  className,
}: ParallaxWallpaperProps): React.JSX.Element {
  const { reducedMotion, resolvedTheme, texture } = useTheme();
  const rawId = useId();
  const textureFilterId = sanitizeFilterId(rawId);
  const hasTexture = texture !== "clean";
  const isDither = texture === "dither";
  const isPixel = texture === "pixel";
  const effectiveDepth: ParallaxDepth =
    depth === "off" ? (hasTexture ? "subtle" : "off") : depth;
  const [shuffledScene, setShuffledScene] = useState<ConcreteSceneId>(() => pickShuffleScene());
  const prevScenePropRef = useRef<SceneId>(scene);

  useEffect(() => {
    if (scene === "shuffle" && prevScenePropRef.current !== "shuffle") {
      setShuffledScene((prev) => pickShuffleScene(prev));
    }
    prevScenePropRef.current = scene;
  }, [scene]);

  const activeSceneId: ConcreteSceneId = scene === "shuffle" ? shuffledScene : scene;
  const activeScene = getSceneById(activeSceneId);
  const layerCount = activeScene.layers.length;

  const rootRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layerRefs = useRef<Array<HTMLDivElement | null>>([]);
  const imgRefs = useRef<Array<HTMLImageElement | null>>([]);
  const targetPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const currentPointerRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const lastCombinedRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const rafIdRef = useRef<number | null>(null);

  useEffect(() => {
    layerRefs.current.length = layerCount;
    imgRefs.current.length = layerCount;
  }, [layerCount]);

  const drawPixelCanvas = useCallback(
    (px = lastCombinedRef.current.x, py = lastCombinedRef.current.y) => {
      if (!isPixel || typeof window === "undefined") {
        return;
      }
      const root = rootRef.current;
      const canvas = canvasRef.current;
      if (!root || !canvas) {
        return;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        return;
      }
      const rect = root.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;
      if (width <= 0 || height <= 0) {
        return;
      }

      const bw = Math.max(32, Math.round(width / PIXEL_CELL));
      const bh = Math.max(32, Math.round(height / PIXEL_CELL));
      if (canvas.width !== bw || canvas.height !== bh) {
        canvas.width = bw;
        canvas.height = bh;
      }

      const sx = bw / width;
      const sy = bh / height;
      const frameW = width + LAYER_BLEED_PX * 2;
      const frameH = height + LAYER_BLEED_PX * 2;

      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, bw, bh);

      for (let i = 0; i < layerCount; i++) {
        const img = imgRefs.current[i];
        if (!img || !img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) {
          continue;
        }
        const { x, y } = computeLayerOffset(
          px,
          py,
          i,
          layerCount,
          effectiveDepth,
          reducedMotion,
        );
        const imgRatio = img.naturalWidth / img.naturalHeight;
        const frameRatio = frameW / frameH;
        let drawW = frameW;
        let drawH = frameH;
        if (imgRatio > frameRatio) {
          drawW = frameH * imgRatio;
        } else {
          drawH = frameW / imgRatio;
        }
        const drawX = -LAYER_BLEED_PX + x + (frameW - drawW) / 2;
        const drawY = -LAYER_BLEED_PX + y + (frameH - drawH) / 2;
        ctx.drawImage(img, drawX * sx, drawY * sy, drawW * sx, drawH * sy);
      }
    },
    [effectiveDepth, isPixel, layerCount, reducedMotion],
  );

  useEffect(() => {
    if (!isPixel || typeof window === "undefined") {
      return undefined;
    }
    drawPixelCanvas();
    const handleResize = () => drawPixelCanvas();
    window.addEventListener("resize", handleResize);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver === "function" && rootRef.current) {
      observer = new ResizeObserver(() => drawPixelCanvas());
      observer.observe(rootRef.current);
    }
    return () => {
      window.removeEventListener("resize", handleResize);
      observer?.disconnect();
    };
  }, [activeScene.id, drawPixelCanvas, isPixel]);

  useEffect(() => {
    const cancelPendingFrame = () => {
      if (rafIdRef.current !== null && typeof window !== "undefined") {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };

    const applyTransforms = (px: number, py: number, redrawPixel: boolean) => {
      lastCombinedRef.current = { x: px, y: py };
      for (let i = 0; i < layerCount; i++) {
        const el = layerRefs.current[i];
        if (!el) continue;
        const { x, y } = computeLayerOffset(
          px,
          py,
          i,
          layerCount,
          effectiveDepth,
          reducedMotion,
        );
        el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
      }
      if (isPixel && redrawPixel) {
        drawPixelCanvas(px, py);
      }
    };

    if (typeof window === "undefined") {
      return undefined;
    }

    if (reducedMotion || (!hasTexture && depth === "off")) {
      cancelPendingFrame();
      targetPointerRef.current = { x: 0, y: 0 };
      currentPointerRef.current = { x: 0, y: 0 };
      applyTransforms(0, 0, true);
      return undefined;
    }

    const startTimeMs =
      typeof performance !== "undefined" && typeof performance.now === "function"
        ? performance.now()
        : Date.now();
    let lastPixelDrawMs = -PIXEL_IDLE_INTERVAL_MS;
    let isDisposed = false;

    const tick = (nowMs?: number) => {
      rafIdRef.current = null;
      if (isDisposed || (typeof document !== "undefined" && document.visibilityState === "hidden")) {
        return;
      }

      const timestampMs =
        typeof nowMs === "number"
          ? nowMs
          : typeof performance !== "undefined" && typeof performance.now === "function"
            ? performance.now()
            : Date.now();
      const elapsedSec = (timestampMs - startTimeMs) / 1000;

      const target = targetPointerRef.current;
      const current = currentPointerRef.current;
      const dx = target.x - current.x;
      const dy = target.y - current.y;
      const pointerSettled =
        depth === "off" ||
        (Math.abs(dx) <= POINTER_EPSILON && Math.abs(dy) <= POINTER_EPSILON);

      if (depth === "off") {
        current.x = 0;
        current.y = 0;
      } else if (pointerSettled) {
        current.x = target.x;
        current.y = target.y;
      } else {
        current.x += dx * POINTER_LERP;
        current.y += dy * POINTER_LERP;
      }

      const ambient = computeAmbientTextureOffset(texture, elapsedSec);
      const pointerX = depth === "off" ? 0 : current.x;
      const pointerY = depth === "off" ? 0 : current.y;
      const combinedX = clampUnit(pointerX + ambient.x);
      const combinedY = clampUnit(pointerY + ambient.y);

      const shouldRedrawPixel =
        !pointerSettled || timestampMs - lastPixelDrawMs >= PIXEL_IDLE_INTERVAL_MS;
      if (isPixel && shouldRedrawPixel) {
        lastPixelDrawMs = timestampMs;
      }

      applyTransforms(combinedX, combinedY, shouldRedrawPixel);
      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    const scheduleFrame = () => {
      if (
        !isDisposed &&
        rafIdRef.current === null &&
        (typeof document === "undefined" || document.visibilityState !== "hidden")
      ) {
        rafIdRef.current = window.requestAnimationFrame(tick);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        cancelPendingFrame();
      } else {
        scheduleFrame();
      }
    };

    const handlePointerMove = (event: PointerEvent) => {
      if (depth === "off") return;
      const container = rootRef.current;
      const rect = container?.getBoundingClientRect();
      const width = rect && rect.width > 0 ? rect.width : window.innerWidth;
      const height = rect && rect.height > 0 ? rect.height : window.innerHeight;
      const left = rect && rect.width > 0 ? rect.left : 0;
      const top = rect && rect.height > 0 ? rect.top : 0;

      if (width <= 0 || height <= 0) return;

      targetPointerRef.current = {
        x: clampUnit(((event.clientX - left) / width) * 2 - 1),
        y: clampUnit(((event.clientY - top) / height) * 2 - 1),
      };
      scheduleFrame();
    };

    const resetPointer = () => {
      targetPointerRef.current = { x: 0, y: 0 };
      scheduleFrame();
    };

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("blur", resetPointer);
    document.documentElement.addEventListener("mouseleave", resetPointer);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    scheduleFrame();

    return () => {
      isDisposed = true;
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("blur", resetPointer);
      document.documentElement.removeEventListener("mouseleave", resetPointer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      cancelPendingFrame();
    };
  }, [activeScene.id, depth, drawPixelCanvas, effectiveDepth, hasTexture, isPixel, layerCount, reducedMotion, texture]);

  const classes = ["zr-parallax", className].filter(Boolean).join(" ");

  return (
    <div
      ref={rootRef}
      className={classes}
      data-scene={activeScene.id}
      data-depth={depth}
      data-theme={resolvedTheme}
      data-texture={hasTexture ? texture : undefined}
      data-dither={isDither ? "true" : undefined}
      aria-hidden="true"
    >
      <TextureSvgFilter id={textureFilterId} texture={texture} scale="full" />
      <div
        className={`zr-parallax__layers${isPixel ? " zr-parallax__layers--hidden" : ""}`}
        style={getTextureFilterStyle(texture, textureFilterId)}
      >
        {activeScene.layers.map((layer, index) => (
          <div
            key={`${activeScene.id}:${layer.id}`}
            ref={(el) => {
              layerRefs.current[index] = el;
            }}
            className="zr-parallax__layer"
            data-layer={layer.id}
          >
            <img
              ref={(el) => {
                imgRefs.current[index] = el;
              }}
              className="zr-parallax__img"
              src={layer.src}
              alt=""
              loading="eager"
              decoding="async"
              draggable={false}
              onLoad={isPixel ? () => drawPixelCanvas() : undefined}
            />
          </div>
        ))}
      </div>
      {isPixel ? (
        <canvas
          ref={canvasRef}
          className="zr-parallax__pixel-canvas"
          aria-hidden="true"
        />
      ) : null}
      {hasTexture ? (
        <div
          className={`zr-texture-overlay zr-texture-overlay--${texture}${
            isDither ? " zr-parallax__dither" : ""
          }`}
          aria-hidden="true"
        />
      ) : null}
      <div className="zr-parallax__scrim" />
      <div className="zr-parallax__veil" />
    </div>
  );
}
