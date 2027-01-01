package expo.modules.ytdlp

import android.media.MediaMetadataRetriever
import java.io.File

/** Characters not allowed in a filename on common filesystems. */
private val ILLEGAL_FILENAME_CHARS = Regex("[\\\\/:*?\"<>|]")

internal val DATE = Regex("^(\\d{4})(\\d{2})(\\d{2})$")

/** File systems allow 255 bytes per name; the rest is kept free for a counter and the extension. */
private const val MAX_NAME_BYTES = 240

/** Turns a yt-dlp job's raw output filename into a human, collision-safe title-based name. */
internal object FileNaming {
    private val lock = Any()

    /** Mirrors sanitizeFilename() in server/index.ts and app/App.tsx. */
    fun sanitizeFilename(name: String): String {
        val cleaned = name.replace(ILLEGAL_FILENAME_CHARS, "").trim()
        return cleaned.truncateToBytes(MAX_NAME_BYTES).ifEmpty { "download" }
    }

    /** Like a file name, but without the dots that would lead out of the folder around it or hide it. */
    fun sanitizeFolderName(name: String): String = sanitizeFilename(name.replace(ILLEGAL_FILENAME_CHARS, "").trim('.', ' '))

    /** Never cuts a character in half, unlike cutting the bytes themselves. */
    private fun String.truncateToBytes(maxBytes: Int): String {
        var end = length
        while (substring(0, end).toByteArray().size > maxBytes) end = offsetByCodePoints(end, -1)
        return substring(0, end).trimEnd()
    }

    /** The name of a finished file without its extension; what is not known is left out. Mirrors composeFileName() in app/lib/fileName.ts. */
    fun compose(job: DownloadJob, title: String, resolution: Int?): String {
        val texts = mapOf(
            "title" to title,
            "channel" to job.uploader,
            "date" to job.uploadDate?.replace(DATE, "$1-$2-$3"),
            "quality" to qualityLabel(job, resolution)
        )
        val name = job.options.nameParts.mapNotNull { texts[it] }.joinToString(" - ").ifEmpty { title }
        return listOfNotNull(job.options.position, name).joinToString(" - ")
    }

    private fun qualityLabel(job: DownloadJob, resolution: Int?): String? = when {
        job.format == "audio" -> if (job.quality.toIntOrNull() == null) job.quality.uppercase() else "${job.quality} kbps"
        resolution != null -> "${resolution}p"
        job.quality == "best" -> null
        else -> "${job.quality}p"
    }

    /** The shorter side of a video file, as qualities name it, or null if Android can't tell. */
    fun readResolution(file: File): Int? = runCatching {
        val retriever = MediaMetadataRetriever()
        try {
            retriever.setDataSource(file.path)
            val sides = listOf(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH, MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
            sides.minOf { retriever.extractMetadata(it)!!.toInt() }
        } finally {
            retriever.release()
        }
    }.getOrNull()

    /**
     * Renames the yt-dlp output (named by job id) to a human filename, deduping on collision.
     * Serialized on [lock] — MAX_PARALLEL lets two jobs finish at once, and without a lock two
     * jobs picking the same title could both pass the exists() check before either renames,
     * causing the second rename to silently overwrite the first job's file.
     */
    fun renameToTitledFile(source: File, title: String, ext: String): File = synchronized(lock) {
        val base = sanitizeFilename(title)
        var candidate = File(source.parentFile, "$base.$ext")
        var suffix = 2
        while (candidate.exists() && candidate != source) {
            candidate = File(source.parentFile, "$base ($suffix).$ext")
            suffix++
        }
        return@synchronized if (candidate == source || source.renameTo(candidate)) candidate else source
    }
}
