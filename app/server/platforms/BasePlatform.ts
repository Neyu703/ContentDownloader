import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { delay, errorMessage, isHttpOrHttps } from "../utils.js";
import { whenOnline } from "../connection.js";
import { cookiesArgs } from "../cookies.js";
import { deleteDownloadFiles, findPartialFiles } from "../downloadFiles.js";
import { DownloadPausedError } from "../downloadQueue.js";
import { DownloadLogger } from "../downloadLog.js";
import { cachedInfo, hasCachedInfo } from "../infoCache.js";
import { getRecording, noteRecording, unfinishedJobIds } from "../jobStore.js";
import { DOWNLOADS_DIR, getYtDlpVersion, isFfmpegAvailable } from "../environment.js";
import { convertToGif, evenOutLoudness, finishRecording, readResolution, splitByChapters, type Chapter, type Track } from "../mediaFile.js";
import { record } from "../recordings.js";
import { runYtDlp, runYtDlpQuery, YtDlpTimeoutError } from "../ytdlpProcess.js";
import { parseClipProgress, parseProgressLine, type ProgressUpdate } from "../progress.js";
import { describeFailure, isPermanentFailure } from "./failures.js";
import { pickTitle } from "./titleQuality.js";
import { STANDARD_OPTIONS, type ConvertResult, type DownloadOptions, type MediaFormat, type Platform, type SourceFormat, type UserFacingError, type VideoInfo } from "./Platform.js";

/** Total download attempts per job (including the first try) before a transient failure gives up. */
const MAX_ATTEMPTS = 3;
const RETRY_DELAY_MS = 2000;
/** What yt-dlp says when the source refuses to go on in the middle of a file; it then starts from the beginning. */
const UNABLE_TO_RESUME_PATTERN = /unable to resume/i;

const H264 = "[vcodec~='^(avc|h264)']";
const AAC = "[acodec~='^(mp4a|aac)']";
/** For "plays everywhere"; only the last two, for sources without such streams, have to be converted. */
const PLAYS_EVERYWHERE = [`bestvideo*${H264}+bestaudio${AAC}`, `best${H264}${AAC}`, "bestvideo*[ext=webm]+bestaudio[ext=webm]", "bestvideo*+bestaudio", "best"].join("/");
/** A stream that already has the wanted codec is kept as it is instead of being encoded once more. */
const AUDIO_SOURCES: Record<string, string> = { m4a: `bestaudio${AAC}/bestaudio/best`, opus: "bestaudio[acodec=opus]/bestaudio/best" };

/**
 * The same selection with sound in `language` before the one without that wish. Mirrored in BasePlatform.kt.
 * "bestvideo" without the star: a video that brings its own sound would keep that one.
 */
function inLanguage(selector: string, language: string | undefined): string {
  if (!language) return selector;
  const inWanted = selector.split("/").map((choice) => `${choice.replace("bestvideo*", "bestvideo")}[language=${language}]`);
  return [...inWanted, selector].join("/");
}

/** Whether only SponsorBlock did not answer; yt-dlp then finishes the file and reports a failure all the same. */
function isOnlySponsorBlockMissing(err: unknown): boolean {
  const errors = errorMessage(err).split("\n").filter((line) => line.startsWith("ERROR:"));
  return errors.length > 0 && errors.every((line) => line.includes("SponsorBlock"));
}

function toSourceFormat({ ext, vcodec, acodec, width, height, filesize, filesize_approx, tbr, language, language_preference }: SourceFormat): SourceFormat {
  return { ext, vcodec, acodec, width, height, filesize, filesize_approx, tbr, language, language_preference };
}

/** What yt-dlp has noted down about the chapters; none if it found none. A retry adds another line. */
function readChapters(chaptersPath: string): Chapter[] {
  try {
    const lines = fs.readFileSync(chaptersPath, "utf-8").trim().split("\n");
    const chapters: unknown = JSON.parse(lines[lines.length - 1]);
    return Array.isArray(chapters) ? chapters : [];
  } catch {
    return [];
  }
}

/** The same subtitles for a file of their own and for the ones inside a video. Some sites only have generated ones. */
function subtitleArgs(language: string): string[] {
  return ["--write-subs", "--write-auto-subs", "--sub-langs", language, "--sub-format", "srt/best"];
}

