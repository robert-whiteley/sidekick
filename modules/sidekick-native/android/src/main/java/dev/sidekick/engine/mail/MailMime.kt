package dev.sidekick.engine.mail

import java.nio.charset.Charset
import java.util.Base64

/**
 * What a mail message holds, read from its raw bytes (RFC 5322 / 2045 / 2047), with no library:
 * the headers (unfolded, encoded words decoded), the plain text (a text/plain part, else the
 * text of an HTML part), and whether it carries attachments. Pure JVM; tested in MailMimeTest.
 */
object MailMime {
  data class Parsed(
    val from: String,
    val to: String,
    val subject: String,
    val date: String,
    val messageId: String,
    val text: String,
    val attachments: Int,
  )

  private val latin1: Charset = Charsets.ISO_8859_1

  /** Header block and body of [raw], split at the first blank line. */
  fun split(raw: ByteArray): Pair<String, ByteArray> {
    val s = String(raw, latin1)
    val m = Regex("\r?\n\r?\n").find(s) ?: return Pair(s, ByteArray(0))
    return Pair(s.substring(0, m.range.first), s.substring(m.range.last + 1).toByteArray(latin1))
  }

  /** The headers as lowercase name to value, folded lines joined, encoded words decoded. */
  fun headers(block: String): Map<String, String> {
    val out = LinkedHashMap<String, String>()
    var name: String? = null
    val sb = StringBuilder()
    fun flush() {
      val n = name ?: return
      if (!out.containsKey(n)) out[n] = sb.toString().trim()
    }
    for (line in block.split(Regex("\r?\n"))) {
      if ((line.startsWith(" ") || line.startsWith("\t")) && name != null) {
        sb.append(' ').append(line.trim())
      } else {
        flush()
        val i = line.indexOf(':')
        if (i <= 0) { name = null; sb.setLength(0); continue }
        name = line.substring(0, i).trim().lowercase()
        sb.setLength(0)
        sb.append(line.substring(i + 1).trim())
      }
    }
    flush()
    return out
  }

  /** "=?UTF-8?B?...?=" and "=?iso-8859-1?Q?...?=" words decoded; the rest as it is. */
  fun decodeWords(s: String): String {
    val re = Regex("=\\?([^?]+)\\?([bBqQ])\\?([^?]*)\\?=")
    var last = 0
    var prevEncoded = false
    val out = StringBuilder()
    for (m in re.findAll(s)) {
      val gap = s.substring(last, m.range.first)
      // Whitespace between two encoded words is not part of the text.
      if (!(prevEncoded && gap.isBlank())) out.append(gap)
      val cs = charset(m.groupValues[1])
      val data =
        try {
          if (m.groupValues[2].equals("b", true)) Base64.getMimeDecoder().decode(m.groupValues[3])
          else decodeQ(m.groupValues[3].replace('_', ' '))
        } catch (e: Exception) {
          m.value.toByteArray(latin1)
        }
      out.append(String(data, cs))
      last = m.range.last + 1
      prevEncoded = true
    }
    out.append(s.substring(last))
    return out.toString()
  }

  private fun decodeQ(s: String): ByteArray {
    val out = java.io.ByteArrayOutputStream()
    var i = 0
    while (i < s.length) {
      val c = s[i]
      if (c == '=' && i + 2 < s.length) {
        val hex = s.substring(i + 1, i + 3)
        val v = hex.toIntOrNull(16)
        if (v != null) { out.write(v); i += 3; continue }
      }
      out.write(c.code and 0xff)
      i++
    }
    return out.toByteArray()
  }

  fun charset(name: String?): Charset =
    try {
      Charset.forName((name ?: "utf-8").trim().trim('"'))
    } catch (e: Exception) {
      Charsets.UTF_8
    }

  private fun param(value: String, key: String): String? {
    val m = Regex("(?i)\\b${Regex.escape(key)}\\s*=\\s*(\"([^\"]*)\"|[^;\\s]+)").find(value) ?: return null
    return m.groupValues[2].ifEmpty { m.groupValues[1] }.trim('"')
  }

  private fun decodeBody(body: ByteArray, cte: String?, cs: Charset): String {
    val bytes =
      when (cte?.trim()?.lowercase()) {
        "base64" -> try { Base64.getMimeDecoder().decode(body) } catch (e: Exception) { body }
        "quoted-printable" -> decodeQp(body)
        else -> body
      }
    return String(bytes, cs)
  }

