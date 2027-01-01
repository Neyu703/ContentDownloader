package expo.modules.ytdlp

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

internal const val WIFI_JOB_ID = 4713

/**
 * Android starts this once there is Wi-Fi, also after it has closed the app, so that the waiting downloads go on.
 * It keeps the app alive while they run; how long is up to Android, which then starts it again later.
 */
open class WifiJobService : JobService() {
    private var watching: Job? = null

    override fun onStartJob(params: JobParameters?): Boolean {
        // What it says is over as soon as the downloads go on.
        notificationManager().cancel(PAUSED_NOTIFICATION_ID)
        DownloadQueue.restore(this)
        DownloadQueue.startWaiting(this)
        watching = CoroutineScope(Dispatchers.Main).launch {
            DownloadQueue.revision.first { !DownloadQueue.hasPendingWork() }
            jobFinished(params, DownloadQueue.waitingForWifi().isNotEmpty())
        }
        return true
    }

    /** True asks for another start. */
    override fun onStopJob(params: JobParameters?): Boolean {
        watching?.cancel()
        return DownloadQueue.hasPendingWork() || DownloadQueue.waitingForWifi().isNotEmpty()
    }

    companion object {
        fun schedule(context: Context) {
            val scheduler = context.getSystemService(JobScheduler::class.java)
            // A second one with the same id would end the first if it is running.
            if (scheduler.getPendingJob(WIFI_JOB_ID) != null) return
            scheduler.schedule(
                JobInfo.Builder(WIFI_JOB_ID, ComponentName(context, WifiJobService::class.java))
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_UNMETERED)
                    .build()
            )
        }
    }
}
