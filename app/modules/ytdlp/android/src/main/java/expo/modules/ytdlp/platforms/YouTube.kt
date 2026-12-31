package expo.modules.ytdlp.platforms

/** yt-dlp's phrasing for YouTube's "Sign in to confirm you're not a bot" gate. */
private val SIGN_IN_GATE_PATTERN = Regex("sign in to confirm you.{1,2}re not a bot", RegexOption.IGNORE_CASE)

private fun isSignInGateError(message: String): Boolean = SIGN_IN_GATE_PATTERN.containsMatchIn(message)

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

    /** The known-permanent sign-in gate is never worth retrying; every other failure is treated as transient. */
    override fun isRetryableError(error: Throwable): Boolean = !isSignInGateError(describeErrorRaw(error))

    /**
     * yt-dlp surfaces YouTube's own "Sign in to confirm you're not a bot" gate verbatim, including
     * a raw stack of wiki links — not actionable for a user, since it requires real logged-in
     * cookies to bypass, not anything this app can retry or work around on its own.
     */
    override fun describeError(error: Throwable): Pair<String, Map<String, Any?>?> =
        if (isSignInGateError(describeErrorRaw(error))) "errors.signInRequired" to null else super.describeError(error)
}
