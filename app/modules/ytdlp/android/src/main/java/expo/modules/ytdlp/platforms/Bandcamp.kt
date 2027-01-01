package expo.modules.ytdlp.platforms

class Bandcamp(url: String) : PlaylistCapableBasePlatform(url) {
    companion object {
        val HOSTS = setOf("*.bandcamp.com")
    }
}
