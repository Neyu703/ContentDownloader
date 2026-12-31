import { Platform, StyleSheet } from "react-native";
import type { ThemeColors } from "../theme/colors";
import { noSelect } from "./layout";

const GROUP_RADIUS = 14;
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
    settingsGroup: {
      gap: 8,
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
    settingsGroupBody: {
      backgroundColor: colors.surface,
      borderRadius: GROUP_RADIUS,
      overflow: "hidden",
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
    settingsRowActive: {
      backgroundColor: colors.accentSelected,
    },
    settingsRowDisabled: {
      opacity: 0.5,
    },
    settingsIconTile: {
      width: 30,
      height: 30,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    settingsRowLabel: {
      flexGrow: 1,
      flexShrink: 1,
      color: colors.textPrimary,
      fontSize: 16,
      ...noSelect,
    },
    settingsRowAction: {
      color: colors.accentText,
    },
    settingsRowValue: {
      flexShrink: 1,
      maxWidth: "55%",
      color: colors.textSecondary,
      fontSize: 15,
      ...noSelect,
    },
    settingsPanel: {
      padding: ROW_PADDING,
      gap: 16,
    },
    toggleTrack: {
      width: 50,
      height: 30,
      borderRadius: 15,
      padding: 3,
      // The muted text colour, not a hairline: an off switch has to be recognisable at 3:1.
      borderWidth: 1,
      borderColor: colors.textMuted,
      backgroundColor: colors.surfaceVariant,
    },
    toggleTrackOn: {
      backgroundColor: colors.accent,
      borderColor: colors.accent,
    },
    toggleKnob: {
      width: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: colors.textMuted,
    },
    toggleKnobOn: {
      backgroundColor: colors.onAccent,
    },
    segmented: {
      flexDirection: "row",
      padding: 3,
      borderRadius: 11,
      backgroundColor: colors.border,
    },
    segment: {
      flex: 1,
      minHeight: 40,
      paddingHorizontal: 8,
      borderRadius: 8,
      alignItems: "center",
      justifyContent: "center",
    },
    segmentMarker: {
      position: "absolute",
      top: 3,
      bottom: 3,
      left: 3,
      borderRadius: 8,
      backgroundColor: colors.accent,
    },
    segmentText: {
      color: colors.textPrimary,
      fontSize: 14,
      // The marker reaches the new option a moment after the press.
      ...Platform.select({ web: { transitionProperty: "color", transitionDuration: "200ms" }, default: {} }),
      ...noSelect,
    },
    segmentTextChosen: {
      color: colors.onAccent,
      fontWeight: "600",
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
    appIconPreview: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.surfaceVariant,
    },
    appIconPicture: {
      width: 60,
      height: 60,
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
    palettePreviewDot: {
      width: 10,
      height: 10,
      borderRadius: 5,
    },
  } as const;
}
