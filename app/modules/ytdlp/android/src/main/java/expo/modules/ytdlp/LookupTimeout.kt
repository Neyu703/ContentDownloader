package expo.modules.ytdlp

import com.yausername.youtubedl_android.YoutubeDLRequest
import com.yausername.youtubedl_android.YoutubeDLResponse
import java.util.concurrent.Callable
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

/** Upper limit for a lookup that only reads metadata, as on the server. Downloads have none. */
internal const val QUERY_TIMEOUT_MS = 60_000L

/** The message doubles as the translation key the app shows. */
class LookupTimeoutException : RuntimeException("errors.lookupTimedOut")

private val lookupExecutor = Executors.newCachedThreadPool { task -> Thread(task, "ytdlp-lookup").apply { isDaemon = true } }

/**
 * Runs a metadata-only yt-dlp call until `deadline` (ms epoch). Past it the process is destroyed and
 * a [LookupTimeoutException] is thrown at once, without waiting for the blocked call to return.
 */
internal fun YtdlpEngine.executeQuery(request: YoutubeDLRequest, processId: String, deadline: Long): YoutubeDLResponse {
    val call = lookupExecutor.submit(Callable { execute(request, processId, false, null) })
    try {
        return call.get(maxOf(0L, deadline - System.currentTimeMillis()), TimeUnit.MILLISECONDS)
    } catch (error: TimeoutException) {
        destroyProcessById(processId)
        throw LookupTimeoutException()
    } catch (error: ExecutionException) {
        throw error.cause ?: error
    }
}
