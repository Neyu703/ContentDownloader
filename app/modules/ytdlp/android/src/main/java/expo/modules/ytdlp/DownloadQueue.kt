package expo.modules.ytdlp

import android.app.ActivityManager
import android.content.Context
import android.util.Log
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLException
import com.yausername.youtubedl_android.YoutubeDLRequest
import expo.modules.ytdlp.platforms.PLAYLIST_PAGE_SIZE
import expo.modules.ytdlp.platforms.Platform
import expo.modules.ytdlp.platforms.audioExt
import expo.modules.ytdlp.platforms.buildRequestFrom
import expo.modules.ytdlp.platforms.chaptersFile
import expo.modules.ytdlp.platforms.PlaylistCapablePlatform
import expo.modules.ytdlp.platforms.describeErrorRaw
import expo.modules.ytdlp.platforms.describeFailure
import expo.modules.ytdlp.platforms.detectPlatform
import expo.modules.ytdlp.platforms.searchOn
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URI
import java.util.UUID
import java.util.concurrent.TimeUnit

private const val TAG = "YtdlpQueue"

private const val OUTPUT_DIR_NAME = "ytdlp"
private const val BYTES_PER_MB = 1024.0 * 1024.0

private val LOADING_PHASES = setOf(JobPhase.QUEUED, JobPhase.FETCHING_INFO, JobPhase.DOWNLOADING, JobPhase.WAITING)
/** A start this much after its time counts as late. */
private const val LATE_AFTER_MS = 5 * 60_000L

/** Android counts the wait in its own time: after a correction of the clock it may wake a little early. */
private const val EARLY_MS = 60_000L
private val PAUSABLE_PHASES = LOADING_PHASES + JobPhase.WAITING_FOR_WIFI
private val DAY_MS = TimeUnit.DAYS.toMillis(1)

/** What yt-dlp calls a video that it found nothing about, usually because it does not exist. */
private val PLACEHOLDER_TITLE = Regex("\\w+ video #\\S+")

/** Where downloads are loaded to. */
internal fun outputDirectory(context: Context) = File(context.cacheDir, OUTPUT_DIR_NAME)

/** What yt-dlp has not finished writing of a download; picture and sound can come in a file each. */
internal fun recordingParts(directory: File, jobId: String): List<File> =
    directory.listFiles().orEmpty().filter { it.name.startsWith("$jobId.") && it.extension == "part" }.sorted()

internal val MIME_TYPES = mapOf(
    "mp3" to "audio/mpeg",
    "m4a" to "audio/mp4",
    "opus" to "audio/ogg",
    "flac" to "audio/flac",
    "mp4" to "video/mp4",
    "gif" to "image/gif"
)

/** What yt-dlp says when the source refuses to go on in the middle of a file; it then starts from the beginning. */
private const val UNABLE_TO_RESUME = "unable to resume"

private val CONVERTING_MARKS =
    listOf("[ExtractAudio]", "[ffmpeg]", "[VideoConvertor] Converting", "[ModifyChapters] Removing", "[ModifyChapters] Re-encoding")

/** Whether only SponsorBlock did not answer; yt-dlp then finishes the file and reports a failure all the same. */
private fun isOnlySponsorBlockMissing(error: YoutubeDLException): Boolean {
    val errors = nonEmptyTrimmedLines(error.message.orEmpty()).filter { it.startsWith("ERROR:") }
    return errors.isNotEmpty() && errors.all { "SponsorBlock" in it }
}

/** Total download attempts per job (including the first try) before a transient failure gives up. Mirrors MAX_ATTEMPTS in server/platforms/BasePlatform.ts. */
private const val MAX_ATTEMPTS = 3
private const val RETRY_DELAY_MS = 2000L
private const val CONNECTION_TIMEOUT_MS = 5000
private const val HTTP_PORT = 80
private const val HTTPS_PORT = 443
/** Asked for updates of yt-dlp anyway, so it tells whether the phone is online at all. */
private const val REFERENCE_HOST = "github.com"

/** Whether a connection to this port can be opened. Faked by tests. */
internal var connects: (host: String, port: Int) -> Boolean = { host, port ->
    runCatching { Socket().use { it.connect(InetSocketAddress(host, port), CONNECTION_TIMEOUT_MS) } }.isSuccess
}

/**
 * Whether the site behind [url] can be reached or the phone is online at all, which Android itself does not know.
 * A site that does not answer while others do is no reason to wait. Mirrors canReach() in server/connection.ts.
 */
internal fun canReach(url: String): Boolean {
    val isSiteThere = runCatching {
        val address = URI(url)
        val defaultPort = if (address.scheme.equals("http", ignoreCase = true)) HTTP_PORT else HTTPS_PORT
        connects(address.host, if (address.port == -1) defaultPort else address.port)
    }.getOrDefault(false)
    return isSiteThere || connects(REFERENCE_HOST, HTTPS_PORT)
}

/**
 * Owns every download, independent of whether any UI is attached. Lives in the application process,
 * kept alive by [DownloadService] while work is pending, so downloads survive leaving the app.
 */
object DownloadQueue {
    internal var engine: YtdlpEngine = RealYtdlpEngine()
    internal var tools: ToolInstaller = AssetToolInstaller()

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val setupMutex = Mutex()
    private val lock = Any()

    /** Keeps the writes of the list in order, so that [lock] is free while they run. Never taken while holding [lock]. */
    private val storeLock = Any()

    /** Whether an activity of the app is visible; a foreground service alone does not count. Faked by tests. */
    internal var isAppInForeground: () -> Boolean = ::hasVisibleActivity

    internal fun hasVisibleActivity(): Boolean {
        val state = ActivityManager.RunningAppProcessInfo()
        ActivityManager.getMyMemoryState(state)
        return state.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
    }

    /** Faked by tests. */
    internal var isOnline: (url: String) -> Boolean = ::canReach
    internal var connectionCheckDelayMs = 5000L

