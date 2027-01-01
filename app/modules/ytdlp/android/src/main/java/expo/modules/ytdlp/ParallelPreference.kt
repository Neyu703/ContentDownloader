package expo.modules.ytdlp

import android.content.Context

private const val KEY_PARALLEL = "parallelDownloads"

/**
 * Downloads are network bound, the ffmpeg step is CPU bound. Two at a time keeps the device busy
 * without making every single download noticeably slower.
 */
private const val DEFAULT_PARALLEL = 2
private val CHOICES = 1..4

/** How many downloads run at the same time. Mirrored by server/downloadQueue.ts. */
object ParallelPreference {
    fun get(context: Context): Int =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getInt(KEY_PARALLEL, DEFAULT_PARALLEL)

    fun set(context: Context, count: Int) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().putInt(KEY_PARALLEL, count.coerceIn(CHOICES)).apply()
    }
}
