package dev.sidekick.engine

import kotlin.math.sqrt

/**
 * Turn-taking for spoken conversation (pure logic, no Android, so it unit-tests on the JVM).
 *
 * While Sidekick speaks, and for [followUpMs] after it finishes, anything the user says is the
 * next question: no wake word needed. Speaking over Sidekick (barge-in) stops it and the chat
 * history is kept for the next answer.
 */
class Turns(private val followUpMs: Long = FOLLOW_UP_MS) {
  enum class State { IDLE, SPEAKING, FOLLOW_UP }

  private var state = State.IDLE
  private var followUpUntil = 0L
  /** When Sidekick started talking in this exchange; earlier speech is never a reply. */
  private var since = Long.MAX_VALUE
  /** What Sidekick said in this exchange, to recognise its own voice coming back. */
  private val said = ArrayDeque<String>()
  /** When Sidekick's voice last stopped (-1: it is talking, or has not talked yet). */
  private var voiceEndedAt = -1L
  /** What Sidekick said and when, for the transcript echo strip (EchoStrip); never cleared by a window closing. */
  private val spokenLog = ArrayDeque<Pair<Long, String>>()
  /**
   * Voice chat is on: the follow-up window never closes, so every line the user says is the next
   * question, while Sidekick thinks, speaks or is quiet (no wake word, nothing dropped between
   * turns).
   */
  private var held = false

  @Synchronized
  fun state(now: Long): State {
    if (state == State.FOLLOW_UP && now > followUpUntil) {
      state = State.IDLE
      said.clear()
    }
    return state
  }

  /** Sidekick started saying [sentence]. */
  @Synchronized
  fun speaking(sentence: String, now: Long) {
    if (state != State.SPEAKING) since = minOf(since, now)
    state = State.SPEAKING
    voiceEndedAt = -1L
    said.addLast(sentence)
    while (said.size > MAX_SAID) said.removeFirst()
    spokenLog.addLast(now to sentence)
    while (spokenLog.size > 40) spokenLog.removeFirst()
  }

  /**
   * Voice chat starts or ends. While held, the window stays open (and the mic with it); ending it
   * closes the window at once.
   */
  @Synchronized
  fun hold(on: Boolean, now: Long) {
    held = on
    if (on) {
      if (state != State.SPEAKING) state = State.FOLLOW_UP
      since = 0L
      followUpUntil = Long.MAX_VALUE
    } else {
      state = State.IDLE
      followUpUntil = 0
      since = Long.MAX_VALUE
      said.clear()
    }
  }

  /** Whether voice chat holds the window open. */
  @Synchronized
  fun held(): Boolean = held

  /** Sidekick finished (or was stopped): the follow-up window starts now. */
  @Synchronized
  fun finished(now: Long) {
    // state(now) first: a window that already closed must not reopen (e.g. Stop pressed later).
    if (state(now) == State.IDLE) return
    if (state == State.SPEAKING) voiceEndedAt = now
    state = State.FOLLOW_UP
    followUpUntil = if (held) Long.MAX_VALUE else now + followUpMs
  }

  /**
   * The person stopped Sidekick's voice themselves (Stop, the speaker button): the exchange ends
   * and no follow-up window opens, so no microphone starts listening for a reply. A window that
   * is already open (they talked over it: [bargedIn]) is left as it is.
   */
  @Synchronized
  fun stoppedByUser(now: Long) {
    if (state(now) == State.SPEAKING) questionTaken()
  }

  /**
   * Something on screen waits for the user's reply (a card to confirm) and nothing is said
   * aloud: the follow-up window opens now, as at the end of a spoken answer, so "Yes." or
   * "Cancel." is heard as the reply (not as talk overheard). While Sidekick talks, the end of
   * its voice opens it as usual. Speech from before now is never the reply.
   */
  @Synchronized
  fun awaitReply(now: Long) {
    val was = state(now)
    if (was == State.SPEAKING) return
    if (was == State.IDLE) {
      since = now
      said.clear()
    }
    state = State.FOLLOW_UP
    followUpUntil = if (held) Long.MAX_VALUE else maxOf(followUpUntil, now + followUpMs)
  }

  /** The user is talking over Sidekick; their words become the next question. */
  @Synchronized
  fun bargedIn(now: Long) = finished(now)

  /** Whether speech that started at [segmentStartMs] answers Sidekick (no wake word needed). */
  @Synchronized
  fun isFollowUp(segmentStartMs: Long, now: Long): Boolean =
    when (state(now)) {
      State.SPEAKING -> true
      // IDLE too: speech that began in the window may finish transcribing after it closed.
      else -> segmentStartMs in since..followUpUntil
    }

  /**
   * Why speech that started at [segmentStartMs] just missed the follow-up window, for the log:
   * it began shortly before the window opened or after it closed (null otherwise). vc23: the
   * owner's "Yes." to a card left no log line, so a reply heard too late could not be told from
   * one never heard.
   */
  @Synchronized
  fun missedWindow(segmentStartMs: Long): String? {
    if (since == Long.MAX_VALUE || followUpUntil <= 0) return null
    return when {
      segmentStartMs > followUpUntil && segmentStartMs - followUpUntil <= NEAR_MS ->
        "began ${segmentStartMs - followUpUntil} ms after the reply window closed"
      segmentStartMs < since && since - segmentStartMs <= NEAR_MS ->
        "began ${since - segmentStartMs} ms before the reply window opened"
      else -> null
    }
  }

  /** True while the mic must stay on for a reply (even with background listening off). */
  fun active(now: Long): Boolean = state(now) != State.IDLE

  /** A follow-up question was taken: the window closes until the next answer starts speaking. */
  @Synchronized
  fun questionTaken() {
    if (held) {
      // Voice chat: the next line is a question too, before and while the answer comes.
      state = State.FOLLOW_UP
      followUpUntil = Long.MAX_VALUE
      since = 0L
      return
    }
    state = State.IDLE
    followUpUntil = 0
    since = Long.MAX_VALUE
  }

  /** Whether Sidekick said [word] in this exchange (its own voice may then set off the wake word). */
  @Synchronized
  fun hasSaid(word: String): Boolean = said.any { it.lowercase().contains(word.lowercase()) }

  /** What Sidekick said in the last [EchoVoice.TEXT_WINDOW_MS] (all of this answer while it still talks). */
  @Synchronized
  fun recentSpoken(now: Long): String {
    val talking = voiceEndedAt < 0 && state == State.SPEAKING
    if (voiceEndedAt < 0 && !talking) return ""
    val from = (if (talking) now else minOf(now, voiceEndedAt + ECHO_TAIL_MS)) - EchoVoice.TEXT_WINDOW_MS
    return spokenLog.filter { talking || it.first >= from }.joinToString(" ") { it.second }
  }

  /** Whether [transcript] is just Sidekick's own voice picked up by the mic. */
  @Synchronized
  fun isEcho(transcript: String): Boolean = isEcho(transcript, said.joinToString(" "))

  /**
   * As [isEcho], for a line that began at [segmentStartMs]: speech that began after Sidekick's voice
   * had stopped (plus [ECHO_TAIL_MS] of room and canceller tail) is the user's, however much it
   * repeats what was said. "Which Sam: Sam Okafor or Sam Lee?" is answered "Sam Lee."
   */
  @Synchronized
  fun isEcho(transcript: String, segmentStartMs: Long): Boolean {
    if (voiceEndedAt >= 0 && segmentStartMs > voiceEndedAt + ECHO_TAIL_MS) return false
    return isEcho(transcript)
  }

  companion object {
    const val FOLLOW_UP_MS = 8000L
    private const val MAX_SAID = 6
    /** How near the follow-up window a line must begin for [missedWindow] to say so. */
    const val NEAR_MS = 30_000L

    private fun words(s: String) =
      s.lowercase().replace(Regex("[^a-z0-9' ]"), " ").split(Regex("\\s+")).filter { it.isNotBlank() }

    /** Most of the heard words are words Sidekick just said: it heard itself. */
    fun isEcho(transcript: String, said: String): Boolean {
      val heard = words(transcript)
      if (heard.isEmpty()) return false
      val spoken = words(said).toHashSet()
      if (spoken.isEmpty()) return false
      val overlap = heard.count { it in spoken }.toFloat() / heard.size
      return overlap >= ECHO_OVERLAP && heard.size >= 2
    }

    const val ECHO_OVERLAP = 0.7f

    /** Sound of Sidekick's voice still in the mic this long after it stopped. */
    const val ECHO_TAIL_MS = 700L

    fun cosine(a: FloatArray, b: FloatArray): Float {
      if (a.size != b.size || a.isEmpty()) return 0f
      var dot = 0.0
      var na = 0.0
      var nb = 0.0
      for (i in a.indices) {
        dot += a[i] * b[i]
        na += a[i] * a[i]
        nb += b[i] * b[i]
      }
      return (dot / (sqrt(na) * sqrt(nb) + 1e-9)).toFloat()
    }
  }
}

