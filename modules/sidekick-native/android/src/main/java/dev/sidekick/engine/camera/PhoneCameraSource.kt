package dev.sidekick.engine.camera

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Matrix
import android.graphics.Rect
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraMetadata
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.params.MeteringRectangle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.util.Range
import android.util.Size
import androidx.camera.camera2.interop.Camera2CameraControl
import androidx.camera.camera2.interop.Camera2CameraInfo
import androidx.camera.camera2.interop.CaptureRequestOptions
import androidx.camera.camera2.interop.ExperimentalCamera2Interop
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.CameraState
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.UseCase
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.LifecycleRegistry
import java.io.File
import java.util.concurrent.Executors

/**
 * The phone's own camera through CameraX (Apache-2.0), with no screen: video goes straight into
 * the encoder's surface, frames for memory come from a low-cost analysis stream at
 * [CaptureConfig.sampleFps], and full-resolution stills are taken on request.
 */
class PhoneCameraSource(private val ctx: Context, private val cfg: CaptureConfig, private val rates: Rates) : FrameSource {
  override var videoSink: VideoSink? = null
  override var onLost: ((String) -> Unit)? = null

  private val main = Handler(Looper.getMainLooper())
  private val analysisExecutor = Executors.newSingleThreadExecutor { Thread(it, "sidekick-frames") }
  private val owner = ServiceLifecycleOwner()
  private var provider: ProcessCameraProvider? = null
  private var capture: ImageCapture? = null
  @Volatile private var lastFrameAt = 0L
  @Volatile private var stopped = false
  private var onFrameCb: ((Frame) -> Unit)? = null
  private var bound: List<UseCase> = emptyList()
  private var rebinds = 0
  private var startedAt = 0L
  private var silentLogged = false

  override fun start(onFrame: (Frame) -> Unit) {
    stopped = false
    onFrameCb = onFrame
    startedAt = System.currentTimeMillis()
    val future = ProcessCameraProvider.getInstance(ctx)
    future.addListener(
      {
        if (stopped) return@addListener
        try {
          bind(future.get(), onFrame)
        } catch (e: Exception) {
          Log.w(TAG, "camera bind failed", e)
          onLost?.invoke("camera unavailable: ${e.message}")
        }
      },
      ContextCompat.getMainExecutor(ctx),
    )
  }

  private fun bind(p: ProcessCameraProvider, onFrame: (Frame) -> Unit) {
    provider = p
    // A rebind replaces what is left of an earlier bind; the first bind takes the camera from the
    // Ask preview with unbindAll.
    if (bound.isNotEmpty()) runCatching { p.unbind(*bound.toTypedArray()) }
    val selector = if (cfg.lens == "front") CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA
    val info = selector.filter(p.availableCameraInfos).firstOrNull() ?: throw IllegalStateException("no ${cfg.lens} camera")
    val rotation = info.sensorRotationDegrees
    val videoSize = Size(cfg.videoHeight * 16 / 9, cfg.videoHeight)

    val analysis =
      ImageAnalysis.Builder()
        // 4:3 is the sensor's whole field of view; 16:9 cuts a quarter of it off top and bottom (the
        // phone check found frames tighter than the Camera app's picture and signs cut off).
        .setResolutionSelector(
          CaptureProfile.analysisSize(cfg.lowPower).let { (w, h) -> selectorFor(Size(w, h), fullView = true) },
        )
        .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
        .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
        .build()
    val intervalMs = (1000f / rates.sampleFps.coerceAtLeast(0.05f)).toLong()
    analysis.setAnalyzer(analysisExecutor) { image ->
      try {
        val now = System.currentTimeMillis()
        rebinds = 0
        silentLogged = false
        if (!stopped && now - lastFrameAt >= intervalMs) {
          lastFrameAt = now
          onFrame(Frame(now, upright(image)))
        }
      } catch (e: Exception) {
        Log.w(TAG, "frame failed", e)
      } finally {
        image.close()
      }
    }

    val useCases = ArrayList<UseCase>()
    useCases.add(analysis)
    val sink = videoSink
    if (sink != null && rates.recordVideo && rates.videoFps > 0) {
      val preview =
        Preview.Builder()
          .setResolutionSelector(selectorFor(videoSize))
          .apply { frameRange(info.supportedFrameRateRanges, rates.videoFps)?.let { setTargetFrameRate(it) } }
          .build()
      preview.setSurfaceProvider(analysisExecutor) { req ->
        val res = req.resolution
        val surface =
          try {
            sink.open(res.width, res.height, rotation)
          } catch (e: Exception) {
            Log.w(TAG, "encoder failed", e)
            req.willNotProvideSurface()
            return@setSurfaceProvider
          }
        // Main executor: the analysis executor is shut down on stop, before this result arrives.
        req.provideSurface(surface, ContextCompat.getMainExecutor(ctx)) { sink.close() }
      }
      useCases.add(preview)
    }
    val still = ImageCapture.Builder().setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY).build()

