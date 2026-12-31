package expo.modules.ytdlp

import android.content.Context
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID

private const val THUMBNAIL_TIMEOUT_MS = 20_000

/** Downloads a preview picture and hands it to MediaStoreSaver. */
object ThumbnailSaver {
    fun save(context: Context, imageUrl: String, baseName: String): String {
        val url = URL(imageUrl)
        require(url.protocol == "https" || url.protocol == "http") { "errors.invalidUrl" }
        val connection = url.openConnection() as HttpURLConnection
        connection.connectTimeout = THUMBNAIL_TIMEOUT_MS
        connection.readTimeout = THUMBNAIL_TIMEOUT_MS
        val temporary = File(context.cacheDir, "thumbnail-${UUID.randomUUID()}")
        try {
            val mimeType = connection.contentType?.substringBefore(';')?.trim().orEmpty()
            check(connection.responseCode == HttpURLConnection.HTTP_OK && mimeType.startsWith("image/")) {
                "errors.thumbnailFailed"
            }
            connection.inputStream.use { input -> temporary.outputStream().use { output -> input.copyTo(output) } }
            val extension = when (mimeType) {
                "image/png" -> "png"
                "image/webp" -> "webp"
                else -> "jpg"
            }
            return MediaStoreSaver.saveToDownloads(context, temporary.path, "$baseName.$extension", mimeType)
        } finally {
            temporary.delete()
            connection.disconnect()
        }
    }
}