/** A numeric audio quality is an MP3 bitrate, every other one names the codec itself. */
function audioExt(quality: string): "mp3" | "m4a" | "opus" | "flac" {
  return quality === "m4a" || quality === "opus" || quality === "flac" ? quality : "mp3";
}

/** A file of one download: all of them are named after its id. */
const downloadPath = (id: string, ext: string): string => path.join(DOWNLOADS_DIR, `${id}.${ext}`);

/**
 * Generic yt-dlp behavior shared by every platform: metadata lookup, format-arg selection, and a
 * retrying download. Concrete platforms only override what actually differs (see YouTube).
 */
export abstract class BasePlatform implements Platform {
  abstract readonly id: string;

  constructor(protected readonly url: string) {}

  checkAvailability(): void {
    const parsed = new URL(this.url);
    if (!isHttpOrHttps(parsed)) {
      throw new Error(`Unsupported URL scheme: ${parsed.protocol}`);
    }
  }

  /** Extra arguments of every call for this site. */
  protected siteArgs(): string[] {
    return [];
  }

  /** The exact yt-dlp argv used for a metadata-only lookup, shared by fetchInfo() and its download-log entry. */
  private infoArgs(): string[] {
    return ["--dump-json", "--no-playlist", "--no-warnings", "--no-plugin-dirs", ...this.siteArgs(), ...cookiesArgs(), this.url];
  }

  lookUpInfo(): Promise<VideoInfo> {
    return cachedInfo(this.url, () => this.fetchInfo());
  }

  async fetchInfo(): Promise<VideoInfo> {
    // Metadata only (no format URLs needed here), so skip the PO-token provider plugin — it checks
    // Node/Deno availability on every yt-dlp invocation, which alone costs ~7-10s.
    const stdout = await runYtDlpQuery(this.infoArgs());
    const data = JSON.parse(stdout);
    return {
      title: pickTitle({
        title: data.title,
        description: data.description,
        uploader: data.uploader,
        uploadDate: data.upload_date,
        id: data.id,
      }),
      duration: data.duration ?? 0,
      thumbnail: data.thumbnail ?? null,
      uploader: data.uploader ?? null,
      uploadDate: data.upload_date ?? null,
      videoId: data.id ?? null,
      formats: Array.isArray(data.formats) ? data.formats.map(toSourceFormat) : undefined,
      chapterCount: Array.isArray(data.chapters) ? data.chapters.length : 0,
      subtitles: Object.keys(data.subtitles ?? {}),
      automaticCaptions: Object.keys(data.automatic_captions ?? {}),
      language: data.language ?? null,
      isLive: data.is_live === true,
    };
  }

  /** Extra arguments that cut segments out of the finished file. */
  protected segmentArgs(_options: DownloadOptions): string[] {
    return [];
  }

  buildFormatArgs(format: MediaFormat, quality: string, { playsEverywhere, trackNumber, audioLanguage }: DownloadOptions = STANDARD_OPTIONS): string[] {
    if (format === "audio") {
      const codec = audioExt(quality);
      return [
        "-f",
        inLanguage(AUDIO_SOURCES[quality] ?? "bestaudio/best", audioLanguage),
        "-x",
        "--audio-format",
        codec,
        "--audio-quality",
        codec === "mp3" ? `${quality}K` : "0",
        "--embed-thumbnail",
        "--embed-metadata",
        ...(trackNumber ? ["--parse-metadata", `${trackNumber}:%(meta_track)s`] : []),
      ];
    }

    // Sorted by "res", the shorter side, instead of filtered by height: a portrait video is higher than its quality says.
    return [
      "-f",
      inLanguage(playsEverywhere ? PLAYS_EVERYWHERE : "bestvideo*+bestaudio/best", audioLanguage),
      ...(quality === "best" ? [] : ["-S", `res:${quality}`]),
      playsEverywhere ? "--recode-video" : "--merge-output-format",
      "mp4",
      // Audio files get them together with their other tags.
      "--embed-chapters",
    ];
  }

