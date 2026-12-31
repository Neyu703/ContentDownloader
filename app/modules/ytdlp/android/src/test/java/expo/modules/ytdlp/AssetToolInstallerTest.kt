package expo.modules.ytdlp

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import org.apache.commons.compress.archivers.tar.TarArchiveEntry
import org.apache.commons.compress.archivers.tar.TarArchiveOutputStream
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.tukaani.xz.LZMA2Options
import org.tukaani.xz.XZOutputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileNotFoundException
import java.io.IOException

@RunWith(RobolectricTestRunner::class)
class AssetToolInstallerTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val base = File(context.noBackupFilesDir, "youtubedl-android")
    private val library = File(base, "packages/python/usr/lib/libssl.so.3")
    private val ytdlp = File(base, "yt-dlp/yt-dlp")
    private val preferences = context.getSharedPreferences("youtubedl-android", Context.MODE_PRIVATE)
    private val links = mutableListOf<Pair<String, String>>()
    private val opened = mutableListOf<String>()

    private val assets = mutableMapOf(
        "version" to "one".toByteArray(),
        "libraries.tar.xz" to tar { file("python/usr/lib/libssl.so.3", "ssl") },
        "scripts.tar.xz" to tar { link("python/usr/lib/libssl.so", "libssl.so.3") },
        "yt-dlp.xz" to xz("bundled".toByteArray())
    )
    private val installer = AssetToolInstaller(
        openAsset = { _, name ->
            opened += name
            assets.getValue(name).inputStream()
        },
        createLink = { target, path -> links += target to path }
    )

    private fun xz(content: ByteArray): ByteArray =
        ByteArrayOutputStream().also { bytes -> XZOutputStream(bytes, LZMA2Options()).use { it.write(content) } }.toByteArray()

    private fun tar(entries: TarArchiveOutputStream.() -> Unit): ByteArray =
        xz(ByteArrayOutputStream().also { bytes -> TarArchiveOutputStream(bytes).use(entries) }.toByteArray())

    private fun TarArchiveOutputStream.file(path: String, content: String) {
        putArchiveEntry(TarArchiveEntry(path).apply { size = content.length.toLong() })
        write(content.toByteArray())
        closeArchiveEntry()
    }

    private fun TarArchiveOutputStream.link(path: String, target: String) {
        putArchiveEntry(TarArchiveEntry(path, TarArchiveEntry.LF_SYMLINK).apply { linkName = target })
        closeArchiveEntry()
    }

    @Test
    fun `install unpacks libraries, links and yt-dlp`() {
        installer.install(context)

        assertEquals("ssl", library.readText())
        assertEquals(listOf("libssl.so.3" to File(base, "packages/python/usr/lib/libssl.so").path), links)
        assertEquals("bundled", ytdlp.readText())
    }

    @Test
    fun `install tells the library that its own archive needs no unpacking`() {
        installer.install(context)

        assertEquals("0", preferences.getString("pythonLibVersion", null))
    }

    @Test
    fun `install only reads the version when nothing changed`() {
        installer.install(context)
        opened.clear()

        installer.install(context)

        assertEquals(listOf("version"), opened)
    }

    @Test
    fun `install replaces the files of an older app but keeps a newer yt-dlp`() {
        installer.install(context)
        val leftover = File(base, "packages/ffmpeg/usr/lib/libx265.so").apply {
            parentFile!!.mkdirs()
            writeText("old")
        }
        ytdlp.writeText("nightly")
        assets["version"] = "two".toByteArray()

        installer.install(context)

        assertFalse(leftover.exists())
        assertTrue(library.exists())
        assertEquals("nightly", ytdlp.readText())
    }

    @Test
    fun `install unpacks again when the files are gone`() {
        installer.install(context)
        File(base, "packages").deleteRecursively()

        installer.install(context)

        assertEquals("ssl", library.readText())
    }

    @Test
    fun `an interrupted install starts over the next time`() {
        val scripts = assets.getValue("scripts.tar.xz")
        assets["scripts.tar.xz"] = "broken".toByteArray()
        assertThrows(IOException::class.java) { installer.install(context) }
        assets["scripts.tar.xz"] = scripts

        installer.install(context)

        assertEquals("one", preferences.getString("toolsVersion", null))
        assertEquals(1, links.size)
    }

    @Test
    fun `restoreYtdlp replaces the empty file a failed update leaves behind`() {
        ytdlp.parentFile!!.mkdirs()
        ytdlp.writeText("")

        installer.restoreYtdlp(context)

        assertEquals("bundled", ytdlp.readText())
    }

    @Test
    fun `the default installer reads the assets of the app`() {
        assertThrows(FileNotFoundException::class.java) { AssetToolInstaller().install(context) }
    }
}
