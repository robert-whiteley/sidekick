package dev.sidekick.engine.mail

import java.net.Socket
import java.text.SimpleDateFormat
import java.util.Base64
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

/** Whether [h] is a host name (or address) and nothing else: no scheme, path, port or spaces. */
fun validMailHost(h: String): Boolean =
  h.length in 3..253 && Regex("^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$").matches(h) && h.contains('.')

/** The mailbox the user typed in (Settings, Connections, Mail). */
data class MailAccount(
  val host: String,
  val port: Int,
  val user: String,
  val pass: String,
  val smtpHost: String,
  val smtpPort: Int,
  /** The address mail is sent from (the user name when it is an address). */
  val from: String,
)

data class MailQuery(
  val folder: String = "INBOX",
  val from: String? = null,
  val subject: String? = null,
  val text: String? = null,
  val sinceMs: Long? = null,
  val unseen: Boolean = false,
  val limit: Int = 8,
)

data class MailSummary(
  val uid: Long,
  val from: String,
  val subject: String,
  val date: String,
  val unseen: Boolean,
  val snippet: String,
  val attachments: Int,
)

data class MailMessage(val summary: MailSummary, val to: String, val body: String, val truncated: Boolean)

data class MailDraft(val to: List<String>, val subject: String, val body: String)

/** Opens an encrypted socket to [host]:[port] (and upgrades one for STARTTLS). */
interface Connector {
  /** [implicitTls]: encrypted from the first byte (993, 465); else a plain socket to upgrade. */
  fun connect(host: String, port: Int, implicitTls: Boolean): Socket

  /** The plain socket [s] made encrypted (STARTTLS). */
  fun upgrade(s: Socket, host: String, port: Int): Socket
}

/**
 * Mail operations on the user's own mailbox: look, search, read, save a draft, send. Each call
 * opens its own connection to the one host in [acct] and closes it; nothing is kept. Reading
 * never changes the mailbox (EXAMINE, BODY.PEEK). Pure JVM, tested in MailOpsTest.
 */
class MailOps(private val acct: MailAccount, private val net: Connector) {
  private fun <T> imap(use: (Imap) -> T): T {
    val c = Imap(net.connect(acct.host, acct.port, true))
    try {
      c.greeting()
      c.login(acct.user, acct.pass)
      return use(c)
    } finally {
      c.logout()
      c.close()
    }
  }

  /** Whether the user name and password are accepted (throws MailError when not). */
  fun check(): Int = imap { it.examine("INBOX") }

  private val imapDate =
    SimpleDateFormat("d-MMM-yyyy", Locale.ENGLISH).apply { timeZone = TimeZone.getTimeZone("UTC") }

  private fun summary(f: Imap.Fetched, snippetChars: Int): Pair<MailSummary, MailMime.Parsed> {
    val p = MailMime.parse(f.raw)
    val snip = p.text.replace(Regex("\\s+"), " ").take(snippetChars)
    return Pair(
      MailSummary(f.uid, p.from, p.subject, p.date, !f.flags.contains("\\seen"), snip, p.attachments),
      p,
    )
  }

  /** The newest messages matching [q], newest first. */
  fun search(q: MailQuery): List<MailSummary> = imap { c ->
    c.examine(q.folder)
    val crit = ArrayList<Any>()
    if (q.unseen) crit.add("UNSEEN")
    q.from?.takeIf { it.isNotBlank() }?.let { crit.add("FROM"); crit.add(c.arg(it)) }
    q.subject?.takeIf { it.isNotBlank() }?.let { crit.add("SUBJECT"); crit.add(c.arg(it)) }
    q.text?.takeIf { it.isNotBlank() }?.let { crit.add("TEXT"); crit.add(c.arg(it)) }
    q.sinceMs?.let { crit.add("SINCE " + imapDate.format(Date(it))) }
    if (crit.isEmpty()) crit.add("ALL")
    val uids = c.search(*crit.toTypedArray()).takeLast(q.limit.coerceIn(1, MAX_LIST)).reversed()
    c.loadMessages(uids, LIST_BYTES).map { summary(it, SNIPPET_CHARS).first }.sortedByDescending { it.uid }
  }

  /** One message with its text (cut at [BODY_CHARS]). */
  fun read(folder: String, uid: Long): MailMessage? = imap { c ->
    c.examine(folder)
    val f = c.loadMessages(listOf(uid), READ_BYTES).firstOrNull() ?: return@imap null
    val (s, p) = summary(f, SNIPPET_CHARS)
    MailMessage(s, p.to, p.text.take(BODY_CHARS), p.text.length > BODY_CHARS || f.raw.size >= READ_BYTES)
  }

  /** The RFC 5322 text of [d]: nothing in a header can start another header. */
  fun compose(d: MailDraft, now: Long = System.currentTimeMillis()): ByteArray {
    val date = SimpleDateFormat("EEE, dd MMM yyyy HH:mm:ss Z", Locale.ENGLISH).format(Date(now))
    val host = acct.from.substringAfter('@', "localhost").filter { it.isLetterOrDigit() || it == '.' || it == '-' }
    val head =
      listOf(
        "From: ${MailMime.headerValue(acct.from)}",
        "To: ${d.to.joinToString(", ") { MailMime.headerValue(it) }}",
        "Subject: ${MailMime.encodeWord(d.subject)}",
        "Date: $date",
        "Message-ID: <${UUID.randomUUID()}@$host>",
        "MIME-Version: 1.0",
        "Content-Type: text/plain; charset=UTF-8",
        "Content-Transfer-Encoding: base64",
      ).joinToString("\r\n")
    val body = Base64.getMimeEncoder(76, "\r\n".toByteArray()).encodeToString(d.body.toByteArray(Charsets.UTF_8))
    return "$head\r\n\r\n$body\r\n".toByteArray(Charsets.ISO_8859_1)
  }

  /** Puts [d] in the mailbox's Drafts folder (it is not sent); the folder it went to. */
  fun saveDraft(d: MailDraft): String = imap { c ->
    val all = c.folders()
    val folder =
      all.firstOrNull { it.second.contains("\\drafts") }?.first
        ?: all.firstOrNull { it.first.contains("draft", true) }?.first
        ?: "Drafts"
    c.appendDraft(folder, compose(d))
    folder
  }

  /** Sends [d] now. Only ever called after the user tapped Send on the card showing it. */
  fun send(d: MailDraft) {
    val implicit = acct.smtpPort == 465
    val s = net.connect(acct.smtpHost, acct.smtpPort, implicit)
    val smtp = Smtp(s) { plain -> net.upgrade(plain, acct.smtpHost, acct.smtpPort) }
    try {
      smtp.deliver(acct.user, acct.pass, acct.from, d.to, compose(d), !implicit)
    } finally {
      smtp.close()
    }
  }

  companion object {
    const val MAX_LIST = 20
    const val LIST_BYTES = 6000
    const val READ_BYTES = 60_000
    const val SNIPPET_CHARS = 280
    const val BODY_CHARS = 6000
  }
}
