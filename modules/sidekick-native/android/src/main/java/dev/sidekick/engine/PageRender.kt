package dev.sidekick.engine

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.Message
import android.os.SystemClock
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.HttpAuthHandler
import android.webkit.JsPromptResult
import android.webkit.JsResult
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.SslErrorHandler
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import org.json.JSONObject
import org.json.JSONTokener
import java.io.ByteArrayInputStream
import java.net.InetAddress
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/**
 * Reads a web page that needs JavaScript: the page the user gave is loaded in a browser view
 * nobody sees, its scripts run, and its text is handed back. Used only after the plain request
 * gave next to no text (src/web/page.ts).
 *
 * What the view may do is cut to that one job:
 *  - nothing kept: cookies, page storage, cache, history and form data are wiped before and
 *    after, and the view is destroyed; cookies from other sites (third-party) are never accepted;
 *  - no way into the app or the phone: no file or content access, no bridge into the app's
 *    code, no location, camera or microphone, no downloads, no new windows, no dialogs;
 *  - public web addresses only (PublicUrl), also for everything the page loads and for the
 *    addresses its names resolve to; no other schemes (intent:, file:, tel:…);
 *  - a fixed, generic browser name instead of the phone's own (which names the model and build);
 *  - no pictures, video, sound or fonts are downloaded, at most MAX_REQUESTS requests, a time
 *    limit, and a cap on the text taken;
 *  - Google Safe Browsing lookups and usage metrics of the browser engine are off (manifest).
 * One page at a time.
 */
object PageRender {
  private const val SETTLE_MS = 1200L
  private const val POLL_MS = 700L
  private const val ENOUGH_TEXT = 400
  private const val MAX_REQUESTS = 250
  private const val MAX_HTML = 3_000_000
  private const val WIDTH = 1080
  private const val HEIGHT = 1920
  private val main = Handler(Looper.getMainLooper())
  private val HEAVY = Regex(
    "\\.(png|jpe?g|gif|webp|avif|svg|ico|bmp|mp4|webm|m4v|mov|mp3|m4a|ogg|wav|woff2?|ttf|otf|eot)$",
    RegexOption.IGNORE_CASE,
  )
  private var busy = false

  /** [done] gets url, title, html and text, or null when the page could not be shown. */
  fun render(
    context: Context,
    activity: Activity?,
    url: String,
    userAgent: String,
    timeoutMs: Int,
    maxChars: Int,
    done: (Map<String, Any>?) -> Unit,
  ) {
    if (!PublicUrl.ok(url)) {
      done(null)
      return
    }
    main.post {
      if (busy) {
        done(null)
        return@post
      }
      busy = true
      try {
        Session(
          context, activity, url, userAgent,
          timeoutMs.toLong().coerceIn(3000L, 30000L), maxChars.coerceIn(1000, 400000), done,
        ).start()
      } catch (e: Throwable) {
        // The phone's browser engine is missing, switched off or being updated.
        busy = false
        done(null)
      }
    }
  }

