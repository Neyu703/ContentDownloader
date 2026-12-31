import { FlatList, View } from "react-native";
import { useTranslation } from "react-i18next";
import type { MediaFormat, PlaylistInfo } from "../downloader/types";
import { countSelectedEntries, isAllPlaylistEntriesSelected, playlistConfirmLabel } from "../lib/format";
import { useStyles } from "../styles/useStyles";
import { displayTitle } from "../lib/title";
import { Button } from "./Button";
import { Notice } from "./Notice";
import { OverlayModal } from "./OverlayModal";
import { PlaylistEntryRow } from "./PlaylistEntryRow";

export interface PlaylistPickerViewState {
  info: PlaylistInfo;
  /** Keyed by entry index, not entry.id — see the comment on PlaylistPickerState in usePlaylistPicker.ts. */
  selected: Set<number>;
  isRestSelected: boolean;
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
  onLoadMore,
  onConfirm,
  onCancel,
}: {
  picker: PlaylistPickerViewState | null;
  format: MediaFormat;
  onToggleEntry: (index: number) => void;
  onToggleAll: () => void;
  onLoadMore: () => void;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const styles = useStyles();
  const { t: translate } = useTranslation();
  const selectedCount = picker ? countSelectedEntries(picker) : 0;
  return (
    <OverlayModal
      visible={picker !== null}
      onClose={onCancel}
      title={picker ? `${displayTitle(picker.info.title)}${picker.info.totalCount != null ? ` (${picker.info.totalCount})` : ""}` : ""}
      isTall
    >
      {picker && (
        <>
          <Button
            kind="plain"
            label={translate(isAllPlaylistEntriesSelected(picker) ? "playlist.deselectAll" : "playlist.selectAll")}
            onPress={onToggleAll}
            disabled={picker.isConfirming}
            style={styles.playlistToggleAll}
          />
          {/* FlatList virtualizes rows (only mounts what's on screen) so playlists with thousands of
              entries stay smooth, and onEndReached drives infinite-scroll paging. */}
          <FlatList
            testID="playlist-entry-list"
            style={styles.playlistEntryList}
            data={picker.info.entries}
            // Index, not entry.id: the same video (and thus the same id) can legitimately appear
            // twice in one playlist (re-added), so entry.id would collide as both a list key and
            // the selection key below.
            keyExtractor={(_entry, index) => String(index)}
            renderItem={({ item, index }) => (
              <PlaylistEntryRow
                entry={item}
                checked={picker.selected.has(index)}
                onToggle={() => onToggleEntry(index)}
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
