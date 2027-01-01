package expo.modules.ytdlp.platforms

import expo.modules.ytdlp.DownloadJob

/** A channel without one of its tabs, for which yt-dlp would list the tabs themselves. */
private val WHOLE_CHANNEL = Regex("^(https?://[^/]+/(?:@[^/?#]+|(?:channel|c|user)/[^/?#]+))(?:/featured)?/?(?:[?#].*)?$")

class YouTube(url: String) : PlaylistCapableBasePlatform(url) {
    companion object {
        val HOSTS = setOf("youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be")
    }

    /**
     * YouTube's player script is only needed for the file addresses. Running it takes a slow phone over a
     * minute, longer than a lookup may last, so only the download itself does it.
     */
    override val metadataOptions: List<Pair<String, String?>> = listOf(
        "--extractor-args" to "youtube:player_skip=js",
        "--ignore-no-formats-error" to null
    )

    override fun requestOptions(job: DownloadJob, outputTemplate: String, cookiesPath: String?): List<Pair<String, String?>> {
        val options = super.requestOptions(job, outputTemplate, cookiesPath)
        val segments = job.options.skipSegments
        return if (segments.isEmpty()) options else options + ("--sponsorblock-remove" to segments.joinToString(","))
    }

    override fun listingUrl(): String = url.replace(WHOLE_CHANNEL, "$1/videos")

    override fun defaultThumbnail(id: String): String = "https://i.ytimg.com/vi/$id/hqdefault.jpg"
}
