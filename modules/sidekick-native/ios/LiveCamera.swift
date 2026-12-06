import AVFoundation
import CoreImage
import Foundation
import ImageIO
import UIKit

/// The live camera on iPhone: while Sidekick is in front, the camera's view is sampled a couple of
/// times a second into small JPEGs, so "what do you see?" and camera watches have the newest
/// picture without a photo being taken (LiveCapture.kt on Android does far more: it films in the
/// background, records video and keeps what it saw as memories; iOS allows none of that).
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
  private var frames: [(at: Double, path: String)] = []
  private var running = false
  private var paused = false
  private var lens = "back"
  private var everyMs = 500.0
  private var edge = 1024.0
  private var liveFrames = 4

  // Used on [queue] only.
  private var lastAt = 0.0
  private var sessionLens: String?

  /// A frame older than this is not "now" (the app was in the background, or the camera stalled).
  private let freshMs = 5_000.0
  /// A frame's file stays this long: an answer or a watch check may still be reading it.
  private let keepFileMs = 120_000.0

  private static var dir: URL {
    FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
      .appendingPathComponent("live-camera", isDirectory: true)
  }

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
      if !was { clearFiles() }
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
    return fresh.suffix(max(0, min(n, liveFrames))).map { ["at": $0.at, "path": $0.path] }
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
    lock.lock()
    frames.append((at: now, path: url.path))
    let old = frames.filter { now - $0.at > keepFileMs }
    frames.removeAll { now - $0.at > keepFileMs }
    lock.unlock()
    for f in old { try? FileManager.default.removeItem(atPath: f.path) }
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
