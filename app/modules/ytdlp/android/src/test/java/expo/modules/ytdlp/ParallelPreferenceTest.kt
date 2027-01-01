package expo.modules.ytdlp

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class ParallelPreferenceTest {
    private val context: Context = ApplicationProvider.getApplicationContext()

    @Test
    fun `is two until something else is chosen, and stays between one and four`() {
        assertEquals(2, ParallelPreference.get(context))
        for ((chosen, kept) in listOf(3 to 3, 0 to 1, 9 to 4)) {
            ParallelPreference.set(context, chosen)
            assertEquals(kept, ParallelPreference.get(context))
        }
    }
}
