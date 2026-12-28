import AVFoundation
import ExpoModulesCore
import UIKit
import os

/// What to export (ExportZip.swift): single files and whole folders, by the names they get in the zip.
struct ExportZipRecord: Record {
  /// The folder it goes to, "file://…" from the folder picker.
  @Field var folder: String = ""
  @Field var name: String = ""
  @Field var names: [String] = []
  @Field var paths: [String] = []
  @Field var dirNames: [String] = []
  @Field var dirs: [String] = []
}

/// The iPhone side of the native module. It covers what the iPhone can do: the chat model and
/// memory search (LiteRT-LM, CPU), push-to-talk (Apple's on-device speech recognizer), photo text
/// and QR codes (Vision), PDFs (PDFKit), files, downloads' checks and device state. Android-only
/// calls (background listening, camera memory and video, USB, notifications, Pocket voice...) are not defined
/// here; the JS wrapper (src/ios-fallbacks.ts) answers those with a plain "not on iPhone" value.
public class SidekickNativeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SidekickNative")

    Events("onLlmText", "onPartialTranscript", "onCamera", "onVolumeShutter")

    // The definition's closures are kept by the module itself, so they hold it weakly (a strong
    // outer capture would keep the module alive whatever the inner [weak self] says).
    OnCreate { [weak self] in
      _ = SidekickNativeModule.startedAt
      DispatchQueue.main.async { UIDevice.current.isBatteryMonitoringEnabled = true }
      PushToTalk.shared.onPartial = { [weak self] text in
        self?.sendEvent("onPartialTranscript", ["text": text, "source": "ptt"])
      }
      LiveCamera.shared.onStatus = { [weak self] running in
        self?.sendEvent("onCamera", ["kind": "status", "running": running])
      }
    }

    Function("volumeShutterEnable") { [weak self] (on: Bool) in
      if on {
        VolumeShutter.shared.onPress = { [weak self] in self?.sendEvent("onVolumeShutter", [:]) }
      } else {
        VolumeShutter.shared.onPress = nil
      }
      VolumeShutter.shared.enable(on)
    }

    Function("getDeviceInfo") { () -> [String: Any] in
      let machine = SidekickNativeModule.machine()
      return [
        "manufacturer": "Apple",
        "model": machine,
        "soc": SidekickNativeModule.chip(machine),
        "totalRamMb": Double(MemoryBudget.totalMb),
        "filesDir": Files.root.path,
        "externalFilesDir": NSNull(),
      ]
    }

    // The App Store region, else the phone's region setting.
    Function("countryCode") { () -> String? in
      let region = Locale.current.region?.identifier
      return region?.isEmpty == false ? region!.uppercased() : nil
    }

    Function("phoneLocale") { () -> String in
      Locale.current.identifier.replacingOccurrences(of: "_", with: "-")
    }

    // The phone's words for tomorrow, the parts of the day, the units and the currencies in a
    // language (LocaleWords.swift), which the JavaScript engine does not have.
    Function("localeWords") { (tag: String) -> String? in LocaleWords.json(tag) }
    Function("measureWords") { (tag: String) -> String? in LocaleWords.measures(tag) }
    Function("currencyCodes") { () -> String? in LocaleWords.currencies() }
    Function("countryNames") { (tag: String) -> String? in LocaleWords.countries(tag) }

    // The phone's 24-hour time setting: its hour pattern has no am/pm mark.
    Function("uses24HourClock") { () -> Bool in
      !(DateFormatter.dateFormat(fromTemplate: "j", options: 0, locale: Locale.current) ?? "").contains("a")
    }

    // Small key/value settings. Not for secrets.
    // Background tasks (src/engine/tasks-hold.ts): asks iOS for the extra time it gives an app that
    // goes to the background (about 30 seconds); the task goes on while it lasts.
    Function("taskHoldBegin") { () -> Bool in
      DispatchQueue.main.async {
        if TaskHold.id != .invalid { return }
        TaskHold.id = UIApplication.shared.beginBackgroundTask(withName: "sidekick-task") {
          TaskHold.end()
        }
      }
      return true
    }

    Function("taskHoldEnd") { () -> Bool in
      DispatchQueue.main.async { TaskHold.end() }
      return true
    }

    Function("kvGet") { (key: String) -> String? in
      UserDefaults.standard.string(forKey: "sidekick." + key)
    }

    Function("kvSet") { (key: String, value: String?) in
      if let v = value {
        UserDefaults.standard.set(v, forKey: "sidekick." + key)
      } else {
        UserDefaults.standard.removeObject(forKey: "sidekick." + key)
      }
    }

    // --- Files ---
    Function("fileExists") { (path: String) -> Bool in Files.isFile(path) }

    Function("readText") { (path: String) -> String? in
      Files.isFile(path) ? (try? String(contentsOfFile: path, encoding: .utf8)) : nil
    }

    Function("readBase64") { (path: String) -> String? in
      Files.isFile(path) ? FileManager.default.contents(atPath: path)?.base64EncodedString() : nil
    }

    Function("copyFile") { (src: String, dst: String) -> Bool in
      (try? Files.copy(src, dst)) != nil
    }

    Function("deleteFile") { (path: String) -> Bool in Files.delete(path) }

    Function("excludeFromBackup") { (path: String) -> Bool in Files.excludeFromBackup(path) }

    // iPhone: wipes files, settings and keychain; JS then restarts the app (data-export.ts).
    // This process goes on after it, so the camera and what was being said stop here.
    Function("wipeAllData") { () -> Bool in
      LiveCamera.shared.stop()
      PushToTalk.shared.cancel()
      return Files.wipeAll()
    }

    // Only when the restart after the wipe failed: the old data must not stay in memory.
    Function("endProcess") { () -> Void in exit(0) }

    // --- Long file work (FileJob): one job at a time, off the queue the other calls share ---
    // How far a job is; nil when it is not running.
    Function("fileJob") { (job: String) -> [String: Int]? in FileJob.find(job)?.progress }

    Function("fileJobStop") { (job: String) in
      if let running = FileJob.find(job) { running.stop() }
    }

    // Data export: everything in one zip, written straight into the folder the person picked.
    AsyncFunction("exportZip") { (o: ExportZipRecord) -> [String: Any] in
      FileJob.run("export") { job in
        FileJob.result {
          try ExportZip.run(
            folder: o.folder, name: o.name, files: Array(zip(o.names, o.paths)),
            dirs: Array(zip(o.dirNames, o.dirs)), job)
        }
      }
    }
    .runOnQueue(FileJob.queue)

    // A finished file (a backup) into a folder the person picked.
    AsyncFunction("saveFile") { (path: String, folder: String, name: String) -> [String: Any] in
      FileJob.run("save") { job in
        FileJob.result {
          let got = try SaveTo.save(
            try SaveTo.folder(folder), name, needs: UInt64(Files.size(path)), job
          ) { out in try SaveTo.copy(path, out, job) }
          return ["name": got]
        }
      }
    }
    .runOnQueue(FileJob.queue)

    // A restore's files into place, in one call. False for each that could not be moved.
    AsyncFunction("moveFiles") { (from: [String], to: [String]) -> [Bool] in
      zip(from, to).map { Files.moveInto($0, $1) }
    }
    .runOnQueue(FileJob.queue)

    // The encrypted backup file (Backup.swift).
    AsyncFunction("backupWrite") {
      (destPath: String, passphrase: String, names: [String], paths: [String]) -> [String: Any] in
      FileJob.run("backup") { job in
        FileJob.result {
          [
            "files": try Backup.write(
              dest: destPath, passphrase: passphrase, entries: Array(zip(names, paths)), job: job)
          ]
        }
      }
    }
    .runOnQueue(FileJob.queue)

    AsyncFunction("backupRead") {
      (srcPath: String, passphrase: String, destDir: String) -> [String: Any] in
      FileJob.run("restore") { job in
        FileJob.result {
          [
            "files": try Backup.read(
              src: srcPath, passphrase: passphrase, destDir: destDir, job: job)
          ]
        }
      }
    }
    .runOnQueue(FileJob.queue)

    // The offline place-name pack bundled with the app (see geo-pack.ts).
    Function("geoPack") { () -> Data? in
      let bundles = [Bundle.main, Bundle(for: SidekickNativeModule.self)]
      for b in bundles {
        if let url = b.url(forResource: "SidekickGeo", withExtension: "bundle"),
          let geo = Bundle(url: url),
          let file = geo.url(forResource: "places500", withExtension: "bin")
        {
          return try? Data(contentsOf: file, options: .mappedIfSafe)
        }
      }
      return nil
    }

    // --- Downloads: the transfer itself is expo-file-system's background URLSession (JS). ---
    Function("downloadPartBytes") { (destPath: String) -> Double in Files.size(destPath + ".part") }

    // Hashing GBs takes seconds, so it runs off the JS thread.
    AsyncFunction("downloadFinish") { (destPath: String, sha256: String) throws -> Bool in
      try Files.finishDownload(destPath, sha256)
    }

    // --- Chat model ---
    AsyncFunction("llmLoad") { (candidates: [[String: String]], promise: Promise) in
      Task {
        do {
          promise.resolve(try await Models.loadLlm(candidates))
        } catch {
          promise.reject("ERR_LLM", error.localizedDescription)
        }
      }
    }

    AsyncFunction("llmGenerate") {
      [weak self] (requestId: String, prompt: String, imagePath: String?, opts: [String: Any]?, promise: Promise) in
      Task {
        do {
          let stats = try await Llm.shared.generate(
            prompt: prompt, imagePath: imagePath, opts: opts ?? [:]
          ) { [weak self] text in
            self?.sendEvent("onLlmText", ["requestId": requestId, "text": text])
          }
          promise.resolve(stats)
        } catch {
          promise.reject("ERR_LLM", error.localizedDescription)
        }
      }
    }

    Function("llmIsLoaded") { () -> Bool in LlmState.shared.loaded }

    // Whether the chat model and the embedder can't be in memory together now (MemoryBudget).
    Function("modelsMustBeAlone") { () -> Bool in MemoryBudget.mustBeAlone() }

    Function("llmSetTuning") { (t: [String: Any]) in
      var tuning = LlmTuning()
      tuning.threads = (t["threads"] as? NSNumber)?.intValue
      tuning.speculative = t["speculative"] as? String
      if let v = (t["visualTokenBudget"] as? NSNumber)?.intValue { tuning.visualTokenBudget = v }
      tuning.maxTokens = (t["maxTokens"] as? NSNumber)?.intValue
      if let v = (t["maxImageEdge"] as? NSNumber)?.intValue { tuning.maxImageEdge = v }
      let next = tuning
      Task { await Llm.shared.setTuning(next) }
    }

    AsyncFunction("llmPrepare") { (system: String?, turns: [[String: Any]]?, promise: Promise) in
      Task { promise.resolve(await Llm.shared.prepare(system, turns: turns)) }
    }

    Function("llmCancel") { LlmState.shared.cancel() }

    // Synchronous like Android: the undo must land before the next question is sent.
    Function("llmUndoLast") { () -> Bool in
      let done = DispatchSemaphore(value: 0)
      let result = UndoResult()
      Task {
        result.value = await Llm.shared.undoLast()
        done.signal()
      }
      _ = done.wait(timeout: .now() + 2)
      return result.value
    }

    AsyncFunction("llmUnload") { (promise: Promise) in
      Task {
        await Models.unloadLlm()
        promise.resolve(nil)
      }
    }

    // --- Memory search vectors ---
    AsyncFunction("embed") { (modelPath: String, texts: [String], dims: Int, promise: Promise) in
      Task {
        do {
          promise.resolve(try await Models.embed(modelPath, texts, dims))
        } catch {
          promise.reject("ERR_EMBED", error.localizedDescription)
        }
      }
    }

    AsyncFunction("embedImages") { (modelPath: String, photos: [String], dims: Int, promise: Promise) in
      Task {
        do {
          promise.resolve(try await Models.embedImages(modelPath, photos, dims))
        } catch {
          promise.reject("ERR_EMBED", error.localizedDescription)
        }
      }
    }

    // Phone search: a small copy of an allowed photo with its date and place (Gallery.swift).
    AsyncFunction("galleryPrepare") { (ref: String, maxEdge: Int, outPath: String, promise: Promise) in
      Task {
        promise.resolve(await Gallery.prepare(ref, maxEdge: maxEdge, outPath: outPath))
      }
    }

    AsyncFunction("embedUnload") { (promise: Promise) in
      Task {
        await Models.unloadEmbedder()
        promise.resolve(nil)
      }
    }

    // --- Photo text, codes, PDFs (Vision / PDFKit; the model paths are not needed here) ---
    // The Ask screen camera's lenses, zoom, focus and brightness (AskCamera.swift).
    AsyncFunction("askCameraInfo") { (front: Bool, lens: String) -> [String: Any]? in
      AskCamera.abilities(front: front, lens: lens)
    }

    AsyncFunction("askCameraApply") {
      (front: Bool, lens: String, zoom: Double, exposure: Int, steps: Int) -> Bool in
      AskCamera.apply(front: front, lens: lens, zoom: zoom, exposure: exposure, steps: steps)
    }

    AsyncFunction("askCameraFocus") { (front: Bool, lens: String, x: Double, y: Double) -> Bool in
      AskCamera.focus(front: front, lens: lens, x: x, y: y)
    }

    // --- A photo's size and a part of it at full detail (closer-look.ts) ---
    Function("imageSize") { (path: String) -> [String: Any]? in
      VisionText.size(path).map { ["width": $0.0, "height": $0.1] }
    }

    AsyncFunction("imageRegion") {
      (path: String, x: Double, y: Double, w: Double, h: Double, maxEdge: Int, outPath: String)
        -> [String: Any]? in
      VisionText.region(path, x: x, y: y, w: w, h: h, maxEdge: maxEdge, outPath: outPath)
    }

    AsyncFunction("ocrPhoto") {
      (_: String, _: String, _: String, photoPath: String) throws -> [String: Any] in
      let t0 = Date()
      let lines = try VisionText.readPhoto(photoPath)
      return [
        "lines": lines.map { $0.text },
        "scores": lines.map { Double($0.score) },
        "ms": Date().timeIntervalSince(t0) * 1000,
      ]
    }

    AsyncFunction("ocrUnload") {}

    AsyncFunction("scanCodes") { (path: String) throws -> String in try VisionText.scanCodes(path) }

    // The live camera while Sidekick is in front (LiveCamera.swift): its newest frames answer
    // "what do you see?" and feed camera watches. No video and nothing in the background.
    Function("cameraStart") { (config: [String: Any]?) -> Bool in LiveCamera.shared.start(config) }
    Function("cameraConfigure") { (config: [String: Any]?) in LiveCamera.shared.configure(config) }
    Function("cameraStop") { LiveCamera.shared.stop() }
    Function("cameraPause") { (paused: Bool) in LiveCamera.shared.pause(paused) }
    Function("cameraStatus") { () -> [String: Any] in LiveCamera.shared.status() }
    Function("cameraLatestFrames") { (n: Int) -> [[String: Any]] in LiveCamera.shared.latest(n) }
    // What the live camera kept as memories while in front (journal lines, as LiveCapture.kt's).
    Function("cameraFramesDrain") { (max: Int?) -> [String] in LiveCamera.shared.drain(max) }

    // A photo of a page as a scanned page (PageScan.swift; the corners are found in JS).
    AsyncFunction("pageGray") { (path: String, maxEdge: Int) throws -> [String: Any] in
      try PageScan.gray(path, maxEdge: maxEdge)
    }

    // `numbers`: the four corners (x, y as fractions, clockwise from the top left), then the
    // page's width and height, the black and white brightness, and the largest edge.
    AsyncFunction("pageStraighten") {
      (path: String, numbers: [Double], outPath: String) throws -> [String: Any] in
      guard numbers.count == 13 else {
        throw NSError(
          domain: "PageScan", code: 2,
          userInfo: [NSLocalizedDescriptionKey: "thirteen numbers needed"])
      }
      return try PageScan.straighten(
        path, quad: Array(numbers[0..<8]), outWidth: Int(numbers[8]), outHeight: Int(numbers[9]),
        black: Int(numbers[10]), white: Int(numbers[11]), maxEdge: Int(numbers[12]),
        outPath: outPath)
    }

    // A picture from plain shapes (Draw.swift): a chart drawn from numbers worked out in JS.
    AsyncFunction("drawPicture") {
      (ops: String, width: Int, height: Int, outPath: String) throws -> String in
      try Draw.png(ops, width: width, height: height, outPath: outPath)
      return outPath
    }

    // A few still pictures from a video, evenly spread, for the chat model to describe.
    AsyncFunction("videoFrames") {
      (path: String, count: Int, outDir: String, maxEdge: Int, promise: Promise) in
      Task {
        do {
          promise.resolve(try await VideoFrames.extract(path, count, outDir, maxEdge))
        } catch {
          promise.reject("ERR_VIDEO", error.localizedDescription)
        }
      }
    }

    // A page that needs JavaScript: loaded in a browser view nobody sees, with nothing kept and
    // no way into the app, and its text handed back (PageRender.swift). Nil when it can't be shown.
    AsyncFunction("renderPage") {
      (url: String, userAgent: String, timeoutMs: Int, maxChars: Int, promise: Promise) in
      Task { @MainActor in
        promise.resolve(await PageRender.render(url, userAgent, timeoutMs, maxChars))
      }
    }

    // Stills at the given times of a video (the whole-video pass reads the text on screen).
    AsyncFunction("videoFramesAt") {
      (path: String, timesMs: [Double], outDir: String, maxEdge: Int, promise: Promise) in
      Task {
        do {
          promise.resolve(try await VideoFrames.extractAt(path, timesMs, outDir, maxEdge))
        } catch {
          promise.reject("ERR_VIDEO", error.localizedDescription)
        }
      }
    }

    // A page that needs JavaScript: loaded in a browser view nobody sees, with nothing kept and
    // no way into the app, and its text handed back (PageRender.swift). Nil when it can't be shown.
    AsyncFunction("renderPage") {
      (url: String, userAgent: String, timeoutMs: Int, maxChars: Int, promise: Promise) in
      Task { @MainActor in
        promise.resolve(await PageRender.render(url, userAgent, timeoutMs, maxChars))
      }
    }

    // A video the user gave a link to, read in a player nobody sees (VideoPlayer.swift): captions
    // and pictures, nothing downloaded. The app asks (step) and reads back (poll); the page never calls.
    AsyncFunction("videoPlayerStart") {
      (url: String, userAgent: String, script: String, timeoutMs: Int, promise: Promise) in
      Task { @MainActor in
        promise.resolve(await VideoPlayer.start(url, userAgent, script, timeoutMs))
      }
    }
    Function("videoPlayerStep") { (name: String, args: String) -> Bool in
      let ok = VideoPlayer.stepAllowed(name, args)
      if ok { Task { @MainActor in VideoPlayer.step(name, args) } }
      return ok
    }
    AsyncFunction("videoPlayerPoll") { (promise: Promise) in
      Task { @MainActor in promise.resolve(await VideoPlayer.poll()) }
    }
    Function("videoPlayerStop") { () -> Void in
      Task { @MainActor in VideoPlayer.stop() }
    }

    Function("pdfCanReadText") { () -> Bool in true }

    AsyncFunction("pdfPageText") { (uri: String, index: Int) -> [String: Any] in
      VisionText.pdfPageText(uri, index)
    }

    AsyncFunction("pdfPageOcr") {
      (uri: String, index: Int, _: String, _: String, _: String) throws -> [String: Any] in
      let t0 = Date()
      let lines = try VisionText.pdfPageOcr(uri, index)
      return ["lines": lines, "ms": Date().timeIntervalSince(t0) * 1000]
    }

    // --- Push-to-talk ---
    AsyncFunction("speechRequestAccess") { (promise: Promise) in
      PushToTalk.requestAccess { promise.resolve($0) }
    }

    AsyncFunction("speechWarmUp") { () -> Bool in PushToTalk.availableOffline() }

    Function("pttStart") { PushToTalk.shared.start() }

    // Interpreter (src/engine/interpreter.ts): one side's turn in that side's language.
    Function("interpretListen") { (tag: String) in PushToTalk.shared.start(tag) }

    AsyncFunction("interpretHeard") { (kind: String, dir: String, language: String, promise: Promise) in
      PushToTalk.shared.stop { result in
        switch result {
        case .success(let text): promise.resolve(text)
        case .failure(let e): promise.reject("ERR_SPEECH", e.localizedDescription)
        }
      }
    }

    // Can this language be heard offline on this iPhone (Apple's on-device speech)?
    Function("interpretCanHear") { (tag: String) -> Bool in PushToTalk.availableOffline(tag) }

    AsyncFunction("pttStop") { (promise: Promise) in
      PushToTalk.shared.stop { result in
        switch result {
        case .success(let text): promise.resolve(["text": text, "voice": NSNull()])
        case .failure(let e): promise.reject("ERR_SPEECH", e.localizedDescription)
        }
      }
    }

    // --- Device state ---
    Function("deviceState") { () -> [String: Any] in
      let device = UIDevice.current
      let level = device.batteryLevel
      let thermal: Int
      switch ProcessInfo.processInfo.thermalState {
      case .nominal: thermal = 0
      case .fair: thermal = 2
      case .serious: thermal = 3
      case .critical: thermal = 4
      @unknown default: thermal = 0
      }
      return [
        "thermalStatus": thermal,
        "batteryPct": level < 0 ? -1 : Int((level * 100).rounded()),
        "charging": device.batteryState == .charging || device.batteryState == .full,
        "lowMemory": os_proc_available_memory() < 300 * 1024 * 1024,
        "tempC": NSNull(),
      ]
    }

    // The Music app (Music.swift): play from the music library, control it, say what it plays.
    Function("musicStatus") { () -> String in Music.status() }
    AsyncFunction("musicRequest") { (promise: Promise) in
      Music.request { promise.resolve($0) }
    }
    AsyncFunction("musicPlay") { (query: String, promise: Promise) in
      DispatchQueue.main.async { Music.play(query) { promise.resolve($0) } }
    }
    Function("musicCommand") { (cmd: String, seconds: Double) -> Bool in
      var ok = false
      DispatchQueue.main.sync { ok = Music.command(cmd, seconds) }
      return ok
    }
    Function("musicNow") { () -> String? in
      var r: String?
      DispatchQueue.main.sync { r = Music.now() }
      return r
    }

    // HealthKit, read-only (Health.swift): one permission per kind of data, asked on first use.
    // Google sign-in (GoogleSignIn.swift): Apple's sign-in sheet on Google's page; answers with
    // the redirect address, "" when closed.
    AsyncFunction("googleAuthSession") { (url: String, scheme: String, promise: Promise) in
      GoogleSignIn.shared.start(url: url, scheme: scheme) { back, error in
        if let back = back {
          promise.resolve(back)
        } else {
          promise.reject("E_GOOGLE_AUTH", error ?? "Google sign-in failed")
        }
      }
    }
    // Photos and files to other people (Share.swift): each answers when its screen closes.
    Function("shareCapabilities") { () -> [String: Bool] in
      ["text": Share.canText(), "mail": Share.canMail()]
    }
    AsyncFunction("shareText") { (to: String?, body: String, paths: [String], promise: Promise) in
      Share.composeText(to: to, body: body, paths: paths) { promise.resolve($0) }
    }
    AsyncFunction("shareMail") {
      (to: String, subject: String, body: String, paths: [String], promise: Promise) in
      Share.composeMail(to: to, subject: subject, body: body, paths: paths) { promise.resolve($0) }
    }
    AsyncFunction("shareSheet") { (paths: [String], text: String, promise: Promise) in
      Share.sheet(paths: paths, text: text) { promise.resolve($0) }
    }

    Function("healthStatus") { () -> String in Health.status() }
    AsyncFunction("healthAllowed") { (type: String, promise: Promise) in
      Health.allowed(type) { promise.resolve($0) }
    }
    AsyncFunction("healthRequest") { (type: String, promise: Promise) in
      Health.request(type) { promise.resolve($0) }
    }
    AsyncFunction("healthRead") { (type: String, from: Double, to: Double, promise: Promise) in
      Health.read(type, from, to) { promise.resolve($0) }
    }

    // What the Share sheet's "Sidekick" left in the App Group folder (ShareInbox.swift).
    Function("shareTake") { () -> String? in ShareInbox.take() }

    // Apple Home (HomeKit.swift): the accessories, one write, a scene. Apple's permission sheet
    // shows on the first call that needs the homes.
    Function("homeKitStatus") { () -> String in HomeKit.shared.status() }
    AsyncFunction("homeKitList") { (promise: Promise) in
      HomeKit.shared.list { promise.resolve($0) }
    }
    AsyncFunction("homeKitWrite") { (id: String, name: String, value: Double, promise: Promise) in
      HomeKit.shared.write(id, name, value) { promise.resolve($0) }
    }
    AsyncFunction("homeKitRunScene") { (id: String, promise: Promise) in
      HomeKit.shared.runScene(id) { promise.resolve($0) }
    }

    // Sidekick's own memory now and its peak (the system's footprint counters for this app),
    // processor time and how long it has run: read when the user asks, and by the light sampler.
    Function("appStatus") { () -> [String: Any] in
      var info = task_vm_info_data_t()
      var count = mach_msg_type_number_t(MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<integer_t>.size)
      let kr = withUnsafeMutablePointer(to: &info) { ptr -> kern_return_t in
        ptr.withMemoryRebound(to: integer_t.self, capacity: Int(count)) {
          task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), $0, &count)
        }
      }
      let ok = kr == KERN_SUCCESS
      return [
        "rssBytes": ok ? Double(info.phys_footprint) : -1.0,
        "peakRssBytes": ok ? Double(info.ledger_phys_footprint_peak) : -1.0,
        "cpuMs": Double(clock()) * 1000.0 / Double(CLOCKS_PER_SEC),
        "upMs": (ProcessInfo.processInfo.systemUptime - SidekickNativeModule.startedAt) * 1000.0,
        "permissions": "[]",
        "installer": "",
      ]
    }

    // What iOS lets an app change of the phone itself: the torch and the screen brightness.
    // on: 1 / 0 / -1 toggle. Returns 1 on, 0 off, -1 when there is no torch or it is in use.
    Function("iosTorch") { (on: Int) -> Int in
      guard let device = AVCaptureDevice.default(for: .video), device.hasTorch else { return -1 }
      let want = on < 0 ? !device.isTorchActive : on == 1
      do {
        try device.lockForConfiguration()
        device.torchMode = want ? .on : .off
        device.unlockForConfiguration()
        return want ? 1 : 0
      } catch {
        return -1
      }
    }
    Function("iosBrightness") { () -> Int in
      let read = { () -> Double in Double(UIScreen.main.brightness) }
      let b = Thread.isMainThread ? read() : DispatchQueue.main.sync(execute: read)
      return Int((b * 100).rounded())
    }
    Function("iosSetBrightness") { (percent: Int) -> Bool in
      let value = CGFloat(min(100, max(1, percent))) / 100
      DispatchQueue.main.async { UIScreen.main.brightness = value }
      return true
    }

    // The iPhone's state, one part at a time, as JSON (PhoneStatus.swift): read when asked.
    Function("phoneStatus") { (part: String) -> String in PhoneStatus.read(part) }

    Function("headphonesOn") { () -> Bool in
      let worn: [AVAudioSession.Port] = [
        .headphones, .bluetoothA2DP, .bluetoothHFP, .bluetoothLE, .usbAudio, .carAudio,
      ]
      return AVAudioSession.sharedInstance().currentRoute.outputs.contains { worn.contains($0.portType) }
    }
  }

  /// When the module was created (about when the app started), on the system's uptime clock.
  static let startedAt = ProcessInfo.processInfo.systemUptime

  /// "iPhone14,4" (iPhone 13 mini).
  static func machine() -> String {
    var info = utsname()
    uname(&info)
    let bytes = Mirror(reflecting: info.machine).children.compactMap { $0.value as? Int8 }
    let raw = String(bytes: bytes.prefix { $0 != 0 }.map { UInt8(bitPattern: $0) }, encoding: .ascii)
    return raw ?? UIDevice.current.model
  }

  /// The chip from the model number: iPhone14,x = A15 … (each generation adds one).
  static func chip(_ machine: String) -> String {
    guard machine.hasPrefix("iPhone"),
      let major = Int(machine.dropFirst("iPhone".count).prefix { $0.isNumber }),
      major >= 11
    else { return "" }
    return "Apple A\(major + 1)"
  }
}

private final class UndoResult {
  var value = false
}


/// The background time iOS gave a running task (see "taskHoldBegin").
enum TaskHold {
  static var id: UIBackgroundTaskIdentifier = .invalid
  static func end() {
    if id == .invalid { return }
    UIApplication.shared.endBackgroundTask(id)
    id = .invalid
  }
}
