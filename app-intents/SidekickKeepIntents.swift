import AppIntents
internal import ExpoAppIntents

// More ways in for Siri, the Shortcuts app and the Action Button (see SidekickIntents.swift):
// "Add a note" and "Remember this" keep the words as given, in Sidekick, with no model involved
// (src/engine/intent-keep.ts); "Ask Sidekick and get the answer" is a Shortcuts action that
// hands the answer back as text for the next action. All open Sidekick: the notes, the memory
// and the model live in the app's JavaScript, which iOS does not run in the background.

/// "Add a note": Siri asks for the words, Sidekick opens and saves them as a note.
struct AddNoteIntent: AppIntent {
  static let title: LocalizedStringResource = "Add a note"
  static var description: IntentDescription {
    IntentDescription("Saves the words you give as a note in Sidekick. Nothing leaves your phone.")
  }
  static let openAppWhenRun: Bool = true

  @Parameter(title: "Note", requestValueDialog: "What should the note say?")
  var text: String

  static var parameterSummary: some ParameterSummary {
    Summary("Add \(\.$text) to Sidekick notes")
  }

  @MainActor
  func perform() async throws -> some IntentResult {
    await AppIntentDispatcher.shared.dispatch(name: "note", params: ["text": .string(text)])
    return .result()
  }
}

/// "Remember this": Siri asks what to remember, Sidekick opens and keeps it as a fact.
struct RememberIntent: AppIntent {
  static let title: LocalizedStringResource = "Remember this"
  static var description: IntentDescription {
    IntentDescription("Asks Sidekick to remember a fact, such as where you parked or a locker code.")
  }
  static let openAppWhenRun: Bool = true

  @Parameter(title: "What to remember", requestValueDialog: "What should Sidekick remember?")
  var text: String

  static var parameterSummary: some ParameterSummary {
    Summary("Ask Sidekick to remember \(\.$text)")
  }

  @MainActor
  func perform() async throws -> some IntentResult {
    await AppIntentDispatcher.shared.dispatch(name: "remember", params: ["text": .string(text)])
    return .result()
  }
}

/// A Shortcuts action: opens Sidekick, asks the question and returns the answer as text, so a
/// shortcut can speak it, put it in a note or send it on. The model runs on this iPhone, so
/// Sidekick stays in front until it has answered (it gives up after two minutes). It is not an
/// App Shortcut phrase (those are limited to ten); Shortcuts lists it among Sidekick's actions.
struct AskSidekickForTextIntent: AppIntent {
  static let title: LocalizedStringResource = "Ask Sidekick and get the answer"
  static var description: IntentDescription {
    IntentDescription(
      "Opens Sidekick, asks your question and gives the answer back as text for the next action. The answer is worked out on the device, offline."
    )
  }
  static let openAppWhenRun: Bool = true

  @Parameter(title: "Question", requestValueDialog: "What do you want to ask?")
  var question: String

  static var parameterSummary: some ParameterSummary {
    Summary("Ask Sidekick \(\.$question) and get the answer")
  }

  @MainActor
  func perform() async throws -> some IntentResult & ReturnsValue<String> {
    // The answer comes back under this token (src/engine/app-intents-logic.ts answerKey): the
    // app stores it in the same defaults the app's own settings use (SidekickNativeModule kvSet).
    let token = UUID().uuidString
    let key = "sidekick.intent.answer." + token
    await AppIntentDispatcher.shared.dispatch(
      name: "askForText", params: ["question": .string(question), "reply": .string(token)])
    let deadline = Date().addingTimeInterval(120)
    while Date() < deadline {
      if let answer = UserDefaults.standard.string(forKey: key) {
        UserDefaults.standard.removeObject(forKey: key)
        return .result(value: answer)
      }
      try await Task.sleep(nanoseconds: 500_000_000)
    }
    return .result(value: "Sidekick was still working on it. The answer is in the app.")
  }
}
