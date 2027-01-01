package expo.modules.ytdlp

import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class StateEventsTest {
    private val foreground = DownloadQueue.isAppInForeground

    @After
    fun tearDown() {
        DownloadQueue.isAppInForeground = foreground
    }

    private fun assertEventsAreSpaced(intervalMs: Long) = runTest {
        var sent = 0
        val observer = forwardStateChanges { sent++ }
        runCurrent()
        assertEquals(1, sent)

        DownloadQueue.touch()
        DownloadQueue.touch()
        advanceTimeBy(intervalMs - 1)
        runCurrent()
        assertEquals(1, sent)

        // Both changes arrive as one event, and it is not lost.
        advanceTimeBy(1)
        runCurrent()
        assertEquals(2, sent)
        advanceTimeBy(intervalMs * 3)
        assertEquals(2, sent)
        observer.cancel()
    }

    @Test
    fun `sends four times a second while the app is visible`() {
        DownloadQueue.isAppInForeground = { true }
        assertEventsAreSpaced(250)
    }

    @Test
    fun `sends once a second while nobody looks`() {
        DownloadQueue.isAppInForeground = { false }
        assertEventsAreSpaced(1000)
    }
}
