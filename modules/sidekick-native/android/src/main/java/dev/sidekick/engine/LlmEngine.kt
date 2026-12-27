package dev.sidekick.engine

import android.content.Context
import android.util.Log
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Content
import com.google.ai.edge.litertlm.Contents
import com.google.ai.edge.litertlm.Conversation
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import com.google.ai.edge.litertlm.ExperimentalApi
import com.google.ai.edge.litertlm.ExperimentalFlags
import com.google.ai.edge.litertlm.Message
import com.google.ai.edge.litertlm.MessageCallback
import com.google.ai.edge.litertlm.SpeculativeDecodingConfig
import com.google.ai.edge.litertlm.SpeculativeDecodingMode
import com.google.ai.edge.litertlm.ThinkingConfig
import java.io.File

/** One candidate way to run the model: a model file plus the hardware to run it on. */
data class LlmCandidate(val modelPath: String, val backend: String)

data class LlmLoadResult(val modelPath: String, val backend: String, val initMs: Long, val failures: List<String>)

/**
 * [scratch]: run in a separate throwaway conversation, leaving the chat and its history as they are.
 * [undoable]: keep a copy of the chat from before this turn, so [LlmEngine.undoLast] can drop it.
 * [offRecord]: use the separate "Off the record" chat; the main chat is left as it is. The next main
 *   chat turn closes it (leaving the mode returns to the main chat).
 */
data class GenerateOptions(
  val maxTokens: Int? = null,
  val keepHistory: Boolean = false,
  val system: String? = null,
  val scratch: Boolean = false,
  val undoable: Boolean = false,
  val offRecord: Boolean = false,
  /**
   * Gemma's thinking mode for this turn: null leaves the library default (off for Gemma 4), 0 turns
   * it off, -1 turns it on with no limit, a positive number turns it on with that many thinking
   * tokens at most. Thoughts never
   * reach [onText] or the chat history (see [LlmEngine.load]).
   */
  val thinkingBudget: Int? = null,
  /**
   * With [scratch]: keep [system] read in for next time (one of the kept bases, see
   * [LlmEngine.bases]), for short side passes asked every question, like the request sorter.
   */
  val cacheSystem: Boolean = false,
  /**
   * The chat's earlier turns, for a chat that starts again (not [keepHistory], not [scratch]):
   * the new conversation holds them as real user and model messages after [system] (see
   * [ChatSeed]). Whole exchanges, oldest first.
   */
  val turns: List<ChatTurn> = emptyList(),
  /** More photos for the same message, after [LlmEngine.generate]'s imagePath (several photos, one question). */
  val images: List<String> = emptyList(),
  /** Which step of a request this pass is (sorter, arguments, answer), only to label its log line. */
  val pass: String? = null,
  /**
   * With [scratch] (and not [cacheSystem]): [system] is fixed but one of many (a tool's argument
   * prompt): its read-in state is loaded from disk (KvPersist), or read and saved there, and not
   * kept in memory, so it never pushes the sorter's or the chat's kept prompt out.
   */
  val diskSystem: Boolean = false,
)

/**
 * Speed knobs a bench can try. Null means "library default". [threads], [speculative] and
 * [maxTokens] apply on the next load; [visualTokenBudget] on the next conversation; [maxImageEdge]
 * on the next photo.
 */
/** Image tokens per photo: on a Pixel 5, 140 answers in 18 s vs 28 s at the default and still reads sign text. */
const val DEFAULT_VISUAL_TOKENS = 140

/**
 * CPU worker threads for the chat model. On the Pixel 5 (8 cores) 6 beat the library default on
 * every measure in three speed runs (writing 8.1–8.4 vs 7.6–7.9 tok/s, first word 1.45 vs 1.75 s,
 * load 6.7 vs 7.9 s) at the same memory; 2 were slowest (docs/BENCH.md, LiteRT-LM 0.20).
 */
val DEFAULT_CPU_THREADS: Int = minOf(6, Runtime.getRuntime().availableProcessors())

data class LlmTuning(
  /** CPU backend worker threads. */
  val threads: Int? = DEFAULT_CPU_THREADS,
  /** Speculative decoding (multi-token prediction): "off", "on" or "adaptive". */
  val speculative: String? = null,
  /** Image tokens per photo (Gemma 4 supports e.g. 70, 140, 280, 560, 1120); fewer = faster read. */
  val visualTokenBudget: Int? = DEFAULT_VISUAL_TOKENS,
  /** Context size (prompt + answer) the KV cache is sized for. */
  val maxTokens: Int? = null,
  /** Longest photo edge handed to the model, px. */
  val maxImageEdge: Int = ModelImage.DEFAULT_MAX_EDGE,
)

data class LlmStats(
  val ttftMs: Double,
  val prefillTokens: Int,
  val prefillTokensPerSec: Double,
  val decodeTokens: Int,
  val decodeTokensPerSec: Double,
  val totalMs: Long,
  /** From the request to the first answer text (thoughts excluded), ms; 0 if none. */
  val firstTextMs: Long = 0,
  /** Characters of thinking the model wrote before answering (0 with thinking off). */
  val thoughtChars: Int = 0,
  /** Tokens the conversation holds now (its KV cache: prompt and answer); -1 if unknown. */
  val contextTokens: Int = -1,
)

/**
 * Wraps a single LiteRT-LM engine. Tries candidates in order (fastest hardware first) and keeps the
 * first one that initializes, so every phone gets the best backend it supports.
 */
