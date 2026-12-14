package dev.sidekick.engine.mail

import java.io.InputStream
import java.io.OutputStream
import java.net.Socket

/** A mailbox could not be used: [kind] is "auth", "connect", "protocol" or "refused". */
class MailError(val kind: String, message: String) : Exception(message)

/**
 * A small IMAP client (RFC 3501) over an already connected, already encrypted socket: log in,
 * look at a folder without changing it (EXAMINE), search, fetch messages (BODY.PEEK, so nothing
 * is marked read), list folders and add a message to one (APPEND, for drafts). It reaches only
 * the socket it is given, which Mail.kt opens to the one host the user typed. Pure JVM; tested
 * against a fake server in ImapTest.
 */
class Imap(private val socket: Socket) : AutoCloseable {
  private val input: InputStream = socket.getInputStream().buffered()
  private val output: OutputStream = socket.getOutputStream().buffered()
  private var tag = 0

  /** One untagged response: its text (literals cut out) and the literals, in order. */
  class Response(val segments: List<String>, val literals: List<ByteArray>) {
    val text: String get() = segments.joinToString(" ")
  }

  /** What the server said to one command. */
  class Reply(val untagged: List<Response>, val status: String, val statusText: String)

  private fun readLine(): String {
    val sb = StringBuilder()
    while (true) {
      val b = input.read()
      if (b < 0) throw MailError("connect", "The server closed the connection")
      if (b == '\n'.code) break
      if (b != '\r'.code) sb.append(b.toChar())
      if (sb.length > MAX_LINE) throw MailError("protocol", "A line from the server was too long")
    }
    return sb.toString()
  }

  private fun readLiteral(n: Int): ByteArray {
    if (n > MAX_LITERAL) throw MailError("protocol", "A message part was too large")
    val buf = ByteArray(n)
    var got = 0
    while (got < n) {
      val r = input.read(buf, got, n - got)
      if (r < 0) throw MailError("connect", "The server closed the connection")
      got += r
    }
    return buf
  }

  /** The server's greeting; throws unless it is OK or PREAUTH. */
  fun greeting() {
    val line = readLine()
    if (!line.startsWith("* OK") && !line.startsWith("* PREAUTH"))
      throw MailError("protocol", "Unexpected greeting")
  }

  /** One response line, with every {n} literal read in and cut out of the text. */
  private fun readResponse(first: String): Response {
    val segs = ArrayList<String>()
    val lits = ArrayList<ByteArray>()
    var line = first
    while (true) {
      val m = Regex("\\{(\\d+)\\}$").find(line)
      if (m == null) { segs.add(line); break }
      segs.add(line.substring(0, m.range.first))
      lits.add(readLiteral(m.groupValues[1].toInt()))
      line = readLine()
    }
    return Response(segs, lits)
  }

  /**
   * Sends one command. [parts] alternate text and literal: a literal is sent after the server
   * says it is ready (a "+" line), so any bytes can be in a search or a message.
   */
  fun command(vararg parts: Any): Reply {
    val t = "A${++tag}"
    val line = StringBuilder(t).append(' ')
    for ((i, p) in parts.withIndex()) {
      when (p) {
        is String -> line.append(p)
        is ByteArray -> {
          line.append('{').append(p.size).append("}\r\n")
          output.write(line.toString().toByteArray(Charsets.ISO_8859_1))
          output.flush()
          line.setLength(0)
          // The server says "+" when it is ready for the bytes (or refuses the command).
          val go = readLine()
          if (!go.startsWith("+")) {
            throw MailError("refused", go.substringAfter(' ').ifBlank { "The server refused the command" })
          }
          output.write(p)
        }
        else -> throw IllegalArgumentException("part $i")
      }
    }
    line.append("\r\n")
    output.write(line.toString().toByteArray(Charsets.ISO_8859_1))
    output.flush()
    val untagged = ArrayList<Response>()
    while (true) {
      val l = readLine()
      if (l.startsWith("$t ")) {
        val rest = l.substring(t.length + 1)
        val status = rest.substringBefore(' ').uppercase()
        return Reply(untagged, status, rest.substringAfter(' ', ""))
      }
      if (l.startsWith("* ")) untagged.add(readResponse(l.substring(2)))
      // Continuation lines and anything else are ignored.
    }
  }

