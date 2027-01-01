package expo.modules.ytdlp

import org.junit.Assert.assertEquals
import org.junit.Test

private const val HEADER = "# Netscape HTTP Cookie File"

class CookieSitesTest {
    private fun cookie(domain: String, value: String = "v") = "$domain\tTRUE\t/\tTRUE\t0\tNAME\t$value"

    private fun text(vararg lines: String) = lines.joinToString("\n")

    @Test
    fun `cookieSites names every site once, with the domains that belong to its login`() {
        val text = listOf(
            HEADER, "", cookie(".youtube.com"), cookie("www.YouTube.com"), cookie(".google.com"),
            cookie(".twitter.com"), "#HttpOnly_" + cookie(".instagram.com"), "broken\tline",
        ).joinToString("\r\n")

        assertEquals(listOf("instagram.com", "x.com", "youtube.com"), cookieSites(text))
    }

    @Test
    fun `sites below a two-part ending are told apart`() {
        val text = text(cookie(".www.bbc.co.uk"), cookie("shop.example.co.uk"), cookie(".www.example.com.au"), cookie("m.example.de"), cookie("co.uk"))

        assertEquals(listOf("bbc.co.uk", "co.uk", "example.co.uk", "example.com.au", "example.de"), cookieSites(text))
        assertEquals(cookie("shop.example.co.uk"), withoutSite(text(cookie(".www.bbc.co.uk"), cookie("shop.example.co.uk")), "bbc.co.uk"))
    }

    @Test
    fun `mergeCookies keeps the other sites and replaces the one that is added again`() {
        val tiktok = "#HttpOnly_" + cookie(".tiktok.com")
        val stored = text(HEADER, cookie(".youtube.com", "old"), tiktok)

        assertEquals(
            text(HEADER, cookie(".youtube.com", "new"), tiktok, ""),
            mergeCookies(stored, text(HEADER, cookie(".youtube.com", "new"), "")),
        )
        assertEquals("added", mergeCookies("", "added"))
    }

    @Test
    fun `withoutSite takes out one login and leaves the rest as it is`() {
        val stored = text(HEADER, cookie(".youtube.com"), cookie(".google.com"), cookie(".x.com"))

        assertEquals(text(HEADER, cookie(".x.com")), withoutSite(stored, "youtube.com"))
    }

    @Test
    fun `withoutNewSites drops what yt-dlp collected from other sites`() {
        val refreshed = text(HEADER, cookie(".x.com", "fresh"), cookie(".vimeo.com"))

        assertEquals(text(HEADER, cookie(".x.com", "fresh")), withoutNewSites(cookie(".x.com"), refreshed))
    }
}
