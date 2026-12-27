package dev.sidekick.engine.integrations

import android.app.Notification
import android.app.RemoteInput
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.telecom.TelecomManager
import androidx.core.app.NotificationCompat
import dev.sidekick.engine.NotificationCapture
import dev.sidekick.engine.SidekickNotificationListener
import org.json.JSONArray
import org.json.JSONObject

/**
 * Live view of the phone's notifications and media sessions through Sidekick's notification
 * listener (the same access as the "notifications" memory source). Nothing is stored here: it
 * reads what is on screen right now when the user asks. Text from other apps is untrusted.
 */
object NotificationHub {
  @Volatile var listener: NotificationListenerService? = null

  private val MESSENGERS = setOf(
    "com.whatsapp", "com.whatsapp.w4b", "org.telegram.messenger", "org.telegram.messenger.web",
    "org.thoughtcrime.securesms", "com.google.android.apps.messaging", "com.samsung.android.messaging",
    "com.android.mms", "com.facebook.orca", "com.discord", "com.Slack", "com.microsoft.teams",
  )

  fun accessGranted(ctx: Context) = NotificationCapture.accessGranted(ctx)

  private fun active(): Array<StatusBarNotification> =
    try {
      listener?.activeNotifications ?: emptyArray()
    } catch (e: Exception) {
      emptyArray()
    }

  private fun label(ctx: Context, pkg: String): String =
    try {
      val pm = ctx.packageManager
      pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
    } catch (e: Exception) {
      pkg
    }

  /** The free-text reply action of a notification, if it has one. */
  fun replyAction(n: Notification): Notification.Action? =
    n.actions?.firstOrNull { a ->
      a.remoteInputs?.any { it.allowFreeFormInput } == true &&
        (a.semanticAction == Notification.Action.SEMANTIC_ACTION_REPLY || a.semanticAction == Notification.Action.SEMANTIC_ACTION_NONE)
    }

  /** What Sidekick may read now: the notifications that pass NotificationRules. */
  fun readableNotifications(ctx: Context): List<StatusBarNotification> {
    val blocked = NotificationRules.blocked(ctx)
    return active().filter { sbn ->
      val n = sbn.notification ?: return@filter false
      NotificationFilter.readable(
        sbn.packageName,
        ctx.packageName,
        blocked,
        n.visibility,
        NotificationFilter.ongoing(sbn.isOngoing, n.flags, n.category, n.extras?.getInt(Notification.EXTRA_PROGRESS_MAX, 0) ?: 0),
        n.flags and Notification.FLAG_GROUP_SUMMARY != 0,
        dev.sidekick.engine.integrations.NotificationRules.ownDownload(ctx, sbn),
      )
    }
  }

  /** Apps for the settings list: JSON [{pkg, app, blocked}], by name. */
  fun apps(ctx: Context): String {
    val blocked = NotificationRules.blocked(ctx)
    val out = JSONArray()
    // Apps on the default list that are not installed would only show a package name.
    val pm = ctx.packageManager
    val installed = { pkg: String -> try { pm.getApplicationInfo(pkg, 0); true } catch (e: Exception) { false } }
    NotificationRules.knownApps(ctx)
      .filter { it != ctx.packageName && installed(it) }
      .map { it to label(ctx, it) }
      .sortedBy { it.second.lowercase() }
      .forEach { (pkg, name) -> out.put(JSONObject().put("pkg", pkg).put("app", name).put("blocked", pkg in blocked)) }
    return out.toString()
  }

  /**
   * Clears the notifications with these [keys] from the shade, as swiping them away would; only
   * ones Sidekick may read and that their app allows to be cleared. Returns how many.
   */
  fun dismiss(ctx: Context, keys: List<String>): Int {
    val l = listener ?: return 0
    val ok = readableNotifications(ctx).filter { it.key in keys && it.isClearable }.map { it.key }
    if (ok.isEmpty()) return 0
    return try {
      l.cancelNotifications(ok.toTypedArray())
      ok.size
    } catch (e: Exception) {
      0
    }
  }

  /** Hides these notifications for [minutes] minutes; they come back then. Returns how many. */
  fun snooze(ctx: Context, keys: List<String>, minutes: Int): Int {
    val l = listener ?: return 0
    val ms = minutes.coerceIn(1, 24 * 60) * 60_000L
    var n = 0
    for (key in readableNotifications(ctx).filter { it.key in keys && it.isClearable }.map { it.key }) {
      try {
        l.snoozeNotification(key, ms)
        n++
      } catch (e: Exception) {
        // Gone meanwhile.
      }
    }
    return n
  }

