package expo.modules.ytdlp

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import androidx.test.core.app.ApplicationProvider
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowNetworkCapabilities

@RunWith(RobolectricTestRunner::class)
class WifiConnectionTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val manager = context.getSystemService(ConnectivityManager::class.java)
    private val unmetered = capabilities(isUnmetered = true)
    private val metered = capabilities(isUnmetered = false)

    private fun capabilities(isUnmetered: Boolean): NetworkCapabilities = ShadowNetworkCapabilities.newInstance().also {
        if (isUnmetered) shadowOf(it).addCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
        else shadowOf(it).removeCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
    }

    @Before
    @After
    fun forget() {
        WifiConnection::class.java.getDeclaredField("isThere").apply { isAccessible = true }.set(WifiConnection, null)
    }

    @Test
    fun `asks Android as long as nobody watches`() {
        shadowOf(manager).setNetworkCapabilities(manager.activeNetwork, unmetered)
        assertTrue(WifiConnection.isThere(context))
        shadowOf(manager).setNetworkCapabilities(manager.activeNetwork, metered)
        assertFalse(WifiConnection.isThere(context))
        shadowOf(manager).setDefaultNetworkActive(false)
        shadowOf(manager).setActiveNetworkInfo(null)
        assertFalse(WifiConnection.isThere(context))
    }

    @Test
    fun `reports only changes, and is watched once`() {
        shadowOf(manager).setNetworkCapabilities(manager.activeNetwork, unmetered)
        val network = manager.activeNetwork!!
        val answers = mutableListOf<Boolean>()
        WifiConnection.watch(context) { answers += WifiConnection.isThere(context) }
        WifiConnection.watch(context) { answers += WifiConnection.isThere(context) }
        val callback = shadowOf(manager).networkCallbacks.single()

        callback.onCapabilitiesChanged(network, unmetered)
        assertEquals(emptyList<Boolean>(), answers)
        callback.onCapabilitiesChanged(network, metered)
        callback.onCapabilitiesChanged(network, unmetered)
        callback.onLost(network)
        assertEquals(listOf(false, true, false), answers)
    }
}