/**
 * Sidekick's own voice in the mic, told by time (sample counts, pure logic). The voice counts as
 * stopped as soon as its last sound is handed to the speaker, which plays on a little, and the
 * VAD closes a line only after its silence: so the end of every spoken answer came out as a line
 * of its own just after "talking" ended. Unless its words matched what was said closely enough
 * ([Turns.isEcho]), it could be taken for a reply or kept as something heard, with its recording
 * (phone check, 29 Nov: play buttons on typed questions while listening). A line that
 * began while Sidekick talked and ended by [TAIL_MS] after it is its own voice, unless the owner
 * talked over it (barge-in). Someone who starts as it finishes and keeps talking is still heard.
 */
object OwnVoice {
  /** The speaker's buffer playing out, the room, and the VAD's slack at a line's end. */
  const val TAIL_MS = 1000

  /**
   * [segStart], [segEnd]: the line; [voiceFrom], [voiceLast]: the first and last mic sample taken
   * while Sidekick talked (-1: it has not talked); all absolute sample indices.
   */
  fun isOwn(segStart: Long, segEnd: Long, voiceFrom: Long, voiceLast: Long, tailSamples: Long): Boolean =
    voiceLast >= 0 && segStart in voiceFrom until voiceLast && segEnd <= voiceLast + tailSamples

  /**
   * Whether Sidekick's voice starting again at [now] (a sample index) is a new stretch of it, not
   * the next sentence of the same answer. Between two sentences the voice pauses while the next
   * one is written; the barge-in check under way must go on through that pause. It used to start
   * again from nothing at every sentence, so the owner's check was thrown away and their question
   * closed (and was dropped as Sidekick's own voice) before a new one could finish.
   */
  fun newStretch(voiceLast: Long, now: Long, tailSamples: Long): Boolean = voiceLast < 0 || now - voiceLast > tailSamples

  /**
   * A line that would be dropped as Sidekick's own voice, but someone talked over Sidekick while
   * it was said (the voice was turned down for them at sample [overTalkAt] or later): it may be
   * the owner's question, closed before the barge-in check finished. It is kept for a check of
   * its own voice ([OwnerBarge.isOwner]) instead of being dropped unheard.
   */
  fun talkedOver(overTalkAt: Long, segStart: Long, segEnd: Long): Boolean = overTalkAt in segStart..segEnd
}

/**
 * Who may ask. Once the owner's voice is known, every spoken line taken as a question must be in
 * the owner's voice: after the wake word, in the follow-up window, and with Instructions only on.
 * After a false wake by someone else, their next lines were all answered (phone check, 1 Dec:
 * "Okay Google, set a timer" ran do:timer), and a false wake itself was answered: another voice
 * said "Hey sidekicks are useful in films" and it was asked (phone, vc18; the line scored 0.18
 * against the owner's voice and 0.86 against that voice). No setting lets other people ask;
 * while the owner's voice is not known yet, anyone may. Lines the barge-in check already found
 * to be the owner's need no second check, and push-to-talk is never checked.
 */
object OwnerAsk {
  /**
   * The owner's voice from this similarity. The same floor as talking over Sidekick
   * ([OwnerBarge.BARGE_IN_VOICE]): the owner's lowest scores seen on the phone were 0.39 over
   * Sidekick's voice and 0.54 in loud noise; another voice scored 0.03-0.10 over Sidekick, and
   * 0.22 talking over the owner (the clip was mostly theirs). A line nearer than this to the
   * owner is never turned away.
   */
  const val VOICE = OwnerBarge.BARGE_IN_VOICE

  /**
   * Whose voice a question was in, for the sorter (it may find the line was not said to Sidekick):
   * "owner" (the barge-in check found it, or a voiceprint at [VOICE] or more), "unknown" (no
   * owner's voice saved yet: anyone may ask), or "unsure" (the owner's voice is known and the line
   * was let through below [VOICE]: a short line, or a short reply in the owner's exchange).
   */
  fun speaker(ownerKnown: Boolean, ownerHeard: Boolean, sim: Float?): String =
    when {
      ownerHeard -> "owner"
      !ownerKnown -> "unknown"
      sim != null && sim >= VOICE -> "owner"
      else -> "unsure"
    }

  /** Whether the line's voice must be checked before it is taken as a question (wake word or not). */
  fun mustCheck(ownerKnown: Boolean, ownerHeard: Boolean): Boolean = ownerKnown && !ownerHeard

  /**
   * The floor for a short line (under [OwnerBarge.MIN_VOICEPRINT_SEC]): its voiceprint is noisier,
   * so the owner's own short lines score lower, but it is still far from another voice's. Short
   * lines used to be let through unchecked, and a two-word bystander line in the follow-up window
   * was answered (phone, vc17), as was a false wake whose question part was short ("… are useful
   * in films"). Other voices scored 0.03-0.10 on full lines; this leaves the owner room under 0.30.
   * A short wake-word line gets the same floor.
   */
  const val SHORT_VOICE = 0.20f

  /**
   * Whether a line whose voiceprint is [voice] may ask; [short]: the line is under
   * [OwnerBarge.MIN_VOICEPRINT_SEC] ([SHORT_VOICE] then). With the owner's voice known, a line
   * with no voiceprint is turned away, as it cannot be told to be theirs: a bystander's "Okay."
   * in the follow-up window had none and was answered as the owner's (phone, vc18).
   */
  fun accepts(voice: FloatArray?, owner: FloatArray?, short: Boolean = false): Boolean =
    owner == null || (voice != null && Turns.cosine(voice, owner) >= (if (short) SHORT_VOICE else VOICE))

  /**
   * Whether a line may ask, all cases. A full line (not [short]) needs [VOICE]. A short line
   * after the wake word needs [SHORT_VOICE]. A short reply in the follow-up window ([reply]) is
   * not judged by its voiceprint at the short floor: on ~0.5-1 s clips it does not tell the
   * owner from others (phone, vc18: the owner's "Yes." scored 0.11, other voices 0.03-0.25, so
   * the owner's one-word replies were turned away 3 times in 3). It is taken when the exchange
   * is the owner's and nobody else has spoken since ([ownerContext], see [OwnerReply]), or when
   * its voiceprint reaches the full floor anyway (above every other voice's short score seen).
   * A reply is a line of [OwnerReply.REPLY_SEC] or less, in the follow-up window or right after a
   * lone wake word (phone, 7 Dec 2026: the owner's "Sam Lee." after "Hey Sidekick" scored 0.16
   * against the short-line floor of 0.20 and was dropped as not the owner's voice).
   */
  fun acceptsLine(voice: FloatArray?, owner: FloatArray?, short: Boolean, reply: Boolean, ownerContext: Boolean): Boolean {
    if (owner == null) return true
    val sim = voice?.let { Turns.cosine(it, owner) }
    return when {
      reply -> ownerContext || (sim != null && sim >= VOICE)
      !short -> sim != null && sim >= VOICE
      else -> sim != null && sim >= SHORT_VOICE
    }
  }

  /**
   * The audio the check's voiceprint is taken from: a line shorter than [minSamples] is repeated
   * until it is that long, so a one-word reply ("Okay.") still gets a voiceprint (the embedder
   * gives none for a very short clip). Repeating adds no other voice to it.
   */
  fun clip(audio: FloatArray, minSamples: Int): FloatArray {
    if (audio.isEmpty() || audio.size >= minSamples) return audio
    val out = FloatArray(minSamples)
    var i = 0
    while (i < minSamples) {
      val n = minOf(audio.size, minSamples - i)
      audio.copyInto(out, i, 0, n)
      i += n
    }
    return out
  }
}

