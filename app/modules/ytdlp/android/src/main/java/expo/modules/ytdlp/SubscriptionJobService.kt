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
import java.util.concurrent.TimeUnit

internal const val SUBSCRIPTION_JOB_ID = 4714
private val CHECK_INTERVAL_MS = TimeUnit.HOURS.toMillis(6)

/**
 * Android wakes the app with this to look for new videos, also after it was closed or the phone restarted, and
 * keeps it alive while they load. Android may move the time around to save battery.
 */
class SubscriptionJobService : JobService() {
    private var checking: Job? = null

    override fun onStartJob(params: JobParameters?): Boolean {
        checking = CoroutineScope(Dispatchers.Main).launch {
            DownloadQueue.restore(this@SubscriptionJobService)
            Subscriptions.checkDue(this@SubscriptionJobService)
            DownloadQueue.revision.first { !DownloadQueue.hasPendingWork() }
            jobFinished(params, false)
        }
        return true
    }

    /** The next regular time is soon enough; downloads that are cut off are for the queue to deal with. */
    override fun onStopJob(params: JobParameters?): Boolean {
        checking?.cancel()
        return false
    }

    companion object {
        /** Plans the checks, or drops them when there is nothing to look at. */
        fun update(context: Context) {
            val scheduler = context.getSystemService(JobScheduler::class.java)
            if (SubscriptionStore.load(context).all { it.isPaused }) {
                scheduler.cancel(SUBSCRIPTION_JOB_ID)
                return
            }
            // Setting it again would start the wait anew.
            if (scheduler.getPendingJob(SUBSCRIPTION_JOB_ID) != null) return
            scheduler.schedule(
                JobInfo.Builder(SUBSCRIPTION_JOB_ID, ComponentName(context, SubscriptionJobService::class.java))
                    .setPeriodic(CHECK_INTERVAL_MS)
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setRequiresBatteryNotLow(true)
                    .setPersisted(true)
                    .build()
            )
        }
    }
}
