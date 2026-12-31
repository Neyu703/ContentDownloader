package expo.modules.ytdlp

import android.content.Context

private const val KEY_AUTO_SAVE = "autoSave"

/** Whether finished files are saved without a tap, see [DownloadQueue]. Kept natively, as downloads also finish without the app's UI. */
object AutoSavePreference {
    fun get(context: Context): Boolean =
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getBoolean(KEY_AUTO_SAVE, false)

    fun set(context: Context, isOn: Boolean) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).edit().putBoolean(KEY_AUTO_SAVE, isOn).apply()
    }
}
