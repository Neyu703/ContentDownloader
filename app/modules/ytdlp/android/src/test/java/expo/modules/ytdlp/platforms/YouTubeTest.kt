package expo.modules.ytdlp.platforms

import com.yausername.youtubedl_android.YoutubeDLRequest
import com.yausername.youtubedl_android.YoutubeDLResponse
import expo.modules.ytdlp.DownloadJob
import expo.modules.ytdlp.DownloadOptions
import expo.modules.ytdlp.DownloadQueue
import expo.modules.ytdlp.RealYtdlpEngine
import expo.modules.ytdlp.YtdlpEngine
import io.mockk.every
import io.mockk.mockk
import io.mockk.slot
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

// org.json.JSONObject (used inside fetchPlaylistInfo) is a stub on the plain JVM; Robolectric
// provides a working shadow.
@RunWith(RobolectricTestRunner::class)
class YouTubeTest {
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

    private fun youtube(url: String = "https://www.youtube.com/watch?v=x") = YouTube(url)

    // --- defaultThumbnail ---

    @Test
    fun `defaultThumbnail builds the i ytimg com hqdefault URL for a video id`() {
        assertEquals("https://i.ytimg.com/vi/abc/hqdefault.jpg", youtube().defaultThumbnail("abc"))
    }

    @Test
    fun `an entry without a title goes by its id`() {
        assertEquals("abc", YouTube("https://youtube.com/playlist?list=PL1").defaultTitle("abc", "https://www.youtube.com/watch?v=abc"))
    }

    @Test
    fun `defaultThumbnail is used by fetchPlaylistInfo when an entry has no thumbnails`() = runTest {
        every { engine.execute(any(), any(), any(), null) } returns response("""{"id":"def","title":"Video B"}""")

        val result = youtube().fetchPlaylistInfo()

        val entries = result["entries"] as List<*>
        assertEquals("https://i.ytimg.com/vi/def/hqdefault.jpg", (entries[0] as Map<*, *>)["thumbnail"])
    }

    // --- fetchMetadata ---

    @Test
    fun `a site that is only tried keeps the extractor for unknown pages switched off`() {
        val request = slot<YoutubeDLRequest>()
        every { engine.execute(capture(request), any(), any(), null) } returns response("""{"title":"T"}""")

        OtherSite("https://example.com/x").fetchMetadata(DownloadJob("id-1", "https://example.com/x", "audio", "320"))

        assertEquals("all,-generic", request.captured.getOption("--use-extractors"))
    }

    @Test
    fun `fetchMetadata leaves out the player script, which only the download needs`() {
        val request = slot<YoutubeDLRequest>()
        every { engine.execute(capture(request), any(), any(), null) } returns response("""{"title":"Me at the zoo","uploader":"jawed"}""")

        val metadata = youtube().fetchMetadata(DownloadJob("id-1", "https://www.youtube.com/watch?v=x", "audio", "320"))

        assertEquals("Me at the zoo", metadata.title)
        assertEquals("youtube:player_skip=js", request.captured.getOption("--extractor-args"))
        assertTrue(request.captured.hasOption("--ignore-no-formats-error"))
    }

    // --- requestOptions ---

    @Test
    fun `requestOptions cuts out segments only when some were chosen`() {
        val segmentsOf = { options: DownloadOptions ->
            youtube().requestOptions(DownloadJob("id-1", "u", "video", "best", options = options), "/out/%(ext)s").toMap()["--sponsorblock-remove"]
        }

        assertNull(segmentsOf(DownloadOptions()))
        assertEquals("sponsor,intro", segmentsOf(DownloadOptions(skipSegments = listOf("sponsor", "intro"))))
    }

    // --- isRetryableError ---

    @Test
    fun `isRetryableError is false for the known-permanent sign-in gate`() {
        assertFalse(youtube().isRetryableError(RuntimeException("ERROR: Sign in to confirm you're not a bot")))
    }

    @Test
    fun `isRetryableError is true for any other error`() {
        assertTrue(youtube().isRetryableError(RuntimeException("HTTP Error 403: Forbidden")))
    }

    // --- describeError ---

    @Test
    fun `describeError returns the sign-in-required key when the sign-in gate matches`() {
        val error = RuntimeException("ERROR: Sign in to confirm you're not a bot")
        assertEquals("errors.signInRequired" to mapOf("raw" to "Sign in to confirm you're not a bot"), youtube().describeError(error, false))
    }

    @Test
    fun `describeError wraps an unrelated message as errors raw with the raw text as a param`() {
        assertEquals("errors.raw" to mapOf("raw" to "boom"), youtube().describeError(RuntimeException("boom"), false))
    }
}
