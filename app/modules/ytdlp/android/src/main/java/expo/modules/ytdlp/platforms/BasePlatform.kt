package expo.modules.ytdlp.platforms

import android.net.Uri
import com.yausername.youtubedl_android.YoutubeDLRequest
import expo.modules.ytdlp.DownloadJob
import expo.modules.ytdlp.DownloadQueue
import expo.modules.ytdlp.JobMetadata
import expo.modules.ytdlp.LookupTimeoutException
import expo.modules.ytdlp.QUERY_TIMEOUT_MS
import expo.modules.ytdlp.executeQuery
import expo.modules.ytdlp.isHttpOrHttps
import expo.modules.ytdlp.nonEmptyTrimmedLines
import expo.modules.ytdlp.textOrNull
import expo.modules.ytdlp.toJsonObjectOrNull
import java.io.File

/** Lines from a single lightweight yt-dlp call: what the video is, and what the source offers. */
private const val METADATA_TEMPLATE = "%(.{id,title,description,thumbnail,uploader,duration,upload_date,chapters,language,is_live})j"
private const val FORMATS_TEMPLATE = "%(formats.:.{ext,vcodec,acodec,width,height,filesize,filesize_approx,tbr,language,language_preference})j"

/** Only their languages: with all addresses they would take up more than everything else. */
private const val SUBTITLES_MARK = "subtitles:"
private const val CAPTIONS_MARK = "captions:"

private const val H264 = "[vcodec~='^(avc|h264)']"
private const val AAC = "[acodec~='^(mp4a|aac)']"

/** For "plays everywhere"; only the last ones, for sources without such streams, have to be converted. */
private const val PLAYS_EVERYWHERE =
    "bestvideo*$H264+bestaudio$AAC/best$H264$AAC/bestvideo*[ext=webm]+bestaudio[ext=webm]/bestvideo*+bestaudio/best"

/** A stream that already has the wanted codec is kept as it is instead of being encoded once more. */
private val AUDIO_SOURCES = mapOf(
    "m4a" to "bestaudio$AAC/bestaudio/best",
    "opus" to "bestaudio[acodec=opus]/bestaudio/best"
)

/**
 * The same selection with sound in [language] before the one without that wish. Mirrors server/platforms/BasePlatform.ts.
 * "bestvideo" without the star: a video that brings its own sound would keep that one.
 */
private fun inLanguage(selector: String, language: String?): String {
    if (language == null) return selector
    val inWanted = selector.split("/").map { "${it.replace("bestvideo*", "bestvideo")}[language=$language]" }
    return (inWanted + selector).joinToString("/")
}

/** Sits beside the finished files, in the cache folder Android may empty when space runs out. */
private const val CACHE_DIR_NAME = "yt-dlp-cache"

private val AUDIO_CODECS = setOf("m4a", "opus", "flac")

/** A numeric audio quality is an MP3 bitrate, every other one names the codec itself. */
fun audioExt(quality: String): String = if (quality in AUDIO_CODECS) quality else "mp3"

/** The same subtitles for a file of their own and for the ones inside a video. Some sites only have generated ones. */
private fun subtitleOptions(language: String): List<Pair<String, String?>> =
    listOf("--write-subs" to null, "--write-auto-subs" to null, "--sub-langs" to language, "--sub-format" to "srt/best")

/** Where yt-dlp notes down the chapters of a download that is to be split. */
fun chaptersFile(directory: File, job: DownloadJob) = File(directory, "${job.id}.chapters.json")

/**
 * Generic yt-dlp behavior shared by every platform: metadata lookup, request building, and
 * generic error classification. Concrete platforms only override what actually differs (see
 * YouTube). Mirrors server/platforms/BasePlatform.ts.
 */
abstract class BasePlatform(protected val url: String) : Platform {
    /** Time limit for one lookup as a whole, overridden by tests. */
    internal var queryTimeoutMs: Long = QUERY_TIMEOUT_MS

    /** Extra options of every call for this site. */
    protected open val siteOptions: List<Pair<String, String?>> = emptyList()

    /** Extra options of the title lookup, for what a platform can leave out as long as nothing is downloaded. */
    protected open val metadataOptions: List<Pair<String, String?>> = emptyList()

    override fun checkAvailability() {
        val uri = Uri.parse(url)
        if (!uri.isHttpOrHttps()) {
            throw IllegalArgumentException("Unsupported URL scheme: ${uri.scheme?.lowercase()}")
        }
    }

