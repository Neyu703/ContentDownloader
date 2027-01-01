jest.mock("../../server/utils.js", () => ({ spawnForOutput: jest.fn() }));

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { convertToGif, evenOutLoudness, finishRecording, loudnessGain, readResolution, readTags, splitByChapters, writeTags } from "../../server/mediaFile.js";
import { spawnForOutput } from "../../server/utils.js";

it.each([
  ["1920,1080\n", 1080],
  ["1080,1920,\n", 1080],
  ["", null],
  ["N/A,N/A", null],
])("reads the shorter side from %j", async (output, resolution) => {
  jest.mocked(spawnForOutput).mockResolvedValueOnce(output);
  await expect(readResolution("a.mp4")).resolves.toBe(resolution);
});

it("does without ffprobe", async () => {
  jest.mocked(spawnForOutput).mockRejectedValueOnce(new Error("ENOENT"));
  await expect(readResolution("a.mp4")).resolves.toBeNull();
});

/** What ffmpeg's loudnorm filter writes at the end. */
const loudnessReport = (loudness: string, peak: string) => `[Parsed_loudnorm_0]\n{\n\t"input_i" : "${loudness}",\n\t"input_tp" : "${peak}"\n}`;

it.each([
  ["a quiet file", "-20.00", "-9.00", 6],
  ["a quiet file with a loud peak", "-20.00", "-3.50", 2.5],
  ["a loud file", "-8.25", "0.50", -5.75],
  ["next to no difference", "-14.20", "-3.00", 0],
  ["silence", "-inf", "-inf", 0],
])("works out the gain for %s", (_name, loudness, peak, gain) => {
  expect(loudnessGain(loudnessReport(loudness, peak))).toBe(gain);
});

it("changes nothing without a report", () => {
  expect(loudnessGain("")).toBe(0);
});

