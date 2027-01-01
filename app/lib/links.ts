import { parseUrlLines } from "./format";
import { detectPlatformId, normalizeUrl, PLATFORM_HOSTS, siteOfLink, type PlatformId } from "./platformDetection";

const HOSTS = Object.values(PLATFORM_HOSTS)
  .flat()
  .map((host) => host.replaceAll(".", "\\.").replace("*", "[\\w-]+"))
  .join("|");
// Links to the supported sites are often written without "https://".
const LINK = new RegExp(`(?:https?://|(?<![\\w.@/-])(?:${HOSTS})/)[^\\s<>"“”„«»]+`, "gi");
/** Belongs to the sentence around the link, not to the link. */
const TRAILING = /[.,;:!?'’*_)\]}]+$/;

function trimLink(link: string): string {
  const trailing = TRAILING.exec(link)?.[0] ?? "";
  // Keeps a bracket that was opened inside the link.
  const isClosing = trailing.startsWith(")") && link.slice(0, -trailing.length).includes("(");
  return link.slice(0, link.length - trailing.length + (isClosing ? 1 : 0));
}

/** The links in any text, each once and in order. Lines starting with "#" are comments of the `text/uri-list` format. */
export function findLinks(text: string): string[] {
  const lines = parseUrlLines(text).filter((line) => !line.startsWith("#"));
  return [...new Set(lines.flatMap((line) => line.match(LINK) ?? []).map(trimLink))];
}

/** One entry per link of the field; a line without one stays as it is, so that it can be reported. */
export function parseLinkField(text: string): string[] {
  return parseUrlLines(text).flatMap((line) => {
    if (!/\s/.test(line)) return [line];
    const links = findLinks(line);
    return links.length > 0 ? links : [line];
  });
}

/** The field with one more link, unless it is there already. */
export function addLink(field: string, link: string): string {
  const lines = parseUrlLines(field);
  return lines.includes(link) ? field : [...lines, link].join("\n");
}

/** The field without the line of a link. */
export function removeLink(field: string, link: string): string {
  return parseUrlLines(field)
    .filter((line) => !parseLinkField(line).includes(link))
    .join("\n");
}

const PLAYLIST_PARAMS = ["list", "index", "start_radio", "pp"];

/** The link to the video alone, for a link to a video inside a playlist; null for every other link. */
export function videoOfPlaylistLink(link: string): string | null {
  if (detectPlatformId(link) !== "youtube") return null;
  const url = new URL(normalizeUrl(link));
  const hasVideo = url.searchParams.has("v") || (url.hostname === "youtu.be" && url.pathname.length > 1);
  if (!url.searchParams.has("list") || !hasVideo) return null;
  PLAYLIST_PARAMS.forEach((name) => url.searchParams.delete(name));
  return url.toString();
}

/** Channels and profiles, whose lists can be very long. */
const CHANNEL_PATHS: Partial<Record<string, RegExp>> = {
  youtube: /^\/(?:@[^/]+|(?:channel|c|user)\/[^/]+)(?:\/(?:featured|videos|shorts|streams))?\/?$/,
  soundcloud: /^\/(?!(?:discover|stream|search|charts|upload|you|pages|settings|feed)\/?$)[^/]+(?:\/(?:tracks|popular-tracks|likes|reposts))?\/?$/,
  vimeo: /^\/(?:(?:channels|groups)\/[^/]+|user\d+|[^/]+\/videos)\/?$/,
};

/** Lists that are recognised by their path: sets on SoundCloud, showcases (once called albums) on Vimeo. */
const PLAYLIST_PATHS: Partial<Record<string, RegExp>> = {
  soundcloud: /^\/[^/]+\/sets\/[^/]+/,
  vimeo: /^\/(?:album|showcase)\/\d+\/?$/,
  bandcamp: /^\/album\/[^/]+/,
};

function matchesPath(link: string, paths: Partial<Record<string, RegExp>>): boolean {
  const path = paths[detectPlatformId(link) ?? ""];
  return Boolean(path?.test(new URL(normalizeUrl(link)).pathname));
}

/** Whether the link leads to everything someone has uploaded. */
export function isChannel(link: string): boolean {
  // The short links of the SoundCloud app look like a profile.
  return matchesPath(link, CHANNEL_PATHS) && new URL(normalizeUrl(link)).hostname !== "on.soundcloud.com";
}

/** Whether the link leads to a list and to nothing else. */
export function isPlaylistOnly(link: string): boolean {
  if (matchesPath(link, PLAYLIST_PATHS) || isChannel(link)) return true;
  return /[?&]list=/.test(link) && videoOfPlaylistLink(link) === null;
}

/** What the one line of the link field holds. */
export interface LinkCheck {
  platformId: PlatformId | null;
  /** A site on the internet that is not among the tested ones; null for a known one, and for text that is no link. */
  site: string | null;
  kind: "video" | "videoInPlaylist" | "playlist" | "channel";
}

export function checkLink(text: string): LinkCheck {
  const platformId = detectPlatformId(text);
  const kind = isChannel(text) ? "channel" : isPlaylistOnly(text) ? "playlist" : videoOfPlaylistLink(text) ? "videoInPlaylist" : "video";
  return { platformId, site: platformId ? null : siteOfLink(text), kind };
}
