package expo.modules.ytdlp

import com.yausername.youtubedl_android.YoutubeDLRequest
import com.yausername.youtubedl_android.YoutubeDLResponse
import expo.modules.ytdlp.platforms.TikTok
import expo.modules.ytdlp.platforms.YouTube
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import java.util.concurrent.CountDownLatch

@RunWith(RobolectricTestRunner::class)
class LookupTimeoutTest {
    private val engine = mockk<YtdlpEngine>(relaxed = true)
    private val release = CountDownLatch(1)

    @Before
    fun setUp() {
        DownloadQueue.engine = engine
    }

    @After
    fun tearDown() {
        release.countDown()
        DownloadQueue.engine = RealYtdlpEngine()
    }

    private fun response(out: String) = YoutubeDLResponse(emptyList(), 0, 0L, out, "")

    private fun hang() {
        every { engine.execute(any(), any(), any(), null) } answers {
            release.await()
            response("")
        }
    }

    private fun request() = YoutubeDLRequest("https://youtu.be/x")

    private fun soon() = System.currentTimeMillis() + 5_000

    @Test
    fun `executeQuery returns the answer of a call that ends in time`() {
        every { engine.execute(any(), any(), any(), null) } returns response("ok")

        assertEquals("ok", engine.executeQuery(request(), "id", soon()).out)
    }

    @Test
    fun `executeQuery destroys a hanging process and throws once the deadline has passed`() {
        hang()

        val error = assertThrows(LookupTimeoutException::class.java) {
            engine.executeQuery(request(), "id", System.currentTimeMillis() - 1)
        }

        assertEquals("errors.lookupTimedOut", error.message)
        verify { engine.destroyProcessById("id") }
    }

    @Test
    fun `executeQuery passes the failure of the call on unchanged`() {
        val failure = IllegalStateException("boom")
        every { engine.execute(any(), any(), any(), null) } throws failure

        assertEquals("boom", assertThrows(IllegalStateException::class.java) {
            engine.executeQuery(request(), "id", soon())
        }.message)
    }

    @Test
    fun `a hanging metadata lookup ends with the timeout`() {
        hang()
        val platform = TikTok("https://www.tiktok.com/@u/video/1").apply { queryTimeoutMs = 20 }

        assertThrows(LookupTimeoutException::class.java) {
            platform.fetchMetadata(DownloadJob("id", "u", "audio", "320"), null)
        }
    }

    @Test
    fun `a hanging playlist lookup ends with the timeout`() {
        hang()
        val platform = YouTube("https://youtube.com/playlist?list=a").apply { queryTimeoutMs = 20 }

        assertThrows(LookupTimeoutException::class.java) { runBlocking { platform.fetchPlaylistInfo(1, 50, null) } }
    }

    @Test
    fun `every platform reports the timeout with its own message`() {
        val error = LookupTimeoutException()

        assertEquals("errors.lookupTimedOut" to null, TikTok("u").describeError(error, false))
        assertEquals("errors.lookupTimedOut" to null, YouTube("u").describeError(error, false))
    }

    @Test
    fun `fetchMetadata reads the channel if there is one`() {
        val job = DownloadJob("id", "u", "audio", "320")
        val platform = TikTok("https://www.tiktok.com/@u/video/1")
        every { engine.execute(any(), any(), any(), null) } returns response("""{"title":"A Title","uploader":"Some Channel"}""")
        assertEquals("Some Channel", platform.fetchMetadata(job, null).uploader)

        every { engine.execute(any(), any(), any(), null) } returns response("""{"title":"A Title"}""")
        assertNull(platform.fetchMetadata(job, null).uploader)
    }
}
