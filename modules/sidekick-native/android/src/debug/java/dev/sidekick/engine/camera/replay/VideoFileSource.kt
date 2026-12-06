package dev.sidekick.engine.camera.replay

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageFormat
import android.graphics.Matrix
import android.graphics.Rect
import android.graphics.YuvImage
import android.media.Image
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaExtractor
import android.media.MediaFormat
import android.util.Log
import dev.sidekick.engine.camera.Frame
import dev.sidekick.engine.camera.FrameSource
import dev.sidekick.engine.camera.Rates
import dev.sidekick.engine.camera.VideoSink
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream

/**
 * A video file played in real time as if it were the camera (debug builds only). Frames are decoded
 * at the file's own pace, given the time they are shown (not the time they were filmed), and handed
 * on like a phone camera's: the same sampler, recorder, OCR and embedding run on them. Where the
 * video is follows the wall clock of the [ReplaySession], so a restart of the camera (a heat
 * throttle, a lens change) carries on where the video would be now.
 */
class ReplaySession(val path: String, val request: ReplayRequest, val startedAtMs: Long, val durationMs: Long) {
  val speed get() = request.speed
  val loop get() = request.loop
}

class VideoFileSource(private val session: ReplaySession, private val rates: Rates) : FrameSource {
  override var videoSink: VideoSink? = null
  override var onLost: ((String) -> Unit)? = null

  @Volatile private var stopped = false
  @Volatile private var latest: Bitmap? = null
  private var worker: Thread? = null

  override fun start(onFrame: (Frame) -> Unit) {
    stopped = false
    worker = Thread({ run(onFrame) }, "sidekick-replay").also { it.start() }
  }

  override fun stop() {
    stopped = true
    worker?.interrupt()
  }

  override fun takeStill(file: File, done: (Boolean) -> Unit) {
    val b = latest ?: return done(false)
    try {
      FileOutputStream(file).use { b.compress(Bitmap.CompressFormat.JPEG, 92, it) }
      done(true)
    } catch (e: Exception) {
      done(false)
    }
  }

