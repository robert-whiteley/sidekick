package dev.sidekick.engine.integrations

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import org.json.JSONArray

/**
 * Runs one of the user's own Tasker tasks by name (JS: src/integrations/automations.ts), the way
 * Tasker documents for other apps (its TaskerIntent class): a broadcast with action
 * net.dinglisch.android.tasker.ACTION_TASK to the installed Tasker package, extras task_name,
 * version_number "1.1" and params (the task's %par1). Tasker takes it only when the user turned
 * on Preferences → Misc → Allow External Access and Sidekick holds Tasker's own permission.
 */
object Tasker {
  private const val PACKAGE = "net.dinglisch.android.tasker"
  private const val PACKAGE_MARKET = "net.dinglisch.android.taskerm"
  private const val ACTION_TASK = "$PACKAGE.ACTION_TASK"
  private const val PERMISSION = "$PACKAGE.PERMISSION_RUN_TASKS"
  private val PREFS: Uri = Uri.parse("content://$PACKAGE/prefs")
  private val TASKS: Uri = Uri.parse("content://$PACKAGE/tasks")

  private fun installed(ctx: Context): String? =
    listOf(PACKAGE_MARKET, PACKAGE).firstOrNull { Intents.isInstalled(ctx, it) }

  /** Tasker's named tasks as a JSON array, or null when Tasker doesn't give its list. */
  fun tasks(ctx: Context): String? {
    if (installed(ctx) == null) return null
    return try {
      ctx.contentResolver.query(TASKS, null, null, null, null)?.use { c ->
        val col = c.getColumnIndex("name")
        if (col < 0) return null
        val out = JSONArray()
        while (c.moveToNext()) c.getString(col)?.let { if (it.isNotBlank()) out.put(it) }
        out.toString()
      }
    } catch (e: Exception) {
      null
    }
  }

  /** Tasker's own switches: is it enabled, and may other apps run tasks. Null when unreadable. */
  private fun pref(ctx: Context, column: String): Boolean? =
    try {
      ctx.contentResolver.query(PREFS, null, null, null, null)?.use { c ->
        val col = c.getColumnIndex(column)
        if (col < 0 || !c.moveToFirst()) null else c.getString(col)?.toBoolean()
      }
    } catch (e: Exception) {
      null
    }

  /** "ok", "not_installed", "disabled", "no_external", "no_permission" or "failed". */
  fun run(ctx: Context, name: String, input: String): String {
    val pkg = installed(ctx) ?: return "not_installed"
    if (ctx.checkSelfPermission(PERMISSION) != PackageManager.PERMISSION_GRANTED) return "no_permission"
    if (pref(ctx, "enabled") == false) return "disabled"
    if (pref(ctx, "ext_access") == false) return "no_external"
    return try {
      val i =
        Intent(ACTION_TASK)
          .setPackage(pkg)
          .setData(Uri.parse("id:${System.nanoTime()}"))
          .putExtra("version_number", "1.1")
          .putExtra("task_name", name)
      if (input.isNotBlank()) i.putStringArrayListExtra("params", arrayListOf(input))
      ctx.sendBroadcast(i)
      "ok"
    } catch (e: Exception) {
      "failed"
    }
  }
}