  /** Extra arguments for a part of the video, and for subtitles in it. */
  private extraArgs(format: MediaFormat, { clip, subtitleLanguage }: DownloadOptions): string[] {
    return [
      // The chapters would keep the times of the whole video.
      ...(clip ? ["--download-sections", `*${clip.start}-${clip.end}`, "--no-embed-chapters"] : []),
      // A video is worth having without them too, so nothing ends because they can't be loaded.
      ...(subtitleLanguage && format === "video"
        ? [...subtitleArgs(subtitleLanguage), "--embed-subs", "--compat-options", "no-keep-subs", "--ignore-errors"]
        : []),
    ];
  }

  async fetchSubtitles(language: string): Promise<string | null> {
    const id = randomUUID();
    try {
      await runYtDlpQuery([
        "--skip-download", "--no-playlist", "--no-warnings", "--ignore-no-formats-error",
        ...subtitleArgs(language), "--convert-subs", "srt",
        ...this.siteArgs(), ...cookiesArgs(),
        "-o", downloadPath(id, "%(ext)s"),
        this.url,
      ]);
      const filePath = downloadPath(id, `${language}.srt`);
      return fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf-8") : null;
    } finally {
      deleteDownloadFiles(id);
    }
  }

  isRetryableError(err: unknown): boolean {
    return !isPermanentFailure(err);
  }

  describeError(err: unknown): UserFacingError {
    if (err instanceof YtDlpTimeoutError) return { key: "errors.lookupTimedOut" };
    return describeFailure(err) ?? { key: "errors.raw", params: { raw: errorMessage(err) } };
  }

  /**
   * Builds a permanent-failure check from a regex: subclasses use this to flag a known-unretryable
   * yt-dlp error (e.g. an Instagram slideshow, YouTube's sign-in gate) without each re-implementing
   * the same match-against-errorMessage boilerplate.
   */
  protected static permanentFailureMatcher(pattern: RegExp): (err: unknown) => boolean {
    return (err) => pattern.test(errorMessage(err));
  }

  /** Formats an elapsed duration since `startedAt` (ms epoch) as e.g. "1.8s". */
  private static elapsedSince(startedAt: number): string {
    return `${((Date.now() - startedAt) / 1000).toFixed(1)}s`;
  }

  /** Best-effort file size in MB for the RESULT log line; "unknown" if the file can't be stat'd. */
  private static fileSizeMB(filePath: string): string {
    try {
      return (fs.statSync(filePath).size / (1024 * 1024)).toFixed(2);
    } catch {
      return "unknown";
    }
  }

