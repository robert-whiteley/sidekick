package dev.sidekick.engine

/**
 * The voiceprint of Sidekick's own synthesized voice (EchoVoice), taken once per voice from what
 * it synthesizes: the first sentences it says (neural voice: the samples it generated; system
 * voice: the same text synthesized to a file). Collected up to [NEED_SEC], then frozen until the
 * voice or language changes. Never recorded from the mic, so it holds no one else's voice.
 */
object TtsPrint {
  const val NEED_SEC = 3f
  const val MAX_SEC = 10f

  @Volatile private var key = ""
  private var buf = FloatArray(0)
  @Volatile private var frozen: FloatArray? = null
  @Volatile private var print: FloatArray? = null

  /** Whether voice [voiceKey] still needs samples. */
  @Synchronized
  fun wants(voiceKey: String): Boolean = voiceKey != key || frozen == null

  /** [samples16k]: Sidekick's synthesized speech (16 kHz mono) for voice [voiceKey]. */
  @Synchronized
  fun offer(voiceKey: String, samples16k: FloatArray) {
    if (voiceKey != key) {
      key = voiceKey
      buf = FloatArray(0)
      frozen = null
      print = null
    }
    if (frozen != null || samples16k.isEmpty()) return
    val room = (MAX_SEC * SAMPLE_RATE).toInt() - buf.size
    buf += samples16k.copyOfRange(0, minOf(room, samples16k.size))
    if (buf.size >= NEED_SEC * SAMPLE_RATE) frozen = buf
  }

  /** The voiceprint (computed on first use, with [engine]); null until enough has been synthesized. */
  @Synchronized
  fun centroid(voiceprint: (FloatArray) -> FloatArray?): FloatArray? {
    print?.let { return it }
    val s = frozen ?: return null
    return voiceprint(s)?.also { print = it }
  }
}
