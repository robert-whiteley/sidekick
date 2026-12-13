package dev.sidekick.engine.screen

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/** One screen's text and where it came from. */
data class ScreenSnap(val status: String, val pkg: String?, val app: String?, val text: String)

/**
 * What the service offers the rest of the app. The service (src/a11y, compiled only when the
 * SIDEKICK_A11Y build flag is on) registers itself here; everything else in the app talks to this
 * interface and never to the AccessibilityService class, so a build without the service has no
 * such class and the same code still compiles.
 */
interface ScreenReader {
  /** The top app window's text, on demand (a tile, a widget, a spoken ask). */
  fun readTopApp(): ScreenSnap

  /** The settings changed (memory switch, pause): re-read what events to listen for. */
  fun configChanged()
}

object ScreenBridge {
  @Volatile var reader: ScreenReader? = null

  const val STATUS_OK = "ok"
  const val STATUS_EMPTY = "empty"
  const val STATUS_EXCLUDED = "excluded"
  const val STATUS_PAUSED = "paused"
  const val STATUS_OFF = "off"
  const val STATUS_LOCKED = "locked"
}

/** The user's choices as the service sees them: pushed from the app (screen-service.ts). */
object ScreenConfig {
  private const val PREFS = "sidekick"
  private const val K_CONSENT = "screen.consent"
  private const val K_MEMORY = "screen.memory"
  private const val K_PAUSED = "screen.pausedUntil"
  private const val K_EXCLUDED = "screen.excluded"

  private fun p(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /** The user's affirmative tap on the disclosure (the first yes). Without it nothing is read. */
  fun consent(ctx: Context) = p(ctx).getBoolean(K_CONSENT, false)

  /** The second yes (its own disclosure): remember what was on screen. */
  fun memory(ctx: Context) = consent(ctx) && p(ctx).getBoolean(K_MEMORY, false)

  fun pausedUntil(ctx: Context) = p(ctx).getLong(K_PAUSED, 0L)

  fun excluded(ctx: Context): List<String> =
    try {
      val a = JSONArray(p(ctx).getString(K_EXCLUDED, "[]"))
      (0 until a.length()).map { a.getString(it) }
    } catch (e: Exception) {
      emptyList()
    }

  fun set(ctx: Context, consent: Boolean, memory: Boolean, pausedUntil: Long, excludedJson: String) {
    p(ctx).edit()
      .putBoolean(K_CONSENT, consent)
      .putBoolean(K_MEMORY, memory && consent)
      .putLong(K_PAUSED, pausedUntil)
      .putString(K_EXCLUDED, excludedJson)
      .apply()
    // Switching memory off, or withdrawing consent, drops what was waiting to be saved.
    if (!consent || !memory) ScreenStore.clear(ctx)
    ScreenBridge.reader?.configChanged()
    ScreenIndicator.update(ctx)
  }

  fun pause(ctx: Context, until: Long) {
    p(ctx).edit().putLong(K_PAUSED, until).apply()
    ScreenBridge.reader?.configChanged()
    ScreenIndicator.update(ctx)
  }
}

/**
 * Screen text waiting to go into the encrypted memory database: an app-private file that JS
 * drains (like NotificationCapture). Only written while screen memory is on.
 */
object ScreenStore {
  private const val MAX_FILE_BYTES = 4_000_000L

  private fun file(ctx: Context) = File(ctx.filesDir, "data/screen.jsonl").apply { parentFile?.mkdirs() }

  @Synchronized
  fun append(ctx: Context, at: Long, pkg: String, app: String?, text: String) {
    val f = file(ctx)
    // The app has not been opened for a long time: stop growing rather than fill the disk.
    if (f.length() > MAX_FILE_BYTES) return
    val o = JSONObject().put("at", at).put("pkg", pkg).put("app", app).put("text", text)
    f.appendText(o.toString() + "\n")
  }

  @Synchronized
  fun drain(ctx: Context): List<String> {
    val f = file(ctx)
    if (!f.exists()) return emptyList()
    val lines = f.readLines().filter { it.isNotBlank() }
    f.delete()
    return lines
  }

  @Synchronized
  fun clear(ctx: Context) {
    file(ctx).delete()
  }
}
