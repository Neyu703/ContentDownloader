package expo.modules.ytdlp

import android.content.Context
import expo.modules.ytdlp.platforms.describeFailure
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.util.UUID

/** Entries looked at from each end of a list: new videos come first in a channel and last in a playlist. */
private const val CHECK_WINDOW = 50
/** Wider when following, or an old one that moves up after a deletion would pass for new. */
private const val FOLLOW_WINDOW = 200
/** What one check starts at most; the rest follows with the next one. */
private const val MAX_PER_CHECK = 5
private const val MAX_SEEN = 2000
/** A little less than the time between two wakes of [SubscriptionJobService], which Android moves around. */
private const val DUE_AFTER_MS = 5 * 60 * 60_000L

/** Follows lists and downloads what appears in them. Mirrors server/subscriptions.ts. */
object Subscriptions {
    /** So that a site is not asked about several lists at once. */
    private val checking = Mutex()
    private val lock = Any()

    fun list(context: Context): List<Map<String, Any?>> = SubscriptionStore.load(context).map { it.toMap() }

    private fun update(context: Context, change: (List<Subscription>) -> List<Subscription>) {
        synchronized(lock) { SubscriptionStore.save(context, change(SubscriptionStore.load(context))) }
        SubscriptionJobService.update(context)
    }

    private fun replace(context: Context, id: String, change: (Subscription) -> Subscription) =
        update(context) { all -> all.map { if (it.id == id) change(it) else it } }

    private data class Entry(val id: String, val url: String, val title: String, val thumbnail: String?, val isPending: Boolean)

    private data class Listing(val title: String, val entries: List<Entry>, val isSingle: Boolean)

    /** The first [size] entries and, of a longer list, the last ones too. */
    private suspend fun listEnds(context: Context, url: String, size: Int): Listing {
        val head = DownloadQueue.getPlaylistInfo(context, url, 1, size)
        val total = head["totalCount"] as Int?
        val pages = if (total == null || total <= size) listOf(head)
        else listOf(head, DownloadQueue.getPlaylistInfo(context, url, maxOf(size + 1, total - size + 1), size))
        val entries = pages.flatMap { it["entries"] as List<*> }.map { item ->
            val entry = item as Map<*, *>
            Entry(entry["id"] as String, entry["url"] as String, entry["title"] as String, entry["thumbnail"] as String?, entry["isPending"] == true)
        }
        return Listing(head["title"] as String, entries, head["isSingle"] == true)
    }

    /** Starts following a list without loading anything of it. */
    suspend fun follow(context: Context, url: String, format: String, quality: String, options: DownloadOptions) {
        val link = normalizeUrl(url)
        val isFollowed = { SubscriptionStore.load(context).any { it.url == link } }
        require(!isFollowed()) { "errors.alreadyFollowed" }
        val listing = listEnds(context, link, FOLLOW_WINDOW)
        require(!listing.isSingle) { "errors.cannotFollow" }
        checking.withLock {
            // Asked twice in a row.
            require(!isFollowed()) { "errors.alreadyFollowed" }
            // What yt-dlp calls the videos of a channel.
            val title = listing.title.removeSuffix(" - Videos")
            update(context) { all ->
                all + Subscription(
                    id = UUID.randomUUID().toString(),
                    url = link,
                    title = title,
                    format = format,
                    quality = quality,
                    // A folder of its own, as on the server.
                    options = options.copy(subfolder = title.replace(Regex("[\\\\/:*?\"<>|]"), "").trim().trim('.').ifEmpty { null }, isAlwaysSaved = true),
                    checkedAt = System.currentTimeMillis(),
                    seen = listing.entries.filterNot { it.isPending }.map { it.id }.distinct()
                )
            }
        }
    }

    fun unfollow(context: Context, id: String) = update(context) { all -> all.filterNot { it.id == id } }

    fun change(context: Context, id: String, isPaused: Boolean?, format: String?, quality: String?) = replace(context, id) {
        it.copy(isPaused = isPaused ?: it.isPaused, format = format ?: it.format, quality = quality ?: it.quality)
    }

    suspend fun check(context: Context, id: String) = checking.withLock {
        val subscription = SubscriptionStore.load(context).firstOrNull { it.id == id } ?: return@withLock
        try {
            val entries = listEnds(context, subscription.url, CHECK_WINDOW).entries
            // Unfollowed or changed meanwhile.
            val current = SubscriptionStore.load(context).firstOrNull { it.id == id } ?: return@withLock
            val seen = current.seen.toSet()
            // A channel lists its newest first, so the downloads begin with the oldest.
            val news = entries.filter { !it.isPending && it.id !in seen }.distinctBy { it.id }.reversed().take(MAX_PER_CHECK)
            // Noted before anything starts, so that nothing is loaded twice.
            replace(context, id) {
                it.copy(
                    seen = (news.map(Entry::id) + it.seen).distinct().take(MAX_SEEN),
                    checkedAt = System.currentTimeMillis(),
                    foundCount = news.size,
                    error = null,
                    errorParams = null
                )
            }
            news.forEach { entry ->
                DownloadQueue.enqueue(
                    context, entry.url, current.format, current.quality,
                    // Only what the list knows; the channel and the date are looked up by the download.
                    metadata = JobMetadata(entry.title, entry.thumbnail), options = current.options
                )
            }
        } catch (error: Exception) {
            DebugLog.addError("subscription check failed", error)
            val (key, params) = describeFailure(error, hasCookies = CookiesStore.path(context) != null)
            replace(context, id) { it.copy(checkedAt = System.currentTimeMillis(), foundCount = 0, error = key, errorParams = params) }
        }
    }

    /** Looks at every list whose time has come. */
    suspend fun checkDue(context: Context) {
        val now = System.currentTimeMillis()
        SubscriptionStore.load(context)
            .filter { !it.isPaused && now - (it.checkedAt ?: 0) >= DUE_AFTER_MS }
            .forEach { check(context, it.id) }
    }
}
