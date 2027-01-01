package expo.modules.ytdlp

import android.content.Context
import android.media.MediaMetadataRetriever
import androidx.test.core.app.ApplicationProvider
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.shadows.ShadowMediaMetadataRetriever
import java.io.File

@RunWith(RobolectricTestRunner::class)
class MediaFilesTest {
    @get:Rule
    val folder = TemporaryFolder()
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val original = MediaFiles.runFfmpeg
    private var report = ""
    private val calls = mutableListOf<List<String>>()

    @Before
    fun setUp() {
        MediaFiles.runFfmpeg = { _, arguments ->
            calls += arguments
            if (arguments.last() == "-") report else "".also { File(arguments.last()).writeText("changed") }
        }
    }

    @After
    fun tearDown() {
        MediaFiles.runFfmpeg = original
    }

    private fun file(name: String) = folder.newFile(name).apply { writeText("original") }

    @Test
    fun `runs the ffmpeg of the app and throws what it says`() {
        val program = folder.newFile("libffmpeg.so")
        context.applicationInfo.nativeLibraryDir = folder.root.path
        val output = File(folder.root, "output")
        program.writeText("#!/bin/sh\necho \"$*\" \"${'$'}LD_LIBRARY_PATH\" > $output\n")
        program.setExecutable(true)
        assertEquals("", MediaFiles.execute(context, listOf("-i", "a.mp3")))
        val libraries = File(context.noBackupFilesDir, "youtubedl-android/packages/ffmpeg/usr/lib")
        assertEquals("-v error -nostdin -y -i a.mp3 $libraries", output.readText().trim())

        program.writeText("#!/bin/sh\necho disk full >&2\nexit 1\n")
        assertEquals("disk full", assertThrows(IllegalStateException::class.java) { MediaFiles.execute(context, emptyList()) }.message)
        program.writeText("#!/bin/sh\nexit 1\n")
        assertEquals("ffmpeg failed", assertThrows(IllegalStateException::class.java) { MediaFiles.execute(context, emptyList()) }.message)
    }

    @Test
    fun `makes a file of an unfinished recording`() {
        val part = file("a.mp4.part")
        val video = File(folder.root, "a.mp4")
        val song = File(folder.root, "a.mp3")
        MediaFiles.finishRecording(context, listOf(part), video, "best")
        MediaFiles.finishRecording(context, listOf(part), song, "320")
        assertEquals(
            listOf(
                listOf("-i", part.path, "-c", "copy", video.path),
                listOf("-i", part.path, "-vn", "-c:a", "libmp3lame", "-b:a", "320k", song.path)
            ),
            calls
        )
    }

    @Test
    fun `reads the chapters of the last attempt, or none`() {
        val noted = file("chapters.json")
        noted.writeText("null\n[{\"title\":\"One\",\"start_time\":0,\"end_time\":10.5}]\n")
        assertEquals(listOf(Chapter("One", 0.0, 10.5)), MediaFiles.readChapters(noted))
        noted.writeText("NA")
        assertEquals(emptyList<Chapter>(), MediaFiles.readChapters(noted))
    }

    @Test
    fun `reads the tags, with an empty text for a missing one`() {
        val song = file("a.mp3")
        ShadowMediaMetadataRetriever.addMetadata(song.path, MediaMetadataRetriever.METADATA_KEY_TITLE, "Song")
        ShadowMediaMetadataRetriever.addMetadata(song.path, MediaMetadataRetriever.METADATA_KEY_ARTIST, "Band")
        assertEquals(mapOf("title" to "Song", "artist" to "Band", "album" to ""), MediaFiles.readTags(song))
    }

    @Test
    fun `replaces the tags of a file`() {
        val song = file("a.mp3")
        MediaFiles.writeTags(context, song, mapOf("title" to "T", "album" to ""))
        assertEquals("changed", song.readText())
        assertEquals(listOf("a.mp3"), folder.root.list()!!.toList())
        assertEquals(
            listOf("-i", song.path, "-map", "0", "-dn", "-ignore_unknown", "-c", "copy", "-map_chapters", "0", "-id3v2_version", "3",
                "-metadata", "title=T", "-metadata", "album=", File(folder.root, "a.changed.mp3").path),
            calls.single()
        )
    }

    @Test
    fun `makes a GIF of a video`() {
        MediaFiles.convertToGif(context, file("a.mp4"), File(folder.root, "a.gif"))
        assertEquals("changed", File(folder.root, "a.gif").readText())
        assertTrue(calls.single().contains("-an"))
    }

    private fun loudnessReport(loudness: String, peak: String) = "{\n\t\"input_i\" : \"$loudness\",\n\t\"input_tp\" : \"$peak\"\n}"

    @Test
    fun `works out how much louder or quieter a file has to be`() {
        val gains = listOf("-20.00" to "-9.00", "-20.00" to "-3.50", "-8.25" to "0.50", "-14.20" to "-3.00").map { (loudness, peak) -> MediaFiles.loudnessGain(loudnessReport(loudness, peak)) }
        assertEquals(listOf(6.0, 2.5, -5.75, 0.0), gains)
        // Silence, and two broken reports.
        assertEquals(listOf(0.0, 0.0, 0.0), listOf(loudnessReport("-inf", "-inf"), loudnessReport("-20.00", "?"), "").map(MediaFiles::loudnessGain))
    }

    @Test
    fun `evens out the loudness of a file as a whole, but only if it has to`() {
        val song = file("a.mp3")
        report = loudnessReport("-14.00", "-3.00")
        assertEquals(0.0, MediaFiles.evenOutLoudness(context, song, "192"), 0.0)
        assertEquals("original", song.readText())

        report = loudnessReport("-20.00", "-9.00")
        assertEquals(6.0, MediaFiles.evenOutLoudness(context, song, "192"), 0.0)
        assertEquals("changed", song.readText())
        assertTrue(calls.last().joinToString(" ").contains("-c:a libmp3lame -b:a 192k -af volume=6.0dB"))
        MediaFiles.evenOutLoudness(context, file("a.m4a"), "m4a")
        assertTrue(calls.last().joinToString(" ").contains("-c:a aac -b:a 192k -af volume=6.0dB"))
    }

    @Test
    fun `leaves the file alone if that fails`() {
        val song = file("a.opus")
        MediaFiles.runFfmpeg = { _, arguments ->
            File(arguments.last()).writeText("half")
            throw IllegalStateException("disk full")
        }
        assertThrows(IllegalStateException::class.java) { MediaFiles.writeTags(context, song, emptyMap()) }
        assertEquals("original", song.readText())
        assertEquals(listOf("a.opus"), folder.root.list()!!.toList())
    }

    @Test
    fun `copies one chapter, and encodes FLAC again for its length`() {
        val chapter = Chapter("Two", 10.0, 20.5)
        val target = File(folder.root, "t")
        MediaFiles.copyWithTags(context, file("a.flac"), target, mapOf("track" to "2"), chapter)
        MediaFiles.copyWithTags(context, file("a.opus"), target, mapOf("track" to "2"), chapter)
        assertEquals(
            listOf("-ss", "10.0", "-to", "20.5", "-i", File(folder.root, "a.flac").path, "-map", "0", "-dn", "-ignore_unknown", "-c", "copy",
                "-c:a", "flac", "-map_chapters", "-1", "-metadata", "track=2", target.path),
            calls[0]
        )
        assertEquals(listOf("0:a", "-metadata:s:a:0"), listOf(calls[1][7], calls[1][calls[1].size - 3]))
    }
}
