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
    ownDownload: Boolean = false,
  ): Boolean =
    pkg != own &&
      pkg !in blocked &&
      visibility != VISIBILITY_SECRET &&
      !ongoing &&
      !groupSummary &&
      !ownDownload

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

  private val SYSTEM_PKGS = setOf("android", "com.android.systemui")
  private const val CATEGORY_SYSTEM = "sys"

  /**
   * True for the phone's own notice about itself (a keyboard layout set, a cable plugged in): it can
   * still be cleared or snoozed, but it is not something that came in, so the "what did I miss"
   * digest and the notifications memory leave it out.
   */
  fun systemNotice(pkg: String, category: String?): Boolean =
    pkg in SYSTEM_PKGS || category == CATEGORY_SYSTEM

  /** The system downloader's package: it posts "Download complete" for every app's downloads. */
  private const val DOWNLOADS_PKG = "com.android.providers.downloads"

  /**
   * True for the system downloader's notice of a download Sidekick started itself (a model file):
   * the downloader posts it, not Sidekick, so the own-package rule misses it and "What did I miss"
   * listed "Download complete" for every model file. [ownTitles] are the titles Sidekick gave its
   * downloads (Downloads.ownTitles). Every one of them starts with [OWN_TITLE] (downloads.ts), which
   * is enough by itself: the kept titles go when the app's data is cleared, the notice stays.
   */
  fun ownDownload(pkg: String, title: String?, ownTitles: Set<String>): Boolean =
    pkg.startsWith(DOWNLOADS_PKG) && title != null &&
      (title.trim() in ownTitles || title.trim().startsWith(OWN_TITLE))

  private const val OWN_TITLE = "Sidekick: "
}
