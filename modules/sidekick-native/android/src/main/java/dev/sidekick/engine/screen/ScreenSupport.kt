package dev.sidekick.engine.screen

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import dev.sidekick.engine.AssistSession
import dev.sidekick.engine.EntryLinks
import org.json.JSONObject

/**
 * The app's side of "Read the screen text": whether the service exists in this build, whether
 * the user has switched it on in Android, one on-demand read, and the hand-over to the Ask screen.
 */
object ScreenSupport {
  const val SERVICE_CLASS = "dev.sidekick.engine.screen.SidekickScreenService"

  /** The service is in this build's manifest (release builds leave it out until Play's declaration is filed). */
  fun declared(ctx: Context): Boolean =
    try {
      val info =
        if (Build.VERSION.SDK_INT >= 33) {
          ctx.packageManager.getPackageInfo(ctx.packageName, PackageManager.PackageInfoFlags.of(PackageManager.GET_SERVICES.toLong()))
        } else {
          @Suppress("DEPRECATION") ctx.packageManager.getPackageInfo(ctx.packageName, PackageManager.GET_SERVICES)
        }
      info.services?.any { it.name == SERVICE_CLASS } == true
    } catch (e: Exception) {
      false
    }

  /** The user switched it on in Android's Accessibility settings. */
  fun enabledInAndroid(ctx: Context): Boolean {
    val list = Settings.Secure.getString(ctx.contentResolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES) ?: return false
    return list.split(':').any {
      val c = ComponentName.unflattenFromString(it)
      c != null && c.packageName == ctx.packageName && c.className == SERVICE_CLASS
    }
  }

  /** The service is running and registered (it can be asked). */
  fun connected(): Boolean = ScreenBridge.reader != null

  /**
   * Android's Advanced Protection Mode (Android 16+) stops apps that are not accessibility tools
   * from holding this permission. Asked by name so older SDKs compile; false when unknown.
   */
  fun blockedByPhone(ctx: Context): Boolean =
    try {
      val m = ctx.getSystemService("advanced_protection")
      m != null && m.javaClass.getMethod("isAdvancedProtectionEnabled").invoke(m) == true
    } catch (e: Exception) {
      false
    }

  /** Opens Android's own Accessibility settings (an app cannot switch itself on). */
  fun openAndroidSettings(ctx: Context) {
    ctx.startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  /**
   * One on-demand read as the JSON the Ask screen's screen grab takes ({shot, text, at}), plus why
   * when there is no text. Nothing is read without the user's yes, while paused, or in an excluded app.
   */
  fun read(ctx: Context): JSONObject {
    val out = JSONObject().put("shot", JSONObject.NULL).put("at", System.currentTimeMillis())
    val reader = ScreenBridge.reader
    val snap =
      when {
        reader == null || !ScreenConfig.consent(ctx) -> ScreenSnap(ScreenBridge.STATUS_OFF, null, null, "")
        ScreenRules.paused(ScreenConfig.pausedUntil(ctx), System.currentTimeMillis()) ->
          ScreenSnap(ScreenBridge.STATUS_PAUSED, null, null, "")
        else -> reader.readTopApp()
      }
    // No text is logged: only whether it ran and why not (the emulator flow reads this).
    android.util.Log.i(
      "SidekickScreen",
      "read: status=${snap.status} pkg=${snap.pkg} chars=${snap.text.length} service=${reader != null} consent=${ScreenConfig.consent(ctx)}",
    )
    return out.put("text", snap.text).put("status", snap.status).put("pkg", snap.pkg ?: JSONObject.NULL)
  }

  /** The tile and the widget: read now, keep it for the Ask screen, and open it. */
  fun readAndOpen(ctx: Context) {
    val grab = read(ctx)
    if (grab.optString("status") == ScreenBridge.STATUS_OK) {
      ctx.getSharedPreferences("sidekick", Context.MODE_PRIVATE)
        .edit().putString(AssistSession.ASSIST_KEY, grab.toString()).apply()
    }
    ctx.startActivity(EntryLinks.intent(ctx, EntryLinks.SCREEN))
  }
}