@OptIn(ExperimentalApi::class)
class LlmEngine(private val cacheDir: String, private val nativeLibDir: String, private val guardrail: BackendGuard? = null) {
  @Volatile private var engine: Engine? = null
  @Volatile private var conversation: Conversation? = null
  /** The "Off the record" chat, kept apart so nothing said there reaches the main chat. */
  @Volatile private var offRecord: Conversation? = null
  /** Whether [before] is a copy of [offRecord] (else of [conversation]). */
  @Volatile private var beforeOffRecord = false
  /**
   * The conversation whose last turn failed (ERR_LLM, e.g. status 13 from the compiled-model
   * executor): its KV cache and tensor buffers are in an unknown state, so it is never continued.
   * The next turn closes it (not inside its own callback) and starts a fresh one.
   */
  @Volatile private var failed: Conversation? = null
  /** The last side task's conversation; closed at the next generate (not inside its own callback). */
  @Volatile private var scratch: Conversation? = null
  /** The chat as it was before the last undoable turn (see [undoLast]); dropped at the next chat turn. */
  @Volatile private var before: Conversation? = null
  /** A conversation with only the system prompt read in; fresh questions start from a clone of it. */
  // Up to [maxBases] system prompts stay read in (the chat's, the request sorter's and its
  // reply pass's in decide-logic.ts, and the interpreter's two sides', each only a few hundred
  // tokens), most recently used kept, so switching re-reads none.
  private val bases = LinkedHashMap<String, Conversation>(4, 0.75f, true)
  /**
   * The phone's memory as Android reports it (total MB, its low-memory flag), set where the
   * engine is made; null in tests and before: six prompts are kept then.
   */
  @Volatile var memory: (() -> Pair<Long, Boolean>)? = null
  /** When Android last asked apps to give memory back (MemoryWatch), by the clock since boot. */
  @Volatile private var pressedAt: Long? = null

  /** Android asked for memory back: one kept prompt fewer for a while (KeptChats.room). */
  fun memoryPressed() {
    pressedAt = android.os.SystemClock.elapsedRealtime()
  }

  /**
   * How many system prompts stay read in now (KeptChats.room; notes elsewhere call it MAX_BASES): the chat's, the request sorter's
   * and the short reply pass's at least (with two, the reply pass was read fresh on every
   * request: about 6 s of the 8 s the sorter took on a Pixel 5, store build, 29 Nov).
   */
  private val maxBases: Int
    get() {
      val (totalMb, low) = runCatching { memory?.invoke() }.getOrNull() ?: return KeptChats.FEWER
      return KeptChats.room(totalMb, low, pressedAt?.let { android.os.SystemClock.elapsedRealtime() - it })
    }
  /**
   * What each kept base holds (its system prompt and turns), by its key: a chat that starts again
   * grows from its newest kept start, reading only the turns after it (see [KeptChats]).
   */
  private val starts = HashMap<String, KeptStart>()
  /** False once this build's library could not append turns (no patch 0003): read them all as before. */
  @Volatile private var appendWorks = true
  /**
   * Which system prompts are kept read in ([bases]' keys) and which one is being read in now, for
   * [keptState]: read without the engine's lock, which a prompt being read in holds for its whole
   * read (about 30 s for the sorter's on a Pixel 5).
   */
  private val keptKeys = java.util.concurrent.ConcurrentHashMap.newKeySet<String>()
  @Volatile private var readingKey: String? = null
  @Volatile var tuning = LlmTuning()
  @Volatile var loaded: LlmLoadResult? = null
    private set

  /**
   * The load as it is, when the model is already loaded the way [candidates] would load it (at the
   * app's start, before the JS asked: see EarlyLoad); else null. Without the engine's lock: the
   * sorter's prompt read in right after that load holds it for ~30 s on a Pixel 5, and the JS's
   * own load call (on the thread every native async call shares) must not wait for that read.
   */
  fun loadedAs(candidates: List<LlmCandidate>): LlmLoadResult? {
    val cur = loaded ?: return null
    val first = candidates.firstOrNull { File(it.modelPath).canRead() } ?: return null
    return cur.takeIf { engine != null && first.modelPath == it.modelPath && first.backend == it.backend }
  }

  @Synchronized
  fun load(candidates: List<LlmCandidate>): LlmLoadResult {
    // Already loaded the way it would load now: kept as it is, with the prompts it has read in.
    // Loading again would drop them.
    loadedAs(candidates)?.let { return it }
    unload()
    ExperimentalFlags.enableBenchmark = true
    // Thinking (when a turn asks for it) stays out of the chat's memory: only the answer is kept.
    ExperimentalFlags.filterChannelContentFromKvCache = true
    val failures = mutableListOf<String>()
    runCatching { guardrail?.settleCrash() }
    GpuProbe.reportOnce()
    for (c in candidates) {
      if (!File(c.modelPath).canRead()) {
        failures += "${c.backend}: model not found at ${c.modelPath}"
        continue
      }
      // A backend that killed the app on this build is not tried again (CPU is always tried).
      if (guardrail?.isBad(c.backend) == true) {
        failures += "${c.backend}: crashed the app earlier on this build; skipped"
        Hw.log("llm", "backend" to c.backend, "skipped" to "crashed-before")
        continue
      }
      val start = System.nanoTime()
      try {
        runCatching { guardrail?.starting(c.backend) }
        val config =
          EngineConfig(
            modelPath = c.modelPath,
            backend = backendFor(c.backend),
            visionBackend = visionBackendFor(c.backend),
            maxNumTokens = tuning.maxTokens,
            cacheDir = cacheDir,
            speculativeDecodingConfig = speculativeConfig(),
          )
        val e = Engine(config)
        e.initialize()
        // Some backends initialize but fail on first use (e.g. GPU without a usable OpenCL), so
        // prove the backend with a one-token answer before accepting it.
        try {
          e.createConversation(ConversationConfig()).use { it.sendMessage("Hi", maxOutputToken = 1) }
        } catch (t: Throwable) {
          e.close()
          throw t
        }
        pruneModelCache(cacheDir, c.modelPath)
        engine = e
        val result = LlmLoadResult(c.modelPath, c.backend, (System.nanoTime() - start) / 1_000_000, failures)
        loaded = result
        Hw.log("llm", "backend" to c.backend, "init" to "${result.initMs}ms", "fellBack" to failures.size)
        Perf.log(Perf.load(c.backend, result.initMs, failures.size))
        return result
      } catch (t: Throwable) {
        runCatching { guardrail?.finished() }
        Log.w(TAG, "backend ${c.backend} failed", t)
        Hw.log("llm", "backend" to c.backend, "failed" to (t.javaClass.simpleName))
        failures += "${c.backend}: ${t.message ?: t.javaClass.simpleName}"
      }
    }
    throw IllegalStateException("No backend could load the model. ${failures.joinToString("; ")}")
  }

