package expo.modules.ytdlp

import android.Manifest
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import expo.modules.interfaces.permissions.PermissionsStatus
import expo.modules.kotlin.Promise
import expo.modules.kotlin.activityresult.AppContextActivityResultLauncher
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.util.Locale

private const val STATE_EVENT = "onStateChange"

/** yt-dlp reports progress far more often than anyone can read it. */
private const val EVENT_INTERVAL_MS = 250L

private const val FOLDER_GRANT_FLAGS = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION

/**
 * Thin bridge between JS and [DownloadQueue]. Holds no download logic itself, only forwards calls
 * and mirrors [DownloadQueue.revision] into the "onStateChange" event while JS is listening.
 */
class YtdlpModule : Module() {
    private var observerJob: Job? = null
    private var folderPickerLauncher: AppContextActivityResultLauncher<String, Uri?>? = null

    // Every AsyncFunction below runs while the module is attached to a live React context, so this
    // is never actually null in practice — asserted once here instead of at each call site.
    private val context: Context get() = appContext.reactContext!!

    override fun definition() = ModuleDefinition {
        Name("Ytdlp")

        Events(STATE_EVENT)

        RegisterActivityContracts {
            folderPickerLauncher = registerForActivityResult(OpenDocumentTreeContract())
        }

        // DownloadQueue.prepare() is a suspend function (it awaits the Python/ffmpeg unpack and
        // the yt-dlp update check), so this needs the Coroutine wrapper instead of plain AsyncFunction.
        // The explicit "->" is required: a bodies-only lambda is ambiguous between the 0-arg and
        // 1-arg Coroutine overloads.
        AsyncFunction("initialize") Coroutine { ->
            // It takes seconds the first time, and every other call of the app would wait behind it.
            withContext(Dispatchers.IO) { DownloadQueue.prepare(context) }
        }

        AsyncFunction("getState") {
            DownloadQueue.restore(context)
            DownloadQueue.snapshot()
        }

        AsyncFunction("enqueue") { request: Map<String, Any?> ->
            val text = { name: String -> request[name] as String? }
            val metadata = text("title")?.let {
                JobMetadata(it, text("thumbnail"), text("uploader"), (request["duration"] as Number?)?.toDouble(), text("uploadDate"), isLive = request["isLive"] as Boolean)
            }
            val texts = { name: String -> (request[name] as List<*>).map { it as String } }
            val options = DownloadOptions(
                request["playsEverywhere"] as Boolean, texts("skipSegments"), texts("nameParts"), text("position"), text("subfolder"),
                text("audioLanguage"), request["isPrivate"] as Boolean, request["splitChapters"] as Boolean,
                (request["clip"] as Map<*, *>?)?.let { ClipRange((it["start"] as Number).toDouble(), (it["end"] as Number).toDouble()) },
                text("subtitleLanguage"), request["evenLoudness"] as Boolean, request["asGif"] as Boolean
            )
            DownloadQueue.enqueue(
                context, text("url")!!, text("format")!!, text("quality")!!, text("groupId"), text("groupTitle"), metadata, options
            )
        }

        AsyncFunction("getVideoInfo") Coroutine { url: String, requestId: String ->
            DownloadQueue.getVideoInfo(context, url, requestId)
        }

        AsyncFunction("cancelLookup") { requestId: String ->
            DownloadQueue.cancelLookup(requestId)
        }

        AsyncFunction("getPlaylistInfo") Coroutine { url: String, start: Int ->
            DownloadQueue.getPlaylistInfo(context, url, start)
        }

        AsyncFunction("search") Coroutine { site: String, query: String ->
            DownloadQueue.search(context, site, query)
        }

        AsyncFunction("saveSubtitles") Coroutine { url: String, language: String, baseName: String ->
            DownloadQueue.saveSubtitles(context, url, language, baseName)
        }

        AsyncFunction("cancel") { id: String ->
            DownloadQueue.cancel(id)
        }

        AsyncFunction("pause") { id: String ->
            DownloadQueue.pause(id)
        }

        AsyncFunction("resume") { id: String ->
            DownloadQueue.resume(context, id)
        }

        AsyncFunction("moveToFront") { id: String ->
            DownloadQueue.moveToFront(id)
        }

        AsyncFunction("removeIfFinished") { id: String ->
            DownloadQueue.removeIfFinished(id)
        }

        AsyncFunction("getStorage") {
            DownloadQueue.storage(context)
        }

        // Hermes has no Intl.DisplayNames.
        Function("getLanguageName") { tag: String, locale: String ->
            Locale.forLanguageTag(tag).getDisplayName(Locale.forLanguageTag(locale))
        }

        AsyncFunction("getEngineStatus") {
            DownloadQueue.engineStatus(context)
        }

        AsyncFunction("updateEngine") Coroutine { ->
            DownloadQueue.updateEngine(context)
        }

        AsyncFunction("getDebugLogFile") {
            DebugLog.writeToFile(context)
        }

        // Copying and downloading take a while, and all plain AsyncFunctions share one thread: "cancel" would wait.
        AsyncFunction("saveToDownloads") Coroutine { filePath: String, filename: String, mimeType: String, subfolder: String? ->
            withContext(Dispatchers.IO) { MediaStoreSaver.saveToDownloads(context, filePath, filename, mimeType, subfolder) }
        }

        AsyncFunction("saveJob") Coroutine { id: String, filename: String? ->
            withContext(Dispatchers.IO) { DownloadQueue.save(context, id, filename) }
        }

        AsyncFunction("openFile") { source: String, mimeType: String ->
            FileOpener.open(context, source, mimeType)
        }

        AsyncFunction("getLinkCopiedAt") {
            ClipboardHint.linkCopiedAt(context)?.toDouble()
        }

        AsyncFunction("readTags") Coroutine { filePath: String ->
            withContext(Dispatchers.IO) { MediaFiles.readTags(File(filePath)) }
        }

        AsyncFunction("writeTags") Coroutine { filePath: String, title: String, artist: String, album: String ->
            withContext(Dispatchers.IO) {
                MediaFiles.writeTags(context, File(filePath), mapOf("title" to title, "artist" to artist, "album" to album))
            }
        }

        AsyncFunction("saveThumbnail") Coroutine { imageUrl: String, baseName: String ->
            withContext(Dispatchers.IO) { ThumbnailSaver.save(context, imageUrl, baseName) }
        }

        AsyncFunction("getAutoSave") {
            AutoSavePreference.get(context)
        }

        AsyncFunction("setAutoSave") { isOn: Boolean ->
            AutoSavePreference.set(context, isOn)
        }

        AsyncFunction("getWifiOnly") {
            WifiOnlyPreference.get(context)
        }

        AsyncFunction("setWifiOnly") { isOn: Boolean ->
            DownloadQueue.setWifiOnly(context, isOn)
        }

        AsyncFunction("allowMobileData") { id: String ->
            DownloadQueue.allowMobileData(context, id)
        }

        AsyncFunction("getKeepDays") {
            CleanUpPreference.get(context)
        }

        AsyncFunction("setKeepDays") { days: Int ->
            CleanUpPreference.set(context, days)
        }

        AsyncFunction("getParallelDownloads") {
            ParallelPreference.get(context)
        }

        AsyncFunction("setParallelDownloads") { count: Int ->
            DownloadQueue.setParallel(context, count)
        }

        // Opens Android's Storage Access Framework folder picker so the user can choose where
        // saveToDownloads() writes files instead of the default public Downloads folder. Returns
        // the picked folder's display name, or null if the user cancelled (or the picker was
        // somehow never registered — RegisterActivityContracts above always runs first in practice).
        AsyncFunction("pickDownloadsFolder") Coroutine { ->
            val launcher = folderPickerLauncher ?: return@Coroutine null
            val treeUri = launcher.launch("") ?: return@Coroutine null
            context.contentResolver.takePersistableUriPermission(treeUri, FOLDER_GRANT_FLAGS)
            DownloadsFolderPreference.set(context, treeUri.toString())
            folderDisplayName(context, treeUri)
        }

        // Null means "using the default public Downloads folder" — both when nothing was ever
        // picked, and (defensively) when a previously picked folder is no longer reachable.
        AsyncFunction("getDownloadsFolderName") {
            val treeUri = DownloadsFolderPreference.getUri(context) ?: return@AsyncFunction null
            folderDisplayName(context, treeUri)
        }

        AsyncFunction("resetDownloadsFolder") {
            DownloadsFolderPreference.getUri(context)?.let { treeUri ->
                // Best-effort: the permission may already be gone (folder deleted/moved), which
                // must not stop the preference itself from being cleared below.
                runCatching {
                    context.contentResolver.releasePersistableUriPermission(treeUri, FOLDER_GRANT_FLAGS)
                }
            }
            DownloadsFolderPreference.set(context, null)
        }

        // Cookies imported here are read by every yt-dlp invocation (see CookiesStore, DownloadQueue)
        // once present, letting downloads past YouTube's "sign in to confirm you're not a bot" gate.
        AsyncFunction("importCookies") { cookiesText: String ->
            CookiesStore.save(context, cookiesText)
        }

        AsyncFunction("getCookieSites") {
            CookiesStore.sites(context)
        }

        AsyncFunction("clearCookies") { site: String? ->
            if (site == null) CookiesStore.clear(context) else CookiesStore.remove(context, site)
        }

        AsyncFunction("getAppIcon") {
            AppIcon.get(context)
        }

        AsyncFunction("setAppIcon") { id: String ->
            AppIcon.set(context, id)
        }

        // Android 13+ only: without this the queue still runs, the notification just never
        // shows, which is exactly the "feels stuck" experience the app is meant to avoid.
        AsyncFunction("requestNotificationPermission") { promise: Promise ->
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
                promise.resolve(true)
                return@AsyncFunction
            }
            val permissions = appContext.permissions
            if (permissions == null) {
                promise.resolve(false)
                return@AsyncFunction
            }
            permissions.askForPermissions(
                { result ->
                    val granted = result[Manifest.permission.POST_NOTIFICATIONS]?.status ==
                        PermissionsStatus.GRANTED
                    promise.resolve(granted)
                },
                Manifest.permission.POST_NOTIFICATIONS
            )
        }

        OnStartObserving {
            observerJob?.cancel()
            observerJob = CoroutineScope(Dispatchers.Main.immediate).launch {
                DownloadQueue.revision.collect {
                    sendEvent(STATE_EVENT, DownloadQueue.snapshot())
                    // The flow keeps only its newest value, so the last change is never lost.
                    delay(EVENT_INTERVAL_MS)
                }
            }
        }

        OnStopObserving {
            observerJob?.cancel()
            observerJob = null
        }

        OnDestroy {
            observerJob?.cancel()
            observerJob = null
        }
    }
}
