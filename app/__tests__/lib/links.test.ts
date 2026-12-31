import { addLink, findLinks, isPlaylistOnly, parseLinkField, removeLink, videoOfPlaylistLink } from "../../lib/links";

it.each([
  ["Schau mal: https://youtu.be/a. Oder (https://vimeo.com/1)!", ["https://youtu.be/a", "https://vimeo.com/1"]],
  ["ohne Schema www.tiktok.com/@a/video/1, mitten im Satz", ["www.tiktok.com/@a/video/1"]],
  ["„https://x.com/a/status/1“ und noch einmal https://x.com/a/status/1", ["https://x.com/a/status/1"]],
  ["https://de.wikipedia.org/wiki/Nebel_(Film)", ["https://de.wikipedia.org/wiki/Nebel_(Film)"]],
  ["# Kommentar https://youtu.be/no\nhttps://youtu.be/a\n\nhttps://example.com/b", ["https://youtu.be/a", "https://example.com/b"]],
  ["foryoutube.com/a und mail@youtube.com/a und Datei.txt", []],
])("finds the links in %s", (text, links) => {
  expect(findLinks(text)).toEqual(links);
});

it("keeps a line without a link, so that it can be reported", () => {
  expect(parseLinkField("youtu.be/a\nnot a link\nhier: youtu.be/b\nirgendwas")).toEqual(["youtu.be/a", "not a link", "youtu.be/b", "irgendwas"]);
});

it("adds a link once and takes its line away again", () => {
  expect(addLink("", "https://youtu.be/a")).toBe("https://youtu.be/a");
  const both = addLink("https://youtu.be/a\n", "https://youtu.be/b");
  expect(both).toBe("https://youtu.be/a\nhttps://youtu.be/b");
  expect(addLink(both, "https://youtu.be/a")).toBe(both);
  expect(removeLink("Text https://youtu.be/a\nhttps://youtu.be/b", "https://youtu.be/a")).toBe("https://youtu.be/b");
});

it("tells a video inside a playlist from a playlist", () => {
  expect(videoOfPlaylistLink("https://www.youtube.com/watch?v=a&list=PL1&index=2&t=5")).toBe("https://www.youtube.com/watch?v=a&t=5");
  expect(videoOfPlaylistLink("youtu.be/a?list=PL1")).toBe("https://youtu.be/a");
  for (const link of ["https://youtube.com/watch?v=a", "https://youtube.com/playlist?list=PL1", "https://youtu.be/?list=PL1", "https://vimeo.com/1?list=x"]) {
    expect(videoOfPlaylistLink(link)).toBeNull();
  }
  expect(isPlaylistOnly("https://youtube.com/playlist?list=PL1")).toBe(true);
  expect(isPlaylistOnly("https://youtube.com/watch?v=a&list=PL1")).toBe(false);
  expect(isPlaylistOnly("https://youtube.com/watch?v=a")).toBe(false);
  expect(isPlaylistOnly("https://soundcloud.com/forss/sets/soulhack")).toBe(true);
  expect(isPlaylistOnly("soundcloud.com/forss/flickermood?in=forss/sets/soulhack")).toBe(false);
  expect(isPlaylistOnly("https://vimeo.com/showcase/3717822")).toBe(true);
  expect(isPlaylistOnly("https://vimeo.com/showcase/3717822/video/1")).toBe(false);
  expect(isPlaylistOnly("https://vimeo.com/79761619")).toBe(false);
});
