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

/** Copies a media file with other tags, and only the part within `chapter` if there is one. Mirrored in MediaFiles.kt. */
async function copyWithTags(source: string, target: string, tags: Record<string, string>, coverPath: string | null, chapter?: Chapter): Promise<void> {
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

/** Replaces the tags of an audio file; everything else in it stays, the cover included. */
export async function writeTags(filePath: string, tags: AudioTags): Promise<void> {
  const ext = path.extname(filePath);
  const changedPath = `${filePath.slice(0, -ext.length)}.tags${ext}`;
  try {
    await withCover(filePath, (coverPath) => copyWithTags(filePath, changedPath, { ...tags }, coverPath));
    fs.renameSync(changedPath, filePath);
  } catch (err) {
    fs.rmSync(changedPath, { force: true });
    throw err;
  }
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
