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
import android.util.Log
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
import androidx.webkit.ProfileStore
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import android.webkit.WebView
import android.webkit.WebViewClient
import java.io.ByteArrayInputStream
import java.net.InetAddress
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/**
 * Reads a video the user gave a link to (YouTube) in a player nobody sees, so its captions and
 * pictures can be read on the phone without downloading the video (src/video/player.ts). Used
 * only when the user sends a video link; nothing is stored but what comes back as text and
 * pictures, which the app keeps like any other memory.
 *
 * It is PageRender's isolation, with the exceptions the owner approved for video only (media
 * allowed, a longer run), and one rule more: the page only ever answers when asked.
 *  - the app asks, the page never calls the app: there is no bridge object, no console or message
 *    hook. The app runs one of a fixed list of steps ([STEPS]) from the script it injected and
 *    reads back what the script has queued ([poll]). Nothing flows from the app to the page but
 *    those step names and their numbers: no user data, no cookies of the app's, no identifiers;
 *  - only the video site's own hosts load ([ALLOWED]): the player, its video and its pictures.
 *    Ad and tracking hosts, and everything else, get an empty answer. Public addresses only,
 *    also for what names resolve to;
 *  - nothing kept: cookies (first-party only, for the session so a consent page can be answered),
 *    page storage, cache and history are wiped before and after, and the view is destroyed;
 *    cookies from other sites are never accepted;
 *  - no way into the phone: no file or content access, no location, camera or microphone, no
 *    downloads, no new windows, no dialogs;
 *  - never audible: the script mutes every media element before it plays, and the app asks for
 *    pictures with the video paused;
 *  - a fixed, generic browser name; Safe Browsing and metrics off (manifest);
 *  - a time limit (the ingestion budget), then the view is destroyed.
 * One video at a time.
 */
object VideoPlayer {
  private const val PROFILE = "sidekick-video-player"
  private const val MAX_REQUESTS = 30000
  private const val MAX_SCRIPT = 60_000
  private const val MAX_ARGS = 4_000
  private const val WIDTH = 1280
  private const val HEIGHT = 720
  private val main = Handler(Looper.getMainLooper())

  /** The only hosts the player's page may load from (and their subdomains). */
  private val ALLOWED = listOf(
    "youtube.com", "youtu.be", "youtube-nocookie.com", "googlevideo.com", "ytimg.com",
    "ggpht.com", "gstatic.com", "google.com", "googleapis.com", "googleusercontent.com",
  )

  /** The steps the app may ask the page to run: names of functions the injected script defines. */
  val STEPS = setOf("meta", "consent", "captions", "transcript", "frames", "audio", "stopAudio")

  private var busy = false
  private var session: Session? = null

  fun hostAllowed(host: String?): Boolean {
    val h = host?.lowercase() ?: return false
    return ALLOWED.any { h == it || h.endsWith(".$it") }
  }

  /** [done] is true when the page loaded and the script is in; false when nothing could be shown. */
  fun start(
    context: Context,
    activity: Activity?,
    url: String,
    userAgent: String,
    script: String,
    timeoutMs: Int,
    done: (Boolean) -> Unit,
  ) {
    if (!PublicUrl.ok(url) || !hostAllowed(Uri.parse(url).host) || script.length > MAX_SCRIPT) {
      done(false)
      return
    }
    main.post {
      if (busy) {
        done(false)
        return@post
      }
      busy = true
      try {
        val s = Session(
          context, activity, url, userAgent, script,
          timeoutMs.toLong().coerceIn(10_000L, 1_800_000L), done,
        )
        session = s
        s.start()
      } catch (e: Throwable) {
        // The phone's browser engine is missing, switched off or being updated.
        session = null
        busy = false
        done(false)
      }
    }
  }

  /** Runs one step with numbers or a list of numbers as its argument ("[1,2]", "3", ""). */
  fun step(name: String, argsJson: String): Boolean {
    if (name !in STEPS || argsJson.length > MAX_ARGS) return false
    if (!Regex("^[0-9eE.,\\[\\]\\s+-]*$").matches(argsJson)) return false
    val s = session ?: return false
    main.post { s.run("window.__skv&&window.__skv.$name($argsJson)") }
    return true
  }

  /** What the script has queued since the last call, as a JSON list ("[]" when nothing). */
  fun poll(done: (String) -> Unit) {
    val s = session
    if (s == null) {
      done("[]")
      return
    }
    main.post { s.drain(done) }
  }

  fun stop() {
    main.post { session?.finish(false) }
  }

