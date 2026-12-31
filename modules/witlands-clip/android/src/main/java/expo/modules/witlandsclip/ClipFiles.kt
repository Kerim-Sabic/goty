package expo.modules.witlandsclip

import java.io.File
import java.util.UUID

// Register before dispatch. A cancellation can race the Expo queue or arrive after completion.
internal class ClipJobs {
  private val live = mutableSetOf<String>()

  @Synchronized fun reserve(id: String) = id.isNotEmpty() && live.size < 4 && live.add(id)
  @Synchronized fun checkJob(id: String) = check(id in live)
  @Synchronized fun finish(id: String) = live.remove(id)
  @Synchronized fun clear() = live.clear()
}

private const val KEEP_FOR_MS = 24 * 60 * 60 * 1000L

internal fun ownedClip(dir: File, file: File): Boolean {
  if (!file.isFile || file.length() <= 0 || !clipName(file)) return false
  return file.canonicalFile == File(dir.canonicalFile, file.name)
}

private fun clipName(file: File): Boolean {
  if (file.extension != "mp4" && file.extension != "png") return false
  val stem = file.nameWithoutExtension
  return runCatching { UUID.fromString(stem).toString().equals(stem, ignoreCase = true) }.getOrDefault(false)
}

// A receiving app can read a granted URI after the chooser closes. Keep completed
// files for one day and only sweep this module's own names on the worker queue.
internal fun pruneClips(dir: File, now: Long = System.currentTimeMillis()) {
  dir.listFiles()?.forEach { file ->
    runCatching {
      if (clipName(file) && file.isFile && file.lastModified() in 1 until (now - KEEP_FOR_MS) &&
          file.canonicalFile == File(dir.canonicalFile, file.name)) file.delete()
    }
  }
}

internal fun writeClip(
  dir: File, jobs: ClipJobs, id: String, video: (File) -> Unit, card: (File) -> Unit
): File {
  val stem = UUID.randomUUID().toString()
  val mp4 = File(dir, "$stem.mp4")
  val png = File(dir, "$stem.png")
  var keep: File? = null
  try {
    jobs.checkJob(id)
    val out = try {
      video(mp4)
      check(ownedClip(dir, mp4))
      mp4
    } catch (_: Exception) {
      mp4.delete()
      jobs.checkJob(id)
      card(png)
      check(ownedClip(dir, png))
      png
    }
    check(jobs.finish(id))
    keep = out
    return out
  } finally {
    jobs.finish(id)
    if (keep != mp4) mp4.delete()
    if (keep != png) png.delete()
  }
}
