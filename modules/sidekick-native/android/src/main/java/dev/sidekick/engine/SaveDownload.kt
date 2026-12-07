package dev.sidekick.engine

import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import java.io.File

/**
 * A file the app made, copied into the phone's Downloads folder with no picker (Android 10+: the
 * app may add files there without any permission). The folder picker cannot choose Downloads
 * itself ("Can't use this folder"), the place people look first. Returns the new file's content
 * address, or null before Android 10 or when the phone refuses (the caller then asks for a folder).
 */
object SaveDownload {
  fun save(context: Context, path: String, name: String, mime: String): String? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null
    val resolver = context.contentResolver
    val values =
      ContentValues().apply {
        put(MediaStore.MediaColumns.DISPLAY_NAME, name)
        put(MediaStore.MediaColumns.MIME_TYPE, mime)
        put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS)
        put(MediaStore.MediaColumns.IS_PENDING, 1)
      }
    val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return null
    return try {
      resolver.openOutputStream(uri)?.use { out -> File(path).inputStream().use { it.copyTo(out) } }
        ?: error("no stream")
      resolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
      uri.toString()
    } catch (e: Exception) {
      runCatching { resolver.delete(uri, null, null) }
      null
    }
  }
}
