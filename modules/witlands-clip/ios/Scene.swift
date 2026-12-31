import UIKit

enum ClipError: Error { case scene, codec, cancelled, file }

private struct Contact: Decodable {
  let x, y, rx, ry, alpha: CGFloat
}

private struct Layer: Decodable {
  let contacts: [Contact]?
  let kind: String
  let y: CGFloat
  let x, h, w, size, width, alpha: CGFloat?
  let key, text, color, top, bottom: String?
  let rows, cols, cell: Int?
}

private struct Card: Decodable {
  let key, uri: String
  let layers: [Layer]
}

private struct Script: Decodable {
  let width, height, fps: Int
  let files: [String: String]
  let frames: [[Layer]]
  let card: Card?
}

private func tint(_ hex: String) -> UIColor {
  let value = UInt32(hex.dropFirst(), radix: 16) ?? 0
  return UIColor(red: CGFloat((value >> 16) & 255) / 255,
                 green: CGFloat((value >> 8) & 255) / 255,
                 blue: CGFloat(value & 255) / 255,
                 alpha: hex.count == 9 ? CGFloat(value >> 24) / 255 : 1)
}

// Decode and slice once per export. The graphics context always uses UIKit coordinates.
final class Scene {
  private let script: Script
  private let shade = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(),
                                 colors: [tint("#FF0C1C34").cgColor, tint("#000C1C34").cgColor] as CFArray,
                                 locations: nil)
  private var images: [String: UIImage] = [:]
  private var crops: [String: UIImage] = [:]
  let bounds = CGRect(x: 0, y: 0, width: 720, height: 1280)

  init(_ json: String) throws {
    let plan = try JSONDecoder().decode(Script.self, from: Data(json.utf8))
    guard plan.width == 720, plan.height == 1280, plan.fps == 30,
          plan.frames.count == 150 else { throw ClipError.scene }
    script = plan
    for (key, path) in plan.files {
      guard let url = URL(string: path), url.isFileURL,
            let image = UIImage(contentsOfFile: url.path) else { throw ClipError.scene }
      images[key] = image
    }
  }

  private func image(_ layer: Layer) throws -> UIImage {
    guard let key = layer.key, let sheet = images[key], let cols = layer.cols,
          let rows = layer.rows, let cell = layer.cell, cols > 0, rows > 0,
          cell >= 0, cell < cols * rows else { throw ClipError.scene }
    if rows * cols == 1 { return sheet }
    let id = key + "/" + String(cell)
    if let cached = crops[id] { return cached }
    guard let source = sheet.cgImage else { throw ClipError.scene }
    let w = source.width / cols, h = source.height / rows
    let rect = CGRect(x: (cell % cols) * w, y: (cell / cols) * h, width: w, height: h)
    guard let cropped = source.cropping(to: rect) else { throw ClipError.scene }
    let tile = UIImage(cgImage: cropped)
    crops[id] = tile
    return tile
  }

  func draw(_ index: Int, in context: CGContext) throws {
    try drawLayers(script.frames[index], in: context)
  }

  private func drawLayers(_ layers: [Layer], in context: CGContext) throws {
    context.interpolationQuality = .high
    for layer in layers {
      let x = layer.x ?? 0, y = layer.y
      switch layer.kind {
      case "art":
        if let spots = layer.contacts, let shade {
          for spot in spots {
            context.saveGState()
            context.translateBy(x: spot.x, y: spot.y)
            context.scaleBy(x: spot.rx, y: spot.ry)
            context.setAlpha(spot.alpha)
            context.drawRadialGradient(shade, startCenter: .zero, startRadius: 0,
                                       endCenter: .zero, endRadius: 1, options: [])
            context.restoreGState()
          }
        }
        let img = try image(layer)
        let factor = min((layer.w ?? 0) / img.size.width, (layer.h ?? 0) / img.size.height)
        let w = factor * img.size.width, h = factor * img.size.height
        img.draw(in: CGRect(x: x - w / 2, y: y - h / 2, width: w, height: h),
                 blendMode: .normal, alpha: layer.alpha ?? 1)
      case "label":
        let text = (layer.text ?? "") as NSString
        let size = layer.size ?? 24
        let font = UIFont.systemFont(ofSize: size, weight: .heavy)
        let measured = text.size(withAttributes: [.font: font]).width
        let fitted = font.withSize(size * min(1, (layer.width ?? 620) / max(1, measured)))
        let shadow = NSShadow()
        shadow.shadowOffset = CGSize(width: 0, height: max(2, size / 18))
        shadow.shadowColor = tint("#CC061830")
        let attrs: [NSAttributedString.Key: Any] = [
          .font: fitted, .foregroundColor: tint(layer.color ?? "#FFFFFF"), .shadow: shadow
        ]
        let box = text.size(withAttributes: attrs)
        context.saveGState()
        context.setAlpha(layer.alpha ?? 1)
        text.draw(at: CGPoint(x: x - box.width / 2, y: y - box.height / 2), withAttributes: attrs)
        context.restoreGState()
      case "wash":
        let colors = [tint(layer.top ?? "").cgColor, tint(layer.bottom ?? "").cgColor]
        guard let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(),
                                    colors: colors as CFArray, locations: nil) else { throw ClipError.scene }
        context.drawLinearGradient(grad, start: CGPoint(x: 0, y: y),
                                   end: CGPoint(x: 0, y: y + (layer.h ?? 0)), options: [])
      default: throw ClipError.scene
      }
    }
  }

  private func drawCard(in context: CGContext) throws {
    // Older plans and reduced motion already have a complete final frame.
    guard let card = script.card, !card.layers.isEmpty, !card.key.isEmpty,
          images[card.key] == nil, let url = URL(string: card.uri), url.isFileURL,
          let portrait = UIImage(contentsOfFile: url.path) else {
      return try draw(script.frames.count - 1, in: context)
    }
    images[card.key] = portrait
    defer { images[card.key] = nil }
    try drawLayers(card.layers, in: context)
  }

  func card(_ url: URL) throws {
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true
    var failure: Error?
    let data = UIGraphicsImageRenderer(bounds: bounds, format: format).pngData { renderer in
      do { try drawCard(in: renderer.cgContext) } catch { failure = error }
    }
    if let failure { throw failure }
    try data.write(to: url, options: .atomic)
  }
}
