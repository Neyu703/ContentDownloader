package expo.modules.ytdlp

import android.content.Context
import io.mockk.every
import io.mockk.mockk
import io.mockk.mockkObject
import io.mockk.unmockkObject
import io.mockk.verify
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import kotlin.concurrent.thread

@RunWith(RobolectricTestRunner::class)
class ThumbnailSaverTest {
    @get:Rule
    val cache = TemporaryFolder()

    private lateinit var context: Context
    private lateinit var server: ServerSocket
    private var savedBytes: ByteArray? = null

    private val picture = byteArrayOf(1, 2, 3)

    @Before
    fun setUp() {
        context = mockk(relaxed = true)
        every { context.cacheDir } returns cache.root
        server = ServerSocket(0, 1, InetAddress.getLoopbackAddress())
        mockkObject(MediaStoreSaver)
        every { MediaStoreSaver.saveToDownloads(any(), any(), any(), any(), any(), any()) } answers {
            savedBytes = File(secondArg<String>()).readBytes()
            "content://saved"
        }
    }

    @After
    fun tearDown() {
        unmockkObject(MediaStoreSaver)
        server.close()
    }

    /** Answers the next request and returns the address to ask. */
    private fun serve(status: String, contentType: String?): String {
        thread(isDaemon = true) {
            server.accept().use { socket ->
                val reader = socket.getInputStream().bufferedReader()
                while (!reader.readLine().isNullOrEmpty()) Unit
                val typeLine = contentType?.let { "Content-Type: $it\r\n" }.orEmpty()
                socket.getOutputStream().apply {
                    write("HTTP/1.1 $status\r\n${typeLine}Content-Length: ${picture.size}\r\nConnection: close\r\n\r\n".toByteArray())
                    write(picture)
                    flush()
                }
            }
        }
        return "http://127.0.0.1:${server.localPort}/thumb"
    }

    private fun assertSavedAs(contentType: String, filename: String, mimeType: String) {
        val result = ThumbnailSaver.save(context, serve("200 OK", contentType), "A Title")

        assertEquals("content://saved", result)
        verify { MediaStoreSaver.saveToDownloads(context, any(), filename, mimeType, any()) }
        assertArrayEquals(picture, savedBytes)
        assertTrue("the temporary file is gone", cache.root.listFiles().isNullOrEmpty())
    }

    @Test
    fun `saves a jpeg and ignores parameters of the content type`() =
        assertSavedAs("image/jpeg; charset=binary", "A Title.jpg", "image/jpeg")

    @Test
    fun `names a png after its type`() = assertSavedAs("image/png", "A Title.png", "image/png")

    @Test
    fun `names a webp after its type`() = assertSavedAs("image/webp", "A Title.webp", "image/webp")

    private fun assertRejected(imageUrl: String, message: String) {
        val error = assertThrows(RuntimeException::class.java) { ThumbnailSaver.save(context, imageUrl, "A Title") }
        assertEquals(message, error.message)
        verify(exactly = 0) { MediaStoreSaver.saveToDownloads(any(), any(), any(), any(), any(), any()) }
        assertTrue(cache.root.listFiles().isNullOrEmpty())
    }

    @Test
    fun `rejects an error page`() = assertRejected(serve("404 Not Found", "image/jpeg"), "errors.thumbnailFailed")

    @Test
    fun `rejects an answer that is no picture`() = assertRejected(serve("200 OK", "text/html"), "errors.thumbnailFailed")

    @Test
    fun `rejects an answer without a content type`() = assertRejected(serve("200 OK", null), "errors.thumbnailFailed")

    @Test
    fun `rejects addresses that are not on the web`() = assertRejected("file:///data/secret.png", "errors.invalidUrl")
}
