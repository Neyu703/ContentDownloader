export type PlatformId = "youtube" | "tiktok" | "instagram" | "twitter" | "soundcloud" | "vimeo" | "twitch" | "facebook" | "reddit" | "pinterest" | "bandcamp";

/** "*." stands for any subdomain. */
export const PLATFORM_HOSTS: Record<PlatformId, string[]> = {
  youtube: ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"],
  tiktok: ["tiktok.com", "www.tiktok.com", "vm.tiktok.com", "vt.tiktok.com"],
  instagram: ["instagram.com", "www.instagram.com"],
  twitter: ["twitter.com", "www.twitter.com", "x.com", "www.x.com"],
  soundcloud: ["soundcloud.com", "www.soundcloud.com", "m.soundcloud.com", "on.soundcloud.com"],
  vimeo: ["vimeo.com", "www.vimeo.com", "player.vimeo.com"],
  twitch: ["twitch.tv", "www.twitch.tv", "clips.twitch.tv", "m.twitch.tv"],
  facebook: ["facebook.com", "*.facebook.com", "fb.watch"],
  reddit: ["reddit.com", "*.reddit.com", "redd.it", "v.redd.it"],
  pinterest: [
    "pinterest.com", "*.pinterest.com", "pinterest.de", "www.pinterest.de",
    "pinterest.at", "www.pinterest.at", "pinterest.ch", "www.pinterest.ch",
    "pinterest.co.uk", "www.pinterest.co.uk", "pinterest.fr", "www.pinterest.fr",
    "pinterest.it", "www.pinterest.it", "pinterest.es", "www.pinterest.es",
    "pin.it",
  ],
  bandcamp: ["*.bandcamp.com"],
};

const HAS_SCHEME = /^[a-z][a-z\d+.-]*:\/\//i;

/**
 * Adds a "https://" prefix to a schemeless link like "youtube.com/watch?v=x" so it can be parsed
 * as a URL. Duplicated from app/server/url.ts's normalizeUrl on purpose: that file lives under
 * app/server's NodeNext build and pulling it into RN/Metro-bundled UI code isn't the point of
 * this module.
 */
export function normalizeUrl(input: string): string {
  const trimmed = input.trim();
  return HAS_SCHEME.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/**
 * Client-side counterpart to app/server/platforms/registry.ts's detectPlatform(): recognizes
 * which supported platform a URL belongs to, without instantiating a Platform or calling
 * checkAvailability() — "recognized platform", not "guaranteed downloadable". The actual submit
 * still goes through the real server/native validation.
 */
export function detectPlatformId(rawUrl: string): PlatformId | null {
  const hostname = hostOf(rawUrl);
  if (hostname === null) return null;
  const isMatch = (host: string) => (host.startsWith("*.") ? hostname.endsWith(host.slice(1)) : hostname === host);
  return (Object.keys(PLATFORM_HOSTS) as PlatformId[]).find((platformId) => PLATFORM_HOSTS[platformId].some(isMatch)) ?? null;
}

/** The name of any site on the internet that the text is a link to, without "www."; null for everything else. */
export function siteOfLink(text: string): string | null {
  const hostname = hostOf(text);
  return hostname && /\.[a-z][a-z\d-]+$/i.test(hostname) ? hostname.replace(/^www\./, "") : null;
}

function hostOf(rawUrl: string): string | null {
  try {
    const { protocol, hostname } = new URL(normalizeUrl(rawUrl));
    return protocol === "https:" || protocol === "http:" ? hostname : null;
  } catch {
    return null;
  }
}
