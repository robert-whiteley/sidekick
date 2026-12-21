import AuthenticationServices
import UIKit

/// Google sign-in on iPhone: Apple's sign-in sheet (ASWebAuthenticationSession) shows Google's own
/// page at the address src/integrations/google-oauth-logic.ts built, and hands back the address
/// Google redirects to (the client's reversed-id scheme). The sheet catches that scheme itself, so
/// no URL type is registered in Info.plist. The code swap and every token stay in JavaScript and
/// the keychain; this file makes no request of its own.
final class GoogleSignIn: NSObject, ASWebAuthenticationPresentationContextProviding {
  static let shared = GoogleSignIn()
  private var session: ASWebAuthenticationSession?

  /// Only Google's own sign-in page is ever opened here.
  static func allowed(_ url: URL) -> Bool {
    url.scheme == "https" && url.host == "accounts.google.com"
  }

  /// Opens the sheet. done: the redirect address, "" when the person closed the sheet, or nil
  /// with an error message.
  func start(url: String, scheme: String, done: @escaping (String?, String?) -> Void) {
    guard let u = URL(string: url), GoogleSignIn.allowed(u),
      scheme.hasPrefix("com.googleusercontent.apps.")
    else {
      done(nil, "Not Google's sign-in page")
      return
    }
    DispatchQueue.main.async {
      self.session?.cancel()
      let s = ASWebAuthenticationSession(url: u, callbackURLScheme: scheme) { back, error in
        self.session = nil
        if let back = back {
          done(back.absoluteString, nil)
        } else if let e = error as? ASWebAuthenticationSessionError, e.code == .canceledLogin {
          done("", nil)
        } else {
          done(nil, error?.localizedDescription ?? "Google sign-in failed")
        }
      }
      s.presentationContextProvider = self
      // The person's Safari sign-in can be reused, so they need not type their password again.
      s.prefersEphemeralWebBrowserSession = false
      self.session = s
      if !s.start() {
        self.session = nil
        done(nil, "Open Sidekick on screen, then try again")
      }
    }
  }

  func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
    let scene = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .first { $0.activationState == .foregroundActive }
    if let key = scene?.windows.first(where: { $0.isKeyWindow }) { return key }
    if let scene = scene { return UIWindow(windowScene: scene) }
    return ASPresentationAnchor()
  }
}
