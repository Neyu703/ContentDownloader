import { ShaderBackground, type SceneId } from "@neyu703/react-lib/backgrounds";
import { useEffect, useState, type ComponentType } from "react";
import { createParamsPanel } from "../createParamsPanel";
import { scenePreview } from "../scenePreview";
import type { BackgroundDefinition } from "../types";

export interface ShaderSceneParams {
  speed: number;
}

/** The library has one more, "lightning", which is left out: its flashes flicker too fast for people with epilepsy. */
export const SCENE_IDS = [
  "horizon",
  "aurora",
  "starfield",
  "contour",
  "silk",
  "shards",
  "fibres",
  "rain",
  "tunnel",
  "lava",
  "circuit",
  "crystal",
  "deepsea",
  "galaxy",
  "ripples",
  "mesh",
  "veil",
  "blinds",
  "plasma",
  "dots",
  "grid",
  "tiles",
  "beams",
  "pillar",
  "radar",
  "prism",
  "particles",
  "orb",
  "bubbles",
  "terminal",
  "dither",
  "crt",
  "hyperspeed",
  "swirl",
  "heat",
  "metal",
  "ferro",
  "ink",
  "waves",
  "patterns",
  "spiral",
  "needles",
  "threads",
] as const satisfies readonly SceneId[];

const DAY_MS = 86_400_000;

/** The scenes take turns, one a day by the calendar of the device. */
function sceneOfDay(date: Date): SceneId {
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS;
  return SCENE_IDS[day % SCENE_IDS.length];
}

const DEFAULT_PARAMS: ShaderSceneParams = { speed: 1 };

/** How often the daily background checks whether the day has changed. */
const DAY_CHECK_MS = 60_000;

const ShaderSceneParamsPanel = createParamsPanel<ShaderSceneParams>([
  { key: "speed", labelKey: "background.speedLabel", testID: "background-speed-slider", min: 0, max: 2, step: 0.1 },
]);

function DailyBackground({ params }: { params: ShaderSceneParams }) {
  const [id, setId] = useState<SceneId>(() => sceneOfDay(new Date()));
  useEffect(() => {
    const timer = setInterval(() => setId(sceneOfDay(new Date())), DAY_CHECK_MS);
    return () => clearInterval(timer);
  }, []);
  return <ShaderBackground scene={id} speed={params.speed} />;
}

/** Shows today's scene. */
function DailyPreview() {
  const [Preview] = useState(() => scenePreview(sceneOfDay(new Date())));
  return <Preview />;
}

function define(
  id: string,
  labelKey: string,
  component: BackgroundDefinition<ShaderSceneParams>["component"],
  Preview: ComponentType,
): BackgroundDefinition<ShaderSceneParams> {
  return { id, labelKey, component, Preview, ParamsPanel: ShaderSceneParamsPanel, defaultParams: DEFAULT_PARAMS };
}

/** The shared library's own scenes, preceded by the one that changes every day. */
export const shaderSceneDefinitions: BackgroundDefinition<ShaderSceneParams>[] = [
  define("daily", "background.dailyName", DailyBackground, DailyPreview),
  ...SCENE_IDS.map((id) =>
    define(
      id,
      `background.scene.${id}`,
      ({ params }) => <ShaderBackground scene={id} speed={params.speed} />,
      scenePreview(id),
    ),
  ),
];
