package expo.modules.wateralarms

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlin.math.round

/** One explicit, foreground-only city fix. Coordinates are rounded before crossing into JS. */
class OasisLocationModule : Module() {
  private val main = Handler(Looper.getMainLooper())
  private var cancel: Runnable? = null
  override fun definition() = ModuleDefinition {
    Name("OasisLocation")
    OnActivityEntersBackground { cancel?.run() }
    OnDestroy { main.post { cancel?.run() } }
    AsyncFunction("cityFix") { promise: Promise ->
      cancel?.run()
      val activity = appContext.currentActivity
      if (activity == null || activity.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
        promise.reject("PERMISSION", "需要前台大致位置权限", null)
        return@AsyncFunction
      }
      val manager = activity.getSystemService(Context.LOCATION_SERVICE) as LocationManager
      val network = LocationManager.NETWORK_PROVIDER
      val listener = object : LocationListener {
        var done = false
        fun finish(fix: Location?) {
          if (done) return
          done = true
          cancel?.let { main.removeCallbacks(it) }
          cancel = null
          runCatching { manager.removeUpdates(this) }
          if (fix == null) promise.reject("LOCATION", "定位不可用，请搜索城市", null)
          else promise.resolve(mapOf("lat" to round(fix.latitude * 10) / 10, "lon" to round(fix.longitude * 10) / 10))
        }
        override fun onLocationChanged(location: Location) = finish(location)
        override fun onProviderDisabled(provider: String) = finish(null)
        override fun onProviderEnabled(provider: String) {}
        @Deprecated("Legacy Android")
        override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
      }
      try {
        val provider = listOf(network, "fused").firstOrNull { manager.isProviderEnabled(it) }
        if (provider == null) listener.finish(null)
        else {
          val last = manager.getLastKnownLocation(provider)
          if (last != null && SystemClock.elapsedRealtimeNanos() - last.elapsedRealtimeNanos in 0L..900000000000L) {
            listener.finish(last)
          } else {
            val stop = Runnable { listener.finish(null) }
            cancel = stop
            main.postDelayed(stop, 8500)
            manager.requestLocationUpdates(provider, 0L, 0f, listener, Looper.getMainLooper())
          }
        }
      } catch (_: Exception) { listener.finish(null) }
    }.runOnQueue(Queues.MAIN)
  }
}