/**
 * Whether the conversation going on is the owner's, for short replies in the follow-up window
 * and after a lone wake word
 * ([OwnerAsk.acceptsLine]). The exchange is the owner's from a question their voice was found in
 * (a voiceprint at [OwnerAsk.VOICE] or more, the barge-in check, or push-to-talk, which only the
 * owner holds, or a lone wake word taken as the owner's) until another voice is heard: a line
 * long enough for a reliable voiceprint ([REPLY_SEC]) that scores under [OwnerAsk.VOICE]. Someone else talking in
 * the room, or a bystander's full follow-up, ends it; the owner's own short lines never do.
 *
 * Why this and not the short clip's own voiceprint: the owner and others overlap on short clips
 * (0.11 vs 0.03-0.25), so any floor lets bystanders through or keeps the owner out, whereas full
 * lines separate cleanly (owner 0.79-0.93, others 0.03-0.22). Joining the short clip to the
 * owner's earlier clip was not used: the owner's audio would pull any voice towards theirs. What
 * it cannot catch: a bystander whose only words since the owner's ask are a short reply.
 * All times are when a line began (ms).
 */
class OwnerReply(private val keepMs: Long = KEEP_MS) {
  private var ownerAt = -1L
  private var otherAt = -1L

  /** A question in the owner's voice, begun at [atMs]. */
  @Synchronized
  fun ownerAsked(atMs: Long) {
    ownerAt = maxOf(ownerAt, atMs)
  }

  /** A line clearly in another voice, begun at [atMs]. */
  @Synchronized
  fun otherVoice(atMs: Long) {
    otherAt = maxOf(otherAt, atMs)
  }

  /**
   * Sidekick was stopped at [atMs] by a lone short word taken from context, not shown to be the
   * owner's voice (OwnerBarge.byContext). Anyone may have said it, so the exchange is no longer
   * known to be the owner's alone: a short reply after it must show the owner's voice. On the
   * phone (7 Dec 2026) a second voice said "Stop.", then "What's the weather?" at similarity 0.16,
   * and it was taken as the owner's reply and answered.
   */
  fun stoppedByContext(atMs: Long) = otherVoice(atMs)

  /** Whether a short reply begun at [lineAt] belongs to the owner's exchange. */
  @Synchronized
  fun accepts(lineAt: Long): Boolean = ownerAt >= 0 && lineAt >= ownerAt && lineAt - ownerAt <= keepMs && otherAt < ownerAt

  @Synchronized
  fun reset() {
    ownerAt = -1L
    otherAt = -1L
  }

  companion object {
    /** A spoken conversation's exchanges are minutes long at most; older asks no longer count. */
    const val KEEP_MS = 5 * 60_000L

    /**
     * The longest line judged as a short reply. A line's audio carries about 0.4 s of lead-in and
     * a tail, so a two-word reply is about 1.5-2 s; under it the voiceprint cannot tell the owner
     * from others (bench/voice/short_clips.py: fixed floors let 17-48% of other voices through, or
     * turn the owner away), and joining the line to the owner's wake word pulled every other voice
     * to 0.33-0.80 (99.8% let through), so the exchange is judged instead.
     */
    const val REPLY_SEC = 2.0f

    /** Whether a line at [sim] to the owner, [seconds] long, is clearly someone else's. */
    fun isOther(sim: Float, seconds: Float): Boolean = seconds >= REPLY_SEC && sim < OwnerAsk.VOICE

    /** Whether a question at [sim] to the owner (null: none) shows the owner's voice. */
    fun isOwners(sim: Float?): Boolean = sim != null && sim >= OwnerAsk.VOICE
  }
}

/**
 * Short audio for speech-to-text: a line under [minSamples] gets silence after it up to that
 * length. Speech-to-text gave nothing for very short clips, so the owner's one-word "Yes." in
 * the follow-up window was dropped without a word in the log (phone, vc18). Silence only after
 * the words, so word times (WakeCut) do not move.
 */
object SttPad {
  const val MIN_SEC = 1.0f

  fun pad(audio: FloatArray, minSamples: Int): FloatArray =
    if (audio.size >= minSamples) audio else audio.copyOf(minSamples)
}

/**
 * Who answers a spoken question. The app answers while its screen can: it listens for questions
 * and its activity is alive. Otherwise the listen service answers by itself, as with the app in
 * the background. After Back closed the app's activity, the app was still sent each question but
 * no longer answered it, and the listen service was never asked (phone, vc18: "question ready"
 * three times, nothing said; Home kept the activity and worked). With neither there, the line is
 * not taken as a question (nobody would answer it).
 */
object AskRoute {
  enum class By { APP, SERVICE, NOBODY }

  fun of(jsAnswers: Boolean, appListening: Boolean, appAlive: Boolean, serviceAnswers: Boolean): By =
    when {
      jsAnswers && appListening && appAlive -> By.APP
      serviceAnswers -> By.SERVICE
      else -> By.NOBODY
    }
}

/**
 * Decides, per 32 ms mic chunk while Sidekick is speaking, whether the user is talking over it:
 * on the first likely-speech chunk the voice is turned down (duck), and after [confirmMs] of
 * speech it stops. The threshold is higher than normal listening, since echo leaks through.
 */
class BargeIn(
  private val threshold: Float = PLAYBACK_THRESHOLD,
  private val confirmMs: Int = CONFIRM_MS,
  private val chunkMs: Int = CHUNK_MS,
) {
  enum class Action { NONE, DUCK, STOP }

  private var speechMs = 0
  private var quietMs = 0
  private var stopped = false

  /**
   * [micRms] and [playbackRms] (both 0..1, -1: unknown) gate the speech check by level: the mic
   * hearing speech at about the level of what Sidekick is playing is its own voice coming back
   * past the echo canceller; the user talking over it is clearly louder than the leftover echo.
   */
  fun feed(speechProbability: Float, micRms: Float = -1f, playbackRms: Float = -1f): Action {
    if (stopped) return Action.NONE
    val overEcho = micRms < 0f || playbackRms <= 0f || micRms >= playbackRms * ECHO_LEVEL_RATIO
    if (speechProbability >= threshold && overEcho) {
      speechMs += chunkMs
      quietMs = 0
    } else if (speechMs > 0) {
      // A short dip (between syllables) doesn't reset; a real pause does.
      quietMs += chunkMs
      if (quietMs > MAX_GAP_MS) {
        speechMs = 0
        quietMs = 0
      }
    }
    return when {
      speechMs >= confirmMs -> {
        stopped = true
        Action.STOP
      }
      speechMs > 0 -> Action.DUCK
      else -> Action.NONE
    }
  }

  /** True while ducked and waiting for confirmation (the caller restores the volume on false). */
  fun ducked(): Boolean = !stopped && speechMs > 0

  fun reset() {
    speechMs = 0
    quietMs = 0
    stopped = false
  }

  companion object {
    const val PLAYBACK_THRESHOLD = 0.7f
    const val CONFIRM_MS = 300
    const val CHUNK_MS = 32
    private const val MAX_GAP_MS = 96

    /** The mic must be at least this fraction of the playback's own level to count as someone talking over it. */
    const val ECHO_LEVEL_RATIO = 0.25f

    fun rms(a: FloatArray, n: Int = a.size): Float {
      if (n <= 0) return 0f
      var s = 0.0
      for (i in 0 until n) s += a[i] * a[i]
      return kotlin.math.sqrt(s / n).toFloat()
    }

  }
}

/** Splits streamed text into whole sentences so speech starts before the answer is finished. */
class SentenceSplitter {
  private val buffer = StringBuilder()

  /** Adds streamed text; returns the sentences it completed. */
  fun push(text: String): List<String> {
    buffer.append(text)
    val out = mutableListOf<String>()
    var last = 0
    // Same rule as src/engine/sentences.ts: . ! ? or newline (plus closing quotes) then a space.
    for (m in END.findAll(buffer)) {
      val stop = m.range.last + 1
      buffer.substring(last, stop).trim().takeIf { it.isNotEmpty() }?.let(out::add)
      last = stop
    }
    buffer.delete(0, last)
    return out
  }

  /** The unfinished remainder, once the answer is complete. */
  fun finish(): String = buffer.toString().trim().also { buffer.clear() }

  companion object {
    private val END = Regex("\\n|[.!?]+[\"')\\]]*(?=\\s)")
  }
}

/**
 * Ends a spoken question early (Smart Turn), fed one VAD speech probability per 32 ms chunk. The
 * VAD alone ends a segment after [limitMs] of quiet; after [checkAfterMs] of quiet this asks once
 * (CHECK) whether the turn sounds finished. If speech resumes, the next pause asks again.
 */
