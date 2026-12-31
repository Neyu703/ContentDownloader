package expo.modules.ytdlp

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.FileProvider
import java.io.File

private const val CHANNEL_ID = "ytdlp_finished"

/** The name in the notification settings covers failures too, but the id stays: a new one would forget the user's choices. */
private val REASONS = mapOf(
    "errors.signInRequired" to R.string.reason_login,
    "errors.ageRestricted" to R.string.reason_login,
    "errors.membersOnly" to R.string.reason_login,
    "errors.loginRequired" to R.string.reason_login,
    "errors.privateVideo" to R.string.reason_private,
    "errors.cookiesRefused" to R.string.reason_cookies,
    "errors.regionLocked" to R.string.reason_region,
    "errors.notStartedYet" to R.string.reason_not_started,
    "errors.drmProtected" to R.string.reason_drm,
    "errors.videoGone" to R.string.reason_gone,
    "errors.noConnection" to R.string.reason_connection,
    "errors.lookupTimedOut" to R.string.reason_connection,
    "errors.rateLimited" to R.string.reason_rate_limited,
    "errors.storageFull" to R.string.reason_storage
)

/** Says how a download or a whole playlist has ended: dismissible and with sound, unlike the progress notification. */
class EndNotification(private val context: Context) {
    /** @param jobs one download, or all of a playlist */
    fun show(jobs: List<DownloadJob>) {
        createChannel()
        val first = jobs.first()
        val done = jobs.filter { it.phase == JobPhase.DONE }
        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(if (done.isEmpty()) android.R.drawable.stat_notify_error else android.R.drawable.stat_sys_download_done)
            .setContentTitle(title(first, jobs.size, done.size))
            .setContentText(first.groupTitle ?: first.title ?: first.url)
            .setAutoCancel(true)
            // Posted again after saving, which needs no second sound.
            .setOnlyAlertOnce(true)
        detail(jobs, done)?.let { builder.setStyle(NotificationCompat.BigTextStyle().bigText("${first.groupTitle ?: first.title ?: first.url}\n$it")) }
        context.openAppIntent()?.let { builder.setContentIntent(it) }
        addActions(builder, first, done)
        context.notificationManager().notify(idOf(first), builder.build())
    }

    private fun title(first: DownloadJob, total: Int, done: Int): String = when {
        first.groupId != null && done < total ->
            context.getString(R.string.notification_playlist_partly_finished, done, total - done)
        first.groupId != null -> context.getString(R.string.notification_playlist_finished)
        done == 0 -> context.getString(R.string.notification_failed)
        else -> context.getString(R.string.notification_finished)
    }

    /** Why a single download failed, or what became of saving. */
    private fun detail(jobs: List<DownloadJob>, done: List<DownloadJob>): String? {
        val single = jobs.singleOrNull()
        return when {
            single?.phase == JobPhase.ERROR -> context.getString(REASONS[single.error] ?: R.string.reason_unknown)
            done.any { it.saveError != null } -> context.getString(R.string.notification_save_failed)
            done.isNotEmpty() && done.all { it.savedTo != null } -> context.getString(R.string.notification_saved)
            else -> null
        }
    }

    private fun addActions(builder: NotificationCompat.Builder, first: DownloadJob, done: List<DownloadJob>) {
        if (done.any { it.savedTo == null }) {
            val label = if (first.groupId == null) R.string.notification_save else R.string.notification_save_all
            builder.addAction(0, context.getString(label), NotificationActionReceiver.saveIntent(context, first))
        }
        val file = done.singleOrNull()?.takeIf { it.groupId == null }?.filePath?.let(::File) ?: return
        val uri = runCatching { FileProvider.getUriForFile(context, "${context.packageName}.ytdlp.files", file) }.getOrNull() ?: return
        val type = MIME_TYPES[file.extension]
        val share = Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, uri)
        val play = Intent(Intent.ACTION_VIEW).setDataAndType(uri, type)
        builder.addAction(0, context.getString(R.string.notification_share), chooser(first, 1, share))
        builder.addAction(0, context.getString(R.string.notification_play), chooser(first, 2, play))
    }

    /** Request codes tell the intents of different downloads and actions apart. */
    private fun chooser(job: DownloadJob, action: Int, intent: Intent): PendingIntent {
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        val chooser = Intent.createChooser(intent, null).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
        return PendingIntent.getActivity(context, idOf(job) * 3 + action, chooser, PENDING_INTENT_FLAGS)
    }

    private fun createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val channel = NotificationChannel(
            CHANNEL_ID,
            context.getString(R.string.notification_finished_channel_name),
            NotificationManager.IMPORTANCE_DEFAULT
        )
        context.notificationManager().createNotificationChannel(channel)
    }

    companion object {
        fun idOf(job: DownloadJob): Int = (job.groupId ?: job.id).hashCode()
    }
}
