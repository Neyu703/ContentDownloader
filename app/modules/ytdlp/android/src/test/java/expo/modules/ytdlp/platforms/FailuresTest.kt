package expo.modules.ytdlp.platforms

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class FailuresTest {
    @Test
    fun `known failures get their own message and keep the original words`() {
        val messages = mapOf(
            "unable to write data: [Errno 28] No space left on device" to "errors.storageFull",
            "This content isn't available, try again later. The current session has been rate-limited by YouTube" to "errors.rateLimited",
            "Sign in to confirm you\u2019re not a bot" to "errors.signInRequired",
            "Sign in to confirm your age" to "errors.ageRestricted",
            "The uploader has not made this video available in your country" to "errors.regionLocked",
            "Premieres in 3 hours" to "errors.notStartedYet",
            "Join this channel to get access to members-only content" to "errors.membersOnly",
            "Private video" to "errors.privateVideo",
            "login required" to "errors.loginRequired",
            "Unsupported URL: https://example.com" to "errors.siteNotSupported",
            "This track is DRM protected" to "errors.drmProtected",
            "Video unavailable. This video has been removed by the uploader" to "errors.videoGone",
            "getaddrinfo failed" to "errors.noConnection",
            "Requested format is available but broken" to "errors.raw"
        )

        messages.forEach { (raw, key) -> assertEquals(key to mapOf("raw" to raw), describeFailure(RuntimeException(raw), false)) }
    }

    @Test
    fun `stored cookies are to blame when a login is asked for all the same`() {
        assertEquals("errors.cookiesRefused", describeFailure(RuntimeException("Private video"), true).first)
        assertEquals("errors.videoGone", describeFailure(RuntimeException("Video unavailable"), true).first)
    }

    @Test
    fun `only what another try cannot change is permanent`() {
        assertTrue(isPermanentFailure(RuntimeException("Private video")))
        assertFalse(isPermanentFailure(RuntimeException("getaddrinfo failed")))
        assertFalse(isPermanentFailure(RuntimeException("HTTP Error 403: Forbidden")))
    }
}
