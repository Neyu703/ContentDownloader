import { noSelect, RADIUS_FIELD, RADIUS_PANEL } from "./layout";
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
    chip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      minHeight: 36,
      maxWidth: "100%",
      paddingLeft: 14,
      paddingRight: 10,
      borderRadius: 18,
      backgroundColor: colors.accentSelected,
    },
    chipText: {
      flexShrink: 1,
      color: colors.accentText,
      fontSize: 14,
      fontWeight: "600",
      ...noSelect,
    },
    selectionBar: {
      flexDirection: "row",
      padding: 4,
      backgroundColor: colors.surfaceVariant,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      borderRadius: RADIUS_PANEL,
    },
    selectionAction: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      gap: 2,
      minHeight: 56,
      paddingHorizontal: 4,
    },
    selectionActionText: {
      color: colors.accentText,
      fontSize: 12,
      fontWeight: "600",
      ...noSelect,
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
    // Stays until undone, replaced by the next removal, or the tab is left: no timer that could
    // take it away before it is read.
    undoBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 12,
      paddingVertical: 4,
      paddingLeft: 16,
      paddingRight: 8,
      backgroundColor: colors.surfaceVariant,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      borderRadius: RADIUS_FIELD,
    },
    undoBarText: {
      flex: 1,
      color: colors.textPrimary,
      fontSize: 14,
    },
  } as const;
}
