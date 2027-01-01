package expo.modules.ytdlp

import android.content.Context

private const val KEY_UPDATED_AT = "engineUpdatedAt"

/** When yt-dlp was last brought up to date, kept across restarts. */
object EngineUpdate {
    /** Milliseconds since 1970, or null if it never worked. */
    fun lastSuccess(context: Context): Long? =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getLong(KEY_UPDATED_AT, 0).takeIf { it > 0 }

    fun rememberSuccess(context: Context) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().putLong(KEY_UPDATED_AT, System.currentTimeMillis()).apply()
    }
}