  /**
   * Streams the answer to [prompt] (optionally about [imagePath]) through [onText]. With
   * [keepHistory] the previous turns stay in context (chat); otherwise a fresh conversation starts.
   */
  @Synchronized
  fun generate(
    prompt: String,
    imagePath: String?,
    opts: GenerateOptions,
    onText: (String) -> Unit,
    onFinish: (LlmStats) -> Unit,
    onFail: (Throwable) -> Unit,
  ) {
    val e = engine ?: return onFail(IllegalStateException("Model not loaded"))
    // A conversation must never be closed while it is still generating: LiteRT-LM's callback
    // thread then uses freed memory and the app dies (SIGSEGV seen on the Pixel 5 when a background
    // task and a question overlapped). Stop the running answer and wait for it to end first; if
    // it will not end, this question fails rather than run beside it.
    // A side pass (a background task's step runs in its own scratch chat) is never cut short by the
    // next pass: the JS queue (llm-queue.ts) sends one at a time, and if two ever overlap, this one
    // waits for the running side pass to end instead of cancelling it and handing the task a
    // half-written step. A question from the chat still stops it (llmCancel, which does not come here).
    if (guard.busy && !chatRunning) guard.awaitIdle(SIDE_WAIT_MS)
    if (!stopRunning()) return onFail(IllegalStateException("The previous answer is still stopping. Try again."))
    closeScratch()
    // Gemma's thinking switch is part of the system turn, so a conversation whose system prompt
    // was already read (a clone of a prefilled base) ignores a per-message ThinkingConfig: a turn
    // with thinking on starts its own conversation with thinking set from the start.
    val thinking = opts.thinkingBudget?.takeIf { it != 0 }?.let { ThinkingConfig(enableThinking = true, thinkingTokenBudget = it) }
    // Whether the prompt this pass needs was kept read in (for SidekickPerf): a side pass looks its
    // system prompt up among the kept ones, a chat that goes on has its turns already in.
    val prepStart = System.nanoTime()
    val keptKind =
      if (opts.scratch) {
        if (opts.system != null && bases[ChatSeed.key(opts.system, emptyList())]?.isAlive == true) "hit" else if (opts.diskSystem) "disk" else "miss"
      } else if (opts.keepHistory && conversation?.isAlive == true) "chat"
      // A chat that starts again: whether its start (system prompt and turns) was read in ahead.
      else if (bases[ChatSeed.key(opts.system, ChatSeed.exchanges(opts.turns))]?.isAlive == true) "hit"
      else "miss"
    val conv =
      try {
        if (opts.scratch) {
          val disk = if (opts.diskSystem && !opts.cacheSystem && thinking == null && opts.system != null) fromDisk(e, opts.system) else null
          (disk ?: freshConversation(e, opts.system, keepBase = opts.cacheSystem, thinking = thinking, side = true)).also { scratch = it }
        } else if (opts.offRecord) {
          (
            offRecord?.takeIf { opts.keepHistory && it.isAlive && it !== failed }
              ?: run {
                closeOffRecord()
                freshConversation(e, opts.system, thinking = thinking, turns = ChatSeed.exchanges(opts.turns)).also { offRecord = it }
              }
          ).also { chat -> keepUndoCopy(chat, opts.undoable, offRecordChat = true) }
        } else {
          // Back in the main chat: the off-the-record one is over.
          closeOffRecord()
          (
            conversation?.takeIf { opts.keepHistory && it.isAlive && it !== failed }
              ?: run {
                dispose(conversation, "chat")
                conversation = null
                freshConversation(e, opts.system, thinking = thinking, turns = ChatSeed.exchanges(opts.turns)).also { conversation = it }
              }
          ).also { chat -> keepUndoCopy(chat, opts.undoable, offRecordChat = false) }
        }
      } catch (t: Throwable) {
        return onFail(t)
      }
    // From here until the last callback [conv] is the running conversation: the only one a cancel
    // may reach, and one nothing may close (see ConversationGuard).
    chatRunning = !opts.scratch
    val prepareMs = (System.nanoTime() - prepStart) / 1_000_000
    val turn = guard.begin(conv)
    val finish = { turn.finish() }
    val start = System.nanoTime()
    var firstTextMs = 0L
    // The first output of THIS pass, thought or text, measured here: the runtime's own figure is
    // kept per conversation, so every later pass of a chat repeated the first one's (phone, 7 Dec).
    var firstTokenMs = 0L
    var thoughtChars = 0
    val passLabel = opts.pass ?: if (opts.scratch) "side" else "answer"
    try {
      val parts = buildList {
        // Each photo gets its own shrunk copy: they are read after this list is built.
        (listOfNotNull(imagePath) + opts.images).forEachIndexed { i, p ->
          add(Content.ImageFile(ModelImage.prepare(p, tuning.maxImageEdge, if (i == 0) "model-input.jpg" else "model-input-$i.jpg")))
        }
        add(Content.Text(prompt))
      }
      conv.sendMessageAsync(
        Message.of(parts),
        object : MessageCallback {
          override fun onMessage(message: Message) {
            message.channels["thought"]?.let { thoughtChars += it.length }
            val text = message.toString()
            if (firstTokenMs == 0L) firstTokenMs = (System.nanoTime() - start) / 1_000_000
            if (text.isNotEmpty()) {
              if (firstTextMs == 0L) firstTextMs = (System.nanoTime() - start) / 1_000_000
              onText(text)
            }
          }

          override fun onDone() {
            val b = runCatching { conv.getBenchmarkInfo() }.getOrNull()
            // The runtime's own count, so the chat's budget is tokens and not an estimate.
            val held = runCatching { conv.getTokenCount() }.getOrDefault(-1)
            // Free the next generate only after the callbacks have run (it may close [conv]).
            try {
              val totalMs = (System.nanoTime() - start) / 1_000_000
              // The backend has now answered: a crash from here on is not blamed on loading it.
              runCatching { guardrail?.finished() }
              if (b != null) {
                Perf.log(
                  Perf.pass(
                    passLabel, loaded?.backend ?: "-", keptKind, prepareMs,
                    b.lastPrefillTokenCount, b.lastPrefillTokensPerSecond,
                    b.lastDecodeTokenCount, b.lastDecodeTokensPerSecond, firstTokenMs, totalMs,
                  )
                )
                Hw.log(
                  "llm-answer",
                  "pass" to passLabel,
                  "backend" to (loaded?.backend ?: "-"),
                  "ttft" to "${firstTokenMs}ms",
                  "prefill" to "${b.lastPrefillTokenCount}tok@${Hw.rate(b.lastPrefillTokensPerSecond)}/s",
                  "decode" to "${b.lastDecodeTokenCount}tok@${Hw.rate(b.lastDecodeTokensPerSecond)}/s",
                )
              }
              if (b == null) return onFinish(LlmStats(0.0, 0, 0.0, 0, 0.0, totalMs, firstTextMs, thoughtChars, held))
              onFinish(
                LlmStats(
                  ttftMs = firstTokenMs.toDouble(),
                  prefillTokens = b.lastPrefillTokenCount,
                  prefillTokensPerSec = b.lastPrefillTokensPerSecond,
                  decodeTokens = b.lastDecodeTokenCount,
                  decodeTokensPerSec = b.lastDecodeTokensPerSecond,
                  totalMs = totalMs,
                  firstTextMs = firstTextMs,
                  thoughtChars = thoughtChars,
                  contextTokens = held,
                )
              )
            } finally {
              finish()
            }
          }

          override fun onError(throwable: Throwable) {
            try {
              // A failed conversation is never reused (see [failed]); a user's own Stop is no failure.
              if (!opts.scratch && throwable.message?.contains("cancel", ignoreCase = true) != true) failed = conv
              Log.w(TAG, "generate failed ($passLabel, ${loaded?.backend ?: "-"})", throwable)
              onFail(throwable)
            } finally {
              finish()
            }
          }
        },
        maxOutputToken = opts.maxTokens,
        thinkingConfig = opts.thinkingBudget?.let { ThinkingConfig(enableThinking = it != 0, thinkingTokenBudget = if (it == 0) 0 else it) },
      )
      // The library has the message: a cancel can reach it now (one asked for meanwhile is sent).
      turn.started()
    } catch (t: Throwable) {
      finish()
      onFail(t)
    }
  }