class TurnEnd(
  private val checkAfterMs: Int = CHECK_AFTER_MS,
  private val limitMs: Int = LIMIT_MS,
  private val chunkMs: Int = BargeIn.CHUNK_MS,
) {
  enum class Step { NONE, CHECK }

  private var turnMs = 0
  private var speechMs = 0
  private var quietMs = 0
  private var asked = false
  /** Numbers each CHECK, so a late answer about an earlier pause is ignored. */
  var pause = 0
    private set

  fun feed(speechProbability: Float): Step {
    if (turnMs == 0 && speechProbability < SPEECH) return Step.NONE
    turnMs += chunkMs
    when {
      speechProbability >= SPEECH -> {
        speechMs += chunkMs
        quietMs = 0
        asked = false
      }
      // Like Silero: in between neither starts nor stops a pause.
      speechProbability < QUIET || quietMs > 0 -> quietMs += chunkMs
    }
    if (quietMs >= limitMs) {
      reset() // the VAD ends this segment itself
      return Step.NONE
    }
    if (!asked && quietMs >= checkAfterMs && speechMs >= MIN_SPEECH_MS) {
      asked = true
      pause++
      return Step.CHECK
    }
    return Step.NONE
  }

  /**
   * The VAD gave this turn's line itself: the turn is over, and a Smart Turn verdict still on its
   * way is about a line already taken. It used to cut the same words from the mic a second time,
   * so one question was answered twice (phone, 27 Dec).
   */
  fun lineOut() = reset()

  /** Whether the pause numbered [id] is still going on (nothing said since). */
  fun stillPaused(id: Int): Boolean = asked && id == pause && quietMs > 0

  /** How much audio belongs to this turn (for the model), in ms. */
  fun turnMs(): Int = turnMs

  fun reset() {
    turnMs = 0
    speechMs = 0
    quietMs = 0
    asked = false
  }

  companion object {
    /** Pipecat pairs Smart Turn with 0.2 s of VAD silence; one more 32 ms chunk for the hand-off. */
    const val CHECK_AFTER_MS = 256
    /** SpeechEngine's minSilenceDuration: today's end of a turn. */
    const val LIMIT_MS = 600
    /**
     * The main VAD's minimum speech: shorter blips are not a segment (sherpa drops them with no
     * log). 0.3 s lost a spoken "Yes." (about 0.2 s) in the reply window with no line at all.
     */
    const val VAD_MIN_SPEECH_SEC = 0.15f
    /** The same in ms: shorter blips are not a turn. */
    const val MIN_SPEECH_MS = 150
    const val SPEECH = 0.5f
    const val QUIET = 0.35f
  }
}

/**
 * Whether sentences handed to the phone's voice have been waiting for a report so long that none
 * is coming (pure logic). One lost callback otherwise leaves Sidekick "speaking" for good.
 */
object VoiceStuck {
  /** A sentence is a few seconds; this is far past the longest one. */
  const val LIMIT_MS = 30_000L

  fun stuck(pending: Int, changedAtMs: Long, nowMs: Long, limitMs: Long): Boolean =
    pending > 0 && nowMs - changedAtMs > limitMs
}

/**
 * A stretch of speech in the reply window that the main VAD never turned into a line, found by
 * the speech probability alone (pure logic, fed one probability per chunk). The line was lost
 * with no log at three gates in turn (the VAD's minimum, Smart Turn's verdict, the queue that
 * carries the verdict); this one does not depend on any of them. A burst of at least
 * [minSpeechMs] of speech followed by [settleMs] of quiet (the VAD's own silence limit plus a
 * margin for it to close its segment first) with no line cut for it ends as [Ended] with
 * `covered` false, and the caller cuts the line from what the mic heard.
 *
 * A line that goes on is not thrown away for its first burst (phone, 27 Dec: "64 ms of speech
 * ended, too short to be a word", twice, for a question that was being said, and once 96 ms after
 * the wake word and a pause). So:
 *  - as in Silero itself, speech once begun goes on while the score stays over [TurnEnd.QUIET]:
 *    those chunks are counted apart ([Ended.softMs]) and need more of them ([MIN_SOFT_MS]);
 *  - a burst never ends while the main VAD is still in speech;
 *  - one too short to be a word is kept for [keepMs]: what is said next is one line with it. It is
 *    never a line alone, and two of them need [MIN_JOINED_MS], so a click or a knock wakes nothing;
 *  - a short sure moment ([MIN_SURE_MS]) in sound that stays well over the room's ([RoomLevel]) for
 *    [MIN_LOUD_MS] is a line whatever the score of the rest: a question said to the phone scored
 *    speech for 96 ms of it and was dropped (phone, 27 Dec). Speech-to-text has the last word: it
 *    gave none for 40 made-up knocks and scrapes, and a "Yeah." for 9 of 20 squeaks, all shorter.
 */
class SpeechBurst(
  private val settleMs: Int = TurnEnd.LIMIT_MS + SETTLE_MARGIN_MS,
  private val chunkMs: Int = BargeIn.CHUNK_MS,
  private val keepMs: Int = KEEP_MS,
) {
  /**
   * [spanMs]: from the first speech chunk to now; [covered]: a line was cut for it; [kept]: too
   * short to be a word so far, and kept for what is said next; [joined]: made of two bursts.
   */
  data class Ended(
    val spanMs: Int,
    val speechMs: Int,
    val covered: Boolean,
    val softMs: Int = 0,
    val joined: Boolean = false,
    val kept: Boolean = false,
    /** Sound well over the room's in it. */
    val loudMs: Int = 0,
  ) {
    /** Long enough to be a word, and nothing cut it: the caller makes the line. */
    val missed: Boolean
      get() =
        !covered && !kept &&
          (speechMs >= minMs || speechMs + softMs >= MIN_SOFT_MS || (speechMs >= MIN_SURE_MS && loudMs >= MIN_LOUD_MS))
    val minMs: Int get() = if (joined) MIN_JOINED_MS else MIN_MISSED_MS
  }

  private var active = false
  private var spanMs = 0
  private var speechMs = 0
  private var softMs = 0
  private var loudMs = 0
  private var quietMs = 0
  private var covered = false
  private var joined = false
  /** A burst too short to be a word, waiting for what follows ([spanMs] goes on counting). */
  private var waiting = false
  private var keptMs = 0
  /** True for the chunk on which a burst began (for the log). */
  var began = false
    private set
  /** Speech so far in a burst no line was cut for yet (0: none), for the log when the window closes on it. */
  val waitingMs: Int get() = if ((active || waiting) && !covered) speechMs else 0
  /** How long ago the speech going on began, a short burst just before it included (0: none). */
  val startedAgoMs: Int get() = if (active || waiting) spanMs else 0

  /**
   * One chunk's speech probability; [lineCut]: the VAD (or Smart Turn) gave a line this chunk;
   * [vadSpeech]: the main VAD is in speech; [loud]: the sound is well over the room's ([RoomLevel]).
   */
  fun feed(speechProbability: Float, lineCut: Boolean, vadSpeech: Boolean = false, loud: Boolean = false): Ended? {
    began = false
    if (waiting && covered) reset() // its line went out on the chunk before
    if (lineCut && (active || waiting)) covered = true
    if (active || waiting) spanMs += chunkMs
    if (loud && active) loudMs += chunkMs
    if (!active) {
      if (speechProbability < TurnEnd.SPEECH) {
        if (!waiting) return null
        keptMs += chunkMs
        if (keptMs < keepMs || covered) return null
        return Ended(spanMs, speechMs, covered = false, softMs, joined, loudMs = loudMs).also { reset() }
      }
      active = true
      began = true
      joined = waiting
      if (!waiting) spanMs = chunkMs
      waiting = false
      covered = lineCut
      quietMs = 0
    }
    when {
      speechProbability >= TurnEnd.SPEECH -> {
        speechMs += chunkMs
        quietMs = 0
      }
      vadSpeech -> quietMs = 0
      // Still being said, only scored low: not cut in the middle.
      loud && !covered && speechMs >= MIN_SURE_MS && spanMs < MAX_LOUD_SPAN_MS -> quietMs = 0
      speechProbability < TurnEnd.QUIET || quietMs > 0 -> quietMs += chunkMs
      else -> softMs += chunkMs
    }
    if (quietMs < settleMs) return null
    val ended = Ended(spanMs, speechMs, covered, softMs, joined, loudMs = loudMs)
    if (covered || ended.missed || joined) {
      reset()
      return ended
    }
    active = false
    waiting = true
    keptMs = 0
    return ended.copy(kept = true)
  }

  fun reset() {
    active = false
    waiting = false
    spanMs = 0
    speechMs = 0
    softMs = 0
    loudMs = 0
    quietMs = 0
    keptMs = 0
    covered = false
    joined = false
    began = false
  }

  companion object {
    /** After the VAD's own silence limit, so its segment is out first. */
    const val SETTLE_MARGIN_MS = 192
    /** Speech this long is a word (the VAD's minimum). */
    const val MIN_MISSED_MS = TurnEnd.MIN_SPEECH_MS
    /** Two bursts, each too short alone, need this much speech together to be a line. */
    const val MIN_JOINED_MS = 192
    /** Speech begun and then scored in between (said quietly) is a line from this much of it. */
    const val MIN_SOFT_MS = 320
    /** Two chunks scored as speech, in sound that goes on for [MIN_LOUD_MS]: a line. */
    const val MIN_SURE_MS = 64
    const val MIN_LOUD_MS = 800
    /** Sound that never ends (music) does not hold a line open for longer. */
    const val MAX_LOUD_SPAN_MS = 10_000
    /** A burst too short to be a word is kept this long: a pause after the wake word is 1-2 s. */
    const val KEEP_MS = 2000
  }
}

