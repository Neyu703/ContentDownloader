/** Columns of a cookie in a Netscape cookies.txt: domain, subdomains, path, secure, expiry, name, value. */
const COLUMNS = 7;
/** Marks a cookie scripts can't read; any other line that begins with "#" is a comment. */
const HTTP_ONLY = "#HttpOnly_";
/** Domains that belong to the login of another one. */
const ALIASES: Record<string, string> = { "google.com": "youtube.com", "twitter.com": "x.com" };

/** Below a country's two letters these belong to the ending, as in "co.uk". Mirrored in CookieSites.kt. */
const SECOND_LEVEL = new Set(["com", "co", "org", "net", "ac", "gov", "edu", "or", "ne", "go", "gob"]);

/** The site a line of a cookies.txt belongs to, such as "youtube.com", null if it holds no cookie. */
function siteOf(line: string): string | null {
  const cookie = line.startsWith(HTTP_ONLY) ? line.slice(HTTP_ONLY.length) : line;
  const columns = cookie.split("\t");
  if (cookie.startsWith("#") || columns.length < COLUMNS) return null;
  const labels = columns[0].toLowerCase().split(".").filter(Boolean);
  const isTwoPartEnding = labels.at(-1)?.length === 2 && SECOND_LEVEL.has(labels.at(-2) ?? "");
  const site = labels.slice(isTwoPartEnding ? -3 : -2).join(".");
  return ALIASES[site] ?? site;
}

const linesOf = (text: string): string[] => text.split(/\r?\n/);

/** The sites a cookies.txt holds a login for, by name. */
export function cookieSites(text: string): string[] {
  const sites = new Set(linesOf(text).map(siteOf));
  return [...sites].filter((site) => site !== null).sort();
}

/** `added` together with the cookies of `stored` for all the sites it says nothing about. */
export function mergeCookies(stored: string, added: string): string {
  const replaced = cookieSites(added);
  const kept = linesOf(stored).filter((line) => {
    const site = siteOf(line);
    return site !== null && !replaced.includes(site);
  });
  return kept.length === 0 ? added : [added.trimEnd(), ...kept, ""].join("\n");
}

const keepLines = (text: string, isKept: (site: string) => boolean): string =>
  linesOf(text)
    .filter((line) => {
      const site = siteOf(line);
      return site === null || isKept(site);
    })
    .join("\n");

export const withoutSite = (text: string, removed: string): string => keepLines(text, (site) => site !== removed);

/** `refreshed` without the sites `stored` has no login for: yt-dlp also keeps what other sites set along the way. */
export function withoutNewSites(stored: string, refreshed: string): string {
  const known = cookieSites(stored);
  return keepLines(refreshed, (site) => known.includes(site));
}
