package dev.sidekick.engine

import android.content.Context
import android.content.SharedPreferences
import android.util.Log
import java.io.File

/**
 * Which hardware each workload ran on, as plain log lines (`adb logcat -s SidekickHw`), so a
 * phone's timings can be read from its log without a bench screen. Numbers and labels only.
 */
object Hw {
  const val TAG = "SidekickHw"

  /** `[hw] llm backend=gpu init=4115ms`: [workload] first, then `key=value` pairs. */
  fun line(workload: String, vararg parts: Pair<String, Any?>): String =
    ("[hw] $workload " + parts.joinToString(" ") { (k, v) -> "$k=$v" }).trimEnd()

  fun log(workload: String, vararg parts: Pair<String, Any?>) {
    runCatching { Log.i(TAG, line(workload, *parts)) }
  }

  /** Tokens a second as the log prints it: one decimal, `-` when the runtime gave none. */
  fun rate(v: Double): String = if (v > 0) "%.1f".format(java.util.Locale.ROOT, v) else "-"
}

/**
 * Remembers that a hardware backend was being tried, so a native crash (not an exception: the
 * process dies) while trying it is known at the next start, and that backend is skipped on this
 * build of the app instead of crashing every launch. Pure over [Store] so it is unit-tested.
 */
class BackendGuard(private val store: Store, private val build: String) {
  interface Store {
    fun get(key: String): String?
    /** Must be on disk when it returns (a crash comes right after). */
    fun put(key: String, value: String?)
  }

  /** A backend that was being tried when the last run died: marked bad for [build]. Call at start. */
  fun settleCrash() {
    val trying = store.get(TRYING) ?: return
    store.put(TRYING, null)
    store.put(BAD + trying, build)
  }

  /** Whether [backend] crashed the app on this build. CPU never counts as bad. */
  fun isBad(backend: String): Boolean = backend != "cpu" && store.get(BAD + backend) == build

  fun starting(backend: String) {
    if (backend != "cpu") store.put(TRYING, backend)
  }

  fun finished() = store.put(TRYING, null)

  companion object {
    const val TRYING = "hw.trying"
    const val BAD = "hw.bad."

    fun forContext(ctx: Context): BackendGuard {
      val prefs = ctx.getSharedPreferences("sidekick-hw", Context.MODE_PRIVATE)
      val info = runCatching { ctx.packageManager.getPackageInfo(ctx.packageName, 0) }.getOrNull()
      val build = "${info?.lastUpdateTime ?: 0L}"
      return BackendGuard(PrefsStore(prefs), build)
    }
  }

  private class PrefsStore(private val p: SharedPreferences) : Store {
    override fun get(key: String): String? = p.getString(key, null)
    override fun put(key: String, value: String?) {
      p.edit().apply { if (value == null) remove(key) else putString(key, value) }.commit()
    }
  }
}

/**
 * What the phone offers for GPU work, read from the system's lists of libraries apps may load
 * (Android 12+ hides a vendor library such as OpenCL unless it is listed there and the app names
 * it in its manifest with uses-native-library). Logged once at the first model load.
 */
object GpuProbe {
  private val LIST_DIRS = listOf("/system/etc", "/vendor/etc", "/system_ext/etc", "/product/etc")
  private val LIB_DIRS = listOf("/vendor/lib64", "/system/lib64", "/vendor/lib64/egl", "/system/vendor/lib64")

  /** The OpenCL / Vulkan names in a `public.libraries*.txt` body (lines: `name [nopreload] [bitness:..]`). */
  fun gpuNames(text: String): List<String> =
    text.lineSequence()
      .map { it.trim().substringBefore(' ').substringBefore('\t') }
      .filter { it.isNotEmpty() && !it.startsWith("#") && (it.contains("OpenCL", true) || it.contains("vulkan", true)) }
      .distinct()
      .toList()

  fun report(): String {
    val listed = LIST_DIRS.flatMap { d ->
      File(d).listFiles { f -> f.name.startsWith("public.libraries") && f.name.endsWith(".txt") }?.toList().orEmpty()
    }.flatMap { f -> runCatching { gpuNames(f.readText()) }.getOrDefault(emptyList()) }.distinct()
    val present = LIB_DIRS.flatMap { d ->
      File(d).listFiles { f -> f.name.contains("OpenCL", true) && f.name.endsWith(".so") }?.map { "${File(d).name}/${it.name}" }.orEmpty()
    }.distinct()
    return Hw.line("gpu-libs", "public" to listed.joinToString(",").ifEmpty { "-" }, "files" to present.joinToString(",").ifEmpty { "-" })
  }

  @Volatile private var reported = false

  fun reportOnce() {
    if (reported) return
    reported = true
    runCatching { Log.i(Hw.TAG, report()) }
  }
}
