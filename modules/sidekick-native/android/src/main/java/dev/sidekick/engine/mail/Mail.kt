package dev.sidekick.engine.mail

import expo.modules.kotlin.Promise
import java.net.InetSocketAddress
import java.net.Socket
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLSocket
import javax.net.ssl.SSLSocketFactory
import org.json.JSONArray
import org.json.JSONObject

/**
 * The phone side of Mail (src/integrations/mail.ts): the user's own mailbox over IMAP and SMTP.
 * The only host this reaches is the one in the request, which JS reads from the secure store
 * where the user typed it (Settings, Connections, Mail); the host is never named in the code. The
 * connection is always encrypted and the server's certificate is checked against its name; the
 * password is used for the one call and not kept or logged.
 */
object Mail {
  private const val CONNECT_MS = 10_000
  private const val READ_MS = 25_000

  /** The one place a socket is opened: to the host the user typed, encrypted, certificate checked. */
  private val tls =
    object : Connector {
      override fun connect(host: String, port: Int, implicitTls: Boolean): Socket {
        val plain = Socket()
        plain.connect(InetSocketAddress(host, port), CONNECT_MS)
        plain.soTimeout = READ_MS
        return if (implicitTls) upgrade(plain, host, port) else plain
      }

      override fun upgrade(s: Socket, host: String, port: Int): Socket {
        val ssl = (SSLSocketFactory.getDefault() as SSLSocketFactory).createSocket(s, host, port, true) as SSLSocket
        ssl.soTimeout = READ_MS
        ssl.startHandshake()
        if (!HttpsURLConnection.getDefaultHostnameVerifier().verify(host, ssl.session)) {
          ssl.close()
          throw MailError("connect", "The server's certificate is not for $host")
        }
        return ssl
      }
    }

  private fun account(a: JSONObject): MailAccount {
    val host = a.optString("host")
    val smtp = a.optString("smtpHost").ifBlank { host }
    if (!validMailHost(host) || !validMailHost(smtp)) throw MailError("refused", "That is not a server name")
    val user = a.optString("user")
    return MailAccount(
      host,
      a.optInt("port", 993).coerceIn(1, 65535),
      user,
      a.optString("pass"),
      smtp,
      a.optInt("smtpPort", 465).coerceIn(1, 65535),
      a.optString("from").ifBlank { user },
    )
  }

  private fun summary(s: MailSummary) =
    JSONObject()
      .put("uid", s.uid)
      .put("from", s.from)
      .put("subject", s.subject)
      .put("date", s.date)
      .put("unseen", s.unseen)
      .put("snippet", s.snippet)
      .put("attachments", s.attachments)

  /** Runs one request and returns {ok, ...} as JSON text; errors become {ok:false, kind, error}. */
  fun run(request: String): String =
    try {
      val r = JSONObject(request)
      val ops = MailOps(account(r.getJSONObject("account")), tls)
      val out = JSONObject().put("ok", true)
      when (r.getString("op")) {
        "check" -> out.put("messages", ops.check())
        "search" -> {
          val q = r.optJSONObject("query") ?: JSONObject()
          val list =
            ops.search(
              MailQuery(
                folder = q.optString("folder").ifBlank { "INBOX" },
                from = q.optString("from").ifBlank { null },
                subject = q.optString("subject").ifBlank { null },
                text = q.optString("text").ifBlank { null },
                sinceMs = if (q.has("sinceMs")) q.optLong("sinceMs") else null,
                unseen = q.optBoolean("unseen", false),
                limit = q.optInt("limit", 8),
              )
            )
          out.put("messages", JSONArray(list.map { summary(it) }))
        }
        "read" -> {
          val m = ops.read(r.optString("folder").ifBlank { "INBOX" }, r.getLong("uid"))
          if (m == null) out.put("message", JSONObject.NULL)
          else out.put("message", summary(m.summary).put("to", m.to).put("body", m.body).put("truncated", m.truncated))
        }
        "draft", "send" -> {
          val d = r.getJSONObject("draft")
          val to = (0 until d.getJSONArray("to").length()).map { d.getJSONArray("to").getString(it) }
          val draft = MailDraft(to, d.optString("subject"), d.optString("body"))
          if (draft.to.isEmpty()) throw MailError("refused", "Who is it to?")
          if (r.getString("op") == "draft") out.put("folder", ops.saveDraft(draft))
          else ops.send(draft)
        }
        else -> throw MailError("refused", "Unknown request")
      }
      out.toString()
    } catch (e: MailError) {
      JSONObject().put("ok", false).put("kind", e.kind).put("error", e.message ?: "").toString()
    } catch (e: java.net.UnknownHostException) {
      JSONObject().put("ok", false).put("kind", "connect").put("error", "I could not find that server.").toString()
    } catch (e: java.io.IOException) {
      JSONObject().put("ok", false).put("kind", "connect").put("error", "The connection to the server failed.").toString()
    } catch (e: Exception) {
      JSONObject().put("ok", false).put("kind", "protocol").put("error", "The server answered in a way I do not understand").toString()
    }

  /** Off the main thread: the call waits on the network. */
  fun runAsync(request: String, promise: Promise) {
    Thread({ promise.resolve(run(request)) }, "sidekick-mail").start()
  }
}
