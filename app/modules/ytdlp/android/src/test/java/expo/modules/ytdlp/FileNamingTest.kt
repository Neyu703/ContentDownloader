package expo.modules.ytdlp

import android.content.Context
import android.media.MediaMetadataRetriever
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.shadows.ShadowMediaMetadataRetriever
import org.robolectric.shadows.util.DataSource
import java.io.File

@RunWith(RobolectricTestRunner::class)
class FileNamingTest {
    private lateinit var context: Context

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
    }

    // --- sanitizeFilename() ---

    @Test
    fun `sanitizeFilename strips filesystem-illegal characters`() {
        assertEquals("My Video", FileNaming.sanitizeFilename("My/ Video:*?\"<>|"))
    }

    @Test
    fun `sanitizeFilename falls back to download when nothing legal remains`() {
        assertEquals("download", FileNaming.sanitizeFilename("///:::"))
    }

    // --- compose() ---

    private val allParts = listOf("channel", "title", "date", "quality")

    private fun named(format: String, quality: String, parts: List<String> = allParts) =
        DownloadJob("id", "u", format, quality, options = DownloadOptions(nameParts = parts)).apply {
            uploader = "Band"
            uploadDate = "20261224"
        }

    @Test
    fun `compose joins the parts in their order`() {
        assertEquals("Band - Song - 2026-12-24 - 1080p", FileNaming.compose(named("video", "best"), "Song", 1080))
        assertEquals("Song", FileNaming.compose(named("video", "best", listOf("title")), "Song", 1080))
    }

    @Test
    fun `compose names the quality as it was chosen`() {
        val quality = listOf("title", "quality")
        assertEquals("Song - 320 kbps", FileNaming.compose(named("audio", "320", quality), "Song", null))
        assertEquals("Song - OPUS", FileNaming.compose(named("audio", "opus", quality), "Song", null))
        assertEquals("Song - 720p", FileNaming.compose(named("video", "720", quality), "Song", null))
        assertEquals("Song", FileNaming.compose(named("video", "best", quality), "Song", null))
    }

    @Test
    fun `compose leaves out what is unknown and never ends without a name`() {
        val job = DownloadJob("id", "u", "video", "best", options = DownloadOptions(nameParts = listOf("channel", "date")))
        assertEquals("Song", FileNaming.compose(job, "Song", null))
    }

    @Test
    fun `compose puts the place in the playlist in front`() {
        val job = DownloadJob("id", "u", "audio", "320", options = DownloadOptions(position = "03"))
        assertEquals("03 - Song", FileNaming.compose(job, "Song", null))
    }

    @Test
    fun `sanitizeFolderName never leads out of the folder around it`() {
        assertEquals("Mix 1", FileNaming.sanitizeFolderName("../Mix 1."))
        assertEquals("download", FileNaming.sanitizeFolderName("/../"))
    }

    // --- readResolution() ---

    @Test
    fun `readResolution returns the shorter side, or null for a file that is no video`() {
        val file = File(context.cacheDir, "portrait.mp4").apply { writeText("x") }
        val source = DataSource.toDataSource(file.path)
        ShadowMediaMetadataRetriever.addMetadata(source, MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH, "1080")
        ShadowMediaMetadataRetriever.addMetadata(source, MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT, "1920")

        assertEquals(1080, FileNaming.readResolution(file))
        assertNull(FileNaming.readResolution(File(context.cacheDir, "none.mp4")))
    }

    // --- renameToTitledFile() ---

    @Test
    fun `renameToTitledFile renames the source to a sanitized title-based name`() {
        val dir = File(context.cacheDir, "rename-test-${System.nanoTime()}").apply { mkdirs() }
        val source = File(dir, "job-id.mp3").apply { writeText("x") }

        val result = FileNaming.renameToTitledFile(source, "My Video", "mp3")

        assertEquals("My Video.mp3", result.name)
        assertTrue(result.exists())
        assertFalse(source.exists())
    }

    @Test
    fun `renameToTitledFile appends a counter suffix when the target name already exists`() {
        val dir = File(context.cacheDir, "rename-test-${System.nanoTime()}").apply { mkdirs() }
        File(dir, "My Video.mp3").writeText("existing")
        val source = File(dir, "job-id.mp3").apply { writeText("new") }

        val result = FileNaming.renameToTitledFile(source, "My Video", "mp3")

        assertEquals("My Video (2).mp3", result.name)
    }

    @Test
    fun `sanitizeFilename keeps a long title below the limit without cutting a character in half`() {
        assertEquals("é".repeat(120), FileNaming.sanitizeFilename("é".repeat(200)))
        assertEquals("a" + "🎬".repeat(59), FileNaming.sanitizeFilename("a" + "🎬".repeat(100)))
    }

    @Test
    fun `renameToTitledFile leaves the file in place when the candidate already equals the source`() {
        val dir = File(context.cacheDir, "rename-test-${System.nanoTime()}").apply { mkdirs() }
        val source = File(dir, "My Video.mp3").apply { writeText("x") }

        val result = FileNaming.renameToTitledFile(source, "My Video", "mp3")

        assertEquals(source.absolutePath, result.absolutePath)
        assertTrue(result.exists())
    }

    @Test
    fun `renameToTitledFile returns the original source unchanged when the rename itself fails`() {
        val missing = File(context.cacheDir, "missing-${System.nanoTime()}.mp3")

        assertEquals(missing, FileNaming.renameToTitledFile(missing, "My Video", "mp3"))
    }
}
