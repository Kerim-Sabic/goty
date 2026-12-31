package expo.modules.witlandsclip

import android.content.ClipData
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.Executors

class ClipProvider : FileProvider()

class WitlandsClipModule : Module() {
  private val queue = Executors.newSingleThreadExecutor()
  private val jobs = ClipJobs()

  override fun definition() = ModuleDefinition {
    Name("WitlandsClip")
    Events("progress")

    Function("reserve") { id: String -> jobs.reserve(id) }
    Function("cancel") { id: String ->
      jobs.finish(id)
      Unit
    }

    OnCreate {
      val dir = appContext.reactContext?.cacheDir
      if (dir != null) queue.execute { pruneClips(File(dir, "witlands-clips")) }
    }

    OnDestroy {
      jobs.clear()
      queue.shutdown()
    }

    AsyncFunction("render") { id: String, json: String, promise: Promise ->
      try {
        queue.execute {
          try {
            jobs.checkJob(id)
            val context = requireNotNull(appContext.reactContext).applicationContext
            val dir = File(context.cacheDir, "witlands-clips")
            check(dir.isDirectory || dir.mkdirs())
            pruneClips(dir)
            val scene = Scene(context, json)
            try {
              val out = writeClip(dir, jobs, id, { file ->
                movie(scene, file, { jobs.checkJob(id) }) { frames ->
                  sendEvent("progress", mapOf("id" to id, "frames" to frames))
                }
              }, { file -> scene.card(file) })
              promise.resolve(mapOf(
                "url" to Uri.fromFile(out).toString(),
                "frames" to if (out.extension == "mp4") FRAMES else 1,
                "bytes" to out.length().toDouble()
              ))
            } finally {
              scene.release()
            }
          } catch (error: Exception) {
            promise.reject("ERR_MOMENT", "Unable to finish Moment", error)
          } finally {
            jobs.finish(id)
          }
        }
      } catch (closed: RejectedExecutionException) {
        jobs.finish(id)
        promise.reject("ERR_MOMENT", "Unable to start Moment", closed)
      }
    }

    AsyncFunction("share") { path: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.resolve("unavailable")
      } else {
        activity.runOnUiThread {
          try {
            val uri = Uri.parse(path)
            require(!activity.isFinishing && !activity.isDestroyed)
            require(uri.scheme == "file" && uri.authority.isNullOrEmpty() && uri.query == null && uri.fragment == null)
            val file = File(requireNotNull(uri.path))
            require(ownedClip(File(activity.cacheDir, "witlands-clips"), file) && file.canRead())
            file.setLastModified(System.currentTimeMillis())
            val content = FileProvider.getUriForFile(activity, activity.packageName + ".witlandsclip", file)
            val intent = Intent(Intent.ACTION_SEND).apply {
              type = if (file.extension == "mp4") "video/mp4" else "image/png"
              putExtra(Intent.EXTRA_STREAM, content)
              clipData = ClipData.newRawUri("Witlands", content)
              addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            activity.startActivity(Intent.createChooser(intent, null))
            // The chooser returning to our activity cannot confirm delivery.
            promise.resolve("opened")
          } catch (_: Exception) {
            promise.resolve("unavailable")
          }
        }
      }
    }
  }
}
