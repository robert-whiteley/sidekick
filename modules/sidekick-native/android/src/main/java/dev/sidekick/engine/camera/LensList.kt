package dev.sidekick.engine.camera

import kotlin.math.abs

/** One camera the phone reports (Camera2), before it is named. [equivMm]: focal length as on a 35 mm camera (0 = unknown). */
data class LensInfo(
  val id: String,
  /** "back", "front" or "external". */
  val facing: String,
  val equivMm: Float,
  /** The logical camera this one is part of (a physical lens behind it), or null. */
  val physicalOf: String? = null,
  /** Physical cameras behind this logical one. */
  val physicalIds: List<String> = emptyList(),
)

/** A lens the live camera can use, named as the settings and PR 227's lens choice do. */
data class NamedLens(val name: String, val id: String, val equivMm: Float, val facing: String)

/**
 * What this phone really offers as lenses (pure, unit-tested). A phone's back cameras are one
 * logical camera plus the physical lenses behind it where the maker lets apps see them; a lens the
 * phone does not hand over is not listed (the app says so instead of guessing). Names: "back"
 * (the main lens), "front", "wide" (ultra-wide, under 20 mm equivalent), "tele" (over 45 mm).
 */
object LensList {
  const val WIDE_BELOW_MM = 20f
  const val TELE_ABOVE_MM = 45f

  fun name(facing: String, equivMm: Float): String =
    when {
      facing == "front" -> "front"
      equivMm in 0.1f..WIDE_BELOW_MM -> "wide"
      equivMm > TELE_ABOVE_MM -> "tele"
      else -> "back"
    }

  /**
   * The lenses to offer: for each facing, the physical lenses when the logical camera exposes
   * them, else the camera itself; one entry per name (the main lens is the one nearest 26 mm if
   * two claim it); "back" and "front" first. Cameras with no known facing (external) are left out:
   * USB cameras are the USB source's business.
   */
  fun lenses(all: List<LensInfo>): List<NamedLens> {
    val byId = all.associateBy { it.id }
    val usable = HashMap<String, LensInfo>()
    for (c in all) {
      if (c.facing != "back" && c.facing != "front") continue
      val phys = c.physicalIds.mapNotNull { byId[it] }
      if (phys.isNotEmpty()) phys.forEach { usable[it.id] = it.copy(facing = c.facing) } else if (c.physicalOf == null) usable[c.id] = c
    }
    val named = usable.values.map { NamedLens(name(it.facing, it.equivMm), it.id, it.equivMm, it.facing) }
    val one =
      named.groupBy { it.name }.map { (n, same) ->
        if (n == "back" || n == "front") same.minByOrNull { abs(it.equivMm - 26f) } ?: same.first()
        else same.first()
      }
    return one.sortedWith(compareBy({ ORDER.indexOf(it.name).let { i -> if (i < 0) 99 else i } }, { it.id }))
  }

  private val ORDER = listOf("back", "front", "wide", "tele")

  /** 35 mm equivalent focal length from the real focal length and the sensor's physical width and height (mm). */
  fun equivalentMm(focalMm: Float, sensorWidthMm: Float, sensorHeightMm: Float): Float {
    if (focalMm <= 0f || sensorWidthMm <= 0f || sensorHeightMm <= 0f) return 0f
    val diag = Math.sqrt((sensorWidthMm * sensorWidthMm + sensorHeightMm * sensorHeightMm).toDouble()).toFloat()
    return focalMm * 43.27f / diag
  }

  /** Whether a lens named by the settings is there; the name of the one to use instead if not ("back"). */
  fun resolve(wanted: String, offered: List<NamedLens>): String = if (offered.any { it.name == wanted }) wanted else "back"
}
