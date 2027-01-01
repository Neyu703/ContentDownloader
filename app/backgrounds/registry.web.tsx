import type { ComponentType } from "react";
import AeroShards from "./aeroShards/AeroShards";
import { AeroShardsParamsPanel } from "./aeroShards/AeroShardsParamsPanel";
import { AERO_SHARDS_DEFAULT_PARAMS, type AeroShardsParams } from "./aeroShards/aeroShardsParams";
import GhostFibers from "./ghostFibers/GhostFibers";
import { GhostFibersParamsPanel } from "./ghostFibers/GhostFibersParamsPanel";
import { GHOST_FIBERS_DEFAULT_PARAMS, type GhostFibersParams } from "./ghostFibers/ghostFibersParams";
import { gradientDefinitions } from "./gradients/definitions";
import { ownPictureDefinition } from "./ownPicture/definition";
import { scenePreview } from "./scenePreview";
import { shaderSceneDefinitions } from "./shaderScenes/definitions";
import type { BackgroundDefinition } from "./types";

/** A vendored component that takes its params as single props, under the registry's uniform `{ params }` shape. */
function vendoredDefinition<Params extends object>(
  id: "aeroShards" | "ghostFibers",
  labelKey: string,
  Component: ComponentType<Params>,
  ParamsPanel: BackgroundDefinition<Params>["ParamsPanel"],
  defaultParams: Params,
): BackgroundDefinition<Params> {
  const component = ({ params }: { params: Params }) => <Component {...params} />;
  return { id, labelKey, component, Preview: scenePreview(id), ParamsPanel, defaultParams };
}

const aeroShardsDefinition = vendoredDefinition<AeroShardsParams>(
  "aeroShards",
  "background.aeroShardsName",
  AeroShards,
  AeroShardsParamsPanel,
  AERO_SHARDS_DEFAULT_PARAMS,
);

const ghostFibersDefinition = vendoredDefinition<GhostFibersParams>(
  "ghostFibers",
  "background.ghostFibersName",
  GhostFibers,
  GhostFibersParamsPanel,
  GHOST_FIBERS_DEFAULT_PARAMS,
);

// Widened once, at this single boundary, so every entry in the shared registry array can share
// one BackgroundDefinition type regardless of each background's own params shape. Safe because
// consumers always look a definition up by id and use its component/ParamsPanel/defaultParams
// together, never mix-and-matched across entries.
export const backgroundRegistry: BackgroundDefinition[] = [
  ownPictureDefinition,
  aeroShardsDefinition as unknown as BackgroundDefinition,
  ghostFibersDefinition as unknown as BackgroundDefinition,
  ...(shaderSceneDefinitions as unknown as BackgroundDefinition[]),
  ...gradientDefinitions,
];
