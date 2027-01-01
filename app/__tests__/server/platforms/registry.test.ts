import { detectPlatform } from "../../../server/platforms/registry.js";
import { Bandcamp } from "../../../server/platforms/Bandcamp.js";
import { Facebook } from "../../../server/platforms/Facebook.js";
import { Instagram } from "../../../server/platforms/Instagram.js";
import { OtherSite } from "../../../server/platforms/OtherSite.js";
import { Pinterest } from "../../../server/platforms/Pinterest.js";
import { Reddit } from "../../../server/platforms/Reddit.js";
import { SoundCloud } from "../../../server/platforms/SoundCloud.js";
import { TikTok } from "../../../server/platforms/TikTok.js";
import { Twitch } from "../../../server/platforms/Twitch.js";
import { Twitter } from "../../../server/platforms/Twitter.js";
import { Vimeo } from "../../../server/platforms/Vimeo.js";
import { YouTube } from "../../../server/platforms/YouTube.js";

describe("detectPlatform", () => {
  it("recognizes a standard youtube.com watch URL", () => {
    expect(detectPlatform("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBeInstanceOf(YouTube);
  });

  it("recognizes a youtu.be short link", () => {
    expect(detectPlatform("https://youtu.be/dQw4w9WgXcQ")).toBeInstanceOf(YouTube);
  });

  it("accepts plain http (not just https)", () => {
    expect(detectPlatform("http://youtube.com/watch?v=dQw4w9WgXcQ")).toBeInstanceOf(YouTube);
  });

  it("recognizes a TikTok URL", () => {
    expect(detectPlatform("https://www.tiktok.com/@someuser/video/123")).toBeInstanceOf(TikTok);
  });

  it("recognizes an Instagram URL", () => {
    expect(detectPlatform("https://www.instagram.com/reel/abc")).toBeInstanceOf(Instagram);
  });

  it("recognizes a Twitter/X URL", () => {
    expect(detectPlatform("https://x.com/someuser/status/123")).toBeInstanceOf(Twitter);
  });

  it("recognizes a SoundCloud URL", () => {
    expect(detectPlatform("https://soundcloud.com/someartist/sometrack")).toBeInstanceOf(SoundCloud);
  });

  it("recognizes a Vimeo URL", () => {
    expect(detectPlatform("https://vimeo.com/12345")).toBeInstanceOf(Vimeo);
  });

  it("recognizes a Twitch clip URL", () => {
    expect(detectPlatform("https://clips.twitch.tv/SomeClipSlug")).toBeInstanceOf(Twitch);
  });

  it.each([
    ["https://www.facebook.com/watch/?v=1", Facebook],
    ["https://fb.watch/abc", Facebook],
    ["https://old.reddit.com/r/videos/comments/a/b", Reddit],
    ["https://pin.it/abc", Pinterest],
    ["https://someone.bandcamp.com/track/x", Bandcamp],
    ["https://example.com/watch?v=x", OtherSite],
  ])("recognizes %s", (url, PlatformClass) => {
    expect(detectPlatform(url)).toBeInstanceOf(PlatformClass);
  });

  it("rejects names that only exist at home", () => {
    expect(detectPlatform("http://localhost:3001/x")).toBeNull();
    expect(detectPlatform("http://nas/video")).toBeNull();
  });

  it("rejects a malformed URL", () => {
    expect(detectPlatform("not a url")).toBeNull();
  });

  it("rejects a non-http(s) scheme", () => {
    expect(detectPlatform("ftp://youtube.com/watch?v=x")).toBeNull();
  });

  it("accepts a schemeless link once normalized internally", () => {
    expect(detectPlatform("youtube.com/watch?v=x")).toBeInstanceOf(YouTube);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("returns null when a matched platform's checkAvailability() throws", () => {
    jest.spyOn(YouTube.prototype, "checkAvailability").mockImplementation(() => {
      throw new Error("unavailable");
    });
    expect(detectPlatform("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBeNull();
  });
});
