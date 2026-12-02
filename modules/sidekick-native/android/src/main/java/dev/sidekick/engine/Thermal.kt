package dev.sidekick.engine

import android.content.Context
import android.os.Build
import android.os.PowerManager
import android.util.Log

/** The phone's thermal state now (cheap: the status comes from a listener, not a query). */
object Thermal {
  private const val TAG = "SidekickThermal"
  /** How far ahead the headroom forecast looks. */
  private const val HEADROOM_FORECAST_S = 10
  /** The headroom is asked at most this often (the platform rate-limits it to about 1 per s). */
  private const val HEADROOM_EVERY_MS = 10_000L

  @Volatile private var status = -1
  @Volatile private var headroom = Float.NaN
  @Volatile private var headroomAt = 0L
  @Volatile private var power: PowerManager? = null
  @Volatile private var lastLevel = ThermalPolicy.Level.COOL

  /** Starts following the thermal status (once per process; harmless to call again). */
  @Synchronized
  fun start(ctx: Context) {
    if (power != null) return
    val pm = ctx.applicationContext.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
    power = pm
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      status = pm.currentThermalStatus
      runCatching {
        pm.addThermalStatusListener { s ->
          status = s
          Log.i(TAG, "thermal status $s")
        }
      }
    }
  }

  /** THERMAL_STATUS_* now, or -1 where the phone doesn't say (before Android 10). */
  fun status(ctx: Context): Int {
    start(ctx)
    return status
  }

  /** Thermal headroom forecast (API 30+), NaN where unknown. */
  fun headroom(ctx: Context): Float {
    start(ctx)
    val pm = power ?: return Float.NaN
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return Float.NaN
    val now = System.currentTimeMillis()
    if (now - headroomAt >= HEADROOM_EVERY_MS) {
      headroomAt = now
      headroom = runCatching { pm.getThermalHeadroom(HEADROOM_FORECAST_S) }.getOrDefault(Float.NaN)
    }
    return headroom
  }

  fun level(ctx: Context): ThermalPolicy.Level {
    val l = ThermalPolicy.level(status(ctx), headroom(ctx))
    if (l != lastLevel) {
      Log.i(TAG, "thermal level $lastLevel -> $l (status $status, headroom $headroom)")
      lastLevel = l
    }
    return l
  }

  /** Too hot for anything that can wait (ambient transcripts, background model passes). */
  fun hot(ctx: Context): Boolean = level(ctx) == ThermalPolicy.Level.HOT
}
