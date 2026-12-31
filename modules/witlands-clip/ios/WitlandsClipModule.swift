import ExpoModulesCore
import AVFoundation
import UIKit

private func movie(_ scene: Scene, _ url: URL, check: () throws -> Void,
                   progress: (Int) -> Void) throws {
  let writer = try AVAssetWriter(outputURL: url, fileType: .mp4)
  let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
    AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: 720, AVVideoHeightKey: 1280,
    AVVideoCompressionPropertiesKey: [
      AVVideoAverageBitRateKey: 5_000_000, AVVideoExpectedSourceFrameRateKey: 30,
      AVVideoMaxKeyFrameIntervalKey: 30, AVVideoAllowFrameReorderingKey: false
    ]
  ])
  let adapter = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input,
    sourcePixelBufferAttributes: [
      kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
      kCVPixelBufferWidthKey as String: 720, kCVPixelBufferHeightKey as String: 1280,
      kCVPixelBufferCGBitmapContextCompatibilityKey as String: true
    ])
  guard writer.canAdd(input) else { throw ClipError.codec }
  writer.add(input)
  guard writer.startWriting() else { throw ClipError.codec }
  defer { if writer.status == .writing { writer.cancelWriting() } }
  writer.startSession(atSourceTime: .zero)
  guard let pool = adapter.pixelBufferPool else { throw ClipError.codec }
  for i in 0..<150 {
    try check()
    let deadline = DispatchTime.now() + .seconds(10)
    while !input.isReadyForMoreMediaData {
      try check()
      guard writer.status == .writing, DispatchTime.now() < deadline else { throw ClipError.codec }
      Thread.sleep(forTimeInterval: 0.004) // backpressure on the encoder queue only
    }
    try autoreleasepool {
      var allocated: CVPixelBuffer?
      guard CVPixelBufferPoolCreatePixelBuffer(nil, pool, &allocated) == kCVReturnSuccess,
            let buffer = allocated, CVPixelBufferLockBaseAddress(buffer, []) == kCVReturnSuccess
      else { throw ClipError.codec }
      do {
        defer { CVPixelBufferUnlockBaseAddress(buffer, []) }
        guard let context = CGContext(data: CVPixelBufferGetBaseAddress(buffer),
          width: 720, height: 1280, bitsPerComponent: 8, bytesPerRow: CVPixelBufferGetBytesPerRow(buffer),
          space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGBitmapInfo.byteOrder32Little.rawValue |
            CGImageAlphaInfo.premultipliedFirst.rawValue) else { throw ClipError.codec }
        context.translateBy(x: 0, y: 1280)
        context.scaleBy(x: 1, y: -1)
        UIGraphicsPushContext(context)
        defer { UIGraphicsPopContext() }
        try scene.draw(i, in: context)
      }
      guard adapter.append(buffer, withPresentationTime: CMTime(value: Int64(i), timescale: 30))
      else { throw ClipError.codec }
    }
    if i % 5 == 4 { progress(i + 1) }
  }
  writer.endSession(atSourceTime: CMTime(value: 150, timescale: 30))
  input.markAsFinished()
  let done = DispatchSemaphore(value: 0)
  writer.finishWriting { done.signal() }
  guard done.wait(timeout: .now() + 15) == .success, writer.status == .completed else {
    throw ClipError.codec
  }
}

private func directory() throws -> URL {
  let fm = FileManager.default
  let base = try fm.url(for: .cachesDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
  let folder = base.appendingPathComponent("witlands-clips", isDirectory: true)
  try fm.createDirectory(at: folder, withIntermediateDirectories: true)
  return folder
}

public final class WitlandsClipModule: Module {
  private let queue = DispatchQueue(label: "witlands.moments", qos: .userInitiated)
  private let jobs = ClipJobs()

  public func definition() -> ModuleDefinition {
    Name("WitlandsClip")
    Events("progress")

    Function("reserve") { (id: String) -> Bool in self.jobs.reserve(id) }
    Function("cancel") { (id: String) in
      self.jobs.finish(id)
      return ()
    }

    OnCreate {
      self.queue.async { if let folder = try? directory() { pruneClips(folder) } }
    }
    OnDestroy { self.jobs.clear() }

    AsyncFunction("render") { (id: String, json: String, promise: Promise) in
      self.queue.async {
        defer { self.jobs.finish(id) }
        do {
          try self.jobs.check(id)
          let folder = try directory()
          pruneClips(folder)
          let scene = try Scene(json)
          let url = try writeClip(folder, jobs: self.jobs, id: id, video: { target in
            try movie(scene, target, check: { try self.jobs.check(id) }) { frames in
              self.sendEvent("progress", ["id": id, "frames": frames])
            }
          }, card: { try scene.card($0) })
          let bytes = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
          guard bytes > 0 else { throw ClipError.file }
          promise.resolve(["url": url.absoluteString, "bytes": bytes,
                           "frames": url.pathExtension == "mp4" ? 150 : 1] as [String: Any])
        } catch {
          promise.reject("ERR_MOMENT", "Unable to finish Moment")
        }
      }
    }

    AsyncFunction("share") { (path: String, promise: Promise) in
      DispatchQueue.main.async {
        guard let file = URL(string: path), file.isFileURL, (file.host ?? "").isEmpty,
              file.query == nil, file.fragment == nil, let folder = try? directory(),
              ownedClip(folder, file), FileManager.default.isReadableFile(atPath: file.path),
              let vc = self.appContext?.utilities?.currentViewController(),
              vc.viewIfLoaded?.window?.windowScene?.activationState == .foregroundActive,
              vc.presentedViewController == nil, !vc.isBeingPresented, !vc.isBeingDismissed
        else { promise.resolve("unavailable"); return }
        try? FileManager.default.setAttributes([.modificationDate: Date()], ofItemAtPath: file.path)
        let reply = ClipSheetReply { promise.resolve($0) }
        let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
        if let popover = sheet.popoverPresentationController {
          popover.sourceView = vc.view
          popover.sourceRect = CGRect(x: vc.view.bounds.midX, y: vc.view.bounds.midY, width: 1, height: 1)
          popover.permittedArrowDirections = []
        }
        sheet.completionWithItemsHandler = { _, completed, _, error in
          DispatchQueue.main.async {
            reply.resolve(error != nil ? "unavailable" : (completed ? "shared" : "dismissed"))
          }
        }
        vc.present(sheet, animated: true)
        // A transition can still replace the presenter between validation and presentation.
        // Never impose a timeout on a player choosing a destination in a visible sheet.
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak sheet] in
          if sheet?.presentingViewController == nil && sheet?.viewIfLoaded?.window == nil {
            reply.resolve("unavailable")
          }
        }
      }
    }
  }
}
