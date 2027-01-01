import { PlaylistCapableBasePlatform } from "./PlaylistCapableBasePlatform.js";

export class Bandcamp extends PlaylistCapableBasePlatform {
  readonly id = "bandcamp";

  static readonly HOSTS = ["*.bandcamp.com"];
}
