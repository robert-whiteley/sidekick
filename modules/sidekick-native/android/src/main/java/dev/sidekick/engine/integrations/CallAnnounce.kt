package dev.sidekick.engine.integrations

import android.app.Notification
import android.app.Person
import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Log
import dev.sidekick.engine.SayOnce
import dev.sidekick.engine.SpeakVoice
import dev.sidekick.engine.voiceCandidate
import java.util.Locale

/**
 * "Say who's calling" (setting say_who_is_calling, off by default; JS: src/engine/caller-name.ts):
 * when the phone app (or a calling app) posts its incoming-call notification, the caller's name
 * from that notification is said aloud once. Only through the notification access the user gave
 * (SidekickNotificationListener); no dialer or call-screening role (ADR 12), no phone permission,
 * nothing kept. Never while another call is going on, while the phone is on silent or vibrate,
 * when Do Not Disturb hides the call, for an app the user took off the notification list, or when
 * "answer calls by voice" is already saying the caller (Calls.kt). The words come from JS in the
 * app's language; the decisions are in [CallAnnounceLogic], tested in CallAnnounceLogicTest.
 */
object CallAnnounce {
  private const val TAG = "SidekickCallName"
  private const val PREFS = "sidekick"
  private const val KEY_ON = "calls.announce"
  private const val KEY_SAID = "calls.announce.said"
  private const val KEY_UNKNOWN = "calls.announce.unknown"
  private const val KEY_LANG = "calls.announce.lang"
  /** The ringtone starts first; the name is said a moment after, if the call still rings. */
  private const val SETTLE_MS = 1200L
  /** A call's notification is posted again as it updates: one announcement per call. */
  private const val ONCE_MS = 60_000L
  /** The speech engine is freed this long after it was made, said or not. */
  private const val RELEASE_MS = 15_000L

  private val main = Handler(Looper.getMainLooper())
  private val said = HashMap<String, Long>()
  private var tts: TextToSpeech? = null
  private var release: Runnable? = null
  /** The line being said (main thread). */
  private var saying: SayOnce<SpeakVoice.Pick>? = null

  /** From JS: on or off, the line with {name} and the line for an unknown caller, in the app's language. */
  fun configure(ctx: Context, on: Boolean, line: String, unknown: String, lang: String) {
    ctx
      .getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .edit()
      .putBoolean(KEY_ON, on)
      .putString(KEY_SAID, line)
      .putString(KEY_UNKNOWN, unknown)
      .putString(KEY_LANG, lang)
      .apply()
    if (!on) main.post { stop() }
  }

  private fun on(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_ON, false)

  /** A notification was posted (SidekickNotificationListener.onNotificationPosted). */
  fun onPosted(service: NotificationListenerService, sbn: StatusBarNotification) {
    val ctx = service.applicationContext
    if (!on(ctx)) return
    val n = sbn.notification ?: return
    if (n.category != Notification.CATEGORY_CALL) return
    val now = System.currentTimeMillis()
    synchronized(said) {
      said.entries.removeAll { now - it.value > ONCE_MS }
      if (said.containsKey(sbn.key)) return
    }
    val name = callerName(n.extras)
    main.postDelayed({ check(service, sbn, name) }, SETTLE_MS)
  }

  /** The call's notification went: it was answered, declined or missed, so stop speaking. */
  fun onRemoved(sbn: StatusBarNotification) {
    if (sbn.notification?.category != Notification.CATEGORY_CALL) return
    main.post { stop() }
  }