  private class Session(
    val context: Context,
    val activity: Activity?,
    val url: String,
    val userAgent: String,
    val script: String,
    val timeoutMs: Long,
    var done: ((Boolean) -> Unit)?,
  ) {
    private var web: WebView? = null
    private var finished = false
    private var started = false
    private val requests = AtomicInteger(0)
    private val hosts = ConcurrentHashMap<String, Boolean>()

    private fun nothing() =
      WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))

    private fun allowed(u: String, resolve: Boolean): Boolean {
      if (!PublicUrl.ok(u)) return false
      val host = Uri.parse(u).host ?: return false
      if (!hostAllowed(host)) return false
      if (!resolve) return true
      return hosts.getOrPut(host) {
        try {
          InetAddress.getAllByName(host).all { PublicUrl.publicAddress(it) }
        } catch (e: Exception) {
          true
        }
      }
    }

    fun run(js: String) {
      web?.evaluateJavascript(js, null)
    }

    fun drain(cb: (String) -> Unit) {
      val w = web
      if (w == null || finished) {
        cb("[]")
        return
      }
      w.evaluateJavascript("(window.__skv?window.__skv.drain():'[]')") { raw ->
        // The page's answer is a JSON string inside a JSON string.
        val text = try {
          org.json.JSONTokener(raw ?: "").nextValue() as? String ?: "[]"
        } catch (e: Exception) {
          "[]"
        }
        cb(text)
      }
    }

    private fun inject() {
      if (!started) web?.evaluateJavascript(script, null)
    }

    @Suppress("DEPRECATION")
    @SuppressLint("SetJavaScriptEnabled")
    fun start() {
      wipe()
      val w = WebView(activity ?: context)
      web = w
      // Its own browser profile when this phone's web view has them: own cookies and storage,
      // shared with no other web view, deleted after the read. Otherwise the app's one cookie jar
      // is used and wiped before and after (wipe).
      if (profiled()) {
        try {
          ProfileStore.getInstance().getOrCreateProfile(PROFILE)
          WebViewCompat.setProfile(w, PROFILE)
        } catch (e: Throwable) {
          Log.w("VideoPlayer", "profile not used")
        }
      }
      val cookies = cookieJar()
      // First-party cookies only, for this one session (a consent page is answered once).
      cookies.setAcceptCookie(true)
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
      // The video plays without a tap (muted by the script, then paused for pictures).
      s.mediaPlaybackRequiresUserGesture = false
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
          return if (allowed(uri.toString(), resolve = true)) null else nothing()
        }

        override fun onPageStarted(view: WebView?, u: String?, favicon: android.graphics.Bitmap?) {
          // Early, so the player is muted before it first plays.
          if (!finished) view?.evaluateJavascript(script, null)
        }

        override fun onPageFinished(view: WebView?, finishedUrl: String?) {
          if (finished || started) return
          view?.evaluateJavascript(script, null)
          started = true
          done?.invoke(true)
          done = null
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
          finish(false)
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

      // Never seen, never touched, never read out; in the window so the page counts as shown and
      // its player runs at full speed.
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
      val deadline = SystemClock.elapsedRealtime() + timeoutMs
      main.postDelayed({ if (SystemClock.elapsedRealtime() >= deadline - 50) finish(false) }, timeoutMs)
      w.loadUrl(url)
    }

    private fun profiled(): Boolean =
      try {
        WebViewFeature.isFeatureSupported(WebViewFeature.MULTI_PROFILE)
      } catch (e: Throwable) {
        false
      }

    /** The cookie jar this player uses: its own profile's when it has one, else the app's. */
    private fun cookieJar(): CookieManager =
      try {
        if (profiled()) ProfileStore.getInstance().getProfile(PROFILE)?.cookieManager
          ?: CookieManager.getInstance()
        else CookieManager.getInstance()
      } catch (e: Throwable) {
        CookieManager.getInstance()
      }

    private fun wipe() {
      try {
        if (profiled()) {
          // Its own profile only: never the cookies of any other web view. Deleted when no view
          // uses it; emptied first in case it cannot be deleted.
          val store = ProfileStore.getInstance()
          store.getProfile(PROFILE)?.let { p ->
            p.cookieManager.removeAllCookies(null)
            p.cookieManager.flush()
            p.webStorage.deleteAllData()
          }
          try {
            store.deleteProfile(PROFILE)
          } catch (e: Throwable) {
          }
        } else {
          val cookies = CookieManager.getInstance()
          cookies.removeAllCookies(null)
          cookies.flush()
          WebStorage.getInstance().deleteAllData()
        }
      } catch (e: Throwable) {
      }
    }

    fun finish(ok: Boolean) {
      if (finished) return
      finished = true
      val w = web
      web = null
      try {
        if (w != null) {
          w.stopLoading()
          w.evaluateJavascript("(function(){try{document.querySelectorAll('video,audio').forEach(function(m){m.pause();m.removeAttribute('src');m.load()})}catch(e){}})()", null)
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
      session = null
      busy = false
      done?.invoke(ok)
      done = null
    }
  }
}
