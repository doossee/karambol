// swift icon.swift icon.svg outdir: the icons of all systems from one square drawing that fills its whole area.
// icon.iconset for iconutil, icon.ico for Windows, icon.png for Linux.
import SwiftUI

let drawing = NSImage(contentsOfFile: CommandLine.arguments[1])!, out = URL(fileURLWithPath: CommandLine.arguments[2])

// margin and corner are parts of the whole side.
func render(_ side: Int, margin: Double, corner: Double, shadow: Bool) -> CGContext {
  let c = CGContext(data: nil, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4, space: CGColorSpace(name: CGColorSpace.sRGB)!,
    bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!
  let n = Double(side), box = CGRect(x: 0, y: 0, width: n, height: n).insetBy(dx: n * margin, dy: n * margin)
  let plate = RoundedRectangle(cornerRadius: n * corner, style: .continuous).path(in: box).cgPath
  if shadow {
    c.saveGState(); c.setShadow(offset: CGSize(width: 0, height: -n * 0.01), blur: n * 0.02, color: CGColor(gray: 0, alpha: 0.35))
    c.addPath(plate); c.fillPath(); c.restoreGState()
  }
  c.addPath(plate); c.clip(); c.interpolationQuality = .high
  NSGraphicsContext.current = NSGraphicsContext(cgContext: c, flipped: false)
  drawing.draw(in: box)
  return c
}
func png(_ c: CGContext) -> Data { NSBitmapImageRep(cgImage: c.makeImage()!).representation(using: .png, properties: [:])! }

// The grid of macOS: a plate of 824 in 1024 points.
let set = out.appendingPathComponent("icon.iconset")
try! FileManager.default.createDirectory(at: set, withIntermediateDirectories: true)
for s in [16, 32, 128, 256, 512] { for k in [1, 2] {
  try! png(render(s * k, margin: 100 / 1024, corner: 185 / 1024, shadow: true)).write(to: set.appendingPathComponent("icon_\(s)x\(s)\(k == 2 ? "@2x" : "").png"))
} }

let whole = { render($0, margin: 0, corner: 0.18, shadow: false) }
try! png(whole(512)).write(to: out.appendingPathComponent("icon.png"))

func le<T: FixedWidthInteger>(_ v: T) -> Data { withUnsafeBytes(of: v.littleEndian) { Data($0) } }
// Old parts of Windows read a PNG only at 256: the smaller ones are plain pixels, from the lower row up, with an empty mask of one bit each.
func pixels(_ side: Int) -> Data {
  let c = whole(side), p = c.data!.assumingMemoryBound(to: UInt8.self)
  var d = le(UInt32(40)) + le(Int32(side)) + le(Int32(side * 2)) + le(UInt16(1)) + le(UInt16(32)) + Data(count: 24)
  for y in (0..<side).reversed() { for x in 0..<side {
    let q = p + y * c.bytesPerRow + x * 4, a = Int(q[3])
    d.append(contentsOf: (0..<3).map { a == 0 ? 0 : UInt8(min(255, (Int(q[$0]) * 255 + a / 2) / a)) } + [q[3]])
  } }
  return d + Data(count: (side + 31) / 32 * 4 * side)
}
let images = [16, 20, 24, 32, 40, 48, 64, 256].map { ($0, $0 == 256 ? png(whole($0)) : pixels($0)) }
var head = le(UInt16(0)) + le(UInt16(1)) + le(UInt16(images.count)), at = 6 + 16 * images.count
for (side, d) in images {
  head += Data([UInt8(side & 255), UInt8(side & 255), 0, 0]) + le(UInt16(1)) + le(UInt16(32)) + le(UInt32(d.count)) + le(UInt32(at)); at += d.count
}
try! images.reduce(head) { $0 + $1.1 }.write(to: out.appendingPathComponent("icon.ico"))
