package expo.modules.ytdlp

import android.content.Context

private const val KEY_WIFI_ONLY = "wifiOnly"

/** Whether downloads wait for a connection that is not metered, see [DownloadQueue]. */
object WifiOnlyPreference {
    fun get(context: Context): Boolean =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getBoolean(KEY_WIFI_ONLY, false)

    fun set(context: Context, isOn: Boolean) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().putBoolean(KEY_WIFI_ONLY, isOn).apply()
    }
}
