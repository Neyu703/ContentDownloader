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
    const entries: PlaylistEntry[] = [];
    let title = "Playlist";
    let totalCount: number | null = null;
    let sawFirstLine = false;

    for (const line of stdout.split("\n")) {
      if (!line.trim()) continue;
      const data = JSON.parse(line);
      if (!sawFirstLine) {
        sawFirstLine = true;
        title = data.playlist_title ?? data.playlist ?? "Playlist";
        totalCount = typeof data.playlist_count === "number" ? data.playlist_count : null;
      }
      const url = data.webpage_url ?? data.url;
      entries.push({
        id: data.id,
        url,
        title: data.title ?? this.defaultTitle(data.id, url ?? ""),
        thumbnail: pickThumbnail(data.thumbnails) ?? (data.id ? this.defaultThumbnail(data.id) : null),
        duration: data.duration ?? null,
        uploader: data.uploader ?? data.channel ?? null,
      });
    }

    return { title, entries, totalCount };
  }
}
