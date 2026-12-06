import Foundation
import UIKit
import WebKit

/// Reads a web page that needs JavaScript: the page the user gave is loaded in a browser view
/// nobody sees, its scripts run, and its text is handed back. Used only after the plain request
/// gave next to no text (src/web/page.ts). Like PageRender.kt on Android.
///
/// What the view may do is cut to that one job:
///  - nothing kept: a data store that lives in memory only (cookies, page storage, cache), and
///    it is emptied and dropped with the view; cookies from other sites are blocked;
///  - no way into the app or the phone: no bridge into the app's code, no camera, microphone or
///    location, no downloads, no new windows, no touch;
///  - public web addresses only for every page and frame it opens (PublicUrl), and the usual
///    private ranges blocked for everything else it loads; no other schemes;
///  - a fixed, generic browser name;
///  - no pictures, video, sound or fonts are downloaded, a time limit, a cap on the text taken.
/// One page at a time.
@MainActor
final class PageRender: NSObject, WKNavigationDelegate, WKUIDelegate {
  private static var busy = false
  private static var rules: WKContentRuleList?

  /// url, title, html and text of the page as shown, or nil when it could not be shown.
  static func render(_ url: String, _ userAgent: String, _ timeoutMs: Int, _ maxChars: Int) async
    -> [String: String]?
  {
    guard PublicUrl.ok(url), let target = URL(string: url), !busy else { return nil }
    busy = true
    let blocked = await blockRules()
    let session = PageRender(maxChars: min(max(maxChars, 1000), 400_000))
    let seconds = Double(min(max(timeoutMs, 3000), 30000)) / 1000
    let page = await session.run(target, userAgent, seconds, blocked)
    busy = false
    return page
  }

  /// What the view never loads: pictures, video, sound and fonts; cookies from other sites; and
  /// addresses on a home or office network (one rule each: these rules have no "or").
  private static func blockRules() async -> WKContentRuleList? {
    if let rules { return rules }
    var list: [[String: Any]] = [
      [
        "trigger": ["url-filter": ".*", "resource-type": ["image", "media", "font"]],
        "action": ["type": "block"],
      ],
      [
        "trigger": ["url-filter": ".*", "load-type": ["third-party"]],
        "action": ["type": "block-cookies"],
      ],
    ]
    let privateHosts = [
      "^https?://[^/]*@",
      "^https?://\\[",
      "^https?://localhost[:/]",
      "^https?://0\\.",
      "^https?://10\\.",
      "^https?://127\\.",
      "^https?://192\\.168\\.",
      "^https?://169\\.254\\.",
      "^https?://172\\.1[6-9]\\.",
      "^https?://172\\.2[0-9]\\.",
      "^https?://172\\.3[01]\\.",
      "^https?://100\\.6[4-9]\\.",
      "^https?://100\\.[7-9][0-9]\\.",
      "^https?://100\\.1[01][0-9]\\.",
      "^https?://100\\.12[0-7]\\.",
      "^https?://[^/]*\\.local[:/]",
      "^https?://[^/]*\\.lan[:/]",
      "^https?://[^/]*\\.home[:/]",
      "^https?://[^/]*\\.internal[:/]",
    ]
    for filter in privateHosts {
      list.append(["trigger": ["url-filter": filter], "action": ["type": "block"]])
    }
    guard let data = try? JSONSerialization.data(withJSONObject: list),
      let json = String(data: data, encoding: .utf8)
    else { return nil }
    let made: WKContentRuleList? = await withCheckedContinuation { c in
      WKContentRuleListStore.default().compileContentRuleList(
        forIdentifier: "sidekick-page-render", encodedContentRuleList: json
      ) { compiled, _ in
        c.resume(returning: compiled)
      }
    }
    rules = made
    return made
  }

  private let maxChars: Int
  private var web: WKWebView?
  private var finished = false
  private var loaded = false
  private var lastLength = -1
  private var deadline = Date()
  private var whenDone: (([String: String]?) -> Void)?

  private init(maxChars: Int) {
    self.maxChars = maxChars
    super.init()
  }

