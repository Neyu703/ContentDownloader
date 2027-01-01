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
  mesh: require("./previews/mesh.webp"),
  veil: require("./previews/veil.webp"),
  blinds: require("./previews/blinds.webp"),
  plasma: require("./previews/plasma.webp"),
  dots: require("./previews/dots.webp"),
  grid: require("./previews/grid.webp"),
  tiles: require("./previews/tiles.webp"),
  beams: require("./previews/beams.webp"),
  pillar: require("./previews/pillar.webp"),
  radar: require("./previews/radar.webp"),
  prism: require("./previews/prism.webp"),
  particles: require("./previews/particles.webp"),
  orb: require("./previews/orb.webp"),
  bubbles: require("./previews/bubbles.webp"),
  terminal: require("./previews/terminal.webp"),
  dither: require("./previews/dither.webp"),
  crt: require("./previews/crt.webp"),
  hyperspeed: require("./previews/hyperspeed.webp"),
  swirl: require("./previews/swirl.webp"),
  heat: require("./previews/heat.webp"),
  metal: require("./previews/metal.webp"),
  ferro: require("./previews/ferro.webp"),
  ink: require("./previews/ink.webp"),
  waves: require("./previews/waves.webp"),
  patterns: require("./previews/patterns.webp"),
  spiral: require("./previews/spiral.webp"),
  needles: require("./previews/needles.webp"),
  threads: require("./previews/threads.webp"),
};

/** Gallery picture of an animated background. */
export function scenePreview(id: string) {
  return function ScenePreview() {
    const styles = useStyles();
    return <Image source={PREVIEW_IMAGES[id]} style={styles.galleryImage} resizeMode="cover" accessible={false} />;
  };
}
