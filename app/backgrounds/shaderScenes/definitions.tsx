import { SCENES, ShaderBackground, sceneOfDay, type SceneId } from "@neyu703/react-lib/backgrounds";
import { useEffect, useState, type ComponentType } from "react";
import { createParamsPanel } from "../createParamsPanel";
import { scenePreview } from "../scenePreview";
import type { BackgroundDefinition } from "../types";

export interface ShaderSceneParams {
  speed: number;
}

const DEFAULT_PARAMS: ShaderSceneParams = { speed: 1 };

/** How often the daily background checks whether the day has changed. */
const DAY_CHECK_MS = 60_000;

const ShaderSceneParamsPanel = createParamsPanel<ShaderSceneParams>([
  { key: "speed", labelKey: "background.speedLabel", testID: "background-speed-slider", min: 0, max: 2, step: 0.1 },
]);

function DailyBackground({ params }: { params: ShaderSceneParams }) {
  const [id, setId] = useState<SceneId>(() => sceneOfDay(new Date()).id);
  useEffect(() => {
    const timer = setInterval(() => setId(sceneOfDay(new Date()).id), DAY_CHECK_MS);
    return () => clearInterval(timer);
  }, []);
  return <ShaderBackground scene={id} speed={params.speed} />;
}

/** Shows today's scene. */
function DailyPreview() {
  const [Preview] = useState(() => scenePreview(sceneOfDay(new Date()).id));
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
  ...SCENES.map((scene) =>
    define(
      scene.id,
      `background.scene.${scene.id}`,
      ({ params }) => <ShaderBackground scene={scene.id} speed={params.speed} />,
      scenePreview(scene.id),
    ),
  ),
];