    /** Faked by tests. */
    internal var isOnWifi: (Context) -> Boolean = WifiConnection::isThere

    /** Waiting downloads start in the order of this list. */
    private val jobs = mutableListOf<DownloadJob>()

    /** Downloads that take up a slot, also while they are still coming to a stop. */
    private val runningIds = mutableSetOf<String>()
    private val coroutines = mutableMapOf<String, kotlinx.coroutines.Job>()

    /** Set by [restore], which comes before anything that changes the list. */
    @Volatile
    private var storeContext: Context? = null

    @Volatile
    var setupPhase: SetupPhase = SetupPhase.IDLE
        private set

    @Volatile
    var setupMessage: String = ""
        private set

    @Volatile
    var ytdlpVersion: String? = null
        private set

    /** What kept the last update of yt-dlp from working. */
    @Volatile
    private var engineFailure: String? = null

    /** Bumped on every state change; collectors re-read [snapshot]. StateFlow conflates for us. */
    private val _revision = MutableStateFlow(0L)
    val revision: StateFlow<Long> = _revision.asStateFlow()

    @Volatile
    var setupMessageParams: Map<String, Any?>? = null
        private set

    fun snapshot(): Map<String, Any?> {
        val list = synchronized(lock) { jobs.map { it.toMap() } }
        return mapOf(
            "setup" to mapOf(
                "phase" to setupPhase.jsName,
                "message" to setupMessage,
                "messageParams" to setupMessageParams,
                "ytdlpVersion" to ytdlpVersion
            ),
            "jobs" to list
        )
    }

    /**
     * Brings back the downloads of the last run, once per process, and deletes files in the output folder
     * that belong to none of them. Those that wait for Wi-Fi go on if it is there, and broken off recordings
     * are made into files.
     */
    fun restore(context: Context) {
        val appContext = context.applicationContext
        synchronized(lock) {
            if (storeContext != null) return
            storeContext = appContext
            jobs.addAll(0, JobStore.load(appContext))
            val keptPaths = jobs.mapNotNull { it.filePath }.toSet()
            val unfinished = jobs.filter { it.phase.isOnHold || it.hasRecording }
            outputDirectory(appContext).listFiles()
                ?.filter { it.isFile && it.absolutePath !in keptPaths && unfinished.none { job -> job.hasStarted(it) } }
                ?.forEach { it.delete() }
        }
        cleanUp(appContext)
        touch()
        val hasWork = synchronized(lock) {
            jobs.any { it.phase == JobPhase.WAITING_FOR_WIFI || it.phase == JobPhase.SCHEDULED || it.hasRecording }
        }
        if (hasWork) startWaiting(appContext)
    }

    /**
     * Removes the finished downloads that are older than [CleanUpPreference] allows. What was saved stays where it is.
     * Not done as soon as the setting changes, so that a slip of the finger costs nothing.
     */
    private fun cleanUp(context: Context) {
        val days = CleanUpPreference.get(context)
        if (days == 0) return
        val oldest = System.currentTimeMillis() - days * DAY_MS
        val outdated = synchronized(lock) { jobs.filter { it.phase.isFinished && (it.finishedAt ?: it.updatedAt) < oldest } }
        if (outdated.isEmpty()) return
        outdated.forEach { discard(it.id) }
        persist()
        touch()
        DebugLog.add("cleaned up ${outdated.size} downloads older than $days days")
    }

    private fun persist() {
        val context = storeContext ?: return
        synchronized(storeLock) { JobStore.save(context, synchronized(lock) { jobs.toList() }) }
    }

    fun hasPendingWork(): Boolean {
        val busySetup = setupPhase == SetupPhase.PREPARING || setupPhase == SetupPhase.UPDATING
        val busyJobs = synchronized(lock) { jobs.any { !it.phase.isFinished && !it.phase.isOnHold } }
        return busySetup || busyJobs
    }

    fun activeJob(): DownloadJob? = synchronized(lock) {
        jobs.firstOrNull { it.phase != JobPhase.QUEUED && !it.phase.isOnHold && !it.phase.isFinished }
    }

    fun pausedJobs(): List<DownloadJob> = synchronized(lock) { jobs.filter { it.phase == JobPhase.PAUSED } }

    fun waitingForWifi(): List<DownloadJob> = synchronized(lock) { jobs.filter { it.phase == JobPhase.WAITING_FOR_WIFI } }

    fun queuedCount(): Int = synchronized(lock) { jobs.count { it.phase == JobPhase.QUEUED } }

    /**
     * Unpacks Python/ffmpeg and pulls the newest yt-dlp from the nightly channel. Safe to call
     * repeatedly, the real work happens once per process.
     */
    suspend fun prepare(context: Context) {
        val appContext = context.applicationContext
        DebugLog.logDeviceInfoOnce(appContext)
        setupMutex.withLock {
            if (setupPhase == SetupPhase.READY) return
            try {
                setSetup(SetupPhase.PREPARING, "setup.preparing")
                tools.install(appContext)
                engine.init(appContext)
                ytdlpVersion = engine.version(appContext)
                DebugLog.add("yt-dlp version: ${ytdlpVersion ?: "unknown"}")

                setSetup(SetupPhase.UPDATING, "setup.updating")
                pullNewestEngine(appContext)

                setSetup(SetupPhase.READY, "setup.ready", mapOf("version" to (ytdlpVersion ?: "?")))
            } catch (error: Throwable) {
                DebugLog.addError("setup failed", error)
                val (key, params) = describeFailure(error, hasCookies = false)
                setSetup(SetupPhase.FAILED, key, params)
                throw error
            }
        }
    }

