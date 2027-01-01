package expo.modules.ytdlp

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import io.mockk.every
import io.mockk.mockk
import io.mockk.mockkStatic
import io.mockk.slot
import io.mockk.unmockkStatic
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import java.io.File
import java.io.FileNotFoundException

@RunWith(RobolectricTestRunner::class)
class FileOpenerTest {
    private val sent = slot<Intent>()
    private val context = mockk<Context>(relaxed = true) { every { startActivity(capture(sent)) } returns Unit }

    private fun message(open: () -> Unit) = assertThrows(IllegalStateException::class.java) { open() }.message

    @Test
    fun `opens a saved copy for reading only`() {
        FileOpener.open(context, "content://saved/1", "audio/mpeg")

        assertEquals(Uri.parse("content://saved/1"), sent.captured.data)
        assertEquals("audio/mpeg", sent.captured.type)
        assertTrue(sent.captured.flags and Intent.FLAG_GRANT_READ_URI_PERMISSION != 0)
    }

    @Test
    fun `hands over a file of the app through its provider`() {
        mockkStatic(FileProvider::class)
        try {
            every { FileProvider.getUriForFile(any(), any(), File("/cache/a.mp4")) } returns Uri.parse("content://own/a")
            FileOpener.open(context, "/cache/a.mp4", "video/mp4")
            assertEquals(Uri.parse("content://own/a"), sent.captured.data)
        } finally {
            unmockkStatic(FileProvider::class)
        }
    }

    @Test
    fun `says when the copy is gone or no app can open it`() {
        val open = { FileOpener.open(context, "content://x", "audio/mpeg") }
        every { context.contentResolver.openFileDescriptor(any(), "r") } throws FileNotFoundException()
        assertEquals("errors.savedFileGone", message(open))
        every { context.contentResolver.openFileDescriptor(any(), "r") } returns null
        assertEquals("errors.savedFileGone", message(open))
        every { context.contentResolver.openFileDescriptor(any(), "r") } returns mockk(relaxed = true)
        every { context.startActivity(any()) } throws ActivityNotFoundException()
        assertEquals("errors.noAppForFile", message(open))
    }
}