  private fun check(service: NotificationListenerService, sbn: StatusBarNotification, name: String?) {
    val ctx = service.applicationContext
    if (!on(ctx)) return
    val n = sbn.notification ?: return
    val audio = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    val still = runCatching { service.activeNotifications?.any { it.key == sbn.key } == true }.getOrDefault(false)
    val filter =
      runCatching {
          val r = NotificationListenerService.Ranking()
          !service.currentRanking.getRanking(sbn.key, r) || r.matchesInterruptionFilter()
        }
        .getOrDefault(true)
    val callType =
      if (Build.VERSION.SDK_INT >= 31) n.extras?.getInt(Notification.EXTRA_CALL_TYPE, 0) ?: 0 else 0
    val ok =
      CallAnnounceLogic.shouldAnnounce(
        CallAnnounceLogic.Seen(
          category = n.category,
          callType = callType,
          fullScreen = n.fullScreenIntent != null,
          audioMode = audio.mode,
          ringerMode = audio.ringerMode,
          visibility = n.visibility,
          blocked = sbn.packageName in NotificationRules.blocked(ctx) || sbn.packageName == ctx.packageName,
          shownByDnd = filter,
          stillPosted = still,
          voiceHandling = Calls.voiceHandlingRecently(),
        )
      )
    // "said" is logged once a voice has started (speak), not when the line is handed over.
    Log.i(TAG, "incoming call notification: ${if (ok) "to say" else "not said"}")
    if (!ok) return
    synchronized(said) { said[sbn.key] = System.currentTimeMillis() }
    val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val line =
      CallAnnounceLogic.line(
        prefs.getString(KEY_SAID, null) ?: "Call from {name}",
        prefs.getString(KEY_UNKNOWN, null) ?: "Someone is calling",
        name,
      )
    speak(ctx, line, CallAnnounceLogic.nameAlone(name) ?: line, prefs.getString(KEY_LANG, null))
  }

  /** The caller as the notification names them: the call's person (Android 12+), else its title. */
  private fun callerName(extras: Bundle?): String? {
    extras ?: return null
    if (Build.VERSION.SDK_INT >= 31) {
      val p =
        runCatching {
            if (Build.VERSION.SDK_INT >= 33) extras.getParcelable(Notification.EXTRA_CALL_PERSON, Person::class.java)
            else @Suppress("DEPRECATION") extras.getParcelable<Person>(Notification.EXTRA_CALL_PERSON)
          }
          .getOrNull()
      p?.name?.toString()?.takeIf { it.isNotBlank() }?.let { return it }
    }
    return extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()
  }

  /**
   * Says [line] in the app's language ([lang]). With no voice for it on the phone, or one that
   * does not start, another voice of the phone's (its default first) says [bare]: the name alone,
   * as the words around it are in a language that voice does not speak.
   */
  private fun speak(ctx: Context, line: String, bare: String, lang: String?) {
    main.post {
      stop()
      var engine: TextToSpeech? = null
      engine =
        TextToSpeech(ctx.applicationContext) { status ->
          // Posted: a phone with no engine answers before the instance is assigned.
          main.post {
            val e = engine
            if (e == null || tts !== e) return@post // stopped, or a later call's turn
            if (status != TextToSpeech.SUCCESS) {
              Log.w(TAG, "incoming call notification: not said (no speech engine)")
              stop()
            } else sayWith(e, line, bare, lang)
          }
        }
      tts = engine
      val r = Runnable { stop() }
      release = r
      main.postDelayed(r, RELEASE_MS)
    }
  }

