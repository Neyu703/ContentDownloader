package expo.modules.ytdlp

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class ProcessSignalsTest {
    @get:Rule
    val folder = TemporaryFolder()
    private val original = sendSignal
    private val sent = mutableListOf<Pair<Int, Int>>()

    @Before
    fun setUp() {
        processFolder = folder.root
        sendSignal = { processId, signal -> sent += processId to signal }
    }

    @After
    fun tearDown() {
        processFolder = File("/proc")
        sendSignal = original
    }

    private fun process(name: String, command: String) =
        File(folder.newFolder(name), "cmdline").writeText(command)

    @Test
    fun `reaches every process that names the download, and no other`() {
        process("7", "python\u0000yt-dlp\u0000-o\u0000/x/id-1.mp4")
        process("8", "ffmpeg\u0000/x/id-1.mp4.part")
        process("9", "ffmpeg\u0000/x/id-2.mp4.part")
        process("self", "ffmpeg\u0000/x/id-1.mp4.part")
        folder.newFolder("10")
        signalProcessesOf("id-1", INTERRUPT)
        assertEquals(setOf(7 to INTERRUPT, 8 to INTERRUPT), sent.toSet())
    }

    @Test
    fun `does nothing where the processes cannot be listed`() {
        processFolder = File(folder.root, "missing")
        signalProcessesOf("id-1", KILL)
        assertEquals(emptyList<Pair<Int, Int>>(), sent)
    }
}
