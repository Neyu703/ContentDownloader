import { Platform, type TextStyle } from "react-native";
import { RADIUS_MD } from "./layout";
import type { ThemeColors } from "../theme/colors";

// Mutable, because React Native does not take a readonly list here.
const TABULAR: TextStyle["fontVariant"] = ["tabular-nums"];

/** `scale` comes from the user's "Job-Karten-Größe" display preference (default 1 = unchanged). */
export function makeJobCardStyles(colors: ThemeColors, scale = 1) {
  return {
    downloadsHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      minHeight: 52,
      paddingLeft: 16,
      paddingRight: 8,
    },
    // Desktop: down to the end of the window.
    downloadsFill: {
      flexGrow: 1,
    },
    downloadsDropZone: {
      flexGrow: 1,
      justifyContent: "center",
      margin: 16,
      marginTop: 0,
      borderWidth: 1.5,
      borderStyle: "dashed",
      borderColor: colors.borderStrong,
      borderRadius: 12,
    },
    downloadsTitle: {
      color: colors.textPrimary,
      fontSize: 17,
      fontWeight: "700",
    },
    downloadsActions: {
      flexDirection: "row",
      flexWrap: "wrap",
      columnGap: 8,
      paddingHorizontal: 8,
      paddingBottom: 4,
    },
    downloadsFooter: {
      gap: 8,
      paddingHorizontal: 8,
      paddingBottom: 8,
    },
    jobCard: {
      padding: 16 * scale,
      gap: 12 * scale,
    },
    jobHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12 * scale,
    },
    // The cancel icon's target is larger than its drawing.
    jobHeaderAction: {
      marginRight: -12,
    },
    jobThumbnail: {
      width: 80 * scale,
      height: 45 * scale,
      borderRadius: 8,
      backgroundColor: colors.border,
    },
    jobHeaderInfo: {
      flex: 1,
      gap: 2,
    },
    jobTitle: {
      color: colors.textPrimary,
      fontWeight: "600",
      fontSize: 15 * scale,
      lineHeight: 20 * scale,
    },
    // A finished download can be renamed before it is saved. Combined with jobTitle.
    jobTitleInputExtra: {
      minWidth: 0,
      borderBottomWidth: 1,
      borderBottomColor: colors.textFaint,
      paddingVertical: 4,
    },
    jobMeta: {
      color: colors.textSecondary,
      fontSize: 13 * scale,
    },
    jobActions: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
    },
    // Pushed to the end of the row; the icons' targets are larger than their drawings.
    jobIconActions: {
      flexDirection: "row",
      marginLeft: "auto",
      marginRight: -11,
    },
    jobResult: {
      gap: 12 * scale,
    },
    jobError: {
      gap: 4,
    },
    jobErrorDetails: {
      color: colors.textSecondary,
      fontSize: 13,
      lineHeight: 18,
      paddingVertical: 4,
    },
    jobErrorActions: {
      flexDirection: "row",
      flexWrap: "wrap",
      columnGap: 8,
      marginLeft: -8,
    },
    jobProgress: {
      gap: 6 * scale,
    },
    jobProgressRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    jobProgressBar: {
      flex: 1,
      gap: 6 * scale,
    },
    // As far right as the button above it.
    jobProgressAction: {
      marginVertical: -6,
      marginRight: -12,
    },
    statusRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      minHeight: 24 * scale,
    },
    statusText: {
      flex: 1,
      // A browser would not break a long word, such as an address, otherwise.
      minWidth: 0,
      color: colors.textPrimary,
      fontSize: 14 * scale,
    },
    // Figures of one width, so that the counting does not jitter.
    statusFigures: {
      color: colors.textSecondary,
      fontSize: 13 * scale,
      fontVariant: TABULAR,
    },
    statusPercent: {
      color: colors.textPrimary,
      fontSize: 14 * scale,
      fontWeight: "600",
      fontVariant: TABULAR,
    },
    // The empty bar of a paused or waiting download; it matches the library's ProgressBar.
    progressTrack: {
      width: "100%",
      height: 6 * scale,
      borderRadius: 3 * scale,
      backgroundColor: colors.border,
      overflow: "hidden",
    },
    debugBox: {
      width: "100%",
      backgroundColor: colors.inputBackground,
      borderRadius: RADIUS_MD,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 10 * scale,
      gap: 4,
      marginTop: 6,
    },
    debugLine: {
      color: colors.textMuted,
      fontSize: 12 * scale,
      fontFamily: Platform.OS === "web" ? "monospace" : undefined,
    },
    jobColumns: {
      flexDirection: "row",
      columnGap: 32,
    },
    jobColumn: {
      flex: 1,
      minWidth: 0,
    },
    jobGroupToggle: {
      flex: 1,
    },
    // Set off from the downloads around the playlist.
    jobGroupEntries: {
      marginLeft: 16,
      borderLeftWidth: 2,
      borderLeftColor: colors.border,
    },
  } as const;
}