  private fun run(onFrame: (Frame) -> Unit) {
    val extractor = MediaExtractor()
    var codec: MediaCodec? = null
    var sinkOpen = false
    var surface: android.view.Surface? = null
    try {
      extractor.setDataSource(session.path)
      val track = (0 until extractor.trackCount).firstOrNull { extractor.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true }
        ?: return lost("no video track")
      extractor.selectTrack(track)
      val fmt = extractor.getTrackFormat(track)
      val mime = fmt.getString(MediaFormat.KEY_MIME)!!
      val rotation = if (fmt.containsKey(MediaFormat.KEY_ROTATION)) fmt.getInteger(MediaFormat.KEY_ROTATION) else 0
      fmt.setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)
      val c = MediaCodec.createDecoderByType(mime)
      codec = c
      c.configure(fmt, null, null, 0)
      c.start()
      val vw = if (rotation % 180 == 0) fmt.getInteger(MediaFormat.KEY_WIDTH) else fmt.getInteger(MediaFormat.KEY_HEIGHT)
      val vh = if (rotation % 180 == 0) fmt.getInteger(MediaFormat.KEY_HEIGHT) else fmt.getInteger(MediaFormat.KEY_WIDTH)
      val sink = videoSink
      if (sink != null && rates.recordVideo && rates.videoFps > 0) {
        surface = sink.open(vw, vh, 0)
        sinkOpen = true
      }
      val sampleEvery = (1000f / rates.sampleFps.coerceAtLeast(0.05f)).toLong()
      val videoEvery = if (rates.videoFps > 0) 1000L / rates.videoFps else Long.MAX_VALUE
      var lastSample = 0L
      var lastVideo = 0L

      var (loopIndex, posMs) = ReplayLogic.position(System.currentTimeMillis(), session.startedAtMs, session.durationMs, session.speed, session.loop)
        ?: return lost("replay finished")
      extractor.seekTo(posMs * 1000, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
      val info = MediaCodec.BufferInfo()
      var inputDone = false
      while (!stopped) {
        if (!inputDone) {
          val i = c.dequeueInputBuffer(5_000)
          if (i >= 0) {
            val n = extractor.readSampleData(c.getInputBuffer(i)!!, 0)
            if (n < 0) {
              c.queueInputBuffer(i, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inputDone = true
            } else {
              c.queueInputBuffer(i, 0, n, extractor.sampleTime, 0)
              extractor.advance()
            }
          }
        }
        val o = c.dequeueOutputBuffer(info, 5_000)
        if (o < 0) continue
        val eos = info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0
        val ptsMs = info.presentationTimeUs / 1000
        val show = !eos && ptsMs >= posMs
        if (show) {
          val due = ReplayLogic.wallFor(session.startedAtMs, loopIndex, ptsMs, session.durationMs, session.speed)
          var now = System.currentTimeMillis()
          if (due - now > 0) {
            Thread.sleep(due - now)
            now = System.currentTimeMillis()
          }
          val late = now - due
          val needSample = ReplayLogic.due(lastSample, now, sampleEvery)
          val needVideo = surface != null && ReplayLogic.due(lastVideo, now, videoEvery)
          if (late < 400 && (needSample || needVideo)) {
            val image = c.getOutputImage(o)
            val bmp = if (image != null) upright(toBitmap(image), rotation) else null
            image?.close()
            if (bmp != null) {
              latest = bmp
              if (needSample) {
                lastSample = now
                Log.i(TAG, "[replay] frame at=$now video=${"%.1f".format(ReplayLogic.videoSecond(now, session.startedAtMs, session.durationMs, session.speed))}")
                onFrame(Frame(now, bmp.copy(Bitmap.Config.ARGB_8888, false)))
              }
              if (needVideo) {
                lastVideo = now
                draw(surface!!, bmp)
              }
            }
          }
        }
        c.releaseOutputBuffer(o, false)
        if (eos) {
          if (!session.loop) return lost("replay finished")
          loopIndex += 1
          posMs = 0
          extractor.seekTo(0, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
          c.flush()
          inputDone = false
        }
      }
    } catch (e: InterruptedException) {
      // stopped
    } catch (e: Exception) {
      if (!stopped) {
        Log.w(TAG, "[replay] failed", e)
        lost("replay failed: ${e.message}")
      }
    } finally {
      runCatching { codec?.stop() }
      runCatching { codec?.release() }
      runCatching { extractor.release() }
      if (sinkOpen) runCatching { videoSink?.close() }
    }
  }

  private fun lost(reason: String) {
    if (!stopped) onLost?.invoke(reason)
  }

  /** Draws the frame into the encoder's input surface (the phone camera draws there directly). */
  private fun draw(surface: android.view.Surface, bmp: Bitmap) {
    try {
      val canvas = surface.lockHardwareCanvas()
      try {
        canvas.drawBitmap(bmp, null, Rect(0, 0, canvas.width, canvas.height), null)
      } finally {
        surface.unlockCanvasAndPost(canvas)
      }
    } catch (e: Exception) {
      Log.w(TAG, "[replay] video frame not drawn: ${e.message}")
    }
  }

  private fun upright(bmp: Bitmap, deg: Int): Bitmap {
    if (deg == 0) return bmp
    return Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, Matrix().apply { postRotate(deg.toFloat()) }, true)
  }

  private fun toBitmap(image: Image): Bitmap {
    val crop = image.cropRect
    val w = crop.width()
    val h = crop.height()
    val nv21 = ByteArray(w * h * 3 / 2)
    val y = image.planes[0]
    var pos = 0
    for (row in 0 until h) {
      val buf = y.buffer
      buf.position(y.rowStride * (row + crop.top) + y.pixelStride * crop.left)
      if (y.pixelStride == 1) {
        buf.get(nv21, pos, w)
        pos += w
      } else {
        for (col in 0 until w) nv21[pos++] = buf.get(buf.position() + col * y.pixelStride)
      }
    }
    val u = image.planes[1]
    val v = image.planes[2]
    for (row in 0 until h / 2) {
      for (col in 0 until w / 2) {
        val ui = u.rowStride * (row + crop.top / 2) + u.pixelStride * (col + crop.left / 2)
        val vi = v.rowStride * (row + crop.top / 2) + v.pixelStride * (col + crop.left / 2)
        nv21[pos++] = v.buffer.get(vi)
        nv21[pos++] = u.buffer.get(ui)
      }
    }
    val out = ByteArrayOutputStream()
    YuvImage(nv21, ImageFormat.NV21, w, h, null).compressToJpeg(Rect(0, 0, w, h), 92, out)
    val bytes = out.toByteArray()
    return BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
  }

  companion object {
    private const val TAG = "SidekickReplay"
  }
}
