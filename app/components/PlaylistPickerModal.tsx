import { FlatList, View } from "react-native";
import { useTranslation } from "react-i18next";
import type { MediaFormat, PlaylistInfo } from "../downloader/types";
import { isAllPlaylistEntriesSelected, playlistConfirmLabel } from "../lib/format";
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
  isLoadingMore: boolean;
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
              <PlaylistEntryRow entry={item} checked={picker.selected.has(index)} onToggle={() => onToggleEntry(index)} />
            )}
            onEndReachedThreshold={0.5}
            onEndReached={onLoadMore}
            ListFooterComponent={
              picker.isLoadingMore ? (
                <View style={styles.playlistLoadingMore}>
                  <Notice kind="info" text={translate("playlist.loadingMore")} />
                </View>
              ) : null
            }
          />
          <Button
            label={playlistConfirmLabel(translate, format, picker.selected.size)}
            onPress={onConfirm}
            disabled={picker.selected.size === 0}
          />
        </>
      )}
    </OverlayModal>
  );
}
