package expo.modules.ytdlp

import android.content.Context
import androidx.documentfile.provider.DocumentFile
import androidx.test.core.app.ApplicationProvider
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLException
import com.yausername.youtubedl_android.YoutubeDLRequest
import com.yausername.youtubedl_android.YoutubeDLResponse
import expo.modules.ytdlp.platforms.YouTube
import io.mockk.every
import io.mockk.mockk
import io.mockk.mockkObject
import io.mockk.mockkStatic
import io.mockk.slot
import io.mockk.unmockkObject
import io.mockk.unmockkStatic
import io.mockk.verify
import io.mockk.verifyOrder
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

@RunWith(RobolectricTestRunner::class)
class DownloadQueueTest {
    private lateinit var context: Context
    private lateinit var engine: YtdlpEngine
    private lateinit var tools: ToolInstaller
    private val originalSendSignal = sendSignal

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        engine = mockk(relaxed = true)
        tools = mockk(relaxed = true)
        DownloadQueue.engine = engine
        DownloadQueue.tools = tools
        DownloadQueue.isOnline = { true }
        DownloadQueue.connectionCheckDelayMs = 1L
        DownloadQueue.isOnWifi = { true }
        resetDownloadQueueState()
    }

    @After
    fun tearDown() {
        processFolder = File("/proc")
        sendSignal = originalSendSignal
    }

    /** [DownloadQueue] is a process-wide singleton; each test needs a clean slate. */
    private fun resetDownloadQueueState() {
        (privateField("jobs").get(DownloadQueue) as MutableList<*>).clear()
        (privateField("coroutines").get(DownloadQueue) as MutableMap<*, *>).clear()
        (privateField("runningIds").get(DownloadQueue) as MutableSet<*>).clear()
        privateField("storeContext").set(DownloadQueue, null)
        File(context.filesDir, "downloads.json").delete()
        AutoSavePreference.set(context, false)
        ParallelPreference.set(context, 2)
        WifiOnlyPreference.set(context, false)
        CleanUpPreference.set(context, 0)
        privateField("setupPhase").set(DownloadQueue, SetupPhase.IDLE)
        privateField("setupMessage").set(DownloadQueue, "")
        privateField("setupMessageParams").set(DownloadQueue, null)
        privateField("ytdlpVersion").set(DownloadQueue, null)
        @Suppress("UNCHECKED_CAST")
        (privateField("_revision").get(DownloadQueue) as MutableStateFlow<Long>).value = 0L
        (DebugLog::class.java.getDeclaredField("lines").apply { isAccessible = true }.get(DebugLog) as ArrayDeque<*>).clear()
    }

    private fun privateField(name: String) =
        DownloadQueue::class.java.getDeclaredField(name).apply { isAccessible = true }

    private fun seedJob(job: DownloadJob, coroutineJob: Job? = null) {
        @Suppress("UNCHECKED_CAST")
        (privateField("jobs").get(DownloadQueue) as MutableList<DownloadJob>).add(job)
        if (coroutineJob != null) {
            @Suppress("UNCHECKED_CAST")
            (privateField("coroutines").get(DownloadQueue) as MutableMap<String, Job>)[job.id] = coroutineJob
        }
    }

    /** As if it had taken up a slot. */
    private fun markRunning(id: String) {
        @Suppress("UNCHECKED_CAST")
        (privateField("runningIds").get(DownloadQueue) as MutableSet<String>).add(id)
    }

    private fun response(out: String) = YoutubeDLResponse(emptyList(), 0, 0L, out, "")

    /**
     * `enqueue()` launches its job on the real `Dispatchers.IO` (not this test's dispatcher), so
     * without an explicit wait it can still be mid-flight when the test method returns. The next
     * test's `@Before` reassigns `DownloadQueue.engine` before this coroutine would finish on its
     * own, so a still-running one from a prior test ends up calling a *different* test's mock —
     * exactly the kind of cross-test interference this closes off, by waiting for it here instead,
     * against the mock this test itself set up.
     */
    private fun awaitEnqueuedJob(jobId: String) {
        @Suppress("UNCHECKED_CAST")
        val coroutine = (privateField("coroutines").get(DownloadQueue) as Map<String, Job>)[jobId]
        runBlocking { coroutine?.join() }
    }

    private fun jobIds() = (DownloadQueue.snapshot()["jobs"] as List<*>).map { (it as Map<*, *>)["id"] }

    private fun phasesById() = (DownloadQueue.snapshot()["jobs"] as List<*>).associate { (it as Map<*, *>)["id"] to it["phase"] }

    /** Every download waits in here until it is let go, like a real one that takes its time. */
    private inner class SlowDownloads {
        private val gates = java.util.concurrent.ConcurrentHashMap<String, CountDownLatch>()
        val started = java.util.concurrent.LinkedBlockingQueue<String>()

        init {
            every { engine.execute(any(), any(), any(), isNull(inverse = true)) } answers {
                val id = secondArg<String>()
                val gate = CountDownLatch(1)
                gates[id] = gate
                started.add(id)
                gate.await(10, TimeUnit.SECONDS)
                if (id in stopped) throw YoutubeDL.CanceledException()
                File(firstArg<YoutubeDLRequest>().getOption("-o")!!.replace("%(ext)s", "mp3")).writeText("audio")
                response("")
            }
            every { engine.destroyProcessById(any()) } answers {
                stopped.add(firstArg())
                gates[firstArg()]?.countDown()
                true
            }
        }

        private val stopped = java.util.concurrent.ConcurrentHashMap.newKeySet<String>()

        fun nextStarted(): String? = started.poll(5, TimeUnit.SECONDS)?.also { stopped.remove(it) }
        fun finish(id: String) = gates.getValue(id).countDown()
    }

    private fun enqueueKnown(name: String) =
        DownloadQueue.enqueue(context, "https://youtu.be/$name", "audio", "320", metadata = JobMetadata(name, null, "Band"))

    private fun waitUntil(isTrue: () -> Boolean) {
        val end = System.currentTimeMillis() + 5000
        while (!isTrue() && System.currentTimeMillis() < end) Thread.sleep(5)
        assertTrue(isTrue())
    }

    // --- pause, resume and order ---

    @Test
    fun `waiting downloads start in the order of the list, the one moved to the front first`() {
        val downloads = SlowDownloads()
        val ids = listOf("a", "b", "c", "d").map(::enqueueKnown)
        assertEquals(ids.take(2).toSet(), setOf(downloads.nextStarted(), downloads.nextStarted()))

        DownloadQueue.moveToFront(ids[3])
        DownloadQueue.moveToFront(ids[0])
        DownloadQueue.moveToFront("unknown")
        assertEquals(listOf(ids[0], ids[1], ids[3], ids[2]), jobIds())

        downloads.finish(ids[0])
        assertEquals(ids[3], downloads.nextStarted())
        downloads.finish(ids[1])
        assertEquals(ids[2], downloads.nextStarted())
        downloads.finish(ids[2])
        downloads.finish(ids[3])
        waitUntil { !DownloadQueue.hasPendingWork() }
    }

    @Test
    fun `a paused download gives its slot away and goes on after resuming`() {
        val downloads = SlowDownloads()
        val ids = listOf("a", "b", "c").map(::enqueueKnown)
        repeat(2) { downloads.nextStarted() }
        val part = File(File(context.cacheDir, "ytdlp"), "${ids[0]}.webm.part").apply { writeText("x") }

        DownloadQueue.pause(ids[0])
        assertEquals("paused", phasesById()[ids[0]])
        assertEquals(ids[2], downloads.nextStarted())
        assertEquals("paused", phasesById()[ids[0]])
        assertTrue(part.exists())
        assertEquals(listOf(ids[0]), DownloadQueue.pausedJobs().map { it.id })

        DownloadQueue.resume(context, ids[0])
        DownloadQueue.resume(context, ids[0])
        assertEquals("queued", phasesById()[ids[0]])
        downloads.finish(ids[1])
        assertEquals(ids[0], downloads.nextStarted())
        downloads.finish(ids[0])
        downloads.finish(ids[2])
        waitUntil { phasesById().values.all { it == "done" } && !part.exists() }
    }

    @Test
    fun `pausing all starts none of the waiting ones, resuming all brings them back`() {
        val downloads = SlowDownloads()
        val ids = listOf("a", "b", "c").map(::enqueueKnown)
        repeat(2) { downloads.nextStarted() }

        DownloadQueue.pauseAll()
        waitUntil { (privateField("runningIds").get(DownloadQueue) as Set<*>).isEmpty() }
        assertTrue(phasesById().values.all { it == "paused" })
        assertFalse(DownloadQueue.hasPendingWork())
        assertNull(DownloadQueue.activeJob())
        assertTrue(downloads.started.isEmpty())

        DownloadQueue.resumeAll(context)
        assertEquals(ids.take(2).toSet(), setOf(downloads.nextStarted(), downloads.nextStarted()))
        DownloadQueue.cancelAll()
        waitUntil { (privateField("runningIds").get(DownloadQueue) as Set<*>).isEmpty() }
        assertTrue(jobIds().isEmpty())
    }

    @Test
    fun `only what can go on later is paused`() {
        seedJob(DownloadJob("done", "https://youtu.be/x", "audio", "320").apply { phase = JobPhase.DONE })
        seedJob(DownloadJob("converting", "https://youtu.be/y", "audio", "320").apply { phase = JobPhase.CONVERTING })
        listOf("done", "converting", "unknown").forEach(DownloadQueue::pause)
        assertEquals(mapOf<Any?, Any?>("done" to "done", "converting" to "converting"), phasesById())
    }

    @Test
    fun `a paused download survives a restart with its files until it is cancelled`() {
        val outputDir = File(context.cacheDir, "ytdlp").apply { mkdirs() }
        val part = File(outputDir, "p.webm.part").apply { writeText("x") }
        JobStore.save(context, listOf(DownloadJob("p", "https://youtu.be/p", "audio", "320").apply {
            phase = JobPhase.PAUSED
            progress = 40.0
        }))

        DownloadQueue.restore(context)
        assertEquals(40.0, DownloadQueue.pausedJobs().single().progress)
        assertTrue(part.exists())

        DownloadQueue.cancel("p")
        assertFalse(part.exists())
    }

    /** Records a live stream; [whileRunning] stands for yt-dlp and gets the unfinished file. */
    private suspend fun runRecording(whileRunning: (File) -> Unit): DownloadJob {
        File(context.cacheDir, "ytdlp").deleteRecursively()
        DownloadQueue.restore(context)
        DownloadQueue.removeIfFinished("id-1")
        val job = DownloadJob("id-1", "https://youtu.be/x", "video", "best").apply { title = "T"; uploader = "U"; isLive = true }
        seedJob(job)
        every { engine.execute(any(), any(), any(), any()) } answers {
            whileRunning(File(firstArg<YoutubeDLRequest>().getOption("-o")!!.replace("%(ext)s", "mp4.part")))
            throw YoutubeDLException("HTTP Error 403")
        }
        val ffmpeg = MediaFiles.runFfmpeg
        MediaFiles.runFfmpeg = { _, arguments -> "".also { File(arguments.last()).writeText("recording") } }
        try {
            DownloadQueue.runJob(context, job)
        } finally {
            MediaFiles.runFfmpeg = ffmpeg
        }
        return job
    }

    @Test
    fun `pausing ends the recording of a live stream and keeps it`() = runTest {
        val signals = LinkedBlockingQueue<Pair<Int, Int>>()
        val processes = File(context.cacheDir, "proc")
        File(processes, "41").mkdirs()
        File(processes, "41/cmdline").writeText("yt-dlp -o id-1.mp4")
        processFolder = processes
        sendSignal = { processId, signal -> signals.add(processId to signal) }

        val job = runRecording { part ->
            part.writeText("x")
            DownloadQueue.pause("id-1")
            DownloadQueue.pause("id-1")
            assertEquals(mapOf<Any?, Any?>("id-1" to "converting"), phasesById())
            assertEquals(41 to INTERRUPT, signals.poll(5, TimeUnit.SECONDS))
        }

        assertEquals(JobPhase.DONE, job.phase)
        assertEquals("recording", File(job.filePath!!).readText())
        assertEquals(1, splitFiles().size)
        assertNull(signals.poll(100, TimeUnit.MILLISECONDS))
    }

    @Test
    fun `a recording without anything in it is an error, and one that is cancelled stays so`() = runTest {
        assertEquals(JobPhase.ERROR, runRecording { }.phase)
        assertEquals("errors.noFileProduced", runRecording { DownloadQueue.pause("id-1") }.error)
        assertEquals(JobPhase.CANCELLED, runRecording { it.writeText("x"); DownloadQueue.cancel("id-1") }.phase)
    }

    /** Restarts the app after it was closed in the middle of a recording that left [parts], then waits for its end. */
    private fun restartRecording(vararg parts: String, ffmpeg: (List<String>) -> Unit): DownloadJob {
        val outputDir = File(context.cacheDir, "ytdlp").apply { mkdirs() }
        parts.forEach { File(outputDir, it).writeText("x") }
        JobStore.save(context, listOf(DownloadJob("r", "https://youtu.be/r", "video", "best").apply {
            phase = JobPhase.DOWNLOADING
            title = "Live"
            isLive = true
        }))
        val original = MediaFiles.runFfmpeg
        MediaFiles.runFfmpeg = { _, arguments -> "".also { ffmpeg(arguments) } }
        try {
            DownloadQueue.restore(context)
            @Suppress("UNCHECKED_CAST")
            val job = (privateField("jobs").get(DownloadQueue) as List<DownloadJob>).single()
            // A cancelled one leaves the list before its run has ended.
            waitUntil { (privateField("runningIds").get(DownloadQueue) as Set<*>).isEmpty() && job.phase.isFinished }
            return job
        } finally {
            MediaFiles.runFfmpeg = original
        }
    }

    @Test
    fun `a recording that the closing of the app broke off becomes a file, without asking the site or waiting`() {
        DownloadQueue.isOnline = { false }
        DownloadQueue.isOnWifi = { false }
        WifiOnlyPreference.set(context, true)
        var inputs = emptyList<String>()

        val job = restartRecording("r.f140.mp4.part", "r.f299.mp4.part") { arguments ->
            inputs = arguments.filterIndexed { index, _ -> index > 0 && arguments[index - 1] == "-i" }.map { File(it).name }
            File(arguments.last()).writeText("recording")
        }

        assertEquals(JobPhase.DONE, job.phase)
        assertFalse(job.isFromLastRun)
        assertEquals(listOf("r.f140.mp4.part", "r.f299.mp4.part"), inputs)
        assertEquals("recording", File(job.filePath!!).readText())
        assertEquals(listOf(File(job.filePath!!).name), outputFiles())
        verify(exactly = 0) { engine.execute(any(), any(), any(), any()) }
    }

    @Test
    fun `a broken off recording that ffmpeg cannot finish is an error and goes`() {
        DownloadQueue.isOnline = { false }

        val job = restartRecording("r.mp4.part") { throw IllegalStateException("Invalid data") }

        assertEquals(JobPhase.ERROR, job.phase)
        assertEquals("errors.raw", job.error)
        assertTrue(outputFiles().isEmpty())
    }

    @Test
    fun `cancelling while a broken off recording is finished leaves nothing`() {
        val job = restartRecording("r.mp4.part") { arguments ->
            File(arguments.last()).writeText("recording")
            DownloadQueue.cancel("r")
        }

        assertEquals(JobPhase.CANCELLED, job.phase)
        assertTrue(outputFiles().isEmpty())
    }

    @Test
    fun `a failure that comes from pausing is not shown`() = runTest {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320").apply { title = "T"; uploader = "U" }
        seedJob(job)
        every { engine.execute(any(), any(), any(), any()) } answers {
            DownloadQueue.pause("id-1")
            throw RuntimeException("killed")
        }

        DownloadQueue.runJob(context, job)

        assertEquals(JobPhase.PAUSED, job.phase)
        assertNull(job.error)
        verify(exactly = 1) { engine.execute(any(), any(), any(), any()) }
    }

    @Test
    fun `output that still arrives does not undo a pause`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320").apply { phase = JobPhase.PAUSED; isPauseRequested = true }
        DownloadQueue.onOutput(job, 50f, 3L, "[Merger] x")
        DownloadQueue.advance(job, JobPhase.DOWNLOADING)
        assertEquals(JobPhase.PAUSED to null, job.phase to job.progress)
    }

    @Test
    fun `onOutput notes that the source could not go on`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")
        DownloadQueue.onOutput(job, 0f, 0L, "[download] Destination: x")
        assertFalse(job.hasStartedOver)
        DownloadQueue.onOutput(job, 0f, 0L, "[download] Unable to resume")
        assertTrue(job.hasStartedOver)
    }

    // --- only over Wi-Fi ---

    @Test
    fun `downloads stop without Wi-Fi, keep what they have and go on once it is back`() {
        val downloads = SlowDownloads()
        var isOnWifi = true
        DownloadQueue.isOnWifi = { isOnWifi }
        DownloadQueue.setWifiOnly(context, true)
        val ids = listOf("a", "b", "c").map(::enqueueKnown)
        repeat(2) { downloads.nextStarted() }
        val part = File(File(context.cacheDir, "ytdlp"), "${ids[0]}.webm.part").apply { writeText("x") }

        isOnWifi = false
        DownloadQueue.startWaiting(context)
        waitUntil { (privateField("runningIds").get(DownloadQueue) as Set<*>).isEmpty() }
        assertEquals(setOf("waiting_for_wifi"), phasesById().values.toSet())
        assertEquals(ids, DownloadQueue.waitingForWifi().map { it.id })
        assertFalse(DownloadQueue.hasPendingWork())
        assertNull(DownloadQueue.activeJob())
        assertTrue(part.exists())
        assertTrue(downloads.started.isEmpty())

        isOnWifi = true
        DownloadQueue.startWaiting(context)
        assertEquals(ids.take(2).toSet(), setOf(downloads.nextStarted(), downloads.nextStarted()))
        DownloadQueue.cancelAll()
    }

    @Test
    fun `a single download may use mobile data, the others start once the setting is off`() {
        val downloads = SlowDownloads()
        DownloadQueue.isOnWifi = { false }
        DownloadQueue.setWifiOnly(context, true)
        val ids = listOf("a", "b").map(::enqueueKnown)
        assertEquals(setOf("waiting_for_wifi"), phasesById().values.toSet())

        DownloadQueue.allowMobileData(context, "unknown")
        DownloadQueue.allowMobileData(context, ids[1])
        assertEquals(ids[1], downloads.nextStarted())
        assertEquals("waiting_for_wifi", phasesById()[ids[0]])

        DownloadQueue.setWifiOnly(context, false)
        assertEquals(ids[0], downloads.nextStarted())
        DownloadQueue.cancelAll()
    }

    @Test
    fun `a download that waits for Wi-Fi can be paused and waits again after resuming`() {
        DownloadQueue.isOnWifi = { false }
        DownloadQueue.setWifiOnly(context, true)
        val id = enqueueKnown("a")
        DownloadQueue.pause(id)
        assertEquals("paused", phasesById()[id])
        DownloadQueue.resume(context, id)
        assertEquals("waiting_for_wifi", phasesById()[id])
        DownloadQueue.cancelAll()
    }

    @Test
    fun `what was waiting for Wi-Fi goes on after a restart`() {
        val downloads = SlowDownloads()
        JobStore.save(context, listOf(DownloadJob("w", "https://youtu.be/w", "audio", "320").apply {
            phase = JobPhase.WAITING_FOR_WIFI
            title = "T"
            uploader = "U"
        }))
        DownloadQueue.restore(context)
        assertEquals("w", downloads.nextStarted())
        DownloadQueue.cancelAll()
    }

    // --- cleaning up ---

    @Test
    fun `finished downloads are only removed once the user wants that and they are old enough`() {
        val outputDir = File(context.cacheDir, "ytdlp").apply { mkdirs() }
        val day = TimeUnit.DAYS.toMillis(1)
        fun finished(id: String, age: Long) = DownloadJob(id, "https://youtu.be/$id", "audio", "320").apply {
            phase = JobPhase.DONE
            filePath = File(outputDir, "$id.mp3").apply { writeText("x") }.path
            finishedAt = System.currentTimeMillis() - age
        }
        val old = finished("old", 8 * day)
        listOf(old, finished("new", 6 * day)).forEach(::seedJob)
        seedJob(DownloadJob("failed", "https://youtu.be/f", "audio", "320").apply { phase = JobPhase.ERROR; updatedAt = 0 })
        seedJob(DownloadJob("paused", "https://youtu.be/p", "audio", "320").apply { phase = JobPhase.PAUSED; updatedAt = 0 })

        DownloadQueue.restore(context)
        assertEquals(4, jobIds().size)
        CleanUpPreference.set(context, 7)
        assertEquals(4, jobIds().size)
        val id = enqueueKnown("a")
        assertEquals(listOf("new", "paused", id), jobIds())
        assertFalse(File(old.filePath!!).exists())
        DownloadQueue.cancelAll()
    }

    // --- waiting for the connection ---

    @Test
    fun `a download without a connection waits and uses up no try`() = runTest {
        val answers = ArrayDeque(listOf(false, false, true))
        val phases = mutableListOf<JobPhase>()
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320").apply { title = "T"; uploader = "U" }
        DownloadQueue.isOnline = { answers.removeFirst().also { phases.add(job.phase) } }
        var tries = 0
        every { engine.execute(any(), any(), any(), any()) } answers {
            if (tries++ == 0) throw RuntimeException("offline")
            File(firstArg<YoutubeDLRequest>().getOption("-o")!!.replace("%(ext)s", "mp3")).writeText("audio")
            response("")
        }

        DownloadQueue.runJob(context, job)

        assertEquals(JobPhase.DONE, job.phase)
        assertEquals(listOf(JobPhase.DOWNLOADING, JobPhase.WAITING, JobPhase.WAITING), phases)
        assertFalse(DebugLog.snapshot().contains("attempt 2"))
    }

    @Test
    fun `waiting for the connection ends with a pause`() = runTest {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320").apply { title = "T"; uploader = "U" }
        seedJob(job)
        every { engine.execute(any(), any(), any(), any()) } throws RuntimeException("offline")
        DownloadQueue.isOnline = {
            if (job.phase == JobPhase.WAITING) DownloadQueue.pause("id-1")
            false
        }

        DownloadQueue.runJob(context, job)

        assertEquals(JobPhase.PAUSED, job.phase)
    }

    @Test
    fun `the next try does not start once the download is cancelled`() = runTest {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320").apply { title = "T"; uploader = "U" }
        every { engine.execute(any(), any(), any(), any()) } throws RuntimeException("HTTP Error 403")
        DownloadQueue.isOnline = {
            job.phase = JobPhase.CANCELLED
            true
        }
        DownloadQueue.runJob(context, job)
        verify(exactly = 1) { engine.execute(any(), any(), any(), any()) }
    }

    @Test
    fun `getVideoInfo names a missing connection`() = runTest {
        every { engine.execute(any(), any(), any(), null) } throws RuntimeException("resolve failed")
        assertEquals("resolve failed", runCatching { DownloadQueue.getVideoInfo(context, "https://youtu.be/x", "r") }.exceptionOrNull()?.message)
        DownloadQueue.isOnline = { false }
        assertEquals("errors.noConnection", runCatching { DownloadQueue.getVideoInfo(context, "https://youtu.be/x", "r") }.exceptionOrNull()?.message)
    }

    /** Asks canReach about [url] while only [reachable] answer, and returns who was asked. */
    private fun askedFor(url: String, vararg reachable: String, expected: Boolean): List<String> {
        val original = connects
        val asked = mutableListOf<String>()
        connects = { host, port -> "$host:$port".also(asked::add) in reachable }
        try {
            assertEquals(expected, canReach(url))
        } finally {
            connects = original
        }
        return asked
    }

    @Test
    fun `canReach asks the port of the link, or the one of its scheme`() {
        assertEquals(listOf("a.example:443"), askedFor("https://a.example/x", "a.example:443", expected = true))
        assertEquals(listOf("a.example:80"), askedFor("HTTP://a.example/x", "a.example:80", expected = true))
        assertEquals(listOf("a.example:8080"), askedFor("http://a.example:8080/x", "a.example:8080", expected = true))
    }

    @Test
    fun `canReach is only false when the phone is offline`() {
        assertEquals(listOf("a.example:443", "github.com:443"), askedFor("https://a.example/x", "github.com:443", expected = true))
        assertEquals(listOf("a.example:443", "github.com:443"), askedFor("https://a.example/x", expected = false))
        assertEquals(listOf("github.com:443"), askedFor("no link at all", expected = false))
    }

    @Test
    fun `a port that nothing listens on does not connect`() {
        val port = java.net.ServerSocket(0).use { server ->
            assertTrue(connects("127.0.0.1", server.localPort))
            server.localPort
        }
        assertFalse(connects("127.0.0.1", port))
    }

    @Test
    fun `no change gets lost when several downloads report at once`() {
        val reports = List(8) { Thread { repeat(20_000) { DownloadQueue.touch() } } }
        reports.forEach(Thread::start)
        reports.forEach(Thread::join)

        assertEquals(160_000L, DownloadQueue.revision.value)
    }

    // --- restore() ---

    @Test
    fun `restore brings the stored list back once and deletes files of nobody`() {
        val outputDir = File(context.cacheDir, "ytdlp").apply { mkdirs() }
        val kept = File(outputDir, "kept.mp3").apply { writeText("x") }
        val orphan = File(outputDir, "orphan.part").apply { writeText("x") }
        val ytdlpCache = File(outputDir, "yt-dlp-cache").apply { mkdirs() }
        JobStore.save(context, listOf(DownloadJob("old", "https://youtu.be/x", "audio", "320").apply {
            phase = JobPhase.DONE
            filePath = kept.absolutePath
        }))

        DownloadQueue.restore(context)
        DownloadQueue.restore(context)

        assertEquals(listOf("old"), jobIds())
        assertTrue(kept.exists())
        assertFalse(orphan.exists())
        assertTrue(ytdlpCache.exists())
    }

    @Test
    fun `restore works before anything was ever downloaded`() {
        File(context.cacheDir, "ytdlp").deleteRecursively()
        DownloadQueue.restore(context)
        assertTrue(jobIds().isEmpty())
    }

    @Test
    fun `every change of the list is stored`() {
        DownloadQueue.restore(context)
        seedJob(DownloadJob("a", "https://youtu.be/a", "audio", "320").apply { phase = JobPhase.ERROR })
        seedJob(DownloadJob("b", "https://youtu.be/b", "audio", "320").apply { phase = JobPhase.ERROR })
        seedJob(DownloadJob("c", "https://youtu.be/c", "audio", "320"))
        fun stored() = JobStore.load(context).map { it.id }

        DownloadQueue.removeIfFinished("a")
        assertEquals(listOf("b", "c"), stored())
        DownloadQueue.cancel("c")
        assertEquals(listOf("b"), stored())
        DownloadQueue.removeIfFinished("b")
        assertTrue(stored().isEmpty())
    }

    // --- saving without a tap ---

    private suspend fun runFinishedJob(): DownloadJob {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("""{"title":"Song"}""")
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } answers {
            File(firstArg<YoutubeDLRequest>().getOption("-o")!!.replace("%(ext)s", "mp3")).writeText("audio-bytes")
            response("")
        }
        DownloadQueue.runJob(context, job)
        return job
    }

    @Test
    fun `a finished file is only saved when the user wants that`() = runTest {
        mockkObject(MediaStoreSaver)
        try {
            every { MediaStoreSaver.saveToDownloads(any(), any(), any(), any(), any(), any()) } returns "content://saved"

            assertNull(runFinishedJob().savedTo)

            AutoSavePreference.set(context, true)
            val job = runFinishedJob()

            assertEquals(mapOf("folder" to null, "uri" to "content://saved"), job.savedTo)
            verify(exactly = 1) { MediaStoreSaver.saveToDownloads(any(), job.filePath!!, File(job.filePath!!).name, "audio/mpeg", null, any()) }
        } finally {
            unmockkObject(MediaStoreSaver)
        }
    }

    /** Runs a download that is to be split, with [noted] as what yt-dlp says about its chapters. */
    private suspend fun runSplit(noted: String, whileCopying: (List<String>) -> Unit = {}): DownloadJob {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320", options = DownloadOptions(splitChapters = true)).apply { title = "Mix"; uploader = "Band" }
        seedJob(job)
        every { engine.execute(any(), any(), any(), any()) } answers {
            val output = firstArg<YoutubeDLRequest>().getOption("-o")!!
            File(output.replace("%(ext)s", "mp3")).writeText("whole")
            File(output.replace("%(ext)s", "chapters.json")).writeText(noted)
            response("")
        }
        val ffmpeg = MediaFiles.runFfmpeg
        MediaFiles.runFfmpeg = { _, arguments ->
            File(arguments.last()).writeText(arguments.first { it.startsWith("title=") })
            whileCopying(arguments)
            ""
        }
        try {
            DownloadQueue.runJob(context, job)
        } finally {
            MediaFiles.runFfmpeg = ffmpeg
        }
        return job
    }

    /** Runs an audio download with [options], and [ffmpeg] in place of the real one. */
    private suspend fun runWith(options: DownloadOptions, format: String = "audio", ffmpeg: () -> String = { "" }): DownloadJob {
        val job = DownloadJob("id-1", "https://youtu.be/x", format, "320", options = options).apply { title = "Song (0:10–0:20)"; duration = 10.0 }
        seedJob(job)
        every { engine.execute(any(), any(), any(), any()) } answers {
            File(firstArg<YoutubeDLRequest>().getOption("-o")!!.replace("%(ext)s", if (format == "audio") "mp3" else "mp4")).writeText("whole")
            response("")
        }
        every { engine.execute(any(), any(), any(), null) } returns response("""{"title":"Song","duration":99}""")
        val original = MediaFiles.runFfmpeg
        MediaFiles.runFfmpeg = { _, arguments ->
            if (arguments.last().endsWith(".gif")) File(arguments.last()).writeText("gif")
            ffmpeg()
        }
        try {
            DownloadQueue.runJob(context, job)
        } finally {
            MediaFiles.runFfmpeg = original
        }
        return job
    }

    @Test
    fun `evens out the loudness of audio, and keeps the file if that fails`() = runTest {
        var runs = 0
        val options = DownloadOptions(evenLoudness = true)
        assertEquals(JobPhase.DONE, runWith(options) { runs++; "" }.phase)
        assertEquals(JobPhase.DONE, runWith(options) { runs++; throw IllegalStateException("no filter") }.phase)
        assertEquals(JobPhase.DONE, runWith(options, "video") { runs++; "" }.phase)
        assertEquals(2, runs)
    }

    @Test
    fun `a GIF takes the place of its video`() = runTest {
        File(context.cacheDir, "ytdlp").deleteRecursively()
        val options = DownloadOptions(clip = ClipRange(0.0, 5.0), asGif = true)
        val job = runWith(options, "video")
        assertEquals(listOf(JobPhase.DONE, "gif", "gif"), listOf(job.phase, job.ext, File(job.filePath!!).extension))
        assertEquals(1, splitFiles().size)
        File(job.filePath!!).delete()

        assertEquals(JobPhase.ERROR, runWith(options, "video") { throw IllegalStateException("disk full") }.phase)
        assertEquals(JobPhase.CANCELLED, runWith(options, "video") { DownloadQueue.cancel("id-1"); "" }.phase)
        assertEquals(emptyList<String>(), splitFiles())
    }

    private fun answerWithSubtitles(text: String?) {
        every { engine.execute(any(), any(), any(), null) } answers {
            text?.let { File(firstArg<YoutubeDLRequest>().getOption("-o")!!.replace("%(ext)s", "de.srt")).writeText(it) }
            response("")
        }
    }

    @Test
    fun `saves subtitles on their own and leaves nothing behind`() = runTest {
        mockkObject(MediaStoreSaver)
        try {
            every { MediaStoreSaver.saveToDownloads(any(), any(), any(), any(), any(), any()) } returns "content://saved"
            answerWithSubtitles("1")
            assertEquals("content://saved", DownloadQueue.saveSubtitles(context, "https://youtu.be/x", "de", "Song"))
            verify(exactly = 1) { MediaStoreSaver.saveToDownloads(any(), any(), "Song.de.srt", "application/x-subrip", any(), any()) }
            answerWithSubtitles(null)
            assertEquals("errors.subtitlesFailed", runCatching { DownloadQueue.saveSubtitles(context, "https://youtu.be/x", "de", "Song") }.exceptionOrNull()?.message)
            assertEquals("errors.invalidUrl", runCatching { DownloadQueue.saveSubtitles(context, "http://localhost/x", "de", "Song") }.exceptionOrNull()?.message)
            assertEquals(emptyList<String>(), context.cacheDir.list()!!.filter { it.startsWith("subtitles-") })
        } finally {
            unmockkObject(MediaStoreSaver)
        }
    }

    @Test
    fun `a part keeps its own name and length`() = runTest {
        val job = runWith(DownloadOptions(clip = ClipRange(10.0, 20.0)))
        assertEquals("Song (0:10–0:20)" to 10.0, job.title to job.duration)
    }

    private val twoChapters = """[{"title":"One","start_time":0,"end_time":10},{"title":"Two","start_time":10,"end_time":20.5}]"""
    private fun splitFiles() = File(context.cacheDir, "ytdlp").listFiles().orEmpty().map { it.name }.sorted()

    @Test
    fun `a split download is replaced by its tracks, which are saved like any other`() = runTest {
        File(context.cacheDir, "ytdlp").deleteRecursively()
        mockkObject(MediaStoreSaver)
        try {
            every { MediaStoreSaver.saveToDownloads(any(), any(), any(), any(), any(), any()) } returns "content://saved"
            AutoSavePreference.set(context, true)
            seedJob(DownloadJob("before", "https://youtu.be/y", "audio", "320"))
            runSplit(twoChapters)

            val (before, one, two) = (DownloadQueue.snapshot()["jobs"] as List<*>).map { it as Map<*, *> }
            assertEquals("before", before["id"])
            assertEquals(listOf("One", "Two"), listOf(one["title"], two["title"]))
            assertEquals(listOf("done", "id-1", "Mix", 10.5, "mp3"), listOf("phase", "groupId", "groupTitle", "duration", "ext").map { two[it] })
            assertEquals(mapOf("folder" to null, "uri" to "content://saved"), two["savedTo"])
            assertEquals(listOf("1 - One.mp3", "2 - Two.mp3"), splitFiles())
        } finally {
            unmockkObject(MediaStoreSaver)
        }
    }

    @Test
    fun `a download with fewer than two chapters stays one file`() = runTest {
        File(context.cacheDir, "ytdlp").deleteRecursively()
        assertEquals(JobPhase.DONE, runSplit("NA").phase)
        assertEquals(listOf("id-1"), jobIds())
        assertEquals(listOf("Mix.mp3"), splitFiles())
    }

    @Test
    fun `cancelling or failing while splitting leaves no files behind`() = runTest {
        File(context.cacheDir, "ytdlp").deleteRecursively()
        assertEquals(JobPhase.CANCELLED, runSplit(twoChapters) { DownloadQueue.cancel("id-1") }.phase)
        assertEquals(emptyList<String>(), splitFiles())
        assertEquals(JobPhase.CANCELLED, runSplit(twoChapters) { if ("title=Two" in it) DownloadQueue.cancel("id-1") }.phase)
        assertEquals(emptyList<String>(), splitFiles())

        val failed = runSplit(twoChapters) { if ("title=Two" in it) throw IllegalStateException("disk full") }
        assertEquals(JobPhase.ERROR, failed.phase)
        assertEquals(emptyList<String>(), splitFiles())
    }

    @Test
    fun `cancelling while the file is saved leaves nothing behind and announces nothing`() = runTest {
        mockkObject(MediaStoreSaver)
        val visibility = DownloadQueue.isAppInForeground
        var wasAnnounced = false
        DownloadQueue.isAppInForeground = { wasAnnounced = true; true }
        try {
            AutoSavePreference.set(context, true)
            val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320").apply { title = "Song"; uploader = "Band" }
            seedJob(job)
            every { engine.execute(any(), any(), any(), any()) } answers {
                File(firstArg<YoutubeDLRequest>().getOption("-o")!!.replace("%(ext)s", "mp3")).writeText("audio-bytes")
                response("")
            }
            var isStopped = false
            every { MediaStoreSaver.saveToDownloads(any(), any(), any(), any(), any(), any()) } answers {
                DownloadQueue.cancel("id-1")
                isStopped = lastArg<() -> Boolean>()()
                throw CancellationException("saving stopped")
            }

            DownloadQueue.runJob(context, job)

            assertTrue(isStopped)
            assertEquals(JobPhase.CANCELLED, job.phase)
            assertFalse(File(job.filePath!!).exists())
            assertFalse(wasAnnounced)
        } finally {
            DownloadQueue.isAppInForeground = visibility
            unmockkObject(MediaStoreSaver)
        }
    }

    @Test
    fun `saving names the picked folder`() = runTest {
        mockkObject(MediaStoreSaver)
        mockkStatic(DocumentFile::class)
        try {
            every { MediaStoreSaver.saveToDownloads(any(), any(), any(), any(), any(), any()) } returns "content://saved"
            every { DocumentFile.fromTreeUri(any(), any()) } returns mockk { every { name } returns "Musik" }
            AutoSavePreference.set(context, true)
            DownloadsFolderPreference.set(context, "content://tree/musik")

            assertEquals(mapOf("folder" to "Musik", "uri" to "content://saved"), runFinishedJob().savedTo)
        } finally {
            DownloadsFolderPreference.set(context, null)
            unmockkStatic(DocumentFile::class)
            unmockkObject(MediaStoreSaver)
        }
    }

    @Test
    fun `a file that cannot be saved stays available and says why`() = runTest {
        mockkObject(MediaStoreSaver)
        try {
            AutoSavePreference.set(context, true)
            every { MediaStoreSaver.saveToDownloads(any(), any(), any(), any(), any(), any()) } throws
                IllegalStateException("errors.saveFolderUnavailable") andThenThrows java.io.IOException("disk full")

            val known = runFinishedJob()
            val other = runFinishedJob()

            assertEquals(JobPhase.DONE, known.phase)
            assertTrue(File(known.filePath!!).exists())
            assertEquals("errors.saveFolderUnavailable" to null, known.saveError to known.saveErrorParams)
            assertEquals("errors.raw" to mapOf("raw" to "disk full"), other.saveError to other.saveErrorParams)
            assertNull(other.savedTo)
        } finally {
            unmockkObject(MediaStoreSaver)
        }
    }

    @Test
    fun `saving on a tap uses the chosen name, and is remembered like any other`() = runTest {
        mockkObject(MediaStoreSaver)
        try {
            every { MediaStoreSaver.saveToDownloads(any(), any(), any(), any(), any(), any()) } returns "content://saved" andThenThrows
                IllegalStateException("errors.saveFolderUnavailable")
            val job = runFinishedJob().also { seedJob(it) }

            DownloadQueue.save(context, job.id, "My name.mp3")

            verify { MediaStoreSaver.saveToDownloads(any(), job.filePath!!, "My name.mp3", "audio/mpeg", null, any()) }
            assertEquals("content://saved", job.savedTo!!["uri"])
            assertEquals("errors.saveFolderUnavailable", assertThrows(IllegalStateException::class.java) { DownloadQueue.save(context, job.id, null) }.message)
            assertEquals("errors.saveFolderUnavailable", job.saveError)
            assertEquals("errors.fileGone", assertThrows(IllegalStateException::class.java) { DownloadQueue.save(context, "unknown", null) }.message)
        } finally {
            unmockkObject(MediaStoreSaver)
        }
    }

    @Test
    fun `more downloads start as soon as more are allowed, and none with fewer until the running ones have ended`() {
        val downloads = SlowDownloads()
        val ids = listOf("a", "b", "c", "d").map(::enqueueKnown)
        assertEquals(ids.take(2).toSet(), setOf(downloads.nextStarted(), downloads.nextStarted()))

        DownloadQueue.setParallel(context, 3)
        assertEquals(ids[2], downloads.nextStarted())

        DownloadQueue.setParallel(context, 1)
        ids.take(2).forEach { downloads.finish(it); awaitEnqueuedJob(it) }
        assertEquals("queued", phasesById()[ids[3]])
        downloads.finish(ids[2])
        assertEquals(ids[3], downloads.nextStarted())
        downloads.finish(ids[3])
        awaitEnqueuedJob(ids[3])
    }

    // --- hasPendingWork() / activeJob() / queuedCount() ---

    @Test
    fun `hasPendingWork is true while setup is PREPARING, even with no jobs`() {
        privateField("setupPhase").set(DownloadQueue, SetupPhase.PREPARING)
        assertTrue(DownloadQueue.hasPendingWork())
    }

    @Test
    fun `hasPendingWork is true while setup is UPDATING, even with no jobs`() {
        privateField("setupPhase").set(DownloadQueue, SetupPhase.UPDATING)
        assertTrue(DownloadQueue.hasPendingWork())
    }

    @Test
    fun `hasPendingWork is true when a job is still active, even with setup READY`() {
        privateField("setupPhase").set(DownloadQueue, SetupPhase.READY)
        seedJob(DownloadJob("id-1", "https://youtu.be/x", "audio", "320"))
        assertTrue(DownloadQueue.hasPendingWork())
    }

    @Test
    fun `hasPendingWork is false when setup is READY and no job is active`() {
        privateField("setupPhase").set(DownloadQueue, SetupPhase.READY)
        seedJob(DownloadJob("id-1", "https://youtu.be/x", "audio", "320").apply { phase = JobPhase.DONE })
        assertFalse(DownloadQueue.hasPendingWork())
    }

    @Test
    fun `activeJob skips queued jobs and finished jobs, returning the first job actually running`() {
        seedJob(DownloadJob("queued", "https://youtu.be/a", "audio", "320"))
        seedJob(DownloadJob("done", "https://youtu.be/b", "audio", "320").apply { phase = JobPhase.DONE })
        val running = DownloadJob("running", "https://youtu.be/c", "audio", "320").apply { phase = JobPhase.DOWNLOADING }
        seedJob(running)

        assertEquals(running, DownloadQueue.activeJob())
    }

    @Test
    fun `activeJob is null when every job is queued or finished`() {
        seedJob(DownloadJob("queued", "https://youtu.be/a", "audio", "320"))
        seedJob(DownloadJob("done", "https://youtu.be/b", "audio", "320").apply { phase = JobPhase.DONE })

        assertNull(DownloadQueue.activeJob())
    }

    // --- prepare() ---

    @Test
    fun `prepare unpacks the tools before the engine starts, then reaches READY with the fetched version`() = runTest {
        every { engine.version(any()) } returns "2024.1.1"

        DownloadQueue.prepare(context)

        verifyOrder {
            tools.install(any())
            engine.init(any())
        }
        assertEquals(SetupPhase.READY, DownloadQueue.setupPhase)
        assertEquals("2024.1.1", DownloadQueue.ytdlpVersion)
        assertEquals("setup.ready", DownloadQueue.setupMessage)
        assertEquals(mapOf("version" to "2024.1.1"), DownloadQueue.setupMessageParams)
    }

    @Test
    fun `prepare is a no-op once already READY`() = runTest {
        every { engine.version(any()) } returns "1.0"
        DownloadQueue.prepare(context)

        DownloadQueue.prepare(context)

        verify(exactly = 1) { engine.init(any()) }
    }

    @Test
    fun `prepare keeps the bundled version and still reaches READY when the update check fails`() = runTest {
        every { engine.version(any()) } returns "bundled-1.0"
        every { engine.updateYoutubeDL(any(), any()) } throws RuntimeException("offline")

        DownloadQueue.prepare(context)

        assertEquals(SetupPhase.READY, DownloadQueue.setupPhase)
        assertEquals("bundled-1.0", DownloadQueue.ytdlpVersion)
        verify { tools.restoreYtdlp(any()) }
    }

    @Test
    fun `engineStatus tells when an update worked, and why the last one did not`() = runTest {
        every { engine.version(any()) } returns "2026.12.12"
        every { engine.updateYoutubeDL(any(), any()) } returns Unit
        val before = System.currentTimeMillis()
        val updated = DownloadQueue.updateEngine(context)
        assertEquals("2026.12.12", updated["version"])
        assertTrue(updated["updatedAt"] as Double >= before.toDouble())
        assertNull(updated["error"])

        every { engine.updateYoutubeDL(any(), any()) } throws RuntimeException("offline")
        val failed = DownloadQueue.updateEngine(context)
        assertEquals(updated["updatedAt"], failed["updatedAt"])
        assertEquals("errors.engineUpdateFailed" to mapOf("raw" to "offline"), failed["error"] to failed["errorParams"])
        verify { tools.restoreYtdlp(any()) }
    }

    @Test
    fun `updateEngine leaves yt-dlp alone while a download uses it`() = runTest {
        DownloadQueue.prepare(context)
        val runningIds = DownloadQueue::class.java.getDeclaredField("runningIds").apply { isAccessible = true }
        @Suppress("UNCHECKED_CAST")
        val ids = runningIds.get(DownloadQueue) as MutableSet<String>
        ids.add("busy")
        try {
            val error = runCatching { DownloadQueue.updateEngine(context) }.exceptionOrNull()
            assertEquals("errors.engineBusy", error?.message)
            verify(exactly = 1) { engine.updateYoutubeDL(any(), any()) }
        } finally {
            ids.remove("busy")
        }
    }

    @Test
    fun `prepare falls back to a placeholder in the READY message when the version is unknown`() = runTest {
        every { engine.version(any()) } returns null

        DownloadQueue.prepare(context)

        assertEquals(SetupPhase.READY, DownloadQueue.setupPhase)
        assertEquals("setup.ready", DownloadQueue.setupMessage)
        assertEquals(mapOf("version" to "?"), DownloadQueue.setupMessageParams)
    }

    @Test
    fun `prepare sets FAILED and rethrows when init fails`() = runTest {
        every { engine.init(any()) } throws IllegalStateException("no native binary")

        val error = runCatching { DownloadQueue.prepare(context) }.exceptionOrNull()

        assertEquals("no native binary", error?.message)
        assertEquals(SetupPhase.FAILED, DownloadQueue.setupPhase)
        assertEquals("errors.raw", DownloadQueue.setupMessage)
        assertEquals(mapOf("raw" to "no native binary"), DownloadQueue.setupMessageParams)
    }

    // --- enqueue() ---

    @Test
    fun `enqueue synchronously records a queued job with the given fields`() {
        // The download itself starts on another thread and would otherwise often be further already.
        val mayStart = CountDownLatch(1)
        every { engine.init(any()) } answers { mayStart.await() }
        val id = DownloadQueue.enqueue(context, "https://youtu.be/x", "audio", "320", "g1", "My Playlist")

        val job = (DownloadQueue.snapshot()["jobs"] as List<*>).single() as Map<*, *>
        assertEquals(id, job["id"])
        assertEquals("https://youtu.be/x", job["url"])
        assertEquals("audio", job["format"])
        assertEquals("320", job["quality"])
        assertEquals("g1", job["groupId"])
        assertEquals("My Playlist", job["groupTitle"])
        assertEquals("queued", job["phase"])
        mayStart.countDown()
        awaitEnqueuedJob(id)
    }

    @Test
    fun `enqueue defaults groupId and groupTitle to null`() {
        val id = DownloadQueue.enqueue(context, "https://youtu.be/x", "audio", "320")

        val job = (DownloadQueue.snapshot()["jobs"] as List<*>).single() as Map<*, *>
        assertNull(job["groupId"])
        assertNull(job["groupTitle"])
        awaitEnqueuedJob(id)
    }

    // --- getPlaylistInfo() ---
    // Detailed entry-parsing/paging behavior is generic and covered by
    // platforms/PlaylistCapableBasePlatformTest.kt; these only check DownloadQueue's own
    // orchestration (URL/capability rejection, and that it actually wires prepare() + the platform).

    @Test
    fun `getPlaylistInfo rejects an unsupported url without touching the engine`() = runTest {
        val error = runCatching { DownloadQueue.getPlaylistInfo(context, "http://localhost/x") }.exceptionOrNull()

        assertTrue(error is IllegalArgumentException)
        assertEquals("errors.invalidUrl", error?.message)
        verify(exactly = 0) { engine.execute(any(), any(), any(), any()) }
    }

    @Test
    fun `search lists what the chosen site finds`() = runTest {
        val request = slot<YoutubeDLRequest>()
        every { engine.execute(capture(request), any(), any(), null) } returns
            YoutubeDLResponse(emptyList(), 0, 0L, """{"id":"a","title":"Song","uploader":"U"}""", "")

        val entries = DownloadQueue.search(context, "soundcloud", "a song") as List<*>
        assertEquals("U", (entries.single() as Map<*, *>)["uploader"])
        assertEquals("scsearch20:a song", request.captured.buildCommand().last())

        DownloadQueue.search(context, "youtube", "a song")
        assertEquals("ytsearch20:a song", request.captured.buildCommand().last())
    }

    @Test
    fun `getPlaylistInfo rejects a platform that doesn't support playlists`() = runTest {
        val error = runCatching { DownloadQueue.getPlaylistInfo(context, "https://www.tiktok.com/@u/video/1") }.exceptionOrNull()

        assertTrue(error is IllegalArgumentException)
        assertEquals("errors.playlistNotSupported", error?.message)
        verify(exactly = 0) { engine.execute(any(), any(), any(), any()) }
    }

    @Test
    fun `getPlaylistInfo prepares the engine and returns the playlist-capable platform's result`() = runTest {
        every { engine.version(any()) } returns "2024.1.1"
        every { engine.execute(any(), any(), any(), null) } returns response("""{"id":"a","title":"Video A"}""")

        val result = DownloadQueue.getPlaylistInfo(context, "https://youtu.be/x")

        verify { engine.init(any()) }
        assertEquals(1, (result["entries"] as List<*>).size)
    }

    @Test
    fun `getPlaylistInfo passes a stored cookies file into the request`() = runTest {
        every { engine.version(any()) } returns "2024.1.1"
        every { engine.execute(any(), any(), any(), null) } returns response("")
        CookiesStore.save(context, "# Netscape HTTP Cookie File\n")

        try {
            DownloadQueue.getPlaylistInfo(context, "https://youtu.be/x")
            verify { engine.execute(match { it.getOption("--cookies") == CookiesStore.path(context) }, any(), any(), null) }
        } finally {
            CookiesStore.clear(context)
        }
    }

    // --- cancel() ---

    @Test
    fun `cancel is a no-op for an unknown id`() {
        DownloadQueue.cancel("does-not-exist")
        assertTrue((DownloadQueue.snapshot()["jobs"] as List<*>).isEmpty())
    }

    @Test
    fun `cancel is a no-op for an already finished job`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320").apply { phase = JobPhase.DONE }
        seedJob(job)

        DownloadQueue.cancel("id-1")

        assertEquals(1, (DownloadQueue.snapshot()["jobs"] as List<*>).size)
    }

    @Test
    fun `cancel marks an active job cancelled, removes it and cancels its coroutine`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")
        val coroutineJob = Job()
        seedJob(job, coroutineJob)
        markRunning("id-1")

        DownloadQueue.cancel("id-1")

        assertEquals(JobPhase.CANCELLED, job.phase)
        assertNotNull(job.finishedAt)
        assertTrue((DownloadQueue.snapshot()["jobs"] as List<*>).isEmpty())
        assertTrue(coroutineJob.isCancelled)
        verify(timeout = 1000) { engine.destroyProcessById("id-1") }
    }

    @Test
    fun `cancel does not propagate a failure from destroyProcessById`() {
        every { engine.destroyProcessById("id-1") } throws RuntimeException("no such process")
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")
        seedJob(job)
        markRunning("id-1")

        DownloadQueue.cancel("id-1")

        verify(timeout = 1000) { engine.destroyProcessById("id-1") }
        assertEquals(JobPhase.CANCELLED, job.phase)
    }

    // --- cancelAll() ---

    @Test
    fun `cancelAll cancels only the non-finished jobs`() {
        val active1 = DownloadJob("a", "https://youtu.be/a", "audio", "320")
        val active2 = DownloadJob("b", "https://youtu.be/b", "audio", "320")
        val finished = DownloadJob("c", "https://youtu.be/c", "audio", "320").apply { phase = JobPhase.DONE }
        seedJob(active1)
        seedJob(active2)
        seedJob(finished)

        DownloadQueue.cancelAll()

        val remaining = (DownloadQueue.snapshot()["jobs"] as List<*>).map { (it as Map<*, *>)["id"] }
        assertEquals(listOf("c"), remaining)
    }

    // --- cancelling and parallel downloads ---

    @Test
    fun `cancelling stops only the processes of running downloads, and the next one takes the slot`() {
        val downloads = SlowDownloads()
        val ids = listOf("a", "b", "c", "d").map(::enqueueKnown)
        assertEquals(ids.take(2).toSet(), setOf(downloads.nextStarted(), downloads.nextStarted()))

        DownloadQueue.cancel(ids[3])
        DownloadQueue.cancel(ids[0])
        assertEquals(ids[2], downloads.nextStarted())
        verify(timeout = 1000) { engine.destroyProcessById(ids[0]) }
        verify(exactly = 0) { engine.destroyProcessById(ids[3]) }

        downloads.finish(ids[1])
        downloads.finish(ids[2])
        waitUntil { !DownloadQueue.hasPendingWork() }
        assertEquals(listOf(ids[1], ids[2]), jobIds())
    }

    @Test
    fun `a download cancelled before it took its first step gives its slot back`() {
        repeat(50) { DownloadQueue.cancel(enqueueKnown("v$it")) }

        waitUntil { (privateField("runningIds").get(DownloadQueue) as Set<*>).isEmpty() }
    }

    @Test
    fun `changes from several threads at once all end up stored`() {
        // Made by whoever comes first, as a download may be stopped before it got to the engine.
        val gates = java.util.concurrent.ConcurrentHashMap<String, CountDownLatch>()
        fun gate(id: String) = gates.computeIfAbsent(id) { CountDownLatch(1) }
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } answers {
            gate(secondArg()).await(10, TimeUnit.SECONDS)
            throw YoutubeDL.CanceledException()
        }
        every { engine.destroyProcessById(any()) } answers {
            gate(firstArg()).countDown()
            true
        }
        val ids = (1..12).map { enqueueKnown("v$it") }

        ids.mapIndexed { index, id ->
            Thread { if (index % 2 == 0) DownloadQueue.cancel(id) else DownloadQueue.pause(id) }.apply { start() }
        }.forEach { it.join(5000) }

        waitUntil { !DownloadQueue.hasPendingWork() && (privateField("runningIds").get(DownloadQueue) as Set<*>).isEmpty() }
        val kept = ids.filterIndexed { index, _ -> index % 2 == 1 }
        assertEquals(kept, jobIds())
        waitUntil { JobStore.load(context).map { it.id to it.phase } == kept.map { it to JobPhase.PAUSED } }
    }

    // --- removeIfFinished() ---

    @Test
    fun `removeIfFinished is a no-op for an unknown id`() {
        DownloadQueue.removeIfFinished("does-not-exist")
        assertTrue((DownloadQueue.snapshot()["jobs"] as List<*>).isEmpty())
    }

    @Test
    fun `removeIfFinished leaves an active (not yet finished) job untouched`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")
        seedJob(job)

        DownloadQueue.removeIfFinished("id-1")

        assertEquals(1, (DownloadQueue.snapshot()["jobs"] as List<*>).size)
    }

    @Test
    fun `removeIfFinished removes a finished job with its file and its notification`() {
        DownloadQueue.restore(context)
        val file = File(context.cacheDir, "ytdlp").apply { mkdirs() }.resolve("Song.mp3").apply { writeText("x".repeat(1024)) }
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320").apply { phase = JobPhase.DONE; filePath = file.path }
        seedJob(job)
        EndNotification(context).show(listOf(job))
        assertTrue(DownloadQueue.storage(context).getValue("usedMB") >= 1024 / (1024.0 * 1024.0))

        DownloadQueue.removeIfFinished("id-1")

        assertTrue((DownloadQueue.snapshot()["jobs"] as List<*>).isEmpty())
        assertFalse(file.exists())
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
        assertTrue(manager.activeNotifications.none { it.id == EndNotification.idOf(job) })
    }

    @Test
    fun `removing one of a playlist leaves the notification of the others`() {
        DownloadQueue.restore(context)
        val jobs = listOf("a", "b").map { DownloadJob(it, "https://youtu.be/$it", "audio", "320", "group").apply { phase = JobPhase.ERROR } }
        jobs.forEach(::seedJob)
        EndNotification(context).show(jobs)

        DownloadQueue.removeIfFinished("a")

        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
        assertTrue(manager.activeNotifications.any { it.id == EndNotification.idOf(jobs[1]) })
    }

    @Test
    fun `storage counts nothing before the first download`() {
        File(context.cacheDir, "ytdlp").deleteRecursively()
        assertEquals(0.0, DownloadQueue.storage(context).getValue("usedMB"), 0.0)
        assertTrue(DownloadQueue.storage(context).getValue("freeMB") >= 0)
    }

    // --- partial files ---

    private fun outputFiles() = File(context.cacheDir, "ytdlp").listFiles()!!.filter { it.isFile }.map { it.name }

    /** Lets the download itself leave a partial file behind and then end with [failure]. */
    private suspend fun runInterruptedJob(failure: Throwable): DownloadJob {
        File(context.cacheDir, "ytdlp").deleteRecursively()
        val job = DownloadJob("id-1", "https://www.youtube.com/watch?v=x", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("""{"title":"Song"}""")
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } answers {
            val outputDir = File(firstArg<YoutubeDLRequest>().getOption("-o")!!).parentFile!!
            File(outputDir, "id-1.webm.part").writeText("half")
            File(outputDir, "other.webm.part").writeText("half")
            throw failure
        }
        DownloadQueue.runJob(context, job)
        return job
    }

    @Test
    fun `a cancelled download leaves no partial files behind and keeps those of others`() = runTest {
        assertEquals(JobPhase.CANCELLED, runInterruptedJob(YoutubeDL.CanceledException()).phase)
        assertEquals(listOf("other.webm.part"), outputFiles())
    }

    @Test
    fun `a failed download leaves no partial files behind`() = runTest {
        assertEquals(JobPhase.ERROR, runInterruptedJob(RuntimeException("Sign in to confirm you're not a bot")).phase)
        assertEquals(listOf("other.webm.part"), outputFiles())
    }

    @Test
    fun `enqueue shows the title and picture known from the playlist until the download has its own`() {
        val id = DownloadQueue.enqueue(context, "http://localhost/x", "audio", "320", "g", "List", JobMetadata("Known", "https://i/t.jpg", null, null))
        awaitEnqueuedJob(id)

        val job = (DownloadQueue.snapshot()["jobs"] as List<*>).single() as Map<*, *>
        assertEquals("Known" to "https://i/t.jpg", job["title"] to job["thumbnail"])
    }

    @Test
    fun `a download whose title and channel are known from a preview skips the lookup`() = runTest {
        every { engine.execute(any(), any(), any(), any()) } throws RuntimeException("no download needed here")
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320").apply { title = "T"; uploader = "U" }

        DownloadQueue.runJob(context, job)

        verify(exactly = 0) { engine.execute(any(), any(), any(), null) }
    }

    @Test
    fun `a full storage is named when the setup fails`() = runTest {
        every { engine.init(any()) } throws RuntimeException("write failed: ENOSPC (No space left on device)")

        runCatching { DownloadQueue.prepare(context) }

        assertEquals(SetupPhase.FAILED to "errors.storageFull", DownloadQueue.setupPhase to DownloadQueue.setupMessage)
    }

    // --- getVideoInfo() ---

    @Test
    fun `getVideoInfo returns what the lookup found`() = runTest {
        every { engine.execute(any(), "preview-1", any(), null) } returns
            YoutubeDLResponse(emptyList(), 0, 0L, """{"title":"Song","thumbnail":"https://i/t.jpg","uploader":"Band","duration":61.5,"language":"en","chapters":[{},{}]}""" + "\nsubtitles:de, en\ncaptions:en-orig", "")

        assertEquals(
            mapOf("title" to "Song", "thumbnail" to "https://i/t.jpg", "uploader" to "Band", "duration" to 61.5, "uploadDate" to null, "formats" to null, "chapterCount" to 2, "isLive" to false,
                "subtitles" to listOf("de", "en"), "automaticCaptions" to listOf("en-orig"), "language" to "en"),
            DownloadQueue.getVideoInfo(context, "https://youtu.be/x", "preview-1")
        )
    }

    @Test
    fun `getVideoInfo reports an unknown length as zero and refuses unsupported links`() = runTest {
        every { engine.execute(any(), any(), any(), null) } returns YoutubeDLResponse(emptyList(), 0, 0L, """{"title":"Song"}""", "")

        assertEquals(0.0, DownloadQueue.getVideoInfo(context, "https://youtu.be/x", "p")["duration"])
        assertEquals(
            "errors.invalidUrl",
            runCatching { DownloadQueue.getVideoInfo(context, "http://localhost/x", "p") }.exceptionOrNull()?.message
        )
    }

    @Test
    fun `getVideoInfo fails for a video nothing is known about`() = runTest {
        every { engine.execute(any(), any(), any(), null) } returns
            YoutubeDLResponse(emptyList(), 0, 0L, """{"title":"youtube video #abc"}""", "")

        assertEquals(
            "errors.videoGone",
            runCatching { DownloadQueue.getVideoInfo(context, "https://youtu.be/abc", "p") }.exceptionOrNull()?.message
        )
    }

    @Test
    fun `cancelLookup ends the running lookup`() {
        DownloadQueue.cancelLookup("preview-1")

        verify(timeout = 2000) { engine.destroyProcessById("preview-1") }
    }

    // --- runJob() ---

    @Test
    fun `runJob returns immediately for an already-cancelled job`() = runTest {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320").apply { phase = JobPhase.CANCELLED }

        DownloadQueue.runJob(context, job)

        verify(exactly = 0) { engine.init(any()) }
    }

    @Test
    fun `runJob sets ERROR for an unsupported url without touching the engine`() = runTest {
        val job = DownloadJob("id-1", "http://localhost/x", "audio", "320")

        DownloadQueue.runJob(context, job)

        assertEquals(JobPhase.ERROR, job.phase)
        assertEquals("errors.raw", job.error)
        assertEquals(mapOf("raw" to "errors.invalidUrl"), job.errorParams)
        verify(exactly = 0) { engine.init(any()) }
    }

    @Test
    fun `runJob stops after prepare() if the job was cancelled meanwhile, without overwriting an existing finishedAt`() = runTest {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320").apply { finishedAt = 999L }
        every { engine.init(any()) } answers { job.phase = JobPhase.CANCELLED }

        DownloadQueue.runJob(context, job)

        verify(exactly = 0) { engine.execute(any(), any(), any(), any()) }
        assertEquals(999L, job.finishedAt)
    }

    @Test
    fun `runJob stops after fetchMetadata if the job was cancelled meanwhile`() = runTest {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } answers {
            job.phase = JobPhase.CANCELLED
            response("A Title")
        }

        DownloadQueue.runJob(context, job)

        verify(exactly = 0) { engine.execute(any(), any(), any(), isNull(inverse = true)) }
    }

    @Test
    fun `runJob downloads successfully end to end and marks the job DONE`() = runTest {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("""{"title":"My Video Title","thumbnail":"https://example.com/thumb.jpg"}""")
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } answers {
            val request = firstArg<YoutubeDLRequest>()
            val callback = arg<(Float, Long, String) -> Unit>(3)
            callback(50f, 12L, "[download] 50%")
            File(request.getOption("-o")!!.replace("%(ext)s", "mp3")).apply { writeText("audio-bytes") }
            response("")
        }

        DownloadQueue.runJob(context, job)

        assertEquals(JobPhase.DONE, job.phase)
        assertEquals("My Video Title", job.title)
        assertEquals("https://example.com/thumb.jpg", job.thumbnail)
        assertEquals("mp3", job.ext)
        assertEquals(100.0, job.progress)
        assertEquals(0L, job.etaSeconds)
        assertNotNull(job.filePath)
        assertTrue(File(job.filePath!!).name.startsWith("My Video Title"))
        assertNotNull(job.finishedAt)
        assertTrue(DebugLog.snapshot().contains("RESULT job=id-1: SUCCESS"))
    }

    /** Runs a download whose yt-dlp call ends with [failure], after writing the file if [isFinished]. */
    private suspend fun runFailingJob(failure: String, isFinished: Boolean): DownloadJob {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")
        DownloadQueue.isOnline = { true }
        every { engine.execute(any(), any(), any(), null) } returns response("""{"title":"Song"}""")
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } answers {
            if (isFinished) File(firstArg<YoutubeDLRequest>().getOption("-o")!!.replace("%(ext)s", "mp3")).writeText("audio-bytes")
            throw YoutubeDLException(failure)
        }
        DownloadQueue.runJob(context, job)
        return job
    }

    private val sponsorBlockFailure = "WARNING: x\nERROR: Preprocessing: Unable to communicate with SponsorBlock API: timed out"

    @Test
    fun `runJob keeps a finished file although SponsorBlock did not answer`() = runTest {
        assertEquals(JobPhase.DONE, runFailingJob(sponsorBlockFailure, isFinished = true).phase)
    }

    @Test
    fun `runJob fails if more than SponsorBlock went wrong`() = runTest {
        assertEquals(JobPhase.ERROR, runFailingJob(sponsorBlockFailure, isFinished = false).phase)
        assertEquals(JobPhase.ERROR, runFailingJob("$sponsorBlockFailure\nERROR: Postprocessing: no space", isFinished = true).phase)
        assertEquals(JobPhase.ERROR, runFailingJob("exit code 1", isFinished = true).phase)
    }

    @Test
    fun `runJob looks a missing date up only if the name needs it, and names the file after it`() = runTest {
        val answer = """{"title":"Song","uploader":"Band","upload_date":"20261224"}"""
        every { engine.execute(any(), any(), any(), null) } returns response(answer)
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } answers {
            File(firstArg<YoutubeDLRequest>().getOption("-o")!!.replace("%(ext)s", "mp4")).writeText("video-bytes")
            response("")
        }
        val run: suspend (List<String>) -> String = { parts ->
            val job = DownloadJob("id-1", "https://youtu.be/x", "video", "720", options = DownloadOptions(nameParts = parts))
            job.title = "Song"
            job.uploader = "Band"
            DownloadQueue.runJob(context, job)
            File(job.filePath!!).run { delete(); name }
        }

        assertEquals("Song.mp4", run(listOf("title")))
        verify(exactly = 0) { engine.execute(any(), any(), any(), null) }
        assertEquals("2026-12-24 - Song - 720p.mp4", run(listOf("date", "title", "quality")))
    }

    @Test
    fun `runJob passes a stored cookies file into both the metadata and the download request`() = runTest {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("My Video Title")
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } answers {
            val request = firstArg<YoutubeDLRequest>()
            File(request.getOption("-o")!!.replace("%(ext)s", "mp3")).apply { writeText("audio-bytes") }
            response("")
        }
        CookiesStore.save(context, "# Netscape HTTP Cookie File\n")

        try {
            DownloadQueue.runJob(context, job)
            val cookiesPath = CookiesStore.path(context)
            verify { engine.execute(match { it.getOption("--cookies") == cookiesPath }, any(), any(), null) }
            verify { engine.execute(match { it.getOption("--cookies") == cookiesPath }, any(), any(), isNull(inverse = true)) }
        } finally {
            CookiesStore.clear(context)
        }
    }

    @Test
    fun `runJob downloads a video job successfully, using the mp4 extension`() = runTest {
        val job = DownloadJob("id-1", "https://youtu.be/x", "video", "720")
        every { engine.execute(any(), any(), any(), null) } returns response("My Video Title")
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } answers {
            val request = firstArg<YoutubeDLRequest>()
            File(request.getOption("-o")!!.replace("%(ext)s", "mp4")).apply { writeText("video-bytes") }
            response("")
        }

        DownloadQueue.runJob(context, job)

        assertEquals(JobPhase.DONE, job.phase)
        assertEquals("mp4", job.ext)
    }

    @Test
    fun `runJob deletes the produced file and skips DONE when cancelled during the download itself`() = runTest {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("A Title")
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } answers {
            val request = firstArg<YoutubeDLRequest>()
            File(request.getOption("-o")!!.replace("%(ext)s", "mp3")).apply { writeText("audio-bytes") }
            // cancel() flips the phase directly; runJob must notice this once downloadWithRetry returns.
            job.phase = JobPhase.CANCELLED
            response("")
        }

        DownloadQueue.runJob(context, job)

        assertEquals(JobPhase.CANCELLED, job.phase)
        assertNotNull(job.filePath)
        assertFalse(File(job.filePath!!).exists())
    }

    @Test
    fun `runJob sets ERROR when yt-dlp reports success but produces no file`() = runTest {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("A Title")
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } returns response("")

        DownloadQueue.runJob(context, job)

        assertEquals(JobPhase.ERROR, job.phase)
        assertEquals("errors.noFileProduced", job.error)
        // Not the sign-in gate, so this is treated as transient and retried MAX_ATTEMPTS times.
        verify(exactly = 3) { engine.execute(any(), any(), any(), isNull(inverse = true)) }
    }

    @Test
    fun `runJob catches a CanceledException from the engine and marks the job CANCELLED`() = runTest {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("A Title")
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } throws YoutubeDL.CanceledException()

        DownloadQueue.runJob(context, job)

        assertEquals(JobPhase.CANCELLED, job.phase)
    }

    @Test
    fun `runJob catches a CancellationException, marks CANCELLED and rethrows`() = runTest {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("A Title")
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } throws CancellationException("stopped")

        val error = runCatching { DownloadQueue.runJob(context, job) }.exceptionOrNull()

        assertTrue(error is CancellationException)
        assertEquals(JobPhase.CANCELLED, job.phase)
    }

    @Test
    fun `runJob catches a generic failure and stores its message as the job error`() = runTest {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("A Title")
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } throws IllegalStateException("boom")

        DownloadQueue.runJob(context, job)

        assertEquals(JobPhase.ERROR, job.phase)
        assertEquals("errors.raw", job.error)
        assertEquals(mapOf("raw" to "boom"), job.errorParams)
    }

    // --- runJob() retry ---

    @Test
    fun `runJob retries a transient download failure once and succeeds on the second attempt`() = runTest {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("A Title")
        var callCount = 0
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } answers {
            callCount++
            if (callCount == 1) {
                throw RuntimeException("HTTP Error 403: Forbidden")
            }
            val request = firstArg<YoutubeDLRequest>()
            File(request.getOption("-o")!!.replace("%(ext)s", "mp3")).apply { writeText("audio-bytes") }
            response("")
        }

        DownloadQueue.runJob(context, job)

        assertEquals(JobPhase.DONE, job.phase)
        assertEquals(2, callCount)
        // downloadWithRetry() sets these before the retried attempt; nothing here clears them again
        // since the successful retry attempt never calls onOutput().
        assertEquals("job.retrying", job.lastLineKey)
        assertEquals(mapOf("attempt" to 2, "maxAttempts" to 3), job.lastLineParams)
    }

    @Test
    fun `runJob exhausts all attempts on repeated transient failures and marks the job ERROR`() = runTest {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("A Title")
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } throws RuntimeException("HTTP Error 403: Forbidden")

        DownloadQueue.runJob(context, job)

        assertEquals(JobPhase.ERROR, job.phase)
        assertEquals("errors.raw", job.error)
        assertEquals(mapOf("raw" to "HTTP Error 403: Forbidden"), job.errorParams)
        verify(exactly = 3) { engine.execute(any(), any(), any(), isNull(inverse = true)) }
        val logged = DebugLog.snapshot()
        assertTrue(logged.contains("attempt 1/3 failed"))
        assertTrue(logged.contains("RESULT job=id-1: FAILED"))
    }

    @Test
    fun `runJob does not retry the known-permanent sign-in gate failure`() = runTest {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")
        every { engine.execute(any(), any(), any(), null) } returns response("A Title")
        every {
            engine.execute(any(), any(), any(), isNull(inverse = true))
        } throws RuntimeException("ERROR: Sign in to confirm you're not a bot")

        DownloadQueue.runJob(context, job)

        assertEquals(JobPhase.ERROR, job.phase)
        assertEquals("errors.signInRequired", job.error)
        assertEquals(mapOf("raw" to "Sign in to confirm you're not a bot"), job.errorParams)
        verify(exactly = 1) { engine.execute(any(), any(), any(), isNull(inverse = true)) }
    }

    // isRetryableError(), fetchMetadata() and buildRequest() moved onto Platform instances — see
    // platforms/BasePlatformTest.kt (generic behavior) and platforms/YouTubeTest.kt
    // (YouTube-specific sign-in-gate handling).

    // sanitizeFilename() / renameToTitledFile() moved onto FileNaming — see FileNamingTest.kt.

    // --- downloadAndFinalize() ---

    @Test
    fun `downloadAndFinalize falls back to the job url for the filename when no title was resolved`() {
        val job = DownloadJob("id-1", "https://youtu.be/my-video-id", "audio", "320")
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } answers {
            val request = firstArg<YoutubeDLRequest>()
            File(request.getOption("-o")!!.replace("%(ext)s", "mp3")).apply { writeText("audio-bytes") }
            response("")
        }
        val outputDir = File(context.cacheDir, "download-finalize-test-${System.nanoTime()}").apply { mkdirs() }

        DownloadQueue.downloadAndFinalize(YouTube(job.url), job, outputDir, "mp3")

        assertNotNull(job.filePath)
        assertTrue(File(job.filePath!!).name.contains("youtu.be"))
    }

    @Test
    fun `downloadAndFinalize logs a reproducible yt-dlp command to DebugLog`() {
        val job = DownloadJob("id-1", "https://youtu.be/my-video-id", "audio", "320")
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } answers {
            val request = firstArg<YoutubeDLRequest>()
            File(request.getOption("-o")!!.replace("%(ext)s", "mp3")).apply { writeText("audio-bytes") }
            response("")
        }
        val outputDir = File(context.cacheDir, "download-finalize-test-${System.nanoTime()}").apply { mkdirs() }

        DownloadQueue.downloadAndFinalize(YouTube(job.url), job, outputDir, "mp3")

        val logged = DebugLog.snapshot()
        assertTrue(logged.contains("job id-1: command: yt-dlp -f bestaudio/best -x --audio-format mp3"))
        assertTrue(logged.contains(job.url))
    }

    @Test
    fun `downloadAndFinalize passes the given cookiesPath into the yt-dlp request`() {
        val job = DownloadJob("id-1", "https://youtu.be/my-video-id", "audio", "320")
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } answers {
            val request = firstArg<YoutubeDLRequest>()
            File(request.getOption("-o")!!.replace("%(ext)s", "mp3")).apply { writeText("audio-bytes") }
            response("")
        }
        val outputDir = File(context.cacheDir, "download-finalize-test-${System.nanoTime()}").apply { mkdirs() }

        DownloadQueue.downloadAndFinalize(YouTube(job.url), job, outputDir, "mp3", cookiesPath = "/data/cookies.txt")

        verify { engine.execute(match { it.getOption("--cookies") == "/data/cookies.txt" }, any(), any(), isNull(inverse = true)) }
    }

    // buildRequest() moved onto Platform instances — see platforms/BasePlatformTest.kt.

    // --- onOutput() ---

    @Test
    fun `onOutput is a no-op once the job is already finished`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320").apply {
            phase = JobPhase.DONE
            lastLine = "unchanged"
        }

        DownloadQueue.onOutput(job, 42f, 10L, "new line")

        assertEquals("unchanged", job.lastLine)
    }

    @Test
    fun `onOutput updates lastLine, progress and eta from non-negative values`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")

        DownloadQueue.onOutput(job, 42f, 10L, "  [download] 42%  ")

        assertEquals("[download] 42%", job.lastLine)
        assertEquals(42.0, job.progress)
        assertEquals(10L, job.etaSeconds)
    }

    @Test
    fun `onOutput ignores negative sentinel progress and eta values`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320").apply {
            progress = 10.0
            etaSeconds = 5L
        }

        DownloadQueue.onOutput(job, -1f, -1L, "line")

        assertEquals(10.0, job.progress)
        assertEquals(5L, job.etaSeconds)
    }

    @Test
    fun `onOutput leaves lastLine untouched for a blank line`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320").apply { lastLine = "kept" }

        DownloadQueue.onOutput(job, 0f, 0L, "   ")

        assertEquals("kept", job.lastLine)
    }

    @Test
    fun `onOutput clears a stale lastLineKey and lastLineParams once a fresh non-blank line arrives`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320").apply {
            lastLineKey = "job.retrying"
            lastLineParams = mapOf("attempt" to 2, "maxAttempts" to 3)
        }

        DownloadQueue.onOutput(job, 0f, 0L, "[download] 10%")

        assertNull(job.lastLineKey)
        assertNull(job.lastLineParams)
    }

    @Test
    fun `onOutput leaves lastLineKey and lastLineParams untouched for a blank line`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320").apply {
            lastLineKey = "job.retrying"
            lastLineParams = mapOf("attempt" to 2, "maxAttempts" to 3)
        }

        DownloadQueue.onOutput(job, 0f, 0L, "   ")

        assertEquals("job.retrying", job.lastLineKey)
        assertEquals(mapOf("attempt" to 2, "maxAttempts" to 3), job.lastLineParams)
    }

    @Test
    fun `onOutput forwards every non-blank line to DebugLog, not just phase-changing ones`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")

        DownloadQueue.onOutput(job, 42f, 10L, "[download] 42% of 10MiB")

        assertTrue(DebugLog.snapshot().contains("job id-1: [download] 42% of 10MiB"))
    }

    @Test
    fun `onOutput does not log a blank line to DebugLog`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")

        DownloadQueue.onOutput(job, 0f, 0L, "   ")

        assertFalse(DebugLog.snapshot().contains("job id-1:"))
    }

    @Test
    fun `onOutput switches phase to MERGING on a Merger line`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "video", "720")

        DownloadQueue.onOutput(job, 0f, 0L, "[Merger] Merging formats")

        assertEquals(JobPhase.MERGING, job.phase)
    }

    @Test
    fun `onOutput switches phase to CONVERTING on an ExtractAudio line`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")

        DownloadQueue.onOutput(job, 0f, 0L, "[ExtractAudio] Destination: x.mp3")

        assertEquals(JobPhase.CONVERTING, job.phase)
    }

    @Test
    fun `onOutput switches phase to CONVERTING while a video is converted or cut`() {
        for (line in listOf("[VideoConvertor] Converting video from webm to mp4", "[ModifyChapters] Removing chapters from x.mp4")) {
            val job = DownloadJob("id-1", "https://youtu.be/x", "video", "best")
            DownloadQueue.onOutput(job, 0f, 0L, line)
            assertEquals(JobPhase.CONVERTING, job.phase)
        }
    }

    @Test
    fun `onOutput switches phase to CONVERTING on an ffmpeg line`() {
        val job = DownloadJob("id-1", "https://youtu.be/x", "audio", "320")

        DownloadQueue.onOutput(job, 0f, 0L, "[ffmpeg] Converting")

        assertEquals(JobPhase.CONVERTING, job.phase)
    }

    // describeError() and describeErrorRaw() moved onto Platform instances / a shared internal
    // function — see platforms/YouTubeTest.kt and platforms/ErrorDescriptionTest.kt.
}
