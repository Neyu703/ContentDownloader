import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { spawnForOutput } from "./utils.js";

/** What a music player sorts by; an empty text stands for a missing one. */
export interface AudioTags {
  title: string;
  artist: string;
  album: string;
}

/** As yt-dlp names them. */
export interface Chapter {
  title: string;
  start_time: number;
  end_time: number;
}

/** One file of a download that was split by its chapters. */
export interface Track {
  id: string;
  title: string;
  /** In seconds. */
  duration: number;
}

const PICTURE_TYPE_FRONT_COVER = 3;

/** The shorter side of a video file, as qualities name it, or null if ffprobe can't tell. */
export async function readResolution(filePath: string): Promise<number | null> {
  try {
    const size = await spawnForOutput("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", filePath]);
    const shorterSide = Math.min(...size.trim().split(",").slice(0, 2).map(Number));
    return Number.isFinite(shorterSide) && shorterSide > 0 ? shorterSide : null;
  } catch {
    return null;
  }
}

export async function readTags(filePath: string): Promise<AudioTags> {
  const answer = await spawnForOutput("ffprobe", ["-v", "error", "-select_streams", "a:0", "-show_entries", "format_tags:stream_tags", "-of", "json", filePath]);
  const { format, streams } = JSON.parse(answer) as { format?: { tags?: Record<string, string> }; streams?: { tags?: Record<string, string> }[] };
  // Opus files carry them at the stream, and some formats write their names in capitals.
  const tags = Object.entries({ ...streams?.[0]?.tags, ...format?.tags });
  const find = (name: string) => tags.find(([key]) => key.toLowerCase() === name)?.[1] ?? "";
  return { title: find("title"), artist: find("artist"), album: find("album") };
}

/** A picture as Opus files carry it, in the form ffmpeg reads tags from. */
function pictureTag(picture: Buffer): string {
  const type = Buffer.from(picture[0] === 0x89 ? "image/png" : "image/jpeg");
  const numbers = (...values: number[]) => Buffer.concat(values.map((value) => {
    const bytes = Buffer.alloc(4);
    bytes.writeUInt32BE(value);
    return bytes;
  }));
  // Width, height, colour depth and number of colours may stay open, as may the description.
  const block = Buffer.concat([numbers(PICTURE_TYPE_FRONT_COVER, type.length), type, numbers(0, 0, 0, 0, 0, picture.length), picture]);
  return `;FFMETADATA1\nMETADATA_BLOCK_PICTURE=${block.toString("base64").replaceAll("=", "\\=")}\n`;
}

/**
 * ffmpeg can't copy the cover of an Opus file, only read it: this puts it into a file to take it over from.
 * Returns that file, or null if there is no cover.
 */
async function extractOpusCover(filePath: string): Promise<string | null> {
  const picturePath = `${filePath}.cover`;
  const tagPath = `${filePath}.cover.txt`;
  try {
    await spawnForOutput("ffmpeg", ["-v", "error", "-nostdin", "-y", "-i", filePath, "-map", "0:v", "-c", "copy", "-f", "image2pipe", picturePath]);
    fs.writeFileSync(tagPath, pictureTag(fs.readFileSync(picturePath)));
    return tagPath;
  } catch {
    return null;
  } finally {
    fs.rmSync(picturePath, { force: true });
  }
}

/** Copies a media file with other tags, and only the part within `chapter` if there is one. `soundArgs` encode the sound anew. Mirrored in MediaFiles.kt. */
async function copyWithTags(source: string, target: string, tags: Record<string, string>, coverPath: string | null, chapter?: Chapter, soundArgs: string[] = []): Promise<void> {
  const ext = path.extname(source);
  const isOpus = ext === ".opus";
  await spawnForOutput("ffmpeg", [
    "-v", "error", "-nostdin", "-y",
    ...(chapter ? ["-ss", String(chapter.start_time), "-to", String(chapter.end_time)] : []),
    "-i", source,
    ...(coverPath ? ["-i", coverPath, "-map_metadata:s:a:0", "0:s:a:0", "-map_metadata:s:a:0", "1:g"] : []),
    "-map", isOpus ? "0:a" : "0",
    "-dn", "-ignore_unknown",
    "-c", "copy",
    // A copied FLAC would still claim the length of the whole file. Encoding it again loses nothing.
    ...(chapter && ext === ".flac" ? ["-c:a", "flac"] : []),
    ...soundArgs,
    ...(chapter ? ["-map_chapters", "-1"] : ["-map_chapters", "0"]),
    // The version every player reads.
    ...(ext === ".mp3" ? ["-id3v2_version", "3"] : []),
    ...Object.entries(tags).flatMap(([name, value]) => [isOpus ? "-metadata:s:a:0" : "-metadata", `${name}=${value}`]),
    target,
  ]);
}

/** Runs `action` with the cover that an Opus file needs extra care for. */
async function withCover<T>(filePath: string, action: (coverPath: string | null) => Promise<T>): Promise<T> {
  const coverPath = path.extname(filePath) === ".opus" ? await extractOpusCover(filePath) : null;
  try {
    return await action(coverPath);
  } finally {
    if (coverPath) fs.rmSync(coverPath, { force: true });
  }
}

