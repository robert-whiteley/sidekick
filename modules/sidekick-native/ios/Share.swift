import MessageUI
import UIKit

/// Photos and files handed to other people through the phone's own screens (src/integrations/share.ts).
/// Nothing here sends by itself: Messages and Mail open with the address filled in and the files
/// attached and the person taps Send; the share sheet opens and the person picks the app and the
/// chat. Each call answers "sent", "cancelled", "failed" or "unavailable" once the screen closes.
enum Share {
  static func canText() -> Bool { MFMessageComposeViewController.canSendText() }
  static func canMail() -> Bool { MFMailComposeViewController.canSendMail() }

  /// Only files in the app's share folder (Caches/share-out) can be attached.
  static func allowed(_ path: String) -> URL? {
    let url = URL(fileURLWithPath: path.replacingOccurrences(of: "file://", with: "")).standardizedFileURL
    guard let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first else { return nil }
    let root = caches.appendingPathComponent("share-out").standardizedFileURL
    guard url.path.hasPrefix(root.path + "/"), FileManager.default.fileExists(atPath: url.path) else { return nil }
    return url
  }

  static func top() -> UIViewController? {
    let scene = UIApplication.shared.connectedScenes
      .compactMap { $0 as? UIWindowScene }
      .first { $0.activationState == .foregroundActive }
    var vc = scene?.windows.first { $0.isKeyWindow }?.rootViewController
    while let next = vc?.presentedViewController { vc = next }
    return vc
  }

  private static var holders: [AnyObject] = []

  private final class TextDelegate: NSObject, MFMessageComposeViewControllerDelegate {
    let done: (String) -> Void
    init(_ done: @escaping (String) -> Void) { self.done = done }
    func messageComposeViewController(
      _ controller: MFMessageComposeViewController, didFinishWith result: MessageComposeResult
    ) {
      controller.dismiss(animated: true)
      done(result == .sent ? "sent" : result == .cancelled ? "cancelled" : "failed")
    }
  }

  private final class MailDelegate: NSObject, MFMailComposeViewControllerDelegate {
    let done: (String) -> Void
    init(_ done: @escaping (String) -> Void) { self.done = done }
    func mailComposeController(
      _ controller: MFMailComposeViewController, didFinishWith result: MFMailComposeResult, error: Error?
    ) {
      controller.dismiss(animated: true)
      done(result == .sent ? "sent" : result == .failed ? "failed" : "cancelled")
    }
  }

  private static func mime(_ url: URL) -> String {
    switch url.pathExtension.lowercased() {
    case "jpg", "jpeg": return "image/jpeg"
    case "png": return "image/png"
    case "heic": return "image/heic"
    case "gif": return "image/gif"
    case "mp4": return "video/mp4"
    case "mov": return "video/quicktime"
    case "pdf": return "application/pdf"
    case "txt": return "text/plain"
    default: return "application/octet-stream"
    }
  }

  /// Messages (iMessage or text) to [to] with [body] and the files; "unavailable" if it can't send.
  static func composeText(to: String?, body: String, paths: [String], done: @escaping (String) -> Void) {
    DispatchQueue.main.async {
      guard canText(), let vc = top() else { return done("unavailable") }
      let c = MFMessageComposeViewController()
      if let t = to, !t.isEmpty { c.recipients = [t] }
      c.body = body
      for p in paths {
        guard let url = allowed(p) else { return done("failed") }
        if !c.addAttachmentURL(url, withAlternateFilename: url.lastPathComponent) { return done("failed") }
      }
      let d = TextDelegate { r in
        holders.removeAll()
        done(r)
      }
      holders = [d]
      c.messageComposeDelegate = d
      vc.present(c, animated: true)
    }
  }

  /// Mail to [to] with the subject, text and files; "unavailable" with no mail account.
  static func composeMail(
    to: String, subject: String, body: String, paths: [String], done: @escaping (String) -> Void
  ) {
    DispatchQueue.main.async {
      guard canMail(), let vc = top() else { return done("unavailable") }
      let c = MFMailComposeViewController()
      c.setToRecipients([to])
      c.setSubject(subject)
      c.setMessageBody(body, isHTML: false)
      for p in paths {
        guard let url = allowed(p), let data = try? Data(contentsOf: url) else { return done("failed") }
        c.addAttachmentData(data, mimeType: mime(url), fileName: url.lastPathComponent)
      }
      let d = MailDelegate { r in
        holders.removeAll()
        done(r)
      }
      holders = [d]
      c.mailComposeDelegate = d
      vc.present(c, animated: true)
    }
  }

  /// The share sheet with the files (and [text]); the person picks the app and the chat there.
  static func sheet(paths: [String], text: String, done: @escaping (String) -> Void) {
    DispatchQueue.main.async {
      guard let vc = top() else { return done("unavailable") }
      var items: [Any] = []
      if !text.isEmpty { items.append(text) }
      for p in paths {
        guard let url = allowed(p) else { return done("failed") }
        items.append(url)
      }
      let a = UIActivityViewController(activityItems: items, applicationActivities: nil)
      a.completionWithItemsHandler = { _, completed, _, error in
        done(error != nil ? "failed" : completed ? "sent" : "cancelled")
      }
      vc.present(a, animated: true)
    }
  }
}
