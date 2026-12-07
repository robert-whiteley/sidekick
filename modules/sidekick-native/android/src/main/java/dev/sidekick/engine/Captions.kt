package dev.sidekick.engine

/**
 * Live captions (the captions screen): what the microphone loop does with speech while that
 * screen is open. Pure rules from state, so they unit-test on the JVM; MicLoop applies them.
 *
 * Captions show every line heard, with Listen on or off. They never change what is kept: a line
 * is journaled only when Listen would have kept it anyway, and with Listen off (or paused, or
 * "Instructions only") a line is shown and nothing else: no wake word, no question, no journal.
 */
object Captions {
  /** Listen is on and hearing (not auto-paused by quiet hours or a place). */
  fun listening(ambient: Boolean, paused: Boolean): Boolean = ambient && !paused

  /**
   * Whether the loop hears speech at all now (else the chunk is skipped). Without captions this
   * is the loop's old rule: Listen or a spoken conversation, and nothing while auto-paused.
   */
  fun hears(ambient: Boolean, paused: Boolean, inConversation: Boolean, captions: Boolean): Boolean =
    captions || (!paused && (ambient || inConversation))

  /** Whether the wake word is listened for: never for captions alone. */
  fun wakeWord(ambient: Boolean, paused: Boolean, inConversation: Boolean): Boolean =
    !paused && (ambient || inConversation)

  /**
   * A line heard for the screen only: it asks nothing, even if it names Sidekick. With Listen
   * off, a reply in the follow-up window ([followUp]) is still a reply; while auto-paused
   * nothing asks, as without captions.
   */
  fun shownOnly(captions: Boolean, ambient: Boolean, paused: Boolean, followUp: Boolean): Boolean =
    captions && (paused || (!ambient && !followUp))

  /**
   * Whether a line goes to the journal (memory): a question always; talk only when Listen is on,
   * hearing, set to remember conversations and not "Instructions only". Captions change none of
   * it: with captions off this is what the loop always did.
   */
  fun kept(isQuestion: Boolean, recordAmbient: Boolean, ambient: Boolean, paused: Boolean, commandsOnly: Boolean): Boolean =
    isQuestion || (recordAmbient && listening(ambient, paused) && !commandsOnly)

  /** The words so far of a line being said are worked out again this often (PartialPolicy). */
  const val PARTIAL_MS = 1000L

  /**
   * How much of the newest audio the words so far are worked out from: the speech since
   * [speechFrom] (absolute sample index) with [preRoll] before it, at most [max].
   */
  fun partialSamples(total: Long, speechFrom: Long, preRoll: Int, max: Int): Int =
    minOf(maxOf(total - speechFrom, 0L) + preRoll, max.toLong()).toInt()
}
