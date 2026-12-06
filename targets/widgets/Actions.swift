import SwiftUI

/// What a widget or control opens. Each is a link the app already understands
/// (src/engine/entry-points.ts): no question or other data travels in it.
enum SidekickAction: String, CaseIterable {
  case ask, mic, camera

  var title: String {
    switch self {
    case .ask: return "Ask"
    case .mic: return "Voice"
    case .camera: return "Camera"
    }
  }

  var longTitle: String {
    switch self {
    case .ask: return "Ask Sidekick"
    case .mic: return "Voice question"
    case .camera: return "What am I looking at?"
    }
  }

  var symbol: String {
    switch self {
    case .ask: return "bubble.left"
    case .mic: return "mic"
    case .camera: return "camera"
    }
  }

  /// `open` is not an entry the app acts on: the link only brings the chat to the front.
  var url: URL {
    switch self {
    case .ask: return URL(string: "sidekick://?entry=open")!
    case .mic: return URL(string: "sidekick://?entry=listen")!
    case .camera: return URL(string: "sidekick://?entry=look")!
    }
  }
}

let sidekickBlue = Color(red: 0x1E / 255.0, green: 0x63 / 255.0, blue: 0xC4 / 255.0)
