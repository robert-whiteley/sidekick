import AppIntents
import SwiftUI
import WidgetKit

// Control Center controls (iOS 18 and later; they can also sit on the Lock Screen and the Action
// Button). A control runs an App Intent, and one that opens the app has to exist in both the app
// and this extension: iOS finds it here to draw the button, then runs the app's own copy
// (app-intents/SidekickIntents.swift) once the app is in front. So the three below repeat the
// app's intents by name and title and do nothing themselves; __tests__/ios-widgets-test.ts keeps
// the two files in step.

struct OpenSidekickIntent: AppIntent {
  static let title: LocalizedStringResource = "Open Sidekick"
  static let openAppWhenRun: Bool = true

  func perform() async throws -> some IntentResult { .result() }
}

struct VoiceQuestionIntent: AppIntent {
  static let title: LocalizedStringResource = "Start voice question"
  static let openAppWhenRun: Bool = true

  func perform() async throws -> some IntentResult { .result() }
}

struct LookIntent: AppIntent {
  static let title: LocalizedStringResource = "What am I looking at?"
  static let openAppWhenRun: Bool = true

  func perform() async throws -> some IntentResult { .result() }
}

@available(iOSApplicationExtension 18.0, *)
struct AskControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "app.ondevice.sidekick.control.ask") {
      ControlWidgetButton(action: OpenSidekickIntent()) {
        Label("Ask Sidekick", systemImage: "bubble.left")
      }
    }
    .displayName("Ask Sidekick")
    .description("Opens Sidekick, ready for your question.")
  }
}

@available(iOSApplicationExtension 18.0, *)
struct MicControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "app.ondevice.sidekick.control.mic") {
      ControlWidgetButton(action: VoiceQuestionIntent()) {
        Label("Voice question", systemImage: "mic")
      }
    }
    .displayName("Voice question")
    .description("Opens Sidekick and starts listening.")
  }
}

@available(iOSApplicationExtension 18.0, *)
struct CameraControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "app.ondevice.sidekick.control.camera") {
      ControlWidgetButton(action: LookIntent()) {
        Label("What am I looking at?", systemImage: "camera")
      }
    }
    .displayName("What am I looking at?")
    .description("Opens Sidekick's camera.")
  }
}
