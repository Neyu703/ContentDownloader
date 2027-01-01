package expo.modules.ytdlp

import android.content.Context
import android.media.MediaMetadataRetriever
import com.yausername.youtubedl_android.YoutubeDL
import org.json.JSONArray
import java.io.File
import kotlin.math.abs
import kotlin.math.roundToInt

private const val FFMPEG_PROGRAM = "libffmpeg.so"

/** What streaming services aim for, in LUFS. */
private const val TARGET_LOUDNESS = -14.0

/** Peaks stay below this, in dB, or they would be distorted. */
private const val PEAK_LIMIT = -1.0

/** Nobody hears less, in dB. */
private const val MIN_GAIN = 0.5

/** Enough pictures for smooth movement, no larger than 480 pixels; mirrors GIF_FILTER in server/mediaFile.ts. */
private const val GIF_FILTER =
    "fps=12,scale='min(480,iw)':'min(480,ih)':force_original_aspect_ratio=decrease:flags=lanczos," +
        "split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle"

/** How each kind of file is encoded again; an MP3 keeps the bitrate it was made with. */
private val SOUND_ENCODERS = mapOf(
    "m4a" to listOf("-c:a", "aac", "-b:a", "192k"),
    "opus" to listOf("-c:a", "libopus", "-b:a", "160k"),
    "flac" to listOf("-c:a", "flac")
)

/** One part of a download as yt-dlp names it, in seconds. */
data class Chapter(val title: String, val start: Double, val end: Double)

/** Reads and rewrites finished files with the ffmpeg that the app brings along. Mirrors server/mediaFile.ts. */
object MediaFiles {
    /** Faked by tests. */
    internal var runFfmpeg: (Context, List<String>) -> String = ::execute

    /** Returns what ffmpeg says, or throws it if it fails. */
    internal fun execute(context: Context, arguments: List<String>): String {
        val packages = File(File(context.noBackupFilesDir, YoutubeDL.baseName), "packages")
        val program = File(context.applicationInfo.nativeLibraryDir, FFMPEG_PROGRAM).path
        val builder = ProcessBuilder(listOf(program, "-v", "error", "-nostdin", "-y") + arguments).redirectErrorStream(true)
        builder.environment()["LD_LIBRARY_PATH"] = File(packages, "ffmpeg/usr/lib").path
        val process = builder.start()
        val output = process.inputStream.bufferedReader().use { it.readText() }
        if (process.waitFor() != 0) throw IllegalStateException(output.trim().ifEmpty { "ffmpeg failed" })
        return output
    }

    /** What yt-dlp has noted down about the chapters; none if it found none. A retry adds another line. */
    fun readChapters(file: File): List<Chapter> = runCatching {
        val chapters = JSONArray(nonEmptyTrimmedLines(file.readText()).last())
        (0 until chapters.length()).map(chapters::getJSONObject)
            .map { Chapter(it.getString("title"), it.getDouble("start_time"), it.getDouble("end_time")) }
    }.getOrDefault(emptyList())

    /** What a music player sorts by; an empty text stands for a missing one. */
    fun readTags(file: File): Map<String, String> {
        val retriever = MediaMetadataRetriever()
        try {
            retriever.setDataSource(file.path)
            return mapOf(
                "title" to MediaMetadataRetriever.METADATA_KEY_TITLE,
                "artist" to MediaMetadataRetriever.METADATA_KEY_ARTIST,
                "album" to MediaMetadataRetriever.METADATA_KEY_ALBUM
            ).mapValues { (_, key) -> retriever.extractMetadata(key).orEmpty() }
        } finally {
            retriever.release()
        }
    }

    /** Replaces the tags of an audio file; everything else in it stays. */
    fun writeTags(context: Context, file: File, tags: Map<String, String>) = rewrite(file) { copyWithTags(context, file, it, tags) }

    /** The change in dB that [report], as ffmpeg's loudnorm filter writes it, asks for; 0 for silence and for next to nothing. */
    internal fun loudnessGain(report: String): Double {
        val measured = { name: String -> Regex("\"$name\"\\s*:\\s*\"([^\"]+)\"").find(report)?.groupValues?.get(1)?.toDoubleOrNull() }
        val gain = minOf(TARGET_LOUDNESS - (measured("input_i") ?: return 0.0), PEAK_LIMIT - (measured("input_tp") ?: return 0.0))
        return if (abs(gain) >= MIN_GAIN) (gain * 100).roundToInt() / 100.0 else 0.0
    }

    /** Makes an audio file as loud as all others, as a whole: quiet passages stay quiet. Returns the change in dB. */
    fun evenOutLoudness(context: Context, file: File, quality: String): Double {
        val measuring = listOf("-v", "info", "-hide_banner", "-i", file.path, "-map", "0:a:0", "-af", "loudnorm=print_format=json", "-f", "null", "-")
        val gain = loudnessGain(runFfmpeg(context, measuring))
        if (gain == 0.0) return gain
        val encoder = encoderFor(file.extension, quality)
        rewrite(file) { copyWithTags(context, file, it, emptyMap(), soundArguments = encoder + listOf("-af", "volume=${gain}dB")) }
        return gain
    }

    private fun encoderFor(ext: String, quality: String) = SOUND_ENCODERS[ext] ?: listOf("-c:a", "libmp3lame", "-b:a", "${quality}k")

    /** Makes the wanted file of an unfinished recording. */
    fun finishRecording(context: Context, part: File, target: File, quality: String) {
        val sound = if (target.extension == "mp4") listOf("-c", "copy") else listOf("-vn") + encoderFor(target.extension, quality)
        runFfmpeg(context, listOf("-i", part.path) + sound + target.path)
    }

    /** Turns a video into a GIF, in colours picked from the video itself. */
    fun convertToGif(context: Context, video: File, gif: File) {
        runFfmpeg(context, listOf("-i", video.path, "-an", "-vf", GIF_FILTER, "-loop", "0", gif.path))
    }

    /** Replaces a file by a changed copy of it, or leaves it alone if that fails. */
    private fun rewrite(file: File, change: (File) -> Unit) {
        val changed = File(file.parentFile, "${file.nameWithoutExtension}.changed.${file.extension}")
        try {
            change(changed)
            check(changed.renameTo(file)) { "rename failed" }
        } finally {
            changed.delete()
        }
    }

    /** Copies a media file with other tags, and only the part within [chapter] if there is one. [soundArguments] encode the sound anew. */
    fun copyWithTags(
        context: Context, source: File, target: File, tags: Map<String, String>, chapter: Chapter? = null, soundArguments: List<String> = emptyList()
    ) {
        val isOpus = source.extension == "opus"
        val arguments = mutableListOf<String>()
        if (chapter != null) arguments += listOf("-ss", chapter.start.toString(), "-to", chapter.end.toString())
        arguments += listOf("-i", source.path, "-map", if (isOpus) "0:a" else "0", "-dn", "-ignore_unknown", "-c", "copy")
        // A copied FLAC would still claim the length of the whole file. Encoding it again loses nothing.
        if (chapter != null && source.extension == "flac") arguments += listOf("-c:a", "flac")
        arguments += soundArguments
        arguments += listOf("-map_chapters", if (chapter == null) "0" else "-1")
        // The version every player reads.
        if (source.extension == "mp3") arguments += listOf("-id3v2_version", "3")
        // Opus files carry them at the stream.
        for ((name, value) in tags) arguments += listOf(if (isOpus) "-metadata:s:a:0" else "-metadata", "$name=$value")
        runFfmpeg(context, arguments + target.path)
    }
}
