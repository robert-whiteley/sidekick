// The iPhone side's file work (modules/sidekick-native/ios: ExportZip, Backup, Files), run on a Mac with
// made-up files: scripts/ios-files-check/run.sh. The zip it leaves is then opened by other tools.
import Foundation

/// Files.swift names it; the wipe is not run here.
enum ShareInbox {
  static func clear() -> Bool { true }
}

let fm = FileManager.default
let dir = CommandLine.arguments[1]
let count = 5500

func check(_ ok: Bool, _ what: String) {
  print("\(ok ? "ok" : "FAILED"): \(what)")
  if !ok { exit(1) }
}

func bytes(_ n: Int) -> Data { Data((0..<(2000 + n % 500)).map { UInt8(truncatingIfNeeded: $0 &* n) }) }

func seconds(_ work: () throws -> Void) rethrows -> Double {
  let t = Date()
  try work()
  return Date().timeIntervalSince(t)
}

func list(_ path: String) -> [String] { ((try? fm.contentsOfDirectory(atPath: path)) ?? []).sorted() }

let from = dir + "/thumbs"
for n in 0..<count {
  let hour = "\(from)/h\(n / 100)"
  if n % 100 == 0 { try fm.createDirectory(atPath: hour, withIntermediateDirectories: true) }
  try bytes(n).write(to: URL(fileURLWithPath: "\(hour)/\(n).jpg"))
}
let json = dir + "/memory.json"
try Data("{\"note\":\"h\u{e9}ron\"}".utf8).write(to: URL(fileURLWithPath: json))
let out = dir + "/out put"
let folder = URL(fileURLWithPath: out, isDirectory: true).absoluteString

func export(_ job: FileJob) -> [String: Any] {
  FileJob.result {
    try ExportZip.run(
      folder: folder, name: "Export.zip",
      files: [("memory.json", json), ("photos/h\u{e9}ron.jpg", from + "/h0/7.jpg"), ("gone.jpg", dir + "/gone")],
      dirs: [("thumbs", from), ("video", dir + "/none")], job)
  }
}

var made: [String: Any] = [:]
let exported = seconds { made = export(FileJob()) }
print(String(format: "export of %d files: %.1f s", count, exported))
check(made["ok"] as? Bool == true && made["files"] as? Int == count + 2, "every file is in the zip")
check(made["missing"] as? Int == 1, "a file that is gone is counted")
check(exported < 30, "in seconds")
check(list(out) == ["Export.zip"], "under its own name, nothing beside it")

let stopped = FileJob()
stopped.stop()
check(export(stopped)["code"] as? String == "stopped" && list(out) == ["Export.zip"], "a stop leaves nothing")
let full = FileJob.result {
  ["name": try SaveTo.save(URL(fileURLWithPath: out), "Full.zip", needs: UInt64.max, FileJob()) { _ in }]
}
check(full["code"] as? String == "no-space" && list(out) == ["Export.zip"], "a full storage is said, nothing is left")

// Past 4 GB: one file that is bigger, and one that starts after it.
let big = dir + "/big.mov"
fm.createFile(atPath: big, contents: nil)
let handle = try FileHandle(forWritingTo: URL(fileURLWithPath: big))
try handle.truncate(atOffset: 5 << 30)
try handle.close()
let wide = FileJob.result {
  try ExportZip.run(
    folder: URL(fileURLWithPath: dir, isDirectory: true).absoluteString, name: "Big.zip",
    files: [("video/big.mov", big), ("memory.json", json)], dirs: [], FileJob())
}
check(wide["files"] as? Int == 2, "a zip of more than 4 GB")

let file = dir + "/x.sidekick"
let entries = (0..<count).map { ("f/\($0)", "\(from)/h\($0 / 100)/\($0).jpg") }
var moved = 0
let restored = try seconds {
  let job = FileJob()
  check(try Backup.write(dest: file, passphrase: "pw", entries: entries, job: job) == count, "backup written")
  check(try Backup.read(src: file, passphrase: "pw", destDir: dir + "/opened", job: job) == count, "backup opened")
  for n in 0..<count where Files.moveInto("\(dir)/opened/f/\(n)", "\(dir)/phone/photos/\(n).jpg") { moved += 1 }
}
print(String(format: "backup and restore of %d files: %.1f s", count, restored))
check(moved == count && restored < 30, "restored in seconds")
check(try Data(contentsOf: URL(fileURLWithPath: "\(dir)/phone/photos/4321.jpg")) == bytes(4321), "a restored file is the same")
