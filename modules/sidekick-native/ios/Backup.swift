import CommonCrypto
import CryptoKit
import Foundation
import Security

/// The encrypted backup file (Settings → Backup): the same bytes as Android's BackupFile.kt, so a
/// file made on one phone opens on the other. The format is described there.
enum Backup {
  static let format: UInt8 = 1
  static let iterations: UInt32 = 600_000
  static let chunk = 1 << 20
  private static let kdfPbkdf2Sha256: UInt8 = 1
  private static let tag = 16
  private static let headerSize = 49
  private static let magic = Data("SIDEKICK-BACKUP\n".utf8)
  private static let safeName =
    "^[A-Za-z0-9_-]+(\\.[A-Za-z0-9_-]+)*(/[A-Za-z0-9_-]+(\\.[A-Za-z0-9_-]+)*)*$"

  /// code: not-a-backup, newer, wrong-passphrase, damaged.
  struct Failure: Error {
    let code: String
  }

  private static func be<T: FixedWidthInteger>(_ v: T) -> Data {
    withUnsafeBytes(of: v.bigEndian) { Data($0) }
  }

  private static func number(_ d: Data) -> UInt64 {
    d.reduce(UInt64(0)) { ($0 << 8) | UInt64($1) }
  }

  private static func random(_ count: Int) throws -> Data {
    var bytes = [UInt8](repeating: 0, count: count)
    guard SecRandomCopyBytes(kSecRandomDefault, count, &bytes) == errSecSuccess else {
      throw Failure(code: "random")
    }
    return Data(bytes)
  }

