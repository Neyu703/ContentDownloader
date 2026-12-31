import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { Dropdown } from "../../components/Dropdown";
import { useStyles } from "../../styles/useStyles";
import { SliderControl } from "../SliderControl";
import { GLOW_COLOR_PRESETS, LINE_COLOR_PRESETS, type GhostFibersParams } from "./ghostFibersParams";

export function GhostFibersParamsPanel({
  params,
  onChange,
}: {
  params: GhostFibersParams;
  onChange: (params: GhostFibersParams) => void;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();

  return (
    <View>
      <Text style={styles.label}>{translate("background.lineColorLabel")}</Text>
      <Dropdown label={translate("background.lineColorLabel")}
        options={LINE_COLOR_PRESETS.map((preset) => ({ value: preset.value, label: translate(preset.labelKey) }))}
        value={params.lineColor}
        onChange={(lineColor) => onChange({ ...params, lineColor })}
      />

      <Text style={[styles.label, styles.fieldSpacing]}>{translate("background.glowColorLabel")}</Text>
      <Dropdown label={translate("background.glowColorLabel")}
        options={GLOW_COLOR_PRESETS.map((preset) => ({ value: preset.value, label: translate(preset.labelKey) }))}
        value={params.glowColor}
        onChange={(glowColor) => onChange({ ...params, glowColor })}
      />

      <Text style={[styles.label, styles.fieldSpacing]}>{translate("background.scaleLabel")}</Text>
      <SliderControl
        testID="background-scale-slider"
        label={translate("background.scaleLabel")}
        value={params.scale}
        min={0.5}
        max={4}
        step={0.1}
        onChange={(scale) => onChange({ ...params, scale })}
      />

      <Text style={[styles.label, styles.fieldSpacing]}>{translate("background.speedLabel")}</Text>
      <SliderControl
        testID="background-speed-slider"
        label={translate("background.speedLabel")}
        value={params.speed}
        min={0}
        max={1}
        step={0.05}
        onChange={(speed) => onChange({ ...params, speed })}
      />

      <Text style={[styles.label, styles.fieldSpacing]}>{translate("background.layersLabel")}</Text>
      <SliderControl
        testID="background-layers-slider"
        label={translate("background.layersLabel")}
        value={params.layers}
        min={1}
        max={10}
        step={1}
        onChange={(layers) => onChange({ ...params, layers })}
      />

      <Text style={[styles.label, styles.fieldSpacing]}>{translate("background.rotationSpeedLabel")}</Text>
      <SliderControl
        testID="background-rotation-speed-slider"
        label={translate("background.rotationSpeedLabel")}
        value={params.rotationSpeed}
        min={0}
        max={1}
        step={0.05}
        onChange={(rotationSpeed) => onChange({ ...params, rotationSpeed })}
      />
    </View>
  );
}
