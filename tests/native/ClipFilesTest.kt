package expo.modules.witlandsclip

import java.io.File
import java.io.IOException
import java.nio.file.Files
import java.util.UUID

// Run the production cache code without Android. Every path belongs to a fresh fixture.
fun main() {
  val root = Files.createTempDirectory("witlands-test-").toFile()
  val dir = File(root, "witlands-clips").also { check(it.mkdir()) }
  val jobs = ClipJobs()
  val id = "47"
  fun names() = dir.list()!!.toSet()
  fun rejected(video: (File) -> Unit, card: (File) -> Unit) {
    val before = names()
    val result = runCatching { writeClip(dir, jobs, id, video, card) }
    check(result.isFailure && names() == before && !jobs.finish(id)) { "Check output on interrupted render" }
  }

  check(jobs.reserve(id) && !jobs.reserve(id))
  val video = writeClip(dir, jobs, id, { it.writeText("movie") }, { error("unexpected card") })
  check(video.extension == "mp4" && ownedClip(dir, video) && video.readText() == "movie")
  check(!jobs.finish(id))
  check(jobs.reserve(id))
  val card = writeClip(dir, jobs, id, {
    it.writeText("partial")
    throw IOException()
  }, {
    check(names() == setOf(video.name))
    it.writeText("still")
  })
  check(card.extension == "png" && card.readText() == "still")
  check(jobs.reserve(id))
  val empty = writeClip(dir, jobs, id, { it.createNewFile() }, { it.writeText("empty fallback") })
  check(empty.extension == "png" && names().size == 3)
  check(jobs.reserve(id))
  rejected({ it.writeText("bad movie"); throw IOException() }, { it.writeText("bad card"); throw IOException() })
  check(jobs.reserve(id))
  rejected({ it.createNewFile() }, { it.createNewFile() })
  check(jobs.reserve(id))
  rejected({ it.writeText("cancelled"); check(jobs.finish(id)) }, { error("no fallback") })
  check(jobs.reserve(id))
  rejected({ throw IOException() }, { it.writeText("cancelled still"); check(jobs.finish(id)) })
  var written = false
  check(jobs.reserve(id) && jobs.finish(id))
  rejected({ written = true }, { written = true })
  check(!written)
  repeat(4) { check(jobs.reserve("queued-$it")) }
  check(!jobs.reserve("fifth"))
  jobs.clear()
  check(jobs.reserve(id))
  val running = jobs.finish(id)
  check(running && !jobs.finish(id))

  val now = System.currentTimeMillis()
  val day = 86_400_000L
  val old = File(dir, UUID.randomUUID().toString() + ".mp4").also { it.createNewFile() }
  val other = File(dir, "1-1-1-1-1.png").also { it.writeText("unrelated") }
  val foreign = File(root, UUID.randomUUID().toString() + ".png").also { it.writeText("outside") }
  val link = File(dir, UUID.randomUUID().toString() + ".png")
  Files.createSymbolicLink(link.toPath(), foreign.toPath())
  val folder = File(dir, UUID.randomUUID().toString() + ".mp4").also { it.mkdir() }
  for (file in listOf(old, video, other, foreign, folder)) check(file.setLastModified(now - day - 10000))
  check(!ownedClip(dir, link) && !ownedClip(dir, other) && !ownedClip(dir, foreign))
  check(card.setLastModified(now - day + 10000))
  pruneClips(dir, now)
  check(!old.exists() && !video.exists() && folder.isDirectory && link.exists())
  check(ownedClip(dir, card) && ownedClip(dir, empty) && other.exists() && foreign.readText() == "outside")
  println("PASS Kotlin movie, fallback, cancellation, bounded jobs, age and file ownership")
}
