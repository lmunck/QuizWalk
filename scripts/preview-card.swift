#!/usr/bin/env swift
// Draws one caption card for a store video (App Preview or Play promo): the same layout as
// scripts/frame-screenshot.swift (a #F4F6F1 canvas, the caption in Space Grotesk Bold, an
// optional second line in Inter), but as a transparent PNG with a rounded hole where the app
// footage goes. ffmpeg puts the footage under it (docs/store/videos.md has the recipe).
//
//   swift scripts/preview-card.swift <out.png> <width> <height> <x> <y> <w> <h> "Caption" ["Second line"]
//
// x, y, w, h: the footage's rectangle in pixels, top-left origin. The caption is centred in the
// space above it (or, on a landscape canvas, to the left of it).
import AppKit
import CoreText
import ImageIO

let args = CommandLine.arguments
guard args.count >= 9, let width = Int(args[2]), let height = Int(args[3]),
  let fx = Double(args[4]), let fy = Double(args[5]), let fw = Double(args[6]), let fh = Double(args[7])
else {
  FileHandle.standardError.write("usage: preview-card.swift out w h x y fw fh caption [line2]\n".data(using: .utf8)!)
  exit(2)
}
let (output, caption) = (args[1], args[8])
let second = args.count > 9 ? args[9] : nil

let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
for path in [
  "node_modules/@expo-google-fonts/space-grotesk/700Bold/SpaceGrotesk_700Bold.ttf",
  "node_modules/@expo-google-fonts/inter/400Regular/Inter_400Regular.ttf",
] {
  CTFontManagerRegisterFontsForURL(root.appendingPathComponent(path) as CFURL, .process, nil)
}

func color(_ hex: Int) -> NSColor {
  NSColor(
    srgbRed: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255,
    blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
}

guard
  let cg = CGContext(
    data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
    space: CGColorSpace(name: CGColorSpace.sRGB)!,
    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
else { exit(1) }

let W = CGFloat(width), H = CGFloat(height)
let landscape = W > H
// Sizes below are for a 1320-wide portrait canvas, as in frame-screenshot.swift.
let scale = landscape ? H / 1320 : W / 1320
NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = NSGraphicsContext(cgContext: cg, flipped: false)

// Canvas with a rounded hole (Quartz's origin is bottom-left).
let hole = NSRect(x: fx, y: Double(H) - fy - fh, width: fw, height: fh)
let corner = 0.06 * fw  // as frame-screenshot.swift: 64 px on a 1056-wide screenshot
let canvas = NSBezierPath(rect: NSRect(x: 0, y: 0, width: W, height: H))
canvas.append(NSBezierPath(roundedRect: hole, xRadius: corner, yRadius: corner))
canvas.windingRule = .evenOdd
color(0xF4F6F1).setFill()
canvas.fill()
color(0xC9D2C4).setStroke()
let edge = NSBezierPath(roundedRect: hole, xRadius: corner, yRadius: corner)
edge.lineWidth = max(2, 3 * scale)
edge.stroke()

// The caption.
let centred = NSMutableParagraphStyle()
centred.alignment = .center
let titleFont = NSFont(name: "SpaceGrotesk-Bold", size: 92 * scale) ?? .boldSystemFont(ofSize: 92 * scale)
let lineFont = NSFont(name: "Inter-Regular", size: 52 * scale) ?? .systemFont(ofSize: 52 * scale)
let text = NSMutableAttributedString(
  string: caption,
  attributes: [.font: titleFont, .foregroundColor: color(0x16211B), .paragraphStyle: centred])
if let second {
  text.append(
    NSAttributedString(
      string: "\n" + second,
      attributes: [.font: lineFont, .foregroundColor: color(0x4A5A50), .paragraphStyle: centred]))
}
let box: NSRect =
  landscape
  ? NSRect(x: 90 * scale, y: 0, width: hole.minX - 180 * scale, height: H)
  : NSRect(x: 90 * scale, y: hole.maxY, width: W - 180 * scale, height: H - hole.maxY)
let needed = text.boundingRect(with: box.size, options: [.usesLineFragmentOrigin]).height
text.draw(
  with: NSRect(x: box.minX, y: box.minY + (box.height - needed) / 2, width: box.width, height: needed),
  options: [.usesLineFragmentOrigin])

NSGraphicsContext.restoreGraphicsState()
guard let image = cg.makeImage(),
  let dest = CGImageDestinationCreateWithURL(
    URL(fileURLWithPath: output) as CFURL, "public.png" as CFString, 1, nil)
else { exit(1) }
CGImageDestinationAddImage(dest, image, nil)
exit(CGImageDestinationFinalize(dest) ? 0 : 1)
