package dev.sidekick.engine.mail

import java.io.InputStream
import java.io.OutputStream
import java.net.Socket
import java.util.Base64

/**
 * A small SMTP client (RFC 5321) for sending one message the user has just confirmed: over a
 * socket that is already encrypted (port 465), or upgraded with STARTTLS (port 587) through
 * [upgrade]. Signs in with AUTH PLAIN, never before the connection is encrypted. It reaches only
 * the socket it is given. Pure JVM; tested against a fake server in SmtpTest.
 */
class Smtp(private var socket: Socket, private val upgrade: ((Socket) -> Socket)? = null) : AutoCloseable {
  private var input: InputStream = socket.getInputStream().buffered()
  private var output: OutputStream = socket.getOutputStream().buffered()

  private fun line(): String {
    val sb = StringBuilder()
    while (true) {
      val b = input.read()
      if (b < 0) throw MailError("connect", "The server closed the connection")
      if (b == '\n'.code) break
      if (b != '\r'.code) sb.append(b.toChar())
      if (sb.length > 8192) throw MailError("protocol", "A line from the server was too long")
    }
    return sb.toString()
  }

  /** A reply: its code and all its lines (a line "250-x" continues, "250 x" ends it). */
  private fun reply(): Pair<Int, List<String>> {
    val lines = ArrayList<String>()
    while (true) {
      val l = line()
      lines.add(l)
      if (l.length < 4 || l[3] != '-') {
        val code = l.take(3).toIntOrNull() ?: throw MailError("protocol", "Unexpected reply")
        return Pair(code, lines)
      }
    }
  }

  private fun send(s: String) {
    output.write((s + "\r\n").toByteArray(Charsets.ISO_8859_1))
    output.flush()
  }

  private fun expect(code: Int, what: String): List<String> {
    val (c, lines) = reply()
    if (c != code) throw MailError(if (c == 535 || c == 534 || c == 530) "auth" else "refused", "$what: ${lines.last().drop(4)}")
    return lines
  }

  /** Sends [message] (a whole RFC 5322 message) from [from] to [to]. */
  fun deliver(user: String, pass: String, from: String, to: List<String>, message: ByteArray, startTls: Boolean) {
    expect(220, "Greeting")
    send("EHLO sidekick.invalid")
    var caps = expect(250, "EHLO")
    if (startTls) {
      val up = upgrade ?: throw MailError("protocol", "STARTTLS is not available")
      if (caps.none { it.uppercase().contains("STARTTLS") }) throw MailError("protocol", "The server does not offer STARTTLS")
      send("STARTTLS")
      expect(220, "STARTTLS")
      socket = up(socket)
      input = socket.getInputStream().buffered()
      output = socket.getOutputStream().buffered()
      send("EHLO sidekick.invalid")
      caps = expect(250, "EHLO")
    }
    val token = Base64.getEncoder().encodeToString("\u0000$user\u0000$pass".toByteArray(Charsets.UTF_8))
    send("AUTH PLAIN $token")
    expect(235, "Sign in")
    send("MAIL FROM:<${address(from)}>")
    expect(250, "Sender")
    for (r in to) {
      send("RCPT TO:<${address(r)}>")
      val (c, lines) = reply()
      if (c != 250 && c != 251) throw MailError("refused", "Recipient $r: ${lines.last().drop(4)}")
    }
    send("DATA")
    expect(354, "DATA")
    // Dot-stuffing: a line starting with a dot gets another.
    val text = String(message, Charsets.ISO_8859_1).replace(Regex("\r?\n"), "\r\n").replace(Regex("(?m)^\\."), "..")
    output.write(text.toByteArray(Charsets.ISO_8859_1))
    output.write("\r\n.\r\n".toByteArray())
    output.flush()
    expect(250, "Send")
    try { send("QUIT") } catch (e: Exception) { /* done */ }
  }

  /** A bare address: no name part, no angle brackets, nothing that could start another command. */
  fun address(a: String): String {
    val m = Regex("<([^<>\\s]+)>").find(a)
    val s = (m?.groupValues?.get(1) ?: a).trim()
    if (!Regex("^[^\\s<>\"@]+@[^\\s<>\"@]+$").matches(s)) throw MailError("refused", "\"$a\" is not an email address")
    return s
  }

  override fun close() {
    try { socket.close() } catch (e: Exception) { /* already closed */ }
  }
}
