import { gradientDefinitions } from "./gradients/definitions";
import { ownPictureDefinition } from "./ownPicture/definition";
import type { BackgroundDefinition } from "./types";

// Android has no WebGPU, and shaders would drain the battery: only the still gradients are offered
// here. Nothing in this file imports the animated ones, so they never reach the native bundle.
export const backgroundRegistry: BackgroundDefinition[] = [ownPictureDefinition, ...gradientDefinitions];
