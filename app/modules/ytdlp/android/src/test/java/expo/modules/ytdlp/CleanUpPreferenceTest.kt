package expo.modules.ytdlp

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class CleanUpPreferenceTest {
    private val context: Context = ApplicationProvider.getApplicationContext()

    @Test
    fun `keeps everything until days are chosen`() {
        assertEquals(0, CleanUpPreference.get(context))
        CleanUpPreference.set(context, 30)
        assertEquals(30, CleanUpPreference.get(context))
        CleanUpPreference.set(context, -1)
        assertEquals(0, CleanUpPreference.get(context))
    }
}
