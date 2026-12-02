package dev.sidekick.engine

/**
 * How hot the phone is, as a step the app acts on. Read from the thermal service, not from the
 * battery: in the vc18 battery test the battery figures stopped moving while the phone got hot
 * enough to drop off USB, and nothing in the app slowed down.
 */
object ThermalPolicy {
  enum class Level {
    /** Nothing to do. */
    COOL,
    /** Warm: background model passes run less often (half their usual share). */
    WARM,
    /** Hot: no background model passes, and Listen keeps only the wake word and asks. */
    HOT,
  }

  // PowerManager.THERMAL_STATUS_* (API 29), as plain numbers so this runs on the JVM in tests.
  const val NONE = 0
  const val LIGHT = 1
  const val MODERATE = 2
  const val SEVERE = 3

  /**
   * Thermal headroom (API 30): 1.0 is where the system starts throttling hard (SEVERE). Past
   * this the phone counts as warm even while the status still reads light.
   */
  const val WARM_HEADROOM = 0.85f
  const val HOT_HEADROOM = 1.0f

  /** [status] a THERMAL_STATUS_* value (-1 if unknown); [headroom] NaN if unknown. */
  fun level(status: Int, headroom: Float = Float.NaN): Level =
    when {
      status >= SEVERE -> Level.HOT
      !headroom.isNaN() && headroom >= HOT_HEADROOM -> Level.HOT
      status >= MODERATE -> Level.WARM
      !headroom.isNaN() && headroom >= WARM_HEADROOM -> Level.WARM
      else -> Level.COOL
    }
}
