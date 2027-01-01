import type { SourceFormat } from "../../downloader/types";
import { VIDEO_QUALITIES } from "../../lib/format";
import { nearestQuality, offeredVideoQualities, planMedia } from "../../lib/mediaPlan";

const MB = 1024 * 1024;
const picture = (vcodec: string, height: number, sizeMB?: number): SourceFormat => ({
  vcodec, acodec: "none", height, width: Math.round((height * 16) / 9), filesize: sizeMB && sizeMB * MB,
});
const sound = (acodec: string, sizeMB: number): SourceFormat => ({ vcodec: "none", acodec, filesize_approx: sizeMB * MB });

const storyboard: SourceFormat = { ext: "mhtml", vcodec: "none", acodec: "none", width: 48, height: 27 };
const youtube = {
  duration: 100,
  formats: [
    storyboard,
    sound("mp4a.40.2", 2),
    sound("opus", 3),
    picture("avc1.4D401E", 360, 10),
    picture("vp9", 360, 8),
    picture("avc1.640028", 1080, 80),
    picture("av01.0.08M", 1080, 30),
    picture("av01.0.12M", 2160, 240),
  ],
};

describe("video", () => {
  it.each([
    ["best", false, 243, 2160, false],
    ["1080", false, 33, 1080, false],
    ["best", true, 82, 1080, true],
    ["1080", true, 82, 1080, false],
    ["720", true, 12, 360, false],
  ])("adds picture and sound for %s, playing everywhere: %s", (quality, playsEverywhere, sizeMB, resolution, isReduced) => {
    expect(planMedia(youtube, "video", quality, playsEverywhere)).toEqual({ sizeMB, resolution, isConverted: false, isReduced });
  });

  it("takes the smallest one if all are larger than wanted", () => {
    expect(planMedia({ duration: 1, formats: [picture("vp9", 720, 5), picture("vp9", 1080, 9)] }, "video", "360", false)).toMatchObject({ sizeMB: 5, resolution: 720 });
  });

  it("names a portrait video after its shorter side", () => {
    expect(planMedia({ duration: 1, formats: [{ vcodec: "h264", acodec: "aac", width: 1080, height: 1920, filesize: MB }] }, "video", "best", true)).toEqual({
      sizeMB: 1, resolution: 1080, isConverted: false, isReduced: false,
    });
  });

  it("says that a video is converted, whose size nobody can tell then", () => {
    const formats = [sound("opus", 1), picture("vp9", 720, 5)];
    expect(planMedia({ duration: 1, formats }, "video", "best", true)).toEqual({ sizeMB: null, resolution: 720, isConverted: true, isReduced: false });
    // H.264 alone is not enough without fitting sound.
    expect(planMedia({ duration: 1, formats: [sound("opus", 1), picture("avc1", 720, 5)] }, "video", "best", true).isConverted).toBe(true);
  });

  it("does not claim anything about streams without a codec", () => {
    const formats = [{ ext: "mp4", height: 640, width: null, tbr: 800 }];
    expect(planMedia({ duration: 1048.576, formats }, "video", "best", true)).toEqual({ sizeMB: 100, resolution: 640, isConverted: false, isReduced: false });
    expect(planMedia({ duration: 0, formats }, "video", "best", true).sizeMB).toBeNull();
    expect(planMedia({ duration: 1, formats: [{ vcodec: "h264", filesize: MB }] }, "video", "best", true)).toEqual({
      sizeMB: 1, resolution: null, isConverted: false, isReduced: false,
    });
  });

  it("knows no size if one of the two streams has none", () => {
    expect(planMedia({ duration: 0, formats: [{ vcodec: "none", acodec: "opus" }, picture("vp9", 720, 5)] }, "video", "best", false).sizeMB).toBeNull();
  });

  it("stays silent without any streams", () => {
    expect(planMedia({ duration: 10 }, "video", "best", true)).toEqual({ sizeMB: null, resolution: null, isConverted: false, isReduced: false });
  });
});

describe("audio", () => {
  it.each([
    ["m4a", 2],
    ["opus", 3],
    ["flac", null],
  ])("knows the size of %s only if it is loaded as it is", (quality, sizeMB) => {
    expect(planMedia(youtube, "audio", quality, false).sizeMB).toBe(sizeMB);
  });

  it("works out an MP3 from its length", () => {
    expect(planMedia({ duration: 262.144 }, "audio", "320", false).sizeMB).toBeCloseTo(10);
    expect(planMedia({ duration: 0 }, "audio", "320", false).sizeMB).toBeNull();
    expect(planMedia({ duration: 10 }, "audio", "opus", false).sizeMB).toBeNull();
  });
});

describe("what a video is offered in", () => {
  it("is everything as long as its sizes are not known", () => {
    expect(offeredVideoQualities()).toEqual({ qualities: VIDEO_QUALITIES, best: null });
    expect(offeredVideoQualities([{ vcodec: "avc1", acodec: "none" }]).best).toBeNull();
  });

  it("is one step for each size it has", () => {
    expect(offeredVideoQualities(youtube.formats)).toEqual({ qualities: ["360", "1080", "2160", "best"], best: 2160 });
  });

  it.each([
    ["1080", ["360", "1080", "best"], "1080"],
    ["1440", ["360", "1080", "best"], "1080"],
    ["360", ["720", "best"], "720"],
    ["360", ["best"], "best"],
  ])("turns %s with %j into %s", (wanted, offered, expected) => {
    expect(nearestQuality(wanted, offered)).toBe(expected);
  });
});
