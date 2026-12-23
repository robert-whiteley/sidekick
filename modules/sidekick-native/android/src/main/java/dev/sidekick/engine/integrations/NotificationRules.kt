package dev.sidekick.engine.integrations

import android.app.Notification
import android.content.Context
import android.service.notification.StatusBarNotification
import dev.sidekick.engine.Downloads

/**
 * Which other apps' notifications Sidekick may read at all: live reads (NotificationHub), the
 * "notifications" memory source (NotificationCapture) and routines that react to a message.
 * One list for all three, kept on the phone, edited by the user (Settings → Connections →
 * Notifications → Apps Sidekick may read) or by voice. The decision is plain code, never the
 * model's.
 *
 * Never read, whatever the list says: Sidekick's own notifications, ongoing ones (music, timers,
 * navigation), group summaries, and any notification its app marked secret on the lock screen
 * (banking and password apps do). Until the user edits the list, apps that exist to hold
 * secrets (authenticators, password managers) are off it too.
 */
object NotificationRules {
  private const val PREFS = "sidekick"
  private const val KEY_BLOCKED = "notifications.blocked"
  private const val KEY_SEEN = "notifications.seen"
  private const val MAX_SEEN = 300

  /** The saved list, or the default one before the user has saved any. */
  fun blocked(ctx: Context): Set<String> =
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getStringSet(KEY_BLOCKED, null)?.toSet() ?: NotificationFilter.DEFAULT_BLOCKED

  /** Adds or removes [pkg] and saves the whole list (so the default list stops applying). */
  fun setBlocked(ctx: Context, pkg: String, block: Boolean) {
    if (pkg.isBlank()) return
    val next = blocked(ctx).toMutableSet()
    if (block) next.add(pkg) else next.remove(pkg)
    ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putStringSet(KEY_BLOCKED, next).apply()
  }

  /** Remembers that [pkg] posts notifications (the app only, never what it said). */
  fun noteSeen(ctx: Context, pkg: String) {
    val p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
    val seen = p.getStringSet(KEY_SEEN, null) ?: emptySet()
    if (pkg in seen) return
    p.edit().putStringSet(KEY_SEEN, (seen + pkg).toList().takeLast(MAX_SEEN).toSet()).apply()
  }

  /** Every app seen posting, plus those on the blocked list: what the settings screen lists. */
  fun knownApps(ctx: Context): Set<String> {
    val seen = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getStringSet(KEY_SEEN, null) ?: emptySet()
    return seen + blocked(ctx)
  }

  /** Whether [sbn] is the system downloader's notice of a download Sidekick started (NotificationFilter.ownDownload). */
  fun ownDownload(ctx: Context, sbn: StatusBarNotification): Boolean =
    NotificationFilter.ownDownload(
      sbn.packageName,
      sbn.tag,
      sbn.notification?.extras?.getCharSequence(Notification.EXTRA_TITLE)?.toString(),
      ctx.packageName,
      { Downloads.ownIds(ctx) },
      { Downloads.ownTitles(ctx) },
    )
}
