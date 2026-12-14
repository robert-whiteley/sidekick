import AVFoundation
import AVKit
import UIKit

/// The volume buttons as the in-app camera's shutter, with Apple's own camera-button API so the
/// App Store accepts it: iOS 17.2+ gives a camera app the hardware buttons through
/// AVCaptureEventInteraction (the system volume HUD stays away and the volume does not change).
/// Older iOS: the output volume is observed (a press that changes the volume takes a shot; the
/// volume at either end of its range cannot be seen to change). Nothing hides the system HUD or
/// moves the volume slider. On only while the camera screen is open ([enable] from JS).
final class VolumeShutter: NSObject {
  static let shared = VolumeShutter()
  var onPress: (() -> Void)?

  private var interaction: Any?
  private weak var host: UIView?
  private var observation: NSKeyValueObservation?

  func enable(_ on: Bool) {
    DispatchQueue.main.async { on ? self.start() : self.stop() }
  }

  private func topView() -> UIView? {
    let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
      .first { $0.activationState == .foregroundActive }
    var vc = scene?.windows.first(where: \.isKeyWindow)?.rootViewController
    while let next = vc?.presentedViewController { vc = next }
    return vc?.view
  }

  private func start() {
    stop()
    if #available(iOS 17.2, *) {
      guard let view = topView() else { return }
      let i = AVCaptureEventInteraction { [weak self] event in
        if event.phase == .began { self?.onPress?() }
      }
      view.addInteraction(i)
      interaction = i
      host = view
    } else {
      let session = AVAudioSession.sharedInstance()
      observation = session.observe(\.outputVolume, options: [.old, .new]) { [weak self] _, change in
        if change.oldValue != change.newValue { self?.onPress?() }
      }
    }
  }

  private func stop() {
    if #available(iOS 17.2, *), let i = interaction as? AVCaptureEventInteraction {
      host?.removeInteraction(i)
    }
    interaction = nil
    host = nil
    observation?.invalidate()
    observation = nil
  }
}
