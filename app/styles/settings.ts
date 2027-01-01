import { StyleSheet } from "react-native";
import type { ThemeColors } from "../theme/colors";
import { noSelect } from "./layout";

/** A page title is large already; growing further would break its longest word in two. */
export const MAX_TITLE_SCALE = 1.3;

const FRAME_BORDER = 2;
const FRAME_RADIUS = 12;
const ROW_PADDING = 16;

/** Over an animated background the page keeps a mostly opaque ground, so titles and hints stay readable. */
const PAGE_GROUND_ALPHA = "e6";

export function makeSettingsStyles(colors: ThemeColors, isBackgroundActive: boolean) {
  return {
    settingsPage: {
      flex: 1,
      flexDirection: "row",
      justifyContent: "center",
      backgroundColor: isBackgroundActive ? "transparent" : colors.background,
    },
    settingsColumn: {
      flex: 1,
      maxWidth: 640,
    },
    // The list next to an open page on wide windows.
    settingsColumnList: {
      flexGrow: 0,
      flexShrink: 0,
      flexBasis: 340,
    },
    // A desktop window: list at the left edge next to the sidebar, the open page takes more of the rest.
    settingsPageDesktop: {
      justifyContent: "flex-start",
      paddingHorizontal: 16,
      gap: 16,
    },
    settingsColumnListDesktop: {
      flexBasis: 380,
    },
    settingsColumnPageDesktop: {
      maxWidth: 960,
    },
    settingsColumnScroll: {
      flexGrow: 1,
    },
    settingsColumnContent: {
      backgroundColor: isBackgroundActive ? `${colors.background}${PAGE_GROUND_ALPHA}` : undefined,
      paddingHorizontal: 16,
      paddingTop: 24,
      paddingBottom: 24,
      gap: 24,
    },
    // The groups of the list, or the results of a search in their place.
    settingsResults: {
      gap: 24,
    },
    settingsColumnFill: {
      flexGrow: 1,
    },
    // Directly below the title, whose block already ends with the space between the two.
    settingsColumnJoined: {
      paddingTop: 0,
    },
    // An opening in the page's ground through which the running background shows.
    settingsWindow: {
      height: 180,
    },
    settingsTitle: {
      color: colors.textPrimary,
      fontSize: 30,
      lineHeight: 36,
      fontWeight: "700",
      letterSpacing: -0.5,
    },
    settingsBack: {
      flexDirection: "row",
      alignItems: "center",
      alignSelf: "flex-start",
      minHeight: 44,
      paddingRight: 12,
      marginLeft: -6,
      marginBottom: -16,
      marginTop: -12,
    },
    settingsBackText: {
      color: colors.accentText,
      fontSize: 16,
      ...noSelect,
    },
    settingsGroupTitle: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: "600",
      paddingHorizontal: ROW_PADDING,
    },
    settingsGroupFooter: {
      color: colors.textMuted,
      fontSize: 13,
      lineHeight: 18,
      paddingHorizontal: ROW_PADDING,
    },
    settingsSeparator: {
      height: StyleSheet.hairlineWidth,
      marginLeft: ROW_PADDING,
      backgroundColor: colors.borderStrong,
    },
    settingsRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      minHeight: 48,
      paddingHorizontal: ROW_PADDING,
      paddingVertical: 8,
    },
    settingsPanel: {
      padding: ROW_PADDING,
      gap: 16,
    },
    fileNameExample: {
      color: colors.textPrimary,
      fontSize: 16,
      lineHeight: 22,
    },
    gallery: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 16,
    },
    // Two pictures per row on a phone, more as the column grows.
    galleryCard: {
      flexGrow: 1,
      flexBasis: 140,
      maxWidth: 200,
      gap: 4,
    },
    // Invisible, keeps the pictures of a short last row as wide as the others.
    galleryFiller: {
      flexGrow: 1,
      flexBasis: 140,
      maxWidth: 200,
      height: 0,
    },
    // The transparent border reserves the ring's space, so choosing a picture moves nothing.
    galleryFrame: {
      padding: 2,
      borderWidth: FRAME_BORDER,
      borderColor: "transparent",
      borderRadius: FRAME_RADIUS + FRAME_BORDER + 2,
      marginBottom: 2,
    },
    galleryFrameChosen: {
      borderColor: colors.accentText,
    },
    galleryPreview: {
      aspectRatio: 1.6,
      borderRadius: FRAME_RADIUS,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      overflow: "hidden",
    },
    galleryTick: {
      position: "absolute",
      right: 10,
      bottom: 10,
      width: 22,
      height: 22,
      borderRadius: 11,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.accent,
    },
    galleryName: {
      color: colors.textPrimary,
      fontSize: 14,
      paddingHorizontal: 4,
      ...noSelect,
    },
    galleryNameChosen: {
      fontWeight: "600",
    },
    galleryHint: {
      color: colors.textMuted,
      fontSize: 12,
      paddingHorizontal: 4,
      ...noSelect,
    },
    backgroundNonePreview: {
      flex: 1,
      backgroundColor: colors.background,
    },
    galleryImage: {
      width: "100%",
      height: "100%",
    },
    palettePreview: {
      flex: 1,
      padding: 12,
      justifyContent: "center",
    },
    palettePreviewCard: {
      borderRadius: 8,
      borderWidth: 1,
      padding: 10,
      gap: 6,
    },
    palettePreviewTitle: {
      width: "70%",
      height: 6,
      borderRadius: 3,
    },
    palettePreviewText: {
      width: "45%",
      height: 5,
      borderRadius: 3,
    },
    palettePreviewRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginTop: 4,
    },
    palettePreviewButton: {
      flex: 1,
      height: 14,
      borderRadius: 5,
    },
    subscriptions: {
      gap: 16,
    },
    subscriptionHint: {
      color: colors.textMuted,
      fontSize: 14,
      lineHeight: 20,
    },
    subscriptionAdd: {
      gap: 8,
    },
    subscriptionCard: {
      gap: 8,
      padding: ROW_PADDING,
      borderRadius: FRAME_RADIUS,
      backgroundColor: colors.surface,
    },
    subscriptionHead: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
    },
    subscriptionTitle: {
      flexShrink: 1,
      color: colors.textPrimary,
      fontSize: 16,
      lineHeight: 22,
      fontWeight: "600",
    },
    subscriptionMeta: {
      color: colors.textMuted,
      fontSize: 13,
      lineHeight: 18,
    },
    palettePreviewDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
    },
  } as const;
}
