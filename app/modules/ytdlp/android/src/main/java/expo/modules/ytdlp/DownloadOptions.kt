package expo.modules.ytdlp

/** What applies to a download next to its format and quality; mirrors app/downloader/downloadOptions.ts. */
data class DownloadOptions(
    /** H.264 and AAC, converted only if the source has neither. */
    val playsEverywhere: Boolean = false,
    /** SponsorBlock's names of the kinds of segments to cut out, only heeded by YouTube. */
    val skipSegments: List<String> = emptyList(),
    /** What the file is named after, in this order. */
    val nameParts: List<String> = listOf("title")
) {
    fun toMap(): Map<String, Any?> = mapOf(
        "playsEverywhere" to playsEverywhere,
        "skipSegments" to skipSegments,
        "nameParts" to nameParts
    )
}
