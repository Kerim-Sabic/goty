package expo.modules.witlandsclip

import android.graphics.Bitmap
import android.media.Image
import android.media.MediaCodec
import android.media.MediaCodecInfo
import android.media.MediaFormat
import android.media.MediaMuxer
import android.os.SystemClock
import java.io.File

// BT.601 limited range, averaging each 2x2 chroma sample. A flexible input
// image may be planar or interleaved and each plane can have its own padding.
private class Yuv {
  private val pixels = IntArray(WIDTH * HEIGHT)
  private val line = ByteArray(WIDTH)

  fun write(frame: Bitmap, image: Image) {
    frame.getPixels(pixels, 0, WIDTH, 0, 0, WIDTH, HEIGHT)
    val (y, u, v) = image.planes
    val luma = y.buffer
    val cb = u.buffer
    val cr = v.buffer
    val yStart = luma.position()
    val uStart = cb.position()
    val vStart = cr.position()
    val us = u.pixelStride
    val vs = v.pixelStride
    require(y.pixelStride == 1)
    for (row in 0 until HEIGHT) {
      val pos = row * WIDTH
      for (col in 0 until WIDTH) {
        val p = pixels[pos + col]
        val r = (p shr 16) and 255
        val g = (p shr 8) and 255
        val b = p and 255
        line[col] = (16 + ((66*r + 129*g + 25*b + 128) shr 8)).toByte()
      }
      luma.position(yStart + row * y.rowStride)
      luma.put(line)
      if (row % 2 != 0) continue
      var ui = uStart + row / 2 * u.rowStride
      var vi = vStart + row / 2 * v.rowStride
      for (col in 0 until WIDTH step 2) {
        val i = pos + col
        val a = pixels[i]
        val b = pixels[i + 1]
        val c = pixels[i + WIDTH]
        val d = pixels[i + WIDTH + 1]
        fun channel(shift: Int) = (((a shr shift) and 255) + ((b shr shift) and 255) +
          ((c shr shift) and 255) + ((d shr shift) and 255) + 2) shr 2
        val red = channel(16)
        val green = channel(8)
        val blue = channel(0)
        cb.put(ui, (128 + ((-38*red - 74*green + 112*blue + 128) shr 8)).toByte())
        cr.put(vi, (128 + ((112*red - 94*green - 18*blue + 128) shr 8)).toByte())
        ui += us
        vi += vs
      }
    }
  }
}

internal fun movie(scene: Scene, file: File, checkJob: () -> Unit, progress: (Int) -> Unit) {
  val mime = MediaFormat.MIMETYPE_VIDEO_AVC
  val format = MediaFormat.createVideoFormat(mime, WIDTH, HEIGHT).apply {
    setInteger(MediaFormat.KEY_COLOR_FORMAT, MediaCodecInfo.CodecCapabilities.COLOR_FormatYUV420Flexible)
    setInteger(MediaFormat.KEY_BIT_RATE, 5_000_000)
    setInteger(MediaFormat.KEY_FRAME_RATE, FPS)
    setInteger(MediaFormat.KEY_I_FRAME_INTERVAL, 1)
    setInteger(MediaFormat.KEY_COLOR_STANDARD, MediaFormat.COLOR_STANDARD_BT601_NTSC)
    setInteger(MediaFormat.KEY_COLOR_RANGE, MediaFormat.COLOR_RANGE_LIMITED)
  }
  val encoder = MediaCodec.createEncoderByType(mime)
  try {
    encoder.configure(format, null, null, MediaCodec.CONFIGURE_FLAG_ENCODE)
    encoder.start()
    val mux = MediaMuxer(file.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
    try {
      val yuv = Yuv()
      val info = MediaCodec.BufferInfo()
      var track = -1
      var submitted = 0
      var written = 0
      var deadline = SystemClock.elapsedRealtime() + 15000L
      val eos = MediaCodec.BUFFER_FLAG_END_OF_STREAM
      while (true) {
        checkJob()
        check(SystemClock.elapsedRealtime() < deadline)
        if (submitted <= FRAMES) {
          val slot = encoder.dequeueInputBuffer(5000L)
          if (slot >= 0) {
            val time = submitted * 1_000_000L / FPS
            if (submitted == FRAMES) {
              encoder.queueInputBuffer(slot, 0, 0, time, eos)
            } else {
              val planes = requireNotNull(encoder.getInputImage(slot))
              yuv.write(scene.frame(submitted), planes)
              // queueInputBuffer transfers ownership of all input planes to the codec.
              encoder.queueInputBuffer(slot, 0, WIDTH * HEIGHT * 3 / 2, time, 0)
            }
            submitted++
            deadline = SystemClock.elapsedRealtime() + 15000L
          }
        }
        val slot = encoder.dequeueOutputBuffer(info, if (submitted > FRAMES) 10000L else 0L)
        if (slot == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
          check(track == -1)
          track = mux.addTrack(encoder.outputFormat)
          mux.start()
        } else if (slot >= 0) {
          try {
            if (info.size > 0 && info.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0) {
              check(track >= 0)
              val data = requireNotNull(encoder.getOutputBuffer(slot))
              data.position(info.offset)
              data.limit(info.offset + info.size)
              mux.writeSampleData(track, data, info)
              written++
              if (written % 5 == 0) progress(written)
              deadline = SystemClock.elapsedRealtime() + 15000L
            }
          } finally {
            encoder.releaseOutputBuffer(slot, false)
          }
          if (info.flags and eos != 0) break
        }
      }
      check(written == FRAMES && track >= 0)
      // Explicit end time defines the duration of the final sample.
      info.set(0, 0, FRAMES * 1_000_000L / FPS, eos)
      mux.writeSampleData(track, java.nio.ByteBuffer.allocateDirect(1), info)
      mux.stop()
    } finally {
      mux.release()
    }
  } finally {
    encoder.release()
  }
}
