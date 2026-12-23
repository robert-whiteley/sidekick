package dev.sidekick.engine

import android.content.Context

/**
 * The side prompt read in natively right after the model loads at the app's start (EarlyLoad):
 * the request sorter's (decide-logic.ts sorterSystem, ~2,540 tokens, ~30 s on a Pixel 5). The JS
 * says which one (llm.ts) and it is kept here with a stamp of the install it came from, so a
 * prompt changed by an app update is never read at the next start in its old words: it would
 * hold the engine ~30 s for a prompt no question uses.
 *
 * Before, only the JS started the read, after its own load call came back: on a cold start that
 * was too late for a question asked at once (vc21: model loaded at +3 s, "[decide] … in 30675 ms"
 * for a question sorted at about +10 s, the whole read done for that question).
 *
 * Pure: the storage and the stamp are passed in; tested in StartPromptTest.
 */
object StartPrompt {
  const val PROMPT_KEY = "llm.startPrompt.v1"
  const val STAMP_KEY = "llm.startPrompt.stamp.v1"

  /** Where the prompt and its stamp are kept (the app's "sidekick" preferences). */
  interface Store {
    fun get(key: String): String?

    fun put(values: Map<String, String?>)
  }

  /** Keeps [system] to read at the next start; false when it was already kept for [stamp]. */
  fun save(store: Store, system: String, stamp: String): Boolean {
    if (store.get(PROMPT_KEY) == system && store.get(STAMP_KEY) == stamp) return false
    store.put(mapOf(PROMPT_KEY to system, STAMP_KEY to stamp))
    return true
  }

  /** The prompt to read at this start, or null: none kept, or kept by another install ([stamp]). */
  fun load(store: Store, stamp: String): String? {
    val system = store.get(PROMPT_KEY)?.takeIf { it.isNotEmpty() } ?: return null
    return if (store.get(STAMP_KEY) == stamp) system else null
  }

  /**
   * The prompt last kept, whichever install kept it: after an app update, the sorter prompt of
   * the version before. Its read-in state is still saved on the phone (KvPersist), so it loads in
   * a second or two and sorts requests until the new version's prompt has been read in (llm.ts
   * sorterStandIn); the JS keeps the new one here only once that is done.
   */
  fun before(store: Store): String? = store.get(PROMPT_KEY)?.takeIf { it.isNotEmpty() }

  /** This install: changes with every app update (versionCode and when it was installed). */
  @Suppress("DEPRECATION")
  fun stamp(ctx: Context): String {
    val info = ctx.packageManager.getPackageInfo(ctx.packageName, 0)
    val code = if (android.os.Build.VERSION.SDK_INT >= 28) info.longVersionCode else info.versionCode.toLong()
    return "$code/${info.lastUpdateTime}"
  }

  fun store(ctx: Context): Store {
    val prefs = ctx.getSharedPreferences("sidekick", Context.MODE_PRIVATE)
    return object : Store {
      override fun get(key: String): String? = prefs.getString(key, null)

      override fun put(values: Map<String, String?>) {
        prefs.edit().apply { values.forEach { (k, v) -> if (v == null) remove(k) else putString(k, v) } }.apply()
      }
    }
  }
}
