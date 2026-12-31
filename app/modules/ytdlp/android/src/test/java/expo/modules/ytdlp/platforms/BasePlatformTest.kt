package expo.modules.ytdlp.platforms

import com.yausername.youtubedl_android.YoutubeDLResponse
import expo.modules.ytdlp.DownloadJob
import expo.modules.ytdlp.DownloadQueue
import expo.modules.ytdlp.RealYtdlpEngine
import expo.modules.ytdlp.YtdlpEngine
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import java.io.File
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/**
 * BasePlatform's behavior is generic across every non-playlist platform — exercised here through
 * TikTok (a plain BasePlatform subclass with no overrides) to prove that it really is generic and
 * not accidentally YouTube-specific. Mirrors server/src/platforms/BasePlatform.test.ts.
 *
 * org.json.JSONObject (used inside fetchMetadata's low-quality-title fallback) is a stub on the
 * plain JVM; Robolectric provides a working shadow.
 */
@RunWith(RobolectricTestRunner::class)
class BasePlatformTest {
    private lateinit var engine: YtdlpEngine

    @Before
    fun setUp() {
        engine = mockk(relaxed = true)
        DownloadQueue.engine = engine
    }

    @After
    fun tearDown() {
        DownloadQueue.engine = RealYtdlpEngine()
    }

    private fun response(out: String) = YoutubeDLResponse(emptyList(), 0, 0L, out, "")

    private fun tiktok(url: String = "https://www.tiktok.com/@someuser/video/123") = TikTok(url)

    // --- checkAvailability ---

    @Test
    fun `checkAvailability does not throw for a plain https URL`() {
        tiktok("https://www.tiktok.com/@u/video/1").checkAvailability()
    }

    @Test(expected = IllegalArgumentException::class)
    fun `checkAvailability throws for a non-http s scheme`() {
        tiktok("ftp://www.tiktok.com/@u/video/1").checkAvailability()
    }

    // --- fetchMetadata ---

    @Test
    fun `fetchMetadata parses title and thumbnail from the last non-empty combined output line`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("A Title|||https://example.com/thumb.jpg\n\n")

        val metadata = tiktok().fetchMetadata(job)

