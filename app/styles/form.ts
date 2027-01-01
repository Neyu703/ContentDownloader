import { Platform } from "react-native";
import { noSelect, RADIUS_FIELD } from "./layout";
import type { ThemeColors } from "../theme/colors";

/** `scale` comes from the "form size" display preference and only concerns the form on Home. */
export function makeFormStyles(colors: ThemeColors, scale = 1) {
  return {
    // Covers the page while a link is dragged over the window; lets the drop through.
    dropOverlay: {
      position: "absolute",
      top: 8,
      right: 8,
      bottom: 8,
      left: 8,
      alignItems: "center",
      justifyContent: "center",
      padding: 16,
      borderWidth: 2,
      borderStyle: "dashed",
      borderColor: colors.accent,
      borderRadius: RADIUS_FIELD,
      backgroundColor: colors.surfaceVariant,
      opacity: 0.94,
      pointerEvents: "none",
    },
    dropOverlayText: {
      color: colors.textPrimary,
      fontSize: 18,
      fontWeight: "600",
      textAlign: "center",
      ...noSelect,
    },
    form: {
      padding: 16,
    },
    fieldInput: {
      flex: 1,
      // A web <input> has a width of its own and would stick out of a narrow dialog.
      minWidth: 0,
      minHeight: 48,
      paddingHorizontal: 14,
      paddingVertical: 12,
      color: colors.textPrimary,
      // 16px keeps iOS Safari from zooming into the field.
      fontSize: 16,
      lineHeight: 22,
      ...Platform.select({ web: { outlineStyle: "none" as "solid", resize: "none" }, default: {} }),
    },
    // Home's link field: grows with the form size, and a long link stays on its line.
    linkInput: {
      minHeight: 52 * scale,
      paddingVertical: 15 * scale,
      fontSize: 16 * scale,
      lineHeight: 22 * scale,
      maxHeight: 140 * scale,
      ...Platform.select({ web: { whiteSpace: "pre", overflowX: "hidden" } as object, default: {} }),
    },
    labelledField: {
      gap: 6,
    },
    fieldLabel: {
      color: colors.textSecondary,
      fontSize: 13,
      fontWeight: "600",
    },
    // Folding parts bring their own space, so that it folds with them.
    foldedBelow: {
      paddingTop: 12,
    },
    foldedAbove: {
      paddingBottom: 16,
    },
    searchActions: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      paddingTop: 12,
    },
    formControls: {
      marginTop: 12,
      gap: 12,
    },
    // A row brings its own inset, which the panel has already.
    formSwitch: {
      marginTop: 4,
      marginHorizontal: -16,
    },
    presetRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    preset: {
      minHeight: 40 * scale,
      maxWidth: "100%",
      justifyContent: "center",
      paddingHorizontal: 14,
      borderRadius: 20 * scale,
      borderWidth: 1,
      borderColor: colors.border,
      backgroundColor: colors.surfaceVariant,
    },
    presetActive: {
      borderColor: colors.accent,
      backgroundColor: colors.accentSelected,
    },
    presetText: {
      color: colors.textPrimary,
      fontSize: 14 * scale,
      fontWeight: "600",
      ...noSelect,
    },
    presetTextActive: {
      color: colors.accentText,
    },
    clipTimes: {
      flexDirection: "row",
      gap: 12,
    },
    clipTime: {
      flex: 1,
      gap: 6,
    },
    clipTimeLabel: {
      color: colors.textSecondary,
      fontSize: 13 * scale,
    },
    serverNotice: {
      gap: 8,
    },
    serverNoticeText: {
      color: colors.textSecondary,
      fontSize: 14,
      lineHeight: 20,
    },
    serverNoticeActions: {
      flexDirection: "row",
      flexWrap: "wrap",
      alignItems: "center",
      gap: 8,
    },
    previewCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    previewThumbnail: {
      width: 112,
      height: 63,
      borderRadius: 8,
      backgroundColor: colors.border,
    },
    previewInfo: {
      flex: 1,
      minHeight: 63,
      justifyContent: "center",
      gap: 4,
    },
    previewTitle: {
      color: colors.textPrimary,
      fontWeight: "600",
      fontSize: 15,
      lineHeight: 20,
    },
    // The button's own padding would otherwise indent its icon.
    thumbnailSave: {
      alignItems: "flex-start",
      marginLeft: -8,
    },
    previewMeta: {
      color: colors.textSecondary,
      fontSize: 13,
    },
  } as const;
}
