import AVFoundation

/// Lenses, zoom, focus and brightness of the camera behind the Ask screen's preview. The preview
/// is expo-camera's, which picks the lens (its `selectedLens`) but zooms only as a share of the
/// range and has no brightness or focus point. A phone's camera is one device to every part of
/// the app, so the same device is set here and the preview follows. Android: CameraReach.kt.
enum AskCamera {
  /// The lens names of ask-camera-logic.ts as iPhone cameras.
  private static func type(_ lens: String) -> AVCaptureDevice.DeviceType {
    switch lens {
    case "wide": return .builtInUltraWideCamera
    case "tele": return .builtInTelephotoCamera
    default: return .builtInWideAngleCamera
    }
  }

  private static func device(front: Bool, lens: String) -> AVCaptureDevice? {
    let position: AVCaptureDevice.Position = front ? .front : .back
    return AVCaptureDevice.default(front ? .builtInWideAngleCamera : type(lens), for: .video, position: position)
      ?? AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position)
  }

  /// What the camera can do with `lens` chosen (ask-camera-logic.ts CameraAbilities).
  static func abilities(front: Bool, lens: String) -> [String: Any]? {
    guard let d = device(front: front, lens: lens) else { return nil }
    let found = AVCaptureDevice.DiscoverySession(
      deviceTypes: [.builtInWideAngleCamera, .builtInUltraWideCamera, .builtInTelephotoCamera],
      mediaType: .video, position: .back
    ).devices.map(\.deviceType)
    var lenses = ["main"]
    if found.contains(.builtInUltraWideCamera) { lenses.append("wide") }
    if found.contains(.builtInTelephotoCamera) { lenses.append("tele") }
    return [
      "lenses": lenses,
      "minZoom": Double(d.minAvailableVideoZoomFactor),
      // Past 10× a phone's picture is only blur.
      "maxZoom": Double(min(d.maxAvailableVideoZoomFactor, 10)),
      "torch": d.hasTorch,
      "exposure": d.minExposureTargetBias < d.maxExposureTargetBias,
      "focus": d.isFocusPointOfInterestSupported || d.isExposurePointOfInterestSupported,
    ]
  }

  /// Zoom (on top of the lens) and brightness (`exposure` steps of `steps` either way).
  static func apply(front: Bool, lens: String, zoom: Double, exposure: Int, steps: Int) -> Bool {
    guard let d = device(front: front, lens: lens) else { return false }
    do {
      try d.lockForConfiguration()
      defer { d.unlockForConfiguration() }
      let z = CGFloat(zoom)
      d.videoZoomFactor = min(max(z, d.minAvailableVideoZoomFactor), d.maxAvailableVideoZoomFactor)
      if steps > 0, d.minExposureTargetBias < d.maxExposureTargetBias {
        let edge = exposure >= 0 ? d.maxExposureTargetBias : -d.minExposureTargetBias
        let bias = Float(exposure) / Float(steps) * edge
        d.setExposureTargetBias(min(max(bias, d.minExposureTargetBias), d.maxExposureTargetBias))
      }
      return true
    } catch {
      return false
    }
  }

  /// Focus and measure the light at a point of an upright preview (`x`, `y` from its top left,
  /// 0 to 1). The camera's own picture lies on its side: its x runs down the upright one.
  static func focus(front: Bool, lens: String, x: Double, y: Double) -> Bool {
    guard let d = device(front: front, lens: lens) else { return false }
    let vx = front ? 1 - x : x
    let point = CGPoint(x: min(max(y, 0), 1), y: min(max(1 - vx, 0), 1))
    do {
      try d.lockForConfiguration()
      defer { d.unlockForConfiguration() }
      if d.isFocusPointOfInterestSupported, d.isFocusModeSupported(.autoFocus) {
        d.focusPointOfInterest = point
        d.focusMode = .autoFocus
      }
      if d.isExposurePointOfInterestSupported, d.isExposureModeSupported(.continuousAutoExposure) {
        d.exposurePointOfInterest = point
        d.exposureMode = .continuousAutoExposure
      }
      return true
    } catch {
      return false
    }
  }
}
