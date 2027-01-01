package expo.modules.ytdlp.platforms

import com.yausername.youtubedl_android.YoutubeDLRequest
import com.yausername.youtubedl_android.YoutubeDLResponse
import expo.modules.ytdlp.DownloadJob
import expo.modules.ytdlp.ClipRange
import expo.modules.ytdlp.DownloadOptions
import expo.modules.ytdlp.DownloadQueue
import expo.modules.ytdlp.JobMetadata
import expo.modules.ytdlp.RealYtdlpEngine
import expo.modules.ytdlp.YtdlpEngine
import io.mockk.every
import io.mockk.mockk
import io.mockk.slot
import io.mockk.verify
import java.io.File
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

/**
 * BasePlatform's behavior is generic across every non-playlist platform — exercised here through
 * TikTok (a plain BasePlatform subclass with no overrides) to prove that it really is generic and
 * not accidentally YouTube-specific. Mirrors __tests__/server/platforms/BasePlatform.test.ts.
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
    fun `fetchMetadata reads title and thumbnail`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("""{"title":"A Title","thumbnail":"https://example.com/thumb.jpg"}""")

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
    fun `fetchMetadata leaves out what yt-dlp does not know`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns
            response("""{"id":"7","title":"A Title","thumbnail":null,"uploader":null,"duration":null,"upload_date":null}""" + "\nNA")

        assertEquals(JobMetadata("A Title", null), tiktok().fetchMetadata(job))
    }

    @Test
    fun `fetchMetadata falls back to the caption when the title is a low-quality placeholder`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns
            response("""{"title":"Video by dubisthalle","description":"My trip to the mountains","uploader":"dubisthalle"}""")

        assertEquals("My trip to the mountains", tiktok().fetchMetadata(job).title)
    }

    @Test
    fun `fetchMetadata asks once for the video and what the source offers, and keeps the date and the streams`() {
        val request = slot<YoutubeDLRequest>()
        val formats = """[{"ext":"mp4","vcodec":"avc1","height":720}]"""
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "320")
        every { engine.execute(capture(request), any(), any(), null) } returns
            response("""{"title":"A Title","upload_date":"20261224"}""" + "\n$formats")

        assertEquals(JobMetadata("A Title", null, uploadDate = "20261224", formats = formats), tiktok().fetchMetadata(job))
        assertEquals(4, request.captured.buildCommand().count { it == "--print" })
        verify(exactly = 1) { engine.execute(any(), any(), any(), null) }
    }

    // --- requestOptions ---

    @Test
    fun `requestOptions builds the audio extraction options`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "192")

        val options = tiktok().requestOptions(job, "/out/%(ext)s")

        assertEquals(
            listOf(
                "-f" to "bestaudio/best",
                "-x" to null,
                "--audio-format" to "mp3",
                "--audio-quality" to "192K",
                "--embed-metadata" to null,
                "--no-playlist" to null,
                "--no-warnings" to null,
                "--cache-dir" to File("/out/yt-dlp-cache").path,
                "-o" to "/out/%(ext)s"
            ),
            options
        )
    }

    private fun videoOptions(quality: String) =
        tiktok().requestOptions(DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "video", quality), "/out/%(ext)s")

    @Test
    fun `requestOptions sorts by the shorter side for a specific video quality, so portrait videos match too`() {
        val options = videoOptions("720")

        assertEquals("bestvideo*+bestaudio/best", options.toMap()["-f"])
        assertEquals("res:720", options.toMap()["-S"])
        assertEquals("mp4", options.toMap()["--merge-output-format"])
    }

    @Test
    fun `requestOptions leaves the order to yt-dlp for the best video quality`() {
        val options = videoOptions("best")

        assertEquals("bestvideo*+bestaudio/best", options.toMap()["-f"])
        assertTrue(options.none { it.first == "-S" })
    }

    @Test
    fun `requestOptions prefers sound in the chosen language and falls back to any`() {
        val formatOf = { format: String ->
            val job = DownloadJob("id-1", "https://youtu.be/x", format, "best", options = DownloadOptions(audioLanguage = "de"))
            tiktok().requestOptions(job, "/out/%(ext)s").toMap().getValue("-f")
        }
        assertEquals("bestaudio[language=de]/best[language=de]/bestaudio/best", formatOf("audio"))
        assertEquals("bestvideo+bestaudio[language=de]/best[language=de]/bestvideo*+bestaudio/best", formatOf("video"))
    }

    @Test
    fun `requestOptions asks for H264 and AAC and converts the rest when a video has to play everywhere`() {
        val job = DownloadJob(
            "id-1", "https://www.tiktok.com/@someuser/video/123", "video", "best", options = DownloadOptions(playsEverywhere = true, skipSegments = listOf("sponsor"))
        )

        val options = tiktok().requestOptions(job, "/out/%(ext)s").toMap()

        assertTrue(options.getValue("-f")!!.startsWith("bestvideo*[vcodec~='^(avc|h264)']+bestaudio[acodec~='^(mp4a|aac)']/"))
        assertEquals("mp4", options["--recode-video"])
        assertFalse("--merge-output-format" in options)
        // Only YouTube has them.
        assertFalse("--sponsorblock-remove" in options)
    }

    @Test
    fun `requestOptions prefers a stream that already has the wanted codec`() {
        val formatFor = { quality: String -> tiktok().requestOptions(DownloadJob("id-1", "u", "audio", quality), "/out/%(ext)s").toMap()["-f"] }

        assertEquals("bestaudio[acodec~='^(mp4a|aac)']/bestaudio/best", formatFor("m4a"))
        assertEquals("bestaudio[acodec=opus]/bestaudio/best", formatFor("opus"))
        assertEquals("bestaudio/best", formatFor("flac"))
    }

    // --- cookies ---

    @Test
    fun `fetchMetadata passes --cookies to the engine when a cookies path is given`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "320")
        every { engine.execute(match { it.hasOption("--cookies") }, any(), any(), null) } returns response("""{"title":"A Title"}""")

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
    fun `fetchMetadata reads the length`() {
        val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("""{"title":"Title","duration":12.5}""")

        assertEquals(12.5, tiktok().fetchMetadata(job).duration!!, 0.0)
    }

    // --- isRetryableError / describeError ---

    @Test
    fun `isRetryableError is true for any error, since there's no known-permanent failure generically`() {
        assertTrue(tiktok().isRetryableError(RuntimeException("HTTP Error 403: Forbidden")))
    }

    @Test
    fun `describeError wraps any message as errors raw with the raw text as a param`() {
        assertEquals("errors.raw" to mapOf("raw" to "boom"), tiktok().describeError(RuntimeException("boom"), false))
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

    @Test
    fun `an entry of a numbered playlist gets its track number`() {
        fun tagOf(format: String): String? {
            val job = DownloadJob("id-1", "https://www.tiktok.com/@someuser/video/123", format, "best", options = DownloadOptions(position = "03"))
            return tiktok().requestOptions(job, "/out", null).toMap()["--parse-metadata"]
        }
        assertEquals("3:%(meta_track)s", tagOf("audio"))
        assertNull(tagOf("video"))
    }

    @Test
    fun `asks for the chapters of a download that is to be split`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "video", "best", options = DownloadOptions(splitChapters = true))
        val options = YouTube(job.url).requestOptions(job, "/out/50%/id-1.%(ext)s", null)
        val command = buildRequestFrom(job.url, options).buildCommand()
        val place = command.indexOf("--print-to-file")
        assertEquals(listOf("after_move:%(chapters)j", "/out/50%%/id-1.chapters.json"), command.subList(place + 1, place + 3))
        assertTrue("--embed-chapters" in command)
    }

    @Test
    fun `loads only a part, without the chapters of the whole`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "video", "best", options = DownloadOptions(clip = ClipRange(10.5, 40.0)))
        val options = YouTube(job.url).requestOptions(job, "/out/id-1.%(ext)s", null)
        assertTrue("--download-sections" to "*10.5-40.0" in options)
        assertTrue("--no-embed-chapters" to null in options)
    }

    @Test
    fun `puts subtitles into videos only, and asks for them alone as SRT`() {
        fun optionsFor(format: String): List<Pair<String, String?>> {
            val job = DownloadJob("id-1", "https://youtu.be/x", format, "best", options = DownloadOptions(subtitleLanguage = "de"))
            return YouTube(job.url).requestOptions(job, "/out/id-1.%(ext)s", null)
        }
        assertTrue(listOf("--sub-langs" to "de", "--embed-subs" to null, "--ignore-errors" to null).all { it in optionsFor("video") })
        assertFalse("--embed-subs" to null in optionsFor("audio"))

        val command = tiktok().subtitlesRequest("de", "/out/a.%(ext)s").buildCommand()
        assertTrue(command.containsAll(listOf("--skip-download", "--write-auto-subs", "--convert-subs", "srt", "/out/a.%(ext)s")))
    }
}
