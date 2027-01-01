package expo.modules.ytdlp

import android.app.job.JobInfo
import android.app.job.JobScheduler
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowLooper

@RunWith(RobolectricTestRunner::class)
class WifiJobServiceTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val scheduler = context.getSystemService(JobScheduler::class.java)
    private lateinit var service: WifiJobService

    private fun queueField(name: String) = DownloadQueue::class.java.getDeclaredField(name).apply { isAccessible = true }

    @Suppress("UNCHECKED_CAST")
    private val jobs = queueField("jobs").get(DownloadQueue) as MutableList<DownloadJob>

    private fun seedJob(phase: JobPhase) =
        DownloadJob("id-1", "https://youtu.be/x", "audio", "320").also { it.phase = phase; jobs += it }

    @Before
    fun setUp() {
        jobs.clear()
        queueField("setupPhase").set(DownloadQueue, SetupPhase.IDLE)
        queueField("storeContext").set(DownloadQueue, context)
        DownloadQueue.isOnWifi = { false }
        WifiOnlyPreference.set(context, true)
        service = Robolectric.setupService(WifiJobService::class.java)
    }

    @After
    fun tearDown() {
        jobs.clear()
        queueField("storeContext").set(DownloadQueue, null)
        DownloadQueue.isOnWifi = { true }
        WifiOnlyPreference.set(context, false)
    }

    @Test
    fun `is scheduled once and waits for a connection that is not metered`() {
        WifiJobService.schedule(context)
        WifiJobService.schedule(context)
        assertEquals(JobInfo.NETWORK_TYPE_UNMETERED, scheduler.allPendingJobs.single().networkType)
    }

    @Test
    fun `asks for another start if there is still no Wi-Fi`() {
        seedJob(JobPhase.WAITING_FOR_WIFI)
        assertTrue(service.onStartJob(null))
        ShadowLooper.idleMainLooper()
        assertTrue(shadowOf(service).isJobFinished)
        assertTrue(shadowOf(service).isRescheduleNeeded)
    }

    @Test
    fun `stays until the downloads have ended`() {
        val job = seedJob(JobPhase.CONVERTING)
        service.onStartJob(null)
        ShadowLooper.idleMainLooper()
        assertFalse(shadowOf(service).isJobFinished)
        assertTrue(service.onStopJob(null))

        service.onStartJob(null)
        job.phase = JobPhase.DONE
        DownloadQueue.touch()
        ShadowLooper.idleMainLooper()
        assertTrue(shadowOf(service).isJobFinished)
        assertFalse(shadowOf(service).isRescheduleNeeded)
        assertFalse(service.onStopJob(null))
    }

    @Test
    fun `can be stopped before it has started`() {
        assertFalse(service.onStopJob(null))
    }
}