  /**
   * The words Android 15 and later put in place of a notification with a one-time code, for a
   * listener that may not see it; null on an older phone. Looked up by name: they are in the
   * phone's language.
   */
  internal fun hiddenText(): String? =
    try {
      val res = android.content.res.Resources.getSystem()
      val id = res.getIdentifier("redacted_notification_message", "string", "android")
      if (id == 0) null else res.getString(id).ifBlank { null }
    } catch (e: Exception) {
      null
    }

  /** The phone app in use, whose missed calls and voicemails are no messages. */
  private fun dialer(ctx: Context): String? =
    try {
      ctx.getSystemService(TelecomManager::class.java)?.defaultDialerPackage
    } catch (e: Exception) {
      null
    }

  fun threads(ctx: Context, onlyMessages: Boolean): String {
    val hidden = hiddenText()
    val dialer = dialer(ctx)
    val out = JSONArray()
    for (sbn in readableNotifications(ctx)) {
      val n = sbn.notification
      val style = NotificationCompat.MessagingStyle.extractMessagingStyleFromNotification(n)
      val isMessage =
        NotificationFilter.message(sbn.packageName, dialer, style != null, n.category, sbn.packageName in MESSENGERS)
      if (onlyMessages && !isMessage) continue
      val extras = n.extras ?: Bundle()
      val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: ""
      var sender = title
      var text =
        (extras.getCharSequence(Notification.EXTRA_BIG_TEXT) ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString() ?: ""
      var conversation = extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE)?.toString() ?: title
      if (style != null && style.messages.isNotEmpty()) {
        val last = style.messages.last()
        sender = last.person?.name?.toString() ?: title
        // The last few lines of the chat, oldest first.
        text = style.messages.takeLast(3).joinToString(" / ") { it.text?.toString() ?: "" }
        conversation = style.conversationTitle?.toString() ?: sender
      }
      if (text.isBlank()) continue
      out.put(
        JSONObject()
          .put("key", sbn.key)
          .put("pkg", sbn.packageName)
          .put("app", label(ctx, sbn.packageName))
          .put("conversation", conversation)
          .put("sender", sender)
          .put("text", text.take(1000))
          .put("at", sbn.postTime)
          .put("canReply", replyAction(n) != null)
          .put("phoneApp", NotificationFilter.phoneApp(sbn.packageName, dialer))
          .put("system", NotificationFilter.systemNotice(sbn.packageName, n.category))
          .put("hidden", hidden != null && text.trim() == hidden),
      )
    }
    return out.toString()
  }

  /** Sends [text] through the notification's own reply action (as if typed in the shade). */
  fun reply(ctx: Context, key: String, text: String): Boolean {
    val sbn = readableNotifications(ctx).firstOrNull { it.key == key } ?: return false
    val action = replyAction(sbn.notification) ?: return false
    val inputs = action.remoteInputs ?: return false
    val results = Bundle()
    for (ri in inputs) results.putCharSequence(ri.resultKey, text)
    val intent = Intent()
    RemoteInput.addResultsToIntent(inputs, intent, results)
    return try {
      action.actionIntent.send(ctx, 0, intent)
      true
    } catch (e: Exception) {
      false
    }
  }

  private fun controllers(ctx: Context): List<MediaController> =
    try {
      val msm = ctx.getSystemService(MediaSessionManager::class.java)
      msm.getActiveSessions(ComponentName(ctx, SidekickNotificationListener::class.java))
    } catch (e: SecurityException) {
      emptyList()
    }

  private fun current(ctx: Context): MediaController? {
    val all = controllers(ctx)
    return all.firstOrNull { it.playbackState?.state == PlaybackState.STATE_PLAYING } ?: all.firstOrNull()
  }

  /**
   * Whether another app's alarm or timer is ringing now: 1 yes, 0 no, -1 unknown (no notification
   * access). A ringing Clock alarm or timer posts an alarm notification that can take the whole
   * screen; a counting-down timer or an upcoming alarm has none, so "stop the timer" can say
   * truthfully whether the ringing stopped.
   */
  fun clockRinging(ctx: Context): Int {
    if (!accessGranted(ctx) || listener == null) return -1
    return if (ringingClock(ctx).isNotEmpty()) 1 else 0
  }

