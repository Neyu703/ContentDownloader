package expo.modules.ytdlp

import android.content.Context
import androidx.test.core.app.ApplicationProvider
import com.yausername.youtubedl_android.YoutubeDLRequest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import java.io.File

@RunWith(RobolectricTestRunner::class)
class CookiesStoreTest {
    private val context: Context = ApplicationProvider.getApplicationContext()

    @Test
    fun `path returns null when no cookies were ever saved`() {
        assertNull(CookiesStore.path(context))
    }

    @Test
    fun `save persists the cookies file, path reads it back`() {
        CookiesStore.save(context, "# Netscape HTTP Cookie File\n")
        val path = CookiesStore.path(context)
        assertTrue(path != null && path.endsWith("cookies.txt"))
    }

    @Test
    fun `clear removes a previously saved cookies file`() {
        CookiesStore.save(context, "# Netscape HTTP Cookie File\n")
        CookiesStore.clear(context)
        assertNull(CookiesStore.path(context))
    }

    @Test
    fun `clear is a no-op when nothing was ever saved`() {
        CookiesStore.clear(context)
        assertNull(CookiesStore.path(context))
    }

    @Test
    fun `save overwrites the previous cookies content`() {
        CookiesStore.save(context, "first")
        CookiesStore.save(context, "second")
        val path = CookiesStore.path(context)!!
        assertEquals("second", File(path).readText())
    }

    @Test
    fun `logins are kept side by side and removed one by one`() {
        val cookie = { domain: String -> "$domain\tTRUE\t/\tTRUE\t0\tNAME\tv" }
        assertEquals(emptyList<String>(), CookiesStore.sites(context))
        CookiesStore.save(context, cookie(".youtube.com"))
        CookiesStore.save(context, cookie(".x.com"))
        assertEquals(listOf("x.com", "youtube.com"), CookiesStore.sites(context))

        CookiesStore.remove(context, "x.com")
        assertEquals(listOf("youtube.com"), CookiesStore.sites(context))

        CookiesStore.remove(context, "youtube.com")
        assertNull(CookiesStore.path(context))
    }

    // --- withCopy() ---

    @After
    fun tearDown() = CookiesStore.clear(context)

    private fun requestWithCookies(): YoutubeDLRequest {
        CookiesStore.save(context, "stored")
        return YoutubeDLRequest("https://youtu.be/x").addOption("--cookies", CookiesStore.path(context)!!)
    }

    /** The file yt-dlp would use: the last value of an option given twice. */
    private fun YoutubeDLRequest.usedCookies() = buildCommand().let { File(it[it.lastIndexOf("--cookies") + 1]) }

    private fun storedText() = CookiesStore.path(context)?.let { File(it).readText() }

    @Test
    fun `withCopy leaves a request without cookies alone`() {
        val request = YoutubeDLRequest("https://youtu.be/x")

        assertEquals("ok", CookiesStore.withCopy(request) { "ok" })
        assertFalse(request.hasOption("--cookies"))
    }

    @Test
    fun `withCopy hands out a copy, keeps what was refreshed and removes the copy`() {
        val request = requestWithCookies()

        val copy = CookiesStore.withCopy(request) {
            request.usedCookies().also {
                assertEquals("stored", it.readText())
                it.writeText("refreshed")
            }
        }

        assertEquals("refreshed", storedText())
        assertFalse(copy.exists())
    }

    @Test
    fun `withCopy does not bring back cookies removed during the run`() {
        val request = requestWithCookies()

        CookiesStore.withCopy(request) {
            CookiesStore.clear(context)
            request.usedCookies().writeText("refreshed")
        }

        assertNull(storedText())
    }

    @Test
    fun `withCopy does not overwrite cookies replaced during the run`() {
        val request = requestWithCookies()

        CookiesStore.withCopy(request) {
            request.usedCookies().writeText("refreshed")
            CookiesStore.save(context, "new login")
        }

        assertEquals("new login", storedText())
    }

    @Test
    fun `withCopy stores nothing when the cookies were gone before the run`() {
        val request = requestWithCookies()
        CookiesStore.clear(context)

        CookiesStore.withCopy(request) {
            assertFalse(request.usedCookies().exists())
            request.usedCookies().writeText("fresh")
        }

        assertNull(storedText())
    }

    @Test
    fun `withCopy keeps the stored cookies and removes the copy when the run fails`() {
        val request = requestWithCookies()

        val failure = runCatching {
            CookiesStore.withCopy(request) {
                request.usedCookies().writeText("half")
                error("boom")
            }
        }

        assertTrue(failure.isFailure)
        assertEquals("stored", storedText())
        assertFalse(request.usedCookies().exists())
    }

    @Test
    fun `clear removes copies a killed app left behind`() {
        val leftover = File(System.getProperty("java.io.tmpdir")!!, "ytdlp-cookies-left.txt").apply { writeText("x") }

        CookiesStore.clear(context)

        assertFalse(leftover.exists())
    }
}
