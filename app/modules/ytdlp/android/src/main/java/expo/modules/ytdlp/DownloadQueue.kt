package expo.modules.ytdlp

import android.app.ActivityManager
import android.content.Context
import android.util.Log
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLRequest
import expo.modules.ytdlp.platforms.PLAYLIST_PAGE_SIZE
import expo.modules.ytdlp.platforms.Platform
import expo.modules.ytdlp.platforms.audioExt
import expo.modules.ytdlp.platforms.buildRequestFrom
import expo.modules.ytdlp.platforms.PlaylistCapablePlatform
import expo.modules.ytdlp.platforms.describeErrorRaw
import expo.modules.ytdlp.platforms.describeFailure
import expo.modules.ytdlp.platforms.detectPlatform
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import java.io.File
import java.util.UUID

private const val TAG = "YtdlpQueue"

/**
 * Downloads are network bound, the ffmpeg step is CPU bound. Two at a time keeps the device busy
 * without making every single download noticeably slower.
 */
private const val MAX_PARALLEL = 2

private const val OUTPUT_DIR_NAME = "ytdlp"

/** What yt-dlp calls a video that it found nothing about, usually because it does not exist. */
private val PLACEHOLDER_TITLE = Regex("\\w+ video #\\S+")

internal val MIME_TYPES = mapOf(
    "mp3" to "audio/mpeg",
    "m4a" to "audio/mp4",
    "opus" to "audio/ogg",
    "flac" to "audio/flac",
    "mp4" to "video/mp4"
)

/** Total download attempts per job (including the first try) before a transient failure gives up. Mirrors MAX_ATTEMPTS in server/platforms/BasePlatform.ts. */
private const val MAX_ATTEMPTS = 3
private const val RETRY_DELAY_MS = 2000L

/**
 * Owns every download, independent of whether any UI is attached. Lives in the application process,
 * kept alive by [DownloadService] while work is pending, so downloads survive leaving the app.
 */
object DownloadQueue {
    internal var engine: YtdlpEngine = RealYtdlpEngine()
    internal var tools: ToolInstaller = AssetToolInstaller()

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val slots = Semaphore(MAX_PARALLEL)
    private val setupMutex = Mutex()
    private val lock = Any()

    /** Whether an activity of the app is visible; a foreground service alone does not count. Faked by tests. */
    internal var isAppInForeground: () -> Boolean = ::hasVisibleActivity

    internal fun hasVisibleActivity(): Boolean {
        val state = ActivityManager.RunningAppProcessInfo()
        ActivityManager.getMyMemoryState(state)
        return state.importance <= ActivityManager.RunningAppProcessInfo.IMPORTANCE_FOREGROUND
    }

    private val jobs = mutableListOf<DownloadJob>()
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
     * that belong to none of them.
     */
    fun restore(context: Context) {
        val appContext = context.applicationContext
        synchronized(lock) {
            if (storeContext != null) return
            storeContext = appContext
            jobs.addAll(0, JobStore.load(appContext))
            val keptPaths = jobs.mapNotNull { it.filePath }.toSet()
            File(appContext.cacheDir, OUTPUT_DIR_NAME).listFiles()
                ?.filter { it.isFile && it.absolutePath !in keptPaths }
                ?.forEach { it.delete() }
        }
        touch()
    }

    private fun persist() {
        val context = storeContext ?: return
        synchronized(lock) { JobStore.save(context, jobs) }
    }

    fun hasPendingWork(): Boolean {
        val busySetup = setupPhase == SetupPhase.PREPARING || setupPhase == SetupPhase.UPDATING
        val busyJobs = synchronized(lock) { jobs.any { !it.phase.isFinished } }
        return busySetup || busyJobs
    }

    fun activeJob(): DownloadJob? = synchronized(lock) {
        jobs.firstOrNull { it.phase != JobPhase.QUEUED && !it.phase.isFinished }
    }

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
                try {
                    engine.updateYoutubeDL(appContext, YoutubeDL.UpdateChannel.NIGHTLY)
                    ytdlpVersion = engine.version(appContext)
                } catch (updateError: Throwable) {
                    // Offline or GitHub unreachable: the bundled binary still works.
                    tools.restoreYtdlp(appContext)
                    Log.w(TAG, "yt-dlp update skipped", updateError)
                    DebugLog.addError("yt-dlp update skipped (bundled binary still used)", updateError)
                }

