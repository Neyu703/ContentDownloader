package expo.modules.ytdlp.platforms

import com.yausername.youtubedl_android.YoutubeDLRequest
import expo.modules.ytdlp.DownloadQueue
import expo.modules.ytdlp.executeQuery
import expo.modules.ytdlp.parsePlaylistJsonLines
import expo.modules.ytdlp.playlistTitle
import expo.modules.ytdlp.toEntryMap
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.UUID

/**
 * Adds generic playlist listing to BasePlatform's generic single-item behavior. Only platforms
 * that yt-dlp can list via --flat-playlist implement PlaylistCapablePlatform. Mirrors
 * server/platforms/PlaylistCapableBasePlatform.ts.
 */
abstract class PlaylistCapableBasePlatform(url: String) : BasePlatform(url), PlaylistCapablePlatform {
    override fun defaultThumbnail(id: String): String? = null

    override fun defaultTitle(id: String, url: String): String = id

    /** What to list for a link that leads to more than one list. */
    protected open fun listingUrl(): String = url

    /**
     * Lists one page of a playlist's entries (1-indexed, inclusive range), without downloading
     * anything. Mirrors fetchPlaylistInfo() in server/platforms/PlaylistCapableBasePlatform.ts
     * (same --flat-playlist --dump-json flags, same bundled yt-dlp binary). Paged so the UI can
     * virtualize/infinite-scroll instead of enumerating an entire (potentially thousand-video)
     * playlist upfront.
     */
    override suspend fun fetchPlaylistInfo(start: Int, count: Int, cookiesPath: String?): Map<String, Any?> = withContext(Dispatchers.IO) {
        val request = YoutubeDLRequest(listingUrl())
            .addOption("--flat-playlist")
            .addOption("--dump-json")
            .addOption("--no-warnings")
            .addOption("--playlist-items", "$start-${start + count - 1}")
            .withCookies(cookiesPath)
        val output = DownloadQueue.engine
            .executeQuery(request, UUID.randomUUID().toString(), System.currentTimeMillis() + queryTimeoutMs)
            .out
        val parsed = parsePlaylistJsonLines(output)

        val title = parsed.firstOrNull()?.playlistTitle() ?: "Playlist"
        val totalCount = parsed.firstOrNull()?.let { if (it.has("playlist_count")) it.optInt("playlist_count") else null }
        val entries = parsed.map { toEntryMap(it, ::defaultTitle, ::defaultThumbnail) }
        val list = mapOf("title" to title, "entries" to entries, "totalCount" to totalCount)
        // The link leads to one video, not to a list.
        val isSingle = parsed.firstOrNull()?.let { it.playlistTitle() == null } ?: false
        if (isSingle) list + ("isSingle" to true) else list
    }
}
