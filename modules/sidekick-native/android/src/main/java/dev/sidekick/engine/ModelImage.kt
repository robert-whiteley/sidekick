package dev.sidekick.engine

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapRegionDecoder
import android.graphics.Matrix
import android.graphics.Rect
import android.media.ExifInterface
import java.io.File

/**
 * Camera photos are ~12 MP; the model sees images at well under 1 MP and was given a black image
 * when handed the full-size file. Shrink (and turn upright) to [maxEdge] px (default
 * [DEFAULT_MAX_EDGE]) before the model sees it; this is also much faster to encode.
 */
object ModelImage {
  const val DEFAULT_MAX_EDGE = 768

  /** [outName]: the temp file written; callers that may run at the same time use different names. */
  fun prepare(path: String, maxEdge: Int = DEFAULT_MAX_EDGE, outName: String = "model-input.jpg"): String {
    val edge = maxEdge.coerceIn(64, 4096)
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(path, bounds)
    val w = bounds.outWidth
    val h = bounds.outHeight
    if (w <= 0 || h <= 0) return path
    val rotation = exifRotation(path)
    if (maxOf(w, h) <= edge && rotation == 0) return path

    val out = decodeUpright(path, edge) ?: return path
    val file = File(System.getProperty("java.io.tmpdir") ?: File(path).parent, outName)
    file.outputStream().use { out.compress(Bitmap.CompressFormat.JPEG, 90, it) }
    out.recycle()
    return file.absolutePath
  }

  /** The photo decoded upright (EXIF rotation applied), longest edge at most [maxEdge] px. */
  fun decodeUpright(path: String, maxEdge: Int): Bitmap? {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(path, bounds)
    val w = bounds.outWidth
    val h = bounds.outHeight
    if (w <= 0 || h <= 0) return null
    var sample = 1
    while (maxOf(w, h) / (sample * 2) >= maxEdge) sample *= 2
    val decoded =
      BitmapFactory.decodeFile(path, BitmapFactory.Options().apply { inSampleSize = sample })
        ?: return null
    val scale = minOf(1f, maxEdge.toFloat() / maxOf(decoded.width, decoded.height))
    val rotation = exifRotation(path)
    if (scale == 1f && rotation == 0) return decoded
    val m = Matrix().apply {
      postScale(scale, scale)
      postRotate(rotation.toFloat())
    }
    val out = Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, m, true)
    if (out !== decoded) decoded.recycle()
    return out
  }

  /** The photo's size as it is seen upright (EXIF rotation applied), or null if it can't be read. */
  fun size(path: String): Pair<Int, Int>? {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(path, bounds)
    val w = bounds.outWidth
    val h = bounds.outHeight
    if (w <= 0 || h <= 0) return null
    return if (exifRotation(path) % 180 == 0) w to h else h to w
  }

  /**
   * A part of the upright photo ([x], [y], [w], [h] as fractions of its width and height, from
   * the top left), cut from the original's own pixels and written to [outPath] no larger than
   * [maxEdge] px: a closer look at something small (closer-look.ts). Only that part is decoded,
   * so a 50 MP photo never sits in memory whole. Null if the photo can't be read.
   */
  fun region(path: String, x: Double, y: Double, w: Double, h: Double, maxEdge: Int, outPath: String): Map<String, Any>? {
    val (uw, uh) = size(path) ?: return null
    val rotation = exifRotation(path)
    val stored = storedRect(rotation, x, y, w, h)
    val sw = if (rotation % 180 == 0) uw else uh
    val sh = if (rotation % 180 == 0) uh else uw
    val rect =
      Rect(
        (stored[0] * sw).toInt().coerceIn(0, sw - 1),
        (stored[1] * sh).toInt().coerceIn(0, sh - 1),
        Math.ceil(stored[2] * sw).toInt().coerceIn(1, sw),
        Math.ceil(stored[3] * sh).toInt().coerceIn(1, sh),
      )
    if (rect.width() <= 0 || rect.height() <= 0) return null
    val edge = maxEdge.coerceIn(64, 4096)
    var sample = 1
    while (maxOf(rect.width(), rect.height()) / (sample * 2) >= edge) sample *= 2
    val opts = BitmapFactory.Options().apply { inSampleSize = sample }
    @Suppress("DEPRECATION")
    val decoder = BitmapRegionDecoder.newInstance(path, false) ?: return null
    val decoded: Bitmap? =
      try {
        decoder.decodeRegion(rect, opts)
      } finally {
        decoder.recycle()
      }
    val cut = decoded ?: return null
    val scale = minOf(1f, edge.toFloat() / maxOf(cut.width, cut.height))
    val m = Matrix().apply {
      postScale(scale, scale)
      postRotate(rotation.toFloat())
    }
    val out = if (scale == 1f && rotation == 0) cut else Bitmap.createBitmap(cut, 0, 0, cut.width, cut.height, m, true)
    if (out !== cut) cut.recycle()
    File(outPath).apply { parentFile?.mkdirs() }.outputStream().use { out.compress(Bitmap.CompressFormat.JPEG, 92, it) }
    val result = mapOf("path" to outPath, "width" to out.width, "height" to out.height, "fullWidth" to uw, "fullHeight" to uh)
    out.recycle()
    return result
  }

  /**
   * Where a part of the upright photo lies in the file's own pixels, which are turned by
   * [rotation] degrees (clockwise, to stand upright): left, top, right, bottom as fractions.
   */
  fun storedRect(rotation: Int, x: Double, y: Double, w: Double, h: Double): DoubleArray {
    val x0 = x.coerceIn(0.0, 1.0)
    val y0 = y.coerceIn(0.0, 1.0)
    val x1 = (x + w).coerceIn(x0, 1.0)
    val y1 = (y + h).coerceIn(y0, 1.0)
    return when (((rotation % 360) + 360) % 360) {
      90 -> doubleArrayOf(y0, 1 - x1, y1, 1 - x0)
      180 -> doubleArrayOf(1 - x1, 1 - y1, 1 - x0, 1 - y0)
      270 -> doubleArrayOf(1 - y1, x0, 1 - y0, x1)
      else -> doubleArrayOf(x0, y0, x1, y1)
    }
  }

  private fun exifRotation(path: String): Int =
    try {
      when (
        ExifInterface(path).getAttributeInt(
          ExifInterface.TAG_ORIENTATION,
          ExifInterface.ORIENTATION_NORMAL,
        )
      ) {
        ExifInterface.ORIENTATION_ROTATE_90 -> 90
        ExifInterface.ORIENTATION_ROTATE_180 -> 180
        ExifInterface.ORIENTATION_ROTATE_270 -> 270
        else -> 0
      }
    } catch (_: Exception) {
      0
    }
}
