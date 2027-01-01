import { useRef, useState } from "react";
import type { TFunction } from "i18next";
import { downloader } from "../downloader";
import type { DownloadRequest, MediaFormat, PlaylistInfo, PreviewPatch } from "../downloader/types";
import { countUnloadedEntries, generateGroupId, isAllPlaylistEntriesSelected } from "../lib/format";
import { isChannel } from "../lib/links";
import { loadKnownMedia, mediaKey } from "../lib/mediaKey";

/** State backing the playlist-selection picker; url is only needed to fetch further pages. */
export interface PlaylistPickerState {
  url: string;
  info: PlaylistInfo;
  /** Keyed by entry index, not entry.id — the same video (and thus the same id) can legitimately
   *  appear twice in one playlist (re-added), and an id-keyed Set would conflate the two. */
  selected: Set<number>;
  /** Whether the entries that are not loaded yet are selected too. */
  isRestSelected: boolean;
  /** Indexes of the entries that were downloaded before. */
  known: ReadonlySet<number>;
  /** Leaves those out, also on pages that are still to come. */
  isSkippingKnown: boolean;
  isLoadingMore: boolean;
  /** The last page failed to load; the picker offers to try again. */
  hasLoadError: boolean;
  /** Confirmed, but the selected rest still has to load before the downloads can start. */
  isConfirming: boolean;
  /** Set once a page comes back empty — stops further paging even if totalCount is missing/never reached. */
  noMorePages: boolean;
}

export type SubmitFn = (
  targetUrl: string,
  targetFormat: MediaFormat,
  targetQuality: string,
  info: (PreviewPatch & Pick<DownloadRequest, "groupId" | "groupTitle" | "playlistPosition" | "audioLanguage" | "isPrivate" | "splitChapters" | "clip" | "subtitleLanguage" | "asGif" | "subfolder" | "isLive">) | null
) => Promise<string | null>;

/**
 * Owns the playlist-picker workflow: fetching a playlist's first page, paging in more entries,
 * toggling selection, and fanning the confirmed selection out into individual downloads via `submit`.
 */