                setSetup(SetupPhase.READY, "setup.ready", mapOf("version" to (ytdlpVersion ?: "?")))
            } catch (error: Throwable) {
                DebugLog.addError("setup failed", error)
                val (key, params) = describeFailure(error, hasCookies = false)
                setSetup(SetupPhase.FAILED, key, params)
                throw error
            }
        }
    }

    fun enqueue(
        context: Context,
        url: String,
        format: String,
        quality: String,
        groupId: String? = null,
        groupTitle: String? = null,
        metadata: JobMetadata? = null
    ): String {
        val appContext = context.applicationContext
        restore(appContext)
        val job = DownloadJob(UUID.randomUUID().toString(), normalizeUrl(url), format, quality, groupId, groupTitle)
        // Known from a playlist or a preview.
        metadata?.let { applyMetadata(job, it) }
        synchronized(lock) { jobs.add(job) }
        persist()
        touch()

        DownloadService.start(appContext)

        val coroutine = scope.launch {
            slots.withPermit { runJob(appContext, job) }
        }
        synchronized(lock) { coroutines[job.id] = coroutine }
        return job.id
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

    fun cancel(id: String) {
        val job = synchronized(lock) { jobs.firstOrNull { it.id == id } } ?: return
        if (job.phase.isFinished) return

        val now = System.currentTimeMillis()
        job.phase = JobPhase.CANCELLED
        job.finishedAt = now
        job.updatedAt = now

        // Kills the running yt-dlp process; a queued job is stopped by cancelling its coroutine.
        scope.launch { runCatching { engine.destroyProcessById(id) } }
        synchronized(lock) {
            coroutines.remove(id)?.cancel()
            // Removed immediately rather than left sitting in the list until "Fertige entfernen".
            jobs.remove(job)
        }
        persist()
        touch()
    }

    fun cancelAll() {
        val ids = synchronized(lock) { jobs.filter { !it.phase.isFinished }.map { it.id } }
        ids.forEach { cancel(it) }
    }

    /** Dismisses a single finished (done/error/cancelled) job, e.g. right before retrying it. No-op for an active job. */
    fun removeIfFinished(id: String) {
        val removed = synchronized(lock) {
            val job = jobs.firstOrNull { it.id == id && it.phase.isFinished } ?: return@synchronized false
            jobs.remove(job)
        }
        if (removed) {
            persist()
            touch()
        }
    }

    internal suspend fun runJob(context: Context, job: DownloadJob) {
        if (job.phase == JobPhase.CANCELLED) return
        var platform: Platform? = null
        val startedAt = System.currentTimeMillis()
        DebugLog.add("=== DOWNLOAD job=${job.id} url=${job.url} format=${job.format} quality=${job.quality} yt-dlp=${ytdlpVersion ?: "unknown"} ===")
        try {
            platform = detectPlatform(job.url) ?: throw IllegalArgumentException("errors.invalidUrl")
            prepare(context)
            if (job.phase == JobPhase.CANCELLED) return

            val cookiesPath = CookiesStore.path(context)
            job.startedAt = System.currentTimeMillis()
            advance(job, JobPhase.FETCHING_INFO)
            // Only a preview knows the channel too, and it has already asked everything there is to know.
            if (job.title == null || job.uploader == null) applyMetadata(job, platform.fetchMetadata(job, cookiesPath))
            DebugLog.add("job ${job.id}: title=\"${job.title}\"")
            if (job.phase == JobPhase.CANCELLED) return

            val ext = if (job.format == "audio") audioExt(job.quality) else "mp4"
            job.ext = ext
            val outputDir = File(context.cacheDir, OUTPUT_DIR_NAME).apply { mkdirs() }
            advance(job, JobPhase.DOWNLOADING)

            downloadWithRetry(platform, job, outputDir, ext, cookiesPath)
            if (job.phase == JobPhase.CANCELLED) {
                // cancel() already removed this job from the list, so nothing else would delete the finished file.
                job.filePath?.let { runCatching { File(it).delete() } }
                return
            }
            saveAutomatically(context, job)
            advance(job, JobPhase.DONE)
            announceEnd(context, job)
            val sizeBytes = job.filePath?.let { runCatching { File(it).length() }.getOrNull() }
            DebugLog.add("=== RESULT job=${job.id}: SUCCESS after ${elapsedSeconds(startedAt)}s, file=${job.filePath} size=${sizeBytes ?: "unknown"} bytes ===")
        } catch (cancelled: YoutubeDL.CanceledException) {
            advance(job, JobPhase.CANCELLED)
        } catch (cancelled: CancellationException) {
            advance(job, JobPhase.CANCELLED)
            throw cancelled
        } catch (error: Throwable) {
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
            if (job.finishedAt == null) job.finishedAt = System.currentTimeMillis()
            synchronized(lock) { coroutines.remove(job.id) }
            deletePartialFiles(context, job)
            touch()
        }
    }

    /** yt-dlp names everything it writes after the job; what still has that name is left over, unless it is the result. */
    private fun deletePartialFiles(context: Context, job: DownloadJob) {
        File(context.cacheDir, OUTPUT_DIR_NAME).listFiles()
            ?.filter { it.name.startsWith("${job.id}.") && it.absolutePath != job.filePath }
            ?.forEach { it.delete() }
    }

    private fun saveAutomatically(context: Context, job: DownloadJob) {
        if (AutoSavePreference.get(context)) saveFile(context, job)
    }

    /** Saves the finished file like a tap on its save button would, and remembers whether it worked. */
    internal fun saveFile(context: Context, job: DownloadJob) {
        try {
            val file = File(job.filePath!!)
            MediaStoreSaver.saveToDownloads(context, file.path, file.name, MIME_TYPES.getValue(file.extension))
            job.saveError = null
            job.saveErrorParams = null
            job.savedTo = mapOf("folder" to DownloadsFolderPreference.getUri(context)?.let { folderDisplayName(context, it) })
        } catch (error: Throwable) {
            DebugLog.addError("job ${job.id}: not saved", error)
            val raw = describeErrorRaw(error)
            val isKey = raw.startsWith("errors.")
            job.saveError = if (isKey) raw else "errors.raw"
            job.saveErrorParams = if (isKey) null else mapOf("raw" to raw)
        }
        persist()
        touch()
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
    }

    /** Title, picture, channel and length of a video before its download; [cancelLookup] ends it early. */
    suspend fun getVideoInfo(context: Context, url: String, requestId: String): Map<String, Any?> = withContext(Dispatchers.IO) {
        val platform = detectPlatform(url) ?: throw IllegalArgumentException("errors.invalidUrl")
        prepare(context.applicationContext)
        val lookup = DownloadJob(requestId, normalizeUrl(url), "video", "best")
        val metadata = platform.fetchMetadata(lookup, CookiesStore.path(context.applicationContext))
        if (PLACEHOLDER_TITLE.matches(metadata.title.orEmpty())) throw IllegalStateException("errors.videoGone")
        mapOf(
            "title" to metadata.title,
            "thumbnail" to metadata.thumbnail,
            "uploader" to metadata.uploader,
            "duration" to (metadata.duration ?: 0.0)
        )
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
        engine.execute(request, job.id, false) { progress, eta, line ->
            onOutput(job, progress, eta, line)
        }

        val produced = File(outputDir, "${job.id}.$ext")
        if (!produced.exists()) {
            throw IllegalStateException("errors.noFileProduced")
        }
        // yt-dlp names the file by job id (a UUID); rename to the video title so both the
        // share sheet and the save-to-Downloads flow offer a real, human filename.
        job.filePath = FileNaming.renameToTitledFile(produced, job.title ?: job.url, ext).absolutePath
        job.progress = 100.0
        job.etaSeconds = 0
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
            if (attempt > 1) {
                job.lastLineKey = "job.retrying"
                job.lastLineParams = mapOf("attempt" to attempt, "maxAttempts" to MAX_ATTEMPTS)
                touch()
            }
            val attemptStartedAt = System.currentTimeMillis()
            try {
                downloadAndFinalize(platform, job, outputDir, ext, cookiesPath)
                return
            } catch (cancelled: YoutubeDL.CanceledException) {
                throw cancelled
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Throwable) {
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
        if (job.phase.isFinished) return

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
        if (progress >= 0f) job.progress = progress.toDouble()
        if (eta >= 0L) job.etaSeconds = eta

        // Video downloads emit two [download] passes before merging, so post-processing phases
        // must never fall back to DOWNLOADING.
        when {
            trimmed.contains("[Merger]") -> job.phase = JobPhase.MERGING
            trimmed.contains("[ExtractAudio]") || trimmed.contains("[ffmpeg]") ->
                job.phase = JobPhase.CONVERTING
        }

        job.updatedAt = System.currentTimeMillis()
        touch()
    }

    internal fun advance(job: DownloadJob, phase: JobPhase) {
        job.phase = phase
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
        _revision.value = _revision.value + 1
    }
}
