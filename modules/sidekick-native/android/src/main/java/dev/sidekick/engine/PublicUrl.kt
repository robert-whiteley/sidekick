package dev.sidekick.engine

import java.net.InetAddress

/**
 * Which web addresses the on-device page reader may load: ordinary public ones only. The same
 * rule as `readableUrl` in src/web/page-logic.ts (kept in step by PublicUrlTest and
 * __tests__/link-test.ts using the same list), so a page can't reach into the home or office
 * network however the address is written: a user name in front, one number, hex, octal, IPv6.
 */
object PublicUrl {
  private val AUTHORITY = Regex("^https?://([^/?#]*)", RegexOption.IGNORE_CASE)
  private val PORT = Regex(":\\d*$")
  private val NOT_A_NAME = Regex("[\\s\\[\\]%\\\\,;()]")
  private val INNER_NAME = Regex("\\.(local|internal|localhost|lan|home|corp|intranet)$")
  private val NUMBER = Regex("^(\\d+|0x[0-9a-f]+)$")
  private val OCTET = Regex("^(0|[1-9]\\d{0,2})$")

  fun ok(url: String): Boolean {
    val authority = AUTHORITY.find(url.trim())?.groupValues?.get(1) ?: return false
    if (authority.contains('@')) return false
    val host = PORT.replace(authority, "").lowercase().trimEnd('.')
    if (host.isEmpty() || NOT_A_NAME.containsMatchIn(host)) return false
    if (host == "localhost" || INNER_NAME.containsMatchIn(host)) return false
    val parts = host.split('.')
    if (parts.size < 2 || parts.any { it.isEmpty() }) return false
    // A host whose last part is a number is an IP address: only a plain public dotted quad.
    if (NUMBER.matches(parts.last())) {
      if (parts.size != 4 || !parts.all { OCTET.matches(it) }) return false
      val n = parts.map { it.toInt() }
      if (n.any { it > 255 }) return false
      return publicV4(n[0], n[1])
    }
    return true
  }

  fun publicV4(a: Int, b: Int): Boolean =
    !(a == 0 || a == 10 || a == 127 || a >= 224 ||
      (a == 192 && b == 168) || (a == 169 && b == 254) ||
      (a == 172 && b in 16..31) || (a == 100 && b in 64..127))

  /** An address a name resolved to: a public name must not point into the local network. */
  fun publicAddress(addr: InetAddress): Boolean {
    if (addr.isAnyLocalAddress || addr.isLoopbackAddress || addr.isLinkLocalAddress ||
      addr.isSiteLocalAddress || addr.isMulticastAddress
    ) return false
    val b = addr.address
    if (b.size == 4) return publicV4(b[0].toInt() and 0xff, b[1].toInt() and 0xff)
    // IPv6 unique local addresses (fc00::/7).
    return !(b.size == 16 && (b[0].toInt() and 0xfe) == 0xfc)
  }
}
