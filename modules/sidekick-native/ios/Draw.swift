import UIKit

/// Draws a picture from a list of plain shapes (src/files/draw-ops.ts: rect, line, poly, arc,
/// circle, text) into a PNG. What is drawn is decided in JS (a chart's bars and axes); this only
/// paints, with the phone's own fonts, so labels in any script show.
enum Draw {
  private static func color(_ hex: Any?) -> UIColor {
    guard let s = hex as? String, s.hasPrefix("#"), s.count == 7,
      let v = UInt32(s.dropFirst(), radix: 16)
    else { return .black }
    return UIColor(
      red: CGFloat((v >> 16) & 0xff) / 255, green: CGFloat((v >> 8) & 0xff) / 255,
      blue: CGFloat(v & 0xff) / 255, alpha: 1)
  }

  private static func num(_ o: [String: Any], _ key: String, _ fallback: CGFloat = 0) -> CGFloat {
    if let n = o[key] as? NSNumber { return CGFloat(truncating: n) }
    return fallback
  }

  private static func path(_ o: [String: Any], close: Bool) -> UIBezierPath {
    let pts = (o["pts"] as? [NSNumber] ?? []).map { CGFloat(truncating: $0) }
    let p = UIBezierPath()
    var i = 0
    while i + 1 < pts.count {
      let at = CGPoint(x: pts[i], y: pts[i + 1])
      if i == 0 { p.move(to: at) } else { p.addLine(to: at) }
      i += 2
    }
    if close { p.close() }
    return p
  }

  static func png(_ opsJson: String, width: Int, height: Int, outPath: String) throws {
    let ops =
      (try JSONSerialization.jsonObject(with: Data(opsJson.utf8)) as? [[String: Any]]) ?? []
    let size = CGSize(width: min(max(width, 16), 4096), height: min(max(height, 16), 4096))
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    let image = UIGraphicsImageRenderer(size: size, format: format).image { ctx in
      UIColor.white.setFill()
      ctx.fill(CGRect(origin: .zero, size: size))
      for o in ops {
        switch o["t"] as? String {
        case "rect":
          color(o["fill"]).setFill()
          ctx.fill(CGRect(x: num(o, "x"), y: num(o, "y"), width: num(o, "w"), height: num(o, "h")))
        case "line":
          let p = path(o, close: false)
          p.lineWidth = num(o, "width", 1)
          p.lineJoinStyle = .round
          p.lineCapStyle = .round
          color(o["stroke"]).setStroke()
          p.stroke()
        case "poly":
          color(o["fill"]).setFill()
          path(o, close: true).fill()
        case "arc":
          // A pie slice: angles in degrees, clockwise from 12 o'clock.
          let c = CGPoint(x: num(o, "cx"), y: num(o, "cy"))
          let rad = { (deg: CGFloat) -> CGFloat in (deg - 90) * CGFloat.pi / 180 }
          let p = UIBezierPath()
          p.move(to: c)
          p.addArc(
            withCenter: c, radius: num(o, "r"), startAngle: rad(num(o, "from")),
            endAngle: rad(num(o, "to")), clockwise: true)
          p.close()
          color(o["fill"]).setFill()
          p.fill()
        case "circle":
          let r = num(o, "r")
          color(o["fill"]).setFill()
          UIBezierPath(
            ovalIn: CGRect(x: num(o, "cx") - r, y: num(o, "cy") - r, width: 2 * r, height: 2 * r)
          ).fill()
        case "text":
          let size = num(o, "size", 24)
          let font =
            (o["bold"] as? Bool) == true
            ? UIFont.boldSystemFont(ofSize: size) : UIFont.systemFont(ofSize: size)
          let text = NSAttributedString(
            string: o["text"] as? String ?? "",
            attributes: [.font: font, .foregroundColor: color(o["fill"])])
          let wide = text.size().width
          let align = o["align"] as? String
          let dx = align == "center" ? -wide / 2 : align == "right" ? -wide : 0
          let x = num(o, "x")
          let y = num(o, "y")
          let turn = num(o, "rotate")
          let cg = ctx.cgContext
          cg.saveGState()
          cg.translateBy(x: x, y: y)
          if turn != 0 { cg.rotate(by: turn * CGFloat.pi / 180) }
          // [y] is the baseline: the text's top is one ascender above it.
          text.draw(at: CGPoint(x: dx, y: -font.ascender))
          cg.restoreGState()
        default:
          break
        }
      }
    }
    guard let data = image.pngData() else {
      throw NSError(
        domain: "Draw", code: 1, userInfo: [NSLocalizedDescriptionKey: "no picture made"])
    }
    let url = URL(fileURLWithPath: outPath)
    try FileManager.default.createDirectory(
      at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try data.write(to: url)
  }
}
