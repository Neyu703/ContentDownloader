package expo.modules.ytdlp

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.view.textclassifier.TextClassifier
import androidx.test.core.app.ApplicationProvider
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
class ClipboardHintTest {
    private val context: Context = ApplicationProvider.getApplicationContext()

    private fun copy(clip: ClipData) =
        (context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(clip)

    @Test
    @Config(sdk = [30])
    fun `looks for a link in the text while Android does not announce that`() {
        assertNull(ClipboardHint.linkCopiedAt(context))
        copy(ClipData.newPlainText("", "just words"))
        assertNull(ClipboardHint.linkCopiedAt(context))
        copy(ClipData.newIntent("", Intent()))
        assertNull(ClipboardHint.linkCopiedAt(context))
        copy(ClipData.newPlainText("", "Look: https://youtu.be/a"))
        assertNotNull(ClipboardHint.linkCopiedAt(context))
    }

    @Test
    @Config(sdk = [25])
    fun `knows nothing where Android does not say when something was copied`() {
        copy(ClipData.newPlainText("", "https://youtu.be/a"))
        assertNull(ClipboardHint.linkCopiedAt(context))
    }

    @Test
    fun `goes by what Android has found out itself, without reading the text`() {
        val copied = mockk<ClipDescription> { every { timestamp } returns 42L }
        val clipboard = mockk<ClipboardManager> { every { primaryClipDescription } returns copied }
        val withClipboard = mockk<Context> { every { getSystemService(Context.CLIPBOARD_SERVICE) } returns clipboard }
        fun answer(status: Int, confidence: Float): Long? {
            every { copied.classificationStatus } returns status
            every { copied.getConfidenceScore(TextClassifier.TYPE_URL) } returns confidence
            return ClipboardHint.linkCopiedAt(withClipboard)
        }

        assertEquals(42L, answer(ClipDescription.CLASSIFICATION_COMPLETE, 0.9f))
        assertNull(answer(ClipDescription.CLASSIFICATION_COMPLETE, 0.1f))
        assertNull(answer(ClipDescription.CLASSIFICATION_NOT_PERFORMED, 0.9f))
        verify(exactly = 0) { clipboard.primaryClip }
    }
}
