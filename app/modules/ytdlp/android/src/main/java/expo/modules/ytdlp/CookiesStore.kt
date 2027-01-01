package expo.modules.ytdlp

import android.content.Context
import com.yausername.youtubedl_android.YoutubeDLRequest
import java.io.File
import java.util.UUID

private const val COOKIES_FILE_NAME = "cookies.txt"
private const val COPY_PREFIX = "ytdlp-cookies-"
private const val COOKIES_OPTION = "--cookies"
private const val VALUE_COLUMN = 6
private const val MIN_SECRET_LENGTH = 8

/**
 * Persists a user-imported Netscape-format cookies.txt in app-private storage, read by every
 * yt-dlp invocation via --cookies once present. Mirrors server/cookies.ts.
 */
object CookiesStore {
    private fun file(context: Context): File = File(context.filesDir, COOKIES_FILE_NAME)

    /** Stores the cookies. Logins for sites they do not name stay. */
    fun save(context: Context, cookiesText: String) = synchronized(this) {
        val file = file(context)
        file.writeText(mergeCookies(file.readIfPresent().orEmpty(), cookiesText))
    }

    /** The sites there is a login for, such as "youtube.com". */
    fun sites(context: Context): List<String> = synchronized(this) { cookieSites(file(context).readIfPresent().orEmpty()) }

    /** Removes the login for one site; with the last one the file goes too. */
    fun remove(context: Context, site: String) = synchronized(this) {
        val rest = withoutSite(file(context).readIfPresent().orEmpty(), site)
        if (cookieSites(rest).isEmpty()) clear(context) else file(context).writeText(rest)
    }

    /** Removes the stored cookies file, if any, and copies a killed app left behind. */
    fun clear(context: Context) = synchronized(this) {
        file(context).delete()
        copyDir().listFiles { file -> file.name.startsWith(COPY_PREFIX) }?.forEach { it.delete() }
        Unit
    }

    /** The app's own cache folder, which no backup contains. */
    private fun copyDir() = File(checkNotNull(System.getProperty("java.io.tmpdir")))

    /**
     * Calls [run] with the cookies file of [request] swapped for a copy of its own. yt-dlp rewrites its
     * cookies file when it exits, which would bring back cookies that were removed or replaced in the
     * meantime. What it refreshed is only kept while the stored cookies are still the ones it started with.
     */
    fun <T> withCopy(request: YoutubeDLRequest, run: () -> T): T {
        val stored = File(request.getOption(COOKIES_OPTION) ?: return run())
        val copy = File(copyDir(), "$COPY_PREFIX${UUID.randomUUID()}.txt")
        val original = synchronized(this) { stored.readIfPresent()?.also(copy::writeText) }
        // yt-dlp uses the last value of an option given twice.
        request.addOption(COOKIES_OPTION, copy.path)
        try {
            val result = run()
            val refreshed = copy.readIfPresent()
            synchronized(this) {
                if (!refreshed.isNullOrEmpty() && original != null && stored.readIfPresent() == original) {
                    stored.writeText(withoutNewSites(original, refreshed))
                }
            }
            return result
        } finally {
            copy.delete()
        }
    }

    private fun File.readIfPresent(): String? = takeIf { it.exists() }?.readText()

    /** The values of the stored cookies, apart from short ones such as "1", which are no secret. */
    fun values(context: Context): List<String> = synchronized(this) { file(context).readIfPresent() }.orEmpty().lines()
        .mapNotNull { it.split("\t").getOrNull(VALUE_COLUMN)?.trim() }
        .filter { it.length >= MIN_SECRET_LENGTH }

    /** The stored cookies file's absolute path, or null if none is stored. */
    fun path(context: Context): String? = file(context).takeIf { it.exists() }?.absolutePath
}