    p.unbindAll()
    owner.resume()
    var camera: Camera
    capture =
      try {
        camera = p.bindToLifecycle(owner, selector, *(useCases + still).toTypedArray())
        still
      } catch (e: IllegalArgumentException) {
        // Some phones can't run three streams at once: go without separate stills.
        Log.i(TAG, "no still stream: ${e.message}")
        camera = p.bindToLifecycle(owner, selector, *useCases.toTypedArray())
        null
      }
    bound = if (capture != null) useCases + still else useCases
    focusCentre(camera)
    zoomTo(camera)
    watchState(camera)
    scheduleCheck()
  }

  /**
   * Live must keep seeing for as long as it is on, whatever happens to the screen: the Ask preview's
   * teardown unbinds every use case of the app's one camera provider (see [UnbindWatch]). Every
   * second: if ours are no longer bound, say so in the log and bind them again.
   */
  private fun scheduleCheck() {
    main.removeCallbacks(check)
    if (!stopped) main.postDelayed(check, UnbindWatch.CHECK_MS)
  }

  private val check = Runnable {
    val p = provider
    val cb = onFrameCb
    if (stopped || p == null || cb == null) return@Runnable
    val isBound = bound.isNotEmpty() && bound.all { p.isBound(it) }
    when (UnbindWatch.decide(isBound, rebinds)) {
      UnbindWatch.Action.NONE -> {
        val now = System.currentTimeMillis()
        if (UnbindWatch.silent(now, lastFrameAt, startedAt) && !silentLogged) {
          silentLogged = true
          Log.w(TAG, "camera stall: bound but no frame for ${(now - maxOf(lastFrameAt, startedAt)) / 1000} s")
        }
        scheduleCheck()
      }
      UnbindWatch.Action.REBIND -> {
        rebinds++
        Log.w(TAG, "camera stall: use cases unbound (preview surface gone?), rebinding ($rebinds/${UnbindWatch.MAX_REBINDS})")
        try {
          bind(p, cb)
        } catch (e: Exception) {
          Log.w(TAG, "camera rebind failed", e)
          scheduleCheck()
        }
      }
      UnbindWatch.Action.GIVE_UP -> {
        Log.w(TAG, "camera stall: unbound again ${UnbindWatch.MAX_REBINDS} times with no frame, giving up")
        onLost?.invoke("camera unavailable: taken by another part of the app")
      }
    }
  }

  /**
   * The camera closed with an error after the bind (in use, unavailable, its graph closed):
   * reported once, so the capture can open it again ([OpenRetry]). Before, a bind that went
   * through but whose device never opened was never noticed (Pixel 5, first Live switch-on).
   */
  private fun watchState(camera: Camera) {
    var reported = false
    camera.cameraInfo.cameraState.observe(owner) { state ->
      val err = state.error ?: return@observe
      if (reported || stopped || state.type != CameraState.Type.CLOSED) return@observe
      reported = true
      Log.w(TAG, "camera closed with error ${err.code}")
      onLost?.invoke("camera unavailable: error ${err.code}")
    }
  }

  /** The lens and zoom asked for ([CaptureConfig.lens], [CaptureConfig.zoom]): a place in the camera's zoom range. */
  private fun zoomTo(camera: Camera) {
    if (cfg.lens == "front" || (cfg.lens == "back" && cfg.zoom == 1f)) return
    try {
      camera.cameraControl.setZoomRatio(CameraReach.lenses(ctx, camera.cameraInfo).ratio(cfg.lens, cfg.zoom))
    } catch (e: Exception) {
      Log.w(TAG, "zoom not set", e)
    }
  }

  /**
   * Continuous autofocus on the middle of the picture, where the user holds what they ask about.
   * With only the analysis stream bound the focus stayed far away, so a label at 30–50 cm was
   * never sharp and its text read as garbage (phone check, 30 Nov). Phones without focus control
   * keep their own.
   */
  @androidx.annotation.OptIn(ExperimentalCamera2Interop::class)
  private fun focusCentre(camera: Camera) {
    try {
      val info = Camera2CameraInfo.from(camera.cameraInfo)
      val modes = info.getCameraCharacteristic(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES) ?: return
      if (CameraMetadata.CONTROL_AF_MODE_CONTINUOUS_PICTURE !in modes) return
      val opts = CaptureRequestOptions.Builder()
        .setCaptureRequestOption(CaptureRequest.CONTROL_AF_MODE, CameraMetadata.CONTROL_AF_MODE_CONTINUOUS_PICTURE)
      val area = info.getCameraCharacteristic(CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE)
      if (area != null) {
        val w = area.width() / 3
        val h = area.height() / 3
        val box = Rect(area.left + w, area.top + h, area.left + 2 * w, area.top + 2 * h)
        val centre = arrayOf(MeteringRectangle(box, MeteringRectangle.METERING_WEIGHT_MAX))
        if ((info.getCameraCharacteristic(CameraCharacteristics.CONTROL_MAX_REGIONS_AF) ?: 0) > 0)
          opts.setCaptureRequestOption(CaptureRequest.CONTROL_AF_REGIONS, centre)
        // Exposure from the middle too: a bright window behind a label left its text dark.
        if ((info.getCameraCharacteristic(CameraCharacteristics.CONTROL_MAX_REGIONS_AE) ?: 0) > 0)
          opts.setCaptureRequestOption(CaptureRequest.CONTROL_AE_REGIONS, centre)
      }
      Camera2CameraControl.from(camera.cameraControl).setCaptureRequestOptions(opts.build())
    } catch (e: Exception) {
      Log.w(TAG, "centre focus not set", e)
    }
  }

  override fun stop() {
    stopped = true
    main.post {
      main.removeCallbacks(check)
      runCatching { provider?.unbindAll() }
      owner.destroy()
      capture = null
      analysisExecutor.shutdown()
    }
  }

  override fun takeStill(file: File, done: (Boolean) -> Unit) {
    val c = capture ?: return done(false)
    if (stopped) return done(false)
    c.takePicture(
      ImageCapture.OutputFileOptions.Builder(file).build(),
      analysisExecutor,
      object : ImageCapture.OnImageSavedCallback {
        override fun onImageSaved(output: ImageCapture.OutputFileResults) = done(true)

        override fun onError(e: ImageCaptureException) {
          Log.w(TAG, "still failed", e)
          done(false)
        }
      },
    )
  }

  private fun upright(image: ImageProxy): Bitmap {
    val bmp = image.toBitmap()
    val deg = image.imageInfo.rotationDegrees
    if (deg == 0) return bmp
    val m = Matrix().apply { postRotate(deg.toFloat()) }
    return Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true).also { if (it !== bmp) bmp.recycle() }
  }

  /** In a service there's no screen: a lifecycle that is "resumed" while capturing. */
  private class ServiceLifecycleOwner : LifecycleOwner {
    private val registry = LifecycleRegistry(this)
    override val lifecycle: Lifecycle
      get() = registry

    fun resume() {
      if (registry.currentState != Lifecycle.State.DESTROYED) registry.currentState = Lifecycle.State.RESUMED
    }

    fun destroy() {
      if (registry.currentState != Lifecycle.State.INITIALIZED) registry.currentState = Lifecycle.State.DESTROYED
    }
  }

  companion object {
    private const val TAG = "SidekickCamera"

    private fun selectorFor(size: Size, fullView: Boolean = false) =
      ResolutionSelector.Builder()
        .apply { if (fullView) setAspectRatioStrategy(AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY) }
        .setResolutionStrategy(ResolutionStrategy(size, ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER))
        .build()

    /** The camera range that reaches [fps] with the lowest top speed (less work); the encoder drops the rest. */
    fun frameRange(ranges: Set<Range<Int>>, fps: Int): Range<Int>? =
      ranges.filter { it.upper >= fps }.minWithOrNull(compareBy<Range<Int>>({ it.upper }, { it.lower }))
  }
}
