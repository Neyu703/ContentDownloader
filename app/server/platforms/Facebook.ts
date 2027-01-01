import { BasePlatform } from "./BasePlatform.js";

export class Facebook extends BasePlatform {
  readonly id = "facebook";

  static readonly HOSTS = ["facebook.com", "*.facebook.com", "fb.watch"];
}