  /**
   * Which conversation is answering, and the one lock that cancel and every close share, so a
   * cancel never reaches a conversation that is closed, being closed, or not answering.
   */
  private val guard =
    ConversationGuard<Conversation>(
      isAlive = { it.isAlive },
      cancelNative = { it.cancelProcess() },
      closeNative = { it.close() },
      warn = { what, t -> Log.w(TAG, what, t) },
    )
  /** Whether the current generation runs in the chat (not a scratch conversation). */
  @Volatile private var chatRunning = false

  /**
   * Cancels any generation still running and waits until LiteRT-LM has let go of it. False if it
   * has not ended after [STOP_WAIT_MS] (a long read of a photo does not stop midway): the caller
   * must then leave every conversation and the engine as they are.
   */
  private fun stopRunning(): Boolean {
    val deadline = System.nanoTime() + STOP_WAIT_MS * 1_000_000
    while (guard.busy) {
      guard.cancel()
      // Asked again every few seconds: a cancel that arrives between two steps of the library
      // can be missed.
      if (guard.awaitIdle(STOP_RETRY_MS)) break
      if (System.nanoTime() >= deadline) {
        Log.w(TAG, "previous answer did not stop in ${STOP_WAIT_MS / 1000} s")
        return false
      }
    }
    return true
  }

  /**
   * Reads [system] (and the chat's earlier [turns], if it starts again with some) into a base
   * conversation now (e.g. at app start) so the first question skips it. Returns false if the
   * model isn't loaded.
   */
  @Synchronized
  fun prepare(system: String?, turns: List<ChatTurn> = emptyList(), side: Boolean = false): Boolean {
    // Under the engine's lock from the first line: an unload must not close the engine between
    // reading it here and making the conversation on it.
    val e = engine ?: return false
    baseFor(e, system, ChatSeed.exchanges(turns), side)
    return true
  }

  /**
   * Reads [system] (a check's fixed prompt) in and saves its state on disk, keeping nothing in
   * memory: read as a kept base ([prepare]) each check pushed one of the few kept prompts out, the
   * chat's history among them, and the next answer read it again (Pixel 5, 27 Dec: `pass=answer
   * kept=miss prepare=3661ms`). False when no model is loaded or its state can't be saved.
   */
  @Synchronized
  fun readToDisk(system: String): Boolean {
    val e = engine ?: return false
    if (hasSavedState(system)) return true
    readingKey = ChatSeed.key(system, emptyList())
    try {
      dispose(fromDisk(e, system) ?: return false, "check prompt")
    } finally {
      readingKey = null
    }
    return hasSavedState(system)
  }

  private fun keepUndoCopy(chat: Conversation, undoable: Boolean, offRecordChat: Boolean) {
    closeBefore()
    if (!undoable) return
    before = runCatching { chat.clone() }.onFailure { Log.w(TAG, "chat clone failed", it) }.getOrNull()
    beforeOffRecord = offRecordChat
  }

  private fun closeOffRecord() {
    val o = offRecord ?: return
    offRecord = null
    if (beforeOffRecord) closeBefore()
    dispose(o, "off-the-record chat")
  }

