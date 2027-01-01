package expo.modules.ytdlp

import android.content.Context
import android.system.Os
import com.yausername.youtubedl_android.YoutubeDL
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.tukaani.xz.XZInputStream
import java.io.File
import java.io.InputStream

private const val PREFERENCES = "youtubedl-android"
private const val INSTALLED_VERSION = "toolsVersion"

/** Where the unpacked Python and ffmpeg are. */
internal fun packagesDirectory(context: Context): File = File(File(context.noBackupFilesDir, YoutubeDL.baseName), "packages")

/** Puts Python, ffmpeg and yt-dlp where the youtubedl-android library expects them. */
interface ToolInstaller {
    /** Unpacks the tools after an install or update of the app, otherwise returns at once. */
    fun install(context: Context)

    /** Brings back the bundled yt-dlp if there is none, for example after a failed update. */
    fun restoreYtdlp(context: Context)
}

/** Unpacks the archives that app/android/app/tools.gradle puts into the assets. */
class AssetToolInstaller(
    private val openAsset: (Context, String) -> InputStream = { context, name -> context.assets.open("tools/$name") },
    private val createLink: (target: String, path: String) -> Unit = Os::symlink
) : ToolInstaller {
    override fun install(context: Context) {
        val preferences = context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
        val packages = packagesDirectory(context)
        val version = openAsset(context, "version").bufferedReader().use { it.readText() }
        if (preferences.getString(INSTALLED_VERSION, null) != version || !packages.isDirectory) {
            packages.deleteRecursively()
            unpack(openAsset(context, "libraries.tar.xz"), packages)
            unpack(openAsset(context, "scripts.tar.xz"), packages)
            preferences.edit()
                // The library takes the size of its own archive as version and unpacks it when that changes.
                // The app ships without that archive, so its size reads as 0.
                .putString("pythonLibVersion", "0")
                .putString(INSTALLED_VERSION, version)
                .commit()
        }
        restoreYtdlp(context)
    }

    override fun restoreYtdlp(context: Context) {
        val ytdlp = File(File(baseDirectory(context), YoutubeDL.ytdlpDirName), YoutubeDL.ytdlpBin)
        // The library itself falls back to its resource, which is an empty file in this app.
        if (ytdlp.length() > 0) return
        ytdlp.parentFile!!.mkdirs()
        XZInputStream(openAsset(context, "yt-dlp.xz")).use { source ->
            ytdlp.outputStream().use { source.copyTo(it) }
        }
    }

    private fun baseDirectory(context: Context) = File(context.noBackupFilesDir, YoutubeDL.baseName)

    private fun unpack(archive: InputStream, directory: File) {
        TarArchiveInputStream(XZInputStream(archive)).use { tar ->
            generateSequence { tar.nextTarEntry }.forEach { entry ->
                val file = File(directory, entry.name)
                file.parentFile!!.mkdirs()
                if (entry.isSymbolicLink) {
                    createLink(entry.linkName, file.path)
                } else {
                    file.outputStream().use { tar.copyTo(it) }
                }
            }
        }
    }
}
