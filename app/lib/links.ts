import { parseUrlLines } from "./format";
import { detectPlatformId, normalizeUrl, PLATFORM_HOSTS } from "./platformDetection";

const HOSTS = Object.values(PLATFORM_HOSTS)
  .flat()
  .map((host) => host.replaceAll(".", "\\."))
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

/** Lists that are recognised by their path: sets on SoundCloud, showcases (once called albums) on Vimeo. */
const PLAYLIST_PATHS: Partial<Record<string, RegExp>> = {
  soundcloud: /^\/[^/]+\/sets\/[^/]+/,
  vimeo: /^\/(?:album|showcase)\/\d+\/?$/,
};

/** Whether the link leads to a list and to nothing else. */
export function isPlaylistOnly(link: string): boolean {
  const path = PLAYLIST_PATHS[detectPlatformId(link) ?? ""];
  if (path?.test(new URL(normalizeUrl(link)).pathname)) return true;
  return /[?&]list=/.test(link) && videoOfPlaylistLink(link) === null;
}
