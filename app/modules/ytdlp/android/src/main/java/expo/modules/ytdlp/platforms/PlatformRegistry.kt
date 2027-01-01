package expo.modules.ytdlp.platforms

import android.net.Uri
import expo.modules.ytdlp.isHttpOrHttps
import expo.modules.ytdlp.normalizeUrl

/** A host of the list, in which "*." stands for any subdomain. */
private fun matchesHost(hosts: Set<String>, host: String): Boolean =
    hosts.any { if (it.startsWith("*.")) host.endsWith(it.drop(1)) else host == it }

/**
 * Normalizes [rawUrl] and instantiates the matching Platform, OtherSite for a site without one, or returns null
 * if it isn't a link to a site on the internet. An explicit
 * `when` naming each class directly instead of looping over a class list — a stack trace or
 * "go to definition" then points straight at the concrete platform being constructed. Mirrors
 * server/platforms/registry.ts.
 */
fun detectPlatform(rawUrl: String): Platform? {
    val normalizedUrl = normalizeUrl(rawUrl)
    val uri = Uri.parse(normalizedUrl)
    if (!uri.isHttpOrHttps()) return null
    val host = uri.host?.lowercase() ?: return null

    val platform: Platform = when {
        matchesHost(YouTube.HOSTS, host) -> YouTube(normalizedUrl)
        matchesHost(TikTok.HOSTS, host) -> TikTok(normalizedUrl)
        matchesHost(Instagram.HOSTS, host) -> Instagram(normalizedUrl)
        matchesHost(Twitter.HOSTS, host) -> Twitter(normalizedUrl)
        matchesHost(SoundCloud.HOSTS, host) -> SoundCloud(normalizedUrl)
        matchesHost(Vimeo.HOSTS, host) -> Vimeo(normalizedUrl)
        matchesHost(Twitch.HOSTS, host) -> Twitch(normalizedUrl)
        matchesHost(Facebook.HOSTS, host) -> Facebook(normalizedUrl)
        matchesHost(Reddit.HOSTS, host) -> Reddit(normalizedUrl)
        matchesHost(Pinterest.HOSTS, host) -> Pinterest(normalizedUrl)
        matchesHost(Bandcamp.HOSTS, host) -> Bandcamp(normalizedUrl)
        else -> OtherSite(normalizedUrl)
    }

    return if (runCatching { platform.checkAvailability() }.isSuccess) platform else null
}
