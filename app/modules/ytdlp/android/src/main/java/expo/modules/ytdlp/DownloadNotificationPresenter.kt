package expo.modules.ytdlp

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.PendingIntentCompat

private const val CHANNEL_ID = "ytdlp_downloads"
internal val PENDING_INTENT_FLAGS = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT

/** Shared by [DownloadNotificationPresenter] and [DownloadService], which both post to this notification. */
internal fun Context.notificationManager(): NotificationManager =
    getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager

/** What a notification calls a download: anyone who looks at the phone can read it. */
internal fun Context.nameOf(job: DownloadJob, title: String?): String =
    if (job.options.isPrivate) getString(R.string.notification_private) else title ?: job.url

internal fun Context.openAppIntent(): PendingIntent? =
    launchIntent()?.let { PendingIntent.getActivity(this, 0, it, PENDING_INTENT_FLAGS) }

/** Opens the app itself, whichever icon it has. */
internal fun Context.launchIntent(): Intent? {
    val launch = packageManager.getLaunchIntentForPackage(packageName) ?: return null
    // That is the alias of the current app icon. A notification or widget outlives a change of the icon, the activity behind it stays.
    val alias = packageManager.getActivityInfo(launch.component!!, 0)
    launch.component = ComponentName(packageName, alias.targetActivity ?: alias.name)
    return launch
}

/** Builds the persistent download-progress notification and its channel for [DownloadService]. */
class DownloadNotificationPresenter(private val context: Context) {
    fun build(job: DownloadJob?, queuedCount: Int): Notification {
        val percent = job?.progress?.toInt() ?: 0
        val indeterminate = job?.progress == null

        val title = job?.title?.let { context.nameOf(job, it) } ?: setupPhaseLabel(DownloadQueue.setupPhase)
        val text = buildString {
            append(if (job != null) phaseLabel(job.phase) else context.getString(R.string.notification_please_wait))
            job?.progress?.let { append(" · ${it.toInt()} %") }
            job?.etaSeconds?.takeIf { it > 0 }?.let {
                append(" · ${context.getString(R.string.notification_eta_suffix, formatEta(it))}")
            }
            if (queuedCount > 0) append(" · ${context.getString(R.string.notification_queue_suffix, queuedCount)}")
        }

        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setProgress(100, percent, indeterminate)
            .addAction(0, context.getString(R.string.notification_pause), serviceIntent(ACTION_PAUSE_ALL))
            .addAction(0, context.getString(R.string.notification_cancel_all), serviceIntent(ACTION_CANCEL_ALL))

        context.openAppIntent()?.let { builder.setContentIntent(it) }
        return builder.build()
    }

    /** Stays behind when everything is paused, so that it can go on without opening the app. */
    fun buildPaused(jobs: List<DownloadJob>): Notification = onHold(R.plurals.notification_paused, jobs)
        .addAction(0, context.getString(R.string.notification_resume), serviceIntent(ACTION_RESUME_ALL))
        .addAction(0, context.getString(R.string.notification_cancel_all), serviceIntent(ACTION_CANCEL_ALL))
        .build()

    /** These go on by themselves. */
    fun buildWaitingForWifi(jobs: List<DownloadJob>): Notification = onHold(R.plurals.notification_waiting_for_wifi, jobs)
        .addAction(0, context.getString(R.string.notification_cancel_all), serviceIntent(ACTION_CANCEL_ALL))
        .build()

    private fun onHold(title: Int, jobs: List<DownloadJob>): NotificationCompat.Builder {
        val first = jobs.first()
        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_media_pause)
            .setContentTitle(context.resources.getQuantityString(title, jobs.size, jobs.size))
            .setContentText(context.nameOf(first, first.title))
            .setAutoCancel(true)
            .setSilent(true)
        context.openAppIntent()?.let { builder.setContentIntent(it) }
        return builder
    }

    fun phaseLabel(phase: JobPhase): String = when (phase) {
        JobPhase.QUEUED -> context.getString(R.string.phase_queued)
        JobPhase.FETCHING_INFO -> context.getString(R.string.phase_fetching_info)
        JobPhase.DOWNLOADING -> context.getString(R.string.phase_downloading)
        JobPhase.CONVERTING -> context.getString(R.string.phase_converting)
        JobPhase.MERGING -> context.getString(R.string.phase_merging)
        JobPhase.WAITING -> context.getString(R.string.phase_waiting)
        JobPhase.WAITING_FOR_WIFI -> context.getString(R.string.phase_waiting_for_wifi)
        JobPhase.PAUSED -> context.getString(R.string.phase_paused)
        JobPhase.DONE -> context.getString(R.string.phase_done)
        JobPhase.ERROR -> context.getString(R.string.phase_error)
        JobPhase.CANCELLED -> context.getString(R.string.phase_cancelled)
    }

    /** Mirrors setup.preparing/setup.updating in app/i18n, but resolved from Android string resources since this renders outside the JS bridge. */
    fun setupPhaseLabel(phase: SetupPhase): String = when (phase) {
        SetupPhase.UPDATING -> context.getString(R.string.notification_updating)
        else -> context.getString(R.string.notification_preparing)
    }

    private fun formatEta(seconds: Long): String {
        val minutes = seconds / 60
        val rest = seconds % 60
        return if (minutes > 0) "$minutes:${rest.toString().padStart(2, '0')} min" else "$rest s"
    }

    /** A foreground start, because the service may have ended by the time the button is pressed. */
    private fun serviceIntent(action: String): PendingIntent {
        val intent = Intent(context, DownloadService::class.java).setAction(action)
        return PendingIntentCompat.getForegroundService(context, 1, intent, PendingIntent.FLAG_UPDATE_CURRENT, false)
    }

    fun createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val channel = NotificationChannel(
            CHANNEL_ID,
            context.getString(R.string.notification_channel_name),
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = context.getString(R.string.notification_channel_description)
            setShowBadge(false)
        }
        context.notificationManager().createNotificationChannel(channel)
    }
}
