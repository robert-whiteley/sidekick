package dev.sidekick.engine

import android.content.Context
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.install.model.UpdateAvailability

/**
 * "Is my app up to date?": asks Google Play, through the Play Store app on the phone (Play's
 * in-app update API), whether a newer version of Sidekick is there. Only when asked; nothing of
 * the user's goes with it (Play already knows which apps it installed). Never starts an update:
 * the answer says to update in Google Play. JS: src/engine/store-update.ts.
 */
object StoreUpdate {
  /** state: "newer" (versionCode: the newer build), "current", or "unknown" (why). */
  fun check(ctx: Context, done: (Map<String, Any?>) -> Unit) {
    try {
      AppUpdateManagerFactory.create(ctx.applicationContext).appUpdateInfo
        .addOnSuccessListener { info ->
          done(
            when (info.updateAvailability()) {
              UpdateAvailability.UPDATE_AVAILABLE,
              UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS ->
                mapOf("state" to "newer", "versionCode" to info.availableVersionCode())
              UpdateAvailability.UPDATE_NOT_AVAILABLE -> mapOf("state" to "current")
              else -> mapOf("state" to "unknown", "why" to "Google Play gave no answer")
            },
          )
        }
        .addOnFailureListener { done(mapOf("state" to "unknown", "why" to "Google Play did not answer")) }
    } catch (e: Exception) {
      done(mapOf("state" to "unknown", "why" to "Google Play is not on this phone"))
    }
  }
}
