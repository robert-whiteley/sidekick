package dev.sidekick.engine.mail

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class MailOpsTest {
  private val a = FakeMsg(1, "From: Ann <ann@example.org>\r\nSubject: Lunch\r\nDate: Mon, 14 Dec 2026 09:00:00 +0000\r\n\r\nShall we meet at noon?\r\n", seen = true)
  private val b = FakeMsg(2, "From: Bob <bob@example.org>\r\nSubject: =?UTF-8?B?UmVjaG51bmc=?=\r\nDate: Tue, 15 Dec 2026 10:00:00 +0000\r\n\r\nYour invoice is attached.\r\n")

  private fun acct(imap: Int, smtp: Int = 0) = MailAccount("mail.example.org", imap, "me", "pw", "smtp.example.org", smtp, "me@example.org")

  @Test
  fun searchReturnsNewestFirstAndNeverMarksRead() {
    FakeImap(listOf(a, b)).use { srv ->
      val net = PlainNet()
      val got = MailOps(acct(srv.port), net).search(MailQuery())
      assertEquals(listOf(2L, 1L), got.map { it.uid })
      assertEquals("Rechnung", got[0].subject)
      assertTrue(got[0].unseen)
      assertFalse(got[1].unseen)
      assertEquals("Your invoice is attached.", got[0].snippet)
      // Only the host the user typed was dialled; the folder was opened read-only; nothing was marked read.
      assertEquals(listOf("mail.example.org:${srv.port}"), net.hosts)
      val cmds = srv.commands.joinToString("\n")
      assertTrue(cmds.contains("EXAMINE"))
      assertFalse(cmds.contains("SELECT"))
      assertTrue(cmds.contains("BODY.PEEK[]"))
      assertFalse(cmds.contains("STORE"))
    }
  }

  @Test
  fun searchByFromAndUnseen() {
    FakeImap(listOf(a, b)).use { srv ->
      val ops = MailOps(acct(srv.port), PlainNet())
      assertEquals(listOf(1L), ops.search(MailQuery(from = "ann")).map { it.uid })
      assertEquals(listOf(2L), ops.search(MailQuery(unseen = true)).map { it.uid })
      // Words outside ASCII go as a literal.
      ops.search(MailQuery(text = "Größe"))
      assertTrue(srv.commands.any { it.contains("TEXT <literal>") })
    }
  }

  @Test
  fun readOneMessage() {
    FakeImap(listOf(a, b)).use { srv ->
      val m = MailOps(acct(srv.port), PlainNet()).read("INBOX", 1)!!
      assertEquals("Shall we meet at noon?", m.body)
      assertEquals("Lunch", m.summary.subject)
      assertEquals(null, MailOps(acct(srv.port), PlainNet()).read("INBOX", 99))
    }
  }

  @Test
  fun wrongPasswordIsAnAuthError() {
    FakeImap(listOf(a), pass = "other").use { srv ->
      try {
        MailOps(acct(srv.port), PlainNet()).check()
        fail("should not log in")
      } catch (e: MailError) {
        assertEquals("auth", e.kind)
      }
    }
  }

  @Test
  fun draftGoesToTheDraftsFolderAndIsNotSent() {
    FakeImap(listOf(a)).use { srv ->
      val folder = MailOps(acct(srv.port), PlainNet()).saveDraft(MailDraft(listOf("ann@example.org"), "Grüße zum Mittag", "Noon is fine.\nSee you."))
      assertEquals("[Test]/Entw&APw-rfe", folder)
      val appended = srv.appended.single()
      assertTrue(appended.startsWith("APPEND \"[Test]/Entw&APw-rfe\""))
      assertTrue(appended.contains("(\\Draft)"))
      assertTrue(appended.contains("To: ann@example.org"))
      assertTrue(appended.contains("From: me@example.org"))
      assertTrue(appended.contains("Subject: =?UTF-8?B?"))
      val parsed = MailMime.parse(appended.substringAfter("\n").toByteArray(Charsets.ISO_8859_1))
      assertEquals("Noon is fine.\nSee you.", parsed.text)
    }
  }

  @Test
  fun sendOverStartTlsIsRefusedWhenTheServerDoesNotOfferIt() {
    FakeSmtp().use { smtp ->
      val net = PlainNet()
      // Port 465 is encrypted from the start; here the fake takes a plain socket, so the port is only a label.
      val ops = MailOps(acct(1, smtp.port).copy(smtpPort = smtp.port), net)
      // A non-465 port means STARTTLS, which the fake does not offer: refused, nothing sent.
      try {
        ops.send(MailDraft(listOf("ann@example.org"), "Hi", "Hello"))
        fail("starttls was not offered")
      } catch (e: MailError) {
        assertTrue(e.message!!.contains("STARTTLS"))
      }
      assertEquals(null, smtp.data)
    }
  }

  @Test
  fun smtpDeliveryAndRefusals() {
    FakeSmtp().use { srv ->
      val s = java.net.Socket("127.0.0.1", srv.port)
      Smtp(s).use { it.deliver("me", "pw", "me@example.org", listOf("a@example.org", "Bea <b@example.org>"), "Subject: x\r\n\r\n.dot line\r\nend\r\n".toByteArray(), false) }
      assertEquals("<me@example.org>", srv.from)
      assertEquals(listOf("<a@example.org>", "<b@example.org>"), srv.rcpt)
      assertTrue(srv.data!!.contains("..dot line"))
      val token = String(java.util.Base64.getDecoder().decode(srv.auth), Charsets.UTF_8)
      assertEquals("\u0000me\u0000pw", token)
    }
    FakeSmtp(rejectRcpt = "bad").use { srv ->
      val s = java.net.Socket("127.0.0.1", srv.port)
      try {
        Smtp(s).use { it.deliver("me", "pw", "me@example.org", listOf("bad@example.org"), "x".toByteArray(), false) }
        fail("recipient was refused")
      } catch (e: MailError) {
        assertEquals("refused", e.kind)
      }
    }
    FakeSmtp().use { srv ->
      val smtp = Smtp(java.net.Socket("127.0.0.1", srv.port))
      try {
        smtp.address("evil@example.org>\r\nRCPT TO:<x@y.z")
        fail("must not pass")
      } catch (e: MailError) {
        assertEquals("refused", e.kind)
      } finally {
        smtp.close()
      }
      assertEquals("ann@example.org", Smtp(java.net.Socket("127.0.0.1", srv.port)).use { it.address("Ann <ann@example.org>") })
    }
  }

  @Test
  fun hostNamesAreHostNamesOnly() {
    assertTrue(validMailHost("imap.example.org"))
    assertFalse(validMailHost("https://imap.example.org"))
    assertFalse(validMailHost("imap.example.org/x"))
    assertFalse(validMailHost("imap.example.org:993"))
    assertFalse(validMailHost("localhost"))
    assertFalse(validMailHost("a b.example.org"))
  }
}
