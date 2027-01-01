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
  /** Has to stay the same object between renders. */
  actions: HistoryRowActions;
}) {
  const styles = useStyles();
  return (
    <Fold isOpen={!isLeaving} startsOpen={!isRestored} onClosed={() => actions.onRemoved(entry)}>
      <View style={[styles.historyEntry, isFirst && styles.historyEntryFirst, isLast && styles.historyEntryLast]}>
        {!isFirst && <View style={styles.settingsSeparator} />}
        <HistoryEntryCard
          entry={entry}
          isSubmitting={isSubmitting}
          isLocked={isLocked}
          isSelected={isSelected}
          onRedownload={() => actions.onRedownload(entry)}
          onTogglePin={() => actions.onTogglePin(entry)}
          onRemove={() => actions.onRemove(entry)}
          onOpenActions={() => actions.onOpenActions(entry)}
          onSelect={() => actions.onSelect(entry)}
        />
      </View>
    </Fold>
  );
});