    /** Without a connection, or with GitHub out of reach, the yt-dlp from before goes on working. */
    private fun pullNewestEngine(appContext: Context) {
        try {
            engine.updateYoutubeDL(appContext, YoutubeDL.UpdateChannel.NIGHTLY)
            ytdlpVersion = engine.version(appContext)
            EngineUpdate.rememberSuccess(appContext)
            engineFailure = null
        } catch (updateError: Throwable) {
            tools.restoreYtdlp(appContext)
            Log.w(TAG, "yt-dlp update skipped", updateError)
            DebugLog.addError("yt-dlp update skipped (the version from before is still used)", updateError)
            engineFailure = describeErrorRaw(updateError)
        }
    }

    fun engineStatus(context: Context): Map<String, Any?> = mapOf(
        "version" to ytdlpVersion,
        "updatedAt" to EngineUpdate.lastSuccess(context.applicationContext)?.toDouble(),
        "error" to engineFailure?.let { "errors.engineUpdateFailed" },
        "errorParams" to engineFailure?.let { mapOf("raw" to it) }
    )

    /** Looks for a newer yt-dlp right now. New downloads wait until that is over, running ones would lose the files under their feet. */
    suspend fun updateEngine(context: Context): Map<String, Any?> = withContext(Dispatchers.IO) {
        val appContext = context.applicationContext
        prepare(appContext)
        setupMutex.withLock {
            check(synchronized(lock) { runningIds.isEmpty() }) { "errors.engineBusy" }
            pullNewestEngine(appContext)
        }
        engineStatus(appContext)
    }

    fun enqueue(
        context: Context,
        url: String,
        format: String,
        quality: String,
        groupId: String? = null,
        groupTitle: String? = null,
        metadata: JobMetadata? = null,
        options: DownloadOptions = DownloadOptions(),
        startAt: Long? = null
    ): String {
        val appContext = context.applicationContext
        restore(appContext)
        cleanUp(appContext)
        val job = DownloadJob(UUID.randomUUID().toString(), normalizeUrl(url), format, quality, groupId, groupTitle, options = options)
        // Known from a playlist or a preview.
        metadata?.let { applyMetadata(job, it) }
        if (startAt != null && startAt > System.currentTimeMillis()) {
            job.phase = JobPhase.SCHEDULED
            job.scheduledAt = startAt
        }
        synchronized(lock) { jobs.add(job) }
        startWaiting(appContext)
        return job.id
    }

    /** Starts what may start now, and keeps the app alive for it. */
    internal fun startWaiting(context: Context) {
        val appContext = context.applicationContext
        sortBySchedule(appContext)
        sortByConnection(appContext)
        if (hasPendingWork()) DownloadService.start(appContext)
        startNext(appContext)
    }

    /** Lines up the scheduled ones that are due and asks to be woken for the others. */
    private fun sortBySchedule(context: Context) {
        val now = System.currentTimeMillis()
        val later = synchronized(lock) {
            val scheduled = jobs.filter { it.phase == JobPhase.SCHEDULED }
            val (due, later) = scheduled.partition { it.scheduledAt!! <= now + EARLY_MS }
            due.forEach { job ->
                job.phase = JobPhase.QUEUED
                job.isLate = now - job.scheduledAt!! > LATE_AFTER_MS
                job.updatedAt = now
            }
            later.map { it.id to it.scheduledAt!! }
        }
        later.forEach { (id, startAt) -> ScheduleAlarm.set(context, id, startAt) }
    }

    /** Moves the start of a scheduled download, or starts it now with null. Does nothing to one that has started. */
    fun schedule(context: Context, id: String, startAt: Long?) {
        val appContext = context.applicationContext
        restore(appContext)
        synchronized(lock) {
            val job = jobs.firstOrNull { it.id == id && it.phase == JobPhase.SCHEDULED } ?: return
            if (startAt == null) job.phase = JobPhase.QUEUED
            job.scheduledAt = startAt ?: job.scheduledAt
            job.updatedAt = System.currentTimeMillis()
        }
        ScheduleAlarm.cancel(appContext, id)
        startWaiting(appContext)
    }

    /** With [WifiOnlyPreference] and no Wi-Fi, downloads stop and keep what they have loaded; with it, they line up again. */
    private fun sortByConnection(context: Context) {
        val isWifiOnly = WifiOnlyPreference.get(context)
        if (isWifiOnly) WifiConnection.watch(context) { startWaiting(context) }
        val isAllowed = !isWifiOnly || isOnWifi(context)
        val held = mutableListOf<DownloadJob>()
        synchronized(lock) {
            for (job in jobs) {
                val mayLoad = isAllowed || job.isMobileDataAllowed || job.hasRecording
                if (mayLoad && job.phase == JobPhase.WAITING_FOR_WIFI) job.phase = JobPhase.QUEUED
                else if (!mayLoad && job.phase in LOADING_PHASES) held += job
                else continue
                job.updatedAt = System.currentTimeMillis()
            }
            held.forEach { stop(it, JobPhase.WAITING_FOR_WIFI) }
        }
        persist()
        touch()
        if (waitingForWifi().isNotEmpty()) WifiJobService.schedule(context)
    }

    fun setWifiOnly(context: Context, isOn: Boolean) {
        WifiOnlyPreference.set(context, isOn)
        startWaiting(context)
    }

    /** Loads this one right away, over whatever connection there is. */
    fun allowMobileData(context: Context, id: String) {
        synchronized(lock) { jobs.firstOrNull { it.id == id } }?.isMobileDataAllowed = true
        startWaiting(context)
    }

    /** Fills the free slots with the first waiting downloads. */
    private fun startNext(context: Context) {
        synchronized(lock) {
            jobs.filter { it.phase == JobPhase.QUEUED && it.id !in runningIds }
                .take((ParallelPreference.get(context) - runningIds.size).coerceAtLeast(0))
                .forEach { job ->
                    runningIds.add(job.id)
                    val run = scope.launch(start = CoroutineStart.LAZY) { runJob(context, job) }
                    // Not a finally inside: one that is cancelled before its first step never gets there, and kept its slot.
                    run.invokeOnCompletion {
                        synchronized(lock) { runningIds.remove(job.id) }
                        startNext(context)
                    }
                    coroutines[job.id] = run
                    run.start()
                }
        }
    }

