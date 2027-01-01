package expo.modules.ytdlp

import android.app.job.JobScheduler
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import io.mockk.mockk
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import java.io.File

private const val HOUR_MS = 3_600_000L

@RunWith(RobolectricTestRunner::class)
class ScheduleAlarmTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val scheduler = context.getSystemService(JobScheduler::class.java)

    private fun queueField(name: String) = DownloadQueue::class.java.getDeclaredField(name).apply { isAccessible = true }

    @Suppress("UNCHECKED_CAST")
    private val jobs = queueField("jobs").get(DownloadQueue) as MutableList<DownloadJob>

    @Before
    fun setUp() {
        jobs.clear()
        (queueField("runningIds").get(DownloadQueue) as MutableSet<*>).clear()
        queueField("setupPhase").set(DownloadQueue, SetupPhase.IDLE)
        queueField("storeContext").set(DownloadQueue, context)
        File(context.filesDir, "downloads.json").delete()
        DownloadQueue.engine = mockk(relaxed = true)
        DownloadQueue.tools = mockk(relaxed = true)
        DownloadQueue.isOnline = { true }
        // Due downloads then wait for Wi-Fi instead of running.
        WifiOnlyPreference.set(context, true)
        DownloadQueue.isOnWifi = { false }
    }

    @After
    fun tearDown() {
        jobs.clear()
        queueField("storeContext").set(DownloadQueue, null)
        WifiOnlyPreference.set(context, false)
        DownloadQueue.isOnWifi = { true }
        scheduler.cancelAll()
    }

    private fun enqueue(startAt: Long?) = DownloadQueue.enqueue(context, "https://youtu.be/x", "audio", "320", startAt = startAt)

    private fun job(id: String) = jobs.single { it.id == id }

    private fun alarms() = scheduler.allPendingJobs.filter { it.service.className == ScheduleAlarm::class.java.name }

    @Test
    fun `waits for its time and is woken for it, also after a restart`() {
        val id = enqueue(System.currentTimeMillis() + HOUR_MS)
        enqueue(System.currentTimeMillis() + 2 * HOUR_MS)

        assertEquals(JobPhase.SCHEDULED, job(id).phase)
        assertEquals(2, alarms().size)
        assertTrue(alarms().all { it.isPersisted && it.minLatencyMillis > HOUR_MS / 2 })

        val stored = JobStore.load(context).single { it.id == id }
        assertEquals(JobPhase.SCHEDULED to job(id).scheduledAt, stored.phase to stored.scheduledAt)
        assertNotNull(Robolectric.setupService(ScheduleAlarm::class.java))
    }

    @Test
    fun `a past time starts at once`() {
        val id = enqueue(System.currentTimeMillis() - 1)
        assertEquals(JobPhase.WAITING_FOR_WIFI, job(id).phase)
        assertTrue(alarms().isEmpty())
    }

    @Test
    fun `one that is due long ago is marked as late`() {
        val id = enqueue(System.currentTimeMillis() + HOUR_MS)
        job(id).scheduledAt = System.currentTimeMillis() - HOUR_MS
        DownloadQueue.startWaiting(context)

        assertEquals(JobPhase.WAITING_FOR_WIFI to true, job(id).phase to job(id).isLate)
        assertTrue(JobStore.load(context).single().isLate)
    }

    @Test
    fun `can be moved, started now and cancelled`() {
        val first = System.currentTimeMillis() + HOUR_MS
        val id = enqueue(first)

        DownloadQueue.schedule(context, id, first + HOUR_MS)
        assertEquals(JobPhase.SCHEDULED to first + HOUR_MS, job(id).phase to job(id).scheduledAt)
        assertTrue(alarms().single().minLatencyMillis > HOUR_MS)

        DownloadQueue.schedule(context, id, null)
        assertEquals(JobPhase.WAITING_FOR_WIFI, job(id).phase)
        assertTrue(alarms().isEmpty())
        // Nothing happens to one that is not scheduled.
        DownloadQueue.schedule(context, id, first)
        assertEquals(JobPhase.WAITING_FOR_WIFI, job(id).phase)

        val other = enqueue(first)
        DownloadQueue.cancel(other)
        assertTrue(alarms().isEmpty())
    }
}
