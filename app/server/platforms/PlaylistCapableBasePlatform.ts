import { runYtDlpQuery } from "../ytdlpProcess.js";
import { cookiesArgs } from "../cookies.js";
import { PLAYLIST_PAGE_SIZE } from "../environment.js";
import { BasePlatform } from "./BasePlatform.js";
import type { PlaylistCapablePlatform, PlaylistEntry, PlaylistInfo } from "./Platform.js";

/** Wide enough for a list and a card; the largest one can be several MB. */
const THUMBNAIL_WIDTH = 300;

/** yt-dlp sorts them from small to large. Mirrored in PlaylistParsing.kt. */
function pickThumbnail(thumbnails: { url: string; width?: number }[] | undefined): string | null {
  return (thumbnails?.find(({ width }) => width !== undefined && width >= THUMBNAIL_WIDTH) ?? thumbnails?.at(-1))?.url ?? null;
}

const PENDING_LIVE_STATUS = new Set(["is_live", "is_upcoming"]);
const PENDING_AVAILABILITY = new Set(["premium_only", "subscriber_only", "needs_auth"]);

/**
 * Adds generic playlist listing to BasePlatform's generic single-item behavior. Only platforms
 * that yt-dlp can list via --flat-playlist extend this instead of BasePlatform directly.
 */
export abstract class PlaylistCapableBasePlatform extends BasePlatform implements PlaylistCapablePlatform {
  defaultThumbnail(entryId: string): string | null {
    return null;
  }

  defaultTitle(entryId: string, entryUrl: string): string {
    return entryId;
  }

  /** What to list for a link that leads to more than one list. */
  protected listingUrl(): string {
    return this.url;
  }

  /**
   * Lists one page of a playlist's entries (1-indexed, inclusive range), without downloading
   * anything. Paged so the UI can virtualize/infinite-scroll instead of enumerating an entire
   * (potentially thousand-video) playlist upfront.
   */
  async fetchPlaylistInfo(start = 1, count = PLAYLIST_PAGE_SIZE): Promise<PlaylistInfo> {
    // --flat-playlist skips per-video metadata fetches, so listing a page stays fast. Deliberately
    // no --no-playlist here — this is the one call that must resolve a playlist link into its
    // entries instead of rejecting it.
    const stdout = await runYtDlpQuery([
      "--flat-playlist",
      "--dump-json",
      "--no-warnings",
      "--no-plugin-dirs",
      ...cookiesArgs(),
      "--playlist-items",
      `${start}-${start + count - 1}`,
      this.listingUrl(),
    ]);
    const items = stdout
      .split("\n")
      .filter((line) => line.trim())
      .map((line) => JSON.parse(line));
    // Every line names the playlist it belongs to.
    const [first] = items;
    const entries: PlaylistEntry[] = items.map((data) => {
      const url = data.webpage_url ?? data.url;
      return {
        id: data.id,
        url,
        title: data.title ?? this.defaultTitle(data.id, url ?? ""),
        thumbnail: pickThumbnail(data.thumbnails) ?? (data.id ? this.defaultThumbnail(data.id) : null),
        duration: data.duration ?? null,
        uploader: data.uploader ?? data.channel ?? null,
        ...((PENDING_LIVE_STATUS.has(data.live_status) || PENDING_AVAILABILITY.has(data.availability)) && { isPending: true }),
      };
    });

    return {
      title: first?.playlist_title ?? first?.playlist ?? "Playlist",
      entries,
      totalCount: typeof first?.playlist_count === "number" ? first.playlist_count : null,
      ...(first && first.playlist_title == null && first.playlist == null && { isSingle: true }),
    };
  }
}
