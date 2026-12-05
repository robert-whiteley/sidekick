import CoreImage
import ImageIO
import UIKit
import UniformTypeIdentifiers

/// A photo of a page made into a scanned page. Where the page's corners are is worked out in JS
/// (src/files/doc-edges.ts) from the small grey picture `gray` gives; `straighten` then pulls
/// those corners to a rectangle and spreads the brightness so paper is white and ink dark.
/// Apple's own Core Image only: no library, nothing leaves the phone.
enum PageScan {
  private static func fail(_ why: String) -> NSError {
    NSError(domain: "PageScan", code: 1, userInfo: [NSLocalizedDescriptionKey: why])
  }

  /// The photo upright, small and grey: width, height and one byte a pixel (base64).
  static func gray(_ path: String, maxEdge: Int) throws -> [String: Any] {
    guard let img = VisionText.loadImage(path, maxEdge: min(max(maxEdge, 32), 512)) else {
      throw fail("can't read the photo")
    }
    let w = img.width
    let h = img.height
    var data = [UInt8](repeating: 0, count: w * h)
    let drawn = data.withUnsafeMutableBytes { buf -> Bool in
      guard
        let ctx = CGContext(
          data: buf.baseAddress, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w,
          space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)
      else { return false }
      ctx.draw(img, in: CGRect(x: 0, y: 0, width: w, height: h))
      return true
    }
    if !drawn { throw fail("can't read the photo") }
    return ["width": w, "height": h, "pixels": Data(data).base64EncodedString()]
  }

  /// `quad`: the page's corners as fractions of the photo's width and height, clockwise from
  /// the top left (x, y eight times). `outWidth` × `outHeight`: the page's size. Brightness
  /// `black` and below becomes black, `white` and above white (0–255).
  static func straighten(
    _ path: String, quad: [Double], outWidth: Int, outHeight: Int, black: Int, white: Int,
    maxEdge: Int, outPath: String
  ) throws -> [String: Any] {
    guard quad.count == 8 else { throw fail("four corners needed") }
    let edge = min(max(maxEdge, 256), 4096)
    guard let cg = VisionText.loadImage(path, maxEdge: edge) else {
      throw fail("can't read the photo")
    }
    let src = CIImage(cgImage: cg)
    let sw = CGFloat(cg.width)
    let sh = CGFloat(cg.height)
    // Core Image counts y from the bottom.
    func point(_ i: Int) -> CIVector {
      CIVector(x: CGFloat(quad[2 * i]) * sw, y: (1 - CGFloat(quad[2 * i + 1])) * sh)
    }
    guard let warp = CIFilter(name: "CIPerspectiveCorrection") else {
      throw fail("no perspective filter")
    }
    warp.setValue(src, forKey: kCIInputImageKey)
    warp.setValue(point(0), forKey: "inputTopLeft")
    warp.setValue(point(1), forKey: "inputTopRight")
    warp.setValue(point(2), forKey: "inputBottomRight")
    warp.setValue(point(3), forKey: "inputBottomLeft")
    guard var page = warp.outputImage else { throw fail("corners don't make a page") }
    page = page.transformed(
      by: CGAffineTransform(translationX: -page.extent.origin.x, y: -page.extent.origin.y))
    // The size worked out in JS (the filter's own can differ a little), within the largest edge.
    let fit = min(1, CGFloat(edge) / CGFloat(max(outWidth, outHeight, 1)))
    let w = max(16, (CGFloat(outWidth) * fit).rounded())
    let h = max(16, (CGFloat(outHeight) * fit).rounded())
    page = page.transformed(
      by: CGAffineTransform(scaleX: w / page.extent.width, y: h / page.extent.height))
    let lo = CGFloat(min(max(black, 0), 254))
    let hi = CGFloat(min(max(white, Int(lo) + 1), 255))
    if lo > 0 || hi < 255 {
      let gain = 255 / (hi - lo)
      let shift = -lo / 255 * gain
      page = page.applyingFilter(
        "CIColorMatrix",
        parameters: [
          "inputRVector": CIVector(x: gain, y: 0, z: 0, w: 0),
          "inputGVector": CIVector(x: 0, y: gain, z: 0, w: 0),
          "inputBVector": CIVector(x: 0, y: 0, z: gain, w: 0),
          "inputBiasVector": CIVector(x: shift, y: shift, z: shift, w: 0),
        ]
      ).applyingFilter("CIColorClamp")
    }
    let rect = CGRect(x: 0, y: 0, width: w, height: h)
    guard let out = CIContext().createCGImage(page, from: rect) else {
      throw fail("no page made")
    }
    let url = URL(fileURLWithPath: outPath)
    try FileManager.default.createDirectory(
      at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
    try? FileManager.default.removeItem(at: url)
    guard
      let dest = CGImageDestinationCreateWithURL(
        url as CFURL, UTType.jpeg.identifier as CFString, 1, nil)
    else { throw fail("can't write the page") }
    CGImageDestinationAddImage(
      dest, out, [kCGImageDestinationLossyCompressionQuality: 0.85] as CFDictionary)
    if !CGImageDestinationFinalize(dest) { throw fail("can't write the page") }
    return ["path": outPath, "width": out.width, "height": out.height]
  }
}
