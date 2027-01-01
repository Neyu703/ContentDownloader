package expo.modules.ytdlp

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

private const val SUBSCRIPTIONS_FILE_NAME = "follows.json"

/** A channel or playlist whose new videos are downloaded on their own. */
data class Subscription(
    val id: String,
    val url: String,
    val title: String,
    val format: String,
    val quality: String,
    /** What applies to every download of it. */
    val options: DownloadOptions,
    val isPaused: Boolean = false,
    /** When it was last looked at (ms epoch). */
    val checkedAt: Long? = null,
    /** How many downloads the last check has started. */
    val foundCount: Int = 0,
    /** Translation key of why the last check failed. */
    val error: String? = null,
    val errorParams: Map<String, Any?>? = null,
    /** Ids of the entries that are not new any more, whatever became of their downloads. */
    val seen: List<String> = emptyList()
) {
    /** What the app gets to see of it. */
    fun toMap(): Map<String, Any?> = mapOf(
        "id" to id,
        "url" to url,
        "title" to title,
        "format" to format,
        "quality" to quality,
        "isPaused" to isPaused,
        "checkedAt" to checkedAt?.toDouble(),
        "foundCount" to foundCount,
        "errorKey" to error,
        "errorParams" to errorParams
    )

    fun toJson(): JSONObject = JSONObject(toMap() + mapOf("options" to options.toMap(), "seen" to seen, "checkedAt" to checkedAt))

    companion object {
        fun fromJson(json: JSONObject) = Subscription(
            id = json.getString("id"),
            url = json.getString("url"),
            title = json.getString("title"),
            format = json.getString("format"),
            quality = json.getString("quality"),
            options = DownloadOptions.fromJson(json.getJSONObject("options")),
            isPaused = json.getBoolean("isPaused"),
            checkedAt = if (json.isNull("checkedAt")) null else json.getLong("checkedAt"),
            foundCount = json.getInt("foundCount"),
            error = json.text("errorKey"),
            errorParams = json.optJSONObject("errorParams")?.let { params -> params.keys().asSequence().associateWith { params.get(it) } },
            seen = json.getJSONArray("seen").let { seen -> List(seen.length(), seen::getString) }
        )
    }
}

/** Keeps the subscriptions across app restarts. */
object SubscriptionStore {
    private fun file(context: Context): File = File(context.filesDir, SUBSCRIPTIONS_FILE_NAME)

    fun load(context: Context): List<Subscription> {
        val stored = runCatching { JSONArray(file(context).readText()) }.getOrNull() ?: return emptyList()
        return (0 until stored.length()).mapNotNull { index -> runCatching { Subscription.fromJson(stored.getJSONObject(index)) }.getOrNull() }
    }

    /** Whole or not at all, as what is lost here would be downloaded twice. */
    fun save(context: Context, subscriptions: List<Subscription>) {
        runCatching {
            val next = File(context.filesDir, "$SUBSCRIPTIONS_FILE_NAME.new")
            next.writeText(JSONArray(subscriptions.map { it.toJson() }).toString())
            val target = file(context)
            // Only Android replaces an existing file this way, Windows wants it gone first.
            if (!next.renameTo(target)) check(target.delete() && next.renameTo(target)) { "rename failed" }
        }.onFailure { DebugLog.addError("subscriptions not stored", it) }
    }
}
