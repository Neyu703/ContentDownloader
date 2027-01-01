import { BasePlatform } from "./BasePlatform.js";

/**
 * Any other site that yt-dlp knows; the app says beforehand that it is not tested. The extractor for pages it does not
 * know stays off: it would open every address it is given, those of the home network too.
 */
export class OtherSite extends BasePlatform {
  readonly id = "other";

  override checkAvailability(): void {
    super.checkAvailability();
    if (!new URL(this.url).hostname.includes(".")) throw new Error("Not a public site");
  }

  protected override siteArgs(): string[] {
    return ["--use-extractors", "all,-generic"];
  }
}
