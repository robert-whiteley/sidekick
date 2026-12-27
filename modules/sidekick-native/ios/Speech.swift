import AVFoundation
import Foundation
import Speech

/// Push-to-talk on the iPhone: Apple's speech recognizer, on the phone only
/// (requiresOnDeviceRecognition), so no audio is sent to Apple. Android uses Parakeet instead.
///
/// It listens until `stop`: nothing here ends it on a pause. Apple's recogniser does end a
/// stretch by itself (after a pause, or at its own time limit); its words are then kept and a new
/// stretch starts on the same open microphone, so a long dictation carries on (`carryOn`).
final class PushToTalk {
  static let shared = PushToTalk()

  private let queue = DispatchQueue(label: "dev.sidekick.ptt")
  private let audio = AVAudioEngine()
  /// The request the microphone feeds: read on the audio thread, swapped on `queue`.
  private let requestLock = NSLock()
  private var request: SFSpeechAudioBufferRecognitionRequest?
  private var task: SFSpeechRecognitionTask?
  private var recognizer: SFSpeechRecognizer?
  /// The words of the stretch being recognised now.
  private var text = ""
  /// The words of the stretches before it in this listening.
  private var kept = ""
  /// The recogniser marked the end of an utterance: its next words may start afresh.
  private var utteranceEnded = false
  private var final = false
  /// The microphone is open for the user (between `start` and `stop`).
  private var listening = false
  /// Counts recognition stretches: results of an older one are ignored.
  private var stretch = 0
  private var stretchStartedAt = Date()
  /// Stretches that ended at once with nothing heard (the recogniser is failing): no endless retry.
  private var quickEnds = 0
  private var startError: String?
  private var tapped = false
  /// Words so far while the user is still talking (onPartialTranscript).
  var onPartial: ((String) -> Void)?

  /// The interpreter's language for this turn (BCP-47, "es-ES"); nil = the usual English.
  private var language: String?

  static func recognizer(_ tag: String? = nil) -> SFSpeechRecognizer? {
    if let tag = tag, !tag.hasPrefix("en") { return SFSpeechRecognizer(locale: Locale(identifier: tag)) }
    // The app speaks English for now; use the phone's English variant when it has one.
    let here = Locale.current.identifier
    let locale = here.hasPrefix("en") ? Locale(identifier: here) : Locale(identifier: "en-US")
    return SFSpeechRecognizer(locale: locale) ?? SFSpeechRecognizer(locale: Locale(identifier: "en-US"))
  }

  /// True when speech can be turned into text on this phone without the internet.
  static func availableOffline(_ tag: String? = nil) -> Bool {
    guard let r = recognizer(tag) else { return false }
    return r.supportsOnDeviceRecognition
  }

  /// Asks for Speech Recognition access the first time; true when allowed.
  static func requestAccess(_ done: @escaping (Bool) -> Void) {
    switch SFSpeechRecognizer.authorizationStatus() {
    case .authorized: done(true)
    case .notDetermined: SFSpeechRecognizer.requestAuthorization { done($0 == .authorized) }
    default: done(false)
    }
  }

  /// [tag]: the interpreter's language for this turn; nil = English.
  func start(_ tag: String? = nil) {
    queue.async {
      self.language = tag
      self.begin()
    }
  }

  private func currentRequest() -> SFSpeechAudioBufferRecognitionRequest? {
    requestLock.lock()
    defer { requestLock.unlock() }
    return request
  }

  private func setRequest(_ r: SFSpeechAudioBufferRecognitionRequest?) {
    requestLock.lock()
    request = r
    requestLock.unlock()
  }

  /// Everything heard in this listening: the kept stretches, then the current one.
  private func heard() -> String {
    [kept, text].filter { !$0.isEmpty }.joined(separator: " ")
  }

  /// A new recognition stretch on the open microphone (the first, or after Apple ended one).
  private func startStretch() {
    guard let recognizer = recognizer else { return }
    let req = SFSpeechAudioBufferRecognitionRequest()
    req.requiresOnDeviceRecognition = true
    req.shouldReportPartialResults = true
    // Off by default: without this the iPhone's text has no commas, full stops or question marks
    // (iOS 16+; the app targets 16.4). Android's Parakeet writes them itself.
    req.addsPunctuation = true
    setRequest(req)
    text = ""
    utteranceEnded = false
    final = false
    stretch += 1
    stretchStartedAt = Date()
    let mine = stretch
    task = recognizer.recognitionTask(with: req) { [weak self] result, error in
      guard let self = self else { return }
      self.queue.async {
        guard mine == self.stretch else { return }
        if let r = result {
          let words = r.bestTranscription.formattedString
          // After the end of an utterance the recogniser may start its text again from nothing
          // (newer iOS does, on the phone): the words so far are kept, not replaced.
          if self.utteranceEnded, !self.text.isEmpty,
            !words.lowercased().hasPrefix(String(self.text.lowercased().prefix(12)))
          {
            self.kept = self.heard()
          }
          self.utteranceEnded = r.speechRecognitionMetadata != nil
          self.text = words
          if !r.isFinal { self.onPartial?(self.heard()) }
        }
        if result?.isFinal == true || error != nil { self.stretchEnded() }
      }
    }
  }

