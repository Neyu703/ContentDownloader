package expo.modules.ytdlp

import android.content.Context
import android.content.SharedPreferences

private const val PREFS_NAME = "ytdlp_prefs"

/** Where the settings of the module are kept. */
internal val Context.prefs: SharedPreferences
    get() = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
