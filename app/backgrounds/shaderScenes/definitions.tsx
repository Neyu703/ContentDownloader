import { SCENES, ShaderBackground, sceneOfDay, type SceneId } from "@neyu703/react-lib/backgrounds";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { useStyles } from "../../styles/useStyles";
import { scenePreview } from "../scenePreview";
import { SliderControl } from "../SliderControl";
import type { BackgroundDefinition } from "../types";

export interface ShaderSceneParams {
  speed: number;
}

const DEFAULT_PARAMS: ShaderSceneParams = { speed: 1 };

/** How often the daily background checks whether the day has changed. */
const DAY_CHECK_MS = 60_000;

function ShaderSceneParamsPanel({
  params,
  onChange,
}: {
  params: ShaderSceneParams;
  onChange: (params: ShaderSceneParams) => void;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  return (
    <View>
      <Text style={styles.label}>{translate("background.speedLabel")}</Text>
      <SliderControl
        testID="background-speed-slider"
        label={translate("background.speedLabel")}
        value={params.speed}
        min={0}
        max={2}
        step={0.1}
        onChange={(speed) => onChange({ ...params, speed })}
      />
    </View>
  );
}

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
  Preview: BackgroundDefinition["Preview"],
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
