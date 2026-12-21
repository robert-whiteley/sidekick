import AVFoundation
import CoreImage
import Foundation
import ImageIO
import UIKit

/// The live camera on iPhone: while Sidekick is in front, the camera's view is sampled a couple of
/// times a second into small JPEGs, so "what do you see?" and camera watches have the newest
/// picture without a photo being taken. What it saw is also kept as memories, as on Android
/// (live-video plan 2.1 #7): a frame that differs from the last kept one (a brightness grid, as
/// FrameDedupe.kt), or one a minute in a still scene, is stored as a 640 px keyframe and a 320 px
/// thumbnail and journalled for JS ([drain]), which files it, reads its text (Vision) and gives
/// it a vector while idle. LiveCapture.kt on Android also films in the background and records
/// video; iOS allows neither, so nothing is kept while Sidekick is not on screen.
///
/// iOS stops the camera itself when the app leaves the screen and starts it again on return; no
/// frame is made meanwhile, and [latest] never hands out a frame older than [freshMs].
final class LiveCamera: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
  static let shared = LiveCamera()

  /// Live turned on or off (also when the camera failed): an "onCamera" status event for JS.
  var onStatus: ((Bool) -> Void)?

  private let session = AVCaptureSession()
  /// Session changes and frames, one after the other.
  private let queue = DispatchQueue(label: "sidekick.live-camera")
  private let context = CIContext()
  private let lock = NSLock()

  // Guarded by [lock].
  /// [sig]: the frame's brightness grid ([signature]), so JS can tell a frame that did not change.
  private var frames: [(at: Double, path: String, sig: [Float]?)] = []
  private var running = false
  private var paused = false
  private var lens = "back"
  private var everyMs = 500.0
  private var edge = 1024.0
  private var liveFrames = 4

  // Used on [queue] only.
  private var lastAt = 0.0
  private var sessionLens: String?
  /// The last kept keyframe: its brightness grid and time (FrameDedupe.kt's rule).
  private var keptSignature: [Float]?
  private var keptAt = 0.0

  // Keyframe memory, guarded by [lock].
  private var keepFrames = true
  private var keepStillsDays = 0
  /// Grid difference (0..1) below which a frame repeats the last kept one; a keyframe at least this often.
  private var dedupeThreshold: Float = 0.04
  private var maxGapMs = 60_000.0
  /// At most one keyframe per this long (the sharpest-of-window rule on Android keeps one per 2 s).
  private let minKeepMs = 2_000.0
  private let keyEdge = 640.0
  private let thumbEdge = 320.0

  /// A frame older than this is not "now" (the app was in the background, or the camera stalled).
  private let freshMs = 5_000.0
  /// A frame's file stays this long: an answer or a watch check may still be reading it.
  private let keepFileMs = 120_000.0

  private static var dir: URL {
    FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
      .appendingPathComponent("live-camera", isDirectory: true)
  }

  /// Kept keyframes live with the app's data (not the cache, which iOS may empty).
  static var memoryDir: URL {
    FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
      .appendingPathComponent("camera", isDirectory: true)
  }
  private static var framesDir: URL { memoryDir.appendingPathComponent("frames", isDirectory: true) }
  private static var thumbsDir: URL { memoryDir.appendingPathComponent("thumbs", isDirectory: true) }
  private static var journal: URL { memoryDir.appendingPathComponent("frames.jsonl") }

  private override init() {
    super.init()
    NotificationCenter.default.addObserver(
      self, selector: #selector(failed), name: .AVCaptureSessionRuntimeError, object: session)
  }

  /// Starts sampling. False without the camera permission (JS asks for it first).
  func start(_ config: [String: Any]?) -> Bool {
    guard AVCaptureDevice.authorizationStatus(for: .video) == .authorized else { return false }
    apply(config)
    lock.lock()
    let was = running
    running = true
    paused = false
    lock.unlock()
    queue.async { [self] in
      if !was {
        clearFiles()
        pruneStills()
        keptSignature = nil
      }
      guard prepare() else {
        turnedOff()
        return
      }
      if !session.isRunning { session.startRunning() }
    }
    if !was { onStatus?(true) }
    return true
  }

  /// New settings (the lens) for the running camera or the next start.
  func configure(_ config: [String: Any]?) {
    apply(config)
    lock.lock()
    let on = running && !paused
    lock.unlock()
    guard on else { return }
    queue.async { [self] in
      if !prepare() { turnedOff() }
    }
  }

  func stop() {
    lock.lock()
    let was = running
    running = false
    paused = false
    frames.removeAll()
    lock.unlock()
    queue.async { [self] in
      if session.isRunning { session.stopRunning() }
    }
    if was { onStatus?(false) }
  }

  /// Paused: the camera is released, Live stays on.
  func pause(_ on: Bool) {
    lock.lock()
    let live = running
    if live { paused = on }
    lock.unlock()
    guard live else { return }
    queue.async { [self] in
      if on {
        if session.isRunning { session.stopRunning() }
      } else if prepare() {
        if !session.isRunning { session.startRunning() }
      }
    }
  }

  func status() -> [String: Any] {
    lock.lock()
    let on = running
    let held = paused
    let every = everyMs
    lock.unlock()
    let level = UIDevice.current.batteryLevel
    let state = UIDevice.current.batteryState
    return [
      "running": on,
      "source": "phone",
      "activeSource": on && !held ? "phone" : NSNull(),
      "paused": held,
      "sampleFps": 1000.0 / every,
      "videoFps": 0,
      "recording": false,
      "batteryPct": level >= 0 ? Int(level * 100) : 100,
      "charging": state == .charging || state == .full,
      "lowMemory": false,
      "tempC": NSNull(),
      "reason": NSNull(),
      "videoBlockedForSpace": false,
      "framesSeen": 0,
      "framesKept": 0,
      "pendingEmbeds": 0,
      "startedAt": NSNull(),
      "userPaused": held,
      "lockPaused": false,
    ]
  }

  /// The newest [n] frames, oldest first; none when Live is off or nothing fresh was seen.
  func latest(_ n: Int) -> [[String: Any]] {
    let now = Date().timeIntervalSince1970 * 1000
    lock.lock()
    let fresh = running ? frames.filter { now - $0.at <= freshMs } : []
    lock.unlock()
    return fresh.suffix(max(0, min(n, liveFrames))).map { f -> [String: Any] in
      var out: [String: Any] = ["at": f.at, "path": f.path]
      if let sig = f.sig { out["sig"] = sig.map { Double($0) } }
      return out
    }
  }

  // MARK: - Private

  private func apply(_ config: [String: Any]?) {
    guard let c = config else { return }
    lock.lock()
    if let l = c["lens"] as? String { lens = l == "front" ? "front" : "back" }
    if let fps = (c["sampleFps"] as? NSNumber)?.doubleValue, fps > 0 {
      everyMs = 1000.0 / min(max(fps, 0.2), 4)
    }
    if let e = (c["keyframeEdge"] as? NSNumber)?.doubleValue { edge = min(max(e, 256), 2048) }
    if let n = (c["liveFrames"] as? NSNumber)?.intValue { liveFrames = min(max(n, 1), 10) }
    if let k = c["keepFrames"] as? Bool { keepFrames = k }
    if let d = (c["keepStillsDays"] as? NSNumber)?.intValue { keepStillsDays = max(0, d) }
    if let t = (c["dedupeThreshold"] as? NSNumber)?.floatValue { dedupeThreshold = min(max(t, 0), 1) }
    if let g = (c["keyframeMaxGapSec"] as? NSNumber)?.doubleValue, g >= 1 { maxGapMs = g * 1000 }
    lock.unlock()
  }

  /// The session with the wanted lens as its input. On [queue].
  private func prepare() -> Bool {
    lock.lock()
    let wanted = lens
    lock.unlock()
    if sessionLens == wanted { return true }
    session.beginConfiguration()
    defer { session.commitConfiguration() }
    for input in session.inputs { session.removeInput(input) }
    sessionLens = nil
    guard
      let device = AVCaptureDevice.default(
        .builtInWideAngleCamera, for: .video, position: wanted == "front" ? .front : .back),
      let input = try? AVCaptureDeviceInput(device: device),
      session.canAddInput(input)
    else { return false }
    session.addInput(input)
    if session.canSetSessionPreset(.hd1280x720) { session.sessionPreset = .hd1280x720 }
    let output: AVCaptureVideoDataOutput
    if let have = session.outputs.first as? AVCaptureVideoDataOutput {
      output = have
    } else {
      output = AVCaptureVideoDataOutput()
      output.alwaysDiscardsLateVideoFrames = true
      output.videoSettings = [
        kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA)
      ]
      output.setSampleBufferDelegate(self, queue: queue)
      guard session.canAddOutput(output) else { return false }
      session.addOutput(output)
    }
    // Sidekick is a portrait app: frames arrive upright, whichever lens.
    if let connection = output.connection(with: .video) {
      if #available(iOS 17.0, *) {
        if connection.isVideoRotationAngleSupported(90) { connection.videoRotationAngle = 90 }
      } else if connection.isVideoOrientationSupported {
        connection.videoOrientation = .portrait
      }
    }
    sessionLens = wanted
    return true
  }

  func captureOutput(
    _ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer,
    from connection: AVCaptureConnection
  ) {
    let now = Date().timeIntervalSince1970 * 1000
    lock.lock()
    let every = everyMs
    let longest = edge
    let on = running && !paused
    lock.unlock()
    guard on, now - lastAt >= every, let pixels = CMSampleBufferGetImageBuffer(sampleBuffer)
    else { return }
    lastAt = now
    var image = CIImage(cvPixelBuffer: pixels)
    let size = max(image.extent.width, image.extent.height)
    if size > longest {
      let scale = longest / size
      image = image.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
    }
    guard
      let space = CGColorSpace(name: CGColorSpace.sRGB),
      let jpeg = context.jpegRepresentation(
        of: image, colorSpace: space,
        options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.85])
    else { return }
    let url = Self.dir.appendingPathComponent("\(Int64(now)).jpg")
    do {
      try FileManager.default.createDirectory(at: Self.dir, withIntermediateDirectories: true)
      try jpeg.write(to: url, options: .atomic)
    } catch {
      return
    }
    // One small grid a frame (16 × 12): the watches skip a frame that did not change, and the
    // keyframe check below uses the same grid.
    let sig = Self.signature(of: image, context: context)
    lock.lock()
    frames.append((at: now, path: url.path, sig: sig))
    let old = frames.filter { now - $0.at > keepFileMs }
    frames.removeAll { now - $0.at > keepFileMs }
    let keep = keepFrames
    let threshold = dedupeThreshold
    let gap = maxGapMs
    lock.unlock()
    for f in old { try? FileManager.default.removeItem(atPath: f.path) }
    if keep, let sig { keepIfNew(image, sig: sig, at: now, threshold: threshold, maxGapMs: gap) }
  }

  // MARK: - Keyframe memory

  /// Journal lines of kept keyframes, oldest first, at most [max]; the rest stay for the next drain.
  func drain(_ max: Int?) -> [String] {
    lock.lock()
    defer { lock.unlock() }
    let fm = FileManager.default
    guard let text = try? String(contentsOf: Self.journal, encoding: .utf8) else { return [] }
    let lines = text.split(separator: "\n").map(String.init).filter { !$0.isEmpty }
    let n = Swift.max(0, max ?? lines.count)
    if lines.count <= n {
      try? fm.removeItem(at: Self.journal)
      return lines
    }
    let rest = lines.dropFirst(n).joined(separator: "\n") + "\n"
    try? rest.write(to: Self.journal, atomically: true, encoding: .utf8)
    return Array(lines.prefix(n))
  }

  /// Keeps [image] as a memory when it is new enough (a different scene, or the gap passed). On [queue].
  private func keepIfNew(
    _ image: CIImage, sig: [Float], at now: Double, threshold: Float, maxGapMs: Double
  ) {
    guard now - keptAt >= minKeepMs else { return }
    let diff = keptSignature.map { Self.difference($0, sig) } ?? 1
    guard diff > threshold || now - keptAt >= maxGapMs else { return }
    let name = "\(Int64(now)).jpg"
    let key = Self.framesDir.appendingPathComponent(name)
    let thumb = Self.thumbsDir.appendingPathComponent(name)
    guard write(image, edge: keyEdge, to: key) else { return }
    let hasThumb = write(image, edge: thumbEdge, to: thumb)
    keptSignature = sig
    keptAt = now
    let mean = sig.reduce(0, +) / Float(Swift.max(1, sig.count))
    var line: [String: Any] = [
      "kind": "frame", "v": 2, "at": Int64(now), "path": key.path, "vector": NSNull(),
      // Vision reads the text later (ocrPhoto); a frame with no words is cheap to read.
      "ocrNeeded": true, "stillPath": NSNull(), "source": "phone", "src": "ios",
      "dark": Double(1 - mean), "motion": Double(Swift.min(1, diff * 5)),
    ]
    lock.lock()
    line["lens"] = lens
    lock.unlock()
    if hasThumb { line["thumb"] = thumb.path }
    guard let data = try? JSONSerialization.data(withJSONObject: line),
      let json = String(data: data, encoding: .utf8)
    else { return }
    lock.lock()
    defer { lock.unlock() }
    let fm = FileManager.default
    let entry = Data((json + "\n").utf8)
    if let h = try? FileHandle(forWritingTo: Self.journal) {
      h.seekToEndOfFile()
      h.write(entry)
      h.closeFile()
    } else {
      fm.createFile(atPath: Self.journal.path, contents: entry)
    }
  }

  /// A JPEG of [image] at most [edge] px on its longest side.
  private func write(_ image: CIImage, edge: Double, to url: URL) -> Bool {
    var img = image
    let size = Swift.max(img.extent.width, img.extent.height)
    if size > edge {
      let s = edge / size
      img = img.transformed(by: CGAffineTransform(scaleX: s, y: s))
    }
    guard let space = CGColorSpace(name: CGColorSpace.sRGB),
      let jpeg = context.jpegRepresentation(
        of: img, colorSpace: space,
        options: [kCGImageDestinationLossyCompressionQuality as CIImageRepresentationOption: 0.8])
    else { return false }
    do {
      try FileManager.default.createDirectory(
        at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
      try jpeg.write(to: url, options: .atomic)
      return true
    } catch {
      return false
    }
  }

  /// Grid of the picture's brightness (16 × 12, 0..1), as FrameDedupe.signature on Android.
  static func signature(of image: CIImage, context: CIContext) -> [Float]? {
    let w = 16
    let h = 12
    let e = image.extent
    guard e.width > 0, e.height > 0 else { return nil }
    let small = image
      .transformed(by: CGAffineTransform(translationX: -e.origin.x, y: -e.origin.y))
      .transformed(by: CGAffineTransform(scaleX: CGFloat(w) / e.width, y: CGFloat(h) / e.height))
    var px = [UInt8](repeating: 0, count: w * h * 4)
    context.render(
      small, toBitmap: &px, rowBytes: w * 4, bounds: CGRect(x: 0, y: 0, width: w, height: h),
      format: .RGBA8, colorSpace: CGColorSpace(name: CGColorSpace.sRGB))
    var out = [Float](repeating: 0, count: w * h)
    for i in 0..<(w * h) {
      let r = Float(px[i * 4])
      let g = Float(px[i * 4 + 1])
      let b = Float(px[i * 4 + 2])
      out[i] = (0.299 * r + 0.587 * g + 0.114 * b) / 255
    }
    return out
  }

  /// Mean absolute difference of two grids (0..1); 1 when they cannot be compared.
  static func difference(_ a: [Float], _ b: [Float]) -> Float {
    guard a.count == b.count, !a.isEmpty else { return 1 }
    var sum: Float = 0
    for i in 0..<a.count { sum += abs(a[i] - b[i]) }
    return sum / Float(a.count)
  }

  /// Stills older than the keep period ("Keep camera stills for"; 0 keeps them). On [queue].
  private func pruneStills() {
    lock.lock()
    let days = keepStillsDays
    lock.unlock()
    guard days > 0 else { return }
    let cutoff = (Date().timeIntervalSince1970 - Double(days) * 86_400) * 1000
    let fm = FileManager.default
    for dir in [Self.framesDir, Self.thumbsDir] {
      guard let names = try? fm.contentsOfDirectory(atPath: dir.path) else { continue }
      for name in names {
        guard let at = Double(name.replacingOccurrences(of: ".jpg", with: "")), at < cutoff else {
          continue
        }
        try? fm.removeItem(at: dir.appendingPathComponent(name))
      }
    }
  }

  /// Frames left by an earlier run (nothing reads them any more). On [queue].
  private func clearFiles() {
    let fm = FileManager.default
    guard let names = try? fm.contentsOfDirectory(atPath: Self.dir.path) else { return }
    for name in names where name.hasSuffix(".jpg") {
      try? fm.removeItem(at: Self.dir.appendingPathComponent(name))
    }
  }

  /// The camera could not be had (no such lens, taken away for good): Live is off.
  private func turnedOff() {
    lock.lock()
    let was = running
    running = false
    paused = false
    frames.removeAll()
    lock.unlock()
    if was { onStatus?(false) }
  }

  @objc private func failed(_ note: Notification) {
    queue.async { [self] in
      sessionLens = nil
      turnedOff()
    }
  }
}
