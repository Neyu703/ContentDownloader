import { cookieSites, mergeCookies, withoutNewSites, withoutSite } from "../../server/cookieSites.js";

const cookie = (domain: string, value = "v") => `${domain}\tTRUE\t/\tTRUE\t0\tNAME\t${value}`;
const HEADER = "# Netscape HTTP Cookie File";

describe("cookieSites", () => {
  it("names every site once, with the domains that belong to its login", () => {
    const text = [HEADER, "", cookie(".youtube.com"), cookie("www.YouTube.com"), cookie(".google.com"), cookie(".twitter.com"), `#HttpOnly_${cookie(".instagram.com")}`, "broken\tline"].join("\r\n");
    expect(cookieSites(text)).toEqual(["instagram.com", "x.com", "youtube.com"]);
  });
});

it("tells sites below a two-part ending apart", () => {
  const domains = [".www.bbc.co.uk", "shop.example.co.uk", ".www.example.com.au", "m.example.de", "co.uk"];
  expect(cookieSites(domains.map((domain) => cookie(domain)).join("\n"))).toEqual(["bbc.co.uk", "co.uk", "example.co.uk", "example.com.au", "example.de"]);
  const two = [cookie(".www.bbc.co.uk"), cookie("shop.example.co.uk")].join("\n");
  expect(withoutSite(two, "bbc.co.uk")).toBe(cookie("shop.example.co.uk"));
});

describe("mergeCookies", () => {
  it("keeps the other sites and replaces the one that is added again", () => {
    const stored = [HEADER, cookie(".youtube.com", "old"), `#HttpOnly_${cookie(".tiktok.com")}`].join("\n");
    const added = [HEADER, cookie(".youtube.com", "new"), ""].join("\n");
    expect(mergeCookies(stored, added)).toBe([HEADER, cookie(".youtube.com", "new"), `#HttpOnly_${cookie(".tiktok.com")}`, ""].join("\n"));
  });

  it("stores the added text as it is when nothing else is there", () => {
    expect(mergeCookies("", "added")).toBe("added");
  });
});

it("withoutSite takes out one login and leaves the rest as it is", () => {
  const text = [HEADER, cookie(".youtube.com"), cookie(".google.com"), cookie(".x.com")].join("\n");
  expect(withoutSite(text, "youtube.com")).toBe([HEADER, cookie(".x.com")].join("\n"));
});

it("withoutNewSites drops what yt-dlp collected from other sites", () => {
  const refreshed = [HEADER, cookie(".x.com", "fresh"), cookie(".vimeo.com")].join("\n");
  expect(withoutNewSites(cookie(".x.com"), refreshed)).toBe([HEADER, cookie(".x.com", "fresh")].join("\n"));
});

it("keeps three labels for domains below a two-part ending", () => {
  const line = (domain: string) => `${domain}\tTRUE\t/\tTRUE\t0\tn\tv`;
  const text = [".www.bbc.co.uk", ".abc.net.au", "shop.example.co.jp", ".globo.com.br", ".bbc.org.uk", ".music.youtube.com", ".bit.ly", ".co.uk", ".de"].map(line).join("\n");
  expect(cookieSites(text)).toEqual(["abc.net.au", "bbc.co.uk", "bbc.org.uk", "bit.ly", "co.uk", "de", "example.co.jp", "globo.com.br", "youtube.com"]);
});