/**
 * How loud the room is, for telling sound made in front of the phone from it (pure logic, mic thread):
 * the quietest chunk lately, forgotten slowly, so a line of a few seconds does not raise it much.
 */
class RoomLevel {
  private var floor = -1f

  /** Whether this chunk ([rms]) is well over the room's level. */
  fun loud(rms: Float): Boolean {
    if (rms <= 0f) return false
    floor = if (floor < 0f || rms < floor) rms else floor * RISE
    return rms >= maxOf(floor, LEAST) * OVER
  }

  companion object {
    const val OVER = 3f
    /** A silent room (about -70 dBFS): the noise of the microphone alone is never loud. */
    const val LEAST = 0.0003f
    /** A chunk of 32 ms: a third up in three seconds. */
    const val RISE = 1.003f
  }
}

/**
 * What a Smart Turn verdict does (pure logic). The turn is finished when Smart Turn says so and
 * the pause is still going: if the main VAD holds a segment it is flushed ([How.FLUSH]); if it
 * holds none (vc24: a short "Yes." on the call input, Speak answers off, never opened a segment
 * and the line was lost) the line is cut from the mic's own audio ([How.CUT], TurnEnd.turnMs).
 */
object TurnCut {
  enum class How { WAIT, FLUSH, CUT }

  fun decide(complete: Boolean, stillPaused: Boolean, vadSpeech: Boolean): How =
    when {
      !complete || !stillPaused -> How.WAIT
      vadSpeech -> How.FLUSH
      else -> How.CUT
    }
}

/**
 * Only the owner may talk over Sidekick. Once [BargeIn] confirms speech, the audio since the voice
 * was turned down is collected until it is [minSamples] long (a voiceprint of shorter clips is
 * unreliable), then the caller compares its voiceprint with the owner's (VERIFY, then [verified]).
 * With no owner voice known yet, BargeIn's STOP passes straight through, as before. The wake word
 * is always accepted (MicLoop), so short interruptions still work with it.
 *
 * A short interruption that BargeIn never confirms is checked too, once the owner's voice is
 * known: from the first chunk that turned the voice down, the clip goes on until [giveUpQuietMs]
 * of quiet, and with at least [minShortSpeechMs] of speech in it, it is checked like any other.
 * BargeIn needs [BargeIn.CONFIRM_MS] of speech at its higher threshold with no gap over 96 ms; a
 * lone "Stop." over an answer (echo canceller on) never got there, so no voice check was logged
 * and the answer played on, once for 45 s (phone, vc21). Whether to stop is still the voiceprint
 * check's (at [BARGE_IN_VOICE]): another voice, or Sidekick's own, is turned away by it.
 */
