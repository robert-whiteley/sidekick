package dev.sidekick.engine.screen

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.AccessibilityServiceInfo
import android.app.KeyguardManager
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo

/**
 * The text of the screen, read on request. It is READ-ONLY: it never taps, types, gestures,
 * takes a screenshot or goes online (docs/decisions/0015-screen-text-service.md; the guard test
 * __tests__/screen-guard-test.ts fails the build if this package says otherwise), and it is not
 * flagged as an accessibility tool.
 *
 * Two ways in:
 *  - on demand: [readTopApp], called from the tile, the widget or a spoken ask;
 *  - screen memory, only with its own switch: when a window settles, its text goes to a file for
 *    the app to keep (few events, debounced, one snapshot per settle, nothing while the screen
 *    is off or locked or the phone is hot).
 */
class SidekickScreenService : AccessibilityService(), ScreenReader {
  private val main = Handler(Looper.getMainLooper())
  private var lastPkg: String? = null
  private var lastHash = 0
  private var lastAt = 0L
  private val settle = Runnable { snapshotForMemory() }

  override fun onServiceConnected() {
    super.onServiceConnected()
    ScreenBridge.reader = this
    configChanged()
    ScreenIndicator.update(this)
  }

  override fun configChanged() {
    val info = serviceInfo ?: return
    // Window changes always; content changes only while screen memory is on (they are frequent).
    info.eventTypes =
      AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED or
        (if (ScreenConfig.memory(this)) AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED else 0)
    info.notificationTimeout = EVENT_TIMEOUT_MS
    serviceInfo = info
    if (!ScreenConfig.memory(this)) main.removeCallbacks(settle)
  }

  override fun onAccessibilityEvent(event: AccessibilityEvent?) {
    if (event == null || !ScreenConfig.memory(this)) return
    // Debounce: every event restarts the wait; one snapshot once the screen has been still.
    main.removeCallbacks(settle)
    main.postDelayed(settle, SETTLE_MS)
  }

  override fun onInterrupt() {
    main.removeCallbacks(settle)
  }

  override fun onUnbind(intent: android.content.Intent?): Boolean {
    main.removeCallbacks(settle)
    if (ScreenBridge.reader === this) ScreenBridge.reader = null
    ScreenIndicator.update(this)
    return super.onUnbind(intent)
  }

  // --- On demand ---

  override fun readTopApp(): ScreenSnap {
    val km = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    if (km.isKeyguardLocked) return ScreenSnap(ScreenBridge.STATUS_LOCKED, null, null, "")
    val user = ScreenConfig.excluded(this)
    // The topmost app window that is not Sidekick's own: that is "my screen". If it is an
    // excluded app, nothing is read (and the app under it is not read in its place).
    val seen = StringBuilder()
    for (w in windows.orEmpty()) {
      // Which windows there are and whether each can be read: package names only, never text.
      seen.append("type=${w.type} root=${w.root != null} pkg=${w.root?.packageName}; ")
      if (w.type != AccessibilityWindowInfo.TYPE_APPLICATION) continue
      val root = w.root ?: continue
      val pkg = root.packageName?.toString()
      if (pkg == packageName) {
        recycle(root)
        continue
      }
      if (ScreenRules.excluded(pkg, user)) {
        recycle(root)
        return ScreenSnap(ScreenBridge.STATUS_EXCLUDED, pkg, null, "")
      }
      val text = textOf(root)
      recycle(root)
      return ScreenSnap(if (text.isBlank()) ScreenBridge.STATUS_EMPTY else ScreenBridge.STATUS_OK, pkg, label(pkg), text)
    }
    android.util.Log.i("SidekickScreen", "no readable app window: $seen")
    return ScreenSnap(ScreenBridge.STATUS_EMPTY, null, null, "")
  }

  // --- Screen memory ---

  private fun snapshotForMemory() {
    val now = System.currentTimeMillis()
    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
    val km = getSystemService(Context.KEYGUARD_SERVICE) as KeyguardManager
    if (Build.VERSION.SDK_INT >= 29 && pm.currentThermalStatus >= PowerManager.THERMAL_STATUS_SEVERE) return
    // Not more than one snapshot every few seconds, however busy the screen is.
    if (now - lastAt < MIN_GAP_MS) {
      main.postDelayed(settle, MIN_GAP_MS)
      return
    }
    val root = rootInActiveWindow ?: return
    val pkg = root.packageName?.toString()
    val ok =
      ScreenRules.mayRemember(
        ScreenConfig.memory(this),
        ScreenConfig.pausedUntil(this),
        now,
        pm.isInteractive,
        km.isKeyguardLocked,
        pkg,
        ScreenConfig.excluded(this),
      )
    if (!ok || pkg == null) {
      recycle(root)
      return
    }
    val text = textOf(root)
    recycle(root)
    if (text.isBlank() || ScreenRules.same(lastPkg, lastHash, pkg, text)) return
    lastPkg = pkg
    lastHash = text.hashCode()
    lastAt = now
    ScreenStore.append(this, now, pkg, label(pkg), text)
  }

  // --- The tree ---

  private fun textOf(root: AccessibilityNodeInfo): String {
    val out = StringBuilder()
    val counter = intArrayOf(0)
    walk(root, 0, out, arrayOfNulls(1), counter)
    return out.toString()
  }

  /** Lines in layout order: a node's text, else its label, else an empty field's hint. */
  private fun walk(node: AccessibilityNodeInfo?, depth: Int, out: StringBuilder, last: Array<String?>, counter: IntArray) {
    if (node == null || depth > ScreenRules.MAX_DEPTH || counter[0]++ > ScreenRules.MAX_NODES || out.length >= ScreenRules.MAX_CHARS) return
    if (ScreenRules.skipNode(node.isPassword, node.isVisibleToUser, false)) return
    val hint = if (Build.VERSION.SDK_INT >= 26) node.hintText else null
    val line = ScreenRules.line(node.text, node.contentDescription, hint)
    if (line != null && ScreenRules.append(out, last[0], line)) last[0] = line
    for (i in 0 until node.childCount) {
      val child = node.getChild(i)
      walk(child, depth + 1, out, last, counter)
      recycle(child)
    }
  }

  @Suppress("DEPRECATION")
  private fun recycle(n: AccessibilityNodeInfo?) {
    if (Build.VERSION.SDK_INT < 33) n?.recycle()
  }

  private fun label(pkg: String?): String? =
    try {
      pkg?.let { packageManager.getApplicationLabel(packageManager.getApplicationInfo(it, 0)).toString() }
    } catch (e: Exception) {
      null
    }

  companion object {
    private const val EVENT_TIMEOUT_MS = 800L
    private const val SETTLE_MS = 2500L
    private const val MIN_GAP_MS = 8000L
  }
}
