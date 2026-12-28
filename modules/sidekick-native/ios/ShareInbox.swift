import Foundation

/// What the Share sheet's "Sidekick" left (targets/share/ShareViewController.swift), read when
/// the app opens (JS: src/engine/share-in.ts, same JSON as the Android share). The files the
/// share brought are moved into the app's own cache, and the next share is returned.
enum ShareInbox {
  static let group = "group.app.ondevice.sidekick"
  /// A share nobody opened for this long is dropped with its files.
  private static let maxAge: TimeInterval = 24 * 3600

  private static var inbox: URL? {
    FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?
      .appendingPathComponent("inbox", isDirectory: true)
  }

  /// The oldest waiting share as JSON ({text, subject, imagePath, filePath, mime, fileName,
  /// fileError, at}), or nil. Its files now live in the app's cache.
  static func take() -> String? {
    let fm = FileManager.default
    guard let dir = inbox,
      let names = try? fm.contentsOfDirectory(atPath: dir.path)
    else { return nil }
    let cache = fm.urls(for: .cachesDirectory, in: .userDomainMask)[0]
      .appendingPathComponent("shared", isDirectory: true)
    try? fm.createDirectory(at: cache, withIntermediateDirectories: true)
    let now = Date()
    for name in names.filter({ $0.hasSuffix(".json") }).sorted() {
      let file = dir.appendingPathComponent(name)
      defer { try? fm.removeItem(at: file) }
      let id = String(name.dropLast(5))
      guard let data = try? Data(contentsOf: file),
        var item = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
      else {
        sweep(dir, id)
        continue
      }
      let at = (item["at"] as? Double).map { Date(timeIntervalSince1970: $0 / 1000) } ?? now
      if now.timeIntervalSince(at) > maxAge {
        sweep(dir, id)
        continue
      }
      for key in ["imagePath", "filePath"] {
        guard let from = item[key] as? String else { continue }
        // Only what the extension itself wrote into the inbox is moved.
        guard URL(fileURLWithPath: from).standardizedFileURL.path.hasPrefix(dir.standardizedFileURL.path + "/")
        else {
          item[key] = nil
          continue
        }
        let to = cache.appendingPathComponent(URL(fileURLWithPath: from).lastPathComponent)
        try? fm.removeItem(at: to)
        if (try? fm.moveItem(atPath: from, toPath: to.path)) != nil {
          item[key] = to.path
        } else {
          item[key] = nil
        }
      }
      sweep(dir, id)
      guard let out = try? JSONSerialization.data(withJSONObject: item),
        let text = String(data: out, encoding: .utf8)
      else { continue }
      return text
    }
    return nil
  }

  /// "Delete all my data": what was shared and not opened yet waits outside the app's own folders.
  static func clear() -> Bool {
    let fm = FileManager.default
    guard let dir = inbox, fm.fileExists(atPath: dir.path) else { return true }
    return (try? fm.removeItem(at: dir)) != nil
  }

  /// Removes what is left of one share (its files all start with its id).
  private static func sweep(_ dir: URL, _ id: String) {
    let fm = FileManager.default
    for n in (try? fm.contentsOfDirectory(atPath: dir.path)) ?? [] where n.hasPrefix(id) {
      try? fm.removeItem(at: dir.appendingPathComponent(n))
    }
  }
}
