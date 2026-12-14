package dev.sidekick.engine.mail

import java.io.ByteArrayOutputStream
import java.net.ServerSocket
import java.net.Socket

/** One message in the fake mailbox. */
class FakeMsg(val uid: Long, val raw: String, val seen: Boolean = false)

/**
 * A tiny IMAP server on localhost (no TLS: the client under test takes any socket) that keeps
 * what the commands changed in [appended] and [commands], for the tests to look at.
 */
class FakeImap(private val msgs: List<FakeMsg>, private val user: String = "me", private val pass: String = "pw") : AutoCloseable {
  private val server = ServerSocket(0)
  val port: Int get() = server.localPort
  val commands = ArrayList<String>()
  val appended = ArrayList<String>()
  private val thread = Thread { serve() }.also { it.isDaemon = true; it.start() }

  private fun serve() {
    try {
      while (true) handle(server.accept())
    } catch (e: Exception) { /* closed */ }
  }

  private fun readLine(i: java.io.InputStream): String? {
    val sb = StringBuilder()
    while (true) {
      val b = i.read()
      if (b < 0) return null
      if (b == '\n'.code) break
      if (b != '\r'.code) sb.append(b.toChar())
    }
    return sb.toString()
  }

  private fun handle(s: Socket) {
    val i = s.getInputStream().buffered()
    val o = s.getOutputStream()
    fun w(t: String) { o.write((t + "\r\n").toByteArray(Charsets.ISO_8859_1)); o.flush() }
    w("* OK fake imap ready")
    while (true) {
      var line = readLine(i) ?: return
      val tag = line.substringBefore(' ')
      var cmd = line.substringAfter(' ')
      // A literal at the end of the line: say "+", read the bytes, then the rest of the line.
      val lits = ArrayList<ByteArray>()
      while (true) {
        val m = Regex("\\{(\\d+)\\}$").find(cmd) ?: break
        w("+ go ahead")
        val n = m.groupValues[1].toInt()
        val buf = ByteArray(n)
        var got = 0
        while (got < n) { val r = i.read(buf, got, n - got); if (r < 0) return; got += r }
        lits.add(buf)
        cmd = cmd.substring(0, m.range.first) + "<literal>" + (readLine(i) ?: return)
      }
      synchronized(commands) { commands.add(cmd) }
      val up = cmd.uppercase()
      when {
        up.startsWith("LOGIN") ->
          if (cmd.contains("\"$user\"") && cmd.contains("\"$pass\"")) w("$tag OK logged in") else w("$tag NO [AUTHENTICATIONFAILED] bad login")
        up.startsWith("LIST") -> {
          w("* LIST (\\HasNoChildren) \"/\" \"INBOX\"")
          w("* LIST (\\HasNoChildren \\Drafts) \"/\" \"[Test]/Entw&APw-rfe\"")
          w("$tag OK done")
        }
        up.startsWith("EXAMINE") -> { w("* ${msgs.size} EXISTS"); w("$tag OK [READ-ONLY] opened") }
        up.startsWith("UID SEARCH") -> {
          var hits = msgs
          Regex("FROM \"([^\"]*)\"").find(cmd)?.let { m -> hits = hits.filter { it.raw.contains("From:", true) && it.raw.lowercase().contains(m.groupValues[1].lowercase()) } }
          if (up.contains("UNSEEN")) hits = hits.filter { !it.seen }
          w("* SEARCH ${hits.joinToString(" ") { it.uid.toString() }}")
          w("$tag OK searched")
        }
        up.startsWith("UID FETCH") -> {
          val want = cmd.substringAfter("FETCH ").substringBefore(' ').split(',').map { it.toLong() }
          val max = Regex("<0\\.(\\d+)>").find(cmd)?.groupValues?.get(1)?.toInt() ?: Int.MAX_VALUE
          for (m in msgs.filter { it.uid in want }) {
            val bytes = m.raw.toByteArray(Charsets.ISO_8859_1).let { if (it.size > max) it.copyOf(max) else it }
            o.write("* 1 FETCH (UID ${m.uid} FLAGS (${if (m.seen) "\\Seen" else ""}) BODY[]<0> {${bytes.size}}\r\n".toByteArray())
            o.write(bytes)
            o.write(")\r\n".toByteArray())
          }
          w("$tag OK fetched")
        }
        up.startsWith("APPEND") -> {
          appended.add(cmd + "\n" + String(lits.firstOrNull() ?: ByteArray(0), Charsets.ISO_8859_1))
          w("$tag OK appended")
        }
        up.startsWith("LOGOUT") -> { w("* BYE"); w("$tag OK bye"); s.close(); return }
        else -> w("$tag BAD unknown")
      }
    }
  }

  override fun close() { server.close() }
}

/** A tiny SMTP server that records the envelope and the message it was given. */
class FakeSmtp(private val rejectRcpt: String? = null) : AutoCloseable {
  private val server = ServerSocket(0)
  val port: Int get() = server.localPort
  var auth: String? = null
  var from: String? = null
  val rcpt = ArrayList<String>()
  var data: String? = null
  private val thread = Thread { try { handle(server.accept()) } catch (e: Exception) { } }.also { it.isDaemon = true; it.start() }

  private fun handle(s: Socket) {
    val i = s.getInputStream().buffered()
    val o = s.getOutputStream()
    fun w(t: String) { o.write((t + "\r\n").toByteArray()); o.flush() }
    fun line(): String? {
      val sb = StringBuilder()
      while (true) { val b = i.read(); if (b < 0) return null; if (b == '\n'.code) break; if (b != '\r'.code) sb.append(b.toChar()) }
      return sb.toString()
    }
    w("220 fake smtp")
    while (true) {
      val l = line() ?: return
      when {
        l.startsWith("EHLO") -> { w("250-fake"); w("250 AUTH PLAIN") }
        l.startsWith("AUTH PLAIN") -> { auth = l.substringAfter("AUTH PLAIN "); w("235 ok") }
        l.startsWith("MAIL FROM:") -> { from = l.substringAfter("FROM:"); w("250 ok") }
        l.startsWith("RCPT TO:") -> {
          val a = l.substringAfter("TO:")
          if (rejectRcpt != null && a.contains(rejectRcpt)) w("550 no such user") else { rcpt.add(a); w("250 ok") }
        }
        l == "DATA" -> {
          w("354 go")
          val out = ByteArrayOutputStream()
          while (true) { val d = line() ?: return; if (d == ".") break; out.write((d + "\n").toByteArray()) }
          data = out.toString(Charsets.ISO_8859_1.name())
          w("250 queued")
        }
        l == "QUIT" -> { w("221 bye"); s.close(); return }
        else -> w("500 what")
      }
    }
  }

  override fun close() { server.close() }
}

/** Plain sockets to the fake servers (the real app's are encrypted: Mail.kt). */
class PlainNet : Connector {
  val hosts = ArrayList<String>()
  override fun connect(host: String, port: Int, implicitTls: Boolean): Socket {
    hosts.add("$host:$port")
    return Socket("127.0.0.1", port).also { it.soTimeout = 5000 }
  }
  override fun upgrade(s: Socket, host: String, port: Int): Socket = s
}
