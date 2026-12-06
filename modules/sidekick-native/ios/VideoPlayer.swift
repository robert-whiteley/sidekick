import Foundation
import UIKit
import WebKit

/// Reads a video the user gave a link to (YouTube) in a player nobody sees, so its captions and
/// pictures can be read on the phone without downloading the video (src/video/player.ts). Like
/// VideoPlayer.kt on Android: PageRender's isolation, with the exceptions the owner approved for
/// video only (media allowed, a longer run), and the page only ever answers when asked.
///  - the app asks, the page never calls the app: no script message handler, no bridge. The app
///    runs one of a fixed list of steps (`steps`) from the script it injected and reads back what
///    the script has queued (`poll`). Only step names and numbers go to the page: no user data;
///  - only the video site's own hosts load (`allowedHosts`); every other address is blocked, and
///    the usual private ranges as well;
///  - nothing kept: a data store that lives in memory only, emptied and dropped with the view;
///    cookies from other sites are blocked;
///  - no camera, microphone, location, downloads or new windows; a fixed, generic browser name;
///  - muted by the script before anything plays, and paused for pictures; a time limit.
/// One video at a time.
@MainActor
final class VideoPlayer: NSObject, WKNavigationDelegate, WKUIDelegate {
  nonisolated static let steps: Set<String> = [
    "meta", "consent", "captions", "transcript", "frames", "audio", "stopAudio",
  ]
  static let allowedHosts = [
    "youtube.com", "youtu.be", "youtube-nocookie.com", "googlevideo.com", "ytimg.com",
    "ggpht.com", "gstatic.com", "google.com", "googleapis.com", "googleusercontent.com",
  ]
  private static var current: VideoPlayer?
  private static var busy = false
  private static var rules: WKContentRuleList?

  static func hostAllowed(_ host: String?) -> Bool {
    guard let h = host?.lowercased() else { return false }
    return allowedHosts.contains { h == $0 || h.hasSuffix("." + $0) }
  }

  /// True when the page loaded and the script is in; false when nothing could be shown.
  static func start(_ url: String, _ userAgent: String, _ script: String, _ timeoutMs: Int) async
    -> Bool
  {
    guard PublicUrl.ok(url), let target = URL(string: url), hostAllowed(target.host),
      script.count <= 60_000, !busy
    else { return false }
    busy = true
    let blocked = await blockRules()
    let player = VideoPlayer()
    current = player
    let seconds = Double(min(max(timeoutMs, 10_000), 1_800_000)) / 1000
    let ok = await player.run(target, userAgent, script, seconds, blocked)
    if !ok { player.teardown() }
    return ok
  }

  /// Whether [name] is one of the fixed steps and [argsJson] holds only numbers ("[1,2]", "3", "").
  nonisolated static func stepAllowed(_ name: String, _ argsJson: String) -> Bool {
    return steps.contains(name) && argsJson.count <= 4000
      && argsJson.range(of: "^[0-9eE.,\\[\\]\\s+-]*$", options: .regularExpression) != nil
  }

  /// Runs one step with numbers or a list of numbers as its argument.
  static func step(_ name: String, _ argsJson: String) {
    guard stepAllowed(name, argsJson), let view = current?.web else { return }
    view.evaluateJavaScript("window.__skv&&window.__skv.\(name)(\(argsJson))", completionHandler: nil)
  }

  /// What the script has queued since the last call, as a JSON list ("[]" when nothing).
  static func poll() async -> String {
    guard let p = current, let view = p.web, !p.finished else { return "[]" }
    return await withCheckedContinuation { c in
      view.evaluateJavaScript("(window.__skv?window.__skv.drain():'[]')") { value, _ in
        c.resume(returning: (value as? String) ?? "[]")
      }
    }
  }

  static func stop() {
    current?.teardown()
  }

  /// Only the video site's hosts load: everything is blocked, then its hosts let through, then the
  /// usual private ranges blocked again (one rule each: these rules have no "or").
  private static func blockRules() async -> WKContentRuleList? {
    if let rules { return rules }
    var list: [[String: Any]] = [
      ["trigger": ["url-filter": ".*"], "action": ["type": "block"]],
    ]
    for host in allowedHosts {
      let escaped = host.replacingOccurrences(of: ".", with: "\\.")
      list.append([
        "trigger": ["url-filter": "^https?://([^/:]*\\.)?\(escaped)[:/]"],
        "action": ["type": "ignore-previous-rules"],
      ])
    }
    list.append([
      "trigger": ["url-filter": ".*", "load-type": ["third-party"]],
      "action": ["type": "block-cookies"],
    ])
    let privateHosts = [
      "^https?://[^/]*@", "^https?://\\[", "^https?://localhost[:/]", "^https?://0\\.",
      "^https?://10\\.", "^https?://127\\.", "^https?://192\\.168\\.", "^https?://169\\.254\\.",
      "^https?://172\\.1[6-9]\\.", "^https?://172\\.2[0-9]\\.", "^https?://172\\.3[01]\\.",
      "^https?://[^/]*\\.local[:/]", "^https?://[^/]*\\.lan[:/]", "^https?://[^/]*\\.internal[:/]",
    ]
    for filter in privateHosts {
      list.append(["trigger": ["url-filter": filter], "action": ["type": "block"]])
    }
    guard let data = try? JSONSerialization.data(withJSONObject: list),
      let json = String(data: data, encoding: .utf8)
    else { return nil }
    let made: WKContentRuleList? = await withCheckedContinuation { c in
      WKContentRuleListStore.default().compileContentRuleList(
        forIdentifier: "sidekick-video-player", encodedContentRuleList: json
      ) { compiled, _ in
        c.resume(returning: compiled)
      }
    }
    rules = made
    return made
  }

