import type { ThemeColors } from "../theme/colors";
import { noSelect, RADIUS_FIELD, RADIUS_PANEL } from "./layout";

/** Buttons, notices, empty states and dialogs, shared by every screen. */
export function makeControlStyles(colors: ThemeColors) {
  return {
    action: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      minHeight: 44,
      paddingHorizontal: 16,
      borderRadius: RADIUS_FIELD,
    },
    actionPrimary: {
      backgroundColor: colors.accent,
    },
    buttonDisabled: {
      backgroundColor: colors.buttonDisabled,
    },
    actionTinted: {
      backgroundColor: colors.accentSelected,
    },
    // Less padding, so that its text lines up with what is around it.
    actionPlain: {
      paddingHorizontal: 8,
    },
    actionLocked: {
      opacity: 0.5,
    },
    actionText: {
      flexShrink: 1,
      fontWeight: "600",
      ...noSelect,
    },
    linkText: {
      flexShrink: 1,
      color: colors.accentText,
      fontSize: 15,
      textDecorationLine: "underline",
      ...noSelect,
    },
    iconButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
    },
    notice: {
      flexDirection: "row",
      gap: 8,
    },
    noticeText: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 14,
      lineHeight: 19,
    },
    emptyState: {
      alignItems: "center",
      gap: 8,
      paddingVertical: 32,
      paddingHorizontal: 24,
    },
    emptyStateTitle: {
      color: colors.textPrimary,
      fontSize: 17,
      fontWeight: "600",
      textAlign: "center",
    },
    emptyStateHint: {
      maxWidth: 320,
      color: colors.textSecondary,
      fontSize: 14,
      lineHeight: 20,
      textAlign: "center",
      marginBottom: 4,
    },
    shareSheetLink: {
      color: colors.textSecondary,
      fontSize: 15,
      lineHeight: 21,
      marginBottom: 4,
    },
    shareSheetChoice: {
      minHeight: 52,
    },
    overlayBackdrop: {
      position: "absolute",
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
      backgroundColor: colors.overlay,
    },
    overlayFill: {
      flex: 1,
    },
    overlayArea: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: 24,
    },
    overlayAreaSheet: {
      justifyContent: "flex-end",
      padding: 0,
    },
    dialog: {
      width: "100%",
      maxWidth: 480,
      maxHeight: "88%",
      backgroundColor: colors.surface,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: colors.border,
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 16,
    },
    dialogTall: {
      height: "88%",
    },
    dialogSheet: {
      maxWidth: "100%",
      borderWidth: 0,
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
    },
    dialogBody: {
      flexShrink: 1,
    },
    dialogBodyTall: {
      flex: 1,
      gap: 8,
    },
    dialogHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      minHeight: 52,
      // The close icon sits in a larger target; this puts its drawing on the edge.
      marginRight: -10,
    },
    dialogTitle: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 20,
      lineHeight: 26,
      fontWeight: "700",
    },
    dialogScroll: {
      flexGrow: 0,
    },
    dialogContent: {
      gap: 12,
      paddingBottom: 4,
    },
    panel: {
      backgroundColor: colors.surface,
      borderRadius: RADIUS_PANEL,
      overflow: "hidden",
    },
  } as const;
}
