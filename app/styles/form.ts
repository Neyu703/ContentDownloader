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
    // Holds the text field and its button; the frame and the focus ring belong to both.
    field: {
      flexDirection: "row",
      alignItems: "center",
      borderWidth: 1,
      borderColor: colors.textFaint,
      borderRadius: RADIUS_FIELD,
      backgroundColor: colors.inputBackground,
      paddingRight: 4,
    },
    // Border and outline together read as one 2 px ring.
    fieldFocused: {
      borderColor: colors.accentText,
      ...Platform.select({ web: { outlineStyle: "solid" as const, outlineWidth: 1, outlineColor: colors.accentText }, default: {} }),
    },
    fieldIcon: {
      marginLeft: 14,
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
    // Folding parts bring their own space, so that it folds with them.
    foldedBelow: {
      paddingTop: 12,
    },
    foldedAbove: {
      paddingBottom: 16,
    },
    formControls: {
      marginTop: 12,
      gap: 12,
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
