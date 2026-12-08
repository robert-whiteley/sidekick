package dev.sidekick.engine

import android.content.Context
import android.net.ConnectivityManager
import android.telephony.TelephonyManager

/**
 * Which country the phone's mobile network is in, for the language-pack suggestion
 * (src/engine/language-packs.ts). TelephonyManager.getNetworkCountryIso needs no permission and
 * reads only what the radio already knows (the operator it is registered with, which is the local
 * one while abroad); no location is asked for and nothing leaves the phone. Empty while the radio is
 * off (flight mode), has no signal, or the phone has no SIM (a Wi-Fi tablet): then null, and the
 * app falls back to the time zone.
 */
object TravelCountry {
  /** An ISO 3166-1 alpha-2 code, upper case, or null for anything else (the radio reports "" when unknown). */
  fun normalise(iso: String?): String? {
    val s = iso?.trim() ?: return null
    return if (s.length == 2 && s.all { it in 'a'..'z' || it in 'A'..'Z' }) s.uppercase() else null
  }

  /** The country of the network the phone is registered on now, or null. */
  fun network(ctx: Context): String? =
    runCatching {
        normalise(ctx.getSystemService(TelephonyManager::class.java)?.networkCountryIso)
      }
      .getOrNull()

  /** The country of the SIM card (the phone's usual one unless it was bought abroad), or null. */
  fun sim(ctx: Context): String? =
    runCatching { normalise(ctx.getSystemService(TelephonyManager::class.java)?.simCountryIso) }
      .getOrNull()

  /**
   * Whether the connection in use is unmetered (home or office Wi-Fi, not a hotspot that counts
   * data, not mobile data). The scheduled language-pack fetch runs only then.
   */
  fun unmetered(ctx: Context): Boolean =
    runCatching { ctx.getSystemService(ConnectivityManager::class.java)?.isActiveNetworkMetered == false }
      .getOrDefault(false)
}
