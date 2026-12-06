import AVFoundation
import Foundation
import UIKit
import os

/// The iPhone's state, read when the user asks: what iOS lets an app read. One part at a time, as
/// JSON with the same keys as Android's PhoneStatus.kt; what iOS keeps from apps (Bluetooth and
/// Wi-Fi switches, the network's name, other apps, alarms) is left out, and the JS side says so
/// (src/integrations/phone-status-logic.ts). Nothing is stored or sent.
enum PhoneStatus {
  static func read(_ part: String) -> String {
    var o: [String: Any] = [:]
    switch part {
    case "memory":
      o["ramTotal"] = Double(ProcessInfo.processInfo.physicalMemory)
      // iOS gives no phone-wide free figure: this is what Sidekick may still take.
      o["ramFreeForApp"] = Double(os_proc_available_memory())
    case "battery":
      let device = UIDevice.current
      let level = device.batteryLevel
      if level >= 0 { o["level"] = Int((level * 100).rounded()) }
      o["charging"] = device.batteryState == .charging || device.batteryState == .full
      o["full"] = device.batteryState == .full
      o["saver"] = ProcessInfo.processInfo.isLowPowerModeEnabled
      switch ProcessInfo.processInfo.thermalState {
      case .nominal: o["thermal"] = 0
      case .fair: o["thermal"] = 1
      case .serious: o["thermal"] = 3
      case .critical: o["thermal"] = 4
      @unknown default: break
      }
    case "connections":
      o["saver"] = ProcessInfo.processInfo.isLowPowerModeEnabled
    case "sound":
      let session = AVAudioSession.sharedInstance()
      o["volumes"] = ["media": Int((session.outputVolume * 100).rounded())]
      let worn: [AVAudioSession.Port] = [
        .headphones, .bluetoothA2DP, .bluetoothHFP, .bluetoothLE, .usbAudio, .carAudio,
      ]
      o["outputs"] = session.currentRoute.outputs.filter { worn.contains($0.portType) }.map { $0.portName }
    case "display":
      let read = { () -> (Double, Bool) in
        (Double(UIScreen.main.brightness), UIScreen.main.traitCollection.userInterfaceStyle == .dark)
      }
      let (brightness, dark) = Thread.isMainThread ? read() : DispatchQueue.main.sync(execute: read)
      o["brightness"] = Int((brightness * 100).rounded())
      o["dark"] = dark
    case "device":
      o["maker"] = "Apple"
      o["model"] = SidekickNativeModule.machine()
      o["os"] = "iOS \(UIDevice.current.systemVersion)"
      o["uptimeMs"] = ProcessInfo.processInfo.systemUptime * 1000
    default:
      break
    }
    guard let data = try? JSONSerialization.data(withJSONObject: o),
      let text = String(data: data, encoding: .utf8)
    else { return "{}" }
    return text
  }
}
