package expo.modules.ytdlp

/** A part of a video, in seconds from its start. */
data class ClipRange(val start: Double, val end: Double)

/** What applies to a download next to its format and quality; mirrors app/downloader/downloadOptions.ts. */
data class DownloadOptions(
    /** H.264 and AAC, converted only if the source has neither. */
    val playsEverywhere: Boolean = false,
    /** SponsorBlock's names of the kinds of segments to cut out, only heeded by YouTube. */
    val skipSegments: List<String> = emptyList(),
    /** What the file is named after, in this order. */
    val nameParts: List<String> = listOf("title"),
    /** The place in a playlist such as "03": goes in front of the name and, as a number, into the tags of an audio file. */
    val position: String? = null,
    /** Folder inside the chosen one that the file is saved into. */
    val subfolder: String? = null,
    /** Language tag of the sound; without it, or if there is none in it, yt-dlp takes the original. */
    val audioLanguage: String? = null,
    /** Keeps the name out of notifications. */
    val isPrivate: Boolean = false,
    /** Makes one file per chapter. */
    val splitChapters: Boolean = false,
    /** Only this part. */
    val clip: ClipRange? = null,
    /** Language tag of the subtitles to put into a video. */
    val subtitleLanguage: String? = null,
    /** Brings an audio file to the same loudness as all others. */
    val evenLoudness: Boolean = false,
    /** Turns the finished video into a GIF. */
    val asGif: Boolean = false
) {
    fun toMap(): Map<String, Any?> = mapOf(
        "playsEverywhere" to playsEverywhere,
        "skipSegments" to skipSegments,
        "nameParts" to nameParts,
        "position" to position,
        "subfolder" to subfolder,
        "audioLanguage" to audioLanguage,
        "isPrivate" to isPrivate,
        "splitChapters" to splitChapters,
        "clip" to clip?.let { mapOf("start" to it.start, "end" to it.end) },
        "subtitleLanguage" to subtitleLanguage,
        "evenLoudness" to evenLoudness,
        "asGif" to asGif
    )
}
