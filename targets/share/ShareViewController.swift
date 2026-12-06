import ImageIO
import UIKit
import UniformTypeIdentifiers

/// The Share sheet's "Sidekick": saves what was shared (text, a link, a picture, a file) into the
/// App Group folder shared with the app and closes. Nothing is read or sent anywhere, and nothing
/// is asked: Sidekick shows the share in its composer the next time it opens, and the user
/// presses Send. (Read by modules/sidekick-native/ios/ShareInbox.swift, same JSON as the Android
/// share: src/engine/share-in.ts SharedItem.)
final class ShareViewController: UIViewController {
  private let group = "group.app.ondevice.sidekick"
  /// A bigger file is not copied (an extension has little memory); Sidekick says so.
  private let maxFileBytes = 40 * 1024 * 1024
  private let label = UILabel()

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .systemBackground
    label.text = "Saving to Sidekick…"
    label.numberOfLines = 0
    label.textAlignment = .center
    label.font = .preferredFont(forTextStyle: .body)
    label.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(label)
    NSLayoutConstraint.activate([
      label.centerYAnchor.constraint(equalTo: view.centerYAnchor),
      label.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 24),
      label.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -24),
    ])
    Task { await save() }
  }

  private func finish(_ text: String) async {
    await MainActor.run { label.text = text }
    try? await Task.sleep(nanoseconds: 1_200_000_000)
    await MainActor.run { extensionContext?.completeRequest(returningItems: nil) }
  }

  private func save() async {
    guard
      let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)
    else { return await finish("Sidekick can't be reached from here.") }
    let inbox = base.appendingPathComponent("inbox", isDirectory: true)
    try? FileManager.default.createDirectory(at: inbox, withIntermediateDirectories: true)

    let items = (extensionContext?.inputItems as? [NSExtensionItem]) ?? []
    var item: [String: Any] = [:]
    if let title = items.compactMap({ $0.attributedTitle?.string ?? $0.attributedContentText?.string })
      .first(where: { !$0.isEmpty })
    {
      item["subject"] = title
    }
    let id = UUID().uuidString
    for provider in items.flatMap({ $0.attachments ?? [] }) {
      if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier),
        let path = await copyImage(provider, to: inbox, id: id)
      {
        item["imagePath"] = path
        break
      }
      if provider.hasItemConformingToTypeIdentifier(UTType.url.identifier),
        let url = try? await provider.loadItem(forTypeIdentifier: UTType.url.identifier) as? URL,
        !url.isFileURL
      {
        item["text"] = url.absoluteString
        break
      }
      if provider.hasItemConformingToTypeIdentifier(UTType.plainText.identifier),
        let text = try? await provider.loadItem(forTypeIdentifier: UTType.plainText.identifier)
          as? String, !text.isEmpty
      {
        item["text"] = text
        break
      }
      if provider.hasItemConformingToTypeIdentifier(UTType.data.identifier) {
        let r = await copyFile(provider, to: inbox, id: id)
        item.merge(r) { $1 }
        break
      }
    }
    if item["text"] == nil && item["imagePath"] == nil && item["filePath"] == nil
      && item["fileError"] == nil
    {
      return await finish("Sidekick can't take that.")
    }
    item["at"] = Int(Date().timeIntervalSince1970 * 1000)
    guard let data = try? JSONSerialization.data(withJSONObject: item) else {
      return await finish("Sidekick can't take that.")
    }
    let file = inbox.appendingPathComponent("\(id).json")
    do { try data.write(to: file, options: .atomic) } catch {
      return await finish("Sidekick can't take that.")
    }
    await finish("Saved. Open Sidekick to use it.")
  }

  /// A picture as a JPEG of at most 2048 px on its long side (light on memory, and a format the
  /// app reads everywhere); its path, or nil.
  private func copyImage(_ provider: NSItemProvider, to dir: URL, id: String) async -> String? {
    await withCheckedContinuation { cont in
      provider.loadFileRepresentation(forTypeIdentifier: UTType.image.identifier) { url, _ in
        guard let url, let src = CGImageSourceCreateWithURL(url as CFURL, nil) else {
          return cont.resume(returning: nil)
        }
        let opts: [CFString: Any] = [
          kCGImageSourceCreateThumbnailFromImageAlways: true,
          kCGImageSourceCreateThumbnailWithTransform: true,
          kCGImageSourceThumbnailMaxPixelSize: 2048,
        ]
        guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary),
          let jpeg = UIImage(cgImage: cg).jpegData(compressionQuality: 0.9)
        else { return cont.resume(returning: nil) }
        let out = dir.appendingPathComponent("\(id).jpg")
        do {
          try jpeg.write(to: out, options: .atomic)
          cont.resume(returning: out.path)
        } catch { cont.resume(returning: nil) }
      }
    }
  }

  /// A file copied into the inbox: {filePath, mime, fileName}, or {fileError} when too big.
  private func copyFile(_ provider: NSItemProvider, to dir: URL, id: String) async -> [String: Any] {
    let type = provider.registeredTypeIdentifiers.first.flatMap { UTType($0) }
    return await withCheckedContinuation { cont in
      provider.loadFileRepresentation(forTypeIdentifier: UTType.data.identifier) { url, _ in
        guard let url else { return cont.resume(returning: [:]) }
        let name = url.lastPathComponent
        let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        if size > self.maxFileBytes { return cont.resume(returning: ["fileError": name]) }
        let out = dir.appendingPathComponent("\(id)-\(name)")
        do {
          try FileManager.default.copyItem(at: url, to: out)
          cont.resume(returning: [
            "filePath": out.path, "fileName": name,
            "mime": type?.preferredMIMEType ?? "application/octet-stream",
          ])
        } catch { cont.resume(returning: ["fileError": name]) }
      }
    }
  }
}
