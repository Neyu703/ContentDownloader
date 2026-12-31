package expo.modules.ytdlp

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class AutoSavePreferenceTest {
    private val context: Context = ApplicationProvider.getApplicationContext()

    @Test
    fun `is off until it is switched on, and can be switched off again`() {
        assertFalse(AutoSavePreference.get(context))
        AutoSavePreference.set(context, true)
        assertTrue(AutoSavePreference.get(context))
        AutoSavePreference.set(context, false)
        assertFalse(AutoSavePreference.get(context))
    }
}