        assertEquals("A Title", metadata.title)
        assertEquals("https://example.com/thumb.jpg", metadata.thumbnail)
    }

    @Test
    fun `fetchMetadata falls back to the job url and a null thumbnail when the output is blank`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("   ")

        val metadata = tiktok().fetchMetadata(job)

        assertEquals(job.url, metadata.title)
        assertNull(metadata.thumbnail)
    }

    @Test
    fun `fetchMetadata treats yt-dlp's NA placeholder as no thumbnail`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("A Title|||NA")

        assertNull(tiktok().fetchMetadata(job).thumbnail)
    }

    @Test
    fun `fetchMetadata falls back to the job url when the title half is blank`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("|||https://example.com/thumb.jpg")

        assertEquals(job.url, tiktok().fetchMetadata(job).title)
    }

    @Test
    fun `fetchMetadata falls back to the caption when the fast title is a low-quality placeholder`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "320")
        every { engine.execute(match { it.hasOption("--print") }, any(), any(), null) } returns
            response("Video by dubisthalle|||NA")
        every { engine.execute(match { it.hasOption("--dump-json") }, any(), any(), null) } returns
            response("""{"description":"My trip to the mountains","uploader":"dubisthalle"}""")

        val metadata = tiktok().fetchMetadata(job)

        assertEquals("My trip to the mountains", metadata.title)
    }

    @Test
    fun `fetchMetadata keeps the placeholder title when the dump-json fallback call yields nothing usable`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "320")
        every { engine.execute(match { it.hasOption("--print") }, any(), any(), null) } returns
            response("Video by dubisthalle|||NA")
        every { engine.execute(match { it.hasOption("--dump-json") }, any(), any(), null) } returns response("   ")

        assertEquals("Video by dubisthalle", tiktok().fetchMetadata(job).title)
    }

    // --- requestOptions ---

    @Test
    fun `requestOptions and buildRequest agree on the audio options`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "192")

        val options = tiktok().requestOptions(job, "/out/%(ext)s")

        assertEquals(
            listOf(
                "-f" to "bestaudio/best",
                "-x" to null,
                "--audio-format" to "mp3",
                "--audio-quality" to "192K",
                "--no-playlist" to null,
                "--no-warnings" to null,
                "--cache-dir" to File("/out/yt-dlp-cache").path,
                "-o" to "/out/%(ext)s"
            ),
            options
        )
    }

    // --- buildRequest ---

    @Test
    fun `buildRequest builds the audio extraction options`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "192")

        val request = tiktok().buildRequest(job, "/out/%(ext)s")

        assertEquals("bestaudio/best", request.getOption("-f"))
        assertTrue(request.hasOption("-x"))
        assertEquals("mp3", request.getOption("--audio-format"))
        assertEquals("192K", request.getOption("--audio-quality"))
    }

    @Test
    fun `buildRequest applies a height filter for a specific video quality`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "video", "720")

        val request = tiktok().buildRequest(job, "/out/%(ext)s")

        assertEquals(
            "bestvideo[height<=720]+bestaudio/best[height<=720]/best[height<=720]",
            request.getOption("-f")
        )
        assertEquals("mp4", request.getOption("--merge-output-format"))
    }

    @Test
    fun `buildRequest omits the height filter for the best video quality`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "video", "best")

        val request = tiktok().buildRequest(job, "/out/%(ext)s")

        assertEquals("bestvideo+bestaudio/best/best", request.getOption("-f"))
    }

    // --- cookies ---

    @Test
    fun `fetchMetadata passes --cookies to the engine when a cookies path is given`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "320")
        every { engine.execute(match { it.hasOption("--cookies") }, any(), any(), null) } returns response("A Title|||NA")

        tiktok().fetchMetadata(job, cookiesPath = "/data/cookies.txt")

        verify { engine.execute(match { it.getOption("--cookies") == "/data/cookies.txt" }, any(), any(), null) }
    }

    @Test
    fun `requestOptions omits --cookies when no cookies path is given`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "192")

        val options = tiktok().requestOptions(job, "/out/%(ext)s")

        assertTrue(options.none { it.first == "--cookies" })
    }

    @Test
    fun `requestOptions includes --cookies with the given path`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "192")

        val options = tiktok().requestOptions(job, "/out/%(ext)s", cookiesPath = "/data/cookies.txt")

        assertEquals("/data/cookies.txt", options.find { it.first == "--cookies" }?.second)
    }

    @Test
    fun `buildRequest applies --cookies when a cookies path is given`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "192")

        val request = tiktok().buildRequest(job, "/out/%(ext)s", cookiesPath = "/data/cookies.txt")

        assertEquals("/data/cookies.txt", request.getOption("--cookies"))
    }

    // --- isRetryableError / describeError ---

    @Test
    fun `isRetryableError is true for any error, since there's no known-permanent failure generically`() {
        assertTrue(tiktok().isRetryableError(RuntimeException("HTTP Error 403: Forbidden")))
    }

    @Test
    fun `describeError wraps any message as errors raw with the raw text as a param`() {
        assertEquals("errors.raw" to mapOf("raw" to "boom"), tiktok().describeError(RuntimeException("boom")))
    }

    @Test
    fun `a named audio quality picks the codec at its best quality, a number an MP3 bitrate`() {
        fun audioOptions(quality: String): Map<String, String?> =
            tiktok().requestOptions(DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", quality), "/out", null).toMap()

        for (codec in listOf("m4a", "opus", "flac")) {
            assertEquals(codec, audioOptions(codec)["--audio-format"])
            assertEquals("0", audioOptions(codec)["--audio-quality"])
        }
        assertEquals("mp3", audioOptions("192")["--audio-format"])
        assertEquals("192K", audioOptions("192")["--audio-quality"])
    }
}
