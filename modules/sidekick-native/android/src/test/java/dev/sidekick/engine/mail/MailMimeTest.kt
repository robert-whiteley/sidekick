package dev.sidekick.engine.mail

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class MailMimeTest {
  private fun parse(s: String) = MailMime.parse(s.toByteArray(Charsets.ISO_8859_1))

  @Test
  fun plainMessageWithEncodedHeaders() {
    val p = parse(
      "From: =?UTF-8?B?SsO8cmdlbg==?= <j@example.org>\r\nTo: me@example.org\r\n" +
        "Subject: =?iso-8859-1?Q?Caf=E9_menu?=\r\n =?UTF-8?Q?=C3=BCber?=\r\nDate: Mon, 14 Dec 2026 09:00:00 +0000\r\n\r\nHello there\r\n",
    )
    assertEquals("Jürgen <j@example.org>", p.from)
    // Two encoded words side by side join with nothing between them (RFC 2047).
    assertEquals("Café menuüber", p.subject)
    assertEquals("Hello there", p.text)
  }

  @Test
  fun multipartPicksPlainTextAndCountsAttachments() {
    val p = parse(
      "Subject: x\r\nContent-Type: multipart/mixed; boundary=\"B1\"\r\n\r\n--B1\r\n" +
        "Content-Type: multipart/alternative; boundary=B2\r\n\r\n--B2\r\nContent-Type: text/plain; charset=utf-8\r\n" +
        "Content-Transfer-Encoding: quoted-printable\r\n\r\nPrice =E2=82=AC5 and a long=\r\n line\r\n--B2\r\n" +
        "Content-Type: text/html\r\n\r\n<p>Price</p>\r\n--B2--\r\n--B1\r\nContent-Type: application/pdf; name=a.pdf\r\n" +
        "Content-Disposition: attachment; filename=a.pdf\r\nContent-Transfer-Encoding: base64\r\n\r\nAAAA\r\n--B1--\r\n",
    )
    assertEquals("Price €5 and a long line", p.text)
    assertEquals(1, p.attachments)
  }

  @Test
  fun htmlOnlyBecomesText() {
    val p = parse("Content-Type: text/html; charset=utf-8\r\n\r\n<html><style>p{}</style><body><p>Hi&nbsp;you</p><p>Bye &amp; thanks</p></body></html>")
    assertEquals("Hi you\nBye & thanks", p.text)
  }

  @Test
  fun base64BodyInOtherCharset() {
    val body = java.util.Base64.getEncoder().encodeToString("Grüße".toByteArray(Charsets.ISO_8859_1))
    val p = parse("Content-Type: text/plain; charset=iso-8859-1\r\nContent-Transfer-Encoding: base64\r\n\r\n$body\r\n")
    assertEquals("Grüße", p.text)
  }

  @Test
  fun headersCannotBeSmuggled() {
    assertEquals("a Bcc: x@y.z", MailMime.headerValue("a\r\nBcc: x@y.z"))
    assertTrue(MailMime.encodeWord("Grüße").startsWith("=?UTF-8?B?"))
    assertEquals("plain", MailMime.encodeWord("plain"))
  }
}
