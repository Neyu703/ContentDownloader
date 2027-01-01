import type { ThemeColors } from "../theme/colors";

export function makeBookmarkletStyles(colors: ThemeColors) {
  return {
    bookmarkletRow: {
      flexDirection: "row",
    },
    /** Looks like something to grab, not like a button to press. */
    bookmarklet: {
      color: colors.textPrimary,
      borderColor: colors.textSecondary,
      borderWidth: 1,
      borderStyle: "dashed",
      borderRadius: 14,
      paddingHorizontal: 16,
      paddingVertical: 12,
      fontSize: 15,
      fontWeight: "600",
      cursor: "grab",
    },
  } as const;
}
