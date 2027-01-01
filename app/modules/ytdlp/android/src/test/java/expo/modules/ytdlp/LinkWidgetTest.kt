package expo.modules.ytdlp

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ActivityInfo
import android.os.Bundle
import android.view.View
import android.widget.TextView
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

@RunWith(RobolectricTestRunner::class)
class LinkWidgetTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val manager = AppWidgetManager.getInstance(context)

    private fun addLauncherEntry() {
        val entry = ActivityInfo().apply {
            packageName = context.packageName
            name = "app.Scythe"
            targetActivity = "app.Reaper"
            applicationInfo = context.applicationInfo
        }
        val filter = IntentFilter(Intent.ACTION_MAIN).apply { addCategory(Intent.CATEGORY_LAUNCHER) }
        shadowOf(context.packageManager).apply {
            addOrUpdateActivity(entry)
            addIntentFilterForActivity(ComponentName(context.packageName, entry.name), filter)
        }
    }

    private fun addWidget(): Int = shadowOf(manager).createWidget(LinkWidget::class.java, R.layout.widget_link)

    private fun view(id: Int): View = shadowOf(manager).getViewFor(id)

    private fun textVisibility(id: Int) = view(id).findViewById<TextView>(R.id.widget_text).visibility

    @Test
    fun `opens the app itself with the address for pasting`() {
        addLauncherEntry()
        view(addWidget()).findViewById<View>(R.id.widget_root).performClick()
        val started = shadowOf(ApplicationProvider.getApplicationContext<android.app.Application>()).nextStartedActivity
        assertEquals(Intent.ACTION_VIEW, started.action)
        assertEquals("reaper://paste", started.dataString)
        assertEquals("app.Reaper", started.component?.className)
        assertNull(started.categories)
    }

    @Test
    fun `does nothing without a launcher entry`() {
        assertFalse(view(addWidget()).findViewById<View>(R.id.widget_root).hasOnClickListeners())
    }

    @Test
    fun `shows only the icon when it gets narrow`() {
        val id = addWidget()
        assertEquals(View.VISIBLE, textVisibility(id))
        fun resize(width: Int) = LinkWidget().onAppWidgetOptionsChanged(
            context, manager, id, Bundle().apply { putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, width) }
        )
        resize(70)
        assertEquals(View.GONE, textVisibility(id))
        resize(200)
        assertEquals(View.VISIBLE, textVisibility(id))
    }
}
