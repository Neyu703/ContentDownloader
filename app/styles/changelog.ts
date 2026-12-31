import type { ThemeColors } from "../theme/colors";

export function makeChangelogStyles(colors: ThemeColors) {
  return {
    changelogList: {
      flex: 1,
    },
    changelogEntry: {
      marginBottom: 24,
      gap: 4,
    },
    changelogVersion: {
      color: colors.textPrimary,
      fontWeight: "700",
      fontSize: 15,
    },
    changelogLine: {
      color: colors.textSecondary,
      fontSize: 14,
      lineHeight: 20,
    },
  } as const;
}
