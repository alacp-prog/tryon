import CoreGraphics
import CoreVideo
import ExpoModulesCore
import Foundation
import ImageIO
import Vision

/// US19 : free background removal, computed on the phone (no API key, no server).
public class TryOnCutoutModule: Module {
  public func definition() -> ModuleDefinition {
    Name("TryOnCutout")

    AsyncFunction("removeBackgroundAsync") { (sourceUri: URL, maxPixels: Int) -> [String: Any] in
      guard #available(iOS 17.0, *) else {
        throw cutoutError("ERR_CUTOUT_UNSUPPORTED", "Background removal needs iOS 17 or later.")
      }
      return try CutoutProcessor.run(sourceUrl: sourceUri, maxPixels: maxPixels)
    }
  }
}

func cutoutError(_ code: String, _ message: String) -> Exception {
  Exception(name: "CutoutException", description: message, code: code)
}

/// Bounding box (0..1) of the visible pixels of the cutout.
struct AlphaBox {
  let x: Double
  let y: Double
  let width: Double
  let height: Double
}

/// Photo → oriented and scaled to `maxPixels` → Vision foreground mask → PNG with alpha.
@available(iOS 17.0, *)
enum CutoutProcessor {
  /// Pixels with an alpha below this value do not count in the alpha box (same rule as Android).
  private static let opaqueThreshold: UInt8 = 16
  /// Confidence ramp: below `low` is background, above `high` is fully kept, soft edge between.
  private static let confidenceLow: Float = 0.2
  private static let confidenceHigh: Float = 0.8
  private static let maxSourcePixels: Double = 50_000_000

  static func run(sourceUrl: URL, maxPixels: Int) throws -> [String: Any] {
    guard maxPixels >= 10_000 else { throw cutoutError("ERR_CUTOUT_OPTIONS", "Invalid pixel budget.") }
    let photo = try loadPhoto(sourceUrl, maxPixels: maxPixels)
    let mask = try segment(photo)
    let (image, box) = try applyMask(photo, mask: mask)
    guard let box else { throw cutoutError("ERR_CUTOUT_NO_SUBJECT", "No subject found.") }
    let url = try writePng(image)
    let size = (try? FileManager.default.attributesOfItem(atPath: url.path)[.size] as? NSNumber)?.intValue ?? 0
    return [
      "uri": url.absoluteString,
      "width": image.width,
      "height": image.height,
      "fileSize": size,
      "alphaBox": ["x": box.x, "y": box.y, "width": box.width, "height": box.height],
    ]
  }

