import type { DownloadOptions } from "./Platform.js";
import { PlaylistCapableBasePlatform } from "./PlaylistCapableBasePlatform.js";

export class YouTube extends PlaylistCapableBasePlatform {
  readonly id = "youtube";

  static readonly HOSTS = ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"];

  protected override segmentArgs({ skipSegments }: DownloadOptions): string[] {
    return skipSegments.length > 0 ? ["--sponsorblock-remove", skipSegments.join(",")] : [];
  }

  override defaultThumbnail(entryId: string): string | null {
    return `https://i.ytimg.com/vi/${entryId}/hqdefault.jpg`;
  }
}