    /**
     * The --print option implies --simulate, so this only resolves what is known about the video, without a
     * download. Cheaper than dumping the full metadata, and cancellable because it runs under the process id of the job.
     */
    override fun fetchMetadata(job: DownloadJob, cookiesPath: String?): JobMetadata {
        val request = YoutubeDLRequest(job.url)
            .addOption("--no-playlist")
            .addOption("--no-warnings")
            .addOption("--print", METADATA_TEMPLATE)
            .addOption("--print", FORMATS_TEMPLATE)
            .addOption("--print", "$SUBTITLES_MARK%(subtitles|)l")
            .addOption("--print", "$CAPTIONS_MARK%(automatic_captions|)l")
            .withCookies(cookiesPath)
        (siteOptions + metadataOptions).forEach { (name, value) -> if (value == null) request.addOption(name) else request.addOption(name, value) }
        val output = DownloadQueue.engine.executeQuery(request, job.id, System.currentTimeMillis() + queryTimeoutMs).out
        val lines = nonEmptyTrimmedLines(output)
        val json = lines.firstNotNullOfOrNull { it.toJsonObjectOrNull() } ?: return JobMetadata(job.url, null)
        val source = TitleSource(
            title = json.textOrNull("title"),
            description = json.textOrNull("description"),
            uploader = json.textOrNull("uploader"),
            uploadDate = json.textOrNull("upload_date"),
            id = json.textOrNull("id")
        )
        val languagesAfter = { mark: String ->
            lines.lastOrNull { it.startsWith(mark) }.orEmpty().removePrefix(mark).split(", ").filter(String::isNotBlank)
        }
        return JobMetadata(
            title = pickTitle(source),
            thumbnail = json.textOrNull("thumbnail"),
            uploader = source.uploader,
            duration = json.optDouble("duration").takeUnless(Double::isNaN),
            uploadDate = source.uploadDate,
            formats = lines.lastOrNull { it.startsWith("[{") },
            chapterCount = json.optJSONArray("chapters")?.length() ?: 0,
            isLive = json.optBoolean("is_live"),
            subtitles = languagesAfter(SUBTITLES_MARK),
            automaticCaptions = languagesAfter(CAPTIONS_MARK),
            language = json.textOrNull("language")
        )
    }

    override fun requestOptions(job: DownloadJob, outputTemplate: String, cookiesPath: String?): List<Pair<String, String?>> {
        val options = mutableListOf<Pair<String, String?>>()
        if (job.format == "audio") {
            options += "-f" to inLanguage(AUDIO_SOURCES[job.quality] ?: "bestaudio/best", job.options.audioLanguage)
            options += "-x" to null
            val ext = audioExt(job.quality)
            options += "--audio-format" to ext
            options += "--audio-quality" to if (ext == "mp3") "${job.quality}K" else "0"
            options += "--embed-metadata" to null
            job.options.position?.let { options += "--parse-metadata" to "${it.toInt()}:%(meta_track)s" }
        } else {
            options += "-f" to inLanguage(if (job.options.playsEverywhere) PLAYS_EVERYWHERE else "bestvideo*+bestaudio/best", job.options.audioLanguage)
            // Sorted by "res", the shorter side, instead of filtered by height: a portrait video is higher than its quality says.
            if (job.quality != "best") options += "-S" to "res:${job.quality}"
            options += (if (job.options.playsEverywhere) "--recode-video" else "--merge-output-format") to "mp4"
            // Audio files get them together with their other tags.
            options += "--embed-chapters" to null
        }
        if (job.options.splitChapters) {
            // As they are once segments were cut out. The option takes two values, the second follows as an argument of its own.
            options += "--print-to-file" to "after_move:%(chapters)j"
            options += chaptersFile(File(outputTemplate).parentFile!!, job).path.replace("%", "%%") to null
        }
        job.options.clip?.let {
            options += "--download-sections" to "*${it.start}-${it.end}"
            // They would keep the times of the whole video.
            options += "--no-embed-chapters" to null
        }
        if (job.format == "video") {
            job.options.subtitleLanguage?.let {
                options += subtitleOptions(it)
                options += "--embed-subs" to null
                options += "--compat-options" to "no-keep-subs"
                // A video is worth having without them too, so nothing ends because they can't be loaded.
                options += "--ignore-errors" to null
            }
        }
        options += "--no-playlist" to null
        options += "--no-warnings" to null
        options += siteOptions
        if (cookiesPath != null) options += "--cookies" to cookiesPath
        // Without a folder of its own youtubedl-android switches the cache off, and every YouTube download
        // would prepare the same player script again, which takes a phone the longest.
        options += "--cache-dir" to File(outputTemplate).resolveSibling(CACHE_DIR_NAME).path
        options += "-o" to outputTemplate
        return options
    }

    override fun subtitlesRequest(language: String, outputTemplate: String, cookiesPath: String?): YoutubeDLRequest =
        buildRequestFrom(
            url,
            listOf("--skip-download" to null, "--no-playlist" to null, "--no-warnings" to null, "--ignore-no-formats-error" to null) +
                subtitleOptions(language) + siteOptions + ("--convert-subs" to "srt") + ("-o" to outputTemplate)
        ).withCookies(cookiesPath)

    override fun isRetryableError(error: Throwable): Boolean = !isPermanentFailure(error)

    override fun describeError(error: Throwable, hasCookies: Boolean): Pair<String, Map<String, Any?>?> =
        if (error is LookupTimeoutException) "errors.lookupTimedOut" to null
        else describeFailure(error, hasCookies)
}
