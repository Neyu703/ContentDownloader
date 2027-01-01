/** Columns of a cookie in a Netscape cookies.txt: domain, subdomains, path, secure, expiry, name, value. */
const COLUMNS = 7;
/** Marks a cookie scripts can't read; any other line that begins with "#" is a comment. */
const HTTP_ONLY = "#HttpOnly_";
/** Domains that belong to the login of another one. */
const ALIASES: Record<string, string> = { "google.com": "youtube.com", "twitter.com": "x.com" };

/** With a two-letter country code behind them, these are no site of their own, as in "co.uk". */
const SECOND_LEVELS = ["com", "co", "org", "net", "ac", "gov", "edu", "or", "ne", "go", "gob"];

/** The last two labels of a domain, three below an ending such as "co.uk". */
function siteName(domain: string): string {
  const labels = domain.toLowerCase().split(".").filter(Boolean);
  const isTwoPartEnding = labels.length > 1 && labels.at(-1)!.length === 2 && SECOND_LEVELS.includes(labels.at(-2)!);
  return labels.slice(isTwoPartEnding ? -3 : -2).join(".");
}

/** The site a line of a cookies.txt belongs to, such as "youtube.com", null if it holds no cookie. */
function siteOf(line: string): string | null {
  const cookie = line.startsWith(HTTP_ONLY) ? line.slice(HTTP_ONLY.length) : line;
  const columns = cookie.split("\t");
  if (cookie.startsWith("#") || columns.length < COLUMNS) return null;
  const site = siteName(columns[0]);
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
