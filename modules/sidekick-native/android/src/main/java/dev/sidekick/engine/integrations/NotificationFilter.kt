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
}