  /**
   * A new conversation that already has [system] read in. Cloning the prefilled base skips
   * re-reading the system prompt every question; if cloning fails, falls back to a plain new one.
   * With [keepBase] false (side tasks with their own prompts) the chat's prefilled base is reused
   * only if it matches, and never replaced, so the next chat question still starts instantly.
   * [turns]: the earlier exchanges a chat starts again with, as real messages (see [ChatSeed]).
   */
  private fun freshConversation(
    e: Engine,
    system: String?,
    keepBase: Boolean = true,
    thinking: ThinkingConfig? = null,
    turns: List<ChatTurn> = emptyList(),
    side: Boolean = false,
  ): Conversation {
    try {
      return freshWith(e, system, keepBase, thinking, turns, side)
    } catch (t: Throwable) {
      if (turns.isEmpty()) throw t
      // Never seen, but a question must not fail for it: the chat starts without its earlier
      // turns (the summary in the system prompt is still there), and the log says so.
      Log.w(TAG, "the chat's ${turns.size} earlier turns could not be restored; starting without them", t)
      return freshWith(e, system, keepBase, thinking, emptyList(), side)
    }
  }

  private fun freshWith(e: Engine, system: String?, keepBase: Boolean, thinking: ThinkingConfig?, turns: List<ChatTurn>, side: Boolean): Conversation {
    if (thinking != null) {
      ExperimentalFlags.visualTokenBudget = tuning.visualTokenBudget
      return e.createConversation(conversationConfig(system, prefill = false, thinking = thinking, turns = turns))
    }
    try {
      if (keepBase || bases[ChatSeed.key(system, turns)]?.isAlive == true) return baseFor(e, system, turns, side).clone()
      ExperimentalFlags.visualTokenBudget = tuning.visualTokenBudget
      return e.createConversation(conversationConfig(system, prefill = false, turns = turns))
    } catch (t: Throwable) {
      Log.w(TAG, "conversation clone failed; starting fresh", t)
    }
    return e.createConversation(conversationConfig(system, prefill = false, turns = turns))
  }

  /**
   * [side]: [system] is a side pass's fixed prompt (the sorter's, a check's), kept in its own pool
   * of saved states on disk (KvPersist.Kind): the chat's changing system prompt never pushes one
   * out.
   */
  @Synchronized
  private fun baseFor(e: Engine, system: String?, turns: List<ChatTurn> = emptyList(), side: Boolean = false): Conversation {
    val want = KeptStart(system, turns)
    val key = want.key
    bases[key]?.let {
      if (it.isAlive) {
        // Used again from memory: its saved state on disk is marked used too, so the prompts
        // asked with every request (the sorter's, the checks') are never the least recently
        // used files while the per-tool prompts read from disk keep touching theirs (phone,
        // 21 Dec: the second look's prompt, kept in memory all session, had aged out of the
        // saved files and was read afresh after a restart, 3.9 s before a first word).
        touchSaved(system, turns, side)
        return it
      }
      dropBase(key)
    }
    // A chat's history grows from its newest kept start: only the turns after it are read.
    // (Iterated, never looked up: a lookup in the access-ordered map would count as a use.)
    val kept = bases.entries.filter { it.value.isAlive }.mapNotNull { starts[it.key] }
    val from = if (appendWorks) KeptChats.growFrom(kept, want) else null
    val freed = if (from != null && from.turns.isNotEmpty()) 1 else 0
    val max = maxBases
    for (k in KeptChats.toDrop(bases.keys.mapNotNull { starts[it] }, max, setOfNotNull(from?.key), freed)) dropBase(k.key)
    // A base whose start was not recorded (none should be) goes first, as before.
    while (bases.size - freed >= max) dropBase(bases.keys.firstOrNull { it != from?.key } ?: break)
    if (from != null) grow(from, want)?.let { return it }
    while (bases.size >= max) dropBase(bases.keys.first())
    // A chat that starts again with earlier turns and nothing of it kept (after a start): its system
    // prompt is loaded from its saved state (or read and saved) and only the turns are read after
    // it, so the next start loads the system prompt instead of reading it again.
    if (turns.isNotEmpty()) restoreAndAppend(e, want)?.let { return it }
    ExperimentalFlags.visualTokenBudget = tuning.visualTokenBudget
    readingKey = key
    // Each prompt read in (a cache miss) is logged with its time: the sorter's takes ~30 s on a
    // Pixel 5, and when it is read (at the start, or only for a question) is what a cold first
    // question's time depends on.
    val what = "${system?.length ?: 0} chars${if (turns.isEmpty()) "" else ", ${turns.size} turns"} (${keyTag(key)})"
    var kv = kvToRead(system, turns, if (side) KvPersist.Kind.SIDE else KvPersist.Kind.CHAT)
    val kvBefore = kv?.isFile == true
    val kvModified = kv?.lastModified() ?: 0L
    Log.i(TAG, "prefill start: $what")
    val start = System.nanoTime()
    try {
      val made =
        try {
          e.createConversation(conversationConfig(system, prefill = true, turns = turns, kvFile = kv))
        } catch (t: Throwable) {
          val failed = kv ?: throw t
          // A saved memory that could not be used must not cost the prompt: read it in as before.
          Log.w(TAG, "saved prompt memory failed; reading the prompt in: $what", t)
          KvPersist.discard(failed)
          kv = null
          e.createConversation(conversationConfig(system, prefill = true, turns = turns))
        }
      return made.also {
        bases[key] = it
        starts[key] = want
        keptKeys += key
        val ms = (System.nanoTime() - start) / 1_000_000
        Log.i(TAG, "prefill done: $what in $ms ms")
        val saved = KvPersist.outcome(kvBefore, kvModified, kv)
        Perf.log(Perf.baseRead(system?.length ?: 0, turns.size, ms, saved))
        kv?.let { f -> kvDone(f, what, ms, saved) }
      }
    } catch (t: Throwable) {
      Log.w(TAG, "prefill failed: $what after ${(System.nanoTime() - start) / 1_000_000} ms", t)
      throw t
    } finally {
      readingKey = null
    }
  }

