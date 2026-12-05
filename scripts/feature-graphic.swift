#!/usr/bin/env swift
// Draws Google Play's feature graphic (docs/store/google-play.md §2, "Graphics"): 1024 × 500,
// no alpha channel, the icon on the left and the name and tagline beside it on the canvas
// colour #F4F6F1, as the framed screenshots use. No device frames, no claims.
//
//   rsvg-convert -w 1024 -h 1024 design/icon/icon.svg -o /tmp/icon-1024.png
//   swift scripts/feature-graphic.swift /tmp/icon-1024.png docs/store/play/feature-graphic.png
//
// Fonts come from the app's own packages in node_modules (@expo-google-fonts).
import AppKit
import CoreText
import ImageIO

let args = CommandLine.arguments
guard args.count == 3 else {
  FileHandle.standardError.write("usage: feature-graphic.swift icon-1024.png out.png\n".data(using: .utf8)!)
  exit(2)
}
let (iconPath, output) = (args[1], args[2])

let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
for path in [
  "node_modules/@expo-google-fonts/space-grotesk/700Bold/SpaceGrotesk_700Bold.ttf",
  "node_modules/@expo-google-fonts/inter/500Medium/Inter_500Medium.ttf",
] {
  CTFontManagerRegisterFontsForURL(root.appendingPathComponent(path) as CFURL, .process, nil)
}

func color(_ hex: Int) -> NSColor {
  NSColor(
    srgbRed: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255,
    blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
}

let (width, height) = (1024, 500)
guard let icon = NSImage(contentsOfFile: iconPath),
  let cg = CGContext(
    data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0,
    space: CGColorSpace(name: CGColorSpace.sRGB)!,
    bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
else {
  FileHandle.standardError.write("could not read \(iconPath)\n".data(using: .utf8)!)
  exit(1)
}
NSGraphicsContext.current = NSGraphicsContext(cgContext: cg, flipped: false)

color(0xF4F6F1).setFill()
NSRect(x: 0, y: 0, width: width, height: height).fill()

// The icon, 260 pt with the rounded corners a phone gives it, centred vertically.
let side: CGFloat = 260
let iconRect = NSRect(x: 96, y: (CGFloat(height) - side) / 2, width: side, height: side)
NSGraphicsContext.saveGraphicsState()
let shadow = NSShadow()
shadow.shadowColor = color(0x16211B).withAlphaComponent(0.18)
shadow.shadowOffset = NSSize(width: 0, height: -8)
shadow.shadowBlurRadius = 24
shadow.set()
NSBezierPath(roundedRect: iconRect, xRadius: side * 0.22, yRadius: side * 0.22).fill()
NSGraphicsContext.restoreGraphicsState()
NSGraphicsContext.saveGraphicsState()
NSBezierPath(roundedRect: iconRect, xRadius: side * 0.22, yRadius: side * 0.22).addClip()
icon.draw(in: iconRect)
NSGraphicsContext.restoreGraphicsState()

// The name and the tagline, left-aligned beside the icon, as one block centred vertically.
let textX = iconRect.maxX + 64
let textWidth = CGFloat(width) - textX - 64
let name = NSAttributedString(
  string: "QuizWalk",
  attributes: [
    .font: NSFont(name: "SpaceGrotesk-Bold", size: 92) ?? .boldSystemFont(ofSize: 92),
    .foregroundColor: color(0x16211B), .kern: -2.0,
  ])
let tagline = NSAttributedString(
  string: "Turn any walk into a quiz",
  attributes: [
    .font: NSFont(name: "Inter-Medium", size: 38) ?? .systemFont(ofSize: 38, weight: .medium),
    .foregroundColor: color(0x1F6F4A),
  ])
let nameSize = name.boundingRect(with: NSSize(width: textWidth, height: 400), options: .usesLineFragmentOrigin).size
let tagSize = tagline.boundingRect(with: NSSize(width: textWidth, height: 400), options: .usesLineFragmentOrigin).size
let gap: CGFloat = 10
let blockTop = (CGFloat(height) + nameSize.height + gap + tagSize.height) / 2
name.draw(in: NSRect(x: textX, y: blockTop - nameSize.height, width: textWidth, height: nameSize.height))
tagline.draw(
  in: NSRect(x: textX, y: blockTop - nameSize.height - gap - tagSize.height, width: textWidth, height: tagSize.height))

guard let image = cg.makeImage(),
  let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: output) as CFURL, "public.png" as CFString, 1, nil)
else { exit(1) }
CGImageDestinationAddImage(dest, image, nil)
exit(CGImageDestinationFinalize(dest) ? 0 : 1)