    /** More of them start at once; with fewer, the running ones end first. */
    fun setParallel(context: Context, count: Int) {
        ParallelPreference.set(context, count)
        startNext(context.applicationContext)
    }

    /**
     * Stops a download but keeps what it has loaded, and gives its slot to the next one. Converting is left
     * alone: it would have to start all over. A live stream goes on without us, so what there is of it becomes the file.
     */
    fun pause(id: String) {
        synchronized(lock) {
            val job = jobs.firstOrNull { it.id == id } ?: return
            if (job.phase !in PAUSABLE_PHASES) return
            stop(job, JobPhase.PAUSED)
        }
        persist()
        touch()
    }

    /** Called with [lock] held. */
    private fun stop(job: DownloadJob, phase: JobPhase) {
        if (job.isLive && job.phase == JobPhase.DOWNLOADING) {
            // Not advance(), which stores the list; the caller does that once the lock is free.
            job.phase = JobPhase.CONVERTING
            job.updatedAt = System.currentTimeMillis()
            DebugLog.add("job ${job.id} -> ${job.phase.jsName}")
            scope.launch { signalProcessesOf(job.id, INTERRUPT) }
            return
        }
        job.isPauseRequested = job.id in runningIds || (job.phase != JobPhase.QUEUED && !job.phase.isOnHold)
        job.phase = phase
        job.etaSeconds = null
        stopProcesses(job.id)
    }

    /** yt-dlp goes first, or it would answer the end of its ffmpeg with another attempt. Alone, ffmpeg would go on loading. */
    private fun stopProcesses(id: String) {
        scope.launch {
            runCatching { engine.destroyProcessById(id) }
            signalProcessesOf(id, KILL)
        }
    }

    /** Lines a paused download up again; yt-dlp goes on where it stopped if the source allows it. */
    fun resume(context: Context, id: String) {
        val appContext = context.applicationContext
        restore(appContext)
        synchronized(lock) {
            val job = jobs.firstOrNull { it.id == id && it.phase == JobPhase.PAUSED } ?: return
            job.phase = JobPhase.QUEUED
            job.updatedAt = System.currentTimeMillis()
        }
        startWaiting(appContext)
    }

    fun pauseAll() {
        // The waiting ones first, or they would take the slots that become free.
        val ids = synchronized(lock) { jobs.sortedByDescending { it.phase == JobPhase.QUEUED }.map { it.id } }
        ids.forEach { pause(it) }
    }

    fun resumeAll(context: Context) {
        restore(context.applicationContext)
        pausedJobs().forEach { resume(context, it.id) }
    }

    /** Makes a waiting download the next one to start. */
    fun moveToFront(id: String) {
        synchronized(lock) {
            val job = jobs.firstOrNull { it.id == id && it.phase == JobPhase.QUEUED } ?: return
            val front = jobs.indexOfFirst { it.phase == JobPhase.QUEUED }
            jobs.remove(job)
            jobs.add(front, job)
        }
        persist()
        touch()
    }

    /**
     * Lists one page of a playlist's entries (1-indexed, inclusive range), without downloading
     * anything. Throws if the URL isn't a supported platform, or the platform doesn't support
     * playlists at all.
     */
    suspend fun getPlaylistInfo(
        context: Context,
        url: String,
        start: Int = 1,
        count: Int = PLAYLIST_PAGE_SIZE
    ): Map<String, Any?> = withContext(Dispatchers.IO) {
        val platform = detectPlatform(url) ?: throw IllegalArgumentException("errors.invalidUrl")
        if (platform !is PlaylistCapablePlatform) throw IllegalArgumentException("errors.playlistNotSupported")
        prepare(context.applicationContext)
        platform.fetchPlaylistInfo(start, count, CookiesStore.path(context.applicationContext))
    }

    /** The videos or tracks a site finds for a text. */
    suspend fun search(context: Context, site: String, query: String): Any? = withContext(Dispatchers.IO) {
        prepare(context.applicationContext)
        searchOn(site, query).fetchPlaylistInfo(cookiesPath = CookiesStore.path(context.applicationContext))["entries"]
    }

    fun cancel(id: String) = cancelWhere { it.id == id }

    fun cancelAll() = cancelWhere { true }

    /** All of them at once, or a waiting one would start in the slot of the one before. */
    private fun cancelWhere(isMeant: (DownloadJob) -> Boolean) {
        val now = System.currentTimeMillis()
        val running: Set<String>
        val cancelled = synchronized(lock) {
            running = runningIds.toSet()
            jobs.filter { isMeant(it) && !it.phase.isFinished }.onEach { job ->
                job.phase = JobPhase.CANCELLED
                job.finishedAt = now
                job.updatedAt = now
                // Removed immediately rather than left sitting in the list until "Fertige entfernen".
                jobs.remove(job)
            }
        }
        if (cancelled.isEmpty()) return
        for (job in cancelled) {
            // Only a running one has processes; one that has not started yet is stopped by cancelling its coroutine.
            if (job.id in running) stopProcesses(job.id)
            synchronized(lock) { coroutines.remove(job.id) }?.cancel()
            storeContext?.let { ScheduleAlarm.cancel(it, job.id) }
            // Of a paused one no run is left that would clean up.
            storeContext?.let { deletePartialFiles(it, job) }
        }
        persist()
        touch()
    }

    /** What the files of the downloads take up, and what is left where they are loaded to. */
    fun storage(context: Context): Map<String, Double> {
        val files = File(context.cacheDir, OUTPUT_DIR_NAME).listFiles().orEmpty().filter { it.isFile }
        return mapOf(
            "usedMB" to files.sumOf { it.length() } / BYTES_PER_MB,
            "freeMB" to context.cacheDir.usableSpace / BYTES_PER_MB
        )
    }

    /** Dismisses a single finished (done/error/cancelled) job together with its file, e.g. right before retrying it. No-op for an active job. */
    fun removeIfFinished(id: String) {
        if (!discard(id)) return
        persist()
        touch()
    }

