package dev.sidekick.engine.camera

import android.content.Context
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.os.Build
import android.util.Log
import androidx.camera.camera2.interop.Camera2CameraInfo
import androidx.camera.camera2.interop.ExperimentalCamera2Interop
import androidx.camera.core.Camera
import androidx.camera.core.CameraInfo
import androidx.camera.core.CameraSelector
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.SurfaceOrientedMeteringPointFactory
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.lifecycle.LifecycleOwner
import java.util.concurrent.TimeUnit
import kotlin.math.roundToInt

/**
 * Lenses, zoom, focus and brightness of a phone camera through CameraX. A phone's back cameras
 * are one camera to CameraX: its zoom range starts below 1× where there is an ultra-wide, and
 * the telephoto takes over further in. So a lens here is a place in that range ([LensMath]),
 * for the live camera ([PhoneCameraSource]) and for the camera on the Ask screen.
 *
 * The Ask screen's preview is expo-camera's, which binds its camera to the activity and gives
 * no way to zoom below 1×, focus on a point or change brightness. Binding the same camera to
 * the same activity with no use cases hands back that same camera, untouched, and its controls
 * are the ones the preview follows.
 */
object CameraReach {
  private const val TAG = "SidekickCamera"

  fun selector(front: Boolean): CameraSelector =
    CameraSelector.Builder()
      .requireLensFacing(if (front) CameraSelector.LENS_FACING_FRONT else CameraSelector.LENS_FACING_BACK)
      .build()

  /**
   * Runs [use] on the main thread with the camera the activity's preview runs on (null when it
   * can't be had), and hands its result to [done].
   */
  fun <T> withShared(ctx: Context, owner: LifecycleOwner?, front: Boolean, done: (T?) -> Unit, use: (Camera) -> T) {
    if (owner == null) return done(null)
    val future = ProcessCameraProvider.getInstance(ctx)
    future.addListener(
      {
        done(
          try {
            use(future.get().bindToLifecycle(owner, selector(front)))
          } catch (e: Exception) {
            Log.w(TAG, "no shared camera", e)
            null
          }
        )
      },
      androidx.core.content.ContextCompat.getMainExecutor(ctx),
    )
  }

  /** Where each lens sits in this camera's zoom range. */
  @androidx.annotation.OptIn(ExperimentalCamera2Interop::class)
  fun lenses(ctx: Context, info: CameraInfo): LensMath.Range {
    val zoom = info.zoomState.value
    val min = zoom?.minZoomRatio ?: 1f
    val max = zoom?.maxZoomRatio ?: 1f
    return LensMath.Range(min, max, LensMath.teleRatio(views(ctx, info), min < LensMath.WIDE_BELOW))
  }

