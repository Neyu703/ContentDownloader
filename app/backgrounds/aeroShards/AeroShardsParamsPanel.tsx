import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { Dropdown } from "../../components/Dropdown";
import { useStyles } from "../../styles/useStyles";
import { SliderControl } from "../SliderControl";
import {
  ACCENT_COLOR_PRESETS,
  DETAIL_OPTIONS,
  FLOW_OPTIONS,
  MATERIAL_OPTIONS,
  PLACEMENT_OPTIONS,
  SHARD_COLOR_PRESETS,
  type AeroShardsParams,
} from "./aeroShardsParams";

export function AeroShardsParamsPanel({
  params,
  onChange,
}: {
  params: AeroShardsParams;
  onChange: (params: AeroShardsParams) => void;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();

  return (
    <View>
      <Text style={styles.label}>{translate("background.shardColorLabel")}</Text>
      <Dropdown label={translate("background.shardColorLabel")}
        options={SHARD_COLOR_PRESETS.map((preset) => ({ value: preset.value, label: translate(preset.labelKey) }))}
        value={params.shardColor}
        onChange={(shardColor) => onChange({ ...params, shardColor })}
      />

      <Text style={[styles.label, styles.fieldSpacing]}>{translate("background.accentColorLabel")}</Text>
      <Dropdown label={translate("background.accentColorLabel")}
        options={ACCENT_COLOR_PRESETS.map((preset) => ({ value: preset.value, label: translate(preset.labelKey) }))}
        value={params.accentColor}
        onChange={(accentColor) => onChange({ ...params, accentColor })}
      />

      <Text style={[styles.label, styles.fieldSpacing]}>{translate("background.placementLabel")}</Text>
      <Dropdown label={translate("background.placementLabel")}
        options={PLACEMENT_OPTIONS.map((option) => ({ value: option.value, label: translate(option.labelKey) }))}
        value={params.placement}
        onChange={(placement) => onChange({ ...params, placement })}
      />

      <Text style={[styles.label, styles.fieldSpacing]}>{translate("background.materialLabel")}</Text>
      <Dropdown label={translate("background.materialLabel")}
        options={MATERIAL_OPTIONS.map((option) => ({ value: option.value, label: translate(option.labelKey) }))}
        value={params.material}
        onChange={(material) => onChange({ ...params, material })}
      />

      <Text style={[styles.label, styles.fieldSpacing]}>{translate("background.detailLabel")}</Text>
      <Dropdown label={translate("background.detailLabel")}
        options={DETAIL_OPTIONS.map((option) => ({ value: option.value, label: translate(option.labelKey) }))}
        value={params.detail}
        onChange={(detail) => onChange({ ...params, detail })}
      />

      <Text style={[styles.label, styles.fieldSpacing]}>{translate("background.flowLabel")}</Text>
      <Dropdown label={translate("background.flowLabel")}
        options={FLOW_OPTIONS.map((option) => ({ value: option.value, label: translate(option.labelKey) }))}
        value={params.flow}
        onChange={(flow) => onChange({ ...params, flow })}
      />

      <Text style={[styles.label, styles.fieldSpacing]}>{translate("background.scaleLabel")}</Text>
      <SliderControl
        testID="background-scale-slider"
        label={translate("background.scaleLabel")}
        value={params.scale}
        min={0.5}
        max={2.5}
        step={0.1}
        onChange={(scale) => onChange({ ...params, scale })}
      />

      <Text style={[styles.label, styles.fieldSpacing]}>{translate("background.speedLabel")}</Text>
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
