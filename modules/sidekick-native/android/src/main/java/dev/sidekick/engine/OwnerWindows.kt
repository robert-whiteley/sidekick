package dev.sidekick.engine

/**
 * The owner's voice in a line someone else talked over. A voiceprint of the whole line is
 * pulled towards whoever is louder for longer, so a wake-word ask said while another person
 * talked scored 0.22 against the owner and 0.80 against the other voice (phone, 1 Dec) and was
 * turned away. The line is checked again in [WIN_SEC] windows every [HOP_SEC]: where the owner's
 * words stand out, a window is mostly theirs. Only for lines that called Sidekick (the wake word
 * was heard or said) and failed the whole-line check, so plain talk costs nothing more.
 * Measured in bench/voice/wake_noise.py ("win"). Pure; tested in OwnerWindowsTest.
 */
object OwnerWindows {
  /** CAM++'s shortest reliable clip (OwnerBarge.MIN_VOICEPRINT_SEC). */
  const val WIN_SEC = OwnerBarge.MIN_VOICEPRINT_SEC
  const val HOP_SEC = 0.5f
  /** Shorter lines have no window that differs much from the whole line. */
  const val MIN_LINE_SEC = 2.0f
  /** At most this many windows (a 25 s line would otherwise take 47 voiceprints). */
  const val MAX_WINDOWS = 12

  /** [start, end) sample ranges of the windows of a line [length] samples long; none if short. */
  fun ranges(length: Int, rate: Int = SAMPLE_RATE): List<IntRange> {
    val win = (WIN_SEC * rate).toInt()
    val hop = (HOP_SEC * rate).toInt()
    if (length < MIN_LINE_SEC * rate) return emptyList()
    val starts = (0..length - win step hop).toList()
    // Spread over the whole line when there would be more than MAX_WINDOWS.
    val picked =
      if (starts.size <= MAX_WINDOWS) starts
      else List(MAX_WINDOWS) { i -> starts[(i * (starts.size - 1)) / (MAX_WINDOWS - 1)] }
    return picked.map { it until it + win }
  }

  /**
   * The best window's similarity to [owner], or null when no window gave a voiceprint.
   * [voiceprint] is called once per window (CAM++, ~50 ms each on a phone).
   */
  fun best(audio: FloatArray, owner: FloatArray, voiceprint: (FloatArray) -> FloatArray?): Float? {
    var best: Float? = null
    for (r in ranges(audio.size)) {
      val v = voiceprint(audio.copyOfRange(r.first, r.last + 1)) ?: continue
      val sim = Turns.cosine(v, owner)
      if (best == null || sim > best) best = sim
    }
    return best
  }
}
