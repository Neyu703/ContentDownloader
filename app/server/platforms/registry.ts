import { isHttpOrHttps } from "../utils.js";
import { normalizeUrl } from "../url.js";
import { Bandcamp } from "./Bandcamp.js";
import { Facebook } from "./Facebook.js";
import { Instagram } from "./Instagram.js";
import { OtherSite } from "./OtherSite.js";
import { Pinterest } from "./Pinterest.js";
import type { Platform } from "./Platform.js";
import { Reddit } from "./Reddit.js";
import { SoundCloud } from "./SoundCloud.js";
import { TikTok } from "./TikTok.js";
import { Twitch } from "./Twitch.js";
import { Twitter } from "./Twitter.js";
import { Vimeo } from "./Vimeo.js";
import { YouTube } from "./YouTube.js";

/** A host of the list, in which "*." stands for any subdomain. */
function matchesHost(hosts: string[], hostname: string): boolean {
  return hosts.some((host) => (host.startsWith("*.") ? hostname.endsWith(host.slice(1)) : hostname === host));
}

/**
 * Normalizes `rawUrl` and instantiates the matching Platform, OtherSite for a site without one, or returns null
 * if it isn't a link to a site on the internet. Deliberately an
 * explicit if/else chain naming each class instead of looping over a class array — a stack trace
 * or "go to definition" then points straight at the concrete platform being constructed.
 *
 * Each class's HOSTS list is mirrored (not imported — see that file's own comment for why) in
 * app/lib/platformDetection.ts for client-side "is this URL supported" checks. Adding/renaming a
 * host here needs the same edit there — app/__tests__/lib/platformDetection.test.ts asserts the
 * two stay in sync.
 */
export function detectPlatform(rawUrl: string): Platform | null {
  const normalizedUrl = normalizeUrl(rawUrl);
  let hostname: string;
  try {
    const parsedUrl = new URL(normalizedUrl);
    if (!isHttpOrHttps(parsedUrl)) return null;
    hostname = parsedUrl.hostname;
  } catch {
    return null;
  }

  let platform: Platform;
  if (matchesHost(YouTube.HOSTS, hostname)) platform = new YouTube(normalizedUrl);
  else if (matchesHost(TikTok.HOSTS, hostname)) platform = new TikTok(normalizedUrl);
  else if (matchesHost(Instagram.HOSTS, hostname)) platform = new Instagram(normalizedUrl);
  else if (matchesHost(Twitter.HOSTS, hostname)) platform = new Twitter(normalizedUrl);
  else if (matchesHost(SoundCloud.HOSTS, hostname)) platform = new SoundCloud(normalizedUrl);
  else if (matchesHost(Vimeo.HOSTS, hostname)) platform = new Vimeo(normalizedUrl);
  else if (matchesHost(Twitch.HOSTS, hostname)) platform = new Twitch(normalizedUrl);
  else if (matchesHost(Facebook.HOSTS, hostname)) platform = new Facebook(normalizedUrl);
  else if (matchesHost(Reddit.HOSTS, hostname)) platform = new Reddit(normalizedUrl);
  else if (matchesHost(Pinterest.HOSTS, hostname)) platform = new Pinterest(normalizedUrl);
  else if (matchesHost(Bandcamp.HOSTS, hostname)) platform = new Bandcamp(normalizedUrl);
  else platform = new OtherSite(normalizedUrl);

  try {
    platform.checkAvailability();
  } catch {
    return null;
  }
  return platform;
}