  fileprivate var web: WKWebView?
  fileprivate var finished = false
  private var config: WKWebViewConfiguration?
  private var whenLoaded: ((Bool) -> Void)?

  private func run(
    _ url: URL, _ userAgent: String, _ script: String, _ seconds: Double,
    _ blocked: WKContentRuleList?
  ) async -> Bool {
    let config = WKWebViewConfiguration()
    self.config = config
    config.websiteDataStore = WKWebsiteDataStore.nonPersistent()
    config.defaultWebpagePreferences.allowsContentJavaScript = true
    config.preferences.javaScriptCanOpenWindowsAutomatically = false
    // The video plays without a tap (muted by the script, then paused for pictures).
    config.mediaTypesRequiringUserActionForPlayback = []
    config.allowsInlineMediaPlayback = true
    config.allowsAirPlayForMediaPlayback = false
    config.allowsPictureInPictureMediaPlayback = false
    if let blocked { config.userContentController.add(blocked) }
    config.userContentController.addUserScript(
      WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))

    let view = WKWebView(frame: CGRect(x: -4000, y: 0, width: 640, height: 360), configuration: config)
    view.customUserAgent = userAgent
    view.navigationDelegate = self
    view.uiDelegate = self
    view.isUserInteractionEnabled = false
    view.accessibilityElementsHidden = true
    view.alpha = 0
    view.allowsLinkPreview = false
    view.allowsBackForwardNavigationGestures = false
    let window = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .flatMap { $0.windows }
      .first { $0.isKeyWindow }
    window?.insertSubview(view, at: 0)
    web = view

    let ok: Bool = await withCheckedContinuation { c in
      whenLoaded = { c.resume(returning: $0) }
      view.load(
        URLRequest(url: url, cachePolicy: .reloadIgnoringLocalAndRemoteCacheData, timeoutInterval: 30))
      // The time limit for the whole read: the view is dropped then.
      Task { @MainActor [weak self] in
        try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
        self?.teardown()
      }
    }
    return ok
  }

  fileprivate func teardown() {
    if finished { return }
    finished = true
    whenLoaded?(false)
    whenLoaded = nil
    if let view = web {
      view.evaluateJavaScript(
        "(function(){try{document.querySelectorAll('video,audio').forEach(function(m){m.pause();m.removeAttribute('src');m.load()})}catch(e){}})()",
        completionHandler: nil)
      view.stopLoading()
      view.navigationDelegate = nil
      view.uiDelegate = nil
      view.removeFromSuperview()
    }
    config?.userContentController.removeAllUserScripts()
    config?.userContentController.removeAllContentRuleLists()
    let store = config?.websiteDataStore
    web = nil
    config = nil
    VideoPlayer.current = nil
    VideoPlayer.busy = false
    Task {
      await store?.removeData(
        ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: Date.distantPast)
    }
  }

  // Pages and frames: the video site's public addresses only; downloads are dropped.
  func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async
    -> WKNavigationActionPolicy
  {
    if navigationAction.shouldPerformDownload { return .cancel }
    let url = navigationAction.request.url?.absoluteString ?? ""
    if url == "about:blank" || url == "about:srcdoc" { return .allow }
    return PublicUrl.ok(url) && VideoPlayer.hostAllowed(navigationAction.request.url?.host)
      ? .allow : .cancel
  }

  func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse)
    async -> WKNavigationResponsePolicy
  {
    return navigationResponse.canShowMIMEType ? .allow : .cancel
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    whenLoaded?(true)
    whenLoaded = nil
  }

  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    teardown()
  }

  func webView(
    _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
    withError error: Error
  ) {
    teardown()
  }

  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    teardown()
  }

  // No new windows.
  func webView(
    _ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
    for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures
  ) -> WKWebView? {
    return nil
  }

  // The camera and the microphone are refused without asking.
  func webView(
    _ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
    initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
    decisionHandler: @escaping (WKPermissionDecision) -> Void
  ) {
    decisionHandler(.deny)
  }
}
