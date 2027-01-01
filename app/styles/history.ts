import { RADIUS_PANEL } from "./layout";
import type { ThemeColors } from "../theme/colors";

export function makeHistoryStyles(colors: ThemeColors) {
  return {
    historyHeader: {
      gap: 16,
      paddingBottom: 16,
    },
    historyTitleRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      minHeight: 44,
      marginRight: -8,
    },
    historyTitleActions: {
      flexDirection: "row",
      alignItems: "center",
    },
    // A desktop window: the whole width, with the search field not stretched over it.
    historyColumnDesktop: {
      maxWidth: "100%",
    },
    historyHeaderDesktop: {
      width: "100%",
      maxWidth: 640,
    },
    historyEmptyDesktop: {
      flexGrow: 1,
      justifyContent: "center",
    },
    // The space between the tiles is their own padding, so that a share of the width is exact in every row.
    historyTiles: {
      marginHorizontal: -6,
    },
    historyTile: {
      flex: 1,
      paddingHorizontal: 6,
    },
    // Room for a title of two lines, so that the tiles of a row are equally high.
    historyTileHeader: {
      minHeight: 58,
    },
    historyEntryTile: {
      borderRadius: RADIUS_PANEL,
      marginBottom: 12,
    },
    historyList: {
      gap: 0,
    },
    // So that the last entries can be scrolled clear of the selection bar.
    historyListAboveBar: {
      paddingBottom: 104,
    },
    // Entries share one panel, so only the outer ones are round.
    historyEntry: {
      backgroundColor: colors.surface,
      overflow: "hidden",
    },
    historyEntryFirst: {
      borderTopLeftRadius: RADIUS_PANEL,
      borderTopRightRadius: RADIUS_PANEL,
    },
    historyEntryLast: {
      borderBottomLeftRadius: RADIUS_PANEL,
      borderBottomRightRadius: RADIUS_PANEL,
    },
    // Card and checkbox side by side while entries are being selected.
    historySelectable: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    historySelected: {
      backgroundColor: colors.accentSelected,
    },
    chipRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    historyUndo: {
      position: "absolute",
      left: 16,
      right: 16,
      bottom: 16,
      alignItems: "center",
      pointerEvents: "box-none",
    },
    historyUndoBar: {
      width: "100%",
      maxWidth: 608,
    },
  } as const;
}
