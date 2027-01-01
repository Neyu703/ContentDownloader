package expo.modules.ytdlp

import android.content.Context

private const val KEY_KEEP_DAYS = "keepDays"

/** After how many days finished downloads are removed, see [DownloadQueue.cleanUp]. 0 keeps them. */
object CleanUpPreference {
    fun get(context: Context): Int =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getInt(KEY_KEEP_DAYS, 0)

    fun set(context: Context, days: Int) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().putInt(KEY_KEEP_DAYS, days.coerceAtLeast(0)).apply()
    }
}
