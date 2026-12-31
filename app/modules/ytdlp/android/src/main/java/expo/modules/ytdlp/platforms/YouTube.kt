package expo.modules.ytdlp.platforms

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

    override fun defaultThumbnail(id: String): String = "https://i.ytimg.com/vi/$id/hqdefault.jpg"
}