  private fun sayWith(e: TextToSpeech, line: String, bare: String, lang: String?) {
    e.setAudioAttributes(
      AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
        .build()
    )
    val phone = Locale.getDefault().toLanguageTag()
    val tag = lang?.takeIf { it.isNotBlank() } ?: phone
    val voices = runCatching { e.voices }.getOrNull().orEmpty()
    val default = runCatching { e.defaultVoice?.name }.getOrNull()
    val once =
      SayOnce(
        SpeakVoice.order(voices.map(::voiceCandidate), tag, default, phone),
        say = { v ->
          runCatching {
              val voice = v.name?.let { n -> voices.first { it.name == n } }
              // An engine that lists no voices: its own word on the language is all there is.
              val own =
                if (voice != null) v.ownLanguage
                else e.setLanguage(Locale.forLanguageTag(tag)) >= TextToSpeech.LANG_AVAILABLE
              (voice == null || e.setVoice(voice) == TextToSpeech.SUCCESS) &&
                e.speak(if (own) line else bare, TextToSpeech.QUEUE_FLUSH, null, "${saying!!.attempt}") ==
                  TextToSpeech.SUCCESS
            }
            .getOrDefault(false)
        },
        ended = { v ->
          if (v == null) Log.w(TAG, "incoming call notification: not said (no voice had started)")
          else Log.i(TAG, "incoming call notification: said${if (v.name == null || v.ownLanguage) "" else " (another language's voice)"}")
        },
      )
    saying = once
    e.setOnUtteranceProgressListener(
      object : UtteranceProgressListener() {
        private fun on(id: String?, act: (Int) -> Unit) {
          val n = id?.toIntOrNull() ?: return
          main.post { if (saying === once) act(n) }
        }

        override fun onStart(id: String?) = on(id) { once.started(it) }

        override fun onDone(id: String?) = on(id) { if (it == once.attempt) stop() }

        @Deprecated("Deprecated in Java")
        override fun onError(id: String?) = on(id) { failed(it) }

        override fun onError(id: String?, code: Int) = on(id) { failed(it) }

        private fun failed(n: Int) {
          if (n != once.attempt) return
          once.failed(n)
          // Nothing left to try, or it broke off part-way: the engine is freed.
          if (once.over) stop()
        }
      }
    )
    once.next()
    if (once.over) stop()
  }

  private fun stop() {
    release?.let { main.removeCallbacks(it) }
    release = null
    saying?.giveUp()
    saying = null
    tts?.let {
      runCatching { it.stop() }
      runCatching { it.shutdown() }
    }
    tts = null
  }
}

/** The decisions of [CallAnnounce], without Android types. */
object CallAnnounceLogic {
  /** Notification.CATEGORY_CALL. */
  const val CATEGORY_CALL = "call"
  /** Notification.CallStyle.CALL_TYPE_INCOMING; 0 when the notification has no call style. */
  const val CALL_TYPE_INCOMING = 1
  /** AudioManager.MODE_NORMAL and MODE_RINGTONE: no call is going on (a calling app may ring in NORMAL). */
  const val MODE_NORMAL = 0
  const val MODE_RINGTONE = 1
  /** AudioManager.RINGER_MODE_NORMAL: not silent, not vibrate. */
  const val RINGER_MODE_NORMAL = 2
  /** Notification.VISIBILITY_SECRET. */
  const val VISIBILITY_SECRET = -1

  data class Seen(
    val category: String?,
    val callType: Int,
    val fullScreen: Boolean,
    val audioMode: Int,
    val ringerMode: Int,
    val visibility: Int,
    /** The app is off the user's notification list (or is Sidekick). */
    val blocked: Boolean,
    /** Do Not Disturb lets the call through. */
    val shownByDnd: Boolean,
    /** The call's notification is still there (still ringing). */
    val stillPosted: Boolean,
    /** "Answer calls by voice" has just said the caller itself. */
    val voiceHandling: Boolean,
  )

  /**
   * An incoming call that rings now: a call notification marked incoming (or, without a call
   * style, one that opens full screen, as ringing calls do), while no other call is going on and
   * the ringer is on.
   */
  fun shouldAnnounce(s: Seen): Boolean {
    if (s.category != CATEGORY_CALL || !s.stillPosted) return false
    val incoming = if (s.callType != 0) s.callType == CALL_TYPE_INCOMING else s.fullScreen
    if (!incoming) return false
    // Another call is going on (call waiting rings while the mode is in-call): never speak over it.
    if (s.audioMode != MODE_RINGTONE && s.audioMode != MODE_NORMAL) return false
    if (s.ringerMode != RINGER_MODE_NORMAL || !s.shownByDnd) return false
    if (s.visibility == VISIBILITY_SECRET || s.blocked || s.voiceHandling) return false
    return true
  }

  /** A caller shown as a number is said digit by digit; a name as it is. */
  fun spoken(name: String): String {
    val t = name.trim()
    val digits = t.count { it.isDigit() }
    val numberLike = digits >= 3 && t.all { it.isDigit() || it in "+-(). \u00a0" }
    return if (numberLike) t.filter { it.isDigit() || it == '+' }.toList().joinToString(" ") else t
  }

  /** The caller as said with no words around it; null when the notification names nobody. */
  fun nameAlone(name: String?): String? = name?.trim()?.takeIf { it.isNotEmpty() }?.let(::spoken)

  /** [said] with {name} filled in, or [unknown] when the notification names nobody. */
  fun line(said: String, unknown: String, name: String?): String {
    val n = name?.trim().orEmpty()
    return if (n.isEmpty()) unknown else said.replace("{name}", spoken(n))
  }
}