  /// Decodes the photo upright (EXIF orientation applied) and no larger than the pixel budget.
  private static func loadPhoto(_ url: URL, maxPixels: Int) throws -> CGImage {
    guard
      let source = CGImageSourceCreateWithURL(url as CFURL, nil),
      let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
      let width = (properties[kCGImagePropertyPixelWidth] as? NSNumber)?.doubleValue,
      let height = (properties[kCGImagePropertyPixelHeight] as? NSNumber)?.doubleValue,
      width > 0, height > 0
    else {
      throw cutoutError("ERR_CUTOUT_SOURCE", "The photo could not be decoded.")
    }
    guard width * height <= maxSourcePixels else {
      throw cutoutError("ERR_CUTOUT_SOURCE", "The photo is too large.")
    }
    let scale = min(1, (Double(maxPixels) / (width * height)).squareRoot())
    let maxSide = max(1, Int((max(width, height) * scale).rounded(.down)))
    let options: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceCreateThumbnailWithTransform: true,
      kCGImageSourceShouldCacheImmediately: true,
      kCGImageSourceThumbnailMaxPixelSize: maxSide,
    ]
    guard let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else {
      throw cutoutError("ERR_CUTOUT_SOURCE", "The photo could not be decoded.")
    }
    return image
  }

  private static func segment(_ photo: CGImage) throws -> CVPixelBuffer {
    let request = VNGenerateForegroundInstanceMaskRequest()
    let handler = VNImageRequestHandler(cgImage: photo, options: [:])
    do {
      try handler.perform([request])
    } catch {
      throw cutoutError("ERR_CUTOUT_FAILED", "Segmentation failed: \(error.localizedDescription)")
    }
    guard let observation = request.results?.first, !observation.allInstances.isEmpty else {
      throw cutoutError("ERR_CUTOUT_NO_SUBJECT", "No subject found.")
    }
    do {
      return try observation.generateScaledMaskForImage(forInstances: observation.allInstances, from: handler)
    } catch {
      throw cutoutError("ERR_CUTOUT_FAILED", "The mask could not be read: \(error.localizedDescription)")
    }
  }

  /// Keeps the subject, makes the background transparent and frames the visible pixels.
  private static func applyMask(_ photo: CGImage, mask: CVPixelBuffer) throws -> (CGImage, AlphaBox?) {
    let width = photo.width
    let height = photo.height
    guard
      let colorSpace = CGColorSpace(name: CGColorSpace.sRGB),
      let context = CGContext(
        data: nil,
        width: width,
        height: height,
        bitsPerComponent: 8,
        bytesPerRow: 0,
        space: colorSpace,
        bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue | CGBitmapInfo.byteOrder32Big.rawValue
      ),
      let base = context.data
    else {
      throw cutoutError("ERR_CUTOUT_FAILED", "The cutout could not be drawn.")
    }
    context.draw(photo, in: CGRect(x: 0, y: 0, width: width, height: height))

    CVPixelBufferLockBaseAddress(mask, .readOnly)
    defer { CVPixelBufferUnlockBaseAddress(mask, .readOnly) }
    let maskWidth = CVPixelBufferGetWidth(mask)
    let maskHeight = CVPixelBufferGetHeight(mask)
    guard
      CVPixelBufferGetPixelFormatType(mask) == kCVPixelFormatType_OneComponent32Float,
      maskWidth > 0, maskHeight > 0,
      let maskBase = CVPixelBufferGetBaseAddress(mask)
    else {
      throw cutoutError("ERR_CUTOUT_FAILED", "Unexpected mask format.")
    }
    let maskRowBytes = CVPixelBufferGetBytesPerRow(mask)
    let pixels = base.assumingMemoryBound(to: UInt8.self)
    let rowBytes = context.bytesPerRow

    var minX = width, minY = height, maxX = -1, maxY = -1
    for y in 0..<height {
      let maskRow = (maskBase + (y * maskHeight / height) * maskRowBytes).assumingMemoryBound(to: Float32.self)
      let row = pixels + y * rowBytes
      for x in 0..<width {
        let confidence = maskRow[x * maskWidth / width]
        let keep = min(max((confidence - confidenceLow) / (confidenceHigh - confidenceLow), 0), 1)
        let pixel = row + x * 4
        // Premultiplied colours: scaling every channel by `keep` scales the alpha too.
        let alpha = UInt8((Float(pixel[3]) * keep).rounded())
        if alpha == 0 {
          pixel[0] = 0; pixel[1] = 0; pixel[2] = 0; pixel[3] = 0
          continue
        }
        pixel[0] = min(UInt8((Float(pixel[0]) * keep).rounded()), alpha)
        pixel[1] = min(UInt8((Float(pixel[1]) * keep).rounded()), alpha)
        pixel[2] = min(UInt8((Float(pixel[2]) * keep).rounded()), alpha)
        pixel[3] = alpha
        if alpha < opaqueThreshold { continue }
        minX = min(minX, x); maxX = max(maxX, x)
        minY = min(minY, y); maxY = max(maxY, y)
      }
    }

    guard let image = context.makeImage() else {
      throw cutoutError("ERR_CUTOUT_FAILED", "The cutout could not be drawn.")
    }
    guard maxX >= 0 else { return (image, nil) }
    let box = AlphaBox(
      x: Double(minX) / Double(width),
      y: Double(minY) / Double(height),
      width: Double(maxX - minX + 1) / Double(width),
      height: Double(maxY - minY + 1) / Double(height)
    )
    return (image, box)
  }

  private static func writePng(_ image: CGImage) throws -> URL {
    let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    let directory = caches.appendingPathComponent("tryon-cutout", isDirectory: true)
    try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
    let url = directory.appendingPathComponent("cutout-\(Int(Date().timeIntervalSince1970 * 1000)).png")
    guard let destination = CGImageDestinationCreateWithURL(url as CFURL, "public.png" as CFString, 1, nil) else {
      throw cutoutError("ERR_CUTOUT_FAILED", "The cutout could not be saved.")
    }
    CGImageDestinationAddImage(destination, image, nil)
    guard CGImageDestinationFinalize(destination) else {
      throw cutoutError("ERR_CUTOUT_FAILED", "The cutout could not be saved.")
    }
    return url
  }
}