  static func key(_ passphrase: String, _ salt: Data, _ rounds: UInt32) throws -> SymmetricKey {
    let saltBytes = [UInt8](salt)
    var derived = [UInt8](repeating: 0, count: 32)
    let status = CCKeyDerivationPBKDF(
      CCPBKDFAlgorithm(kCCPBKDF2), passphrase, passphrase.utf8.count, saltBytes, saltBytes.count,
      CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), rounds, &derived, derived.count)
    guard status == kCCSuccess else { throw Failure(code: "kdf") }
    return SymmetricKey(data: derived)
  }

  private static func nonce(_ prefix: Data, _ n: UInt32, _ last: Bool) throws -> AES.GCM.Nonce {
    var d = Data(prefix)
    d.append(be(n))
    d.append(UInt8(last ? 1 : 0))
    return try AES.GCM.Nonce(data: d)
  }

  /// Up to [count] bytes; fewer only at the end of the file.
  private static func readFully(_ h: FileHandle, _ count: Int) throws -> Data {
    var out = Data()
    while out.count < count {
      guard let more = try h.read(upToCount: count - out.count), !more.isEmpty else { break }
      out.append(more)
    }
    return out
  }

  /// Seals what is written to it in chunks; finish() writes the last chunk.
  private final class Sealer {
    let out: FileHandle
    let key: SymmetricKey
    let prefix: Data
    let aad: Data
    let size: Int
    var buf = Data()
    var n: UInt32 = 0

    init(out: FileHandle, key: SymmetricKey, prefix: Data, aad: Data, size: Int) {
      self.out = out
      self.key = key
      self.prefix = prefix
      self.aad = aad
      self.size = size
    }

    func write(_ d: Data) throws {
      var from = 0
      let bytes = Data(d)
      while from < bytes.count {
        // A full chunk is only written once more follows: the last one must be marked as last.
        if buf.count == size { try seal(last: false) }
        let take = min(bytes.count - from, size - buf.count)
        buf.append(bytes.subdata(in: from..<(from + take)))
        from += take
      }
    }

    private func seal(last: Bool) throws {
      let box = try AES.GCM.seal(
        buf, using: key, nonce: try Backup.nonce(prefix, n, last), authenticating: aad)
      try out.write(contentsOf: box.ciphertext)
      try out.write(contentsOf: box.tag)
      buf = Data()
      n += 1
    }

    func finish() throws {
      try seal(last: true)
    }
  }

  /// Opens the chunks one by one; fails on the first that doesn't verify.
  private final class Opener {
    let src: FileHandle
    let key: SymmetricKey
    let prefix: Data
    let aad: Data
    let record: Int
    var next: Data
    var plain = Data()
    var pos = 0
    var n: UInt32 = 0
    var done = false

    init(src: FileHandle, key: SymmetricKey, prefix: Data, aad: Data, size: Int) throws {
      self.src = src
      self.key = key
      self.prefix = prefix
      self.aad = aad
      self.record = size + Backup.tag
      self.next = try Backup.readFully(src, size + Backup.tag)
    }

    private func fill() throws -> Bool {
      if done { return false }
      let cur = Data(next)
      next = try Backup.readFully(src, record)
      let last = next.isEmpty
      guard cur.count >= Backup.tag else { throw Failure(code: "damaged") }
      do {
        let box = try AES.GCM.SealedBox(
          nonce: try Backup.nonce(prefix, n, last),
          ciphertext: cur.subdata(in: 0..<(cur.count - Backup.tag)),
          tag: cur.subdata(in: (cur.count - Backup.tag)..<cur.count))
        plain = Data(try AES.GCM.open(box, using: key, authenticating: aad))
      } catch {
        throw Failure(code: n == 0 ? "wrong-passphrase" : "damaged")
      }
      pos = 0
      n += 1
      done = last
      return true
    }

    /// Up to [max] bytes; nil at the end.
    func some(_ max: Int) throws -> Data? {
      while pos == plain.count {
        if try !fill() { return nil }
      }
      let take = min(max, plain.count - pos)
      let d = plain.subdata(in: pos..<(pos + take))
      pos += take
      return d
    }

    /// Exactly [count] bytes, or the file is cut short.
    func exactly(_ count: Int) throws -> Data {
      var out = Data()
      while out.count < count {
        guard let more = try some(count - out.count) else { throw Failure(code: "damaged") }
        out.append(more)
      }
      return out
    }
  }

  /// Writes [entries] (name in the backup, path on the phone) into [dest], sealed with
  /// [passphrase]. A file that is gone is left out. Returns how many files went in.
  static func write(dest: String, passphrase: String, entries: [(String, String)]) throws -> Int {
    for (name, _) in entries
    where name.range(of: safeName, options: .regularExpression) == nil {
      throw Failure(code: "bad-name")
    }
    let fm = FileManager.default
    let salt = try random(16)
    let prefix = try random(7)
    var header = Data(magic)
    header.append(format)
    header.append(kdfPbkdf2Sha256)
    header.append(be(iterations))
    header.append(salt)
    header.append(prefix)
    header.append(be(UInt32(chunk)))
    let to = URL(fileURLWithPath: dest)
    try fm.createDirectory(at: to.deletingLastPathComponent(), withIntermediateDirectories: true)
    if fm.fileExists(atPath: dest) { try fm.removeItem(at: to) }
    guard fm.createFile(atPath: dest, contents: nil) else { throw Failure(code: "write") }
    var count = 0
    do {
      let out = try FileHandle(forWritingTo: to)
      defer { try? out.close() }
      try out.write(contentsOf: header)
      let sealer = Sealer(
        out: out, key: try key(passphrase, salt, iterations), prefix: prefix, aad: header,
        size: chunk)
      for (name, path) in entries where Files.isFile(path) {
        let attrs = try fm.attributesOfItem(atPath: path)
        let size = (attrs[.size] as? NSNumber)?.uint64Value ?? 0
        let nameBytes = Data(name.utf8)
        try sealer.write(be(UInt16(nameBytes.count)))
        try sealer.write(nameBytes)
        try sealer.write(be(size))
        // Exactly [size] bytes, also if the file grows or shrinks while it is read.
        var left = size
        let input = try FileHandle(forReadingFrom: URL(fileURLWithPath: path))
        defer { try? input.close() }
        while left > 0 {
          let want = Int(min(left, UInt64(1 << 18)))
          let piece: Data? = try autoreleasepool { try input.read(upToCount: want) }
          guard let data = piece, !data.isEmpty else { break }
          try sealer.write(data)
          left -= UInt64(data.count)
        }
        while left > 0 {
          let pad = Int(min(left, UInt64(1 << 18)))
          try sealer.write(Data(count: pad))
          left -= UInt64(pad)
        }
        count += 1
      }
      try sealer.write(be(UInt16(0)))
      try sealer.finish()
    } catch {
      try? fm.removeItem(at: to)
      throw error
    }
    return count
  }

  /// Opens [src] with [passphrase] and writes its files under [destDir]. Every chunk is
  /// verified; on any failure [destDir] is removed. Returns the file count.
  static func read(src: String, passphrase: String, destDir: String) throws -> Int {
    let fm = FileManager.default
    let root = URL(fileURLWithPath: destDir, isDirectory: true).standardizedFileURL
    var count = 0
    do {
      let input = try FileHandle(forReadingFrom: URL(fileURLWithPath: src))
      defer { try? input.close() }
      let header = try readFully(input, headerSize)
      guard header.count == headerSize, header.subdata(in: 0..<16) == magic else {
        throw Failure(code: "not-a-backup")
      }
      let fileFormat = header[16]
      let kdf = header[17]
      let rounds = UInt32(number(header.subdata(in: 18..<22)))
      let salt = header.subdata(in: 22..<38)
      let prefix = header.subdata(in: 38..<45)
      let size = Int(number(header.subdata(in: 45..<49)))
      if fileFormat > format || kdf != kdfPbkdf2Sha256 { throw Failure(code: "newer") }
      if fileFormat < 1 || rounds < 1 || rounds > 10_000_000 || size < 1 || size > (1 << 26) {
        throw Failure(code: "not-a-backup")
      }
      try fm.createDirectory(at: root, withIntermediateDirectories: true)
      let opener = try Opener(
        src: input, key: try key(passphrase, salt, rounds), prefix: prefix, aad: header, size: size)
      while true {
        let nameLen = Int(number(try opener.exactly(2)))
        if nameLen == 0 { break }
        guard let name = String(data: try opener.exactly(nameLen), encoding: .utf8),
          name.range(of: safeName, options: .regularExpression) != nil
        else { throw Failure(code: "damaged") }
        var left = number(try opener.exactly(8))
        let target = root.appendingPathComponent(name).standardizedFileURL
        guard target.path.hasPrefix(root.path + "/") else { throw Failure(code: "damaged") }
        try fm.createDirectory(
          at: target.deletingLastPathComponent(), withIntermediateDirectories: true)
        guard fm.createFile(atPath: target.path, contents: nil) else {
          throw Failure(code: "write")
        }
        let out = try FileHandle(forWritingTo: target)
        defer { try? out.close() }
        while left > 0 {
          let want = Int(min(left, UInt64(1 << 18)))
          let data: Data = try autoreleasepool { try opener.exactly(want) }
          try out.write(contentsOf: data)
          left -= UInt64(data.count)
        }
        count += 1
      }
      // Nothing may follow the end mark, and the last chunk must have been the marked one.
      if try opener.some(1) != nil { throw Failure(code: "damaged") }
    } catch {
      try? fm.removeItem(at: root)
      throw error
    }
    return count
  }

  /// For JS: ["ok": true, "files": n] or ["ok": false, "code": why].
  static func result(_ work: () throws -> Int) -> [String: Any] {
    do {
      return ["ok": true, "files": try work()]
    } catch let f as Failure {
      return ["ok": false, "code": f.code]
    } catch {
      return ["ok": false, "code": "io"]
    }
  }
}
