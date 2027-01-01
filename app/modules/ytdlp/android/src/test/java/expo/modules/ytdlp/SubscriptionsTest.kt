package expo.modules.ytdlp

import android.app.job.JobScheduler
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.yausername.youtubedl_android.YoutubeDLResponse
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowLooper
import java.io.File

private const val LIST = "https://www.youtube.com/@someone"
private const val TIMEOUT_MS = 10_000L

@RunWith(RobolectricTestRunner::class)
class SubscriptionsTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val scheduler = context.getSystemService(JobScheduler::class.java)
    private val engine = mockk<YtdlpEngine>(relaxed = true)

    private fun queueField(name: String) = DownloadQueue::class.java.getDeclaredField(name).apply { isAccessible = true }

    @Suppress("UNCHECKED_CAST")
    private val jobs = queueField("jobs").get(DownloadQueue) as MutableList<DownloadJob>

    /** What the list holds from now on. */
    private fun listing(vararg ids: String, extra: String = "") {
        val lines = ids.joinToString("\n") { """{"id":"$it","url":"https://youtu.be/$it","title":"Title $it","playlist_title":"Someone - Videos"$extra}""" }
        every { engine.execute(any(), any(), any(), null) } returns YoutubeDLResponse(emptyList(), 0, 0L, lines, "")
    }

    private fun subscription() = SubscriptionStore.load(context).single()

    @Before
    fun setUp() {
        jobs.clear()
        (queueField("runningIds").get(DownloadQueue) as MutableSet<*>).clear()
        queueField("setupPhase").set(DownloadQueue, SetupPhase.IDLE)
        queueField("storeContext").set(DownloadQueue, context)
        File(context.filesDir, "subscriptions.json").delete()
        DownloadQueue.engine = engine
        DownloadQueue.tools = mockk(relaxed = true)
        // Started downloads then wait for Wi-Fi instead of running.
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

    @Test
    fun `loads only what appears after following, and that only once`() = runTest {
        listing("a")
        Subscriptions.follow(context, LIST, "audio", "320", DownloadOptions())
        assertEquals("Someone", subscription().title)
        assertEquals(SUBSCRIPTION_JOB_ID, scheduler.allPendingJobs.single { it.isPeriodic }.id)

        listing("c", "b", "a")
        Subscriptions.check(context, subscription().id)
        Subscriptions.check(context, subscription().id)

        assertEquals(listOf("Title b", "Title c"), jobs.map { it.title })
        assertTrue(jobs.all { it.options.isAlwaysSaved && it.options.subfolder == "Someone" })
        assertEquals(listOf("c", "b", "a").toSet(), subscription().seen.toSet())
    }

    @Test
    fun `leaves out what can't be loaded yet`() = runTest {
        listing("a")
        Subscriptions.follow(context, LIST, "audio", "320", DownloadOptions())
        listing("live", extra = ""","live_status":"is_live"""")
        Subscriptions.check(context, subscription().id)

        assertTrue(jobs.isEmpty())
        assertEquals(listOf("a"), subscription().seen)
    }

    @Test
    fun `is not followed twice and can be paused and dropped`() = runTest {
        listing("a")
        Subscriptions.follow(context, LIST, "audio", "320", DownloadOptions())
        assertEquals("errors.alreadyFollowed", runCatching { Subscriptions.follow(context, LIST, "audio", "320", DownloadOptions()) }.exceptionOrNull()?.message)

        Subscriptions.change(context, subscription().id, true, "video", "720")
        assertEquals(listOf<Any?>(true, "video", "720"), subscription().let { listOf(it.isPaused, it.format, it.quality) })
        assertTrue(scheduler.allPendingJobs.none { it.id == SUBSCRIPTION_JOB_ID })

        Subscriptions.unfollow(context, subscription().id)
        assertTrue(Subscriptions.list(context).isEmpty())
    }

    @Test
    fun `says why a check failed`() = runTest {
        listing("a")
        Subscriptions.follow(context, LIST, "audio", "320", DownloadOptions())
        assertNull(subscription().error)
        every { engine.execute(any(), any(), any(), null) } throws IllegalStateException("offline")

        Subscriptions.check(context, subscription().id)

        assertTrue(subscription().error != null)
    }

    @Test
    fun `looks at both ends of a long list`() = runTest {
        listing("a", extra = ""","playlist_count":500""")
        Subscriptions.follow(context, LIST, "audio", "320", DownloadOptions())

        verify(exactly = 2) { engine.execute(any(), any(), any(), null) }
    }

    @Test
    fun `is woken for the lists whose time has come, and stays until they are looked at`() = runTest {
        listing("a")
        Subscriptions.follow(context, LIST, "audio", "320", DownloadOptions())
        listing("b", "a")
        /** Runs a new service until it says that it is done; the lookup is on another thread. */
        fun wake(): SubscriptionJobService {
            // A new one every time: the shadow never forgets that a service has finished.
            val service = Robolectric.setupService(SubscriptionJobService::class.java)
            assertTrue(service.onStartJob(null))
            val end = System.currentTimeMillis() + TIMEOUT_MS
            while (!shadowOf(service).isJobFinished && System.currentTimeMillis() < end) {
                ShadowLooper.idleMainLooper()
                Thread.sleep(10)
            }
            assertTrue(shadowOf(service).isJobFinished)
            return service
        }

        // Just looked at.
        wake()
        assertTrue(jobs.isEmpty())

        SubscriptionStore.save(context, listOf(subscription().copy(checkedAt = null)))
        val service = wake()
        assertEquals(listOf("Title b"), jobs.map { it.title })
        assertFalse(shadowOf(service).isRescheduleNeeded)
        assertFalse(service.onStopJob(null))
    }

    @Test
    fun `can be stopped before it has started`() {
        assertFalse(Robolectric.setupService(SubscriptionJobService::class.java).onStopJob(null))
    }
}
