package dev.sidekick.engine.integrations

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import java.io.File

/** Its own provider class, so it never clashes with another library's FileProvider entry. */
class ShareProvider : FileProvider()

/**
 * Photos and files handed to other apps (src/integrations/share.ts). Only copies the app made in
 * its share folder (cache/share-out) can leave, through [ShareProvider]; each app gets a read
 * grant for exactly those files and nothing else. Nothing is sent from here: the other app opens
 * and the person finishes there. Who receives the files is chosen in that app, except an email's
 * address, which is filled in (EXTRA_EMAIL).
 */
object Share {
  const val DIR = "share-out"
  private const val GMAIL = "com.google.android.gm"

  private val PACKAGES = mapOf(
    "whatsapp" to listOf("com.whatsapp", "com.whatsapp.w4b"),
    "telegram" to listOf("org.telegram.messenger", "org.telegram.messenger.web"),
    "signal" to listOf("org.thoughtcrime.securesms"),
    "sms" to listOf("com.google.android.apps.messaging", "com.samsung.android.messaging", "com.android.mms"),
    // The Google app takes an image sent to it and offers Google Lens for it (src/integrations/lens.ts).
    "google" to listOf("com.google.android.googlequicksearchbox"),
  )

  /** A content address for a file in the share folder; null for any other file. */
  fun uriFor(ctx: Context, path: String): Uri? {
    return try {
      val clean = path.removePrefix("file://")
      val file = File(clean).canonicalFile
      val root = File(ctx.cacheDir, DIR).canonicalFile
      if (!file.isFile || !file.path.startsWith(root.path + File.separator)) return null
      FileProvider.getUriForFile(ctx, ctx.packageName + ".sidekick.share", file)
    } catch (e: Exception) {
      null
    }
  }

  /** One type for the lot: the same type, else its kind (image slash star), else any. */
  fun commonType(mimes: List<String>): String {
    val distinct = mimes.map { it.lowercase() }.distinct()
    if (distinct.size == 1) return distinct[0]
    val kinds = distinct.map { it.substringBefore('/') }.distinct()
    return if (kinds.size == 1) kinds[0] + "/*" else "*/*"
  }

  private fun build(uris: List<Uri>, mimes: List<String>): Intent {
    val i = Intent(if (uris.size == 1) Intent.ACTION_SEND else Intent.ACTION_SEND_MULTIPLE)
    i.type = commonType(mimes)
    if (uris.size == 1) i.putExtra(Intent.EXTRA_STREAM, uris[0])
    else i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, ArrayList(uris))
    val clip = ClipData.newRawUri("files", uris[0])
    for (u in uris.drop(1)) clip.addItem(ClipData.Item(u))
    i.clipData = clip
    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    return i
  }

  private fun start(ctx: Context, activity: Activity?, intent: Intent): Boolean =
    try {
      if (activity != null) activity.startActivity(intent)
      else ctx.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    } catch (e: ActivityNotFoundException) {
      false
    } catch (e: SecurityException) {
      false
    }

  private fun uris(ctx: Context, paths: List<String>): List<Uri>? {
    if (paths.isEmpty() || paths.size > 10) return null
    val out = paths.map { uriFor(ctx, it) ?: return null }
    return out
  }

  /**
   * Opens another app's share screen with the files. [app] is whatsapp, telegram, signal or sms
   * (that app only, or google for the Google app's Lens; false if it isn't installed), or "" for the phone's own share sheet.
   * [number] is passed to Messages as a hint only: the person confirms the recipient there.
   */
  fun shareFiles(
    ctx: Context, activity: Activity?, paths: List<String>, mimes: List<String>, app: String,
    text: String, number: String?,
  ): Boolean {
    val list = uris(ctx, paths) ?: return false
    if (mimes.size != paths.size) return false
    val i = build(list, mimes)
    if (text.isNotBlank()) i.putExtra(Intent.EXTRA_TEXT, text)
    if (app.isEmpty()) return start(ctx, activity, Intent.createChooser(i, null))
    if (app == "sms" && !number.isNullOrBlank()) i.putExtra("address", number)
    for (pkg in PACKAGES[app] ?: return false) {
      if (start(ctx, activity, Intent(i).setPackage(pkg))) return true
    }
    return false
  }

  /** The mail app with the address, subject, text and files filled in; the person taps Send. */
  fun emailFiles(
    ctx: Context, activity: Activity?, to: String, subject: String, body: String,
    paths: List<String>, mimes: List<String>,
  ): Boolean {
    val list = uris(ctx, paths) ?: return false
    if (mimes.size != paths.size) return false
    val i = build(list, mimes)
    i.putExtra(Intent.EXTRA_EMAIL, arrayOf(to))
    i.putExtra(Intent.EXTRA_SUBJECT, subject)
    i.putExtra(Intent.EXTRA_TEXT, body)
    if (start(ctx, activity, Intent(i).setPackage(GMAIL))) return true
    return start(ctx, activity, Intent.createChooser(i, null))
  }
}
