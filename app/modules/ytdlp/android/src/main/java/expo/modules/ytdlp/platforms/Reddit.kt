package expo.modules.ytdlp.platforms

class Reddit(url: String) : BasePlatform(url) {
    companion object {
        val HOSTS = setOf("reddit.com", "*.reddit.com", "redd.it", "v.redd.it")
    }
}
