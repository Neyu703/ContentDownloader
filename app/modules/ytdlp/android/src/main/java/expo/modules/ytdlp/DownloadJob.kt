package expo.modules.ytdlp

/** Phases a single download passes through. Mirrored by `JobPhase` in app/downloader/types.ts. */
enum class JobPhase(val jsName: String) {
    QUEUED("queued"),
    FETCHING_INFO("fetching_info"),
    DOWNLOADING("downloading"),
    CONVERTING("converting"),
    MERGING("merging"),
    /** Without a connection; goes on by itself. */
    WAITING("waiting"),
    /** Until its start time, see [ScheduleAlarm]. */
    SCHEDULED("scheduled"),
    /** Until there is Wi-Fi, see [WifiOnlyPreference]; what is loaded stays. */
    WAITING_FOR_WIFI("waiting_for_wifi"),
    /** Until the user resumes it; what is loaded stays. */
    PAUSED("paused"),
    DONE("done"),
    ERROR("error"),
    CANCELLED("cancelled");

    val isFinished: Boolean
        get() = this == DONE || this == ERROR || this == CANCELLED

    /** Nothing happens to it until something else does. */
    val isOnHold: Boolean
        get() = this == WAITING_FOR_WIFI || this == PAUSED || this == SCHEDULED
}

/** Result of a Platform's fetchMetadata(): the title and, if known, thumbnail URL, channel and length in seconds. */
data class JobMetadata(
    val title: String,
    val thumbnail: String?,
    val uploader: String? = null,
    val duration: Double? = null,
    /** YYYYMMDD. */
    val uploadDate: String? = null,
    /** JSON of what the source offers, handed on to the app as it is. */
    val formats: String? = null,
    val chapterCount: Int = 0,
    /** Is being broadcast right now, so it has no length and is recorded until someone stops it. */
    val isLive: Boolean = false,
    /** Language tags of the subtitles someone has written. */
    val subtitles: List<String> = emptyList(),
    /** The same for generated ones, translations included. */
    val automaticCaptions: List<String> = emptyList(),
    /** What is spoken, as far as the source says so. */
    val language: String? = null
)

/** One-time preparation of the bundled binaries. Mirrored by `SetupPhase` in app/downloader/types.ts. */
enum class SetupPhase(val jsName: String) {
    IDLE("idle"),
    PREPARING("preparing"),
    UPDATING("updating"),
    READY("ready"),
    FAILED("failed")
}

class DownloadJob(
    val id: String,
    val url: String,
    val format: String,
    val quality: String,
    val groupId: String? = null,
    val groupTitle: String? = null,
    val createdAt: Long = System.currentTimeMillis(),
    val options: DownloadOptions = DownloadOptions()
) {
    @Volatile
    var phase: JobPhase = JobPhase.QUEUED

    @Volatile
    var title: String? = null

    @Volatile
    var thumbnail: String? = null

    @Volatile
    var uploader: String? = null

    /** Length in seconds. */
    @Volatile
    var duration: Double? = null

    /** YYYYMMDD. */
    @Volatile
    var uploadDate: String? = null

    @Volatile
    var isLive: Boolean = false

    /** Its recording broke off when Android closed the app; what there is becomes the file, nothing is loaded. */
    @Volatile
    var hasRecording: Boolean = false

    /** Percent 0..100, or null while unknown. */
    @Volatile
    var progress: Double? = null

    @Volatile
    var etaSeconds: Long? = null

    /** Last raw yt-dlp output line, shown verbatim in the app so nothing looks frozen. */
    @Volatile
    var lastLine: String = ""

    /** Translation key for a higher-level status (e.g. a retry notice) that should override [lastLine] while set. */
    @Volatile
    var lastLineKey: String? = null

    @Volatile
    var lastLineParams: Map<String, Any?>? = null

    /** The source could not go on where the download had stopped, so it loads everything again. */
    @Volatile
    var hasStartedOver: Boolean = false

    @Volatile
    var filePath: String? = null

    @Volatile
    var ext: String? = null

    /** Translation key describing the failure, e.g. "errors.signInRequired" or "errors.raw" (with `raw` in [errorParams]). */
    @Volatile
    var error: String? = null

    @Volatile
    var errorParams: Map<String, Any?>? = null

    /** Set once the file was saved: `folder` names the picked folder, null means the public Downloads; `uri` is the copy. */
    @Volatile
    var savedTo: Map<String, Any?>? = null

    /** Translation key of why saving failed. The file itself stays available. */
    @Volatile
    var saveError: String? = null

    @Volatile
    var saveErrorParams: Map<String, Any?>? = null

    /** When it starts or was to start (ms epoch), if it was scheduled. */
    @Volatile
    var scheduledAt: Long? = null

    /** It began well after that time, for example because the phone was off. */
    @Volatile
    var isLate: Boolean = false

    /** Set until the run that is to stop has ended, even if the download is resumed before that. */
    @Volatile
    var isPauseRequested: Boolean = false

    /** The user wants this one now, whatever [WifiOnlyPreference] says. */
    @Volatile
    var isMobileDataAllowed: Boolean = false

    /** Whether the current run has to end without a result. */
    val shouldStop: Boolean
        get() = phase == JobPhase.CANCELLED || isPauseRequested

    /** Taken over from an earlier run of the app, see [JobStore]. */
    var isFromLastRun: Boolean = false

    @Volatile
    var startedAt: Long? = null

    @Volatile
    var finishedAt: Long? = null

    /** Timestamp of the last change of any kind — drives the "no response for Xs" hint. */
    @Volatile
    var updatedAt: Long = createdAt

    fun toMap(): Map<String, Any?> = mapOf(
        "id" to id,
        "url" to url,
        "format" to format,
        "quality" to quality,
        "groupId" to groupId,
        "groupTitle" to groupTitle,
        "phase" to phase.jsName,
        "title" to title,
        "thumbnail" to thumbnail,
        "uploader" to uploader,
        "duration" to duration,
        "uploadDate" to uploadDate,
        "isLive" to isLive,
        "options" to options.toMap(),
        "progress" to progress,
        "etaSeconds" to etaSeconds?.toDouble(),
        "lastLine" to lastLine,
        "lastLineKey" to lastLineKey,
        "lastLineParams" to lastLineParams,
        "hasStartedOver" to hasStartedOver,
        "filePath" to filePath,
        "ext" to ext,
        "error" to error,
        "errorParams" to errorParams,
        "savedTo" to savedTo,
        "saveError" to saveError,
        "saveErrorParams" to saveErrorParams,
        "isFromLastRun" to isFromLastRun,
        "isMobileDataAllowed" to isMobileDataAllowed,
        "scheduledAt" to scheduledAt?.toDouble(),
        "isLate" to isLate,
        "createdAt" to createdAt.toDouble(),
        "startedAt" to startedAt?.toDouble(),
        "finishedAt" to finishedAt?.toDouble(),
        "updatedAt" to updatedAt.toDouble()
    )
}
