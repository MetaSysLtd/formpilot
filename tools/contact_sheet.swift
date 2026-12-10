// Makes a contact sheet (grid of evenly spaced frames, each stamped with its time) from a video,
// so a clip's form can be checked frame by frame without a browser.
// Usage: swift tools/contact_sheet.swift <video.mp4> <out.png> [frames=12] [cols=4]
import AVFoundation
import AppKit

let a = CommandLine.arguments
guard a.count >= 3 else { print("usage: contact_sheet <video> <out.png> [frames] [cols]"); exit(1) }
let n = a.count > 3 ? Int(a[3])! : 12, cols = a.count > 4 ? Int(a[4])! : 4
let asset = AVURLAsset(url: URL(fileURLWithPath: a[1]))
let gen = AVAssetImageGenerator(asset: asset)
gen.appliesPreferredTrackTransform = true
gen.requestedTimeToleranceBefore = .zero; gen.requestedTimeToleranceAfter = .zero
let dur = CMTimeGetSeconds(asset.duration)
let cw = 400.0
var frames: [(CGImage, Double)] = []
for i in 0..<n {
  let t = (dur - 0.05) * Double(i) / Double(n - 1)
  if let img = try? gen.copyCGImage(at: CMTime(seconds: t, preferredTimescale: 600), actualTime: nil) { frames.append((img, t)) }
}
guard let f0 = frames.first?.0 else { print("no frames"); exit(1) }
let ch = cw * Double(f0.height) / Double(f0.width)
let rows = (frames.count + cols - 1) / cols
let W = Int(cw) * cols, H = Int(ch) * rows
let ctx = CGContext(data: nil, width: W, height: H, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
NSGraphicsContext.current = NSGraphicsContext(cgContext: ctx, flipped: false)
for (i, (img, t)) in frames.enumerated() {
  let x = Double(i % cols) * cw, y = Double(H) - Double(i / cols + 1) * ch
  ctx.draw(img, in: CGRect(x: x, y: y, width: cw, height: ch))
  let s = NSAttributedString(string: String(format: "%.1fs", t), attributes: [.font: NSFont.boldSystemFont(ofSize: 22), .foregroundColor: NSColor.yellow])
  s.draw(at: NSPoint(x: x + 6, y: y + ch - 28))
}
let rep = NSBitmapImageRep(cgImage: ctx.makeImage()!)
try! rep.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: a[2]))
print("ok \(frames.count) frames, \(String(format: "%.2f", dur))s, \(f0.width)x\(f0.height) -> \(a[2])")
