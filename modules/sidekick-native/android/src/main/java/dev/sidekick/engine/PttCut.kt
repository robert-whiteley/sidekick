package dev.sidekick.engine

/**
 * Long push-to-talk (dictation that runs for minutes, until the mic is tapped again). The speech
 * model decodes a whole clip at once, so a clip of minutes would take very long (and too much
 * memory) to turn into text when the mic is released. Instead, while the user talks, the audio
 * not yet turned into text is cut at a pause every [SETTLE_AFTER] samples: the part before the cut
 * is transcribed once and kept as text, and only the rest stays as audio. Releasing the mic then
 * only has the last stretch left to transcribe, and the live words keep coming however long it
 * runs. Pure; tested in PttCutTest.
 */
object PttCut {
  /** Audio waiting to become text: once there is this much, the older part is settled. */
  const val SETTLE_AFTER = SAMPLE_RATE * 20
  /** Never cut inside the newest audio: those words may still be being said. */
  const val KEEP = SAMPLE_RATE * 3
  /** How far back from there a pause is looked for. */
  const val SEARCH = SAMPLE_RATE * 10
  /** A pause is the quietest stretch of this length. */
  const val WINDOW = SAMPLE_RATE * 3 / 10

  /**
   * Where to cut [audio] (the middle of the quietest [window] between words in the stretch
   * before the newest [keep] samples), or -1 while it is shorter than [settleAfter].
   */
  fun at(
    audio: FloatArray,
    settleAfter: Int = SETTLE_AFTER,
    keep: Int = KEEP,
    search: Int = SEARCH,
    window: Int = WINDOW,
  ): Int {
    if (audio.size < settleAfter) return -1
    val to = audio.size - keep
    val from = maxOf(0, to - search)
    if (to - from < window) return -1
    val hop = maxOf(1, window / 2)
    var best = -1
    var bestEnergy = Double.MAX_VALUE
    var start = from
    while (start + window <= to) {
      var energy = 0.0
      for (i in start until start + window) energy += audio[i] * audio[i]
      // "<=": of equally quiet stretches the latest wins, so as much as possible is settled.
      if (energy <= bestEnergy) {
        bestEnergy = energy
        best = start
      }
      start += hop
    }
    return if (best < 0) -1 else best + window / 2
  }

  /** Takes the first [n] samples off a list of audio chunks (the settled part). */
  fun dropFirst(chunks: MutableList<FloatArray>, n: Int) {
    var left = n
    while (left > 0 && chunks.isNotEmpty()) {
      val first = chunks[0]
      if (first.size <= left) {
        chunks.removeAt(0)
        left -= first.size
      } else {
        chunks[0] = first.copyOfRange(left, first.size)
        left = 0
      }
    }
  }

  /** The settled text and the words of the stretch after it, as one text. */
  fun join(settled: String, rest: String): String =
    listOf(settled.trim(), rest.trim()).filter { it.isNotEmpty() }.joinToString(" ")
}
