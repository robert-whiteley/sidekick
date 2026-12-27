import Foundation
import zlib

/// A long piece of file work (the export, a backup, a restore): how far it is and whether the person
/// asked to stop it. The same as Android's FileJob.kt.
final class FileJob {
  struct Stopped: Error {}
  struct NoSpace: Error {}

  private static let lock = NSLock()
  private static var jobs: [String: FileJob] = [:]

  /// File work has a queue of its own, one job at a time: on the one every module's async call
  /// shares, minutes of copying would hold up all the others.
  static let queue = DispatchQueue(label: "sidekick.file-jobs", qos: .userInitiated)

  private var doneCount = 0
  private var totalCount = 0
  private var stopped = false

  private static func locked<T>(_ work: () -> T) -> T {
    lock.lock()
    defer { lock.unlock() }
    return work()
  }

  static func find(_ name: String) -> FileJob? { locked { jobs[name] } }

  static func run<T>(_ name: String, _ work: (FileJob) throws -> T) rethrows -> T {
    let job = FileJob()
    locked { jobs[name] = job }
    defer { locked { if jobs[name] === job { jobs[name] = nil } } }
    return try work(job)
  }

  var progress: [String: Int] { FileJob.locked { ["done": doneCount, "total": totalCount] } }

  func setTotal(_ n: Int) { FileJob.locked { totalCount = n } }

  func stop() { FileJob.locked { stopped = true } }

  /// Called between pieces of the work, a few hundred kB apart at most, so a stop is quick.
  func check() throws {
    if FileJob.locked({ stopped }) { throw Stopped() }
  }

  /// One more file is done.
  func step() throws {
    FileJob.locked { doneCount += 1 }
    try check()
  }

  /// Why [error] ended the work, for JS.
  static func code(_ error: Error) -> String {
    if error is Stopped { return "stopped" }
    if error is NoSpace { return "no-space" }
    if let f = error as? Backup.Failure { return f.code }
    var e: NSError? = error as NSError
    while let now = e {
      if now.domain == NSCocoaErrorDomain && now.code == NSFileWriteOutOfSpaceError { return "no-space" }
      if now.domain == NSPOSIXErrorDomain && now.code == Int(ENOSPC) { return "no-space" }
      e = now.userInfo[NSUnderlyingErrorKey] as? NSError
    }
    return "io"
  }

  /// For JS: what [work] made with ["ok": true], or ["ok": false, "code": why].
  static func result(_ work: () throws -> [String: Any]) -> [String: Any] {
    do {
      var out = try work()
      out["ok"] = true
      return out
    } catch {
      return ["ok": false, "code": code(error)]
    }
  }
}

/// One file into a folder, under a name that ends in ".part" until all of it is there: whatever ends
/// the work, no part of a file looks like a whole one (Android: SaveTo.kt).
enum SaveTo {
  /// The folder picker's folder stays open to the app until the app ends (expo-file-system asks for
  /// it when it is picked), so its address is enough.
  static func folder(_ uri: String) throws -> URL {
    guard let url = URL(string: uri), url.isFileURL else { throw CocoaError(.fileNoSuchFile) }
    return url
  }

  private static func unused(_ dir: URL, _ name: String) -> URL {
    let first = dir.appendingPathComponent(name)
    let ext = first.pathExtension
    let base = first.deletingPathExtension().lastPathComponent
    var url = first
    var n = 1
    while FileManager.default.fileExists(atPath: url.path) {
      url = dir.appendingPathComponent("\(base) (\(n)).\(ext)")
      n += 1
    }
    return url
  }

  /// Writes with [write] and returns the name the file got; on any failure nothing is left.
  static func save(
    _ dir: URL, _ name: String, needs: UInt64, _ job: FileJob, _ write: (FileHandle) throws -> Void
  ) throws -> String {
    let fm = FileManager.default
    try job.check()
    try fm.createDirectory(at: dir, withIntermediateDirectories: true)
    let free = try? fm.attributesOfFileSystem(forPath: dir.path)[.systemFreeSize] as? NSNumber
    if let free, free.uint64Value > 0, free.uint64Value < needs { throw FileJob.NoSpace() }
    let part = unused(dir, name + ".part")
    guard fm.createFile(atPath: part.path, contents: nil) else { throw CocoaError(.fileWriteUnknown) }
    do {
      let out = try FileHandle(forWritingTo: part)
      do {
        try write(out)
        try out.synchronize()
        try out.close()
      } catch {
        try? out.close()
        throw error
      }
      try job.check()
      let to = unused(dir, name)
      try fm.moveItem(at: part, to: to)
      return to.lastPathComponent
    } catch {
      try? fm.removeItem(at: part)
      throw error
    }
  }

