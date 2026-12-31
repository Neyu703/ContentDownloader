import { PlaylistCapableBasePlatform } from "./PlaylistCapableBasePlatform.js";

export class SoundCloud extends PlaylistCapableBasePlatform {
  readonly id = "soundcloud";

  static readonly HOSTS = ["soundcloud.com", "www.soundcloud.com", "m.soundcloud.com"];

  /** The entries of a set come without titles, but their addresses are made of them. */
  override defaultTitle(entryId: string, entryUrl: string): string {
    return entryUrl.slice(entryUrl.lastIndexOf("/") + 1).replaceAll("-", " ") || entryId;
  }
}
