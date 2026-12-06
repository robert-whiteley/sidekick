package dev.sidekick.engine

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Matrix
import android.graphics.Paint
import android.util.Base64
import java.io.File
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * A photo of a page made into a scanned page. Where the page's corners are is worked out in JS
 * (src/files/doc-edges.ts) from the small grey picture [gray] gives; [straighten] then pulls
 * those corners to a rectangle and spreads the brightness so paper is white and ink dark.
 * Android's own graphics only: no library, nothing leaves the phone.
 */
object PageScan {
  /** The photo upright, small and grey: width, height and one byte a pixel (base64). */
  fun gray(path: String, maxEdge: Int): Map<String, Any> {
    val b = ModelImage.decodeUpright(path, maxEdge.coerceIn(32, 512)) ?: error("can't read the photo")
    try {
      val w = b.width
      val h = b.height
      val px = IntArray(w * h)
      b.getPixels(px, 0, w, 0, 0, w, h)
      val out = ByteArray(w * h)
      for (i in px.indices) {
        val p = px[i]
        val r = (p shr 16) and 0xff
        val g = (p shr 8) and 0xff
        val bl = p and 0xff
        out[i] = ((r * 77 + g * 150 + bl * 29) shr 8).toByte()
      }
      return mapOf("width" to w, "height" to h, "pixels" to Base64.encodeToString(out, Base64.NO_WRAP))
    } finally {
      b.recycle()
    }
  }

  /**
   * [quad]: the page's corners as fractions of the photo's width and height, clockwise from the
   * top left (x, y eight times). [outWidth] × [outHeight]: the page's size. Brightness [black]
   * and below becomes black, [white] and above white (0–255).
   */
  fun straighten(
    path: String,
    quad: List<Double>,
    outWidth: Int,
    outHeight: Int,
    black: Int,
    white: Int,
    maxEdge: Int,
    outPath: String,
  ): Map<String, Any> {
    if (quad.size != 8) error("four corners needed")
    val src = ModelImage.decodeUpright(path, maxEdge.coerceIn(256, 4096)) ?: error("can't read the photo")
    val scale = maxEdge.coerceIn(256, 4096).toFloat() / max(outWidth, outHeight).coerceAtLeast(1)
    val w = (outWidth * minOf(scale, 1f)).roundToInt().coerceAtLeast(16)
    val h = (outHeight * minOf(scale, 1f)).roundToInt().coerceAtLeast(16)
    val out = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    try {
      val from = FloatArray(8) { quad[it].toFloat() * (if (it % 2 == 0) src.width else src.height) }
      val to = floatArrayOf(0f, 0f, w.toFloat(), 0f, w.toFloat(), h.toFloat(), 0f, h.toFloat())
      val m = Matrix()
      if (!m.setPolyToPoly(from, 0, to, 0, 4)) error("corners don't make a page")
      val paint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
      val lo = black.coerceIn(0, 254)
      val hi = white.coerceIn(lo + 1, 255)
      if (lo > 0 || hi < 255) {
        val gain = 255f / (hi - lo)
        val shift = -lo * gain
        paint.colorFilter =
          ColorMatrixColorFilter(
            ColorMatrix(
              floatArrayOf(
                gain, 0f, 0f, 0f, shift,
                0f, gain, 0f, 0f, shift,
                0f, 0f, gain, 0f, shift,
                0f, 0f, 0f, 1f, 0f,
              ),
            ),
          )
      }
      val canvas = Canvas(out)
      canvas.drawColor(android.graphics.Color.WHITE)
      canvas.drawBitmap(src, m, paint)
      val file = File(outPath)
      file.parentFile?.mkdirs()
      file.outputStream().use { out.compress(Bitmap.CompressFormat.JPEG, 85, it) }
      return mapOf("path" to outPath, "width" to w, "height" to h)
    } finally {
      src.recycle()
      out.recycle()
    }
  }
}
