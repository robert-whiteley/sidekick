package dev.sidekick.engine

import android.graphics.Bitmap
import android.graphics.Color
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * Look-alike styles for a photo, plain bitmap work with no model: watercolour, sketch, cartoon,
 * vintage, sepia and noir. They are filters, not an AI repaint (docs/research/photo-editing.md
 * says why): fast, any size, and the same photo comes out the same way every time.
 */
object PhotoStyle {
  val STYLES = listOf("watercolour", "sketch", "cartoon", "vintage", "sepia", "noir")

  fun apply(b: Bitmap, style: String): Bitmap {
    val px = IntArray(b.width * b.height).also { b.getPixels(it, 0, b.width, 0, 0, b.width, b.height) }
    val w = b.width
    val h = b.height
    val out =
      when (style.lowercase()) {
        "sketch", "pencil" -> sketch(px, w, h)
        "cartoon" -> cartoon(px, w, h)
        "vintage" -> vintage(px, w, h)
        "sepia" -> tone(px, SEPIA)
        "noir", "black and white" -> noir(px)
        else -> watercolour(px, w, h)
      }
    return Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).apply { setPixels(out, 0, w, 0, 0, w, h) }
  }

  private val SEPIA = floatArrayOf(0.393f, 0.769f, 0.189f, 0.349f, 0.686f, 0.168f, 0.272f, 0.534f, 0.131f)

  private fun luma(c: Int) = 0.299f * Color.red(c) + 0.587f * Color.green(c) + 0.114f * Color.blue(c)

  private fun tone(px: IntArray, m: FloatArray): IntArray =
    IntArray(px.size) {
      val c = px[it]
      val r = Color.red(c)
      val g = Color.green(c)
      val bl = Color.blue(c)
      Color.rgb(
        (m[0] * r + m[1] * g + m[2] * bl).roundToInt().coerceIn(0, 255),
        (m[3] * r + m[4] * g + m[5] * bl).roundToInt().coerceIn(0, 255),
        (m[6] * r + m[7] * g + m[8] * bl).roundToInt().coerceIn(0, 255),
      )
    }

  /** Black and white with more contrast than plain grayscale. */
  private fun noir(px: IntArray): IntArray =
    IntArray(px.size) {
      val y = ((luma(px[it]) - 128f) * 1.25f + 128f).roundToInt().coerceIn(0, 255)
      Color.rgb(y, y, y)
    }

  /** Faded colour, a warm cast, lifted blacks and a darker rim. */
  private fun vintage(px: IntArray, w: Int, h: Int): IntArray {
    val out = IntArray(px.size)
    val cx = w / 2f
    val cy = h / 2f
    val maxD = sqrt(cx * cx + cy * cy)
    for (y in 0 until h) for (x in 0 until w) {
      val c = px[y * w + x]
      var r = Color.red(c) * 0.85f + 30f
      var g = Color.green(c) * 0.82f + 24f
      var bl = Color.blue(c) * 0.72f + 20f
      r *= 1.04f
      bl *= 0.94f
      val d = sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy)) / maxD
      val v = 1f - 0.45f * d * d
      out[y * w + x] =
        Color.rgb(
          (r * v).roundToInt().coerceIn(0, 255),
          (g * v).roundToInt().coerceIn(0, 255),
          (bl * v).roundToInt().coerceIn(0, 255),
        )
    }
    return out
  }

  /** Pencil drawing: the grey picture blended with its blurred negative (colour dodge). */
  private fun sketch(px: IntArray, w: Int, h: Int): IntArray {
    val grey = FloatArray(px.size) { luma(px[it]) }
    val blurred = blur(grey, w, h, max(2, min(w, h) / 120), 2)
    return IntArray(px.size) {
      val inv = 255f - blurred[it]
      val v = if (inv >= 255f) 255f else min(255f, grey[it] * 255f / max(1f, inv))
      // A little paper grey so it is not pure white.
      val y = (v * 0.96f + 6f).roundToInt().coerceIn(0, 255)
      Color.rgb(y, y, y)
    }
  }

  /** Flat colours (fewer levels) with dark outlines where the picture changes sharply. */
  private fun cartoon(px: IntArray, w: Int, h: Int): IntArray {
    val grey = FloatArray(px.size) { luma(px[it]) }
    val soft = blur(grey, w, h, max(1, min(w, h) / 300), 1)
    val smooth = smoothColour(px, w, h, max(2, min(w, h) / 180))
    val out = IntArray(px.size)
    for (y in 0 until h) for (x in 0 until w) {
      val i = y * w + x
      val c = smooth[i]
      var edge = 0f
      if (x > 0 && y > 0 && x < w - 1 && y < h - 1) {
        val gx = soft[i + 1] - soft[i - 1]
        val gy = soft[i + w] - soft[i - w]
        edge = sqrt(gx * gx + gy * gy)
      }
      val q = { v: Int -> ((v / 48f).roundToInt() * 48).coerceIn(0, 255) }
      out[i] =
        if (edge > 28f) Color.rgb(25, 25, 30)
        else Color.rgb(q(Color.red(c)), q(Color.green(c)), q(Color.blue(c)))
    }
    return out
  }

  /** Soft washes of colour: smoothed hard, a little brighter and paler, edges kept faintly. */
  private fun watercolour(px: IntArray, w: Int, h: Int): IntArray {
    val smooth = smoothColour(px, w, h, max(3, min(w, h) / 90))
    val grey = FloatArray(px.size) { luma(px[it]) }
    val soft = blur(grey, w, h, max(1, min(w, h) / 400), 1)
    val out = IntArray(px.size)
    for (y in 0 until h) for (x in 0 until w) {
      val i = y * w + x
      val c = smooth[i]
      var edge = 0f
      if (x > 0 && y > 0 && x < w - 1 && y < h - 1) {
        edge = sqrt((soft[i + 1] - soft[i - 1]).let { it * it } + (soft[i + w] - soft[i - w]).let { it * it })
      }
      val line = (1f - (edge / 160f).coerceIn(0f, 0.35f))
      // Washed out toward the paper, with the paper's faint grain.
      val grain = ((x * 7 + y * 13) % 5 - 2)
      fun ch(v: Int) = ((v * 0.82f + 255 * 0.18f) * line + grain).roundToInt().coerceIn(0, 255)
      out[i] = Color.rgb(ch(Color.red(c)), ch(Color.green(c)), ch(Color.blue(c)))
    }
    return out
  }

  /** Box blur of a plane, [passes] times (close to a Gaussian). */
  private fun blur(p: FloatArray, w: Int, h: Int, r: Int, passes: Int): FloatArray {
    var cur = p
    repeat(passes) {
      val tmp = FloatArray(cur.size)
      for (y in 0 until h) {
        var sum = 0f
        for (x in -r..r) sum += cur[y * w + x.coerceIn(0, w - 1)]
        for (x in 0 until w) {
          tmp[y * w + x] = sum / (2 * r + 1)
          sum += cur[y * w + (x + r + 1).coerceIn(0, w - 1)] - cur[y * w + (x - r).coerceIn(0, w - 1)]
        }
      }
      val out = FloatArray(cur.size)
      for (x in 0 until w) {
        var sum = 0f
        for (y in -r..r) sum += tmp[y.coerceIn(0, h - 1) * w + x]
        for (y in 0 until h) {
          out[y * w + x] = sum / (2 * r + 1)
          sum += tmp[(y + r + 1).coerceIn(0, h - 1) * w + x] - tmp[(y - r).coerceIn(0, h - 1) * w + x]
        }
      }
      cur = out
    }
    return cur
  }

  /** Each colour plane blurred, but a pixel far in brightness from its blur keeps more of itself. */
  private fun smoothColour(px: IntArray, w: Int, h: Int, r: Int): IntArray {
    val rr = blur(FloatArray(px.size) { Color.red(px[it]).toFloat() }, w, h, r, 3)
    val gg = blur(FloatArray(px.size) { Color.green(px[it]).toFloat() }, w, h, r, 3)
    val bb = blur(FloatArray(px.size) { Color.blue(px[it]).toFloat() }, w, h, r, 3)
    return IntArray(px.size) {
      val c = px[it]
      val diff = abs(luma(c) - (0.299f * rr[it] + 0.587f * gg[it] + 0.114f * bb[it]))
      val keep = (diff / 60f).coerceIn(0f, 0.6f)
      Color.rgb(
        (rr[it] * (1 - keep) + Color.red(c) * keep).roundToInt().coerceIn(0, 255),
        (gg[it] * (1 - keep) + Color.green(c) * keep).roundToInt().coerceIn(0, 255),
        (bb[it] * (1 - keep) + Color.blue(c) * keep).roundToInt().coerceIn(0, 255),
      )
    }
  }
}

