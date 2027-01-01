import type { DownloadOptions } from "./Platform.js";
import { PlaylistCapableBasePlatform } from "./PlaylistCapableBasePlatform.js";

/** A channel without one of its tabs, for which yt-dlp would list the tabs themselves. */
const WHOLE_CHANNEL = /^(https?:\/\/[^/]+\/(?:@[^/?#]+|(?:channel|c|user)\/[^/?#]+))(?:\/featured)?\/?(?:[?#].*)?$/;

export class YouTube extends PlaylistCapableBasePlatform {
  readonly id = "youtube";

  static readonly HOSTS = ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"];

  protected override segmentArgs({ skipSegments }: DownloadOptions): string[] {
    return skipSegments.length > 0 ? ["--sponsorblock-remove", skipSegments.join(",")] : [];
  }

  protected override listingUrl(): string {
    return this.url.replace(WHOLE_CHANNEL, "$1/videos");
  }

  override defaultThumbnail(entryId: string): string | null {
    return `https://i.ytimg.com/vi/${entryId}/hqdefault.jpg`;
  }
}