  fun decodeQp(body: ByteArray): ByteArray {
    val out = java.io.ByteArrayOutputStream()
    var i = 0
    while (i < body.size) {
      val b = body[i].toInt() and 0xff
      if (b == '='.code) {
        if (i + 1 < body.size && (body[i + 1] == '\n'.code.toByte())) { i += 2; continue }
        if (i + 2 < body.size && body[i + 1] == '\r'.code.toByte() && body[i + 2] == '\n'.code.toByte()) { i += 3; continue }
        if (i + 2 < body.size) {
          val v = String(body, i + 1, 2, latin1).toIntOrNull(16)
          if (v != null) { out.write(v); i += 3; continue }
        }
      }
      out.write(b)
      i++
    }
    return out.toByteArray()
  }

  /** The text of an HTML part: tags and scripts dropped, entities for the common characters. */
  fun htmlText(html: String): String {
    var t = html.replace(Regex("(?is)<(script|style|head)[^>]*>.*?</\\1>"), " ")
    t = t.replace(Regex("(?i)<br\\s*/?>|</p>|</div>|</tr>|</li>|</h[1-6]>"), "\n")
    t = t.replace(Regex("<[^>]+>"), "")
    t = t.replace("&nbsp;", " ").replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">")
      .replace("&quot;", "\"").replace("&#39;", "'").replace("&apos;", "'")
    return tidy(t)
  }

  fun tidy(t: String): String =
    t.replace("\r", "").lines().joinToString("\n") { it.trim() }.replace(Regex("\n{3,}"), "\n\n").trim()

  private class Found(var plain: String? = null, var html: String? = null, var attachments: Int = 0)

  private fun walk(headerBlock: String, body: ByteArray, found: Found, depth: Int) {
    val h = headers(headerBlock)
    val type = (h["content-type"] ?: "text/plain").lowercase()
    val disposition = (h["content-disposition"] ?: "").lowercase()
    if (type.startsWith("multipart/") && depth < 6) {
      val boundary = param(h["content-type"] ?: "", "boundary") ?: return
      val s = String(body, latin1)
      val marker = "--$boundary"
      var from = s.indexOf(marker)
      while (from >= 0) {
        val lineEnd = s.indexOf('\n', from)
        if (lineEnd < 0) break
        if (s.startsWith("--", from + marker.length)) break
        val next = s.indexOf("\n$marker", lineEnd)
        val part = if (next < 0) s.substring(lineEnd + 1) else s.substring(lineEnd + 1, next)
        val bytes = part.toByteArray(latin1)
        val (ph, pb) = split(bytes)
        walk(ph, pb, found, depth + 1)
        if (next < 0) break
        from = next + 1
      }
      return
    }
    if (disposition.startsWith("attachment") || (param(h["content-type"] ?: "", "name") != null && !type.startsWith("text/"))) {
      found.attachments++
      return
    }
    val cs = charset(param(h["content-type"] ?: "", "charset"))
    when {
      type.startsWith("text/plain") -> if (found.plain == null) found.plain = decodeBody(body, h["content-transfer-encoding"], cs)
      type.startsWith("text/html") -> if (found.html == null) found.html = decodeBody(body, h["content-transfer-encoding"], cs)
      !type.startsWith("text/") && disposition.isEmpty() && depth > 0 -> found.attachments++
    }
  }

  fun parse(raw: ByteArray): Parsed {
    val (block, body) = split(raw)
    val h = headers(block)
    val found = Found()
    walk(block, body, found, 0)
    val text = tidy(found.plain ?: found.html?.let { htmlText(it) } ?: "")
    return Parsed(
      from = decodeWords(h["from"] ?: ""),
      to = decodeWords(h["to"] ?: ""),
      subject = decodeWords(h["subject"] ?: ""),
      date = h["date"] ?: "",
      messageId = h["message-id"] ?: "",
      text = text,
      attachments = found.attachments,
    )
  }

  /** A header value that may not hold a line break (no header can be smuggled in). */
  fun headerValue(s: String): String = s.replace(Regex("[\r\n]+"), " ").trim()

  /** A header value in ASCII, encoded as one RFC 2047 word when it holds anything else. */
  fun encodeWord(s: String): String {
    val v = headerValue(s)
    if (v.all { it.code in 32..126 }) return v
    return "=?UTF-8?B?" + Base64.getEncoder().encodeToString(v.toByteArray(Charsets.UTF_8)) + "?="
  }
}