export function usePlaylistPicker(params: {
  format: MediaFormat;
  quality: string;
  submit: SubmitFn;
  setSubmitError: (message: string | null) => void;
  /** The playlist's downloads are on their way, so its link is no longer needed. */
  onUrlConsumed: (url: string) => void;
  /** The picker is gone, confirmed or not. */
  onClosed: () => void;
  translate: TFunction;
}) {
  const { format, quality, submit, setSubmitError, onUrlConsumed, onClosed, translate } = params;
  const [playlistPicker, setPlaylistPicker] = useState<PlaylistPickerState | null>(null);
  const [isPlaylistLoading, setIsPlaylistLoading] = useState(false);
  // The picker as it is right now, for the loop that loads the rest across many renders.
  const pickerRef = useRef<PlaylistPickerState | null>(null);
  // The page on its way, shared by everyone who asks for more meanwhile: two onEndReached calls can come
  // before React commits the isLoadingMore flag of the first.
  const pendingPage = useRef<Promise<void> | null>(null);
  const knownMedia = useRef<ReadonlyMap<string, unknown>>(new Map());

  function showPicker(next: PlaylistPickerState | null) {
    pickerRef.current = next;
    setPlaylistPicker(next);
  }

  /** Opens the picker; false if the playlist could not be loaded. */
  async function startPlaylistFetch(url: string): Promise<boolean> {
    setIsPlaylistLoading(true);
    try {
      const [info, media] = await Promise.all([downloader.getPlaylistInfo(url, 1), loadKnownMedia()]);
      knownMedia.current = media;
      showPicker({
        url,
        info,
        // Hardly anyone wants a whole channel.
        selected: new Set(isChannel(url) ? [] : info.entries.map((_, index) => index)),
        isRestSelected: !isChannel(url),
        known: knownIndexes(info.entries, 0),
        isSkippingKnown: false,
        isLoadingMore: false,
        hasLoadError: false,
        isConfirming: false,
        noMorePages: info.entries.length === 0,
      });
      return true;
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : translate("errors.playlistInfoFailed"));
      return false;
    } finally {
      setIsPlaylistLoading(false);
    }
  }

  function knownIndexes(entries: PlaylistInfo["entries"], offset: number): Set<number> {
    const indexes = entries.flatMap((entry, index) => (knownMedia.current.has(mediaKey(entry.url)) ? [offset + index] : []));
    return new Set(indexes);
  }

  // Applies `update` only while the picker is still open — it can fire after the user already
  // closed it (e.g. a slow loadMorePlaylistEntries() page arriving after Abbrechen).
  function updatePlaylistPicker(update: (current: PlaylistPickerState) => PlaylistPickerState) {
    if (pickerRef.current) showPicker(update(pickerRef.current));
  }

  function togglePlaylistEntry(index: number) {
    updatePlaylistPicker((current) => {
      const selected = new Set(current.selected);
      if (selected.has(index)) selected.delete(index);
      else selected.add(index);
      return { ...current, selected };
    });
  }

  function togglePlaylistSelectAll() {
    updatePlaylistPicker((current) => {
      const isRestSelected = !isAllPlaylistEntriesSelected(current);
      const selected = new Set(isRestSelected ? current.info.entries.map((_, index) => index) : []);
      return { ...current, selected, isRestSelected, isSkippingKnown: false };
    });
  }

  /** Leaves out everything that was downloaded before, or takes it back in. */
  function toggleSkipKnown() {
    updatePlaylistPicker((current) => {
      const isSkippingKnown = !current.isSkippingKnown;
      const selected = new Set(current.selected);
      current.known.forEach((index) => (isSkippingKnown ? selected.delete(index) : selected.add(index)));
      return { ...current, selected, isSkippingKnown };
    });
  }

  function selectOnlyPlaylistEntries(indexes: number[]) {
    updatePlaylistPicker((current) => ({ ...current, selected: new Set(indexes), isRestSelected: false, isSkippingKnown: false }));
  }

  function loadMorePlaylistEntries(): Promise<void> {
    pendingPage.current ??= loadNextPage().finally(() => {
      pendingPage.current = null;
    });
    return pendingPage.current;
  }

  async function loadNextPage() {
    const picker = pickerRef.current;
    if (!picker || picker.noMorePages) return;
    const { url: playlistUrl, info } = picker;
    if (info.totalCount != null && info.entries.length >= info.totalCount) return;

    updatePlaylistPicker((current) => ({ ...current, isLoadingMore: true, hasLoadError: false }));
    try {
      const nextPage = await downloader.getPlaylistInfo(playlistUrl, info.entries.length + 1);
      updatePlaylistPicker((current) => {
        // Closed and opened again with another playlist while this page was on its way.
        if (current.info !== info) return current;
        const selected = new Set(current.selected);
        const newlyKnown = knownIndexes(nextPage.entries, info.entries.length);
        nextPage.entries.forEach((_, offset) => {
          const index = info.entries.length + offset;
          if (current.isRestSelected && !(current.isSkippingKnown && newlyKnown.has(index))) selected.add(index);
        });
        return {
          ...current,
          info: { ...info, entries: [...info.entries, ...nextPage.entries] },
          selected,
          known: new Set([...current.known, ...newlyKnown]),
          isLoadingMore: false,
          // Guards against endlessly re-fetching empty pages if totalCount is ever missing or the
          // loaded count never quite reaches it (e.g. entries removed from the playlist mid-scroll).
          noMorePages: nextPage.entries.length === 0,
        };
      });
    } catch {
      // What has loaded stays usable; the picker offers another try.
      updatePlaylistPicker((current) =>
        current.info === info ? { ...current, isLoadingMore: false, hasLoadError: true, isConfirming: false } : current
      );
    }
  }

  /** Loads page after page until nothing selected is missing; false if that failed or the picker was closed. */
  async function loadSelectedRest(): Promise<boolean> {
    const playlistUrl = pickerRef.current?.url;
    while (pickerRef.current && pickerRef.current.isRestSelected && countUnloadedEntries(pickerRef.current) > 0) {
      await loadMorePlaylistEntries();
      if (!pickerRef.current?.isConfirming || pickerRef.current.url !== playlistUrl) return false;
    }
    return true;
  }

  async function confirmPlaylistDownload() {
    // Unlocks the buttons again through hasLoadError if a page fails.
    updatePlaylistPicker((current) => ({ ...current, isConfirming: true, hasLoadError: false }));
    if (!(await loadSelectedRest())) return;
    // Defensive only: onConfirm is wired from PlaylistPickerModal, which renders nothing (and thus
    // never calls onConfirm) while its `picker` prop — this same playlistPicker — is null.
    /* istanbul ignore next */
    if (!pickerRef.current) return;
    const { url, info, selected } = pickerRef.current;
    const digits = Math.max(2, String(Math.max(info.entries.length, Number(info.totalCount))).length);
    const entries = info.entries
      .map((entry, index) => ({ ...entry, playlistPosition: String(index + 1).padStart(digits, "0") }))
      .filter((_, index) => selected.has(index));
    const groupId = generateGroupId();
    showPicker(null);
    onUrlConsumed(url);

    // Sequential, not Promise.all: keeps job cards appearing (and queuing for a download slot) in
    // playlist order.
    for (const entry of entries) {
      await submit(entry.url, format, quality, {
        title: entry.title,
        duration: entry.duration,
        thumbnail: entry.thumbnail,
        playlistPosition: entry.playlistPosition,
        groupId,
        groupTitle: info.title,
      });
    }
    onClosed();
  }

  return {
    playlistPicker,
    isPlaylistLoading,
    startPlaylistFetch,
    togglePlaylistEntry,
    togglePlaylistSelectAll,
    toggleSkipKnown,
    selectOnlyPlaylistEntries,
    loadMorePlaylistEntries,
    confirmPlaylistDownload,
    /** Follows the list that the picker shows. */
    followPlaylist: async () => {
      if (pickerRef.current) await downloader.follow(pickerRef.current.url, format, quality);
    },
    closePlaylistPicker: () => {
      showPicker(null);
      onClosed();
    },
  };
}