  /**
   * [want] made from the kept [from] (the same system prompt, the first of [want]'s turns): a clone
   * of it with only the turns after those read in, instead of the whole history. The shorter start
   * of the same chat is dropped once the longer one is kept (it would only be read again after a
   * Try again of more than the turns since). Null if that failed: the caller reads it all in.
   */
  private fun grow(from: KeptStart, want: KeptStart): Conversation? {
    val src = bases[from.key]?.takeIf { it.isAlive } ?: return null
    val add = KeptChats.toRead(from, want)
    val what = "${want.system?.length ?: 0} chars, ${from.turns.size} + ${add.size} turns (${keyTag(want.key)})"
    readingKey = want.key
    val start = System.nanoTime()
    val made =
      try {
        src.clone()
      } catch (t: Throwable) {
        readingKey = null
        Log.w(TAG, "kept chat clone failed; reading it all in: $what", t)
        return null
      }
    try {
      made.appendMessages(add.map { if (it.role == ChatSeed.MODEL) Message.model(it.text) else Message.user(it.text) })
    } catch (t: Throwable) {
      // The clone is dropped (its cache may hold part of the turns) and the whole history is read
      // in as before. A build whose library has no append stops trying.
      if (t is LinkageError) appendWorks = false
      Log.w(TAG, "growing the kept chat failed; reading it all in: $what", t)
      dispose(made, "grown base")
      return null
    } finally {
      readingKey = null
    }
    bases[want.key] = made
    starts[want.key] = want
    keptKeys += want.key
    if (from.turns.isNotEmpty()) dropBase(from.key)
    val ms = (System.nanoTime() - start) / 1_000_000
    Log.i(TAG, "prefill grown: $what in $ms ms")
    Perf.log(Perf.baseGrown(want.system?.length ?: 0, from.turns.size, add.size, ms))
    return made
  }

  /**
   * [want] (a chat's system prompt and earlier turns) made from the chat's saved system prompt:
   * loaded from its file (or read in and saved, the first time), then only the turns appended
   * (patch 0003). Null where that can't be done (no saved state on this backend, no append in
   * this library, a failure): the caller reads it all in as before.
   */
  private fun restoreAndAppend(e: Engine, want: KeptStart): Conversation? {
    if (!appendWorks || want.system == null) return null
    val kv = kvToRead(want.system, emptyList(), KvPersist.Kind.CHAT) ?: return null
    val kvBefore = kv.isFile
    val kvModified = kv.lastModified()
    val what = "${want.system.length} chars, saved system + ${want.turns.size} turns (${keyTag(want.key)})"
    readingKey = want.key
    val start = System.nanoTime()
    var made: Conversation? = null
    try {
      ExperimentalFlags.visualTokenBudget = tuning.visualTokenBudget
      made = e.createConversation(conversationConfig(want.system, prefill = true, kvFile = kv))
      val saved = KvPersist.outcome(kvBefore, kvModified, kv)
      made.appendMessages(want.turns.map { if (it.role == ChatSeed.MODEL) Message.model(it.text) else Message.user(it.text) })
      bases[want.key] = made
      starts[want.key] = want
      keptKeys += want.key
      val ms = (System.nanoTime() - start) / 1_000_000
      Log.i(TAG, "prefill done: $what in $ms ms (system $saved)")
      Perf.log(Perf.baseRead(want.system.length, want.turns.size, ms, saved))
      kvDone(kv, what, ms, saved)
      return made
    } catch (t: Throwable) {
      if (t is LinkageError) appendWorks = false
      Log.w(TAG, "chat from its saved system prompt failed; reading it all in: $what", t)
      // A saved state that could not be used is not tried again.
      if (made == null) runCatching { KvPersist.discard(kv) } else dispose(made, "restored chat")
      return null
    } finally {
      readingKey = null
    }
  }

  /**
   * A new conversation with [system] read in from its saved state on disk (read and saved the first
   * time), not kept among [bases]. Null where there is no saved state (GPU) or it failed: the
   * caller starts one as before.
   */
  private fun fromDisk(e: Engine, system: String): Conversation? {
    val kv = kvToRead(system, emptyList(), KvPersist.Kind.SIDE) ?: return null
    val before = kv.isFile
    val modified = kv.lastModified()
    val what = "${system.length} chars, on disk (${keyTag(system)})"
    val start = System.nanoTime()
    return try {
      ExperimentalFlags.visualTokenBudget = tuning.visualTokenBudget
      e.createConversation(conversationConfig(system, prefill = true, kvFile = kv)).also {
        val ms = (System.nanoTime() - start) / 1_000_000
        val saved = KvPersist.outcome(before, modified, kv)
        Perf.log(Perf.baseRead(system.length, 0, ms, saved))
        kvDone(kv, what, ms, saved)
      }
    } catch (t: Throwable) {
      Log.w(TAG, "saved prompt memory failed; reading the prompt in: $what", t)
      runCatching { KvPersist.discard(kv) }
      null
    }
  }

  /** A short tag for a kept prompt's key in the log, to tell the prompts apart. */
  private fun keyTag(key: String): String = Integer.toHexString(key.hashCode())

  private fun dropBase(key: String) {
    keptKeys -= key
    starts -= key
    dispose(bases.remove(key), "base")
  }

  /**
   * Whether [system] (a side pass's prompt, no earlier turns) is kept read in: "kept"; being read
   * in now: "reading"; or neither: "none", so a question asked with it now would first read all of
   * it in. Never waits for the engine's lock (a prompt being read in holds it).
   */
  fun keptState(system: String?): String {
    val key = ChatSeed.key(system, emptyList())
    return when {
      key in keptKeys -> "kept"
      readingKey == key -> "reading"
      else -> "none"
    }
  }

