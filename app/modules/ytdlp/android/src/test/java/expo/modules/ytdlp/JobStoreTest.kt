package expo.modules.ytdlp

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import java.io.File

@RunWith(RobolectricTestRunner::class)
class JobStoreTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val storeFile = File(context.filesDir, "downloads.json")

    @After
    fun tearDown() {
        storeFile.deleteRecursively()
    }

    private fun job(id: String, change: DownloadJob.() -> Unit = {}) =
        DownloadJob(id, "https://youtu.be/$id", "audio", "320", createdAt = 1000L).apply(change)

    private fun reload(vararg jobs: DownloadJob): List<DownloadJob> {
        JobStore.save(context, jobs.toList())
        return JobStore.load(context)
    }

    @Test
    fun `load returns nothing without a stored list or with an unreadable one`() {
        assertTrue(JobStore.load(context).isEmpty())
        storeFile.writeText("not json")
        assertTrue(JobStore.load(context).isEmpty())
    }

    @Test
    fun `a finished download comes back with everything the list shows`() {
        val file = File.createTempFile("job-store", ".mp3")
        val stored = DownloadJob("a", "https://youtu.be/a", "audio", "320", "group", "Mix", createdAt = 1000L).apply {
            phase = JobPhase.DONE
            title = "Song"
            thumbnail = "https://example.com/t.jpg"
            uploader = "Band"
            filePath = file.absolutePath
            ext = "mp3"
            savedTo = mapOf("folder" to null)
            updatedAt = 2000L
        }

        val job = reload(stored).single()

        assertEquals(JobPhase.DONE, job.phase)
        assertEquals(listOf("a", "https://youtu.be/a", "audio", "320", "group", "Mix"), listOf(job.id, job.url, job.format, job.quality, job.groupId, job.groupTitle))
        assertEquals(listOf("Song", "https://example.com/t.jpg", "Band", file.absolutePath, "mp3"), listOf(job.title, job.thumbnail, job.uploader, job.filePath, job.ext))
        assertEquals(mapOf("folder" to null), job.savedTo)
        assertEquals(100.0, job.progress)
        assertEquals(listOf(1000L, 2000L, 2000L), listOf(job.createdAt, job.updatedAt, job.finishedAt))
        assertTrue(job.isFromLastRun)
    }

    @Test
    fun `the options are read from the values of a request too, nested and missing ones included`() {
        val options = DownloadOptions(skipSegments = listOf("sponsor"), nameParts = listOf("title"), position = null, clip = ClipRange(1.0, 2.5))
        assertEquals(options, DownloadOptions.fromJson(JSONObject(options.toMap())))
    }

    @Test
    fun `the options and the date survive, also for lists from before there were any`() {
        val options = DownloadOptions(playsEverywhere = true, skipSegments = listOf("sponsor"), nameParts = listOf("date", "title"), position = "03", subfolder = "Mix", audioLanguage = "de", isPrivate = true, splitChapters = true, clip = ClipRange(1.5, 20.0), subtitleLanguage = "de", evenLoudness = true, asGif = true)
        val stored = DownloadJob("a", "https://youtu.be/a", "video", "best", options = options).apply {
            phase = JobPhase.PAUSED
            uploadDate = "20261224"
            isLive = true
        }
        val job = reload(stored).single()
        assertEquals(options to "20261224", job.options to job.uploadDate)
        assertTrue(job.isLive)

        val old = JSONArray(storeFile.readText()).apply { getJSONObject(0).remove("options") }
        storeFile.writeText(old.toString())
        assertEquals(DownloadOptions(), JobStore.load(context).single().options)
    }

    @Test
    fun `a file Android has cleared makes the download failed`() {
        val job = reload(job("a") { phase = JobPhase.DONE; filePath = "/gone/song.mp3" }).single()
        assertEquals(JobPhase.ERROR, job.phase)
        assertEquals("errors.fileGone", job.error)
    }

    @Test
    fun `a download that was still running is offered for another try`() {
        val jobs = reload(job("a"), job("b") { phase = JobPhase.DOWNLOADING })
        assertEquals(listOf("errors.interrupted", "errors.interrupted"), jobs.map { it.error })
        assertEquals(listOf(JobPhase.ERROR, JobPhase.ERROR), jobs.map { it.phase })
    }

    @Test
    fun `a recording that left something behind is queued again`() {
        val outputDir = File(context.cacheDir, "ytdlp").apply { mkdirs() }
        listOf("a", "c", "d").forEach { File(outputDir, "$it.mp4.part").writeText("x") }

        val (recorded, nothing, notLive, failed) = reload(
            job("a") { phase = JobPhase.DOWNLOADING; isLive = true },
            job("b") { phase = JobPhase.DOWNLOADING; isLive = true },
            job("c") { phase = JobPhase.DOWNLOADING },
            job("d") { phase = JobPhase.ERROR; isLive = true }
        )
        outputDir.deleteRecursively()

        assertEquals(listOf(JobPhase.QUEUED, true, false, null), listOf(recorded.phase, recorded.hasRecording, recorded.isFromLastRun, recorded.finishedAt))
        assertEquals(listOf("errors.interrupted", "errors.interrupted"), listOf(nothing.error, notLive.error))
        assertEquals(JobPhase.ERROR to false, failed.phase to failed.hasRecording)
    }

    @Test
    fun `a paused download stays paused`() {
        val (known, unknown) = reload(
            job("a") { phase = JobPhase.PAUSED; progress = 40.0 },
            job("b") { phase = JobPhase.PAUSED }
        )
        assertEquals(listOf(JobPhase.PAUSED, 40.0, null, false), listOf(known.phase, known.progress, known.finishedAt, known.isFromLastRun))
        assertNull(unknown.progress)
    }

    @Test
    fun `what waits for Wi-Fi goes on waiting, and so does what was running with that setting`() {
        val waiting = reload(job("a") { phase = JobPhase.WAITING_FOR_WIFI; isMobileDataAllowed = true }).single()
        assertEquals(JobPhase.WAITING_FOR_WIFI to true, waiting.phase to waiting.isMobileDataAllowed)

        WifiOnlyPreference.set(context, true)
        val jobs = reload(job("b") { phase = JobPhase.DOWNLOADING }, job("c") { phase = JobPhase.DOWNLOADING; isLive = true }, job("d") { phase = JobPhase.PAUSED })
        WifiOnlyPreference.set(context, false)
        assertEquals(listOf(JobPhase.WAITING_FOR_WIFI, JobPhase.ERROR, JobPhase.PAUSED), jobs.map { it.phase })
    }

    @Test
    fun `a failed download keeps its reason`() {
        val job = reload(job("a") {
            phase = JobPhase.ERROR
            error = "errors.raw"
            errorParams = mapOf("raw" to "HTTP 403")
            saveError = "errors.saveFolderUnavailable"
            saveErrorParams = mapOf("raw" to "x")
        }).single()
        assertEquals("errors.raw", job.error)
        assertEquals(mapOf("raw" to "HTTP 403"), job.errorParams)
        assertEquals("errors.saveFolderUnavailable", job.saveError)
        assertEquals(mapOf("raw" to "x"), job.saveErrorParams)
    }

    @Test
    fun `one broken entry does not cost the others`() {
        JobStore.save(context, listOf(job("a")))
        val list = JSONArray(storeFile.readText()).put(JSONObject("""{"id":"b"}"""))
        storeFile.writeText(list.toString())
        assertEquals(listOf("a"), JobStore.load(context).map { it.id })
    }

    @Test
    fun `a list that cannot be written is only logged`() {
        val blocked = File(context.filesDir, "downloads.json.new").apply { mkdirs() }
        JobStore.save(context, listOf(job("a")))
        blocked.delete()
        assertTrue(DebugLog.snapshot().contains("download list not stored"))
        assertNull(storeFile.takeIf { it.exists() })
    }
}
