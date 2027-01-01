import { useEffect, useMemo, useState } from "react";
import { FlatList, Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { Button, Notice, SearchField, Sheet } from "@neyu703/react-lib/native";
import type { MediaFormat, PlaylistInfo } from "../downloader/types";
import { errorText } from "../lib/errorText";
import { countSelectedEntries, countUnloadedEntries, isAllPlaylistEntriesSelected, playlistConfirmLabel } from "../lib/format";
import { fold } from "../lib/historySearch";
import { useStyles } from "../styles/useStyles";
import { displayTitle } from "../lib/title";
import { PlaylistEntryRow } from "./PlaylistEntryRow";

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
  onFollow,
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
  /** Has new videos of this list downloaded from now on. */
  onFollow: () => Promise<void>;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const [query, setQuery] = useState("");
  // null unless a range is being picked; `first` is missing until its first entry was tapped.
  const [range, setRange] = useState<{ first?: number } | null>(null);
  const [followState, setFollowState] = useState<"idle" | "busy" | "done">("idle");
  const [followError, setFollowError] = useState<string | null>(null);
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
    setFollowState("idle");
    setFollowError(null);
  }, [isOpen]);

  async function follow() {
    setFollowState("busy");
    setFollowError(null);
    try {
      await onFollow();
      setFollowState("done");
    } catch (err) {
      setFollowError(errorText(err));
      setFollowState("idle");
    }
  }

  useEffect(() => {
    if (isRestWanted) onLoadMore();
    // Not `onLoadMore`: it is a new function with every render.
  }, [isRestWanted, loadedCount]);

  const foldedTitles = useMemo(() => (picker?.info.entries ?? []).map((entry) => fold(displayTitle(entry.title))), [picker?.info.entries]);
  const foldedQuery = fold(query.trim());
  const visibleIndexes = foldedTitles.flatMap((title, index) => (title.includes(foldedQuery) ? [index] : []));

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
    <Sheet
      open={picker !== null}
      onClose={onCancel}
      title={picker ? `${displayTitle(picker.info.title)}${picker.info.totalCount != null ? ` (${picker.info.totalCount})` : ""}` : ""}
      tall
    >
      {picker && (
        <>
          <SearchField
            id="playlist-search"
            value={query}
            onChange={setQuery}
            label={translate("playlist.search")}
            clearLabel={translate("history.clearSearch")}
          />
          <View style={styles.playlistTools}>
            <Button variant="plain" onClick={onToggleAll} disabled={picker.isConfirming}>
              {translate(isAllPlaylistEntriesSelected(picker) ? "playlist.deselectAll" : "playlist.selectAll")}
            </Button>
            <Button variant="plain" onClick={() => setRange(range ? null : {})} disabled={picker.isConfirming}>
              {translate(range ? "playlist.cancelRange" : "playlist.pickRange")}
            </Button>
            {picker.known.size > 0 && (
              <Button variant="plain" onClick={onToggleSkipKnown} disabled={picker.isConfirming}>
                {translate(picker.isSkippingKnown ? "playlist.takeKnown" : "playlist.skipKnown", { count: picker.known.size })}
              </Button>
            )}
            <Button
              variant="plain"
              icon={followState === "done" ? "checkmark" : "repeat"}
              onClick={() => void follow()}
              loading={followState === "busy"}
              disabled={followState !== "idle"}
            >
              {translate(followState === "done" ? "subscriptions.following" : "subscriptions.followThis")}
            </Button>
          </View>
          {followError && <Notice tone="error">{followError}</Notice>}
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
                  <Notice tone="info">{translate("playlist.loadingMore")}</Notice>
                </View>
              ) : visibleIndexes.length === 0 ? (
                <Text style={styles.playlistHint}>{translate("history.noMatches")}</Text>
              ) : null
            }
          />
          {picker.hasLoadError && (
            <View style={styles.playlistLoadError}>
              <Notice tone="error">{translate("playlist.loadFailed")}</Notice>
              <Button icon="refresh" onClick={onLoadMore}>
                {translate("playlist.loadAgain")}
              </Button>
            </View>
          )}
          <Button variant="primary" onClick={onConfirm} disabled={selectedCount === 0} loading={picker.isConfirming}>
            {picker.isConfirming
              ? translate("playlist.loadingRest", { loaded: picker.info.entries.length, total: picker.info.totalCount })
              : playlistConfirmLabel(translate, format, selectedCount)}
          </Button>
        </>
      )}
    </Sheet>
  );
}
