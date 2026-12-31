package expo.modules.witlandsclip

import android.content.ClipData
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

class ClipProvider : FileProvider()

class WitlandsClipModule : Module() {
  private val queue = Executors.newSingleThreadExecutor()
  private val cancelled = ConcurrentHashMap.newKeySet<String>()

  override fun definition() = ModuleDefinition {
    Name("WitlandsClip")
    Events("progress")

    Function("cancel") { id: String ->
      cancelled.add(id)
      Unit
    }

    OnDestroy { queue.shutdown() }

    AsyncFunction("render") { id: String, json: String, promise: Promise ->
      queue.execute {
        try {
          val context = requireNotNull(appContext.reactContext).applicationContext
          fun checkJob() = check(id !in cancelled)
          checkJob()
          val dir = File(context.cacheDir, "witlands-clips")
          check(dir.isDirectory || dir.mkdirs())
          val base = UUID.randomUUID().toString()
          var out = File(dir, base + ".mp4")
          val scene = Scene(context, json)
          try {
            try {
              movie(scene, out, ::checkJob) { frames ->
                sendEvent("progress", mapOf("id" to id, "frames" to frames))
              }
            } catch (_: Exception) {
              checkJob()
              out = File(dir, base + ".png")
              scene.card(out)
            }
            checkJob()
            check(out.length() > 0L)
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
          cancelled.remove(id)
        }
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
            require(uri.scheme == "file")
            val file = File(requireNotNull(uri.path)).canonicalFile
            require(file.parentFile == File(activity.cacheDir, "witlands-clips").canonicalFile)
            require(file.isFile && file.canRead() && file.extension in listOf("png", "mp4"))
            UUID.fromString(file.nameWithoutExtension)
            val content = FileProvider.getUriForFile(activity, activity.packageName + ".witlandsclip", file)
            val intent = Intent(Intent.ACTION_SEND).apply {
              type = if (file.extension == "mp4") "video/mp4" else "image/png"
              putExtra(Intent.EXTRA_STREAM, content)
              clipData = ClipData.newRawUri("Witlands", content)
              addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            activity.startActivity(Intent.createChooser(intent, null))
            promise.resolve("shared")
          } catch (_: Exception) {
            promise.resolve("unavailable")
          }
        }
      }
    }
  }
}