  /** How narrow each of the camera's own lenses sees (focal length over sensor width). */
  @androidx.annotation.OptIn(ExperimentalCamera2Interop::class)
  private fun views(ctx: Context, info: CameraInfo): List<Float> {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return emptyList()
    return try {
      val cm = ctx.getSystemService(Context.CAMERA_SERVICE) as CameraManager
      val logical = cm.getCameraCharacteristics(Camera2CameraInfo.from(info).cameraId)
      logical.physicalCameraIds.mapNotNull { id ->
        val c = cm.getCameraCharacteristics(id)
        val focal = c.get(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.firstOrNull()
        val width = c.get(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE)?.width
        if (focal == null || width == null || width <= 0f) null else focal / width
      }
    } catch (e: Exception) {
      Log.w(TAG, "lenses unknown", e)
      emptyList()
    }
  }

  /** What the camera can do, for JS (ask-camera-logic.ts CameraAbilities), with [lens] chosen. */
  fun abilities(ctx: Context, camera: Camera, lens: String): Map<String, Any?> {
    val info = camera.cameraInfo
    val range = lenses(ctx, info)
    val base = range.base(lens)
    return mapOf(
      "lenses" to range.names(),
      "minZoom" to (range.min / base).toDouble(),
      // Past 10× a phone's picture is only blur.
      "maxZoom" to (range.max / base).coerceAtMost(10f).toDouble(),
      "torch" to info.hasFlashUnit(),
      "exposure" to info.exposureState.isExposureCompensationSupported,
      "focus" to true,
    )
  }

  /** Zoom ([zoom] on top of [lens]) and brightness ([exposure] steps of [steps] either way). */
  fun apply(ctx: Context, camera: Camera, lens: String, zoom: Double, exposure: Int, steps: Int) {
    val range = lenses(ctx, camera.cameraInfo)
    camera.cameraControl.setZoomRatio(range.ratio(lens, zoom.toFloat()))
    val state = camera.cameraInfo.exposureState
    if (state.isExposureCompensationSupported && steps > 0) {
      val r = state.exposureCompensationRange
      val edge = if (exposure >= 0) r.upper else -r.lower
      val index = (exposure.toFloat() / steps * edge).roundToInt().coerceIn(r.lower, r.upper)
      if (index != state.exposureCompensationIndex) camera.cameraControl.setExposureCompensationIndex(index)
    }
  }

  /**
   * Focus and measure the light at a point of the picture as the camera's sensor sees it
   * ([x], [y] from 0 to 1); it goes back to its own focusing after a few seconds.
   */
  fun focus(camera: Camera, x: Float, y: Float) {
    val point = SurfaceOrientedMeteringPointFactory(1f, 1f).createPoint(x.coerceIn(0f, 1f), y.coerceIn(0f, 1f))
    val action =
      FocusMeteringAction.Builder(point, FocusMeteringAction.FLAG_AF or FocusMeteringAction.FLAG_AE)
        .setAutoCancelDuration(5, TimeUnit.SECONDS)
        .build()
    camera.cameraControl.startFocusAndMetering(action)
  }

  /**
   * A tap on an upright preview ([x], [y] from its top left, 0 to 1) as a point of the sensor's
   * picture, which lies turned by [sensorDegrees] and, on the front, mirrored.
   */
  fun sensorPoint(x: Float, y: Float, sensorDegrees: Int, front: Boolean): Pair<Float, Float> {
    val vx = if (front) 1 - x else x
    return when (((sensorDegrees % 360) + 360) % 360) {
      90 -> y to 1 - vx
      180 -> 1 - vx to 1 - y
      270 -> 1 - y to vx
      else -> vx to y
    }
  }
}

/** Lens places in one camera's zoom range. Pure (JVM-tested). */
object LensMath {
  /** A range that starts under this has an ultra-wide below the main lens. */
  const val WIDE_BELOW = 0.95f
  /** A lens this much narrower than the main one is a telephoto. */
  private const val TELE_FROM = 1.5f

  data class Range(val min: Float, val max: Float, val tele: Float?) {
    private val wide get() = min < WIDE_BELOW

    fun names(): List<String> = listOfNotNull("main", if (wide) "wide" else null, if (tele != null) "tele" else null)

    /** The zoom ratio where [lens] begins. */
    fun base(lens: String): Float =
      when (lens) {
        "wide" -> if (wide) min else 1f
        "tele" -> tele ?: 1f
        else -> 1f
      }

    /** The camera's zoom ratio for [zoom] on top of [lens], inside what it can do. */
    fun ratio(lens: String, zoom: Float): Float = (base(lens) * zoom.coerceAtLeast(0.1f)).coerceIn(min, max)
  }

  /**
   * How far the telephoto is from the main lens, from how narrow each lens sees ([views]:
   * focal length over sensor width, any order); null with no telephoto. With an ultra-wide
   * ([hasWide]) the main lens is the second widest.
   */
  fun teleRatio(views: List<Float>, hasWide: Boolean): Float? {
    val sorted = views.filter { it > 0f }.sorted()
    val main = sorted.getOrNull(if (hasWide && sorted.size > 1) 1 else 0) ?: return null
    val ratio = sorted.last() / main
    return if (ratio >= TELE_FROM) ratio else null
  }
}
