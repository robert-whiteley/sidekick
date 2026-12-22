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
    main.post { tts?.stop() }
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
    Log.i(TAG, "incoming call notification: ${if (ok) "said" else "not said"}")
    if (!ok) return
    synchronized(said) { said[sbn.key] = System.currentTimeMillis() }
    val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val line =
      CallAnnounceLogic.line(
        prefs.getString(KEY_SAID, null) ?: "Call from {name}",
        prefs.getString(KEY_UNKNOWN, null) ?: "Someone is calling",
        name,
      )
    speak(ctx, line, prefs.getString(KEY_LANG, null))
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

  private fun speak(ctx: Context, text: String, lang: String?) {
    main.post {
      stop()
      var engine: TextToSpeech? = null
      engine =
        TextToSpeech(ctx.applicationContext) { status ->
          val e = engine ?: return@TextToSpeech
          if (status != TextToSpeech.SUCCESS) {
            Log.w(TAG, "no speech engine")
            return@TextToSpeech
          }
          if (!lang.isNullOrBlank()) runCatching { e.setLanguage(Locale.forLanguageTag(lang)) }
          e.setAudioAttributes(
            AudioAttributes.Builder()
              .setUsage(AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY)
              .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
              .build()
          )
          e.setOnUtteranceProgressListener(
            object : UtteranceProgressListener() {
              override fun onStart(id: String?) {}

              override fun onDone(id: String?) {
                main.post { stop() }
              }

              @Deprecated("Deprecated in Java")
              override fun onError(id: String?) {
                main.post { stop() }
              }
            }
          )
          e.speak(text, TextToSpeech.QUEUE_FLUSH, null, "caller")
        }
      tts = engine
      val r = Runnable { stop() }
      release = r
      main.postDelayed(r, RELEASE_MS)
    }
  }

  private fun stop() {
    release?.let { main.removeCallbacks(it) }
    release = null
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

  /** [said] with {name} filled in, or [unknown] when the notification names nobody. */
  fun line(said: String, unknown: String, name: String?): String {
    val n = name?.trim().orEmpty()
    return if (n.isEmpty()) unknown else said.replace("{name}", spoken(n))
  }
}
