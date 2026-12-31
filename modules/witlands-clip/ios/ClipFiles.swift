import Foundation

enum ClipFileError: Error { case unavailable, cancelled }

// Reserve synchronously so even a cancellation before the encoder runs is effective.
final class ClipJobs {
  private let lock = NSLock()
  private var live = Set<String>()

  func reserve(_ id: String) -> Bool {
    lock.lock()
    defer { lock.unlock() }
    return !id.isEmpty && live.count < 4 && live.insert(id).inserted
  }

  func check(_ id: String) throws {
    lock.lock()
    defer { lock.unlock() }
    if !live.contains(id) { throw ClipFileError.cancelled }
  }

  @discardableResult func finish(_ id: String) -> Bool {
    lock.lock()
    defer { lock.unlock() }
    return live.remove(id) != nil
  }

  func clear() {
    lock.lock()
    live.removeAll()
    lock.unlock()
  }
}

private func clipName(_ url: URL) -> Bool {
  let stem = url.deletingPathExtension().lastPathComponent
  return (url.pathExtension == "mp4" || url.pathExtension == "png") &&
    UUID(uuidString: stem)?.uuidString == stem.uppercased()
}

func ownedClip(_ folder: URL, _ url: URL) -> Bool {
  guard url.isFileURL, clipName(url),
        url.resolvingSymlinksInPath().path == folder.resolvingSymlinksInPath().appendingPathComponent(url.lastPathComponent).path,
        let values = try? url.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey])
  else { return false }
  return values.isRegularFile == true && values.isSymbolicLink != true && (values.fileSize ?? 0) > 0
}

// Keep successful exports readable to other apps after handoff. Only expire
// UUID files that belong to this cache and have not been used for a day.
func pruneClips(_ folder: URL, now: Date = Date()) {
  let keys: Set<URLResourceKey> = [.isRegularFileKey, .isSymbolicLinkKey, .contentModificationDateKey]
  guard let entries = try? FileManager.default.contentsOfDirectory(
    at: folder, includingPropertiesForKeys: Array(keys)) else { return }
  for url in entries where clipName(url) {
    guard let values = try? url.resourceValues(forKeys: keys), values.isRegularFile == true,
          values.isSymbolicLink != true, let modified = values.contentModificationDate,
          now.timeIntervalSince(modified) > 24 * 60 * 60 else { continue }
    try? FileManager.default.removeItem(at: url)
  }
}

func writeClip(_ folder: URL, jobs: ClipJobs, id: String, video: (URL) throws -> Void,
               card: (URL) throws -> Void) throws -> URL {
  let base = folder.appendingPathComponent(UUID().uuidString)
  let mp4 = base.appendingPathExtension("mp4")
  let png = base.appendingPathExtension("png")
  var keep: URL?
  defer {
    jobs.finish(id)
    if keep != mp4 { try? FileManager.default.removeItem(at: mp4) }
    if keep != png { try? FileManager.default.removeItem(at: png) }
  }
  try jobs.check(id)
  var out = mp4
  do {
    try video(mp4)
    guard ownedClip(folder, mp4) else { throw ClipFileError.unavailable }
  } catch {
    try? FileManager.default.removeItem(at: mp4)
    try jobs.check(id)
    try card(png)
    guard ownedClip(folder, png) else { throw ClipFileError.unavailable }
    out = png
  }
  guard jobs.finish(id) else { throw ClipFileError.cancelled }
  keep = out
  return out
}

// Both the UIKit completion and the presentation check run on the main queue.
final class ClipSheetReply {
  private var callback: ((String) -> Void)?

  init(_ callback: @escaping (String) -> Void) {
    self.callback = callback
  }

  func resolve(_ value: String) {
    let send = callback
    callback = nil
    send?(value)
  }
}
