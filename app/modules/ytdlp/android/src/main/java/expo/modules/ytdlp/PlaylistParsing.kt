package expo.modules.ytdlp

import org.json.JSONObject

internal fun nonEmptyTrimmedLines(text: String): List<String> = text.lines().map { it.trim() }.filter { it.isNotEmpty() }

/** The text at [key]; null if it is missing, blank or JSON's null, which optString() would turn into "null". */
internal fun JSONObject.textOrNull(key: String): String? =
    if (isNull(key)) null else optString(key).takeIf(String::isNotBlank)

/** yt-dlp's key for a flat-playlist entry's playlist title (falls back to the older "playlist" key). */
internal fun JSONObject.playlistTitle(): String? =
    textOrNull("playlist_title") ?: textOrNull("playlist")

private val PENDING_LIVE_STATUS = setOf("is_live", "is_upcoming")
private val PENDING_AVAILABILITY = setOf("premium_only", "subscriber_only", "needs_auth")

/** Parses this string as a JSON object, or null if it isn't valid JSON. */
internal fun String.toJsonObjectOrNull(): JSONObject? = runCatching { JSONObject(this) }.getOrNull()

/** Parses one JSON object per non-blank output line, skipping any line that isn't valid JSON. */
internal fun parsePlaylistJsonLines(output: String): List<JSONObject> =
    nonEmptyTrimmedLines(output).mapNotNull { it.toJsonObjectOrNull() }

/** Wide enough for a list and a card; the largest one can be several MB. yt-dlp sorts them from small to large. */
private const val THUMBNAIL_WIDTH = 300

/**
 * Shapes one --flat-playlist JSON entry into the Map the JS bridge expects. [defaultThumbnail] is
 * the platform-specific fallback used when yt-dlp didn't return a thumbnail for this entry (e.g.
 * YouTube's i.ytimg.com convention) — most platforms have none, so they pass `{ null }`. [defaultTitle]
 * is the same for an entry without a title, such as a private video.
 */
internal fun toEntryMap(
    entry: JSONObject,
    defaultTitle: (id: String, url: String) -> String = { id, _ -> id },
    defaultThumbnail: (id: String) -> String?
): Map<String, Any?> {
    val id = entry.optString("id", "")
    val thumbnails = entry.optJSONArray("thumbnails")
    val pictures = List(thumbnails?.length() ?: 0) { thumbnails!!.getJSONObject(it) }
    val thumbnail = (pictures.firstOrNull { it.optInt("width") >= THUMBNAIL_WIDTH } ?: pictures.lastOrNull())?.optString("url")
        ?: id.takeIf(String::isNotEmpty)?.let(defaultThumbnail)
    val url = entry.textOrNull("webpage_url") ?: entry.optString("url")
    val isPending = entry.textOrNull("live_status") in PENDING_LIVE_STATUS || entry.textOrNull("availability") in PENDING_AVAILABILITY
    val map = mapOf(
        "id" to id,
        "url" to url,
        "title" to (entry.textOrNull("title") ?: defaultTitle(id, url)),
        "thumbnail" to thumbnail,
        "duration" to if (entry.has("duration") && !entry.isNull("duration")) entry.optDouble("duration") else null,
        "uploader" to (entry.textOrNull("uploader") ?: entry.textOrNull("channel"))
    )
    // Announced, running or only for paying members, so there is nothing to download yet.
    return if (isPending) map + ("isPending" to true) else map
}
