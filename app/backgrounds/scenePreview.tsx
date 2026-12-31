import { Image, type ImageSourcePropType } from "react-native";
import { useStyles } from "../styles/useStyles";

// Taken from the running backgrounds at their default settings; Metro needs each path written out.
const PREVIEW_IMAGES: Record<string, ImageSourcePropType> = {
  aeroShards: require("./previews/aeroShards.webp"),
  ghostFibers: require("./previews/ghostFibers.webp"),
  horizon: require("./previews/horizon.webp"),
  aurora: require("./previews/aurora.webp"),
  starfield: require("./previews/starfield.webp"),
  contour: require("./previews/contour.webp"),
  silk: require("./previews/silk.webp"),
  shards: require("./previews/shards.webp"),
  fibres: require("./previews/fibres.webp"),
  rain: require("./previews/rain.webp"),
  tunnel: require("./previews/tunnel.webp"),
  lava: require("./previews/lava.webp"),
  circuit: require("./previews/circuit.webp"),
  crystal: require("./previews/crystal.webp"),
  deepsea: require("./previews/deepsea.webp"),
  galaxy: require("./previews/galaxy.webp"),
  ripples: require("./previews/ripples.webp"),
};

/** Gallery picture of an animated background. */
export function scenePreview(id: string) {
  return function ScenePreview() {
    const styles = useStyles();
    return <Image source={PREVIEW_IMAGES[id]} style={styles.galleryImage} resizeMode="cover" accessible={false} />;
  };
}
