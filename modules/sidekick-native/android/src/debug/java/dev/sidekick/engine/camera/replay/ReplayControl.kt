package dev.sidekick.engine.camera.replay

import android.content.Context
import android.media.MediaMetadataRetriever
import android.util.Log
import dev.sidekick.engine.camera.LiveCapture

/**
 * Puts a video file where the camera is (debug builds only). The live camera asks LiveCapture's
 * USB-camera factory first, so the replay takes that place: with the camera source on "auto" (the
 * default) the video is filmed instead of the phone's camera until [stop].
 */
object ReplayControl {
  private const val TAG = "SidekickReplay"
  @Volatile var session: ReplaySession? = null
    private set
  private var originalFactory: ((Context, dev.sidekick.engine.camera.CaptureConfig, dev.sidekick.engine.camera.Rates) -> dev.sidekick.engine.camera.FrameSource?)? = null

  fun folder(ctx: Context): String = (ctx.getExternalFilesDir(null) ?: ctx.filesDir).absolutePath + "/replay"

  fun start(ctx: Context, req: ReplayRequest): String? {
    val path = ReplayLogic.resolve(req.file, folder(ctx)) ?: return "refused: the name must stay inside the replay folder"
    if (!java.io.File(path).canRead()) return "cannot read $path"
    val duration = durationMs(path) ?: return "not a video: $path"
    val now = System.currentTimeMillis()
    val s = ReplaySession(path, req, ReplayLogic.sessionStart(now, req.startSec, req.speed), duration)
    if (originalFactory == null) originalFactory = LiveCapture.usbSourceFactory
    session = s
    LiveCapture.usbSourceFactory = { _, _, rates -> session?.let { VideoFileSource(it, rates) } }
    Log.i(TAG, "[replay] started file=${java.io.File(path).name} startedAt=${s.startedAtMs} durationMs=$duration speed=${req.speed} loop=${req.loop}")
    restart()
    return null
  }

  private fun durationMs(path: String): Long? {
    val r = MediaMetadataRetriever()
    return try {
      r.setDataSource(path)
      r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLong()
    } catch (e: Exception) {
      null
    } finally {
      runCatching { r.release() }
    }
  }

  fun stop() {
    session = null
    originalFactory?.let { LiveCapture.usbSourceFactory = it }
    originalFactory = null
    Log.i(TAG, "[replay] stopped")
    restart()
  }

  /** The camera picks its source again (pause and resume is the public way to make it). */
  private fun restart() {
    LiveCapture.setUserPaused(true)
    LiveCapture.setUserPaused(false)
  }
}
