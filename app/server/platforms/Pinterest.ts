import { BasePlatform } from "./BasePlatform.js";

export class Pinterest extends BasePlatform {
  readonly id = "pinterest";

  static readonly HOSTS = [
    "pinterest.com", "*.pinterest.com", "pinterest.de", "www.pinterest.de",
    "pinterest.at", "www.pinterest.at", "pinterest.ch", "www.pinterest.ch",
    "pinterest.co.uk", "www.pinterest.co.uk", "pinterest.fr", "www.pinterest.fr",
    "pinterest.it", "www.pinterest.it", "pinterest.es", "www.pinterest.es",
    "pin.it",
  ];
}