    /** [removeIfFinished] without making it known, for several in a row; false if there was nothing to remove. */
    private fun discard(id: String): Boolean {
        val removed = synchronized(lock) {
            jobs.firstOrNull { it.id == id && it.phase.isFinished }?.also { jobs.remove(it) }
        } ?: return false
        // Only the copy in the app's own storage; what was saved lies somewhere else.
        removed.filePath?.let { File(it).delete() }
        // Its buttons would lead to that file. The one of a playlist stands for the others too.
        if (removed.groupId == null) storeContext?.notificationManager()?.cancel(EndNotification.idOf(removed))
        return true
    }

    internal suspend fun runJob(context: Context, job: DownloadJob) {
        synchronized(lock) {
            if (job.phase != JobPhase.QUEUED) return
            job.isPauseRequested = false
        }
        var platform: Platform? = null
        val startedAt = System.currentTimeMillis()
        DebugLog.add("=== DOWNLOAD job=${job.id} url=${job.url} format=${job.format} quality=${job.quality} yt-dlp=${ytdlpVersion ?: "unknown"} ===")
        try {
            platform = detectPlatform(job.url) ?: throw IllegalArgumentException("errors.invalidUrl")
            prepare(context)
            if (job.shouldStop) return

            job.startedAt = System.currentTimeMillis()
            val ext = if (job.format == "audio") audioExt(job.quality) else "mp4"
            job.ext = ext
            val outputDir = outputDirectory(context).apply { mkdirs() }
            // A broken off recording is all there is to get, so nothing is asked of the site.
            if (job.hasRecording) finishBrokenRecording(job, outputDir, ext)
            else if (!download(context, platform, job, outputDir, ext)) return
            if (job.options.asGif) convertToGif(context, job)
            if (job.options.evenLoudness && job.format == "audio") evenOutLoudness(context, job)
            val tracks = if (job.options.splitChapters) splitIntoTracks(context, job, outputDir) else emptyList()
            val results = tracks.ifEmpty { listOf(job) }
            results.forEach { saveAutomatically(context, it, job) }
            if (tracks.isNotEmpty()) replaceInList(job, tracks)
            advance(job, JobPhase.DONE)
            if (job.phase == JobPhase.CANCELLED) {
                // cancel() already removed this job from the list, so nothing else would delete the finished file.
                results.forEach { result -> result.filePath?.let { runCatching { File(it).delete() } } }
                return
            }
            announceEnd(context, results.last())
            val sizeBytes = job.filePath?.let { runCatching { File(it).length() }.getOrNull() }
            DebugLog.add("=== RESULT job=${job.id}: SUCCESS after ${elapsedSeconds(startedAt)}s, file=${job.filePath} size=${sizeBytes ?: "unknown"} bytes ===")
        } catch (stopped: YoutubeDL.CanceledException) {
            if (!job.isPauseRequested) advance(job, JobPhase.CANCELLED)
        } catch (cancelled: CancellationException) {
            advance(job, JobPhase.CANCELLED)
            throw cancelled
        } catch (error: Throwable) {
            // Stopping can look like a failure; whatever it was shows again after resuming.
            if (job.isPauseRequested) return
            Log.e(TAG, "job ${job.id} failed", error)
            DebugLog.addError("job ${job.id} (${job.url}) failed", error)
            DebugLog.add("=== RESULT job=${job.id}: FAILED after ${elapsedSeconds(startedAt)}s ===")
            val (key, params) = platform?.describeError(error, CookiesStore.path(context) != null)
                ?: ("errors.raw" to mapOf("raw" to describeErrorRaw(error)))
            job.error = key
            job.errorParams = params
            advance(job, JobPhase.ERROR)
            announceEnd(context, job)
        } finally {
            synchronized(lock) { coroutines.remove(job.id) }
            if (job.phase.isFinished) {
                if (job.finishedAt == null) job.finishedAt = System.currentTimeMillis()
                deletePartialFiles(context, job)
            }
            touch()
        }
    }

    /** Looks up what is still unknown and loads the file; false if the download was stopped before it began. */
    private suspend fun download(
        context: Context, platform: Platform, job: DownloadJob, outputDir: File, ext: String
    ): Boolean {
        val cookiesPath = CookiesStore.path(context)
        advance(job, JobPhase.FETCHING_INFO)
        // Only a preview knows the channel too, and it has already asked everything there is to know.
        val needsDate = "date" in job.options.nameParts && job.uploadDate == null
        if (job.title == null || job.uploader == null || needsDate) {
            val found = whenOnline(job) { platform.fetchMetadata(job, cookiesPath) }
            // A clip was named after its times, and has a length of its own.
            applyMetadata(job, if (job.options.clip == null) found else found.copy(title = job.title ?: found.title, duration = job.duration))
        }
        DebugLog.add("job ${job.id}: title=\"${job.title}\"")
        if (job.shouldStop) return false

        advance(job, JobPhase.DOWNLOADING)
        downloadWithRetry(platform, job, outputDir, ext, cookiesPath)
        return true
    }

    /** Pausing and cancelling end a download, which is no failure of it. */
    private fun isStop(error: Throwable): Boolean = error is YoutubeDL.CanceledException || error is CancellationException

    /**
     * Runs [attempt]. If it fails while the phone is offline, it waits until that is over and tries again,
     * however long that takes.
     */
    private suspend fun <T> whenOnline(job: DownloadJob, attempt: suspend () -> T): T {
        while (true) {
            // Nothing is running yet that pausing or cancelling could have stopped.
            if (job.shouldStop) throw YoutubeDL.CanceledException()
            try {
                return attempt()
            } catch (error: Throwable) {
                if (isStop(error) || job.shouldStop || isOnline(job.url)) throw error
                DebugLog.add("job ${job.id}: no connection: ${describeErrorRaw(error)}")
            }
            val phase = job.phase
            advance(job, JobPhase.WAITING)
            while (!isOnline(job.url)) {
                delay(connectionCheckDelayMs)
                if (job.shouldStop) throw YoutubeDL.CanceledException()
            }
            advance(job, phase)
        }
    }

