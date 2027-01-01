package expo.modules.ytdlp

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

private const val JOBS_FILE_NAME = "downloads.json"

/** Keeps the download list across app restarts. */
object JobStore {
    private fun file(context: Context): File = File(context.filesDir, JOBS_FILE_NAME)

    /** Replaces the stored list. A full disk only costs the list after a restart, so failures are just logged. */
    fun save(context: Context, jobs: List<DownloadJob>) {
        runCatching {
            // Written beside the old list first: a process killed halfway leaves that one intact.
            val next = File(context.filesDir, "$JOBS_FILE_NAME.new")
            next.writeText(JSONArray(jobs.map { JSONObject(it.toMap()) }).toString())
            val target = file(context)
            // Only Android replaces an existing file this way, Windows wants it gone first.
            if (!next.renameTo(target)) check(target.delete() && next.renameTo(target)) { "rename failed" }
        }.onFailure { DebugLog.addError("download list not stored", it) }
    }

    /**
     * The list of the last run. Downloads that were still running, and finished ones whose file Android
     * has cleared from the cache since, come back as failed, so that they can be tried again.
     */
    fun load(context: Context): List<DownloadJob> {
        val stored = runCatching { JSONArray(file(context).readText()) }.getOrNull() ?: return emptyList()
        return (0 until stored.length()).mapNotNull { index -> runCatching { restore(stored.getJSONObject(index)) }.getOrNull() }
    }

    private fun restore(json: JSONObject): DownloadJob {
        val job = DownloadJob(
            id = json.getString("id"),
            url = json.getString("url"),
            format = json.getString("format"),
            quality = json.getString("quality"),
            groupId = json.text("groupId"),
            groupTitle = json.text("groupTitle"),
            createdAt = json.getLong("createdAt"),
            options = json.optJSONObject("options")?.let(::restoreOptions) ?: DownloadOptions()
        )
        job.title = json.text("title")
        job.thumbnail = json.text("thumbnail")
        job.uploader = json.text("uploader")
        job.duration = if (json.isNull("duration")) null else json.getDouble("duration")
        job.uploadDate = json.text("uploadDate")
        job.isLive = json.optBoolean("isLive")
        job.filePath = json.text("filePath")
        job.ext = json.text("ext")
        job.savedTo = json.params("savedTo")
        job.saveError = json.text("saveError")
        job.saveErrorParams = json.params("saveErrorParams")
        job.updatedAt = json.getLong("updatedAt")
        job.finishedAt = job.updatedAt
        job.isFromLastRun = true

        // Its own file name marks what it has loaded so far, see DownloadQueue.restore().
        if (json.getString("phase") == JobPhase.PAUSED.jsName) {
            job.phase = JobPhase.PAUSED
            job.progress = if (json.isNull("progress")) null else json.getDouble("progress")
            job.finishedAt = null
            job.isFromLastRun = false
            return job
        }

        val phase = JobPhase.entries.first { it.jsName == json.getString("phase") }
        val isFileThere = job.filePath?.let { File(it).exists() } ?: false
        when {
            phase == JobPhase.DONE && isFileThere -> {
                job.phase = JobPhase.DONE
                job.progress = 100.0
            }
            phase == JobPhase.ERROR -> job.fail(json.text("error"), json.params("errorParams"))
            else -> job.fail(if (phase == JobPhase.DONE) "errors.fileGone" else "errors.interrupted", null)
        }
        return job
    }

    private fun restoreOptions(json: JSONObject) = DownloadOptions(
        json.getBoolean("playsEverywhere"),
        json.getJSONArray("skipSegments").texts(),
        json.getJSONArray("nameParts").texts(),
        json.text("position"),
        json.text("subfolder"),
        json.text("audioLanguage"),
        json.optBoolean("isPrivate"),
        json.optBoolean("splitChapters"),
        json.optJSONObject("clip")?.let { ClipRange(it.getDouble("start"), it.getDouble("end")) },
        json.text("subtitleLanguage"),
        json.optBoolean("evenLoudness"),
        json.optBoolean("asGif")
    )

    private fun JSONArray.texts(): List<String> = (0 until length()).map(::getString)

    private fun DownloadJob.fail(key: String?, params: Map<String, Any?>?) {
        phase = JobPhase.ERROR
        error = key
        errorParams = params
    }

    private fun JSONObject.text(name: String): String? = if (isNull(name)) null else getString(name)

    private fun JSONObject.params(name: String): Map<String, Any?>? =
        optJSONObject(name)?.let { params -> params.keys().asSequence().associateWith { if (params.isNull(it)) null else params.get(it) } }
}
