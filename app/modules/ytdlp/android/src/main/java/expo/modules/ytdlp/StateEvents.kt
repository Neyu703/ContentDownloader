package expo.modules.ytdlp

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch

/** yt-dlp reports progress far more often than anyone can read it. */
private const val VISIBLE_INTERVAL_MS = 250L

/** Nobody looks, and JS asks for the current state again when the app comes back. */
private const val HIDDEN_INTERVAL_MS = 1000L

/** Calls [send] for changes of the queue, until cancelled. */
internal fun CoroutineScope.forwardStateChanges(send: () -> Unit): Job = reportQueueChanges(
    { if (DownloadQueue.isAppInForeground()) VISIBLE_INTERVAL_MS else HIDDEN_INTERVAL_MS }
) {
    send()
    true
}

/** Runs [report] for changes of the queue, until cancelled, and waits after each one that it says it has shown. */
internal fun CoroutineScope.reportQueueChanges(intervalMs: () -> Long, report: () -> Boolean): Job = launch {
    DownloadQueue.revision.collect {
        // The flow keeps only its newest value, so the last change is never lost.
        if (report()) delay(intervalMs())
    }
}
