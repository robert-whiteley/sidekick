package dev.sidekick.engine

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat

/**
 * One long-press app icon shortcut: its link is `sidekick://?entry=<kind>` like the widget's
 * (see src/engine/entry-points.ts). Plain data, so the list is unit-tested (ShortcutsTest).
 */
data class AppShortcut(val id: String, val short: String, val long: String, val entry: String)

/**
 * The shortcuts in the order shown. Launchers show the first four or five: Ask, Mic, Camera and
 * Interpreter come first; Listen and Remember this follow where there is room. Ids are kept
 * once published: a shortcut the user dragged to the home screen is found again by its id.
 */
object AppShortcuts {
  /** No entry the app acts on: the link only brings the chat to the front, ready to type. */
  const val OPEN = "open"

  val all =
    listOf(
      AppShortcut("ask", "Ask", "Ask Sidekick", OPEN),
      AppShortcut("mic", "Mic", "Ask by voice", EntryLinks.LISTEN),
      AppShortcut("camera", "Camera", "Live camera", "camera"),
      AppShortcut("interpreter", "Interpreter", "Interpret a conversation", "interpret"),
      AppShortcut("listen", "Listen", "Listen in the background", "listenmode"),
      AppShortcut("remember", "Remember this", "Take a photo to remember", EntryLinks.CAPTURE),
    )

  fun link(s: AppShortcut): String = "sidekick://?entry=${s.entry}"

  /** The ones published when the launcher takes at most [max] (always at least one). */
  fun shown(max: Int): List<AppShortcut> = all.take(maxOf(1, max))
}

/**
 * Publishes the app icon's shortcuts (dynamic, set at start-up). "Ask Sidekick" is also a sharing
 * shortcut: Android shows it in the share sheet's direct-share row for text, pictures and files
 * (the share target in res/xml/sidekick_share_targets.xml, plugins/with-share-target.js), so a
 * fresh install is not only further down the app list (Pixel 5, 20 Dec). Chosen there, the share
 * comes to the main activity as an ordinary ACTION_SEND.
 */
object Shortcuts {
  /** The share target's category (the same string in plugins/with-share-target.js). */
  const val SHARE_CATEGORY = "dev.sidekick.engine.category.SHARE_TARGET"
  /** The shortcut that is also the share target. */
  const val SHARE_ID = "ask"

  private val icons =
    mapOf(
      "ask" to R.drawable.sidekick_sc_chat,
      "mic" to R.drawable.sidekick_sc_ask,
      "camera" to R.drawable.sidekick_sc_camera,
      "interpreter" to R.drawable.sidekick_sc_interpret,
      "listen" to R.drawable.sidekick_sc_listen,
      "remember" to R.drawable.sidekick_sc_remember,
    )

  fun publish(context: Context): Boolean {
    return try {
      val max = ShortcutManagerCompat.getMaxShortcutCountPerActivity(context)
      val list =
        AppShortcuts.shown(max).mapIndexed { rank, i ->
          ShortcutInfoCompat.Builder(context, i.id)
            .setShortLabel(i.short)
            .setLongLabel(i.long)
            .setRank(rank)
            .setIcon(IconCompat.createWithResource(context, icons.getValue(i.id)))
            .setIntent(
              Intent(Intent.ACTION_VIEW, Uri.parse(AppShortcuts.link(i)))
                .setPackage(context.packageName)
            )
            .apply {
              if (i.id == SHARE_ID) {
                setCategories(setOf(SHARE_CATEGORY))
                setLongLived(true)
              }
            }
            .build()
        }
      ShortcutManagerCompat.setDynamicShortcuts(context, list)
    } catch (e: Exception) {
      Log.w("SidekickShortcuts", "couldn't set shortcuts", e)
      false
    }
  }
}