class OwnerBarge(
  private val minSamples: Int = (MIN_VOICEPRINT_SEC * SAMPLE_RATE).toInt(),
  private val giveUpQuietMs: Int = TurnEnd.LIMIT_MS,
  private val chunkMs: Int = BargeIn.CHUNK_MS,
  /** The least speech a short interruption is checked on: BargeIn's confirmation. */
  private val minShortSamples: Int = BargeIn.CONFIRM_MS * SAMPLE_RATE / 1000,
  /** The least speech (at [TurnEnd.SPEECH]) an unconfirmed short interruption is checked on. */
  private val minShortSpeechMs: Int = MIN_SHORT_SPEECH_MS,
  /** How much speech from just before a clip begins is put in front of it ([PRE_MS]). */
  private val preSamples: Int = PRE_MS * SAMPLE_RATE / 1000,
  /** How long a short clip that wasn't the owner's is kept to be pooled with the next ([POOL_MS]). */
  private val poolMs: Int = POOL_MS,
  /** The most pooled audio a check is taken on ([MAX_POOL_SEC]). */
  private val maxPoolSamples: Int = (MAX_POOL_SEC * SAMPLE_RATE).toInt(),
) {
  enum class Step { NONE, STOP, VERIFY, REJECT }

  private val clip = ArrayList<FloatArray>()
  private var size = 0
  /**
   * The last chunks fed while no clip was being collected, with whether each was speech (at
   * [TurnEnd.SPEECH]): the start of a word the barge-in detector (at 0.7) only caught partway.
   */
  private val before = ArrayDeque<Pair<FloatArray, Boolean>>()
  private var beforeSize = 0
  /** Speech put in front of the clip from [before], in samples (for the log). */
  private var preSize = 0
  /** Samples from the clip's first (put-in-front) sample to now, not trimmed: where it began. */
  private var span = 0
  /** A short clip that wasn't found to be the owner's, kept for [poolLeftMs] to join the next. */
  private var pending: FloatArray? = null
  private var poolLeftMs = 0
  private var confirmed = false
  private var verifying = false
  private var done = false
  private var quietMs = 0
  /** [size] at the last chunk with speech in it: a short clip is checked without its silence. */
  private var spokenSize = 0
  /** Speech (chunks at [TurnEnd.SPEECH] or more) in the clip so far. */
  private var speechMs = 0

  /** One mic chunk while Sidekick speaks, with BargeIn's decision and state for it. */
  fun feed(action: BargeIn.Action, ducked: Boolean, speech: Boolean, samples: FloatArray, ownerKnown: Boolean): Step {
    if (done || verifying) return Step.NONE
    if (size == 0 && pending != null) {
      poolLeftMs -= chunkMs
      if (poolLeftMs <= 0) pending = null
    }
    if (action == BargeIn.Action.STOP) {
      if (!ownerKnown) {
        done = true
        return Step.STOP
      }
      confirmed = true
    }
    if (!confirmed && !ducked && (size == 0 || !ownerKnown)) {
      clear() // nothing started, or a blip with no owner's voice to check it against
      remember(samples, speech)
      return Step.NONE
    }
    if (size == 0) takeSpeechBefore()
    clip.add(samples)
    size += samples.size
    span = size.coerceAtLeast(span + samples.size)
    if (speech) {
      spokenSize = size
      speechMs += chunkMs
    }
    quietMs = if (speech || ducked) 0 else quietMs + chunkMs
    // Stopped talking before the full clip: a short interruption ("Stop.") is checked on what
    // was said. It used to be given up unchecked, so the owner's "Stop." 3 s into an answer
    // left no check in the log and the answer played to the end (phone, vc18). Its voiceprint
    // is taken from the clip repeated to length (OwnerAsk.clip) at the same floor.
    if (quietMs >= giveUpQuietMs) {
      // Counted without the speech put in front ([takeSpeechBefore]): a blip of Sidekick's own
      // voice stays a blip.
      val enough = if (confirmed) spokenSize - preSize >= minShortSamples else speechMs >= minShortSpeechMs
      if (enough) {
        trimTo(spokenSize)
        verifying = true
        return Step.VERIFY
      }
      val wasConfirmed = confirmed
      clear()
      return if (wasConfirmed) Step.REJECT else Step.NONE
    }
    // The voiceprint length is counted without the speech put in front (it would bring the full
    // check on before a short word's quiet is over), and with a short clip kept from just before
    // once this one has speech of its own.
    val own = size - preSize
    val pooled = pending?.takeIf { speechMs >= minShortSpeechMs }?.size ?: 0
    if (own + pooled >= minSamples) {
      verifying = true
      return Step.VERIFY
    }
    return Step.NONE
  }

  /** A chunk fed while no clip is collected: kept for [takeSpeechBefore] (the newest [preSamples]). */
  private fun remember(samples: FloatArray, speech: Boolean) {
    before.addLast(samples to speech)
    beforeSize += samples.size
    while (beforeSize - before.first().first.size >= preSamples) beforeSize -= before.removeFirst().first.size
  }

  /**
   * A clip begins: the run of speech chunks just before it goes in front, so the check hears the
   * whole word, not only what came after the detector was sure (a lone "Stop." gave 256-384 ms
   * clips on vc23). Chunks that weren't speech (Sidekick alone) are not taken.
   */
  private fun takeSpeechBefore() {
    val run = ArrayList<FloatArray>()
    for (i in before.indices.reversed()) {
      val (c, sp) = before[i]
      if (!sp) break
      run.add(0, c)
    }
    before.clear()
    beforeSize = 0
    for (c in run) {
      clip.add(c)
      size += c.size
    }
    spokenSize = size
    preSize = size
  }

  /** True while a clip is being collected or checked (Sidekick is not heard alone then). */
  fun collecting(): Boolean = !done && (size > 0 || verifying)

  /**
   * The audio to check (after VERIFY): a short clip that wasn't found to be the owner's just
   * before ([POOL_MS]), then this one, at most [maxPoolSamples] (the newest).
   */
  fun clip(): FloatArray {
    val first = pending ?: FloatArray(0)
    val all = FloatArray(first.size + size)
    first.copyInto(all)
    var i = first.size
    for (c in clip) {
      c.copyInto(all, i)
      i += c.size
    }
    return if (all.size > maxPoolSamples) all.copyOfRange(all.size - maxPoolSamples, all.size) else all
  }

  /** How much of [clip] is pooled from a clip before, and how much is speech from just before it. */
  fun pooledMs(): Int = minOf(pending?.size ?: 0, maxPoolSamples) * 1000 / SAMPLE_RATE
  fun preMs(): Int = preSize * 1000 / SAMPLE_RATE

  /**
   * How many samples ago (counting the chunk just fed) this clip began, speech put in front
   * included: Sidekick's own voice for the check is taken from before that ([EchoWindow.latest]).
   * The echo voiceprint used to run up to where the clip was noticed, so it held the start of
   * the word being checked, and taking it out took some of that voice out too.
   */
  fun startedAgo(): Int = span

  /**
   * The voiceprint check's answer; true if Sidekick should stop. A short clip that wasn't the
   * owner's is kept for [poolMs], and the voice stays turned down meanwhile: what is said next
   * ("Stop." again) is checked together with it, so the check hears more of that voice. A full
   * clip isn't kept (it was long enough to judge on its own).
   *
   * [notSidekick]: the clip's voice was found not to be Sidekick's own ([notOwnVoice]). A short
   * clip (under [minSamples] of its own) that wasn't found to be the owner's then stops Sidekick
   * anyway, from context ([byContext]): a lone short word can't be told apart by voice (vc23),
   * and whoever said it is talking over Sidekick while it speaks. The worst case is a bystander
   * stopping the voice, which is harmless and easy to resume; it only stops Sidekick's own
   * output, and what is said next is not taken as the owner's (MicLoop: not ownerHeard). A full
   * clip is still judged by voice alone, so someone else talking at length doesn't stop it.
   */
  fun verified(isOwner: Boolean, notSidekick: Boolean = false): Boolean {
    if (!verifying) return false
    verifying = false
    byContext = false
    if (isOwner) {
      done = true
      pending = null
      return true
    }
    val short = size < minSamples
    if (short && notSidekick) {
      done = true
      byContext = true
      pending = null
      clear()
      return true
    }
    val all = clip()
    clear()
    pending = if (short) all else null
    poolLeftMs = if (short) poolMs else 0
    return false
  }

  /** Whether the last stop ([verified]) was a short clip taken from context, not the owner's voice. */
  var byContext = false
    private set

  /** Whether the clip now being checked is short (a lone word): [verified] may take it from context. */
  fun isShort(): Boolean = size < minSamples

  /** True while the voice should stay turned down (collecting, checking, or a short clip kept). */
  fun holding(): Boolean = !done && (confirmed || verifying || pending != null)

  fun reset() {
    clear()
    done = false
    byContext = false
    pending = null
    poolLeftMs = 0
    before.clear()
    beforeSize = 0
  }

  /** Keeps the first [n] samples of the clip (not counting a pooled one). */
  private fun trimTo(n: Int) {
    val out = FloatArray(size)
    var i = 0
    for (c in clip) {
      c.copyInto(out, i)
      i += c.size
    }
    clip.clear()
    clip.add(out.copyOf(n))
    size = n
  }

  private fun clear() {
    clip.clear()
    size = 0
    spokenSize = 0
    speechMs = 0
    preSize = 0
    span = 0
    confirmed = false
    verifying = false
    quietMs = 0
  }

  companion object {
    /** Same as MicLoop: CAM++ voiceprints of shorter clips are unreliable. */
    const val MIN_VOICEPRINT_SEC = 1.5f
    /**
     * An unconfirmed short interruption is checked with this much speech in it: a one-word
     * "Stop." is 300-500 ms, of which Silero over what is left of Sidekick's voice scores only
     * part at 0.5 or more. Five 32 ms chunks; a lone blip of Sidekick's own voice is less.
     */
    const val MIN_SHORT_SPEECH_MS = 160
    /**
     * Speech from up to this long before a clip begins is put in front of it: the detector that
     * starts a clip (0.7 over the echo canceller's output) is sure only partway into a word.
     */
    const val PRE_MS = 1000
    /**
     * A short clip that wasn't found to be the owner's is kept this long, with the voice turned
     * down, and checked again together with what is said next. A lone short word can't be told
     * apart by voice (vc23: the owner's "Stop." 0.01-0.14 on 256-384 ms, a bystander's -0.07 to
     * 0.14), while "Stop, stop." (1.5 s) scored 0.40 and stopped it. Pooling the clips of one
     * interruption gives the check that length without taking anyone else's audio: never the
     * owner's saved voice (which would pull any voice towards theirs), only what was said over
     * Sidekick in these few seconds.
     */
    const val POOL_MS = 2500
    /** The most pooled audio one check is taken on. */
    const val MAX_POOL_SEC = 3f
    /** Same-voice threshold, as src/memory/voices.ts (SAME_VOICE): clean clips, memory. */
    const val SAME_VOICE = 0.55f
    /**
     * The owner's voice talking over Sidekick, as src/memory/voices.ts (BARGE_IN_VOICE). The clip
     * then holds what is left of Sidekick's own voice after the echo canceller, which pulls every
     * voiceprint away from its speaker. On the phone (Pixel 5, vc13) the owner scored 0.82–0.85
     * on clean clips but 0.40–0.51 over Sidekick, under SAME_VOICE, so it never interrupted;
     * another voice over Sidekick scored 0.10. 0.30 sits 0.10 under the owner's lowest and 0.20
     * over the other voice: the owner gets in, another voice still doesn't. Only for this check;
     * memory keeps SAME_VOICE.
     */
    const val BARGE_IN_VOICE = 0.30f

    /**
     * Whether [voice] (a clip heard over Sidekick) is someone other than Sidekick itself: its
     * cosine with [echo] (Sidekick's own voice in the mic, alone, this stretch) under
     * [SAME_VOICE], the app's same-voice threshold. False with no voiceprint or no echo
     * voiceprint yet: Sidekick's own voice that got past the echo canceller must never stop it,
     * and without its voiceprint that can't be ruled out (the short clip is then left to the
     * owner check, as before).
     */
    fun notOwnVoice(voice: FloatArray?, echo: FloatArray?): Boolean =
      voice != null && echo != null && echo.size == voice.size && Turns.cosine(voice, echo) < SAME_VOICE

    /**
     * Whether [voice], heard while Sidekick speaks, is the owner's: its score ([score]) at
     * [BARGE_IN_VOICE] or more.
     */
    fun isOwner(voice: FloatArray?, owner: FloatArray, echo: FloatArray? = null): Boolean =
      voice != null && score(voice, owner, echo) >= BARGE_IN_VOICE

    /**
     * How near [voice] (heard over Sidekick) is to the owner's: the plain cosine, or, when it is
     * nearer, the cosine with Sidekick's own voice taken out of both ([residual]; [echo]: a
     * voiceprint of the mic while Sidekick talked alone). What is left of Sidekick's voice in the
     * clip pulls every voiceprint towards it and away from its speaker: the owner's "Stop. Wait a
     * moment please." over an answer scored 0.17 and 0.24 (clean, 0.79-0.93), so it never
     * stopped it (phone, vc18). Taking that direction out leaves what the clip has of its speaker;
     * another voice is no nearer the owner for it (clean, 0.03-0.22: under the floor).
     */
    fun score(voice: FloatArray, owner: FloatArray, echo: FloatArray? = null): Float {
      val plain = Turns.cosine(voice, owner)
      return residual(voice, owner, echo)?.let { maxOf(plain, it) } ?: plain
    }

    /**
     * The cosine of [voice] and [owner] with [echo]'s direction taken out of both, or null with
     * no usable echo. Logged as it is (not the larger of it and the plain score): on vc21 the two
     * logged scores were the same in every check, because only the larger was shown and the
     * echo voiceprint then came from the start of the answer, before its sound reached the mic.
     */
    fun residual(voice: FloatArray, owner: FloatArray, echo: FloatArray?): Float? {
      if (echo == null || echo.size != voice.size || echo.size != owner.size) return null
      return Turns.cosine(withoutEcho(voice, echo), withoutEcho(owner, echo))
    }

    /** [v] with its part along [echo] taken out (projection onto the rest). */
    fun withoutEcho(v: FloatArray, echo: FloatArray): FloatArray {
      var dot = 0.0
      var ee = 0.0
      for (i in v.indices) {
        dot += v[i] * echo[i]
        ee += echo[i] * echo[i]
      }
      if (ee <= 1e-12) return v
      val k = (dot / ee).toFloat()
      return FloatArray(v.size) { v[it] - k * echo[it] }
    }
  }
}

