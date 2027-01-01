package expo.modules.ytdlp

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities

/**
 * Whether the phone is on Wi-Fi, or anything else that is not metered. A phone's hotspot is Wi-Fi too,
 * but uses up mobile data, and Android calls it metered.
 */
object WifiConnection {
    /** What the callback has said last; null until the first [watch]. */
    @Volatile
    private var isThere: Boolean? = null

    fun isThere(context: Context): Boolean {
        isThere?.let { return it }
        val manager = context.getSystemService(ConnectivityManager::class.java)
        return manager.getNetworkCapabilities(manager.activeNetwork).isUnmetered()
    }

    /** Calls [onChange] from now on whenever the answer of [isThere] changes. Further calls do nothing. */
    fun watch(context: Context, onChange: () -> Unit) {
        synchronized(this) {
            if (isThere != null) return
            isThere = isThere(context)
        }
        context.getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
            // Android also reports every change of the signal strength here.
            override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) = update(capabilities.isUnmetered())

            override fun onLost(network: Network) = update(false)

            private fun update(next: Boolean) {
                if (isThere == next) return
                isThere = next
                onChange()
            }
        })
    }

    private fun NetworkCapabilities?.isUnmetered(): Boolean =
        this?.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) ?: false
}
