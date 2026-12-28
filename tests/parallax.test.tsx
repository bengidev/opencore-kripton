import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ParallaxWallpaper } from "../src/plugins/parallax-scenes/ParallaxWallpaper";
import { PARALLAX_SCENES } from "../src/plugins/parallax-scenes/scenes";
import { TEXTURE_PRESETS, ThemeProvider } from "../src/theme/ThemeProvider";
import { computeAmbientTextureOffset } from "../src/theme/textures";

describe("ParallaxWallpaper SSR & lazy-load contracts", () => {
  it("renders only the active scene WebP layers with loading=eager and zero inactive scene images", () => {
    const html = renderToStaticMarkup(
      <ThemeProvider mode="dark">
        <ParallaxWallpaper scene="violet-dusk" depth="normal" />
      </ThemeProvider>,
    );

    expect(html).toContain('data-scene="violet-dusk"');
    expect(html).toContain('data-depth="normal"');
    expect(html).toContain('data-theme="dark"');
    expect(html).toContain("/kripton-assets/cards/violet-dusk/sky.webp");
    expect(html).toContain("/kripton-assets/cards/violet-dusk/far.webp");
    expect(html).toContain("/kripton-assets/cards/violet-dusk/near.webp");
    expect(html).toContain('loading="eager"');
    expect(html).toContain("zr-parallax__scrim");
    expect(html).toContain("zr-parallax__veil");

    const imgCount = (html.match(/<img\b/g) ?? []).length;
    expect(imgCount).toBe(3);

    for (const scene of PARALLAX_SCENES) {
      if (scene.id === "violet-dusk") continue;
      expect(html).not.toContain(`/kripton-assets/cards/${scene.id}/`);
    }
  });

  it("renders 4 layers for blossom and resolves shuffle to a concrete scene", () => {
    const blossomHtml = renderToStaticMarkup(
      <ThemeProvider mode="light">
        <ParallaxWallpaper scene="blossom" depth="deep" />
      </ThemeProvider>,
    );
    expect(blossomHtml).toContain('data-theme="light"');
    expect((blossomHtml.match(/<img\b/g) ?? []).length).toBe(4);
    expect(blossomHtml).toContain("/kripton-assets/cards/blossom/detail.webp");

    const shuffleHtml = renderToStaticMarkup(
      <ThemeProvider mode="dark">
        <ParallaxWallpaper scene="shuffle" depth="off" />
      </ThemeProvider>,
    );
    expect(shuffleHtml).not.toContain('data-scene="shuffle"');
    expect((shuffleHtml.match(/<img\b/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });

  it("applies quantized palette filter and ordered dither overlay only when dither is enabled", () => {
    const plainHtml = renderToStaticMarkup(
      <ThemeProvider mode="dark">
        <ParallaxWallpaper scene="violet-dusk" depth="normal" />
      </ThemeProvider>,
    );
    expect(plainHtml).not.toContain('data-dither="true"');
    expect(plainHtml).not.toContain("zr-parallax__dither");
    expect(plainHtml).not.toContain("feComponentTransfer");

    const ditherHtml = renderToStaticMarkup(
      <ThemeProvider mode="dark" dither={true}>
        <ParallaxWallpaper scene="violet-dusk" depth="normal" />
      </ThemeProvider>,
    );
    expect(ditherHtml).toContain('data-dither="true"');
    expect(ditherHtml).toContain('data-texture="dither"');
    expect(ditherHtml).toContain("zr-parallax__dither");
    expect(ditherHtml).toContain("<feComponentTransfer");
  });

  it("renders all 10 texture presets with expected SVG filter primitives", () => {
    expect(TEXTURE_PRESETS.length).toBe(10);

    for (const preset of TEXTURE_PRESETS) {
      const html = renderToStaticMarkup(
        <ThemeProvider mode="dark" texture={preset.id}>
          <ParallaxWallpaper scene="violet-dusk" depth="normal" />
        </ThemeProvider>,
      );
      expect(html).not.toContain("<feTile");
      if (preset.id === "clean") {
        expect(html).not.toContain("zr-tex-svg-defs");
        expect(html).not.toContain("data-texture=");
      } else if (preset.id === "pixel") {
        expect(html).toContain('data-texture="pixel"');
        expect(html).toContain("zr-texture-overlay--pixel");
        expect(html).toContain("zr-parallax__pixel-canvas");
        expect(html).toContain("zr-parallax__layers--hidden");
        expect(html).not.toContain("zr-tex-svg-defs");
      } else {
        expect(html).toContain(`data-texture="${preset.id}"`);
        expect(html).toContain(`zr-texture-overlay--${preset.id}`);
        expect(html).toContain("zr-tex-svg-defs");
      }
      if (preset.id === "smoke") expect(html).toContain("<feDisplacementMap");
      if (preset.id === "grain") expect(html).toContain("<feTurbulence");
      if (preset.id === "liquid-metal") expect(html).toContain("<feDisplacementMap");
    }
  });

  it("computes bounded, material-matched ambient drift offsets for all 10 textures", () => {
    for (const preset of TEXTURE_PRESETS) {
      const a = computeAmbientTextureOffset(preset.id, 0);
      const b = computeAmbientTextureOffset(preset.id, 1.5);
      expect(Number.isFinite(a.x) && Number.isFinite(a.y)).toBe(true);
      expect(Number.isFinite(b.x) && Number.isFinite(b.y)).toBe(true);
      expect(Math.abs(a.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(a.y)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.y)).toBeLessThanOrEqual(1);
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThan(0.01);
    }

    const ribbedPeak = computeAmbientTextureOffset("ribbed-glass", 1.85);
    expect(Math.abs(ribbedPeak.x)).toBeGreaterThan(Math.abs(ribbedPeak.y));
  });
});
