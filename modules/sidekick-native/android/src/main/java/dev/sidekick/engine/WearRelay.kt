package dev.sidekick.engine

import android.content.Context
import android.util.Log
import com.google.android.gms.wearable.MessageEvent
import com.google.android.gms.wearable.Wearable
import com.google.android.gms.wearable.WearableListenerService

/**
 * The phone's side of "ask from the watch" (docs/decisions/0012-wear-os.md). A Sidekick watch app
 * (same package and signing key: the Wearable Data Layer delivers to no other app) sends a
 * question as text; the app answers it in its one chat and the answer's words go back. There is
 * no watch app yet: this is the half that can be built and tested without one.
 *
 * Wire format, plain text so both ends parse it without a library:
 *   watch → phone, path /sidekick/ask:     "<id>\n<question>"
 *   phone → watch, path /sidekick/answer:  "<id>\n<status>\n<text>"
 * [id] is made by the watch and ties an answer to its question.
 */
object WearWire {
  const val ASK_PATH = "/sidekick/ask"
  const val ANSWER_PATH = "/sidekick/answer"

  /** The answer's words follow. */
  const val ANSWER = "answer"
  /** Sidekick is not open on the phone: nothing was asked. */
  const val CLOSED = "closed"
  /** Asked, but no answer came (stopped, failed, or took too long): it is in the phone's chat. */
  const val FAILED = "failed"

  const val MAX_QUESTION = 2000
  /** A watch face is small and a message is capped near 100 KB: the start of a long answer. */
  const val MAX_ANSWER = 4000

  private val ID = Regex("[A-Za-z0-9_-]{1,64}")
  private val SPACE = Regex("\\s+")

  data class Ask(val id: String, val text: String)

  /** The question in a message, or null when it is not one (no id, no words). */
  fun parseAsk(bytes: ByteArray): Ask? {
    val s = String(bytes, Charsets.UTF_8)
    val nl = s.indexOf('\n')
    if (nl <= 0) return null
    val id = s.substring(0, nl).trim()
    val text = s.substring(nl + 1).replace(SPACE, " ").trim().take(MAX_QUESTION)
    return if (ID.matches(id) && text.isNotEmpty()) Ask(id, text) else null
  }

  fun reply(id: String, status: String, text: String = ""): ByteArray =
    "$id\n$status\n${text.trim().take(MAX_ANSWER)}".toByteArray(Charsets.UTF_8)

  /** Statuses the app may send back; anything else is sent as [FAILED]. */
  fun status(s: String): String = if (s == ANSWER || s == CLOSED) s else FAILED
}

object WearRelay {
  private const val TAG = "SidekickWear"

  /** Set by the module while the app's code runs: gets each question (id, node, text). */
  @Volatile var listener: ((Map<String, Any?>) -> Unit)? = null

  /**
   * Whether the app takes the question: its code runs and its screen is alive, as for a spoken
   * question (AskRoute). Otherwise the watch is told Sidekick is closed.
   */
  fun appAnswers(listening: Boolean, appAlive: Boolean): Boolean = listening && appAlive

  fun send(context: Context, node: String, bytes: ByteArray) {
    Wearable.getMessageClient(context)
      .sendMessage(node, WearWire.ANSWER_PATH, bytes)
      .addOnFailureListener { Log.w(TAG, "the answer did not reach the watch: ${it.javaClass.simpleName}") }
  }
}

/** Started by Google Play services when the watch app sends a question. */
class WearRelayService : WearableListenerService() {
  override fun onMessageReceived(event: MessageEvent) {
    if (event.path != WearWire.ASK_PATH) return
    val ask = WearWire.parseAsk(event.data) ?: return
    val l = WearRelay.listener
    if (l == null || !WearRelay.appAnswers(true, MicLoop.appAlive)) {
      Log.i("SidekickWear", "a question from the watch, and the app is closed")
      WearRelay.send(this, event.sourceNodeId, WearWire.reply(ask.id, WearWire.CLOSED))
      return
    }
    Log.i("SidekickWear", "a question from the watch (${ask.text.length} characters)")
    l(mapOf("id" to ask.id, "node" to event.sourceNodeId, "text" to ask.text))
  }
}
