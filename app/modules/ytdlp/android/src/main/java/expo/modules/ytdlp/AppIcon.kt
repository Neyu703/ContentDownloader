package expo.modules.ytdlp

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_DEFAULT
import android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_DISABLED
import android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_ENABLED
import android.content.pm.PackageManager.ComponentEnabledSetting
import android.content.pm.PackageManager.DONT_KILL_APP
import android.os.Build

private const val ICON_ID = "appIcon"

/**
 * The launcher icon. Every icon is an activity-alias in the app's manifest that carries its id as
 * meta-data; the one that is enabled is the icon the launcher shows.
 */
object AppIcon {
    fun get(context: Context): String {
        val aliases = aliases(context)
        val active = aliases.firstOrNull { isEnabled(context, it) } ?: aliases.first()
        return active.id
    }

    fun set(context: Context, id: String) {
        val aliases = aliases(context)
        val chosen = requireNotNull(aliases.find { it.id == id }) { "Unknown app icon: $id" }
        // The new one first: without any the app would be gone from the launcher.
        val ordered = listOf(chosen) + (aliases - chosen).filter { isEnabled(context, it) }
        val states = ordered.map { alias ->
            val state = if (alias == chosen) COMPONENT_ENABLED_STATE_ENABLED else COMPONENT_ENABLED_STATE_DISABLED
            ComponentName(alias.packageName, alias.name) to state
        }
        val packageManager = context.packageManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            packageManager.setComponentEnabledSettings(states.map { (name, state) -> ComponentEnabledSetting(name, state, DONT_KILL_APP) })
        } else {
            states.forEach { (name, state) -> packageManager.setComponentEnabledSetting(name, state, DONT_KILL_APP) }
        }
    }

    private val ActivityInfo.id: String get() = metaData.getString(ICON_ID)!!

    private fun aliases(context: Context): List<ActivityInfo> {
        val launcherEntries = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER).setPackage(context.packageName)
        return context.packageManager
            .queryIntentActivities(launcherEntries, PackageManager.MATCH_DISABLED_COMPONENTS or PackageManager.GET_META_DATA)
            .map { it.activityInfo }
            .filter { it.metaData?.containsKey(ICON_ID) == true }
    }

    private fun isEnabled(context: Context, alias: ActivityInfo): Boolean =
        when (context.packageManager.getComponentEnabledSetting(ComponentName(alias.packageName, alias.name))) {
            COMPONENT_ENABLED_STATE_ENABLED -> true
            // Never switched so far: what the manifest says.
            COMPONENT_ENABLED_STATE_DEFAULT -> alias.enabled
            else -> false
        }
}
