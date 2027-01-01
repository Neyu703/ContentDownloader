import { PlaylistCapableBasePlatform } from "./PlaylistCapableBasePlatform.js";

/** A profile without one of its tabs, for which yt-dlp would mix in what the user has reposted. */
const WHOLE_PROFILE = /^(https?:\/\/[^/]+\/[^/?#]+)\/?(?:[?#].*)?$/;

export class SoundCloud extends PlaylistCapableBasePlatform {
  readonly id = "soundcloud";

  static readonly HOSTS = ["soundcloud.com", "www.soundcloud.com", "m.soundcloud.com", "on.soundcloud.com"];

  protected override listingUrl(): string {
    return this.url.replace(WHOLE_PROFILE, "$1/tracks");
  }

  /** The entries of a set come without titles, but their addresses are made of them. */
  override defaultTitle(entryId: string, entryUrl: string): string {
    return entryUrl.slice(entryUrl.lastIndexOf("/") + 1).replaceAll("-", " ") || entryId;
  }
}
