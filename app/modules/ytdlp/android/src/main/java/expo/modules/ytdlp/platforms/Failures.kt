package expo.modules.ytdlp.platforms

/**
 * @param isPassing could work on the next try; everything else stays as it is, however often it is tried
 * @param needsLogin goes away with a login, so stored cookies must have been refused
 */
internal class Failure(val key: String, pattern: String, val isPassing: Boolean = false, val needsLogin: Boolean = false) {
    val pattern = Regex(pattern, RegexOption.IGNORE_CASE)
}

/**
 * What yt-dlp says about failures a user can make sense of. The first match counts, so the more specific
 * ones come first. Mirrors server/platforms/failures.ts.
 */
private val FAILURES = listOf(
    Failure("errors.storageFull", "no space left on device|ENOSPC|not enough space|disk full"),
    // Trying again at once would only prolong it.
    Failure("errors.rateLimited", "rate.?limit|try again later|too many requests|HTTP Error 429"),
    Failure("errors.signInRequired", "sign in to confirm you.{1,2}re not a bot", needsLogin = true),
    Failure("errors.ageRestricted", "confirm your age|age.?restricted|inappropriate for some users", needsLogin = true),
    Failure(
        "errors.regionLocked",
        "(?:not|n't)[^.]{0,40}available (?:in|from) your (?:country|location|region)|geo.?restrict|blocked it in your country"
    ),
    Failure("errors.notStartedYet", "live event will begin|premieres? (?:in|will begin)|live stream (?:will|has not)|has not started"),
    Failure(
        "errors.membersOnly",
        "members.only|join this channel|only available (?:for|to) (?:subscribers|members)|subscriber.only",
        needsLogin = true
    ),
    Failure(
        "errors.privateVideo",
        "private video|(?:video|post|account|user'?s? account) is private|this (?:video|post) is protected",
        needsLogin = true
    ),
    Failure(
        "errors.loginRequired",
        "login required|log ?in (?:to|is) |requires? (?:authentication|login)|only available for registered users|use --cookies",
        needsLogin = true
    ),
    Failure("errors.siteNotSupported", "unsupported url|no suitable extractor"),
    Failure("errors.drmProtected", "DRM.protected"),
    Failure(
        "errors.videoGone",
        "video unavailable|has been removed|no longer available|been (?:deleted|terminated)|does(?:n't| not) exist|" +
            "(?:video|post|content) (?:is (?:un|not )|isn't )available|HTTP Error (?:404|410)"
    ),
    Failure(
        "errors.noConnection",
        "getaddrinfo|name resolution|no address associated|unable to resolve|network is unreachable|failed to establish a new connection",
        isPassing = true
    )
)

private fun findFailure(raw: String): Failure? = FAILURES.firstOrNull { it.pattern.containsMatchIn(raw) }

internal fun isPermanentFailure(error: Throwable): Boolean = findFailure(describeErrorRaw(error))?.isPassing == false

/** The translation key for a failure, with yt-dlp's own words as `raw`. */
internal fun describeFailure(error: Throwable, hasCookies: Boolean): Pair<String, Map<String, Any?>> {
    val raw = describeErrorRaw(error)
    val failure = findFailure(raw)
    val key = when {
        // Our own failures already are a key.
        failure == null -> if (raw.startsWith("errors.")) raw else "errors.raw"
        failure.needsLogin && hasCookies -> "errors.cookiesRefused"
        else -> failure.key
    }
    return key to mapOf("raw" to raw)
}
