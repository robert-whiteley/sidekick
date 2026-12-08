package dev.sidekick.engine.integrations

/**
 * The plain decision behind NotificationRules (no Android types, so it has a JVM test): may
 * a notification be read at all.
 */
object NotificationFilter {
  /** Used until the user saves a list of their own. */
  val DEFAULT_BLOCKED: Set<String> =
    setOf(
      "com.google.android.apps.authenticator2",
      "com.azure.authenticator",
      "com.authy.authy",
      "com.x8bit.bitwarden",
      "com.bitwarden.authenticator",
      "com.onepassword.android",
      "com.agilebits.onepassword",
      "com.lastpass.lpandroid",
      "com.keepersecurity.passwordmanager",
      "com.dashlane",
      "com.google.android.apps.walletnfcrel",
    )

  /** Android's value for a notification hidden from the lock screen (Notification.VISIBILITY_SECRET). */
  const val VISIBILITY_SECRET = -1

  /**
   * True when a notification may be read: [own] is Sidekick's package; [visibility] is the
   * notification's lock-screen visibility.
   */
  fun readable(
    pkg: String,
    own: String,
    blocked: Set<String>,
    visibility: Int,
    ongoing: Boolean,
    groupSummary: Boolean,
  ): Boolean =
    pkg != own && pkg !in blocked && visibility != VISIBILITY_SECRET && !ongoing && !groupSummary

  private const val FLAG_ONGOING_EVENT = 0x2
  private const val FLAG_FOREGROUND_SERVICE = 0x40
  private const val CATEGORY_PROGRESS = "progress"

  /**
   * True for a notification that is a running state, not news: flagged ongoing, kept by a
   * foreground service, a progress bar ([progressMax] above 0), or the progress
   * category. A download's progress is one (the "what did I miss" digest summarised Sidekick's own
   * model download).
   */
  fun ongoing(isOngoing: Boolean, flags: Int, category: String?, progressMax: Int): Boolean =
    isOngoing ||
      flags and (FLAG_ONGOING_EVENT or FLAG_FOREGROUND_SERVICE) != 0 ||
      category == CATEGORY_PROGRESS ||
      progressMax > 0
}