  /// Copies [src] as it is, counting in MB (JS shows how much of it is done).
  static func copy(_ src: String, _ out: FileHandle, _ job: FileJob) throws {
    job.setTotal(Int(Files.size(src)) >> 20 + 1)
    let input = try FileHandle(forReadingFrom: URL(fileURLWithPath: src))
    defer { try? input.close() }
    while true {
      let more: Bool = try autoreleasepool {
        guard let piece = try input.read(upToCount: 1 << 20), !piece.isEmpty else { return false }
        try out.write(contentsOf: piece)
        return true
      }
      if !more { return }
      try job.step()
    }
  }
}

/// "Export everything" as one ordinary zip, written straight to where it goes (Android: ExportZip.kt).
/// iOS has no call that writes a zip piece by piece (its file coordinator first needs a copy of
/// everything), so the format is written here: every file as it is, uncompressed (pictures, sound and
/// video are compressed already), with the 64-bit fields where a file, or the zip, passes 4 GB.
enum ExportZip {
  struct Entry {
    let name: String
    let path: String
  }

  private static let piece = 1 << 18
  private static let max32 = UInt64(UInt32.max)

  private final class Writer {
    let out: FileHandle
    var at: UInt64 = 0
    /// The list at the end of the zip, built as files go in (about 100 bytes a file).
    var list = Data()
    var count: UInt64 = 0

    init(_ out: FileHandle) { self.out = out }

    func write(_ d: Data) throws {
      try out.write(contentsOf: d)
      at += UInt64(d.count)
    }
  }

  private static func le<T: FixedWidthInteger>(_ v: T) -> Data {
    withUnsafeBytes(of: v.littleEndian) { Data($0) }
  }

  private static func dosTime(_ date: Date) -> UInt32 {
    var cal = Calendar(identifier: .gregorian)
    cal.timeZone = .current
    let c = cal.dateComponents([.year, .month, .day, .hour, .minute, .second], from: date)
    let year = min(max((c.year ?? 1980) - 1980, 0), 127)
    let day = UInt32(year << 9 | (c.month ?? 1) << 5 | (c.day ?? 1))
    let time = UInt32((c.hour ?? 0) << 11 | (c.minute ?? 0) << 5 | (c.second ?? 0) / 2)
    return day << 16 | time
  }

  /// The part both headers of a file share: flags (names are UTF-8), stored, time, checksum, sizes.
  private static func common(
    wide: Bool, time: UInt32, crc: UInt32, size: UInt64, name: Data, extra: Int
  ) -> Data {
    var d = le(UInt16(wide ? 45 : 20))
    d.append(le(UInt16(0x0800)))
    d.append(le(UInt16(0)))
    d.append(le(time))
    d.append(le(crc))
    let shown = wide ? UInt32.max : UInt32(size)
    d.append(le(shown))
    d.append(le(shown))
    d.append(le(UInt16(name.count)))
    d.append(le(UInt16(extra)))
    return d
  }

  private static func localHeader(wide: Bool, time: UInt32, crc: UInt32, size: UInt64, name: Data)
    -> Data
  {
    var d = le(UInt32(0x0403_4b50))
    d.append(common(wide: wide, time: time, crc: crc, size: size, name: name, extra: wide ? 20 : 0))
    d.append(name)
    if wide {
      d.append(le(UInt16(1)))
      d.append(le(UInt16(16)))
      d.append(le(size))
      d.append(le(size))
    }
    return d
  }