/**
 * Where in the mic Sidekick's voice was last heard alone (absolute sample indices, as in
 * [AudioRing]): its voiceprint there is what is taken out of the owner check over it
 * ([OwnerBarge.residual]). Fed once per chunk while Sidekick talks, with whether nobody else was
 * heard over it ([alone]: its sound had reached the mic, the voice was not turned down, and no
 * clip was being collected).
 *
 * The voiceprint used to come from the first 1.5 s after Sidekick began a stretch, counted from
 * the moment its first sentence was handed to the voice: that holds the voice's start-up delay
 * (silence, room noise) and the echo canceller still settling, not the voice as it sounds in the
 * clip later. Taken out of both voiceprints, it pulled every score down, so the larger, plain
 * score was always the one used (vc21: 0.03/0.03, 0.01/0.01, 0.11/0.11). [latest] gives the
 * newest [need] samples of Sidekick alone: the stretch just before someone talked over it.
 */
class EchoWindow(private val need: Long) {
  private var from = -1L
  private var to = -1L
  private var lastFrom = -1L
  private var lastTo = -1L

  /** The chunk at [at] ([n] samples): Sidekick heard alone in it, or not. */
  fun feed(at: Long, n: Int, alone: Boolean) {
    if (alone) {
      if (from < 0) from = at
      to = at + n
    } else if (from >= 0) {
      lastFrom = from
      lastTo = to
      from = -1L
      to = -1L
    }
  }

  /** The newest [need] samples of Sidekick alone that end by [upTo] (samples held), or null. */
  fun latest(upTo: Long): LongRange? {
    val (a, b) = if (from >= 0) from to minOf(to, upTo) else lastFrom to minOf(lastTo, upTo)
    if (a < 0 || b - a < need) return null
    return (b - need) until b
  }

  fun reset() {
    from = -1L
    to = -1L
    lastFrom = -1L
    lastTo = -1L
  }
}

/** The last [capacity] samples fed to the VAD, for Smart Turn. */
class AudioRing(private val capacity: Int) {
  private val buf = FloatArray(capacity)
  private var written = 0L

  fun write(samples: FloatArray) {
    for (x in samples) {
      buf[(written % capacity).toInt()] = x
      written++
    }
  }

  /** The newest [n] samples (fewer if not that many were written). */
  fun last(n: Int): FloatArray {
    val k = minOf(n.toLong(), written, capacity.toLong()).toInt()
    val out = FloatArray(k)
    val start = written - k
    for (i in 0 until k) out[i] = buf[((start + i) % capacity).toInt()]
    return out
  }

  /** Samples written so far (absolute index of the next one). */
  val total: Long
    get() = written

  /** Samples [from, to) by absolute index; parts no longer held are left out. */
  fun range(from: Long, to: Long): FloatArray {
    val lo = maxOf(from, written - capacity, 0L)
    val hi = minOf(to, written)
    if (hi <= lo) return FloatArray(0)
    val out = FloatArray((hi - lo).toInt())
    for (i in out.indices) out[i] = buf[((lo + i) % capacity).toInt()]
    return out
  }

  fun clear() {
    written = 0
  }
}

/**
 * Silero marks a line's start a little late, so its first soft word ("The", "ten o'") was cut and
 * Whisper dropped it. A line gets up to [max] samples from before its start, never reaching back
 * into the previous line ([prevEnd]); all indices absolute.
 */
object PreRoll {
  const val MS = 400

  fun start(segStart: Long, prevEnd: Long, max: Int): Long = maxOf(segStart - max, prevEnd, 0L)

  /**
   * As [start], for a line that began after the wake word was heard ([wakeAt], where the spotter
   * fired; -1 when there is none): its audio reaches back to the detection point, up to
   * [wakeMax] samples before the line's speech, never into the line before it. The VAD notices
   * speech late (its minimum, its threshold), and a question said straight after the wake word
   * began with its first words in that gap, which the plain pre-roll of [max] did not reach.
   */
  fun startAfterWake(segStart: Long, prevEnd: Long, max: Int, wakeAt: Long, wakeMax: Int): Long {
    val plain = start(segStart, prevEnd, max)
    if (wakeAt < 0 || segStart < wakeAt) return plain
    return minOf(plain, maxOf(wakeAt, segStart - wakeMax, prevEnd, 0L))
  }

  /**
   * [from], reaching back to where speech was first heard ([burstAt], less [lead]; -1: not known)
   * when the VAD opened the line only after a gap in it: a soft first word was left out and the
   * rest read as something else ("How many minutes ..." came as "Minutes are ..."; phone, 27 Dec).
   * At most [max] samples before the line's speech, and never into the line before it.
   */
  fun fromBurst(from: Long, segStart: Long, prevEnd: Long, burstAt: Long, lead: Int, max: Int): Long =
    if (burstAt < 0 || burstAt >= segStart) from
    else minOf(from, maxOf(burstAt - lead, segStart - max, prevEnd, 0L))
}

/**
 * What was heard before a line's own audio, for speech-to-text alone. A soft first word is under the
 * detector's threshold, and it opened such lines 0.5 to 0.8 s late: with [PreRoll.MS] in front, 3 of
 * 10 quiet questions kept their first word, with [MS] 9 (bench/voice/onset.py, 27 Dec; on the phone
 * "Who", "What planet" and "Remind me" were lost). Quiet in front does not change the words.
 * Never part of the line itself: how long a line is, and whose voice, is judged without it
 * (OwnerAsk, OwnerReply.REPLY_SEC).
 */
object LookBack {
  const val MS = 1500
  /** For a line read for a wake word the spotter missed: the name and a pause may stand before it. */
  const val WAKE_MS = 2500

  /**
   * Where it begins, for a line whose audio starts at [from]: up to [max] samples before the
   * line's speech ([segStart]), never into the line before ([prevEnd]) nor Sidekick's own voice
   * ([voiceLast], -1: it has not talked). [from] itself when there is nothing to add.
   */
  fun start(from: Long, segStart: Long, prevEnd: Long, voiceLast: Long, max: Int): Long =
    minOf(from, maxOf(segStart - max, prevEnd, voiceLast, 0L))
}

/**
 * Silero v5/v6 scores 512 new samples only with the 64 before them in front (576 in all), which
 * sherpa's streaming VAD adds itself but its one-shot `compute` does not. Without them the speech
 * probability stays near 0, so barge-in and Smart Turn never fired.
 */
class SileroWindow(private val context: Int = CONTEXT) {
  private var last = FloatArray(context)

  fun next(samples: FloatArray): FloatArray {
    val out = FloatArray(context + samples.size)
    last.copyInto(out)
    samples.copyInto(out, context)
    last = out.copyOfRange(out.size - context, out.size)
    return out
  }

  fun reset() {
    last = FloatArray(context)
  }

  companion object {
    const val CONTEXT = 64
  }
}

