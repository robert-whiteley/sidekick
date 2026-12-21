package dev.sidekick.engine.integrations

import android.Manifest
import android.annotation.SuppressLint
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.ContactsContract
import android.telecom.TelecomManager
import android.telephony.TelephonyManager
import android.util.Log
import androidx.core.content.ContextCompat
import org.json.JSONObject

/**
 * A ringing phone call, for "answer or decline by voice" in hands-free mode (JS:
 * src/engine/call-voice.ts). What an assistant app may do without being the phone app:
 * - know that the phone rings (READ_PHONE_STATE) and, as the default assistant with call
 *   history allowed (READ_CALL_LOG, see Telephony.kt), from which number;
 * - answer the ringing call and end it (ANSWER_PHONE_CALLS, TelecomManager).
 * Nothing of the call itself is reachable: no audio, no screening, no recording (those need
 * the dialer or call-screening role, which Sidekick does not ask for). Emergency calls can't
 * be ended. Nothing about a call is stored; the name is looked up in the phone's contacts
 * only to say it.
 */
object Calls {
  private const val TAG = "SidekickCalls"
  /** The ringing broadcast comes twice (without and with the number): wait for the second. */
  private const val SETTLE_MS = 400L

  private val main = Handler(Looper.getMainLooper())
  private var receiver: BroadcastReceiver? = null
  @Volatile private var ringing = false
  private var number: String? = null
  private var emit: ((Map<String, Any?>) -> Unit)? = null
  private var pending: Runnable? = null

  private fun granted(ctx: Context, perm: String) =
    ContextCompat.checkSelfPermission(ctx, perm) == PackageManager.PERMISSION_GRANTED

  private fun declared(ctx: Context): Boolean =
    try {
      val info = ctx.packageManager.getPackageInfo(ctx.packageName, PackageManager.GET_PERMISSIONS)
      val req = info.requestedPermissions?.toSet() ?: emptySet()
      Manifest.permission.ANSWER_PHONE_CALLS in req && Manifest.permission.READ_PHONE_STATE in req
    } catch (_: Exception) {
      false
    }

  private fun allowed(ctx: Context) =
    Build.VERSION.SDK_INT >= 28 &&
      granted(ctx, Manifest.permission.ANSWER_PHONE_CALLS) &&
      granted(ctx, Manifest.permission.READ_PHONE_STATE)

  /** JSON {declared, allowed, ringing}: whether this build and the user allow it, and the state. */
  fun status(ctx: Context): String =
    JSONObject()
      .put("declared", declared(ctx) && Build.VERSION.SDK_INT >= 28)
      .put("allowed", allowed(ctx))
      .put("ringing", ringing)
      .toString()

  /** Starts or stops telling JS about ringing calls ([onCall]: {state, name, number}). */
  @Synchronized
  fun watch(ctx: Context, on: Boolean, onCall: ((Map<String, Any?>) -> Unit)?) {
    val app = ctx.applicationContext
    receiver?.let {
      runCatching { app.unregisterReceiver(it) }
      receiver = null
    }
    emit = onCall
    ringing = false
    if (!on || !allowed(app)) return
    val r =
      object : BroadcastReceiver() {
        override fun onReceive(c: Context, intent: Intent) = onState(c.applicationContext, intent)
      }
    try {
      // A system broadcast; "exported" so the phone process can deliver it.
      ContextCompat.registerReceiver(
        app,
        r,
        IntentFilter(TelephonyManager.ACTION_PHONE_STATE_CHANGED),
        ContextCompat.RECEIVER_EXPORTED,
      )
      receiver = r
    } catch (e: Exception) {
      Log.w(TAG, "could not watch the phone state", e)
    }
  }

  @Suppress("DEPRECATION") // EXTRA_INCOMING_NUMBER: still how a non-dialer app with call-log access gets it.
  private fun onState(ctx: Context, intent: Intent) {
    val state = intent.getStringExtra(TelephonyManager.EXTRA_STATE) ?: return
    if (state == TelephonyManager.EXTRA_STATE_RINGING) {
      intent.getStringExtra(TelephonyManager.EXTRA_INCOMING_NUMBER)?.takeIf { it.isNotBlank() }?.let { number = it }
      if (ringing) return
      ringing = true
      pending?.let { main.removeCallbacks(it) }
      val run = Runnable {
        if (!ringing) return@Runnable
        // The number only for the default assistant (Play's rule for call-log data).
        val n = if (Telephony.isAssistant(ctx)) number else null
        emit?.invoke(mapOf("state" to "ringing", "number" to n, "name" to n?.let { contactName(ctx, it) }))
      }
      pending = run
      main.postDelayed(run, SETTLE_MS)
    } else {
      val was = ringing
      ringing = false
      number = null
      pending?.let { main.removeCallbacks(it) }
      pending = null
      if (was) emit?.invoke(mapOf("state" to if (state == TelephonyManager.EXTRA_STATE_OFFHOOK) "answered" else "ended"))
    }
  }

  private fun contactName(ctx: Context, number: String): String? {
    if (!granted(ctx, Manifest.permission.READ_CONTACTS)) return null
    return try {
      val uri = Uri.withAppendedPath(ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(number))
      ctx.contentResolver.query(uri, arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME), null, null, null)?.use {
        if (it.moveToFirst()) it.getString(0) else null
      }
    } catch (_: Exception) {
      null
    }
  }

  fun isRinging(): Boolean = ringing

  /** When "answer calls by voice" last began saying a caller (JS calls [markVoiceHandling]). */
  @Volatile private var voiceAt = 0L

  /** JS is saying this call's caller itself: "Say who's calling" (CallAnnounce.kt) stays quiet. */
  fun markVoiceHandling() {
    voiceAt = System.currentTimeMillis()
  }

  fun voiceHandlingRecently(): Boolean = System.currentTimeMillis() - voiceAt < 30_000L

  /** Picks up the ringing call; false when nothing rings or it isn't allowed. */
  @SuppressLint("MissingPermission") // Checked in allowed().
  @Suppress("DEPRECATION") // The call for apps that are not the dialer.
  fun answer(ctx: Context): Boolean {
    if (!ringing || !allowed(ctx)) return false
    return try {
      (ctx.getSystemService(Context.TELECOM_SERVICE) as TelecomManager).acceptRingingCall()
      true
    } catch (e: Exception) {
      Log.w(TAG, "could not answer", e)
      false
    }
  }

  /** Rejects the ringing call (Android 9+); false when nothing rings or it isn't allowed. */
  @SuppressLint("MissingPermission")
  @Suppress("DEPRECATION")
  fun decline(ctx: Context): Boolean {
    if (!ringing || !allowed(ctx) || Build.VERSION.SDK_INT < 28) return false
    return try {
      (ctx.getSystemService(Context.TELECOM_SERVICE) as TelecomManager).endCall()
    } catch (e: Exception) {
      Log.w(TAG, "could not decline", e)
      false
    }
  }
}
