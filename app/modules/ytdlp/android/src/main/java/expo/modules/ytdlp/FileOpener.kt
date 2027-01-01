package expo.modules.ytdlp

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import java.io.File

/** Hands finished files to other apps. */
object FileOpener {
    /** Opens a file of the app itself (a path) or a saved copy (a content URI) in the app the user has for it. */
    fun open(context: Context, source: String, mimeType: String) {
        val uri = if (source.startsWith("content:")) Uri.parse(source) else shareableUri(context, File(source))
        val isThere = runCatching { context.contentResolver.openFileDescriptor(uri, "r")?.close() != null }.getOrDefault(false)
        check(isThere) { "errors.savedFileGone" }
        val intent = Intent(Intent.ACTION_VIEW)
            .setDataAndType(uri, mimeType)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        try {
            context.startActivity(intent)
        } catch (error: ActivityNotFoundException) {
            throw IllegalStateException("errors.noAppForFile", error)
        }
    }

    fun shareableUri(context: Context, file: File): Uri =
        FileProvider.getUriForFile(context, "${context.packageName}.ytdlp.files", file)
}