  /**
   * The file that keeps what the model remembers of [system] once read in (see [KvPersist]), or null
   * where it cannot: another backend than the CPU, a prompt that comes with earlier turns (those
   * change with every message), or no model. The patched library loads it instead of reading the
   * prompt when it fits, and writes it after reading the prompt otherwise.
   */
  private fun kvFile(system: String?, turns: List<ChatTurn>, kind: KvPersist.Kind): File? {
    if (system == null || turns.isNotEmpty()) return null
    val r = loaded ?: return null
    if (r.backend != KvPersist.BACKEND) return null
    return runCatching {
      val model = File(r.modelPath)
      val dir = File(File(cacheDir).parentFile ?: return null, "kv-state").apply { mkdirs() }
      KvPersist.file(dir, KvPersist.key(model.name, model.length(), model.lastModified(), r.backend, tuning.maxTokens, system), kind)
    }.onFailure { Log.w(TAG, "saved prompt memory unavailable", it) }.getOrNull()
  }

  /**
   * Whether [system] (a side pass's prompt, no earlier turns) has its read-in state saved in a
   * file for the model as loaded: a pass with it loads the file and does not read the prompt.
   * False with no model loaded or on another backend than the CPU. Never waits for the engine's
   * lock, never throws.
   */
  fun hasSavedState(system: String): Boolean =
    runCatching { kvFile(system, emptyList(), KvPersist.Kind.SIDE)?.isFile == true }.getOrDefault(false)

  /** The saved states kept longest when room runs short, by file name, the first longest. */
  @Volatile private var savedFirst: List<String> = emptyList()

  /**
   * Names the prompts whose saved states are kept longest ([systems], the first longest: the
   * sorter's, the risk check's, then what every answer asks; llm.ts). Any other state, a tool's
   * argument prompt or a prompt of an older version of the app, goes before them. Never throws.
   */
  fun keepSavedFirst(systems: List<String>) {
    savedFirst = runCatching { systems.mapNotNull { kvFile(it, emptyList(), KvPersist.Kind.SIDE)?.name } }.getOrDefault(emptyList())
  }

  /** Deletes the saved state of [system] (a prompt of an older version, no longer asked). Never throws. */
  fun dropSavedState(system: String): Boolean =
    runCatching {
      val f = kvFile(system, emptyList(), KvPersist.Kind.SIDE) ?: return false
      val was = f.isFile
      KvPersist.discard(f)
      was
    }.getOrDefault(false)

  /** What the saved states take on disk now, with or without a model loaded. */
  fun savedStatesBytes(): Long =
    runCatching { KvPersist.dirBytes(File(File(cacheDir).parentFile ?: return 0L, "kv-state")) }.getOrDefault(0L)

  /**
   * [kvFile], its saved state checked against its note first: one that no longer matches is deleted,
   * said in the log, and the prompt is read in again (KvPersist.check). Numbers only.
   */
  private fun kvToRead(system: String?, turns: List<ChatTurn>, kind: KvPersist.Kind): File? {
    val f = kvFile(system, turns, kind) ?: return null
    val start = System.nanoTime()
    val said = runCatching { KvPersist.check(f) }.getOrDefault("mismatch")
    if (said == "none") return f
    if (said == "mismatch") KvPersist.discard(f)
    Log.i(
      TAG,
      "saved prompt memory check: ${system?.length ?: 0} chars (${keyTag(system ?: "")}) $said" +
        "${if (said == "mismatch") ", discarded and read again" else ""} in ${(System.nanoTime() - start) / 1_000_000} ms",
    )
    return f
  }

  /** Marks the saved state of a kept prompt used now (no file: nothing to do). Never throws. */
  private fun touchSaved(system: String?, turns: List<ChatTurn>, side: Boolean) {
    runCatching { kvFile(system, turns, if (side) KvPersist.Kind.SIDE else KvPersist.Kind.CHAT)?.let { KvPersist.touch(it) } }
  }

  /**
   * After a prompt's read-in with [file] ([saved]: KvPersist.outcome): it is marked used now (least
   * recently used out), and the stale files go.
   */
  private fun kvDone(file: File, what: String, ms: Long, saved: String) {
    runCatching {
      // Written now, or loaded and never sealed (a file from an older build): sealed as it is.
      if (file.isFile && (saved == "saved" || !KvPersist.note(file).isFile)) KvPersist.seal(file)
      KvPersist.touch(file)
      val dir = file.parentFile ?: return
      // As much as this phone has room for (KvPersist.budget), the prompts the JS named first.
      val gone = KvPersist.prune(dir, keep = file, maxSideBytes = KvPersist.budget(dir.usableSpace, KvPersist.sideBytes(dir)), first = savedFirst)
      Log.i(
        TAG,
        "saved prompt memory: $what ${if (saved == "restored") "loaded" else saved} in $ms ms, ${file.length() / 1_000_000} MB" +
          if (gone.isEmpty()) "" else ", removed ${gone.size} stale",
      )
    }
  }

  private fun conversationConfig(
    system: String?,
    prefill: Boolean,
    thinking: ThinkingConfig? = null,
    turns: List<ChatTurn> = emptyList(),
    kvFile: File? = null,
  ) =
    ConversationConfig(
      systemInstruction = system?.let { Contents.of(listOf(Content.Text(it))) },
      // The chat's earlier exchanges, as the turns they were (LiteRT-LM reads them in after the
      // system prompt, with it when [prefill]).
      initialMessages = turns.map { if (it.role == ChatSeed.MODEL) Message.model(it.text) else Message.user(it.text) },
      prefillPrefaceOnInit = prefill,
      thinkingConfig = thinking,
      prefillCachePath = kvFile?.absolutePath,
    )

  /** Drops the prefilled base so the next question rebuilds it with the current [tuning]. */
  @Synchronized
  fun resetBase() {
    keptKeys.clear()
    bases.values.toList().forEach { dispose(it, "base") }
    bases.clear()
    starts.clear()
  }

  private fun speculativeConfig(): SpeculativeDecodingConfig? =
    when (tuning.speculative) {
      "on" -> SpeculativeDecodingConfig(SpeculativeDecodingMode.ON)
      "adaptive" -> SpeculativeDecodingConfig(SpeculativeDecodingMode.ADAPTIVE)
      "off" -> SpeculativeDecodingConfig(SpeculativeDecodingMode.OFF)
      else -> null
    }