/**
 * Whether the microphone is still giving audio (pure logic, mic thread), and when to open the
 * recorder again.
 *
 * vc23, card with spoken answers off: `AudioRecord: restoreRecord_l: dead IAudioRecord, creating
 * a new one` was logged as the question was taken (the mic moves to the call input then), and the
 * owner's "Yes." 1.5 s and 2.5 s after the reply window opened left no log line at all: the VAD
 * never got a line. A recorder that can't be restored returns an error code on every read; the
 * loop only slept 10 ms and read again, so the mic stayed deaf, silently, until Listen stopped.
 * A recorder that is silenced (another app took the input) gives exact zeros instead.
 *
 * [read] is told each read's result: an error code, or reads that give nothing or only exact
 * zeros for [STALL_MS], ask for the recorder to be opened again: at once the first time, then
 * [REOPEN_GAP_MS] apart, doubling up to [MAX_GAP_MS] while it stays bad (a mic switched off in
 * the phone's privacy settings gives zeros for as long as it is off).
 */
class MicHealth(
  private val stallMs: Long = STALL_MS,
  private val reopenGapMs: Long = REOPEN_GAP_MS,
) {
  enum class Step { OK, WAIT, REOPEN }

  /** When the mic last gave real audio (anything but exact zeros). */
  @Volatile var lastAudioAt = -1L
    private set
  @Volatile private var openedAt = -1L
  private var badSince = -1L
  private var lastReopen = Long.MIN_VALUE / 2
  private var gap = 0L
  /** The reason for the last [Step.REOPEN], for the log. */
  var why = ""
    private set

  /** The recorder was opened (or opened again) at [now]. */
  fun opened(now: Long) {
    badSince = -1L
    openedAt = now
  }

  /** One read at [now]: [n] samples (an AudioRecord error code when negative) of [samples]. */
  fun read(n: Int, samples: FloatArray, now: Long): Step {
    if (n > 0 && !allZero(samples, n)) {
      lastAudioAt = now
      badSince = -1L
      gap = 0L
      return Step.OK
    }
    if (badSince < 0) badSince = now
    val bad = now - badSince
    // An error code at once (a dead recorder keeps returning it); nothing or silence after a while.
    val reopen = n < 0 || bad >= stallMs
    if (!reopen || now - lastReopen < gap) return if (n > 0) Step.OK else Step.WAIT
    lastReopen = now
    gap = if (gap == 0L) reopenGapMs else minOf(gap * 2, MAX_GAP_MS)
    why = when {
      n < 0 -> "read error $n"
      n == 0 -> "no audio for $bad ms"
      else -> "only silence (zeros) for $bad ms"
    }
    badSince = -1L
    return Step.REOPEN
  }

  /** Whether the mic has given no real audio for [stallMs] (seen from another thread). */
  fun stalled(now: Long): Boolean = openedAt >= 0 && now - maxOf(lastAudioAt, openedAt) >= stallMs

  companion object {
    const val STALL_MS = 2000L
    const val REOPEN_GAP_MS = 3000L
    const val MAX_GAP_MS = 60_000L

    fun allZero(samples: FloatArray, n: Int): Boolean {
      for (i in 0 until minOf(n, samples.size)) if (samples[i] != 0f) return false
      return true
    }
  }
}

/**
 * Audio read while the speech models load (MicLoop.loadEngine), heard by the mic loop before
 * anything newer: the last [maxSamples] of it, in the loop's chunks (pure logic, tested).
 */
class Backlog(private val maxSamples: Int = (MAX_SEC * SAMPLE_RATE).toInt()) {
  private val chunks = ArrayDeque<FloatArray>()
  /** Samples held now. */
  var samples = 0
    private set

  fun add(chunk: FloatArray) {
    chunks.addLast(chunk)
    samples += chunk.size
    while (samples > maxSamples && chunks.size > 1) samples -= chunks.removeFirst().size
  }

  /**
   * Adds what [read] gives without waiting (a non-blocking read into the array it is handed;
   * 0 or an error code: nothing more now), at most [max] chunks.
   */
  fun pull(max: Int = 8, chunkSize: Int = CHUNK, read: (FloatArray) -> Int) {
    repeat(max) {
      val buf = FloatArray(chunkSize)
      val n = read(buf)
      if (n <= 0) return
      add(if (n == buf.size) buf else buf.copyOf(n))
    }
  }

  /** Copies the oldest chunk held into [into] and returns its length, or null when empty. */
  fun take(into: FloatArray): Int? {
    val c = chunks.removeFirstOrNull() ?: return null
    samples -= c.size
    val n = minOf(c.size, into.size)
    c.copyInto(into, 0, 0, n)
    return n
  }

  fun clear() {
    chunks.clear()
    samples = 0
  }

  companion object {
    /**
     * At most this much is kept (the oldest goes first). The loop hears it faster than it is
     * spoken (the VAD and the wake word take a few ms per 32 ms chunk), so it catches up within
     * a second or two; newer audio joins it meanwhile ([pull]).
     */
    const val MAX_SEC = 10f
    const val CHUNK = 512
  }
}

/**
 * When the microphone is open at all: only for something the user turned on or did. Listen
 * (ambient) and captions are switches the user set; push-to-talk is a tap; the conversation
 * window is a spoken question or voice chat they started. Nothing else (no app start, no
 * screen opening) opens it, and nothing heard before one of these is kept.
 */
object MicNeed {
  fun needed(ambient: Boolean, captions: Boolean, pttHeld: Boolean, conversationActive: Boolean) =
    ambient || captions || pttHeld || conversationActive
}

/** The mic level shown as an orb or waveform: smoothed (fast up, slower down), 0..1, due ~12 times a second. */
class MicLevel(private val everyMs: Long = 80) {
  private var smooth = 0f
  private var lastAt = -1L

  /** The level to show now, or null when it is not due yet. */
  fun feed(samples: FloatArray, now: Long): Float? {
    val raw = minOf(1f, BargeIn.rms(samples) * 12f)
    smooth = maxOf(raw, smooth * 0.75f)
    if (lastAt >= 0 && now - lastAt < everyMs) return null
    lastAt = now
    return smooth
  }

  fun reset() {
    smooth = 0f
    lastAt = -1L
  }
}

/**
 * "Still listening": a pause after words that sound unfinished (a trailing "and...", "so I was
 * wondering..." with the voice held up) is not the end of the turn. Smart Turn already scores the
 * sound of the turn so far (rising or level pitch, drawn-out last word: prosody, not a word
 * list); when it is sure the turn is unfinished, the closed line is held for a grace and joined
 * with whatever comes next. The less finished it sounds, the longer the grace.
 */
object TurnGrace {
  /** The longest wait for the rest of a sentence, on top of the VAD's own quiet. */
  const val MAX_MS = 1500
  /** The shortest worth holding for. */
  const val MIN_MS = 400
  /** At or above this Smart Turn probability the turn is not held (it ended, or nearly). */
  const val UNFINISHED_BELOW = 0.5f
  /** The most audio one joined turn may reach (the recognizer's window). */
  const val MAX_JOINED_SEC = 25

  /** The grace in ms for a Smart Turn probability that the turn is finished; 0 for none or unknown. */
  fun graceMs(complete: Float?): Int {
    if (complete == null || complete.isNaN() || complete >= UNFINISHED_BELOW) return 0
    val unfinished = (UNFINISHED_BELOW - complete) / UNFINISHED_BELOW
    return maxOf(MIN_MS, (unfinished * MAX_MS).toInt()).coerceAtMost(MAX_MS)
  }
}

/** A closed line waiting out its [TurnGrace]; at most one. */
class TurnHold(private val sampleRate: Int = 16_000) {
  class Held(val audio: FloatArray, val atMs: Long, val ownerHeard: Boolean, val lead: FloatArray = FloatArray(0))

  private var held: Held? = null
  private var dueAt = 0L

  fun holding(): Boolean = held != null

  /** Holds [audio] until [due] (a sample count on the same clock as [take]). */
  fun hold(audio: FloatArray, atMs: Long, ownerHeard: Boolean, due: Long, lead: FloatArray = FloatArray(0)) {
    held = Held(audio, atMs, ownerHeard, lead)
    dueAt = due
  }

  /**
   * [next] (the line that came during the grace) joined after what was held, or [next] itself with
   * nothing held. The held line's start time wins.
   */
  fun join(next: Held): Held {
    val h = held ?: return next
    held = null
    return Held(h.audio + next.audio, h.atMs, h.ownerHeard || next.ownerHeard, h.lead)
  }

  /** The held line once its grace is over (or at once with [force]), else null. */
  fun take(now: Long, force: Boolean = false): Held? {
    val h = held ?: return null
    if (!force && now < dueAt) return null
    held = null
    return h
  }

  /** Whether joining [nextSamples] more stays within the recognizer's window. */
  fun fits(nextSamples: Int): Boolean =
    ((held?.audio?.size ?: 0) + nextSamples) <= TurnGrace.MAX_JOINED_SEC * sampleRate
}