  async download(
    format: MediaFormat,
    quality: string,
    onProgress: (update: ProgressUpdate) => void,
    signal?: AbortSignal,
    id: string = randomUUID(),
    options: DownloadOptions = STANDARD_OPTIONS
  ): Promise<ConvertResult> {
    signal?.throwIfAborted();
    const logger = new DownloadLogger(id, unfinishedJobIds());
    const startedAt = Date.now();

    logger.section(`DOWNLOAD job=${id} platform=${this.id}`);
    logger.line(`url=${this.url} format=${format} quality=${quality}`);
    logger.line(`yt-dlp=${getYtDlpVersion() ?? "unknown"} ffmpeg=${isFfmpegAvailable() ? "available" : "unavailable"}`);

    try {
      const loadedExt = format === "audio" ? audioExt(quality) : "mp4";
      const loadedPath = downloadPath(id, loadedExt);
      // With something of a recording there, it is finished without a lookup: the link may be an ordinary video by now.
      const noted = getRecording(id);
      const recording = noted && (findPartialFiles(id).length > 0 || fs.existsSync(loadedPath)) ? noted : undefined;
      const info = recording ? { ...recording, isLive: true } : await this.lookUpForDownload(onProgress, logger, signal);

      const ext: ConvertResult["ext"] = options.asGif ? "gif" : loadedExt;
      const chaptersPath = downloadPath(id, "chapters.json");
      const downloadArgs = [
        ...this.buildFormatArgs(format, quality, options),
        ...this.segmentArgs(options),
        ...this.extraArgs(format, options),
        // As they are once segments were cut out. The path is a template, in which a % has a meaning.
        ...(options.splitChapters ? ["--print-to-file", "after_move:%(chapters)j", chaptersPath.replaceAll("%", "%%")] : []),
        "--no-playlist",
        "--no-warnings",
        ...this.siteArgs(),
        ...cookiesArgs(),
        "-o",
        downloadPath(id, "%(ext)s"),
        this.url,
      ];

      const filePath = downloadPath(id, ext);
      noteRecording(id, info.isLive ? { title: info.title, uploader: info.uploader, uploadDate: info.uploadDate ?? null } : undefined);
      if (info.isLive) await this.recordStream(id, downloadArgs, loadedPath, quality, onProgress, logger, signal);
      else await this.downloadWithRetry(downloadArgs, loadedPath, format, options, info.title, onProgress, logger, signal);
      if (options.asGif) {
        onProgress({ stage: "converting", messageKey: "job.makingGif", progress: null });
        await convertToGif(loadedPath, filePath);
        signal?.throwIfAborted();
      }
      if (options.evenLoudness && format === "audio") await this.evenOut(filePath, quality, onProgress, logger, signal);

      const sizeMB = BasePlatform.fileSizeMB(filePath);
      logger.section("RESULT");
      logger.line(`SUCCESS after ${BasePlatform.elapsedSince(startedAt)} total, file=${filePath} size=${sizeMB}MB`);
      const resolution = format === "video" ? await readResolution(filePath) : null;
      const tracks = options.splitChapters ? await this.split(filePath, chaptersPath, info.title, onProgress, logger, signal) : undefined;
      if (tracks) deleteDownloadFiles(id);
      return { id, title: info.title, ext, uploader: info.uploader, uploadDate: info.uploadDate, resolution, tracks };
    } catch (err) {
      logger.section("RESULT");
      if (signal?.reason instanceof DownloadPausedError) {
        logger.line(`PAUSED after ${BasePlatform.elapsedSince(startedAt)}`);
        throw signal.reason;
      }
      deleteDownloadFiles(id);
      logger.line(`FAILED after ${BasePlatform.elapsedSince(startedAt)} total: ${errorMessage(err)}`);
      throw err;
    }
  }

  /** The lookup of a download, waiting for the connection if need be, and noted in its log. */
  private async lookUpForDownload(onProgress: (update: ProgressUpdate) => void, logger: DownloadLogger, signal?: AbortSignal): Promise<VideoInfo> {
    onProgress({ stage: "fetching_info", messageKey: "job.fetchingInfo", progress: null });
    logger.section("FETCH INFO");
    if (hasCachedInfo(this.url)) logger.line("metadata reused from an earlier lookup");
    else logger.command(this.infoArgs());
    const infoStartedAt = Date.now();
    const info = await this.whenOnline(() => this.lookUpInfo(), onProgress, logger, signal);
    signal?.throwIfAborted();
    logger.line(`resolved in ${BasePlatform.elapsedSince(infoStartedAt)}`);
    logger.line(
      `title="${info.title}" uploader=${info.uploader ?? "null"} uploadDate=${info.uploadDate ?? "null"} id=${info.videoId ?? "null"} duration=${info.duration}`
    );
    return info;
  }

  /** Records a live stream until it ends or is ended. There is no second attempt: that would begin again, over what is there. */
  private async recordStream(
    id: string,
    downloadArgs: string[],
    filePath: string,
    quality: string,
    onProgress: (update: ProgressUpdate) => void,
    logger: DownloadLogger,
    signal?: AbortSignal
  ): Promise<void> {
    logger.section("RECORDING");
    const finishing: ProgressUpdate = { stage: "converting", messageKey: "job.finishingRecording", progress: null };
    // One from before a restart of the server is finished instead: a new one would begin again over it.
    if (findPartialFiles(id).length === 0 && !fs.existsSync(filePath)) {
      await record(id, async (end) => {
        logger.command(downloadArgs);
        onProgress({ stage: "downloading", messageKey: "job.recording", progress: null, recordingSince: Date.now() });
        end.addEventListener("abort", () => onProgress(finishing), { once: true });
        try {
          await runYtDlp(downloadArgs, (line) => logger.line(line), signal, end);
        } catch (err) {
          if (signal?.aborted || findPartialFiles(id).length === 0) throw err;
          logger.line(`recording broke off: ${errorMessage(err)}`);
        }
      });
    }
    if (fs.existsSync(filePath)) return;
    const partPaths = findPartialFiles(id);
    if (partPaths.length === 0) throw new Error("Nothing was recorded.");
    onProgress(finishing);
    await finishRecording(partPaths, filePath, quality);
  }