  /// False when the file could not be read to its end; a failure to write is thrown.
  private static func add(_ e: Entry, _ to: Writer, _ job: FileJob) throws -> Bool? {
    guard Files.isFile(e.path),
      let input = try? FileHandle(forReadingFrom: URL(fileURLWithPath: e.path))
    else { return nil }
    defer { try? input.close() }
    let attrs = try? FileManager.default.attributesOfItem(atPath: e.path)
    let expected = (attrs?[.size] as? NSNumber)?.uint64Value ?? 0
    let time = dosTime(attrs?[.modificationDate] as? Date ?? Date())
    let name = Data(e.name.utf8)
    let wide = expected >= max32
    let start = to.at
    try to.write(localHeader(wide: wide, time: time, crc: 0, size: 0, name: name))
    var crc: uLong = crc32(0, nil, 0)
    var size: UInt64 = 0
    var whole = true
    // No more than was there at the start, also when the file still grows.
    while size < expected {
      let more: Bool = try autoreleasepool {
        let read: Data?
        do {
          read = try input.read(upToCount: Int(min(UInt64(piece), expected - size)))
        } catch {
          whole = false
          return false
        }
        guard let d = read, !d.isEmpty else { return false }
        crc = d.withUnsafeBytes { p in
          crc32(crc, p.bindMemory(to: Bytef.self).baseAddress, uInt(d.count))
        }
        try to.write(d)
        size += UInt64(d.count)
        return true
      }
      if !more { break }
      try job.check()
    }
    // The checksum and size are known now: the header is written again in its place.
    let sum = UInt32(truncatingIfNeeded: crc)
    try to.out.seek(toOffset: start)
    try to.out.write(
      contentsOf: localHeader(wide: wide, time: time, crc: sum, size: size, name: name))
    try to.out.seek(toOffset: to.at)

    let far = start >= max32
    var extra = Data()
    if wide {
      extra.append(le(size))
      extra.append(le(size))
    }
    if far { extra.append(le(start)) }
    to.list.append(le(UInt32(0x0201_4b50)))
    to.list.append(le(UInt16(45)))
    to.list.append(
      common(
        wide: wide, time: time, crc: sum, size: size, name: name,
        extra: extra.isEmpty ? 0 : extra.count + 4))
    to.list.append(Data(count: 10))
    to.list.append(le(far ? UInt32.max : UInt32(start)))
    to.list.append(name)
    if !extra.isEmpty {
      to.list.append(le(UInt16(1)))
      to.list.append(le(UInt16(extra.count)))
      to.list.append(extra)
    }
    to.count += 1
    return whole
  }

  private static func finish(_ to: Writer) throws {
    let start = to.at
    let size = UInt64(to.list.count)
    try to.write(to.list)
    if to.count >= 0xffff || start >= max32 || size >= max32 {
      let end64 = to.at
      var d = le(UInt32(0x0606_4b50))
      d.append(le(UInt64(44)))
      d.append(le(UInt16(45)))
      d.append(le(UInt16(45)))
      d.append(Data(count: 8))
      d.append(le(to.count))
      d.append(le(to.count))
      d.append(le(size))
      d.append(le(start))
      d.append(le(UInt32(0x0706_4b50)))
      d.append(le(UInt32(0)))
      d.append(le(end64))
      d.append(le(UInt32(1)))
      try to.write(d)
    }
    let shown = UInt16(min(to.count, 0xffff))
    var d = le(UInt32(0x0605_4b50))
    d.append(Data(count: 4))
    d.append(le(shown))
    d.append(le(shown))
    d.append(le(UInt32(min(size, max32))))
    d.append(le(UInt32(min(start, max32))))
    d.append(le(UInt16(0)))
    try to.write(d)
  }

  /// Every file under [dir], as "<prefix>/<path in it>", one at a time.
  private static func each(_ prefix: String, _ dir: String, _ use: (Entry) throws -> Void) throws {
    guard let walk = FileManager.default.enumerator(atPath: dir) else { return }
    while let rel = walk.nextObject() as? String {
      let path = dir + "/" + rel
      if Files.isFile(path) { try use(Entry(name: prefix + "/" + rel, path: path)) }
    }
  }

  static func run(
    folder: String, name: String, files: [(String, String)], dirs: [(String, String)], _ job: FileJob
  ) throws -> [String: Any] {
    func all(_ use: (Entry) throws -> Void) throws {
      for (n, p) in files { try use(Entry(name: n, path: p)) }
      for (n, d) in dirs { try each(n, d, use) }
    }
    var total = 0
    var bytes: UInt64 = 0
    try all { e in
      total += 1
      bytes += UInt64(Files.size(e.path))
      try job.check()
    }
    job.setTotal(total)
    var made = 0
    var missing = 0
    let got = try SaveTo.save(try SaveTo.folder(folder), name, needs: bytes, job) { out in
      let to = Writer(out)
      try all { e in
        try job.check()
        let whole = try add(e, to, job)
        if whole != nil { made += 1 }
        if whole != true { missing += 1 }
        try job.step()
      }
      try finish(to)
    }
    return ["name": got, "files": made, "missing": missing]
  }
}
