package dev.sidekick.engine.screen

import java.util.Locale

/**
 * The rules for what the reading service may take from a screen. Pure (JVM-tested in
 * ScreenRulesTest); the service itself only walks the tree and asks these.
 *
 * The line (docs/decisions/0015-screen-text-service.md): this package reads text and hands it to
 * the app. It never acts on another app and has no network code (ScreenGuardTest enforces it).
 */
object ScreenRules {
  /** Never read, whatever the user chose: Sidekick itself, the lock screen and system security screens. */
  val ALWAYS_EXCLUDED =
    listOf(
      "app.ondevice.sidekick",
      "com.android.systemui",
      "com.android.settings",
      "com.android.permissioncontroller",
      "com.google.android.permissioncontroller",
      "com.android.packageinstaller",
      "com.google.android.packageinstaller",
    )

  /** A package matches an entry exactly, or by prefix when the entry ends with a star. */
  fun matches(pkg: String, entry: String): Boolean {
    val e = entry.trim().lowercase(Locale.ROOT)
    val p = pkg.trim().lowercase(Locale.ROOT)
    if (e.isEmpty() || p.isEmpty()) return false
    return if (e.endsWith("*")) p.startsWith(e.dropLast(1)) else p == e
  }

  fun excluded(pkg: String?, userList: List<String>): Boolean {
    if (pkg.isNullOrBlank()) return true
    return ALWAYS_EXCLUDED.any { matches(pkg, it) } || userList.any { matches(pkg, it) }
  }

  /** The most text one screen gives (a prompt and a memory are far smaller). */
  const val MAX_CHARS = 8000
  const val MAX_DEPTH = 64
  const val MAX_NODES = 2500

  /**
   * One node's line: its own text, else what it is called for screen readers, else an empty
   * field's hint. Null for nothing to say (and the same as the assist path: AssistText.viewLine).
   */
  fun line(text: CharSequence?, description: CharSequence?, hint: CharSequence?): String? =
    dev.sidekick.engine.AssistText.viewLine(text, description, hint)

  /**
   * Whether a node is left out whole: a password field, a view that is not visible, or one the
   * app marked as sensitive to accessibility services (Android 14+ accessibilityDataSensitive).
   */
  fun skipNode(password: Boolean, visible: Boolean, dataSensitive: Boolean): Boolean =
    password || !visible || dataSensitive

  /** Appends [line] unless it repeats the last one; false when the cap is reached. */
  fun append(out: StringBuilder, last: String?, line: String): Boolean {
    if (line == last) return true
    if (out.length + line.length + 1 > MAX_CHARS) return false
    out.append(line).append('\n')
    return true
  }

  /** A pause is on while now is before the stored time (0: not paused). */
  fun paused(pausedUntil: Long, now: Long): Boolean = pausedUntil > now

  /**
   * Whether the service may hand a snapshot to the app's memory file: screen memory is on (its own
   * second switch), the user is not paused, the screen is on and unlocked, and the app is not excluded.
   */
  fun mayRemember(
    memoryOn: Boolean,
    pausedUntil: Long,
    now: Long,
    interactive: Boolean,
    locked: Boolean,
    pkg: String?,
    userList: List<String>,
  ): Boolean =
    memoryOn && !paused(pausedUntil, now) && interactive && !locked && !excluded(pkg, userList)

  /** Same text twice in a row from one app is dropped (the window changed, its words did not). */
  fun same(lastPkg: String?, lastHash: Int, pkg: String, text: String): Boolean =
    lastPkg == pkg && lastHash == text.hashCode()
}