  private fun ok(r: Reply, what: String): Reply {
    if (r.status != "OK") throw MailError("refused", "$what: ${r.statusText}")
    return r
  }

  /** A quoted string, or a literal when it holds anything a quoted string cannot. */
  fun arg(s: String): Any {
    val plain = s.all { it.code in 32..126 }
    return if (plain) "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\"" else s.toByteArray(Charsets.UTF_8)
  }

  fun login(user: String, pass: String) {
    val r = command("LOGIN ", arg(user), " ", arg(pass))
    if (r.status == "NO" || r.status == "BAD") throw MailError("auth", "The server did not accept the user name and password")
  }

  /** Folder names with their special-use flags. */
  fun folders(): List<Pair<String, Set<String>>> {
    val r = ok(command("LIST \"\" \"*\""), "LIST")
    return r.untagged.mapNotNull { u ->
      val m = Regex("^LIST \\(([^)]*)\\) (?:\"(.)\"|NIL) (.*)$").find(u.text) ?: return@mapNotNull null
      val flags = m.groupValues[1].split(' ').filter { it.isNotBlank() }.map { it.lowercase() }.toSet()
      val name = m.groupValues[3].trim().removeSurrounding("\"")
      Pair(name, flags)
    }
  }

  /** Opens [folder] for reading only: nothing in it can be changed. Returns how many messages it holds. */
  fun examine(folder: String): Int {
    val r = ok(command("EXAMINE ", arg(folder)), "EXAMINE")
    return r.untagged.firstNotNullOfOrNull { Regex("^(\\d+) EXISTS").find(it.text)?.groupValues?.get(1)?.toInt() } ?: 0
  }

  /** UIDs matching [criteria] (already IMAP syntax; use [arg] for text), oldest first. */
  fun search(vararg criteria: Any): List<Long> {
    val parts = ArrayList<Any>()
    parts.add("UID SEARCH CHARSET UTF-8 ")
    for ((i, c) in criteria.withIndex()) {
      if (i > 0) parts.add(" ")
      parts.add(c)
    }
    val r = ok(command(*parts.toTypedArray()), "SEARCH")
    return r.untagged
      .filter { it.text.startsWith("SEARCH") }
      .flatMap { it.text.removePrefix("SEARCH").trim().split(' ') }
      .mapNotNull { it.toLongOrNull() }
      .sorted()
  }

  class Fetched(val uid: Long, val flags: Set<String>, val raw: ByteArray)

  /** The first [maxBytes] of each message in [uids], without marking it read. */
  fun loadMessages(uids: List<Long>, maxBytes: Int): List<Fetched> {
    if (uids.isEmpty()) return emptyList()
    val r = ok(command("UID FETCH ${uids.joinToString(",")} (UID FLAGS BODY.PEEK[]<0.$maxBytes>)"), "FETCH")
    return r.untagged.mapNotNull { u ->
      if (u.literals.isEmpty()) return@mapNotNull null
      val uid = Regex("UID (\\d+)").find(u.text)?.groupValues?.get(1)?.toLong() ?: return@mapNotNull null
      val flags = Regex("FLAGS \\(([^)]*)\\)").find(u.text)?.groupValues?.get(1)?.split(' ')?.filter { it.isNotBlank() }?.map { it.lowercase() }?.toSet() ?: emptySet()
      Fetched(uid, flags, u.literals[0])
    }
  }

  /** Adds [message] to [folder] flagged as a draft; the server's answer must be OK. */
  fun appendDraft(folder: String, message: ByteArray) {
    ok(command("APPEND ", arg(folder), " (\\Draft) ", message), "APPEND")
  }

  fun logout() {
    try { command("LOGOUT") } catch (e: Exception) { /* closing anyway */ }
  }

  override fun close() {
    try { socket.close() } catch (e: Exception) { /* already closed */ }
  }

  companion object {
    const val MAX_LINE = 64 * 1024
    const val MAX_LITERAL = 4 * 1024 * 1024
  }
}