  private class Session(
    val context: Context,
    val activity: Activity?,
    val url: String,
    val userAgent: String,
    val timeoutMs: Long,
    val maxChars: Int,
    val done: (Map<String, Any>?) -> Unit,
  ) {
    private var web: WebView? = null
    private var finished = false
    private var loaded = false
    private var lastLength = -1
    private val requests = AtomicInteger(0)
    private val hosts = ConcurrentHashMap<String, Boolean>()
    private val deadline = SystemClock.elapsedRealtime() + timeoutMs

    private fun nothing() =
      WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))

    /** A public address whose name (when [resolve]) also resolves to public addresses only. */
    private fun allowed(u: String, resolve: Boolean): Boolean {
      if (!PublicUrl.ok(u)) return false
      if (!resolve) return true
      val host = Uri.parse(u).host ?: return false
      return hosts.getOrPut(host) {
        try {
          InetAddress.getAllByName(host).all { PublicUrl.publicAddress(it) }
        } catch (e: Exception) {
          // Unknown name: the load fails by itself.
          true
        }
      }
    }

    @Suppress("DEPRECATION")
    @SuppressLint("SetJavaScriptEnabled")
    fun start() {
      wipe()
      val cookies = CookieManager.getInstance()
      // The page's own cookies live only for this one load (wiped in finish).
      cookies.setAcceptCookie(true)
      val w = WebView(activity ?: context)
      web = w
      cookies.setAcceptThirdPartyCookies(w, false)
      val s = w.settings
      s.javaScriptEnabled = true
      s.domStorageEnabled = true
      s.databaseEnabled = false
      s.allowFileAccess = false
      s.allowContentAccess = false
      s.allowFileAccessFromFileURLs = false
      s.allowUniversalAccessFromFileURLs = false
      s.setGeolocationEnabled(false)
      s.blockNetworkImage = true
      s.loadsImagesAutomatically = false
      s.mediaPlaybackRequiresUserGesture = true
      s.javaScriptCanOpenWindowsAutomatically = false
      s.setSupportMultipleWindows(false)
      s.cacheMode = WebSettings.LOAD_NO_CACHE
      s.userAgentString = userAgent
      s.saveFormData = false
      s.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
      if (Build.VERSION.SDK_INT >= 26) s.safeBrowsingEnabled = false

      w.webViewClient = object : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean =
          !allowed(request?.url?.toString() ?: "", resolve = false)

        override fun shouldInterceptRequest(
          view: WebView?,
          request: WebResourceRequest?,
        ): WebResourceResponse? {
          val uri = request?.url ?: return nothing()
          val scheme = uri.scheme ?: ""
          if (scheme == "data" || scheme == "blob" || scheme == "about") return null
          if (requests.incrementAndGet() > MAX_REQUESTS) return nothing()
          if (!request.isForMainFrame && HEAVY.containsMatchIn(uri.path ?: "")) return nothing()
          return if (allowed(uri.toString(), resolve = true)) null else nothing()
        }

        override fun onPageFinished(view: WebView?, finishedUrl: String?) {
          if (loaded) return
          loaded = true
          main.postDelayed({ extract(false) }, SETTLE_MS)
        }

        override fun onReceivedSslError(view: WebView?, handler: SslErrorHandler?, error: SslError?) {
          handler?.cancel()
        }

        override fun onReceivedHttpAuthRequest(
          view: WebView?,
          handler: HttpAuthHandler?,
          host: String?,
          realm: String?,
        ) {
          handler?.cancel()
        }

        override fun onRenderProcessGone(view: WebView?, detail: RenderProcessGoneDetail?): Boolean {
          finish(null)
          return true
        }
      }
      w.webChromeClient = object : WebChromeClient() {
        override fun onPermissionRequest(request: PermissionRequest?) {
          request?.deny()
        }

        override fun onCreateWindow(
          view: WebView?,
          isDialog: Boolean,
          isUserGesture: Boolean,
          resultMsg: Message?,
        ): Boolean = false

        override fun onJsAlert(view: WebView?, url: String?, message: String?, result: JsResult?): Boolean {
          result?.cancel()
          return true
        }

        override fun onJsConfirm(view: WebView?, url: String?, message: String?, result: JsResult?): Boolean {
          result?.cancel()
          return true
        }

        override fun onJsPrompt(
          view: WebView?,
          url: String?,
          message: String?,
          defaultValue: String?,
          result: JsPromptResult?,
        ): Boolean {
          result?.cancel()
          return true
        }

        override fun onJsBeforeUnload(view: WebView?, url: String?, message: String?, result: JsResult?): Boolean {
          result?.confirm()
          return true
        }

        override fun onGeolocationPermissionsShowPrompt(
          origin: String?,
          callback: GeolocationPermissions.Callback?,
        ) {
          callback?.invoke(origin, false, false)
        }
      }
      // A download the page starts is dropped.
      w.setDownloadListener { _, _, _, _, _ -> }

      // Never seen, never touched, never read out; in the window so the page counts as shown
      // and its scripts run at full speed.
      w.isFocusable = false
      w.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
      w.alpha = 0f
      val root = activity?.window?.decorView as? ViewGroup
      if (root != null) {
        w.translationX = -20000f
        root.addView(w, 0, ViewGroup.LayoutParams(WIDTH, HEIGHT))
      } else {
        w.measure(
          View.MeasureSpec.makeMeasureSpec(WIDTH, View.MeasureSpec.EXACTLY),
          View.MeasureSpec.makeMeasureSpec(HEIGHT, View.MeasureSpec.EXACTLY),
        )
        w.layout(0, 0, WIDTH, HEIGHT)
      }
      main.postDelayed({ extract(true) }, timeoutMs)
      w.loadUrl(url)
    }

    /** Takes the page as it is now; done when its text has settled, or at the time limit. */
    private fun extract(last: Boolean) {
      val w = web ?: return
      if (finished) return
      val js = "(function(){try{var b=document.body;return JSON.stringify({u:location.href," +
        "t:document.title||'',h:document.documentElement.outerHTML.slice(0,$MAX_HTML)," +
        "x:(b?b.innerText:'').slice(0,$maxChars)})}catch(e){return ''}})()"
      w.evaluateJavascript(js) { raw ->
        if (!finished) {
          val page = parse(raw)
          val length = (page?.get("text") as? String)?.length ?: 0
          val settled = length >= ENOUGH_TEXT && length == lastLength
          lastLength = length
          if (last || settled || deadline - SystemClock.elapsedRealtime() < POLL_MS) finish(page)
          else main.postDelayed({ extract(false) }, POLL_MS)
        }
      }
    }

    private fun parse(raw: String?): Map<String, Any>? = try {
      val json = JSONTokener(raw ?: "").nextValue() as? String ?: ""
      if (json.isEmpty()) {
        null
      } else {
        val o = JSONObject(json)
        val at = o.optString("u")
        if (!PublicUrl.ok(at)) {
          null
        } else {
          mapOf(
            "url" to at,
            "title" to o.optString("t"),
            "html" to o.optString("h"),
            "text" to o.optString("x"),
          )
        }
      }
    } catch (e: Exception) {
      null
    }

    private fun wipe() {
      try {
        val cookies = CookieManager.getInstance()
        cookies.removeAllCookies(null)
        cookies.flush()
        WebStorage.getInstance().deleteAllData()
      } catch (e: Throwable) {
      }
    }

    private fun finish(page: Map<String, Any>?) {
      if (finished) return
      finished = true
      val w = web
      web = null
      try {
        if (w != null) {
          w.stopLoading()
          (w.parent as? ViewGroup)?.removeView(w)
          w.webChromeClient = null
          w.webViewClient = WebViewClient()
          w.clearHistory()
          w.clearFormData()
          w.clearCache(true)
          w.removeAllViews()
          w.destroy()
        }
      } catch (e: Throwable) {
      }
      wipe()
      busy = false
      done(page)
    }
  }
}
