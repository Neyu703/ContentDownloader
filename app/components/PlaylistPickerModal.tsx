import { useEffect, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import type { MediaFormat, PlaylistInfo } from "../downloader/types";
import { countSelectedEntries, countUnloadedEntries, isAllPlaylistEntriesSelected, playlistConfirmLabel } from "../lib/format";
import { fold } from "../lib/historySearch";
import { useStyles } from "../styles/useStyles";
import { displayTitle } from "../lib/title";
import { Button } from "./Button";
import { Notice } from "./Notice";
import { OverlayModal } from "./OverlayModal";
import { PlaylistEntryRow } from "./PlaylistEntryRow";
import { SearchField } from "./SearchField";

export interface PlaylistPickerViewState {
  info: PlaylistInfo;
  /** Keyed by entry index, not entry.id — see the comment on PlaylistPickerState in usePlaylistPicker.ts. */
  selected: Set<number>;
  isRestSelected: boolean;
  known: ReadonlySet<number>;
  isSkippingKnown: boolean;
  isLoadingMore: boolean;
  hasLoadError: boolean;
  isConfirming: boolean;
  noMorePages: boolean;
}

export function PlaylistPickerModal({
  picker,
  format,
  onToggleEntry,
  onToggleAll,
  onToggleSkipKnown,
  onSelectOnly,
  onLoadMore,
  onConfirm,
  onCancel,
}: {
  picker: PlaylistPickerViewState | null;
  format: MediaFormat;
  onToggleEntry: (index: number) => void;
  onToggleAll: () => void;
  onToggleSkipKnown: () => void;
  /** Selects exactly these entries. */
  onSelectOnly: (indexes: number[]) => void;
  onLoadMore: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const [query, setQuery] = useState("");
  // null unless a range is being picked; `first` is missing until its first entry was tapped.
  const [range, setRange] = useState<{ first?: number } | null>(null);
  const selectedCount = picker ? countSelectedEntries(picker) : 0;
  const isOpen = picker !== null;
  const isSearching = query.trim() !== "";
  // A search looks through the whole playlist, so what is missing is loaded one page after the other.
  const isRestWanted = isSearching && picker !== null && !picker.hasLoadError && !picker.isLoadingMore && countUnloadedEntries(picker) > 0;
  const loadedCount = picker?.info.entries.length;

  useEffect(() => {
    if (isOpen) return;
    setQuery("");
    setRange(null);
  }, [isOpen]);

  useEffect(() => {
    if (isRestWanted) onLoadMore();
    // Not `onLoadMore`: it is a new function with every render.
  }, [isRestWanted, loadedCount]);

  const visibleIndexes = (picker?.info.entries ?? []).flatMap((entry, index) =>
    fold(displayTitle(entry.title)).includes(fold(query.trim())) ? [index] : []
  );

  function handleEntryPress(index: number) {
    if (!range) onToggleEntry(index);
    else if (range.first === undefined) setRange({ first: index });
    else {
      const [from, to] = [Math.min(range.first, index), Math.max(range.first, index)];
      onSelectOnly(visibleIndexes.filter((visible) => visible >= from && visible <= to));
      setRange(null);
    }
  }
  return (
    <OverlayModal
      visible={picker !== null}
      onClose={onCancel}
      title={picker ? `${displayTitle(picker.info.title)}${picker.info.totalCount != null ? ` (${picker.info.totalCount})` : ""}` : ""}
      isTall
    >
      {picker && (
        <>
          <SearchField value={query} onChange={setQuery} placeholder={translate("playlist.search")} clearLabel={translate("history.clearSearch")} />
          <View style={styles.playlistTools}>
            <Button
              kind="plain"
              label={translate(isAllPlaylistEntriesSelected(picker) ? "playlist.deselectAll" : "playlist.selectAll")}
              onPress={onToggleAll}
              disabled={picker.isConfirming}
            />
            <Button
              kind="plain"
              label={translate(range ? "playlist.cancelRange" : "playlist.pickRange")}
              onPress={() => setRange(range ? null : {})}
              disabled={picker.isConfirming}
            />
            {picker.known.size > 0 && (
              <Button
                kind="plain"
                label={translate(picker.isSkippingKnown ? "playlist.takeKnown" : "playlist.skipKnown", { count: picker.known.size })}
                onPress={onToggleSkipKnown}
                disabled={picker.isConfirming}
              />
            )}
          </View>
          {range && (
            <Text style={styles.playlistHint} aria-live="polite">
              {translate(range.first === undefined ? "playlist.tapFirst" : "playlist.tapLast")}
            </Text>
          )}
          {/* FlatList virtualizes rows (only mounts what's on screen) so playlists with thousands of
              entries stay smooth, and onEndReached drives infinite-scroll paging. */}
          <FlatList
            testID="playlist-entry-list"
            style={styles.playlistEntryList}
            data={visibleIndexes}
            keyboardShouldPersistTaps="handled"
            // Index, not entry.id: the same video (and thus the same id) can legitimately appear
            // twice in one playlist (re-added), so entry.id would collide as both a list key and
            // the selection key below.
            keyExtractor={String}
            renderItem={({ item: index }) => (
              <PlaylistEntryRow
                entry={picker.info.entries[index]}
                checked={range?.first === undefined ? picker.selected.has(index) : range.first === index}
                isKnown={picker.known.has(index)}
                onToggle={() => handleEntryPress(index)}
                disabled={picker.isConfirming}
              />
            )}
            onEndReachedThreshold={0.5}
            // After a failure only the button below tries again, not every further scroll.
            onEndReached={picker.hasLoadError ? undefined : onLoadMore}
            ListFooterComponent={
              picker.isLoadingMore ? (
                <View style={styles.playlistLoadingMore}>
                  <Notice kind="info" text={translate("playlist.loadingMore")} />
                </View>
              ) : visibleIndexes.length === 0 ? (
                <Text style={styles.playlistHint}>{translate("history.noMatches")}</Text>
              ) : null
            }
          />
          {picker.hasLoadError && (
            <View style={styles.playlistLoadError}>
              <Notice kind="error" text={translate("playlist.loadFailed")} />
              <Button kind="tinted" icon="refresh" label={translate("playlist.loadAgain")} onPress={onLoadMore} />
            </View>
          )}
          <Button
            label={
              picker.isConfirming
                ? translate("playlist.loadingRest", { loaded: picker.info.entries.length, total: picker.info.totalCount })
                : playlistConfirmLabel(translate, format, selectedCount)
            }
            onPress={onConfirm}
            disabled={selectedCount === 0}
            isBusy={picker.isConfirming}
          />
        </>
      )}
    </OverlayModal>
  );
}
