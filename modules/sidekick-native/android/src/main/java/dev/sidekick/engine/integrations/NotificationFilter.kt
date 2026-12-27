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

  /** The downloader's tag on a notice: what it is about, then the app it is for or the download's id. */
  private val DOWNLOAD_TAG = Regex("""^\d+:(.+)$""")

  /**
   * True for the system downloader's notice of a download Sidekick started itself (a model file):
   * the downloader posts it, not Sidekick, so the own-package rule misses it and "What did I miss"
   * listed the app's own model download. Whose download it is comes from the notice's [tag], never
   * from the file's name: the downloader (DownloadNotifier) tags one that runs or waits with the
   * app it is for ([own]), and a finished one with its id, which is among [ownIds] (the downloader
   * lists an app only its own). A phone maker's downloader that tags differently: the titles
   * Sidekick gave its downloads ([ownTitles]), which all start with [OWN_TITLE] (downloads.ts).
   */
  fun ownDownload(
    pkg: String,
    tag: String?,
    title: String?,
    own: String,
    ownIds: () -> Set<Long>,
    ownTitles: () -> Set<String>,
  ): Boolean {
    if (!pkg.startsWith(DOWNLOADS_PKG)) return false
    val of = tag?.let { DOWNLOAD_TAG.find(it)?.groupValues?.get(1) }
    if (of != null) return of == own || of.toLongOrNull()?.let { it in ownIds() } == true
    val t = title?.trim() ?: return false
    return t.startsWith(OWN_TITLE) || t in ownTitles()
  }

  private const val OWN_TITLE = "Sidekick: "

  /**
   * True for a notification that is a message from someone: a chat's own style, the message
   * category, or a messaging app ([messenger]). Never the phone app's ([dialer]): a missed call or
   * a voicemail was listed among the new texts.
   */
  fun message(pkg: String, dialer: String?, hasStyle: Boolean, category: String?, messenger: Boolean): Boolean =
    messenger || (!phoneApp(pkg, dialer) && (hasStyle || category == CATEGORY_MESSAGE))

  /** True for the phone app in use ([dialer]) or Android's own telephony. */
  fun phoneApp(pkg: String, dialer: String?): Boolean = pkg == dialer || pkg in PHONE_PKGS

  private const val CATEGORY_MESSAGE = "msg"
  private val PHONE_PKGS = setOf("com.android.phone", "com.android.server.telecom")
}
