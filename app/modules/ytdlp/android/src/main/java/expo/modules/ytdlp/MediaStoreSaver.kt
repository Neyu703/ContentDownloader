package expo.modules.ytdlp

import android.content.ContentResolver
import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.documentfile.provider.DocumentFile
import java.io.File
import java.io.InputStream
import java.io.OutputStream
import java.util.concurrent.CancellationException

private const val COPY_BUFFER_BYTES = 64 * 1024

/**
 * Saves a file from the app's private cache into either a user-chosen folder (Storage Access
 * Framework, if one was picked in Settings — see DownloadsFolderPreference) or the public
 * Downloads collection, so it shows up in the device's own Files app instead of only being
 * reachable through the share sheet.
 */
object MediaStoreSaver {
    private val folderLock = Any()

    /** Copies `sourcePath` into `uri`, deleting it via `cleanup` and rethrowing on any failure. */
    private fun writeAndCleanupOnFailure(
        uri: Uri,
        resolver: ContentResolver,
        sourcePath: String,
        isStopped: () -> Boolean,
        cleanup: () -> Unit
    ) {
        try {
            resolver.openOutputStream(uri)?.use { output ->
                File(sourcePath).inputStream().use { input -> copyUnlessStopped(input, output, isStopped) }
            } ?: throw IllegalStateException("errors.saveOpenFailed")
        } catch (error: Throwable) {
            cleanup()
            throw error
        }
    }

    private fun copyUnlessStopped(input: InputStream, output: OutputStream, isStopped: () -> Boolean) {
        val buffer = ByteArray(COPY_BUFFER_BYTES)
        do {
            val length = input.read(buffer)
            if (isStopped()) throw CancellationException("saving stopped")
            if (length > 0) output.write(buffer, 0, length)
        } while (length >= 0)
    }

    /** [subfolder] is made if it is missing. Once [isStopped] says so, the copy is given up and nothing of it stays. */
    fun saveToDownloads(
        context: Context,
        sourcePath: String,
        filename: String,
        mimeType: String,
        subfolder: String? = null,
        isStopped: () -> Boolean = { false }
    ): String {
        val appContext = context.applicationContext
        val customFolderUri = DownloadsFolderPreference.getUri(appContext)
        val folderName = subfolder?.let(FileNaming::sanitizeFolderName)
        return if (customFolderUri != null) {
            saveToCustomFolder(appContext, customFolderUri, sourcePath, filename, mimeType, folderName, isStopped)
        } else {
            saveToPublicDownloads(appContext, sourcePath, filename, mimeType, folderName, isStopped)
        }
    }

    /** Android dedupes a colliding display name on its own (appends " (1)", " (2)", ...), so no manual uniqueness handling is needed here. */
    private fun saveToPublicDownloads(context: Context, sourcePath: String, filename: String, mimeType: String, subfolder: String?, isStopped: () -> Boolean): String {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            throw UnsupportedOperationException("errors.saveRequiresAndroid10")
        }

        val resolver = context.contentResolver
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, filename)
            put(MediaStore.MediaColumns.MIME_TYPE, mimeType)
            put(MediaStore.MediaColumns.RELATIVE_PATH, listOfNotNull(Environment.DIRECTORY_DOWNLOADS, subfolder).joinToString("/"))
        }
        val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values)
            ?: throw IllegalStateException("errors.saveInsertFailed")

        writeAndCleanupOnFailure(uri, resolver, sourcePath, isStopped) { resolver.delete(uri, null, null) }
        return uri.toString()
    }

    /** Two downloads of a playlist can end at once, and Android would make the folder twice under different names. */
    private fun findOrCreateFolder(root: DocumentFile, name: String): DocumentFile = synchronized(folderLock) {
        root.findFile(name)?.takeIf { it.isDirectory }
            ?: root.createDirectory(name)
            ?: throw IllegalStateException("errors.saveInsertFailed")
    }

    /**
     * Writes into the SAF tree the user picked via the folder picker (see YtdlpModule's
     * pickDownloadsFolder). The tree permission can outlive the picked folder actually being
     * reachable (deleted, moved, or on removed external storage), hence the explicit
     * errors.saveFolderUnavailable rather than silently falling back to the public Downloads folder.
     */
    private fun saveToCustomFolder(context: Context, treeUri: Uri, sourcePath: String, filename: String, mimeType: String, subfolder: String?, isStopped: () -> Boolean): String {
        val root = DocumentFile.fromTreeUri(context, treeUri)
            ?.takeIf { it.canWrite() }
            ?: throw IllegalStateException("errors.saveFolderUnavailable")
        val folder = if (subfolder == null) root else findOrCreateFolder(root, subfolder)
        val file = folder.createFile(mimeType, filename)
            ?: throw IllegalStateException("errors.saveInsertFailed")

        writeAndCleanupOnFailure(file.uri, context.contentResolver, sourcePath, isStopped) { file.delete() }
        return file.uri.toString()
    }
}
