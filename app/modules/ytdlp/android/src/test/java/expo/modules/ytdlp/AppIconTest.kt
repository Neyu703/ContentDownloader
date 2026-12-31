package expo.modules.ytdlp

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
class AppIconTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val launcherFilter = IntentFilter(Intent.ACTION_MAIN).apply { addCategory(Intent.CATEGORY_LAUNCHER) }

    private fun addLauncherEntry(name: String, id: String?, isEnabled: Boolean) {
        val component = ComponentName(context.packageName, name)
        val entry = ActivityInfo().apply {
            packageName = context.packageName
            this.name = name
            enabled = isEnabled
            applicationInfo = context.applicationInfo
            metaData = id?.let { Bundle().apply { putString("appIcon", it) } }
        }
        shadowOf(context.packageManager).apply {
            addOrUpdateActivity(entry)
            addIntentFilterForActivity(component, launcherFilter)
        }
    }

    private fun state(name: String) = context.packageManager.getComponentEnabledSetting(ComponentName(context.packageName, name))

    @Before
    fun setUp() {
        addLauncherEntry("app.Other", null, true)
        addLauncherEntry("app.Scythe", "scythe", true)
        addLauncherEntry("app.Raven", "raven", false)
        addLauncherEntry("app.Moon", "moon", false)
    }

    private fun assertSwitches() {
        assertEquals("scythe", AppIcon.get(context))
        for (id in listOf("raven", "moon", "scythe")) {
            AppIcon.set(context, id)
            assertEquals(id, AppIcon.get(context))
            val enabled = listOf("Scythe", "Raven", "Moon").filter { state("app.$it") == PackageManager.COMPONENT_ENABLED_STATE_ENABLED }
            assertEquals(listOf(id), enabled.map { it.lowercase() })
        }
        assertEquals(PackageManager.COMPONENT_ENABLED_STATE_DEFAULT, state("app.Other"))
    }

    @Test
    fun `switches so that exactly one icon is active`() = assertSwitches()

    @Test
    @Config(sdk = [30])
    fun `switches one by one before Android 13`() = assertSwitches()

    @Test
    fun `refuses an unknown icon and keeps the active one`() {
        assertThrows(IllegalArgumentException::class.java) { AppIcon.set(context, "gone") }
        assertEquals("scythe", AppIcon.get(context))
    }
}
