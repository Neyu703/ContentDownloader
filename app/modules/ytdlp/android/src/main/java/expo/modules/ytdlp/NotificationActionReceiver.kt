package expo.modules.ytdlp

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

private const val EXTRA_JOB_ID = "jobId"

/** Saves a finished download, or all of a playlist, from its notification and then says there whether it worked. */
class NotificationActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val appContext = context.applicationContext
        val id = intent.getStringExtra(EXTRA_JOB_ID) ?: return
        // Keeps the process awake until the files are copied. Outside of a broadcast, as in tests, there is nothing to keep.
        val pending: PendingResult? = goAsync()
        CoroutineScope(Dispatchers.IO).launch {
            try {
                save(appContext, id)
            } finally {
                pending?.finish()
            }
        }
    }

    internal fun save(context: Context, id: String) {
        // The app may have been closed since; the list then comes from its store.
        DownloadQueue.restore(context)
        val jobs = DownloadQueue.findGroup(id)
        if (jobs.isEmpty()) return
        jobs.filter { it.phase == JobPhase.DONE && it.savedTo == null }.forEach { DownloadQueue.saveFile(context, it) }
        EndNotification(context).show(jobs)
    }

    companion object {
        fun saveIntent(context: Context, job: DownloadJob): PendingIntent {
            val intent = Intent(context, NotificationActionReceiver::class.java).putExtra(EXTRA_JOB_ID, job.id)
            return PendingIntent.getBroadcast(context, EndNotification.idOf(job), intent, PENDING_INTENT_FLAGS)
        }
    }
}
