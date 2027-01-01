const mockCookiesArgs = jest.fn<string[], []>(() => []);
jest.mock("../../../server/cookies.js", () => ({ cookiesArgs: () => mockCookiesArgs() }));

import { describeFailure, isPermanentFailure } from "../../../server/platforms/failures.js";

/** Messages as yt-dlp and the operating system write them. */
const MESSAGES: [string, string][] = [
  ["errors.storageFull", "ERROR: unable to write data: [Errno 28] No space left on device"],
  ["errors.rateLimited", "ERROR: [youtube] x: Video unavailable. This content isn't available, try again later. The current session has been rate-limited by YouTube"],
  ["errors.rateLimited", "ERROR: [vimeo] 1: Unable to download webpage: HTTP Error 429: Too Many Requests"],
  ["errors.signInRequired", "ERROR: [youtube] x: Sign in to confirm you’re not a bot. Use --cookies"],
  ["errors.ageRestricted", "ERROR: [youtube] x: Sign in to confirm your age. This video may be inappropriate for some users."],
  ["errors.regionLocked", "ERROR: [youtube] x: The uploader has not made this video available in your country"],
  ["errors.regionLocked", "ERROR: This video is not available from your location due to geo restriction"],
  ["errors.notStartedYet", "ERROR: [youtube] x: Premieres in 3 hours"],
  ["errors.notStartedYet", "ERROR: [youtube] x: This live event will begin in a few moments."],
  ["errors.membersOnly", "ERROR: [youtube] x: Join this channel to get access to members-only content like this video"],
  ["errors.privateVideo", "ERROR: [youtube] x: Private video. Sign in if you've been granted access to this video"],
  ["errors.loginRequired", "ERROR: [vimeo] 1: The web client only works when logged-in. Use --cookies"],
  ["errors.siteNotSupported", "ERROR: Unsupported URL: https://example.com/"],
  ["errors.drmProtected", "ERROR: [soundcloud] 1: This track is DRM protected"],
  ["errors.videoGone", "ERROR: [youtube] x: Video unavailable. This video has been removed by the uploader"],
  ["errors.videoGone", "ERROR: [tiktok] 1: Video is not available, status code 10204"],
  ["errors.noConnection", "ERROR: Unable to download API page: <urlopen error [Errno 11001] getaddrinfo failed>"],
];

afterEach(() => mockCookiesArgs.mockReturnValue([]));

describe("describeFailure", () => {
  it.each(MESSAGES)("recognises %s in %s", (key, raw) => {
    expect(describeFailure(new Error(raw))).toEqual({ key, params: { raw } });
  });

  it("leaves unknown failures alone", () => {
    expect(describeFailure(new Error("Requested format is available but broken"))).toBeNull();
    expect(describeFailure("boom", "fallback")).toBeNull();
  });

  it("blames stored cookies when a login is asked for all the same", () => {
    mockCookiesArgs.mockReturnValue(["--cookies", "c.txt"]);
    expect(describeFailure(new Error("Private video"))?.key).toBe("errors.cookiesRefused");
    expect(describeFailure(new Error("Video unavailable"))?.key).toBe("errors.videoGone");
  });
});

describe("isPermanentFailure", () => {
  it("is true only for what another try cannot change", () => {
    expect(isPermanentFailure(new Error("Private video"))).toBe(true);
    expect(isPermanentFailure(new Error("getaddrinfo ENOTFOUND"))).toBe(false);
    expect(isPermanentFailure(new Error("HTTP Error 403: Forbidden"))).toBe(false);
  });
});