/** Plain geometry for the edits, pure so it is tested on the JVM (PhotoGeometryTest.kt). */
object PhotoGeometry {
  /**
   * The largest upright rectangle with the picture's own shape that fits inside a [w] x [h]
   * picture turned by [degrees] (the turned picture's bounding box is larger; its corners are
   * empty). Returns its width and height in the turned picture's pixels.
   */
  fun insideRotated(w: Int, h: Int, degrees: Double): Pair<Int, Int> {
    val a = Math.toRadians(abs(degrees))
    val sin = kotlin.math.sin(a)
    val cos = kotlin.math.cos(a)
    // The scale at which the w x h rectangle, turned, still holds a rectangle of its own aspect.
    val k = 1.0 / (cos + sin * max(w.toDouble() / h, h.toDouble() / w))
    return max(1, (w * k).roundToInt()) to max(1, (h * k).roundToInt())
  }

  /** The kept pixels grown by [r] (a square window: cheap and enough for an outline). */
  fun grow(keep: BooleanArray, w: Int, h: Int, r: Int): BooleanArray {
    val rows = BooleanArray(keep.size)
    for (y in 0 until h) {
      var count = 0
      for (x in 0 until min(w, r + 1)) if (keep[y * w + x]) count++
      for (x in 0 until w) {
        rows[y * w + x] = count > 0
        val add = x + r + 1
        val drop = x - r
        if (add < w && keep[y * w + add]) count++
        if (drop >= 0 && keep[y * w + drop]) count--
      }
    }
    val out = BooleanArray(keep.size)
    for (x in 0 until w) {
      var count = 0
      for (y in 0 until min(h, r + 1)) if (rows[y * w + x]) count++
      for (y in 0 until h) {
        out[y * w + x] = count > 0
        val add = y + r + 1
        val drop = y - r
        if (add < h && rows[add * w + x]) count++
        if (drop >= 0 && rows[drop * w + x]) count--
      }
    }
    return out
  }
}
