package expo.modules.ytdlp.platforms

import android.net.Uri

/**
 * Any other site that yt-dlp knows; the app says beforehand that it is not tested. The extractor for pages it does not
 * know stays off: it would open every address it is given. Mirrors server/platforms/OtherSite.ts.
 */
class OtherSite(url: String) : BasePlatform(url) {
    override val siteOptions = listOf<Pair<String, String?>>("--use-extractors" to "all,-generic")

    override fun checkAvailability() {
        super.checkAvailability()
        require("." in Uri.parse(url).host.orEmpty()) { "Not a public site" }
    }
}
