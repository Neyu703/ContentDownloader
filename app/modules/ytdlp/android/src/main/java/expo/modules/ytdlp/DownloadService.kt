package expo.modules.ytdlp

import android.app.Notification
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch
import java.util.concurrent.TimeUnit

private const val NOTIFICATION_ID = 4711
internal const val PAUSED_NOTIFICATION_ID = 4712
internal const val ACTION_CANCEL_ALL = "expo.modules.ytdlp.CANCEL_ALL"
internal const val ACTION_PAUSE_ALL = "expo.modules.ytdlp.PAUSE_ALL"
internal const val ACTION_RESUME_ALL = "expo.modules.ytdlp.RESUME_ALL"
private val WAKELOCK_TIMEOUT_MS = TimeUnit.HOURS.toMillis(3)
/** yt-dlp reports every line of its output, and each notification costs battery. */
private const val NOTIFICATION_INTERVAL_MS = 1000L

/**
 * Keeps the process alive while downloads run, so leaving the app does not freeze or kill them,
 * and mirrors the queue state into a notification (built by [DownloadNotificationPresenter]).
 */
class DownloadService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val notificationPresenter by lazy { DownloadNotificationPresenter(this) }
    private var wakeLock: PowerManager.WakeLock? = null
    private var observing = false
    private var inForeground = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        notificationPresenter.createChannel()
        wakeLock = (getSystemService(Context.POWER_SERVICE) as PowerManager)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ytdlp:downloads")
            .apply {
                setReferenceCounted(false)
                acquire(WAKELOCK_TIMEOUT_MS)
            }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_CANCEL_ALL -> {
                // The app may have been closed since; the paused ones then come from its store.
                DownloadQueue.restore(this)
                DownloadQueue.cancelAll()
            }
            ACTION_PAUSE_ALL -> DownloadQueue.pauseAll()
            ACTION_RESUME_ALL -> DownloadQueue.resumeAll(this)
        }

        // Must happen before any stopSelf() path, otherwise Android kills the app for starting a
        // foreground service without calling startForeground().
        if (!goForeground()) {
            finish()
            return START_NOT_STICKY
        }

        if (!observing) {
            observing = true
            scope.launch {
                DownloadQueue.revision.collect { if (!DownloadQueue.hasPendingWork()) finish() }
            }
            // On its own, so that waiting between two notifications never delays the end of the service.
            scope.reportQueueChanges({ NOTIFICATION_INTERVAL_MS }) {
                val isShown = inForeground && DownloadQueue.hasPendingWork()
                if (isShown) notificationManager().notify(NOTIFICATION_ID, buildNotification())
                isShown
            }
        }

        if (!DownloadQueue.hasPendingWork()) finish()
        return START_NOT_STICKY
    }

    /**
     * Android 15 allows a data sync service six hours a day in the background and kills the app if it goes on.
     * The queue keeps running, it just loses the process protection.
     */
    override fun onTimeout(startId: Int, fgsType: Int) {
        DebugLog.add("download service reached Android's time limit")
        finish()
    }

    override fun onDestroy() {
        scope.cancel()
        wakeLock?.let { if (it.isHeld) it.release() }
        wakeLock = null
        super.onDestroy()
    }

    /** Returns false when Android refuses, for example once the time limit of [onTimeout] is used up. */
    internal fun goForeground(): Boolean {
        if (inForeground) return true
        val type = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
        } else {
            0
        }
        try {
            ServiceCompat.startForeground(this, NOTIFICATION_ID, buildNotification(), type)
            inForeground = true
            notificationManager().cancel(PAUSED_NOTIFICATION_ID)
        } catch (refused: IllegalStateException) {
            DebugLog.addError("download service refused", refused)
        }
        return inForeground
    }

    private fun finish() {
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
        inForeground = false
        showPaused()
        stopSelf()
    }

    private fun showPaused() {
        val paused = DownloadQueue.pausedJobs()
        val waiting = DownloadQueue.waitingForWifi()
        val notification = when {
            DownloadQueue.isAppInForeground() -> null
            waiting.isNotEmpty() -> notificationPresenter.buildWaitingForWifi(waiting)
            else -> paused.takeIf { it.isNotEmpty() }?.let(notificationPresenter::buildPaused)
        }
        if (notification != null) notificationManager().notify(PAUSED_NOTIFICATION_ID, notification)
        else notificationManager().cancel(PAUSED_NOTIFICATION_ID)
    }

    private fun buildNotification(): Notification =
        notificationPresenter.build(DownloadQueue.activeJob(), DownloadQueue.queuedCount())

    companion object {
        fun start(context: Context) {
            val intent = Intent(context, DownloadService::class.java)
            // Fails only when Android forbids a background start; the queue still runs, it just
            // loses the process protection.
            runCatching { ContextCompat.startForegroundService(context, intent) }
        }
    }
}
