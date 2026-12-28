import React from "react";
import { useBridge, useShared } from "../../../bridge/client";
import { Icon, SegmentedControl, Switch } from "../../../ds";
import { useT } from "../../../i18n";
import { ParallaxWallpaper } from "../../../plugins/parallax-scenes/ParallaxWallpaper";
import {
  PARALLAX_SCENES,
  SCENE_IDS,
  getSceneById,
  type ConcreteSceneId,
  type ParallaxDepth,
  type SceneId,
} from "../../../plugins/parallax-scenes/scenes";
import {
  SettingsPageHeader,
  SettingsRow,
  SettingsSectionBlock,
} from "../settingsShared";

const EMPTY_PLUGIN_SETTINGS: Record<string, Record<string, unknown>> = {};
const VALID_DEPTHS: ReadonlySet<string> = new Set<ParallaxDepth>([
  "off",
  "subtle",
  "normal",
  "deep",
]);

function readScene(value: unknown): SceneId {
  if (value === "shuffle") return "shuffle";
  if (typeof value === "string" && SCENE_IDS.includes(value as ConcreteSceneId)) {
    return value as ConcreteSceneId;
  }
  return "violet-dusk";
}

function readDepth(value: unknown): ParallaxDepth {
  return typeof value === "string" && VALID_DEPTHS.has(value)
    ? (value as ParallaxDepth)
    : "normal";
}

export function WallpaperSection(): React.JSX.Element {
  const bridge = useBridge();
  const t = useT();
  const pluginSettings = useShared<Record<string, Record<string, unknown>>>(
    "plugins.settings",
    EMPTY_PLUGIN_SETTINGS,
  );

  const config = pluginSettings["parallax-scenes"];
  const enabled = config?.enabled === true;
  const activeScene = readScene(config?.scene);
  const activeDepth = readDepth(config?.parallax);

  const setPluginValue = (key: string, value: unknown) => {
    bridge.invoke("plugins.setting_set", {
      pluginId: "parallax-scenes",
      key,
      value,
    });
  };

  const handleSelectScene = (sceneId: SceneId) => {
    setPluginValue("scene", sceneId);
    if (!enabled) {
      setPluginValue("enabled", true);
    }
  };

  const previewLabel =
    activeScene === "shuffle" ? "Shuffle" : getSceneById(activeScene).label;

  return (
    <div className="zr-settings-page" data-section="wallpaper">
      <SettingsPageHeader
        title={t("settings.appearance.wallpaper.label")}
        description="Choose one of 14 layered Parallax scenes behind a new chat, or shuffle between them."
      />

      <div className="zr-wallpaper-preview" data-enabled={enabled ? "true" : "false"}>
        <ParallaxWallpaper scene={activeScene} depth={activeDepth} />
        <div className="zr-wallpaper-preview__label">
          <Icon name="gallery" size={13} />
          <span>{previewLabel}</span>
          <span>·</span>
          <span>{activeDepth}</span>
        </div>
      </div>

      <SettingsSectionBlock title="Parallax scenes">
        <SettingsRow
          id="wallpaper_enabled"
          label="Show wallpaper behind new chats"
          description="Renders the selected layered scene behind the empty chat composer."
          control={
            <Switch
              ariaLabel="Show wallpaper behind new chats"
              checked={enabled}
              onChange={(checked) => setPluginValue("enabled", checked)}
            />
          }
        />

        <SettingsRow
          id="wallpaper_depth"
          label="Parallax"
          description="How far the layers move with the pointer."
          control={
            <SegmentedControl<ParallaxDepth>
              size="sm"
              ariaLabel="Parallax"
              value={activeDepth}
              onChange={(next) => setPluginValue("parallax", next)}
              options={[
                { value: "off", label: "Off" },
                { value: "subtle", label: "Subtle" },
                { value: "normal", label: "Normal" },
                { value: "deep", label: "Deep" },
              ]}
            />
          }
        />
      </SettingsSectionBlock>

      <SettingsSectionBlock title="Scene" description="14 member-card scenes plus Shuffle.">
        <div className="zr-wallpaper-grid" role="radiogroup" aria-label="Wallpaper scenes">
          <button
            type="button"
            role="radio"
            aria-checked={activeScene === "shuffle"}
            data-scene-id="shuffle"
            data-selected={activeScene === "shuffle" ? "true" : undefined}
            className="zr-wallpaper-tile"
            onClick={() => handleSelectScene("shuffle")}
          >
            <div className="zr-wallpaper-tile__thumb">
              <div className="zr-wallpaper-tile__shuffle">
                <Icon name="refresh" size={20} />
              </div>
            </div>
            <div className="zr-wallpaper-tile__meta">
              <span className="zr-wallpaper-tile__name">Shuffle</span>
              {activeScene === "shuffle" ? <Icon name="check" size={13} /> : null}
            </div>
          </button>

          {PARALLAX_SCENES.map((scene) => {
            const selected = activeScene === scene.id;
            return (
              <button
                key={scene.id}
                type="button"
                role="radio"
                aria-checked={selected}
                data-scene-id={scene.id}
                data-selected={selected ? "true" : undefined}
                className="zr-wallpaper-tile"
                onClick={() => handleSelectScene(scene.id)}
              >
                <div className="zr-wallpaper-tile__thumb">
                  {scene.layers.map((layer) => (
                    <img
                      key={layer.id}
                      src={layer.src}
                      alt=""
                      className="zr-wallpaper-tile__img"
                      loading="lazy"
                      draggable={false}
                    />
                  ))}
                </div>
                <div className="zr-wallpaper-tile__meta">
                  <span className="zr-wallpaper-tile__name">{scene.label}</span>
                  {selected ? <Icon name="check" size={13} /> : null}
                </div>
              </button>
            );
          })}
        </div>
      </SettingsSectionBlock>
    </div>
  );
}
