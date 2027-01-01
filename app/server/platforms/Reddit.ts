import { BasePlatform } from "./BasePlatform.js";

export class Reddit extends BasePlatform {
  readonly id = "reddit";

  static readonly HOSTS = ["reddit.com", "*.reddit.com", "redd.it", "v.redd.it"];
}
