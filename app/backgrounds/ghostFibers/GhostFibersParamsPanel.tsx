import { createParamsPanel } from "../createParamsPanel";
import { GLOW_COLOR_PRESETS, LINE_COLOR_PRESETS, type GhostFibersParams } from "./ghostFibersParams";

export const GhostFibersParamsPanel = createParamsPanel<GhostFibersParams>([
  { key: "lineColor", labelKey: "background.lineColorLabel", options: LINE_COLOR_PRESETS },
  { key: "glowColor", labelKey: "background.glowColorLabel", options: GLOW_COLOR_PRESETS },
  { key: "scale", labelKey: "background.scaleLabel", testID: "background-scale-slider", min: 0.5, max: 4, step: 0.1 },
  { key: "speed", labelKey: "background.speedLabel", testID: "background-speed-slider", min: 0, max: 1, step: 0.05 },
  { key: "layers", labelKey: "background.layersLabel", testID: "background-layers-slider", min: 1, max: 10, step: 1 },
  {
    key: "rotationSpeed",
    labelKey: "background.rotationSpeedLabel",
    testID: "background-rotation-speed-slider",
    min: 0,
    max: 1,
    step: 0.05,
  },
]);
