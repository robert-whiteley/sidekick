package dev.sidekick.engine.camera

import kotlin.math.max

/**
 * Cheap picture-quality numbers for a kept frame, from a small luma grid (about 160 px wide) the
 * sampler already has. Answers use the tags to say "the picture was too dark" instead of guessing,
 * and the sampler prefers the sharpest frame of a short window.
 */
data class FrameQualityTags(val sharp: Float, val dark: Float, val covered: Boolean, val blurred: Boolean)

object FrameQuality {
  /** Variance of the Laplacian below this on a 160 px luma grid reads as blurred. */
  const val BLUR_BELOW = 40f
  /** Mean brightness (0..255) below this reads as dark. */
  const val DARK_BELOW = 35f
  /** Brightness spread (standard deviation) below this reads as a covered or blank lens. */
  const val FLAT_BELOW = 6f

  /** Variance of the 4-neighbour Laplacian over the grid interior; 0 for a grid under 3x3. */
  fun sharpness(luma: IntArray, w: Int, h: Int): Float {
    if (w < 3 || h < 3 || luma.size < w * h) return 0f
    var n = 0
    var sum = 0.0
    var sumSq = 0.0
    for (y in 1 until h - 1) for (x in 1 until w - 1) {
      val i = y * w + x
      val l = (4 * luma[i] - luma[i - 1] - luma[i + 1] - luma[i - w] - luma[i + w]).toDouble()
      sum += l
      sumSq += l * l
      n++
    }
    val mean = sum / n
    return max(0.0, sumSq / n - mean * mean).toFloat()
  }

  /** 0 (black) .. 1 (white) average brightness. */
  fun brightness(luma: IntArray): Float = if (luma.isEmpty()) 0f else (luma.sum().toFloat() / luma.size) / 255f

  private fun spread(luma: IntArray): Float {
    if (luma.isEmpty()) return 0f
    val m = luma.sum().toDouble() / luma.size
    return Math.sqrt(luma.sumOf { (it - m) * (it - m) } / luma.size).toFloat()
  }

  /** `dark` is 1 - brightness (higher is darker). */
  fun tags(luma: IntArray, w: Int, h: Int): FrameQualityTags {
    val bright = brightness(luma) * 255f
    val sharp = sharpness(luma, w, h)
    val covered = bright < DARK_BELOW && spread(luma) < FLAT_BELOW
    return FrameQualityTags(sharp, 1f - bright / 255f, covered, blurred = !covered && sharp < BLUR_BELOW && bright >= DARK_BELOW)
  }

  /** Index of the sharpest candidate; ties go to the earlier one. -1 for none. */
  fun sharpestIndex(sharp: List<Float>): Int = sharp.withIndex().maxByOrNull { it.value }?.let { m -> sharp.indexOfFirst { it == m.value } } ?: -1
}