  private fun closeScratch() {
    val s = scratch ?: return
    scratch = null
    dispose(s, "scratch conversation")
  }

  private fun closeBefore() {
    val b = before ?: return
    before = null
    dispose(b, "undo copy")
  }

  /**
   * Drops the last undoable turn (e.g. the model's "LOOKUP" reply) from the chat, so a follow-up
   * never sees it. Returns false when there is nothing to undo.
   */
  @Synchronized
  fun undoLast(): Boolean {
    // Never close the chat mid-answer (see generate); a background pass in its scratch chat is fine.
    if (chatRunning && guard.busy) return false
    val b = before ?: return false
    before = null
    if (beforeOffRecord) {
      dispose(offRecord, "off-the-record chat")
      offRecord = b
    } else {
      dispose(conversation, "chat")
      conversation = b
    }
    return true
  }

  /**
   * Stops the answer being written, if there is one. Not under the engine's lock (it is called
   * from the JS thread and must reach a running answer), only under the guard's, which every
   * close of a conversation also takes. It reaches the one conversation that is answering and
   * nothing else: cancelling one that was idle, closed or being closed on another thread crashed
   * the app natively (SIGSEGV in cancelProcess, Pixel 5, 27 Nov). Never throws.
   */
  fun cancel() {
    runCatching { guard.cancel() }.onFailure { Log.w(TAG, "cancel failed", it) }
  }

  /** Closes [c] unless it is answering or already closed; never throws (see [guard]). */
  private fun dispose(c: Conversation?, what: String) {
    guard.close(c, what)
  }

  val isLoaded: Boolean
    get() = engine != null

  /**
   * Unloads unless an answer is being written (memory pressure must not cut one off); the next
   * question loads it again. True if it is not loaded afterwards.
   */
  @Synchronized
  fun unloadIfIdle(): Boolean {
    if (guard.busy) return false
    if (engine != null) unload()
    return true
  }

  /**
   * Frees the model. If an answer will not stop, nothing is freed (closing the engine under it
   * crashes natively) and this throws; the caller tries again later.
   */
  @Synchronized
  fun unload() {
    check(stopRunning()) { "The model is still answering; not unloaded." }
    closeScratch()
    closeBefore()
    closeOffRecord()
    dispose(conversation, "chat")
    conversation = null
    resetBase()
    engine?.close()
    engine = null
    loaded = null
    runCatching { guardrail?.finished() }
  }

  private fun backendFor(name: String): Backend =
    when (name) {
      "gpu" -> Backend.GPU()
      "npu" -> Backend.NPU(nativeLibraryDir = nativeLibDir)
      "tensor" -> Backend.GOOGLE_TENSOR()
      else -> Backend.CPU(threadCount = tuning.threads)
    }

  // The vision encoder runs on the GPU when the main model does; otherwise CPU.
  private fun visionBackendFor(name: String): Backend = if (name == "gpu") Backend.GPU() else Backend.CPU()

  companion object {
    private const val TAG = "SidekickLlm"
    /** How long a new question or an unload waits for the running answer to stop. */
    private const val STOP_WAIT_MS = 60_000L
    /** How long a pass waits for a running side pass (a task step) to end before it stops it. */
    private const val SIDE_WAIT_MS = 120_000L
    private const val STOP_RETRY_MS = 5_000L
  }
}

/** Process-wide engines, shared by the JS module and the background listen service. */
object Engines {
  @Volatile private var llm: LlmEngine? = null

  @Synchronized
  fun llm(ctx: Context): LlmEngine =
    llm
      ?: LlmEngine(modelCacheDir(ctx), ctx.applicationInfo.nativeLibraryDir, BackendGuard.forContext(ctx)).also {
        val app = ctx.applicationContext
        it.memory = {
          val mem = android.app.ActivityManager.MemoryInfo()
          (app.getSystemService(Context.ACTIVITY_SERVICE) as android.app.ActivityManager).getMemoryInfo(mem)
          (mem.totalMem / (1024 * 1024)) to mem.lowMemory
        }
        llm = it
      }
}

/**
 * Where LiteRT keeps its compiled-model caches (~1 GB for Gemma). Not [Context.getCacheDir]: Android
 * purges that past a small quota, which forced a full recompile on the next load.
 */
fun modelCacheDir(ctx: Context): String =
  File(ctx.noBackupFilesDir, "litert-cache").apply { mkdirs() }.absolutePath

/** Deletes caches built for older copies of [modelPath] (LiteRT names them name_mtime_size…). */
fun pruneModelCache(dir: String, modelPath: String) {
  val model = File(modelPath)
  val current = "${model.name}_${model.lastModified() / 1000}_"
  File(dir).listFiles()?.forEach {
    if (it.name.startsWith("${model.name}_") && !it.name.startsWith(current)) it.deleteRecursively()
  }
}

private const val LAST_CANDIDATES = "llm.lastCandidates"

/** Remembers what loaded, so the background service can load the same way without JS. */
fun LlmEngine.rememberLoad(ctx: Context, candidates: List<LlmCandidate>, used: LlmLoadResult) {
  val ordered = candidates.sortedBy { if (it.backend == used.backend && it.modelPath == used.modelPath) 0 else 1 }
  ctx
    .getSharedPreferences("sidekick", Context.MODE_PRIVATE)
    .edit()
    .putString(LAST_CANDIDATES, ordered.joinToString("\n") { "${it.backend}|${it.modelPath}" })
    .apply()
}

/** Loads the model the way the app last did; false if it never has. */
fun LlmEngine.ensureLoadedFromLastRun(ctx: Context): Boolean {
  if (loaded != null) return true
  val saved =
    ctx.getSharedPreferences("sidekick", Context.MODE_PRIVATE).getString(LAST_CANDIDATES, null)
      ?: return false
  val cands =
    saved.lines().mapNotNull { l -> l.split("|", limit = 2).takeIf { it.size == 2 }?.let { LlmCandidate(it[1], it[0]) } }
  return runCatching { loadChatModel(ctx, this, cands) }.isSuccess
}
