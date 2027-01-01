package expo.modules.ytdlp.platforms

class Facebook(url: String) : BasePlatform(url) {
    companion object {
        val HOSTS = setOf("facebook.com", "*.facebook.com", "fb.watch")
    }
}
