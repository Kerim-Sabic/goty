import Foundation

// Compile with the production ClipFiles.swift. All fixtures use a new temporary folder.
let fm = FileManager.default
let root = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
let dir = root.appendingPathComponent("witlands-clips", isDirectory: true)
try fm.createDirectory(at: dir, withIntermediateDirectories: true)
let jobs = ClipJobs()
let id = "47"

func names() throws -> Set<String> { Set(try fm.contentsOfDirectory(atPath: dir.path)) }
func put(_ url: URL) throws { try Data("payload".utf8).write(to: url) }
func zero(_ url: URL) throws { try Data().write(to: url) }
func rejected(_ video: (URL) throws -> Void, _ card: (URL) throws -> Void) throws {
  let before = try names()
  do {
    _ = try writeClip(dir, jobs: jobs, id: id, video: video, card: card)
    fatalError("Unexpected output")
  } catch {
    let after = try names()
    precondition(after == before && !jobs.finish(id))
  }
}

precondition(jobs.reserve(id) && !jobs.reserve(id))
let video = try writeClip(dir, jobs: jobs, id: id, video: put, card: { _ in fatalError("unexpected card") })
precondition(video.pathExtension == "mp4" && ownedClip(dir, video))
precondition(!jobs.finish(id))
precondition(jobs.reserve(id))
let card = try writeClip(dir, jobs: jobs, id: id, video: {
  try put($0)
  throw ClipFileError.unavailable
}, card: {
  let left = try names()
  precondition(left == [video.lastPathComponent])
  try put($0)
})
precondition(card.pathExtension == "png")
precondition(jobs.reserve(id))
let empty = try writeClip(dir, jobs: jobs, id: id, video: zero, card: put)
let completed = try names()
precondition(empty.pathExtension == "png" && completed.count == 3)
precondition(jobs.reserve(id))
try rejected({ try put($0); throw ClipFileError.unavailable }, { try put($0); throw ClipFileError.unavailable })
precondition(jobs.reserve(id))
try rejected(zero, zero)
precondition(jobs.reserve(id))
try rejected({ try put($0); jobs.finish(id) }, { _ in fatalError("no fallback") })
precondition(jobs.reserve(id))
try rejected({ _ in throw ClipFileError.unavailable }, { try put($0); jobs.finish(id) })
var written = false
precondition(jobs.reserve(id) && jobs.finish(id))
try rejected({ _ in written = true }, { _ in written = true })
precondition(!written)
for i in 0..<4 { precondition(jobs.reserve("queued-\(i)")) }
precondition(!jobs.reserve("fifth"))
jobs.clear()
precondition(jobs.reserve(id) && jobs.finish(id) && !jobs.finish(id))

let now = Date()
let day: TimeInterval = 86400
let old = dir.appendingPathComponent(UUID().uuidString + ".mp4")
try zero(old)
let other = dir.appendingPathComponent("1-1-1-1-1.png")
try put(other)
let foreign = root.appendingPathComponent(UUID().uuidString + ".png")
try put(foreign)
let link = dir.appendingPathComponent(UUID().uuidString + ".png")
try fm.createSymbolicLink(at: link, withDestinationURL: foreign)
let folder = dir.appendingPathComponent(UUID().uuidString + ".mp4", isDirectory: true)
try fm.createDirectory(at: folder, withIntermediateDirectories: false)
for url in [old, video, other, foreign, folder] {
  try fm.setAttributes([.modificationDate: now.addingTimeInterval(-day - 10)], ofItemAtPath: url.path)
}
precondition(!ownedClip(dir, link) && !ownedClip(dir, other) && !ownedClip(dir, foreign))
try fm.setAttributes([.modificationDate: now.addingTimeInterval(-day + 10)], ofItemAtPath: card.path)
pruneClips(dir, now: now)
for url in [old, video] { precondition(!fm.fileExists(atPath: url.path)) }
for url in [card, empty, other, foreign, folder, link] { precondition(fm.fileExists(atPath: url.path)) }
precondition(ownedClip(dir, card) && ownedClip(dir, empty))
for result in ["dismissed", "shared", "unavailable"] {
  var events = [String]()
  let reply = ClipSheetReply { events.append($0) }
  reply.resolve(result)
  reply.resolve("unavailable")
  reply.resolve("shared")
  precondition(events == [result])
}
print("PASS Swift movie, fallback, cancellation, bounded jobs, age, file ownership and share result")
