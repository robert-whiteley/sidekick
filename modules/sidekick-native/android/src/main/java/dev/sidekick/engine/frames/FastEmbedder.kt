package dev.sidekick.engine.frames

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import dev.sidekick.engine.OrtShim
import kotlin.math.roundToInt

/**
 * The fast image-text embedder for live frames: TinyCLIP ViT-39M/16 + Text-19M (MIT), int8 ONNX
 * through [OrtShim]. A frame becomes a 512-number vector in well under a second, where the
 * EmbeddingGemma image path takes 6 s or more. Vectors are unit length and stored as int8
 * (x127), so a text query vector made here is comparable by cosine.
 *
 * The text tower takes the 77 token ids as floats (the exported graph casts them back), because
 * [OrtShim.run] carries float tensors only. Tokenizing is done in JS (src/memory/clip-bpe.ts).
 */
object FastEmbedder {
  const val SIZE = 224
  const val DIMS = 512
  const val CONTEXT = 77
  private val MEAN = floatArrayOf(0.48145466f, 0.4578275f, 0.40821073f)
  private val STD = floatArrayOf(0.26862954f, 0.26130258f, 0.27577711f)

  private var visionPath: String? = null
  private var vision = 0L

  /** A unit vector as int8 numbers (x127, rounded, clamped). */
  fun quantise(v: FloatArray): IntArray = IntArray(v.size) { (v[it] * 127f).roundToInt().coerceIn(-127, 127) }

  /** CHW floats of a picture squashed to [SIZE] x [SIZE], CLIP-normalised. */
  fun prepare(bmp: Bitmap): FloatArray {
    val s = if (bmp.width == SIZE && bmp.height == SIZE) bmp else Bitmap.createScaledBitmap(bmp, SIZE, SIZE, true)
    val px = IntArray(SIZE * SIZE)
    s.getPixels(px, 0, SIZE, 0, 0, SIZE, SIZE)
    if (s !== bmp) s.recycle()
    val plane = SIZE * SIZE
    val out = FloatArray(3 * plane)
    for (i in 0 until plane) {
      val p = px[i]
      out[i] = (((p shr 16) and 0xff) / 255f - MEAN[0]) / STD[0]
      out[plane + i] = (((p shr 8) and 0xff) / 255f - MEAN[1]) / STD[1]
      out[2 * plane + i] = ((p and 0xff) / 255f - MEAN[2]) / STD[2]
    }
    return out
  }

  /** The int8 vector of a picture file; null when it cannot be read. */
  @Synchronized
  fun embedImageFile(modelPath: String, threads: Int, photoPath: String): IntArray? {
    val bmp = BitmapFactory.decodeFile(photoPath) ?: return null
    try {
      if (vision == 0L || visionPath != modelPath) {
        unloadLocked()
        vision = OrtShim.create(modelPath, threads)
        dev.sidekick.engine.Hw.log("tinyclip", "backend" to "cpu", "threads" to threads)
        visionPath = modelPath
      }
      val shape = LongArray(8)
      val out = OrtShim.run(vision, prepare(bmp), longArrayOf(1, 3, SIZE.toLong(), SIZE.toLong()), shape)
      return if (out.size == DIMS) quantise(out) else null
    } finally {
      bmp.recycle()
    }
  }

  /** The unit text vector (floats) for 77 token ids; loads the text model for this one call. */
  fun embedText(modelPath: String, ids: FloatArray): FloatArray {
    require(ids.size == CONTEXT) { "need $CONTEXT token ids" }
    val h = OrtShim.create(modelPath, 2)
    try {
      val out = OrtShim.run(h, ids, longArrayOf(1, CONTEXT.toLong()), LongArray(8))
      check(out.size == DIMS) { "unexpected text vector size" }
      return out
    } finally {
      OrtShim.release(h)
    }
  }

  @Synchronized
  fun unload() = unloadLocked()

  private fun unloadLocked() {
    if (vision != 0L) OrtShim.release(vision)
    vision = 0L
    visionPath = null
  }
}