    /** yt-dlp names everything it writes after the job. */
    private fun DownloadJob.hasStarted(file: File): Boolean = file.name.startsWith("$id.")

    /** What still has the name of the job is left over, unless it is the result. */
    private fun deletePartialFiles(context: Context, job: DownloadJob) {
        File(context.cacheDir, OUTPUT_DIR_NAME).listFiles()
            ?.filter { job.hasStarted(it) && it.absolutePath != job.filePath }
            ?.forEach { it.delete() }
    }

    /** Shows a text of the app in place of the last output of yt-dlp. */
    private fun showStatus(job: DownloadJob, key: String, params: Map<String, Any?>? = null) {
        job.lastLineKey = key
        job.lastLineParams = params
        touch()
    }

    private fun convertToGif(context: Context, job: DownloadJob) {
        advance(job, JobPhase.CONVERTING)
        showStatus(job, "job.makingGif")
        val video = File(job.filePath!!)
        job.filePath = null
        val gif = File(video.parentFile, "${video.nameWithoutExtension}.gif")
        try {
            MediaFiles.convertToGif(context, video, gif)
            if (job.shouldStop) throw YoutubeDL.CanceledException()
        } catch (error: Throwable) {
            gif.delete()
            throw error
        } finally {
            video.delete()
        }
        job.filePath = gif.absolutePath
        job.ext = "gif"
        job.lastLineKey = null
    }

    /** The file is good without it too, so a failure is only noted down. */
    private fun evenOutLoudness(context: Context, job: DownloadJob) {
        advance(job, JobPhase.CONVERTING)
        showStatus(job, "job.eveningLoudness")
        try {
            DebugLog.add("job ${job.id}: loudness changed by ${MediaFiles.evenOutLoudness(context, File(job.filePath!!), job.quality)} dB")
        } catch (error: Exception) {
            DebugLog.addError("job ${job.id}: loudness left as it is", error)
        }
        job.lastLineKey = null
    }

    /**
     * Makes one finished download per chapter, which are to take the place of [job] in the list under a heading
     * like a playlist's. Returns none if there is nothing to split.
     */
    private fun splitIntoTracks(context: Context, job: DownloadJob, outputDir: File): List<DownloadJob> {
        val chapters = MediaFiles.readChapters(chaptersFile(outputDir, job))
        DebugLog.add("job ${job.id}: splitting into ${chapters.size} chapters")
        if (chapters.size < 2) return emptyList()
        advance(job, JobPhase.CONVERTING)
        showStatus(job, "job.splitting", mapOf("count" to chapters.size))
        val whole = File(job.filePath!!)
        val tracks = mutableListOf<DownloadJob>()
        try {
            chapters.forEachIndexed { index, chapter ->
                if (job.shouldStop) throw YoutubeDL.CanceledException()
                tracks += createTrack(context, job, whole, chapter, (index + 1).toString().padStart(chapters.size.toString().length, '0'))
            }
        } catch (error: Throwable) {
            tracks.forEach { File(it.filePath!!).delete() }
            throw error
        } finally {
            whole.delete()
            job.filePath = null
        }
        return tracks
    }

    private fun replaceInList(job: DownloadJob, tracks: List<DownloadJob>) = synchronized(lock) {
        // Cancelled in the meantime, and no longer in the list.
        if (job.phase == JobPhase.CANCELLED) return@synchronized
        val place = jobs.indexOf(job)
        jobs.remove(job)
        jobs.addAll(place, tracks)
    }

    private fun createTrack(context: Context, job: DownloadJob, whole: File, chapter: Chapter, position: String): DownloadJob {
        val track = DownloadJob(
            UUID.randomUUID().toString(), job.url, job.format, job.quality, job.id, job.title, job.createdAt, job.options.copy(position = position)
        )
        applyMetadata(track, JobMetadata(chapter.title, job.thumbnail, job.uploader, chapter.end - chapter.start, job.uploadDate))
        val file = File(whole.parentFile, "${track.id}.${whole.extension}")
        val tags = mapOf("title" to chapter.title, "album" to job.title.orEmpty(), "track" to position.toInt().toString())
        try {
            MediaFiles.copyWithTags(context, whole, file, tags, chapter)
        } catch (error: Throwable) {
            file.delete()
            throw error
        }
        val name = FileNaming.compose(track, chapter.title, if (job.format == "video") FileNaming.readResolution(file) else null)
        track.filePath = FileNaming.renameToTitledFile(file, name, whole.extension).absolutePath
        track.ext = job.ext
        track.progress = 100.0
        track.phase = JobPhase.DONE
        track.finishedAt = System.currentTimeMillis()
        track.updatedAt = track.finishedAt!!
        return track
    }

    /** [running] is the download that [job] belongs to, which can still be cancelled. */
    private fun saveAutomatically(context: Context, job: DownloadJob, running: DownloadJob) {
        val isWanted = job.options.isAlwaysSaved || AutoSavePreference.get(context)
        if (running.phase != JobPhase.CANCELLED && isWanted) saveFile(context, job, running)
    }

    /** Saves the finished download with this id, under [filename] if the user has chosen one. Throws if that fails. */
    fun save(context: Context, id: String, filename: String?) {
        val job = synchronized(lock) { jobs.firstOrNull { it.id == id && it.phase == JobPhase.DONE } } ?: error("errors.fileGone")
        saveFile(context, job, filename = filename)?.let { throw it }
    }