  private func run(
    _ url: URL, _ userAgent: String, _ seconds: Double, _ blocked: WKContentRuleList?
  ) async -> [String: String]? {
    let config = WKWebViewConfiguration()
    config.websiteDataStore = WKWebsiteDataStore.nonPersistent()
    config.defaultWebpagePreferences.allowsContentJavaScript = true
    config.preferences.javaScriptCanOpenWindowsAutomatically = false
    config.mediaTypesRequiringUserActionForPlayback = .all
    config.allowsInlineMediaPlayback = false
    config.allowsAirPlayForMediaPlayback = false
    config.allowsPictureInPictureMediaPlayback = false
    if let blocked { config.userContentController.add(blocked) }
    // The camera, the microphone and the location are never offered to the page.
    let noSensors = """
      (function(){try{
      if(navigator.mediaDevices){navigator.mediaDevices.getUserMedia=function(){return Promise.reject(new Error('NotAllowedError'))};
      navigator.mediaDevices.getDisplayMedia=function(){return Promise.reject(new Error('NotAllowedError'))};}
      if(navigator.geolocation){var no=function(ok,fail){if(fail)fail({code:1,message:'denied'})};
      navigator.geolocation.getCurrentPosition=no;navigator.geolocation.watchPosition=function(ok,fail){no(ok,fail);return 0};}
      }catch(e){}})();
      """
    config.userContentController.addUserScript(
      WKUserScript(source: noSensors, injectionTime: .atDocumentStart, forMainFrameOnly: false))

    // Never seen, never touched, never read out; in the window so the page counts as shown and
    // its scripts run at full speed.
    let view = WKWebView(frame: CGRect(x: -4000, y: 0, width: 390, height: 844), configuration: config)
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
    deadline = Date().addingTimeInterval(seconds)

    let page: [String: String]? = await withCheckedContinuation { c in
      whenDone = { c.resume(returning: $0) }
      view.load(
        URLRequest(
          url: url, cachePolicy: .reloadIgnoringLocalAndRemoteCacheData, timeoutInterval: seconds))
      after(seconds) { $0.extract(last: true) }
    }

    view.stopLoading()
    view.navigationDelegate = nil
    view.uiDelegate = nil
    view.removeFromSuperview()
    config.userContentController.removeAllUserScripts()
    config.userContentController.removeAllContentRuleLists()
    await config.websiteDataStore.removeData(
      ofTypes: WKWebsiteDataStore.allWebsiteDataTypes(), modifiedSince: Date.distantPast)
    web = nil
    return page
  }

  private func after(_ seconds: Double, _ step: @escaping @MainActor (PageRender) -> Void) {
    Task { @MainActor [weak self] in
      try? await Task.sleep(nanoseconds: UInt64(max(0, seconds) * 1_000_000_000))
      if let self { step(self) }
    }
  }

  /// Takes the page as it is now; done when its text has settled, or at the time limit.
  private func extract(last: Bool) {
    guard !finished, let view = web else { return }
    let js =
      "(function(){try{var b=document.body;return JSON.stringify({u:location.href,"
      + "t:document.title||'',h:document.documentElement.outerHTML.slice(0,3000000),"
      + "x:(b?b.innerText:'').slice(0,\(maxChars))})}catch(e){return ''}})()"
    view.evaluateJavaScript(js) { [weak self] value, _ in
      let json = value as? String
      Task { @MainActor [weak self] in
        self?.took(json, last: last)
      }
    }
  }

  private func took(_ json: String?, last: Bool) {
    guard !finished else { return }
    let page = parse(json)
    let length = page?["text"]?.count ?? 0
    let settled = length >= 400 && length == lastLength
    lastLength = length
    if last || settled || deadline.timeIntervalSinceNow < 0.7 {
      finish(page)
    } else {
      after(0.7) { $0.extract(last: false) }
    }
  }

  private func parse(_ json: String?) -> [String: String]? {
    guard let json, !json.isEmpty, let data = json.data(using: .utf8),
      let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
      let at = o["u"] as? String, PublicUrl.ok(at)
    else { return nil }
    return [
      "url": at,
      "title": o["t"] as? String ?? "",
      "html": o["h"] as? String ?? "",
      "text": o["x"] as? String ?? "",
    ]
  }

  private func finish(_ page: [String: String]?) {
    if finished { return }
    finished = true
    let done = whenDone
    whenDone = nil
    done?(page)
  }

  // Pages and frames: public web addresses only; anything that would be a download is dropped.
  func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async
    -> WKNavigationActionPolicy
  {
    if navigationAction.shouldPerformDownload { return .cancel }
    let url = navigationAction.request.url?.absoluteString ?? ""
    if url == "about:blank" || url == "about:srcdoc" { return .allow }
    return PublicUrl.ok(url) ? .allow : .cancel
  }

  func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse)
    async -> WKNavigationResponsePolicy
  {
    return navigationResponse.canShowMIMEType ? .allow : .cancel
  }

  func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
    if loaded { return }
    loaded = true
    after(1.2) { $0.extract(last: false) }
  }

  func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
    if !loaded { finish(nil) }
  }

  func webView(
    _ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
    withError error: Error
  ) {
    if !loaded { finish(nil) }
  }

  func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
    finish(nil)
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
