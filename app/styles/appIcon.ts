import type { ThemeColors } from "../theme/colors";
import { noSelect, RADIUS_PANEL } from "./layout";

const RING = 2;
const RING_GAP = 2;
/** The pictures round their own corners by this share of their width, see assets/icon-source/generate.mjs. */
const PICTURE_ROUNDING = 0.22;
const TILE_PICTURE = 56;
const HOME_PICTURE = 60;

/** Stand-ins for a light and a dark home screen, the same in every theme of the app. */
const HOME_SCREENS = {
  light: { ground: "#eceaf1", neighbour: "#d3cfdd", text: "#17131f" },
  dark: { ground: "#121017", neighbour: "#2e2a38", text: "#f4f2f8" },
};

export function makeAppIconStyles(colors: ThemeColors) {
  return {
    appIconPage: {
      width: "100%",
      maxWidth: 480,
      gap: 24,
    },
    appIconHomes: {
      flexDirection: "row",
      gap: 12,
    },
    appIconHome: {
      flex: 1,
      gap: 8,
    },
    appIconHomeScreen: {
      paddingVertical: 20,
      borderRadius: RADIUS_PANEL,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      flexDirection: "row",
      justifyContent: "center",
      gap: 16,
      overflow: "hidden",
    },
    appIconHomeLight: { backgroundColor: HOME_SCREENS.light.ground },
    appIconHomeDark: { backgroundColor: HOME_SCREENS.dark.ground },
    appIconHomeEntry: {
      alignItems: "center",
      gap: 6,
    },
    appIconHomePicture: {
      width: HOME_PICTURE,
      height: HOME_PICTURE,
    },
    appIconNeighbour: {
      width: HOME_PICTURE,
      height: HOME_PICTURE,
      borderRadius: HOME_PICTURE * PICTURE_ROUNDING,
    },
    appIconNeighbourLight: { backgroundColor: HOME_SCREENS.light.neighbour },
    appIconNeighbourDark: { backgroundColor: HOME_SCREENS.dark.neighbour },
    appIconHomeName: {
      fontSize: 12,
      ...noSelect,
    },
    appIconHomeNameLight: { color: HOME_SCREENS.light.text },
    appIconHomeNameDark: { color: HOME_SCREENS.dark.text },
    appIconCaption: {
      color: colors.textSecondary,
      fontSize: 13,
      textAlign: "center",
      ...noSelect,
    },
    appIconSection: {
      gap: 12,
    },
    appIconSectionTitle: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: "600",
    },
    // Four in a row, so that motifs, variations and preview fit on one phone screen.
    appIconTiles: {
      flexDirection: "row",
      flexWrap: "wrap",
      rowGap: 12,
    },
    appIconTile: {
      width: "25%",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 2,
    },
    // The transparent border reserves the ring's space, so choosing an icon moves nothing.
    appIconRing: {
      padding: RING_GAP,
      borderWidth: RING,
      borderColor: "transparent",
      borderRadius: TILE_PICTURE * PICTURE_ROUNDING + RING_GAP + RING,
    },
    appIconRingChosen: {
      borderColor: colors.accentText,
    },
    appIconTilePicture: {
      width: TILE_PICTURE,
      height: TILE_PICTURE,
    },
    appIconTileName: {
      color: colors.textPrimary,
      fontSize: 12,
      textAlign: "center",
      ...noSelect,
    },
    appIconTileNameChosen: {
      fontWeight: "600",
    },
  } as const;
}
