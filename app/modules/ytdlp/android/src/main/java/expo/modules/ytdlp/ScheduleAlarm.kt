package expo.modules.ytdlp

import android.app.job.JobInfo
import android.app.job.JobScheduler
import android.content.ComponentName
import android.content.Context

/** Apart from [WIFI_JOB_ID] and the notification ids. */
private const val FIRST_JOB_ID = 0x40000000

/**
 * Wakes the app for a scheduled download, also after it was closed or the phone restarted, and then keeps it
 * alive like [WifiJobService]. One job of Android's per download, so that setting one never stops another that
 * is running. Android may start it some minutes late.
 */
class ScheduleAlarm : WifiJobService() {
    companion object {
        private fun jobId(id: String): Int = FIRST_JOB_ID or (id.hashCode() and (FIRST_JOB_ID - 1))

        /** Does nothing if it is set already; [cancel] it first to move it. */
        fun set(context: Context, id: String, startAt: Long) {
            val scheduler = context.getSystemService(JobScheduler::class.java)
            if (scheduler.getPendingJob(jobId(id)) != null) return
            scheduler.schedule(
                JobInfo.Builder(jobId(id), ComponentName(context, ScheduleAlarm::class.java))
                    .setMinimumLatency((startAt - System.currentTimeMillis()).coerceAtLeast(0))
                    // Without a connection there is nothing to load.
                    .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                    .setPersisted(true)
                    .build()
            )
        }

        fun cancel(context: Context, id: String) {
            context.getSystemService(JobScheduler::class.java).cancel(jobId(id))
        }
    }
}
