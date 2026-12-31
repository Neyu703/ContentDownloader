import type { ThemeColors } from "../theme/colors";

export function makePlaylistStyles(colors: ThemeColors) {
  return {
    playlistTools: {
      flexDirection: "row",
      flexWrap: "wrap",
      columnGap: 8,
      marginHorizontal: -8,
    },
    playlistHint: {
      color: colors.textSecondary,
      fontSize: 14,
      paddingBottom: 8,
    },
    playlistEntryList: {
      flex: 1,
    },
    playlistEntryRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      minHeight: 60,
      paddingVertical: 6,
    },
    playlistEntryThumbnail: {
      width: 72,
      height: 41,
      borderRadius: 6,
      backgroundColor: colors.border,
    },
    playlistEntryInfo: {
      flex: 1,
      gap: 2,
    },
    playlistEntryTitle: {
      color: colors.textPrimary,
      fontSize: 14,
      lineHeight: 19,
    },
    playlistLoadError: {
      alignItems: "flex-start",
      gap: 12,
      paddingVertical: 12,
    },
    playlistLoadingMore: {
      paddingVertical: 16,
    },
  } as const;
}