    /** Saves the finished file, remembers whether and where, and returns what kept it from working. */
    internal fun saveFile(context: Context, job: DownloadJob, running: DownloadJob = job, filename: String? = null): Throwable? {
        var failure: Throwable? = null
        try {
            val file = File(job.filePath!!)
            val uri = MediaStoreSaver.saveToDownloads(context, file.path, filename ?: file.name, MIME_TYPES.getValue(file.extension), job.options.subfolder) {
                running.phase == JobPhase.CANCELLED
            }
            job.saveError = null
            job.saveErrorParams = null
            job.savedTo = mapOf(
                "folder" to (job.options.subfolder ?: DownloadsFolderPreference.getUri(context)?.let { folderDisplayName(context, it) }),
                "uri" to uri
            )
        } catch (error: Throwable) {
            failure = error
            DebugLog.addError("job ${job.id}: not saved", error)
            val raw = describeErrorRaw(error)
            val isKey = raw.startsWith("errors.")
            job.saveError = if (isKey) raw else "errors.raw"
            job.saveErrorParams = if (isKey) null else mapOf("raw" to raw)
        }
        persist()
        touch()
        return failure
    }

    /** Says that a download has ended unless the app is on screen. A playlist is announced once, when its last job has ended. */
    private fun announceEnd(context: Context, job: DownloadJob) {
        if (isAppInForeground()) return
        val group = groupOf(job)
        if (group.all { it.phase.isFinished }) EndNotification(context).show(group)
    }

    /** All downloads of the same playlist, or just this one. */
    private fun groupOf(job: DownloadJob): List<DownloadJob> =
        if (job.groupId == null) listOf(job) else synchronized(lock) { jobs.filter { it.groupId == job.groupId } }

    /** The download with this id together with the rest of its playlist; empty if it is gone. */
    internal fun findGroup(id: String): List<DownloadJob> =
        synchronized(lock) { jobs.firstOrNull { it.id == id } }?.let(::groupOf).orEmpty()

    private fun applyMetadata(job: DownloadJob, metadata: JobMetadata) {
        job.title = metadata.title
        job.thumbnail = metadata.thumbnail
        job.uploader = metadata.uploader
        job.duration = metadata.duration
        job.uploadDate = metadata.uploadDate
        job.isLive = metadata.isLive
    }

    /** Title, picture, channel and length of a video before its download; [cancelLookup] ends it early. */
    suspend fun getVideoInfo(context: Context, url: String, requestId: String): Map<String, Any?> = withContext(Dispatchers.IO) {
        val platform = detectPlatform(url) ?: throw IllegalArgumentException("errors.invalidUrl")
        prepare(context.applicationContext)
        val lookup = DownloadJob(requestId, normalizeUrl(url), "video", "best")
        val metadata = try {
            platform.fetchMetadata(lookup, CookiesStore.path(context.applicationContext))
        } catch (error: Exception) {
            throw if (isOnline(lookup.url)) error else IllegalStateException("errors.noConnection")
        }
        if (PLACEHOLDER_TITLE.matches(metadata.title.orEmpty())) throw IllegalStateException("errors.videoGone")
        mapOf(
            "title" to metadata.title,
            "thumbnail" to metadata.thumbnail,
            "uploader" to metadata.uploader,
            "duration" to (metadata.duration ?: 0.0),
            "uploadDate" to metadata.uploadDate,
            "formats" to metadata.formats,
            "chapterCount" to metadata.chapterCount,
            "isLive" to metadata.isLive,
            "subtitles" to metadata.subtitles,
            "automaticCaptions" to metadata.automaticCaptions,
            "language" to metadata.language
        )
    }

    /** Saves the subtitles of a video as an SRT file and returns the address of the copy. */
    suspend fun saveSubtitles(context: Context, url: String, language: String, baseName: String): String = withContext(Dispatchers.IO) {
        val appContext = context.applicationContext
        val platform = detectPlatform(url) ?: throw IllegalArgumentException("errors.invalidUrl")
        prepare(appContext)
        val id = "subtitles-${UUID.randomUUID()}"
        try {
            val request = platform.subtitlesRequest(language, File(appContext.cacheDir, "$id.%(ext)s").path, CookiesStore.path(appContext))
            engine.executeQuery(request, id, System.currentTimeMillis() + QUERY_TIMEOUT_MS)
            val file = File(appContext.cacheDir, "$id.$language.srt")
            check(file.exists()) { "errors.subtitlesFailed" }
            MediaStoreSaver.saveToDownloads(appContext, file.path, "$baseName.$language.srt", "application/x-subrip")
        } finally {
            appContext.cacheDir.listFiles { file -> file.name.startsWith(id) }?.forEach { it.delete() }
        }
    }

    fun cancelLookup(requestId: String) {
        scope.launch { runCatching { engine.destroyProcessById(requestId) } }
    }

    /** Formats an elapsed duration since `startedAt` (ms epoch) as e.g. "1.8", for a debug-log line. */
    private fun elapsedSeconds(startedAt: Long): String =
        "%.1f".format((System.currentTimeMillis() - startedAt) / 1000.0)

    /**
     * Runs the actual yt-dlp download, verifies a file was produced, renames it to the video title,
     * and records the resulting path on the job. Throws on failure — the caller (runJob) handles
     * cancellation/error routing.
     */
    internal fun downloadAndFinalize(platform: Platform, job: DownloadJob, outputDir: File, ext: String, cookiesPath: String? = null) {
        val outputTemplate = File(outputDir, "${job.id}.%(ext)s").absolutePath
        val options = platform.requestOptions(job, outputTemplate, cookiesPath)
        val request = buildRequestFrom(job.url, options)
        DebugLog.add("job ${job.id}: command: yt-dlp ${ShellCommandFormatter.quoteCommand(options, job.url)}")
        val produced = File(outputDir, "${job.id}.$ext")
        // Ended before anything was recorded, and no second attempt may begin again.
        if (job.isLive && job.phase == JobPhase.CONVERTING) throw IllegalStateException("errors.noFileProduced")
        try {
            engine.execute(request, job.id, false) { progress, eta, line ->
                onOutput(job, progress, eta, line)
            }
        } catch (error: YoutubeDLException) {
            if (job.isLive && finishRecording(job, outputDir, produced)) {
                DebugLog.addError("job ${job.id}: recording broke off, kept what there is", error)
            } else if (!isOnlySponsorBlockMissing(error) || !produced.exists()) {
                throw error
            } else {
                DebugLog.add("job ${job.id}: SponsorBlock did not answer, nothing was cut out")
            }
        }

        nameFile(job, produced, ext)
    }