describe("tags and chapters", () => {
  const CHAPTERS = [
    { title: "One", start_time: 0, end_time: 10 },
    { title: "Two", start_time: 10, end_time: 20.5 },
  ];
  let folder: string;
  /** What ffmpeg was called with, without the part that never changes. */
  let calls: string[][];
  let picture: Buffer | null;

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), "media-"));
    calls = [];
    picture = null;
    jest.mocked(spawnForOutput).mockImplementation(async (command, args) => {
      expect([command, ...args.slice(0, 4)]).toEqual(["ffmpeg", "-v", "error", "-nostdin", "-y"]);
      const target = args[args.length - 1];
      if (args.includes("image2pipe") && !picture) throw new Error("no cover");
      fs.writeFileSync(target, args.includes("image2pipe") ? picture! : "changed");
      calls.push(args.slice(4));
      return "";
    });
  });
  afterEach(() => {
    jest.mocked(spawnForOutput).mockReset();
    fs.rmSync(folder, { recursive: true });
  });

  function file(name: string): string {
    fs.writeFileSync(path.join(folder, name), "original");
    return path.join(folder, name);
  }

  it.each([
    [{ format: { tags: { title: "T", artist: "A", album: "B" } } }, { title: "T", artist: "A", album: "B" }],
    [{ streams: [{ tags: { TITLE: "T" } }], format: {} }, { title: "T", artist: "", album: "" }],
    [{}, { title: "", artist: "", album: "" }],
  ])("reads the tags from %j", async (answer, tags) => {
    jest.mocked(spawnForOutput).mockReset().mockResolvedValueOnce(JSON.stringify(answer));
    await expect(readTags("a.mp3")).resolves.toEqual(tags);
  });

  it("replaces the tags and keeps the rest of the file", async () => {
    const mp3 = file("a.mp3");
    await writeTags(mp3, { title: "T", artist: "A", album: "" });
    expect(calls).toEqual([
      ["-i", mp3, "-map", "0", "-dn", "-ignore_unknown", "-c", "copy", "-map_chapters", "0", "-id3v2_version", "3",
        "-metadata", "title=T", "-metadata", "artist=A", "-metadata", "album=", path.join(folder, "a.changed.mp3")],
    ]);
    expect(fs.readFileSync(mp3, "utf-8")).toBe("changed");
    expect(fs.readdirSync(folder)).toEqual(["a.mp3"]);
  });

  it.each([
    ["a.mp3", ["-c:a", "libmp3lame", "-b:a", "192k"]],
    ["a.flac", ["-c:a", "flac"]],
  ])("evens out the loudness of %s as a whole", async (name, encoder) => {
    const song = file(name);
    jest.mocked(spawnForOutput).mockResolvedValueOnce(loudnessReport("-20.00", "-9.00"));
    await expect(evenOutLoudness(song, "192")).resolves.toBe(6);
    expect(calls[0].join(" ")).toContain([...encoder, "-af", "volume=6dB"].join(" "));
    expect(fs.readFileSync(song, "utf-8")).toBe("changed");
  });

  it("does not encode a file again that is as loud as it should be", async () => {
    const song = file("a.mp3");
    jest.mocked(spawnForOutput).mockResolvedValueOnce(loudnessReport("-14.00", "-3.00"));
    await expect(evenOutLoudness(song, "192")).resolves.toBe(0);
    expect(calls).toEqual([]);
  });

  it.each([
    ["a.mp4", "-c copy"],
    ["a.mp3", "-vn -c:a libmp3lame -b:a 320k"],
  ])("makes %s of an unfinished recording", async (name, encoder) => {
    const part = file("a.mp4.part");
    await finishRecording([part], path.join(folder, name), "320");
    expect(calls[0].join(" ")).toBe(`-i ${part} ${encoder} ${path.join(folder, name)}`);
    expect(fs.readdirSync(folder)).toEqual([name]);
  });

  it.each([
    ["a.mp4", "-c copy"],
    ["a.mp3", "-vn -c:a libmp3lame -b:a 320k"],
  ])("makes %s of picture and sound recorded in a file each", async (name, encoder) => {
    const parts = [file("a.f140.mp4.part"), file("a.f299.mp4.part")];
    await finishRecording(parts, path.join(folder, name), "320");
    expect(calls[0].join(" ")).toBe(`-i ${parts[0]} -i ${parts[1]} ${encoder} ${path.join(folder, name)}`);
    expect(fs.readdirSync(folder)).toEqual([name]);
  });

  it("puts a GIF in the place of a video", async () => {
    const video = file("a.mp4");
    await convertToGif(video, path.join(folder, "a.gif"));
    expect(calls[0].join(" ")).toMatch(/^-i \S+a\.mp4 -an -vf fps=12,.*paletteuse.* -loop 0 \S+a\.gif$/);
    expect(fs.readdirSync(folder)).toEqual(["a.gif"]);
  });

  it("leaves the file alone if that fails", async () => {
    const m4a = file("a.m4a");
    jest.mocked(spawnForOutput).mockRejectedValue(new Error("disk full"));
    await expect(writeTags(m4a, { title: "T", artist: "A", album: "" })).rejects.toThrow("disk full");
    expect(fs.readFileSync(m4a, "utf-8")).toBe("original");
    expect(fs.readdirSync(folder)).toEqual(["a.m4a"]);
  });

  it.each([
    ["image/jpeg", Buffer.from([0xff, 0xd8, 1])],
    ["image/png", Buffer.from([0x89, 0x50, 1])],
  ])("puts the cover of an Opus file back as %s", async (type, data) => {
    picture = data;
    const opus = file("a.opus");
    let block = "";
    const copy = jest.mocked(spawnForOutput).getMockImplementation()!;
    jest.mocked(spawnForOutput).mockImplementation(async (command, args) => {
      if (args.includes("1:g")) block = fs.readFileSync(`${opus}.cover.txt`, "utf-8");
      return copy(command, args);
    });
    await writeTags(opus, { title: "T", artist: "A", album: "B" });
    const bytes = Buffer.from(block.split("PICTURE=")[1].replaceAll("\\=", "="), "base64");
    expect(bytes.toString("latin1", 8, 8 + type.length)).toBe(type);
    expect(bytes.subarray(-data.length)).toEqual(data);
    expect(calls[1]).toEqual(expect.arrayContaining(["-map_metadata:s:a:0", "1:g", "0:a", "-metadata:s:a:0", "title=T"]));
    expect(fs.readdirSync(folder)).toEqual(["a.opus"]);
  });

  it("does without a cover if an Opus file has none", async () => {
    await writeTags(file("a.opus"), { title: "T", artist: "A", album: "B" });
    expect(calls).toHaveLength(1);
    expect(calls[0]).not.toContain("1:g");
  });

  it("makes a numbered file per chapter", async () => {
    const flac = file("a.flac");
    const tracks = await splitByChapters(flac, CHAPTERS, "Mix");
    expect(tracks).toEqual([
      { id: expect.any(String), title: "One", duration: 10 },
      { id: expect.any(String), title: "Two", duration: 10.5 },
    ]);
    expect(calls[1]).toEqual([
      "-ss", "10", "-to", "20.5", "-i", flac, "-map", "0", "-dn", "-ignore_unknown", "-c", "copy", "-c:a", "flac", "-map_chapters", "-1",
      "-metadata", "title=Two", "-metadata", "album=Mix", "-metadata", "track=2", path.join(folder, `${tracks[1].id}.flac`),
    ]);
  });

  it("leaves no tracks behind when it is stopped", async () => {
    const mp4 = file("a.mp4");
    const controller = new AbortController();
    const copy = jest.mocked(spawnForOutput).getMockImplementation()!;
    jest.mocked(spawnForOutput).mockImplementation(async (command, args) => {
      controller.abort();
      return copy(command, args);
    });
    await expect(splitByChapters(mp4, CHAPTERS, "Mix", controller.signal)).rejects.toThrow();
    expect(calls).toHaveLength(1);
    expect(fs.readdirSync(folder)).toEqual(["a.mp4"]);
  });
});