  /// Apple ended the stretch. Still listening: keep its words and carry on with a new one.
  private func stretchEnded() {
    guard listening else {
      final = true
      return
    }
    let nothing = text.isEmpty && Date().timeIntervalSince(stretchStartedAt) < 1
    quickEnds = nothing ? quickEnds + 1 : 0
    kept = heard()
    text = ""
    if quickEnds >= 3 {
      // The recogniser keeps failing at once: stop retrying; what was heard so far is returned.
      final = true
      task = nil
      setRequest(nil)
      return
    }
    startStretch()
  }

  private func begin() {
    finishAudio()
    listening = false
    stretch += 1
    task?.cancel()
    task = nil
    text = ""
    kept = ""
    quickEnds = 0
    final = false
    startError = nil
    guard SFSpeechRecognizer.authorizationStatus() == .authorized else {
      startError =
        SFSpeechRecognizer.authorizationStatus() == .notDetermined
        ? "Allow Speech Recognition when asked, then try again."
        : "Speech Recognition is off for Sidekick. Turn it on in iPhone Settings → Sidekick."
      PushToTalk.requestAccess { _ in }
      return
    }
    guard let recognizer = PushToTalk.recognizer(language), recognizer.isAvailable else {
      startError = "Speech recognition isn't available right now. Type your question instead."
      return
    }
    guard recognizer.supportsOnDeviceRecognition else {
      startError =
        language == nil
        ? "This iPhone can't turn speech into text offline. Type your question instead."
        : "This iPhone can't hear this language offline."
      return
    }
    let session = AVAudioSession.sharedInstance()
    do {
      try session.setCategory(.playAndRecord, mode: .measurement, options: [.duckOthers, .defaultToSpeaker])
      try session.setActive(true, options: .notifyOthersOnDeactivation)
    } catch {
      startError = "The microphone is busy: \(error.localizedDescription)"
      return
    }
    let input = audio.inputNode
    let format = input.outputFormat(forBus: 0)
    // No microphone access (or no input) gives an empty format; tapping it would crash.
    guard format.sampleRate > 0, format.channelCount > 0 else {
      startError = "Microphone permission is needed."
      return
    }
    self.recognizer = recognizer
    input.removeTap(onBus: 0)
    // The microphone feeds whichever stretch is current.
    input.installTap(onBus: 0, bufferSize: 1024, format: format) { [weak self] buffer, _ in
      self?.currentRequest()?.append(buffer)
    }
    tapped = true
    listening = true
    startStretch()
    audio.prepare()
    do {
      try audio.start()
    } catch {
      startError = "Couldn't start the microphone: \(error.localizedDescription)"
      listening = false
      finishAudio()
    }
  }

  private func finishAudio() {
    if tapped {
      audio.inputNode.removeTap(onBus: 0)
      tapped = false
    }
    if audio.isRunning { audio.stop() }
    currentRequest()?.endAudio()
  }

  /// Stops listening and returns what was said (waits up to 3 s for the final words).
  func stop(_ done: @escaping (Result<String, Error>) -> Void) {
    queue.async {
      if let e = self.startError {
        self.startError = nil
        return done(.failure(NSError(domain: "Sidekick", code: 4, userInfo: [NSLocalizedDescriptionKey: e])))
      }
      self.listening = false
      self.finishAudio()
      self.waitForFinal(deadline: Date().addingTimeInterval(3), done)
    }
  }

  private func waitForFinal(deadline: Date, _ done: @escaping (Result<String, Error>) -> Void) {
    if final || Date() > deadline || task == nil {
      let said = heard()
      stretch += 1
      task?.cancel()
      task = nil
      setRequest(nil)
      text = ""
      kept = ""
      try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
      return done(.success(said))
    }
    queue.asyncAfter(deadline: .now() + 0.1) { self.waitForFinal(deadline: deadline, done) }
  }

  /// Stops at once without a result (the app went away, Off).
  func cancel() {
    queue.async {
      self.listening = false
      self.stretch += 1
      self.finishAudio()
      self.task?.cancel()
      self.task = nil
      self.setRequest(nil)
      self.text = ""
      self.kept = ""
    }
  }
}