/** Replaces a file by a changed copy of it, or leaves it alone if that fails. */
async function rewrite(filePath: string, change: (changedPath: string, coverPath: string | null) => Promise<void>): Promise<void> {
  const ext = path.extname(filePath);
  const changedPath = `${filePath.slice(0, -ext.length)}.changed${ext}`;
  try {
    await withCover(filePath, (coverPath) => change(changedPath, coverPath));
    fs.renameSync(changedPath, filePath);
  } catch (err) {
    fs.rmSync(changedPath, { force: true });
    throw err;
  }
}

/** Replaces the tags of an audio file; everything else in it stays, the cover included. */
export async function writeTags(filePath: string, tags: AudioTags): Promise<void> {
  await rewrite(filePath, (changedPath, coverPath) => copyWithTags(filePath, changedPath, { ...tags }, coverPath));
}

/** What streaming services aim for, in LUFS. */
const TARGET_LOUDNESS = -14;
/** Peaks stay below this, in dB, or they would be distorted. */
const PEAK_LIMIT = -1;
/** Nobody hears less, in dB. */
const MIN_GAIN = 0.5;

/** How each kind of file is encoded again; an MP3 keeps the bitrate it was made with. */
const SOUND_ENCODERS: Record<string, string[]> = {
  ".m4a": ["-c:a", "aac", "-b:a", "192k"],
  ".opus": ["-c:a", "libopus", "-b:a", "160k"],
  ".flac": ["-c:a", "flac"],
};

const encoderFor = (ext: string, quality: string): string[] => SOUND_ENCODERS[ext] ?? ["-c:a", "libmp3lame", "-b:a", `${quality}k`];

/** The change in dB that `report`, as ffmpeg's loudnorm filter writes it, asks for; 0 for silence and for next to nothing. */
export function loudnessGain(report: string): number {
  const measured = (name: string) => Number(new RegExp(`"${name}"\\s*:\\s*"([^"]+)"`).exec(report)?.[1]);
  const gain = Math.min(TARGET_LOUDNESS - measured("input_i"), PEAK_LIMIT - measured("input_tp"));
  return Number.isFinite(gain) && Math.abs(gain) >= MIN_GAIN ? Number(gain.toFixed(2)) : 0;
}

/**
 * Makes an audio file as loud as all others, as a whole: quiet passages stay quiet. Returns the change in dB.
 * Mirrored in MediaFiles.kt.
 */
export async function evenOutLoudness(filePath: string, quality: string): Promise<number> {
  const report = await spawnForOutput(
    "ffmpeg",
    ["-hide_banner", "-nostdin", "-i", filePath, "-map", "0:a:0", "-af", "loudnorm=print_format=json", "-f", "null", "-"],
    "stderr"
  );
  const gain = loudnessGain(report);
  if (gain === 0) return 0;
  const encoder = encoderFor(path.extname(filePath), quality);
  await rewrite(filePath, (changedPath, coverPath) =>
    copyWithTags(filePath, changedPath, {}, coverPath, undefined, [...encoder, "-af", `volume=${gain}dB`])
  );
  return gain;
}

/** Makes the wanted file of an unfinished recording. Mirrored in MediaFiles.kt. */
export async function finishRecording(partPaths: string[], filePath: string, quality: string): Promise<void> {
  const ext = path.extname(filePath);
  const sound = ext === ".mp4" ? ["-c", "copy"] : ["-vn", ...encoderFor(ext, quality)];
  await spawnForOutput("ffmpeg", ["-v", "error", "-nostdin", "-y", ...partPaths.flatMap((part) => ["-i", part]), ...sound, filePath]);
  for (const part of partPaths) fs.rmSync(part, { force: true });
}

/** Fits into a square of this many pixels, or keeps its size if it is smaller. */
const GIF_SIZE = 480;
/** Enough pictures for smooth movement, in colours picked from the video itself. */
const GIF_FILTER =
  `fps=12,scale='min(${GIF_SIZE},iw)':'min(${GIF_SIZE},ih)':force_original_aspect_ratio=decrease:flags=lanczos,` +
  "split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle";

/** Turns a video into a GIF beside it, which takes its place. Mirrored in MediaFiles.kt. */
export async function convertToGif(videoPath: string, gifPath: string): Promise<void> {
  await spawnForOutput("ffmpeg", ["-v", "error", "-nostdin", "-y", "-i", videoPath, "-an", "-vf", GIF_FILTER, "-loop", "0", gifPath]);
  fs.rmSync(videoPath, { force: true });
}

/** Makes one file per chapter beside `filePath`, each named after an id of its own. `title` becomes their album. */
export async function splitByChapters(filePath: string, chapters: Chapter[], title: string, signal?: AbortSignal): Promise<Track[]> {
  const ext = path.extname(filePath);
  const tracks = chapters.map((chapter) => ({ id: randomUUID(), title: chapter.title, duration: chapter.end_time - chapter.start_time }));
  const pathOf = ({ id }: Track) => path.join(path.dirname(filePath), `${id}${ext}`);
  try {
    await withCover(filePath, async (coverPath) => {
      for (const [index, chapter] of chapters.entries()) {
        signal?.throwIfAborted();
        await copyWithTags(filePath, pathOf(tracks[index]), { title: chapter.title, album: title, track: String(index + 1) }, coverPath, chapter);
      }
    });
    signal?.throwIfAborted();
    return tracks;
  } catch (err) {
    for (const track of tracks) fs.rmSync(pathOf(track), { force: true });
    throw err;
  }
}
