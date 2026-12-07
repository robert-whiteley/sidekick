package dev.sidekick.engine

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.InetAddress

/** The same addresses as "private addresses are refused" in __tests__/link-test.ts. */
class PublicUrlTest {
  @Test
  fun refusesPrivateAddressesHoweverWritten() {
    for (u in listOf(
      "http://localhost/",
      "http://router.local/",
      "http://printer.lan/",
      "http://10.1.2.3/", // privacy-allow: made-up private address
      "http://192.168.0.1:8123/", // privacy-allow
      "http://172.20.1.1/", // privacy-allow
      "http://169.254.169.254/latest/meta-data", // privacy-allow
      "http://100.100.1.1/", // privacy-allow
      "http://127.0.0.1/", // privacy-allow
      "http://user@10.0.0.1/", // privacy-allow
      "http://example.org@192.168.1.1/", // privacy-allow
      "http://2130706433/",
      "http://0x7f.0.0.1/",
      "http://0177.0.0.1/",
      "http://127.1/",
      "http://[::1]/",
      "http://[fd00::1]/",
      "http://0.0.0.0/",
      "ftp://example.org/",
      "file:///etc/hosts",
      "intent://scan/#Intent;scheme=zxing;end",
      "http://intranet/",
    )) assertFalse(u, PublicUrl.ok(u))
  }

  @Test
  fun readsPublicAddresses() {
    for (u in listOf(
      "https://en.wikipedia.org/wiki/Otter",
      "https://example.org:8443/a",
      "http://93.184.216.34/",
      "https://münchen.de/",
      "https://www.youtube.com/watch?v=abc",
    )) assertTrue(u, PublicUrl.ok(u))
  }

  @Test
  fun aPublicNameMustNotResolveIntoTheLocalNetwork() {
    val ip = { a: Int, b: Int, c: Int, d: Int ->
      InetAddress.getByAddress(byteArrayOf(a.toByte(), b.toByte(), c.toByte(), d.toByte()))
    }
    assertFalse(PublicUrl.publicAddress(ip(10, 0, 0, 5)))
    assertFalse(PublicUrl.publicAddress(ip(192, 168, 1, 1)))
    assertFalse(PublicUrl.publicAddress(ip(127, 0, 0, 1)))
    assertFalse(PublicUrl.publicAddress(ip(169, 254, 1, 1)))
    assertFalse(PublicUrl.publicAddress(ip(100, 64, 0, 1)))
    assertFalse(PublicUrl.publicAddress(InetAddress.getByName("fd00::1")))
    assertFalse(PublicUrl.publicAddress(InetAddress.getByName("::1")))
    assertTrue(PublicUrl.publicAddress(ip(93, 184, 216, 34)))
    assertTrue(PublicUrl.publicAddress(InetAddress.getByName("2606:2800:220:1:248:1893:25c8:1946")))
  }
}