  /** A ringing alarm or timer notification from another app (see [clockRinging]). */
  private fun ringingClock(ctx: Context): List<StatusBarNotification> =
    active().filter { sbn ->
      val n = sbn.notification
      sbn.packageName != ctx.packageName && n.category == Notification.CATEGORY_ALARM && n.fullScreenIntent != null
    }

  /** The button that ends the ringing: one marked as delete or mute, else the one titled Stop or Dismiss. */
  private fun stopAction(n: Notification): Notification.Action? {
    val actions = n.actions ?: return null
    val marked =
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P)
        actions.firstOrNull {
          it.semanticAction == Notification.Action.SEMANTIC_ACTION_DELETE ||
            it.semanticAction == Notification.Action.SEMANTIC_ACTION_MUTE
        }
      else null
    return marked ?: actions.firstOrNull { a ->
      // Sidekick is English-only; a Clock app in another language keeps ringing and says so.
      val title = a.title?.toString()?.trim()?.lowercase() ?: return@firstOrNull false
      STOP_TITLES.contains(title)
    }
  }

  private val STOP_TITLES = setOf("stop", "dismiss", "turn off")

  /**
   * Presses Stop (or Dismiss) on each ringing alarm or timer notification, as a tap in the shade
   * would. Google Clock ignores AlarmClock.ACTION_DISMISS_TIMER (phone check, 30 Nov: the timer
   * kept firing), but its notification's own button works. Returns how many were pressed; -1
   * without notification access.
   */
  fun stopClockRinging(ctx: Context): Int {
    if (!accessGranted(ctx) || listener == null) return -1
    var pressed = 0
    for (sbn in ringingClock(ctx)) {
      val action = stopAction(sbn.notification) ?: continue
      try {
        action.actionIntent?.send()
        pressed++
      } catch (e: Exception) {
        // Cancelled by its app meanwhile: nothing to press.
      }
    }
    return pressed
  }

  fun nowPlaying(ctx: Context): String? {
    val c = current(ctx) ?: return null
    val md = c.metadata
    return JSONObject()
      .put("app", label(ctx, c.packageName))
      .put("title", md?.getString(MediaMetadata.METADATA_KEY_TITLE))
      .put("artist", md?.getString(MediaMetadata.METADATA_KEY_ARTIST) ?: md?.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST))
      .put("album", md?.getString(MediaMetadata.METADATA_KEY_ALBUM))
      .put("playing", c.playbackState?.state == PlaybackState.STATE_PLAYING)
      .put("positionMs", positionMs(c))
      .put("durationMs", md?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: -1L)
      .toString()
  }

  /** Where the playing item is now, in ms: the last reported position moved on by the time since; -1 unknown. */
  private fun positionMs(c: MediaController): Long {
    val st = c.playbackState ?: return -1L
    if (st.position == PlaybackState.PLAYBACK_POSITION_UNKNOWN) return -1L
    if (st.state != PlaybackState.STATE_PLAYING) return st.position
    val gone = SystemClock.elapsedRealtime() - st.lastPositionUpdateTime
    return st.position + (gone * st.playbackSpeed).toLong()
  }

  /** Jumps the playing item by [deltaMs]; false when the app doesn't allow seeking or nothing is playing. */
  fun seek(ctx: Context, deltaMs: Long): Boolean {
    val c = current(ctx) ?: return false
    val st = c.playbackState ?: return false
    if (st.actions and PlaybackState.ACTION_SEEK_TO == 0L) return false
    val pos = positionMs(c)
    if (pos < 0) return false
    val dur = c.metadata?.getLong(MediaMetadata.METADATA_KEY_DURATION) ?: -1L
    c.transportControls.seekTo(MediaLogic.seekTarget(pos, deltaMs, dur))
    return true
  }

  fun media(ctx: Context, cmd: String): Boolean {
    val c = current(ctx) ?: return false
    val t = c.transportControls
    when (cmd) {
      "play" -> t.play()
      "pause" -> t.pause()
      "stop" -> t.stop()
      "next" -> t.skipToNext()
      "previous" -> t.skipToPrevious()
      "toggle" -> if (c.playbackState?.state == PlaybackState.STATE_PLAYING) t.pause() else t.play()
      else -> return false
    }
    return true
  }
}