    private fun finishBrokenRecording(job: DownloadJob, outputDir: File, ext: String) {
        val produced = File(outputDir, "${job.id}.$ext")
        finishRecording(job, outputDir, produced)
        if (job.shouldStop) throw YoutubeDL.CanceledException()
        nameFile(job, produced, ext)
    }

    /** Takes over what was loaded as the result of the download; throws if there is nothing. */
    private fun nameFile(job: DownloadJob, produced: File, ext: String) {
        if (!produced.exists()) {
            throw IllegalStateException("errors.noFileProduced")
        }
        // yt-dlp names the file by job id (a UUID); rename it as the settings say so both the
        // share sheet and the save-to-Downloads flow offer a real, human filename.
        val name = FileNaming.compose(job, job.title ?: job.url, if (job.format == "video") FileNaming.readResolution(produced) else null)
        job.filePath = FileNaming.renameToTitledFile(produced, name, ext).absolutePath
        job.progress = 100.0
        job.etaSeconds = 0
    }

    /** Makes the wanted file of what yt-dlp has left behind of a live stream; false if that is nothing. */
    private fun finishRecording(job: DownloadJob, outputDir: File, target: File): Boolean {
        if (job.shouldStop) return false
        val parts = recordingParts(outputDir, job.id)
        if (parts.isEmpty()) return false
        advance(job, JobPhase.CONVERTING)
        MediaFiles.finishRecording(storeContext!!, parts, target, job.quality)
        parts.forEach { it.delete() }
        return true
    }

    /**
     * Runs [downloadAndFinalize], retrying up to MAX_ATTEMPTS times on a transient failure (e.g.
     * HTTP 403 / PO-token issues) with a fixed delay in between. Mirrors download()'s retry loop in
     * server/platforms/BasePlatform.ts. Cancellation always propagates immediately, never retried.
     */
    private suspend fun downloadWithRetry(platform: Platform, job: DownloadJob, outputDir: File, ext: String, cookiesPath: String?) {
        var attempt = 1
        // A bounded `for (attempt in 1..MAX_ATTEMPTS)` here would leave one line of the compiler's
        // own "loop completed normally" fallthrough that this function's own logic can never
        // actually reach (every path returns or throws) but that the compiler can't prove — a
        // permanent, unfixable coverage gap. `while (true)` has no such fallthrough: the compiler
        // knows it never completes normally, so every line here is genuinely reachable and tested.
        while (true) {
            DebugLog.add("--- job ${job.id}: attempt $attempt/$MAX_ATTEMPTS ---")
            if (attempt > 1) showStatus(job, "job.retrying", mapOf("attempt" to attempt, "maxAttempts" to MAX_ATTEMPTS))
            val attemptStartedAt = System.currentTimeMillis()
            try {
                whenOnline(job) { downloadAndFinalize(platform, job, outputDir, ext, cookiesPath) }
                return
            } catch (error: Throwable) {
                if (isStop(error)) throw error
                DebugLog.add(
                    "job ${job.id}: attempt $attempt/$MAX_ATTEMPTS failed after ${elapsedSeconds(attemptStartedAt)}s: ${describeErrorRaw(error)}"
                )
                if (attempt >= MAX_ATTEMPTS || !platform.isRetryableError(error)) throw error
                delay(RETRY_DELAY_MS)
                attempt++
            }
        }
    }

    internal fun onOutput(job: DownloadJob, progress: Float, eta: Long, line: String) {
        if (job.phase.isFinished || job.isPauseRequested) return

        val trimmed = line.trim()
        if (trimmed.isNotEmpty()) {
            job.lastLine = trimmed
            DebugLog.add("job ${job.id}: $trimmed")
            // A fresh raw output line means the job is actively progressing again — clear any
            // leftover "job.retrying" status key from downloadWithRetry() so it doesn't keep
            // masking real progress after a retry succeeds.
            job.lastLineKey = null
            job.lastLineParams = null
        }
        if (trimmed.contains(UNABLE_TO_RESUME, ignoreCase = true)) job.hasStartedOver = true
        if (progress >= 0f) job.progress = progress.toDouble()
        if (eta >= 0L) job.etaSeconds = eta

        // Video downloads emit two [download] passes before merging, so post-processing phases
        // must never fall back to DOWNLOADING.
        when {
            trimmed.contains("[Merger]") -> job.phase = JobPhase.MERGING
            CONVERTING_MARKS.any { it in trimmed } ->
                job.phase = JobPhase.CONVERTING
        }

        job.updatedAt = System.currentTimeMillis()
        touch()
    }

    internal fun advance(job: DownloadJob, phase: JobPhase) {
        synchronized(lock) {
            // Cancelled in the meantime, and no longer in the list.
            if (job.phase == JobPhase.CANCELLED) return
            // Paused in the meantime. A download that has ended all the same stays ended.
            if (job.isPauseRequested && !phase.isFinished) return
            job.phase = phase
        }
        job.updatedAt = System.currentTimeMillis()
        DebugLog.add("job ${job.id} -> ${phase.jsName}")
        persist()
        touch()
    }

    internal fun setSetup(phase: SetupPhase, messageKey: String, messageParams: Map<String, Any?>? = null) {
        setupPhase = phase
        setupMessage = messageKey
        setupMessageParams = messageParams
        DebugLog.add("setup -> ${phase.jsName}: $messageKey")
        touch()
    }

    internal fun touch() {
        // Two downloads report at once, and neither change may get lost.
        _revision.update { it + 1 }
    }
}
