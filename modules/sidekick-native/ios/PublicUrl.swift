import Foundation

/// Which web addresses the on-device page reader may load: ordinary public ones only. The same
/// rule as `readableUrl` in src/web/page-logic.ts and PublicUrl.kt, so a page can't reach into
/// the home or office network however the address is written.
enum PublicUrl {
  static func ok(_ url: String) -> Bool {
    let s = url.trimmingCharacters(in: .whitespacesAndNewlines)
    let lower = s.lowercased()
    let rest: Substring
    if lower.hasPrefix("https://") {
      rest = s.dropFirst(8)
    } else if lower.hasPrefix("http://") {
      rest = s.dropFirst(7)
    } else {
      return false
    }
    let authority = rest.prefix { $0 != "/" && $0 != "?" && $0 != "#" }
    if authority.contains("@") { return false }
    var host = String(authority).lowercased()
    if let colon = host.lastIndex(of: ":") {
      let port = host[host.index(after: colon)...]
      if port.allSatisfy({ $0.isASCII && $0.isNumber }) { host = String(host[..<colon]) }
    }
    while host.hasSuffix(".") { host.removeLast() }
    if host.isEmpty { return false }
    let notAName: Set<Character> = ["[", "]", "%", "\\", ",", ";", "(", ")", ":"]
    if host.contains(where: { $0.isWhitespace || notAName.contains($0) }) { return false }
    if host == "localhost" { return false }
    for inner in ["local", "internal", "localhost", "lan", "home", "corp", "intranet"] {
      if host.hasSuffix("." + inner) { return false }
    }
    let parts = host.split(separator: ".", omittingEmptySubsequences: false).map { String($0) }
    if parts.count < 2 || parts.contains(where: { $0.isEmpty }) { return false }
    let last = parts[parts.count - 1]
    let allDigits = last.allSatisfy { $0.isASCII && $0.isNumber }
    let hex = last.hasPrefix("0x") && last.count > 2
      && last.dropFirst(2).allSatisfy { $0.isASCII && $0.isHexDigit }
    // A host whose last part is a number is an IP address: only a plain public dotted quad.
    if allDigits || hex {
      if parts.count != 4 { return false }
      var n: [Int] = []
      for p in parts {
        let digits = p.allSatisfy { $0.isASCII && $0.isNumber }
        if !digits || p.count > 3 || (p.count > 1 && p.hasPrefix("0")) { return false }
        guard let v = Int(p), v <= 255 else { return false }
        n.append(v)
      }
      let a = n[0]
      let b = n[1]
      if a == 0 || a == 10 || a == 127 || a >= 224 { return false }
      if a == 192 && b == 168 { return false }
      if a == 169 && b == 254 { return false }
      if a == 172 && b >= 16 && b <= 31 { return false }
      if a == 100 && b >= 64 && b <= 127 { return false }
    }
    return true
  }
}
