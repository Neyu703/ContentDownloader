import { colorPresets } from "../colorPresets";

// Curated subset of GhostFibersProps (see GhostFibers.tsx) — every other prop stays at the
// component's own default. Values/labels mirror reactbits.dev's own defaults exactly.
export interface GhostFibersParams {
  lineColor: string;
  glowColor: string;
  speed: number;
  scale: number;
  layers: number;
  rotationSpeed: number;
}

export const GHOST_FIBERS_DEFAULT_PARAMS: GhostFibersParams = {
  lineColor: "#140E35",
  glowColor: "#3437A0",
  speed: 0.2,
  scale: 2,
  layers: 4,
  rotationSpeed: 0.25,
};

export const LINE_COLOR_PRESETS = colorPresets(["#140E35", "#0B1F3A", "#0B2E1A", "#3A0B10", "#3A1D0B", "#F5F5F5"]);

export const GLOW_COLOR_PRESETS = colorPresets(["#3437A0", "#3B82F6", "#22C55E", "#EF4444", "#F97316", "#FFFFFF"]);
