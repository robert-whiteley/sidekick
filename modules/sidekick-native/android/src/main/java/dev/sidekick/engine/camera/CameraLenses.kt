package dev.sidekick.engine.camera

import android.content.Context
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.os.Build
import android.util.Log

/** Reads what lenses this phone offers to apps (Camera2) and hands them to [LensList]. */
object CameraLenses {
  private const val TAG = "SidekickCamera"

  /** [{name, id, equivMm, facing}] for the Settings list; a lens the phone does not hand to apps is not there. */
  fun list(ctx: Context): List<Map<String, Any>> =
    LensList.lenses(read(ctx)).map { mapOf("name" to it.name, "id" to it.id, "equivMm" to it.equivMm.toDouble(), "facing" to it.facing) }

  private fun read(ctx: Context): List<LensInfo> =
    try {
      val cm = ctx.getSystemService(Context.CAMERA_SERVICE) as CameraManager
      cm.cameraIdList.mapNotNull { id ->
        val c = cm.getCameraCharacteristics(id)
        val facing =
          when (c.get(CameraCharacteristics.LENS_FACING)) {
            CameraCharacteristics.LENS_FACING_BACK -> "back"
            CameraCharacteristics.LENS_FACING_FRONT -> "front"
            else -> "external"
          }
        val focal = c.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.firstOrNull() ?: 0f
        val size = c.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE)
        val phys = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) c.physicalCameraIds.toList() else emptyList()
        LensInfo(id, facing, LensList.equivalentMm(focal, size?.width ?: 0f, size?.height ?: 0f), null, phys)
      }.let { all ->
        // A physical lens knows which logical camera holds it.
        val owner = all.flatMap { l -> l.physicalIds.map { it to l.id } }.toMap()
        all.map { l -> l.copy(physicalOf = owner[l.id]) }
      }
    } catch (e: Exception) {
      Log.w(TAG, "lenses unknown", e)
      emptyList()
    }
}
