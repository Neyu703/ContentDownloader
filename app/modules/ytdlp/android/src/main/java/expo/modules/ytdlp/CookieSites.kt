package expo.modules.ytdlp

// Mirrors server/cookieSites.ts.

/** Columns of a cookie in a Netscape cookies.txt: domain, subdomains, path, secure, expiry, name, value. */
private const val COLUMNS = 7

/** Marks a cookie scripts can't read; any other line that begins with "#" is a comment. */
private const val HTTP_ONLY = "#HttpOnly_"

/** Domains that belong to the login of another one. */
private val ALIASES = mapOf("google.com" to "youtube.com", "twitter.com" to "x.com")

/** The site a line of a cookies.txt belongs to, such as "youtube.com", null if it holds no cookie. */
private fun siteOf(line: String): String? {
    val cookie = line.removePrefix(HTTP_ONLY)
    val columns = cookie.split("\t")
    if (cookie.startsWith("#") || columns.size < COLUMNS) return null
    val site = columns[0].lowercase().split(".").filter(String::isNotEmpty).takeLast(2).joinToString(".")
    return ALIASES[site] ?: site
}

/** The sites a cookies.txt holds a login for, by name. */
internal fun cookieSites(text: String): List<String> = text.lines().mapNotNull(::siteOf).distinct().sorted()

/** [added] together with the cookies of [stored] for all the sites it says nothing about. */
internal fun mergeCookies(stored: String, added: String): String {
    val replaced = cookieSites(added)
    val kept = stored.lines().filter { line -> siteOf(line)?.let { it !in replaced } ?: false }
    return if (kept.isEmpty()) added else (listOf(added.trimEnd()) + kept + "").joinToString("\n")
}

private fun keepLines(text: String, isKept: (String) -> Boolean): String =
    text.lines().filter { line -> siteOf(line)?.let(isKept) ?: true }.joinToString("\n")

internal fun withoutSite(text: String, removed: String): String = keepLines(text) { it != removed }

/** [refreshed] without the sites [stored] has no login for: yt-dlp also keeps what other sites set along the way. */
internal fun withoutNewSites(stored: String, refreshed: String): String {
    val known = cookieSites(stored)
    return keepLines(refreshed) { it in known }
}
