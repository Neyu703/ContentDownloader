import { createParamsPanel } from "../createParamsPanel";
import {
  ACCENT_COLOR_PRESETS,
  DETAIL_OPTIONS,
  FLOW_OPTIONS,
  MATERIAL_OPTIONS,
  PLACEMENT_OPTIONS,
  SHARD_COLOR_PRESETS,
  type AeroShardsParams,
} from "./aeroShardsParams";

export const AeroShardsParamsPanel = createParamsPanel<AeroShardsParams>([
  { key: "shardColor", labelKey: "background.shardColorLabel", options: SHARD_COLOR_PRESETS },
  { key: "accentColor", labelKey: "background.accentColorLabel", options: ACCENT_COLOR_PRESETS },
  { key: "placement", labelKey: "background.placementLabel", options: PLACEMENT_OPTIONS },
  { key: "material", labelKey: "background.materialLabel", options: MATERIAL_OPTIONS },
  { key: "detail", labelKey: "background.detailLabel", options: DETAIL_OPTIONS },
  { key: "flow", labelKey: "background.flowLabel", options: FLOW_OPTIONS },
  { key: "scale", labelKey: "background.scaleLabel", testID: "background-scale-slider", min: 0.5, max: 2.5, step: 0.1 },
  { key: "speed", labelKey: "background.speedLabel", testID: "background-speed-slider", min: 0, max: 2, step: 0.1 },
]);
