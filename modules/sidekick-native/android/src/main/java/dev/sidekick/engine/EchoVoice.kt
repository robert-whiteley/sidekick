package dev.sidekick.engine

/**
 * Sidekick's own voice coming back through the mic, told apart by whose voice it is, not by what
 * it says. Sidekick's voice is known exactly: a voiceprint of its synthesized speech is taken once
 * ([TtsPrint]). A mic segment that sounds like it, and not like the user, is dropped; the front of
 * a segment that does is trimmed off ("<its words> what time is it" keeps the question). Speech
 * that matches neither voice (another person, the user quoting the answer) is never touched: the
 * voiceprint says who talked, whatever the words. The user's voiceprint is the enrolled owner's,
 * or the one learned passively from their first lines ([PassiveVoice]).
 *
 * Text matching is a last resort only: a line that is a near-exact copy of what was just said is
 * dropped when the voice check leans the same way, at a lower bar ([SIDEKICK_WEAK]). Partial text
 * is never stripped. Pure logic (no Android): tested in EchoVoiceTest.
 */
object EchoVoice {
  enum class Who { SIDEKICK, USER, OTHER }

  /** How far back the words Sidekick said count for the last-resort text check. */
  const val TEXT_WINDOW_MS = 10_000L

  /** A line this near Sidekick's voiceprint is its own voice. Calibrated on a phone (needs-device). */
  const val SIDEKICK_MIN = 0.50f

  /** The lower bar when the words are also a near-exact copy of what Sidekick just said. */
  const val SIDEKICK_WEAK = 0.35f

  /** How much nearer Sidekick's voice than the user's a line must be to be called Sidekick's. */
  const val SIDEKICK_LEAD = 0.15f

  /** Windows for trimming a line's front: CAM++'s shortest reliable clip, moved by [HOP_SEC]. */
  const val WIN_SEC = OwnerBarge.MIN_VOICEPRINT_SEC
  const val HOP_SEC = 0.5f
  const val MAX_WINDOWS = 12

  /**
   * Whose voice [line] is. A voiceprint missing (a clip too short, no Sidekick voiceprint yet)
   * is never Sidekick's: what cannot be told is kept.
   */
  fun who(line: FloatArray?, tts: FloatArray?, user: FloatArray?, textMatch: Boolean = false): Who {
    if (line == null) return Who.OTHER
    val su = if (user != null) Turns.cosine(line, user) else -1f
    if (tts != null) {
      val st = Turns.cosine(line, tts)
      val bar = if (textMatch) SIDEKICK_WEAK else SIDEKICK_MIN
      if (st >= bar && (user == null || su < st - SIDEKICK_LEAD)) return Who.SIDEKICK
    }
    return if (user != null && su >= OwnerAsk.VOICE) Who.USER else Who.OTHER
  }

  /** What to do with a mic line: [from] is where to keep it from (0: all), [drop]: none of it. */
  data class Verdict(val from: Int, val drop: Boolean, val note: String)

  /**
   * [audio] checked for Sidekick's voice at its start. [voiceprint] gives a clip's print (null
   * when too short). A short line is judged whole; a longer one in windows from its start: all
   * Sidekick's, dropped; a leading run of Sidekick's, trimmed off where the user's voice takes
   * over (the middle of the overlap between the last window of it and the first of theirs).
   */
  fun check(audio: FloatArray, tts: FloatArray?, user: FloatArray?, voiceprint: (FloatArray) -> FloatArray?): Verdict {
    if (tts == null) return Verdict(0, false, "no voiceprint of Sidekick's voice yet")
    val rate = SAMPLE_RATE
    val win = (WIN_SEC * rate).toInt()
    val hop = (HOP_SEC * rate).toInt()
    if (audio.size < OwnerWindows.MIN_LINE_SEC * rate) {
      val v = voiceprint(OwnerAsk.clip(audio, win))
      return if (who(v, tts, user) == Who.SIDEKICK) Verdict(0, true, "the whole line") else Verdict(0, false, "")
    }
    var k = 0
    var start = 0
    var sawNext = false
    while (start + win <= audio.size && k < MAX_WINDOWS) {
      val v = voiceprint(audio.copyOfRange(start, start + win))
      if (who(v, tts, user) != Who.SIDEKICK) {
        sawNext = true
        break
      }
      k++
      start += hop
    }
    return when {
      k == 0 -> Verdict(0, false, "")
      !sawNext && start + win > audio.size -> Verdict(0, true, "every window of the line")
      !sawNext -> Verdict(0, false, "") // only the first windows were checked: not enough to cut
      else -> Verdict(minOf(audio.size, k * hop + (win - hop) / 2), false, "the first ${k} windows")
    }
  }

  private fun words(s: String) =
    s.lowercase().replace(Regex("[^a-z0-9' ]"), " ").split(Regex("\\s+")).filter { it.isNotBlank() }

  /**
   * [heard] is a near-exact copy of a stretch of what Sidekick [said]: at least three words, and
   * all but one word in ten of both in the same order. A partial overlap is never a match.
   */
  fun nearExact(heard: String, said: String): Boolean {
    val h = words(heard)
    val s = words(said)
    if (h.size < 3 || s.isEmpty()) return false
    var best = 0
    for (i in s.indices) {
      var j = 0
      var k = i
      var hits = 0
      // Greedy walk: heard words in order against the spoken ones, one slip of a word allowed per ten.
      while (j < h.size && k < s.size) {
        if (h[j] == s[k]) hits++
        j++
        k++
      }
      if (hits > best) best = hits
    }
    return best >= h.size * 0.9f && h.size >= 3
  }
}

/**
 * The user's voice learned without an enrolment step: each line they say in voice chat that is
 * clearly not Sidekick's voice, and (once a first voice is held) near the voice held, is averaged
 * in. Another person's line is not near it and is left out. Kept on the phone only, encrypted
 * ([VoiceVault]), and deleted by [PassiveVoice.clear]. Pure averaging here; storage in
 * [UserVoice].
 */
class PassiveVoice(initial: FloatArray? = null, private var count: Int = if (initial != null) 1 else 0) {
  var centroid: FloatArray? = initial?.let(::unit)
    private set

  /** Whether [v] (from a line of [seconds]) is taken in: true when the average changed. */
  fun add(v: FloatArray?, seconds: Float, tts: FloatArray?): Boolean {
    if (v == null || seconds < MIN_SEC) return false
    // Never Sidekick's own voice (and not learned while its voiceprint is unknown).
    if (tts == null || Turns.cosine(v, tts) >= NOT_SIDEKICK) return false
    val u = unit(v)
    val c = centroid
    if (c == null) {
      centroid = u
      count = 1
      return true
    }
    // A voice far from the one held is somebody else's.
    if (Turns.cosine(u, c) < SAME_SPEAKER) return false
    val w = 1f / minOf(count + 1, MAX_WEIGHT)
    centroid = unit(FloatArray(c.size) { c[it] * (1 - w) + u[it] * w })
    count++
    return true
  }

  companion object {
    const val MIN_SEC = 2.0f
    /** Below this against Sidekick's voice, a line is clearly not it. */
    const val NOT_SIDEKICK = 0.30f
    const val SAME_SPEAKER = 0.35f
    const val MAX_WEIGHT = 20

    fun unit(v: FloatArray): FloatArray {
      var n = 0.0
      for (x in v) n += x * x
      val d = kotlin.math.sqrt(n).toFloat().coerceAtLeast(1e-9f)
      return FloatArray(v.size) { v[it] / d }
    }
  }
}
