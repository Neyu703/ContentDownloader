import type { ThemeColors } from "../theme/colors";

export function makeCookieImportStyles(colors: ThemeColors) {
  return {
    cookieImportStep: {
      color: colors.textSecondary,
      fontSize: 14,
      lineHeight: 20,
    },
    cookieImportLinksRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      marginLeft: -8,
    },
    cookieImportSite: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    cookieImportSiteName: {
      flexShrink: 1,
      color: colors.textPrimary,
      fontSize: 15,
    },
    cookieImportDropZone: {
      alignItems: "center",
      gap: 4,
      borderWidth: 1.5,
      borderStyle: "dashed",
      borderColor: colors.borderStrong,
      borderRadius: 14,
      backgroundColor: colors.surfaceVariant,
      paddingVertical: 22,
      paddingHorizontal: 16,
    },
    // Only ever applied on web (native has no dragOver event to trigger it) — a visual cue that
    // the drop zone is armed while a dragged file is over it.
    cookieImportDropZoneActive: {
      borderColor: colors.accent,
      backgroundColor: colors.accentSelected,
    },
    cookieImportDropHint: {
      color: colors.textSecondary,
      fontWeight: "600",
      fontSize: 14,
    },
    cookieImportDropOr: {
      color: colors.textMuted,
      fontSize: 12,
      marginVertical: 4,
    },
  } as const;
}
