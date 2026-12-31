package expo.modules.ytdlp.platforms

class SoundCloud(url: String) : PlaylistCapableBasePlatform(url) {
    companion object {
        val HOSTS = setOf("soundcloud.com", "www.soundcloud.com", "m.soundcloud.com")
    }

    /** The entries of a set come without titles, but their addresses are made of them. */
    override fun defaultTitle(id: String, url: String): String =
        url.substringAfterLast('/').replace('-', ' ').ifBlank { id }
}
