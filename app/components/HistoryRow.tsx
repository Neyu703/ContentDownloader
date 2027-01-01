import { memo } from "react";
import { View } from "react-native";
import { Fold } from "@neyu703/react-lib/native";
import type { HistoryEntry } from "../lib/downloadHistory";
import { useStyles } from "../styles/useStyles";
import { HistoryEntryCard } from "./HistoryEntryCard";

export type HistoryRowActions = {
  onRedownload: (entry: HistoryEntry) => void;
  onTogglePin: (entry: HistoryEntry) => void;
  onOpenActions: (entry: HistoryEntry) => void;
  onSelect: (entry: HistoryEntry) => void;
  /** The user wants it gone: the row starts folding up. */
  onRemove: (entry: HistoryEntry) => void;
  /** The row has folded up. */
  onRemoved: (entry: HistoryEntry) => void;
};

/** One entry of the history list. Memoised: the list renders all of its rows again for every batch it adds. */
export const HistoryRow = memo(function HistoryRow({
  entry,
  isFirst,
  isLast,
  isLeaving,
  isRestored,
  isSubmitting,
  isLocked,
  isSelected,
  tileColumns,
  actions,
}: {
  entry: HistoryEntry;
  isFirst: boolean;
  isLast: boolean;
  isLeaving: boolean;
  /** Came back through undo, so it folds in. */
  isRestored: boolean;
  isSubmitting: boolean;
  isLocked: boolean;
  /** Set while entries are being selected. */
  isSelected?: boolean;
  /** Desktop: the entry is a tile of its own in a grid of this many columns. */
  tileColumns?: number;
  /** Has to stay the same object between renders. */
  actions: HistoryRowActions;
}) {
  const styles = useStyles();
  const isTile = tileColumns !== undefined;
  const row = (
    <Fold isOpen={!isLeaving} startsOpen={!isRestored} onClosed={() => actions.onRemoved(entry)}>
      <View
        style={[
          styles.historyEntry,
          isFirst && styles.historyEntryFirst,
          isLast && styles.historyEntryLast,
          isTile && styles.historyEntryTile,
        ]}
      >
        {!isFirst && !isTile && <View style={styles.settingsSeparator} />}
        <HistoryEntryCard
          entry={entry}
          isSubmitting={isSubmitting}
          isLocked={isLocked}
          isSelected={isSelected}
          isTile={isTile}
          onRedownload={() => actions.onRedownload(entry)}
          onTogglePin={() => actions.onTogglePin(entry)}
          onRemove={() => actions.onRemove(entry)}
          onOpenActions={() => actions.onOpenActions(entry)}
          onSelect={() => actions.onSelect(entry)}
        />
      </View>
    </Fold>
  );
  // The share of the width is fixed, so that the tiles of a short last row are as wide as the others.
  return isTile ? <View style={[styles.historyTile, { maxWidth: `${100 / tileColumns}%` }]}>{row}</View> : row;
});
