package expo.modules.ytdlp.platforms

/** A profile without one of its tabs, for which yt-dlp would mix in what the user has reposted. */
private val WHOLE_PROFILE = Regex("^(https?://[^/]+/[^/?#]+)/?(?:[?#].*)?$")

class SoundCloud(url: String) : PlaylistCapableBasePlatform(url) {
    companion object {
        val HOSTS = setOf("soundcloud.com", "www.soundcloud.com", "m.soundcloud.com", "on.soundcloud.com")
    }

    override fun listingUrl(): String = url.replace(WHOLE_PROFILE, "$1/tracks")

    /** The entries of a set come without titles, but their addresses are made of them. */
    override fun defaultTitle(id: String, url: String): String =
        url.substringAfterLast('/').replace('-', ' ').ifBlank { id }
}
