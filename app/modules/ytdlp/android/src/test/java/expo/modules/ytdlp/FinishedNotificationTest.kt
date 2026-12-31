package expo.modules.ytdlp

import android.app.NotificationManager
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.yausername.youtubedl_android.YoutubeDLRequest
import com.yausername.youtubedl_android.YoutubeDLResponse
import io.mockk.every
import io.mockk.mockk
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import java.io.File

@RunWith(RobolectricTestRunner::class)
class FinishedNotificationTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val engine = mockk<YtdlpEngine>(relaxed = true)
    private val visibility = DownloadQueue.isAppInForeground

    @Before
    fun setUp() {
        DownloadQueue.engine = engine
        DownloadQueue.ffmpeg = mockk(relaxed = true)
        DownloadQueue.isAppInForeground = { false }
        jobs().clear()
        every { engine.execute(any(), any(), any(), null) } returns YoutubeDLResponse(emptyList(), 0, 0L, "Song", "")
        every { engine.execute(any(), any(), any(), isNull(inverse = true)) } answers {
            File(firstArg<YoutubeDLRequest>().getOption("-o")!!.replace("%(ext)s", "mp3")).writeText("bytes")
            YoutubeDLResponse(emptyList(), 0, 0L, "", "")
        }
    }

    @After
    fun tearDown() {
        jobs().clear()
        DownloadQueue.isAppInForeground = visibility
        DownloadQueue.engine = RealYtdlpEngine()
        DownloadQueue.ffmpeg = RealFfmpegEngine()
    }

    @Suppress("UNCHECKED_CAST")
    private fun jobs(): MutableList<DownloadJob> =
        DownloadQueue::class.java.getDeclaredField("jobs").apply { isAccessible = true }
            .get(DownloadQueue) as MutableList<DownloadJob>

    private fun posted() =
        shadowOf(context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).allNotifications

    private fun job(id: String, groupId: String? = null, groupTitle: String? = null) =
        DownloadJob(id, "https://youtu.be/$id", "audio", "320", groupId, groupTitle).also { jobs().add(it) }

    @Test
    fun `a finished download is announced while the app is in the background`() = runTest {
        DownloadQueue.runJob(context, job("a"))

        val notification = posted().single()
        assertEquals("Song", notification.extras.getString("android.text"))
        assertNotNull(notification.extras.getString("android.title"))
    }

    @Test
    fun `nothing is announced while the app is on screen`() = runTest {
        DownloadQueue.isAppInForeground = { true }

        DownloadQueue.runJob(context, job("a"))

        assertTrue(posted().isEmpty())
    }

    @Test
    fun `a playlist is announced once, after its last job`() = runTest {
        val first = job("a", "g", "Mix")
        val second = job("b", "g", "Mix")

        DownloadQueue.runJob(context, first)
        assertTrue(posted().isEmpty())
        DownloadQueue.runJob(context, second)

        assertEquals("Mix", posted().single().extras.getString("android.text"))
    }

    @Test
    fun `the default visibility check reads the process state`() {
        DownloadQueue.isAppInForeground = visibility

        assertEquals(DownloadQueue.hasVisibleActivity(), DownloadQueue.isAppInForeground())
    }
}
