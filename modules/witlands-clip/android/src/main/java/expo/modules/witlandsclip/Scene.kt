package expo.modules.witlandsclip

import android.content.Context
import android.graphics.*
import android.net.Uri
import org.json.JSONObject
import java.io.File
import kotlin.math.min

internal const val WIDTH = 720
internal const val HEIGHT = 1280
internal const val FPS = 30
internal const val FRAMES = 150

private fun asset(context: Context, path: String): Bitmap {
  val uri = Uri.parse(path)
  val bitmap = when (uri.scheme) {
    "file" -> BitmapFactory.decodeFile(requireNotNull(uri.path))
    "asset" -> context.assets.open(requireNotNull(uri.path).trimStart('/')).use { BitmapFactory.decodeStream(it) }
    null -> {
      // Standalone releases can expose Android drawables by resource name.
      val id = context.resources.getIdentifier(path, "drawable", context.packageName)
      require(id != 0)
      BitmapFactory.decodeResource(context.resources, id, BitmapFactory.Options().apply { inScaled = false })
    }
    else -> null
  }
  return requireNotNull(bitmap)
}

internal class Scene(context: Context, json: String) {
  private val plan = JSONObject(json)
  private val frames = plan.getJSONArray("frames")
  private val images = mutableMapOf<String, Bitmap>()
  private val output = Bitmap.createBitmap(WIDTH, HEIGHT, Bitmap.Config.ARGB_8888)
  private val canvas = Canvas(output)
  private val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply {
    typeface = Typeface.create("sans-serif-black", Typeface.NORMAL)
    textAlign = Paint.Align.CENTER
  }

  init {
    require(plan.getInt("width") == WIDTH && plan.getInt("height") == HEIGHT &&
      plan.getInt("fps") == FPS && frames.length() == FRAMES)
    val files = plan.getJSONObject("files")
    for (key in files.keys()) images[key] = asset(context, files.getString(key))
  }

  private fun JSONObject.number(key: String) = getDouble(key).toFloat()

  fun frame(index: Int): Bitmap {
    val layers = frames.getJSONArray(index)
    for (i in 0 until layers.length()) {
      val a = layers.getJSONObject(i)
      val y = a.number("y")
      when (a.getString("kind")) {
        "wash" -> {
          val end = y + a.number("h")
          paint.alpha = 255
          paint.shader = LinearGradient(0f, y, 0f, end, Color.parseColor(a.getString("top")),
            Color.parseColor(a.getString("bottom")), Shader.TileMode.CLAMP)
          canvas.drawRect(0f, y, WIDTH.toFloat(), end, paint)
          paint.shader = null
        }
        "art" -> {
          val image = images.getValue(a.getString("key"))
          val cols = a.getInt("cols")
          val cell = a.getInt("cell")
          val w = image.width / cols
          val h = image.height / a.getInt("rows")
          val sx = (cell % cols) * w
          val sy = (cell / cols) * h
          val scale = min(a.number("w") / w, a.number("h") / h)
          val dx = scale * w / 2
          val dy = scale * h / 2
          val x = a.number("x")
          paint.alpha = (255 * a.number("alpha")).toInt()
          canvas.drawBitmap(image, Rect(sx, sy, sx + w, sy + h), RectF(x-dx, y-dy, x+dx, y+dy), paint)
        }
        "label" -> {
          val text = a.getString("text")
          paint.color = Color.parseColor(a.getString("color"))
          paint.alpha = (255 * a.number("alpha")).toInt()
          paint.textSize = a.number("size")
          paint.textSize *= min(1f, a.number("width") / paint.measureText(text).coerceAtLeast(1f))
          paint.setShadowLayer(1f, 0f, (paint.textSize / 18).coerceAtLeast(2f), 0xCC061830.toInt())
          canvas.drawText(text, a.number("x"), y - (paint.ascent() + paint.descent()) / 2, paint)
          paint.clearShadowLayer()
        }
        else -> error("Invalid layer")
      }
    }
    return output
  }

  fun card(file: File) {
    file.outputStream().use { check(frame(FRAMES - 1).compress(Bitmap.CompressFormat.PNG, 100, it)) }
  }

  fun release() {
    output.recycle()
    images.values.forEach { it.recycle() }
  }
}
