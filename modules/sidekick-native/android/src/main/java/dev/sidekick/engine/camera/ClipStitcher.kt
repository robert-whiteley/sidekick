package dev.sidekick.engine.camera

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import android.util.Log
import java.io.File
import java.nio.ByteBuffer

/**
 * Joins closed video segments (each starts at a key frame and has no sound) into one MP4 without
 * re-encoding, for a clip to play, save or share ([Clips.plan] says which segments). A segment
 * whose picture size or codec differs from the first (the camera was switched in between) ends the
 * clip there: one file has one format.
 */
object ClipStitcher {
  private const val TAG = "SidekickClip"
  private const val KEEP_MS = 60 * 60_000L

  /** Writes [plan] to [out]; the number of segments joined (0 = nothing written). */
  fun stitch(plan: ClipPlan, out: File): Int {
    out.parentFile?.mkdirs()
    val tmp = File(out.parentFile, out.name + ".tmp")
    var muxer: MediaMuxer? = null
    var track = -1
    var joined = 0
    var first: MediaFormat? = null
    var lastUs = -1L
    val buf = ByteBuffer.allocate(2 * 1024 * 1024)
    val info = MediaCodec.BufferInfo()
    try {
      for (seg in plan.segments) {
        val ex = MediaExtractor()
        try {
          ex.setDataSource(seg.path)
          val i = (0 until ex.trackCount).firstOrNull { ex.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("video/") == true } ?: continue
          val fmt = ex.getTrackFormat(i)
          if (first == null) {
            first = fmt
            val m = MediaMuxer(tmp.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
            if (fmt.containsKey(MediaFormat.KEY_ROTATION)) m.setOrientationHint(fmt.getInteger(MediaFormat.KEY_ROTATION))
            track = m.addTrack(fmt)
            m.start()
            muxer = m
          } else if (!sameShape(first, fmt)) {
            Log.i(TAG, "clip ends at ${File(seg.path).name}: the picture format changed")
            break
          }
          ex.selectTrack(i)
          val base = Clips.baseUs(seg.startMs, plan.fileStartMs, lastUs)
          while (true) {
            buf.clear()
            val n = ex.readSampleData(buf, 0)
            if (n < 0) break
            info.set(0, n, base + ex.sampleTime, if (ex.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0)
            muxer?.writeSampleData(track, buf, info)
            lastUs = info.presentationTimeUs
            ex.advance()
          }
          joined++
        } catch (e: Exception) {
          Log.w(TAG, "segment ${File(seg.path).name} skipped", e)
        } finally {
          runCatching { ex.release() }
        }
      }
    } finally {
      val m = muxer
      if (m != null) {
        runCatching { m.stop() }
        runCatching { m.release() }
      }
    }
    if (joined == 0) {
      tmp.delete()
      return 0
    }
    out.delete()
    if (!tmp.renameTo(out)) {
      tmp.delete()
      return 0
    }
    return joined
  }

  /** Clips older than an hour go (the share or save has copied what it needs by then). */
  fun cleanOld(dir: File, now: Long = System.currentTimeMillis()) {
    dir.listFiles()?.forEach { if (now - it.lastModified() > KEEP_MS) it.delete() }
  }

  private fun sameShape(a: MediaFormat, b: MediaFormat): Boolean =
    a.getString(MediaFormat.KEY_MIME) == b.getString(MediaFormat.KEY_MIME) &&
      a.getInteger(MediaFormat.KEY_WIDTH) == b.getInteger(MediaFormat.KEY_WIDTH) &&
      a.getInteger(MediaFormat.KEY_HEIGHT) == b.getInteger(MediaFormat.KEY_HEIGHT)
}
