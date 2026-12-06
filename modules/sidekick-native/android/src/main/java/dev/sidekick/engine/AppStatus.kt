package dev.sidekick.engine

import android.content.Context
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.os.Build
import android.os.Process
import android.os.SystemClock
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * What Sidekick itself uses, for "how much memory is Sidekick using": its memory now and the most
 * it has held since it started (the kernel's own counters for this process), the processor time
 * it has used, how long it has run, and which permissions it has. Read when asked and by the
 * light sampler (src/engine/app-status.ts); nothing leaves the phone.
 */
object AppStatus {
  /** VmRSS and VmHWM (the peak) of /proc/self/status, in bytes; -1 for one not found. Pure. */
  fun parseProcStatus(text: String): Pair<Long, Long> {
    fun kb(key: String): Long {
      val line = text.lineSequence().firstOrNull { it.startsWith("$key:") } ?: return -1
      val n = line.substringAfter(':').trim().substringBefore(' ').toLongOrNull() ?: return -1
      return n * 1024
    }
    return kb("VmRSS") to kb("VmHWM")
  }

  /** Requested permissions as JSON [{name, granted}]. */
  private fun permissions(ctx: Context): String {
    val out = JSONArray()
    try {
      val info: PackageInfo = ctx.packageManager.getPackageInfo(ctx.packageName, PackageManager.GET_PERMISSIONS)
      val names = info.requestedPermissions ?: return "[]"
      val flags = info.requestedPermissionsFlags
      for (i in names.indices) {
        val granted = flags != null && i < flags.size && (flags[i] and PackageInfo.REQUESTED_PERMISSION_GRANTED) != 0
        out.put(JSONObject().put("name", names[i]).put("granted", granted))
      }
    } catch (e: Exception) {
      // Not readable: no rows.
    }
    return out.toString()
  }

  /** The store or app that installed Sidekick ("com.android.vending" is Google Play), or "". */
  fun installer(ctx: Context): String =
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        ctx.packageManager.getInstallSourceInfo(ctx.packageName).installingPackageName ?: ""
      } else {
        @Suppress("DEPRECATION")
        ctx.packageManager.getInstallerPackageName(ctx.packageName) ?: ""
      }
    } catch (e: Exception) {
      ""
    }

  fun read(ctx: Context): Map<String, Any?> {
    val (rss, peak) = try {
      parseProcStatus(File("/proc/self/status").readText())
    } catch (e: Exception) {
      -1L to -1L
    }
    return mapOf(
      "rssBytes" to rss.toDouble(),
      "peakRssBytes" to peak.toDouble(),
      "cpuMs" to Process.getElapsedCpuTime().toDouble(),
      "upMs" to (SystemClock.elapsedRealtime() - Process.getStartElapsedRealtime()).toDouble(),
      "permissions" to permissions(ctx),
      "installer" to installer(ctx),
    )
  }
}
