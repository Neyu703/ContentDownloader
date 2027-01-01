package expo.modules.ytdlp

import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import androidx.test.core.app.ApplicationProvider
import com.yausername.youtubedl_android.YoutubeDLRequest
import com.yausername.youtubedl_android.YoutubeDLResponse
import io.mockk.every
import io.mockk.mockk
import io.mockk.mockkObject
import io.mockk.mockkStatic
import io.mockk.unmockkObject
import io.mockk.unmockkStatic
import io.mockk.verify
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import java.io.File

@RunWith(RobolectricTestRunner::class)
class EndNotificationTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val engine = mockk<YtdlpEngine>(relaxed = true)
    private val visibility = DownloadQueue.isAppInForeground

    @Before
    fun setUp() {
        DownloadQueue.engine = engine
        DownloadQueue.tools = mockk(relaxed = true)
        DownloadQueue.isAppInForeground = { false }
        jobs().clear()
        every { engine.execute(any(), any(), any(), null) } returns YoutubeDLResponse(emptyList(), 0, 0L, """{"title":"Song"}""", "")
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
        DownloadQueue.tools = AssetToolInstaller()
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
    fun `a private download is not named, neither running nor paused nor finished`() {
        val job = DownloadJob("p", "https://youtu.be/p", "audio", "320", options = DownloadOptions(isPrivate = true)).apply {
            title = "Surprise"
            phase = JobPhase.ERROR
        }
        EndNotification(context).show(listOf(job))
        val presenter = DownloadNotificationPresenter(context)

        for (notification in listOf(posted().single(), presenter.build(job, 0), presenter.buildPaused(listOf(job)))) {
            val texts = listOf("android.title", "android.text", "android.bigText").map { notification.extras.getCharSequence(it).toString() }
            assertTrue(texts.any { context.getString(R.string.notification_private) in it })
            assertTrue(texts.none { "Surprise" in it || "youtu.be" in it })
        }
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

    private fun fail(message: String) {
        every { engine.execute(any(), any(), any(), null) } throws RuntimeException(message)
    }

    private fun Notification.actionTitles() = actions.orEmpty().map { it.title.toString() }

    private fun Notification.detail() = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()

    private fun text(id: Int) = context.getString(id)

    @Test
    fun `a failed download says why`() = runTest {
        fail("Private video")

        DownloadQueue.runJob(context, job("a"))

        val notification = posted().single()
        assertEquals(text(R.string.notification_failed), notification.extras.getString("android.title"))
        assertEquals("https://youtu.be/a\n${text(R.string.reason_private)}", notification.detail())
        assertTrue(notification.actionTitles().isEmpty())
    }

    @Test
    fun `an unknown failure points to the app`() = runTest {
        fail("boom")

        DownloadQueue.runJob(context, job("a"))

        assertTrue(posted().single().detail()!!.endsWith(text(R.string.reason_unknown)))
    }

    @Test
    fun `a playlist counts what failed`() = runTest {
        val first = job("a", "g", "Mix")
        val second = job("b", "g", "Mix")
        DownloadQueue.runJob(context, first)
        fail("Private video")
        DownloadQueue.runJob(context, second)

        val notification = posted().single()
        assertEquals(context.getString(R.string.notification_playlist_partly_finished, 1, 1), notification.extras.getString("android.title"))
        assertEquals(listOf(text(R.string.notification_save_all)), notification.actionTitles())
    }

    @Test
    fun `a finished download can be saved, shared and played`() = runTest {
        // The real one keeps the folders of the first test, and only knows "/" between them.
        mockkStatic(FileProvider::class)
        every { FileProvider.getUriForFile(any(), "${context.packageName}.ytdlp.files", any()) } returns Uri.parse("content://files/a.mp3")
        try {
            DownloadQueue.runJob(context, job("a"))
        } finally {
            unmockkStatic(FileProvider::class)
        }

        val notification = posted().single()
        assertEquals(
            listOf(R.string.notification_save, R.string.notification_share, R.string.notification_play).map(::text),
            notification.actionTitles()
        )
        val chooser = shadowOf(notification.actions[1].actionIntent).savedIntent
        @Suppress("DEPRECATION")
        val share = chooser.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)!!
        assertEquals(Intent.ACTION_CHOOSER to Intent.ACTION_SEND, chooser.action to share.action)
        assertEquals("audio/mpeg", share.type)
    }

    @Test
    fun `files are handed out by the app's own provider`() {
        val provider = context.packageManager.resolveContentProvider("${context.packageName}.ytdlp.files", 0)!!

        assertEquals(DownloadFileProvider().javaClass.name, provider.name)
        assertFalse(provider.exported)
    }

    @Test
    fun `a file outside the shared folder cannot be shared from the notification`() {
        val outside = job("a").apply { phase = JobPhase.DONE; filePath = "/elsewhere/a.mp3" }

        EndNotification(context).show(listOf(outside))

        assertEquals(listOf(text(R.string.notification_save)), posted().single().actionTitles())
    }

    @Test
    fun `saving from the notification is confirmed there`() {
        mockkObject(MediaStoreSaver)
        try {
            every { MediaStoreSaver.saveToDownloads(any(), any(), any(), any(), any(), any()) } returns "content://x"
            val done = job("a").apply { phase = JobPhase.DONE; filePath = "/elsewhere/a.mp3" }

            NotificationActionReceiver().save(context, "a")

            assertNotNull(done.savedTo)
            assertTrue(posted().single().detail()!!.endsWith(text(R.string.notification_saved)))
            assertTrue(posted().single().actionTitles().isEmpty())

            NotificationActionReceiver().save(context, "a")
            verify(exactly = 1) { MediaStoreSaver.saveToDownloads(any(), any(), any(), any(), any(), any()) }
        } finally {
            unmockkObject(MediaStoreSaver)
        }
    }

    @Test
    fun `a failed save is reported and can be tried again`() {
        mockkObject(MediaStoreSaver)
        try {
            every { MediaStoreSaver.saveToDownloads(any(), any(), any(), any(), any(), any()) } throws RuntimeException("full")
            job("a").apply { phase = JobPhase.DONE; filePath = "/elsewhere/a.mp3" }

            NotificationActionReceiver().onReceive(context, shadowOf(NotificationActionReceiver.saveIntent(context, jobs().single())).savedIntent)

            val deadline = System.currentTimeMillis() + 5000
            while (posted().isEmpty() && System.currentTimeMillis() < deadline) Thread.sleep(10)
            assertTrue(posted().single().detail()!!.endsWith(text(R.string.notification_save_failed)))
            assertEquals(listOf(text(R.string.notification_save)), posted().single().actionTitles())
        } finally {
            unmockkObject(MediaStoreSaver)
        }
    }

    @Test
    fun `saving a download that is gone does nothing`() {
        NotificationActionReceiver().save(context, "gone")
        NotificationActionReceiver().onReceive(context, Intent())

        assertTrue(posted().isEmpty())
    }

    @Test
    fun `the default visibility check reads the process state`() {
        DownloadQueue.isAppInForeground = visibility

        assertEquals(DownloadQueue.hasVisibleActivity(), DownloadQueue.isAppInForeground())
    }
}
