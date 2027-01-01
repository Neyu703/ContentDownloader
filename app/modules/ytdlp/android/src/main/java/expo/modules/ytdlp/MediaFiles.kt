package expo.modules.ytdlp

import android.content.Context
import android.media.MediaMetadataRetriever
import com.yausername.youtubedl_android.YoutubeDL
import org.json.JSONArray
import java.io.File

private const val FFMPEG_PROGRAM = "libffmpeg.so"

/** One part of a download as yt-dlp names it, in seconds. */
data class Chapter(val title: String, val start: Double, val end: Double)

/** Reads and rewrites finished files with the ffmpeg that the app brings along. Mirrors server/mediaFile.ts. */
object MediaFiles {
    /** Faked by tests. */
    internal var runFfmpeg: (Context, List<String>) -> Unit = ::execute

    /** Throws what ffmpeg says if it fails. */
    internal fun execute(context: Context, arguments: List<String>) {
        val packages = File(File(context.noBackupFilesDir, YoutubeDL.baseName), "packages")
        val program = File(context.applicationInfo.nativeLibraryDir, FFMPEG_PROGRAM).path
        val builder = ProcessBuilder(listOf(program, "-v", "error", "-nostdin", "-y") + arguments).redirectErrorStream(true)
        builder.environment()["LD_LIBRARY_PATH"] = File(packages, "ffmpeg/usr/lib").path
        val process = builder.start()
        val output = process.inputStream.bufferedReader().use { it.readText() }
        if (process.waitFor() != 0) throw IllegalStateException(output.trim().ifEmpty { "ffmpeg failed" })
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
    fun writeTags(context: Context, file: File, tags: Map<String, String>) {
        val changed = File(file.parentFile, "${file.nameWithoutExtension}.tags.${file.extension}")
        try {
            copyWithTags(context, file, changed, tags)
            check(changed.renameTo(file)) { "rename failed" }
        } finally {
            changed.delete()
        }
    }

    /** Copies a media file with other tags, and only the part within [chapter] if there is one. */
    fun copyWithTags(context: Context, source: File, target: File, tags: Map<String, String>, chapter: Chapter? = null) {
        val isOpus = source.extension == "opus"
        val arguments = mutableListOf<String>()
        if (chapter != null) arguments += listOf("-ss", chapter.start.toString(), "-to", chapter.end.toString())
        arguments += listOf("-i", source.path, "-map", if (isOpus) "0:a" else "0", "-dn", "-ignore_unknown", "-c", "copy")
        // A copied FLAC would still claim the length of the whole file. Encoding it again loses nothing.
        if (chapter != null && source.extension == "flac") arguments += listOf("-c:a", "flac")
        arguments += listOf("-map_chapters", if (chapter == null) "0" else "-1")
        // The version every player reads.
        if (source.extension == "mp3") arguments += listOf("-id3v2_version", "3")
        // Opus files carry them at the stream.
        for ((name, value) in tags) arguments += listOf(if (isOpus) "-metadata:s:a:0" else "-metadata", "$name=$value")
        runFfmpeg(context, arguments + target.path)
    }
}
