import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const manifest = JSON.parse(
  fs.readFileSync(path.join(rootDir, "public/kripton-assets/manifest.json"), "utf8"),
);

const EXPECTED_SCENE_IDS = [
  "violet-dusk",
  "aurora",
  "blossom",
  "lighthouse",
  "canyon",
  "lotus",
  "icebergs",
  "wheat",
  "volcano",
  "terraces",
  "surf",
  "saturnine",
  "rooftops",
  "station",
];

test("computeLayerOffset returns zero when depth is off or reducedMotion is true", async () => {
  const { computeLayerOffset } = await import("../src/plugins/parallax-scenes/scenes.ts");

  assert.deepEqual(computeLayerOffset(1, -1, 2, 4, "off", false), { x: 0, y: 0 });
  assert.deepEqual(computeLayerOffset(1, 1, 2, 4, "deep", true), { x: 0, y: 0 });
  assert.deepEqual(computeLayerOffset(-1, 1, 0, 3, "normal", true), { x: 0, y: 0 });
  assert.deepEqual(computeLayerOffset(0, 0, 2, 4, "deep", false), { x: 0, y: 0 });
});

test("computeLayerOffset clamps extreme pointer inputs to [-1, 1] and scales foreground further than sky/back", async () => {
  const { computeLayerOffset } = await import("../src/plugins/parallax-scenes/scenes.ts");

  const clampedExtreme = computeLayerOffset(5, -5, 2, 4, "normal", false);
  const exactUnit = computeLayerOffset(1, -1, 2, 4, "normal", false);
  assert.deepEqual(clampedExtreme, exactUnit);

  const clampedNegative = computeLayerOffset(-99, 42, 3, 4, "deep", false);
  const unitNegative = computeLayerOffset(-1, 1, 3, 4, "deep", false);
  assert.deepEqual(clampedNegative, unitNegative);

  for (const depth of ["subtle", "normal", "deep"]) {
    const back = computeLayerOffset(0.8, -0.6, 0, 4, depth, false);
    const mid = computeLayerOffset(0.8, -0.6, 1, 4, depth, false);
    const near = computeLayerOffset(0.8, -0.6, 2, 4, depth, false);
    const detail = computeLayerOffset(0.8, -0.6, 3, 4, depth, false);

    const mag = (o) => Math.hypot(o.x, o.y);
    assert.ok(mag(mid) > mag(back), `${depth}: mid (${mag(mid)}) must shift further than back (${mag(back)})`);
    assert.ok(mag(near) > mag(mid), `${depth}: near (${mag(near)}) must shift further than mid (${mag(mid)})`);
    assert.ok(mag(detail) > mag(near), `${depth}: detail (${mag(detail)}) must shift further than near (${mag(near)})`);
  }

  const subtle = Math.hypot(
    computeLayerOffset(1, 0, 2, 3, "subtle", false).x,
    computeLayerOffset(1, 0, 2, 3, "subtle", false).y,
  );
  const normal = Math.hypot(
    computeLayerOffset(1, 0, 2, 3, "normal", false).x,
    computeLayerOffset(1, 0, 2, 3, "normal", false).y,
  );
  const deep = Math.hypot(
    computeLayerOffset(1, 0, 2, 3, "deep", false).x,
    computeLayerOffset(1, 0, 2, 3, "deep", false).y,
  );
  assert.ok(normal > subtle && deep > normal, "deep > normal > subtle amplitudes");
});

test("pickShuffleScene returns a valid non-shuffle scene ID and avoids repeating current", async () => {
  const { pickShuffleScene, SCENE_IDS } = await import("../src/plugins/parallax-scenes/scenes.ts");

  assert.deepEqual([...SCENE_IDS].sort(), [...EXPECTED_SCENE_IDS].sort());

  for (let i = 0; i < 25; i++) {
    const picked = pickShuffleScene("violet-dusk");
    assert.notEqual(picked, "shuffle");
    assert.notEqual(picked, "violet-dusk");
    assert.ok(EXPECTED_SCENE_IDS.includes(picked), `Unexpected scene id: ${picked}`);
  }

  const first = pickShuffleScene("aurora", () => 0);
  const last = pickShuffleScene("aurora", () => 0.999);
  assert.notEqual(first, "aurora");
  assert.notEqual(last, "aurora");
  assert.notEqual(first, last);
});

test("PARALLAX_SCENES matches all 14 manifest cards and 45 WebP layer files ordered back-to-front", async () => {
  const { PARALLAX_SCENES, getSceneById } = await import("../src/plugins/parallax-scenes/scenes.ts");

  assert.equal(PARALLAX_SCENES.length, 14);
  let totalLayers = 0;

  for (const sceneId of EXPECTED_SCENE_IDS) {
    const scene = getSceneById(sceneId);
    assert.equal(scene.id, sceneId);
    const manifestFiles = manifest.cards[sceneId];
    assert.ok(Array.isArray(manifestFiles));
    assert.equal(scene.layers.length, manifestFiles.length);
    totalLayers += scene.layers.length;

    const layerFiles = scene.layers.map((l) => l.file);
    assert.deepEqual([...layerFiles].sort(), [...manifestFiles].sort());

    assert.ok(
      layerFiles[0] === "sky.webp" || layerFiles[0] === "back.webp",
      `${sceneId}: first layer must be sky.webp or back.webp, got ${layerFiles[0]}`,
    );
    if (layerFiles.includes("detail.webp")) {
      assert.equal(
        layerFiles[layerFiles.length - 1],
        "detail.webp",
        `${sceneId}: detail.webp must be foreground-most layer`,
      );
    }

    for (const layer of scene.layers) {
      assert.equal(layer.src, `/kripton-assets/cards/${sceneId}/${layer.file}`);
      assert.equal(
        fs.existsSync(path.join(rootDir, "public/kripton-assets/cards", sceneId, layer.file)),
        true,
        `Missing WebP asset on disk: ${sceneId}/${layer.file}`,
      );
    }
  }

  assert.equal(totalLayers, 45);
});

test("parallax.css uses scrim/veil tokens with zero raw hex colors and honors prefers-reduced-motion", () => {
  const cssPath = path.join(rootDir, "src/plugins/parallax-scenes/parallax.css");
  const css = fs.readFileSync(cssPath, "utf8");
  const hexMatches = css.match(/#[0-9a-fA-F]{3,8}\b/g);
  assert.equal(hexMatches, null, `Expected zero raw hex colors in parallax.css, found: ${hexMatches}`);
  assert.ok(css.includes("var(--kripton-wall-scrim)"), "parallax.css must use --kripton-wall-scrim");
  assert.ok(css.includes("var(--kripton-wall-veil)"), "parallax.css must use --kripton-wall-veil");
  assert.ok(
    /@media\s*\(prefers-reduced-motion:\s*reduce\)/.test(css),
    "parallax.css must include prefers-reduced-motion media query",
  );
});
