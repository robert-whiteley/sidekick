package dev.sidekick.engine

/**
 * The wake word said in one breath with the question ("Hey Sidekick what time is it"). The wake
 * word spotter fires while the question is still being said, so the line the voice detector closes
 * holds both. Whether a line is a question is decided on the mic thread from where the wake word
 * fell in the audio (never from a clock read after speech-to-text, which can take seconds while it
 * loads again: the question used to arrive after its window had shut and was kept as a "Someone"
 * line). The question is then the words after the wake word. Pure; tested in WakeCutTest.
 */
object WakeCut {
  /**
   * The spotter fires a little after the wake word ends (it decodes in chunks). A line that ended
   * up to this long before it fired still held the wake word.
   */
  const val LAG_SAMPLES = SAMPLE_RATE

  /**
   * How a line relates to the last wake word. [id]: that wake word (its sample index), so the
   * speech thread answers it once. [offset]: where it fired inside the line's audio, or -1 when
   * the line began after it (a question after a pause). [onlyWake]: the line ended before the
   * spotter fired, so it is the wake word alone and needs no speech-to-text.
   */
  data class Tag(val id: Long, val offset: Int, val onlyWake: Boolean)

  /**
   * The wake word's [Tag] for the line of audio [audioStart, segEnd) whose speech began at
   * [segStart] (absolute samples; the audio starts a little earlier, see PreRoll), or null when
   * the line has nothing to do with it. [wakeAt]: where the spotter fired (-1: not yet); [window]:
   * how long after it a question may start.
   */
  fun tag(audioStart: Long, segStart: Long, segEnd: Long, wakeAt: Long, window: Long, lag: Int = LAG_SAMPLES): Tag? {
    if (wakeAt < 0) return null
    if (segStart < wakeAt) {
      if (segEnd + lag < wakeAt) return null
      val offset = (wakeAt - audioStart).coerceIn(0L, segEnd - audioStart).toInt()
      return Tag(wakeAt, offset, segEnd <= wakeAt)
    }
    return if (segStart - wakeAt <= window) Tag(wakeAt, -1, false) else null
  }

  fun normalize(s: String) = s.lowercase().replace(Regex("[^a-z0-9 ]"), " ").trim().replace(Regex("\\s+"), " ")

  /**
   * How many words, from [word] on, are the wake phrase's last word: 1, 2 or 3 when the model
   * split it ([next], [third]: "side kick", or "si de kick" said very slowly), 0 when it is not. A
   * letter or two of mishearing is allowed ("sidekik", "sigh kick").
   */
  fun isWake(word: String, next: String?, wakePhrase: String, third: String? = null): Int {
    val last = normalize(wakePhrase).split(" ").last()
    if (last.isEmpty()) return 0
    val w = normalize(word).replace(" ", "")
    if (close(w, last)) return 1
    if (next == null) return 0
    val two = w + normalize(next).replace(" ", "")
    if (close(two, last)) return 2
    // Only while the pieces are still short of the word: "side kick" + "it" is not a third piece.
    if (third != null && two.length < last.length && close(two + normalize(third).replace(" ", ""), last)) return 3
    return 0
  }

  private fun close(a: String, b: String): Boolean {
    if (a.isEmpty()) return false
    if (a == b) return true
    val allowed = if (b.length >= 6) 2 else 0
    return allowed > 0 && distance(a, b) <= allowed
  }

  private fun distance(a: String, b: String): Int {
    var prev = IntArray(b.length + 1) { it }
    for (i in 1..a.length) {
      val cur = IntArray(b.length + 1)
      cur[0] = i
      for (j in 1..b.length) {
        cur[j] = minOf(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + if (a[i - 1] == b[j - 1]) 0 else 1)
      }
      prev = cur
    }
    return prev[b.length]
  }

  /**
   * The question in a line that holds the wake word: the words after the last wake word heard
   * before the spotter fired at [wakeSec] (words: text with start time in seconds). When the
   * transcript has no wake word there (speech-to-text dropped or misheard it), the whole line
   * minus a leading wake phrase.
   */
  fun request(words: List<Pair<String, Float>>, wakeSec: Float, wakePhrase: String): String {
    var after = -1
    for (i in words.indices) {
      if (words[i].second > wakeSec) break
      val n = isWake(words[i].first, words.getOrNull(i + 1)?.first, wakePhrase, words.getOrNull(i + 2)?.first)
      if (n > 0) after = i + n
    }
    if (after >= 0) return tidy(words.drop(after).joinToString(" ") { it.first })
    return strip(words.joinToString(" ") { it.first }, wakePhrase)
  }

  /**
   * Whether [raw] begins with the wake phrase or just its last word ("Sidekick, …"), the way
   * [isWake] hears it: split or a letter or two off, after at most the phrase's leading words
   * heard as anything ("A side kick, what is …"). This is the check when the spotter missed the
   * wake word, as it did for very slow speech (phone, vc17: no wake in 2 of 3 runs at rate -7).
   */
  fun startsWithWake(raw: String, wakePhrase: String): Boolean {
    val n = normalize(raw)
    val phrase = normalize(wakePhrase)
    if (n.startsWith(phrase) || n.startsWith(phrase.split(" ").last())) return true
    val words = raw.trim().split(Regex("\\s+")).filter { normalize(it).isNotEmpty() }
    return wakeEnd(words, wakePhrase, phrase.split(" ").size) >= 0
  }

  /**
   * "Hey Sidekick, what's this?" -> "what's this?" (also drops a mis-heard first word or two). The
   * wake word may be split or a letter off ([isWake]): slow speech gave "A side kick.", which was
   * kept whole and answered as a question of its own.
   */
  fun strip(raw: String, wakePhrase: String): String {
    val words = raw.trim().split(Regex("\\s+"))
    val end = wakeEnd(words, wakePhrase, normalize(wakePhrase).split(" ").size + 2)
    return tidy((if (end >= 0) words.drop(end) else words).joinToString(" "))
  }

  /**
   * Whether a line is the wake word and nothing else ("Hey Sidekick.", or slow speech heard as "A
   * side kick."). In the follow-up window such a line was taken whole as a question and answered
   * on its own (with what Sidekick is), and the question said after it was answered apart. It
   * asks nothing: the next line is the question. A line with anything more is kept as it is.
   */
  fun isOnlyWake(raw: String, wakePhrase: String): Boolean {
    val words = raw.trim().split(Regex("\\s+")).filter { normalize(it).isNotEmpty() }
    if (words.isEmpty()) return false
    return wakeEnd(words, wakePhrase, normalize(wakePhrase).split(" ").size) == words.size
  }

  /** Where the wake word ends in [words] if it starts among the first [within] of them, else -1. */
  private fun wakeEnd(words: List<String>, wakePhrase: String, within: Int): Int {
    for (i in 0 until minOf(within, words.size)) {
      val n = isWake(words[i], words.getOrNull(i + 1), wakePhrase, words.getOrNull(i + 2))
      if (n > 0) return i + n
    }
    return -1
  }

  private fun tidy(s: String) = s.trim().trimStart(',', '.', ' ', '!', '?')
}