  /** The file is good without it too, so a failure is only noted down. */
  private async evenOut(
    filePath: string,
    quality: string,
    onProgress: (update: ProgressUpdate) => void,
    logger: DownloadLogger,
    signal?: AbortSignal
  ): Promise<void> {
    onProgress({ stage: "converting", messageKey: "job.eveningLoudness", progress: null });
    try {
      logger.line(`loudness changed by ${await evenOutLoudness(filePath, quality)} dB`);
    } catch (err) {
      logger.line(`loudness left as it is: ${errorMessage(err)}`);
    }
    signal?.throwIfAborted();
  }

  /** One file per chapter, or undefined if there is nothing to split. */
  private async split(
    filePath: string,
    chaptersPath: string,
    title: string,
    onProgress: (update: ProgressUpdate) => void,
    logger: DownloadLogger,
    signal?: AbortSignal
  ): Promise<Track[] | undefined> {
    const chapters = readChapters(chaptersPath);
    // Whatever is named after the download counts as its result.
    fs.rmSync(chaptersPath, { force: true });
    logger.line(`splitting into ${chapters.length} chapters`);
    if (chapters.length < 2) return undefined;
    onProgress({ stage: "converting", messageKey: "job.splitting", messageParams: { count: chapters.length }, progress: null });
    return splitByChapters(filePath, chapters, title, signal);
  }

  /** Runs `attempt`, waiting for the connection as long as the server is offline. */
  private whenOnline<T>(
    attempt: () => Promise<T>,
    onProgress: (update: ProgressUpdate) => void,
    logger: DownloadLogger,
    signal?: AbortSignal
  ): Promise<T> {
    const reportWaiting = () => {
      logger.line("no connection, waiting for it");
      onProgress({ stage: "waiting", messageKey: "job.waiting", progress: null });
    };
    return whenOnline(this.url, attempt, reportWaiting, signal);
  }

  /**
   * Runs the yt-dlp download itself, retrying up to MAX_ATTEMPTS times on a transient failure with
   * a fixed delay in between. A permanent failure (per isRetryableError()) or a cancelled download
   * is never retried.
   */
  private async downloadWithRetry(
    downloadArgs: string[],
    filePath: string,
    format: MediaFormat,
    { clip }: DownloadOptions,
    title: string,
    onProgress: (update: ProgressUpdate) => void,
    logger: DownloadLogger,
    signal?: AbortSignal
  ): Promise<void> {
    let hasStartedOver = false;
    const handleLine = (line: string) => {
      logger.line(line);
      hasStartedOver ||= UNABLE_TO_RESUME_PATTERN.test(line);
      const update = (clip && parseClipProgress(line, clip.end - clip.start)) || parseProgressLine(line, format);
      if (update) onProgress(hasStartedOver ? { ...update, hasStartedOver } : update);
    };

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const attemptStartedAt = Date.now();
      const runAttempt = () => {
        logger.section(`DOWNLOAD ATTEMPT ${attempt}/${MAX_ATTEMPTS}`);
        logger.command(downloadArgs);
        onProgress(
          attempt === 1
            ? { stage: "downloading", messageKey: "job.downloadingTitled", messageParams: { title }, progress: 0 }
            : {
                stage: "downloading",
                messageKey: "job.retrying",
                messageParams: { attempt, maxAttempts: MAX_ATTEMPTS },
                progress: null,
              }
        );
        return runYtDlp(downloadArgs, handleLine, signal);
      };
      try {
        await this.whenOnline(runAttempt, onProgress, logger, signal);
        return;
      } catch (err) {
        if (isOnlySponsorBlockMissing(err) && fs.existsSync(filePath)) {
          logger.line("SponsorBlock did not answer, nothing was cut out");
          return;
        }
        logger.line(`attempt ${attempt}/${MAX_ATTEMPTS} failed after ${BasePlatform.elapsedSince(attemptStartedAt)}: ${errorMessage(err)}`);
        if (signal?.aborted || attempt >= MAX_ATTEMPTS || !this.isRetryableError(err)) throw err;
        await delay(RETRY_DELAY_MS, signal);
      }
    }
  }
}
