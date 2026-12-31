package expo.modules.witlandsclip;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.ImageFormat;
import android.media.Image;
import java.io.BufferedOutputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.GraphicsMode;
import static org.junit.Assert.*;

// Exercise the production Canvas, PNG writer and RGB to YUV conversion.
// Input planes are local fixtures. This deliberately stops before MediaCodec.
@RunWith(RobolectricTestRunner.class)
@Config(manifest = Config.NONE, sdk = 37)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
public class SceneCheck {
  private static final int W = 720, H = 1280;
  private static final Path dir = Path.of(System.getProperty("wit.output"));

  private static String plan(int number, String kind) throws Exception {
    return Files.readString(dir.resolve(number + "-" + kind + ".json"));
  }

  private static Scene scene(String json) {
    return new Scene(RuntimeEnvironment.getApplication(), json);
  }

  private static Bitmap card(Scene scene, String name) throws Exception {
    Path png = dir.resolve(name + ".png");
    scene.card(png.toFile());
    Bitmap result = BitmapFactory.decodeFile(png.toString());
    assertNotNull(result);
    assertEquals(W, result.getWidth());
    assertEquals(H, result.getHeight());
    return result;
  }

  // Compare samples in the opaque part of each hero against the original
  // WebP. Avoid transparent edges, where the background is meant to show.
  private static void checkHero(Bitmap screen, String json) throws Exception {
    JSONObject card = new JSONObject(json).getJSONObject("card");
    Bitmap hero = BitmapFactory.decodeFile(java.net.URI.create(card.getString("uri")).getPath());
    assertNotNull(hero);
    try {
      assertEquals(hero.getWidth(), hero.getHeight());
      double scale = hero.getWidth() / 393.0;
      int count = 0;
      long delta = 0;
      for (int y = 335; y < 718; y += 4) for (int x = 170; x < 550; x += 4) {
        int sx = (int)((x + 0.5 - 163.5) * scale);
        int sy = (int)((y + 0.5 - 329) * scale);
        int sample = hero.getPixel(sx, sy);
        if (Color.alpha(sample) < 254) continue;
        int actual = screen.getPixel(x, y);
        delta += Math.abs(Color.red(sample) - Color.red(actual)) +
                 Math.abs(Color.green(sample) - Color.green(actual)) +
                 Math.abs(Color.blue(sample) - Color.blue(actual));
        count++;
      }
      assertTrue("opaque pixels " + count, count > 600);
      double error = delta / (count * 3.0);
      assertTrue(card.getString("key") + " channel error " + error, error < 10.0);
    } finally { hero.recycle(); }
  }

  @Test public void portraitsMatchStillModeAfterInterruptedRendering() throws Exception {
    for (int i = 0; i < 28; i++) {
      String motion = plan(i, "motion");
      Scene movie = scene(motion);
      Scene still = scene(plan(i, "still"));
      try {
        movie.frame(71); // Simulate a codec failing mid-export.
        Bitmap png = card(movie, "card-" + i);
        checkHero(png, motion);
        assertTrue("still opening " + i, png.sameAs(still.frame(0)));
        assertTrue("still end " + i, png.sameAs(still.frame(149)));
        png.recycle();
      } finally {
        movie.release();
        still.release();
      }
    }
    System.out.println("PNG: 24 earned looks and 4 older formats matched original portraits and still frames");
  }

  @Test public void oldPlansAndMissingPortraitKeepTheLastFrame() throws Exception {
    JSONObject plan = new JSONObject(plan(21, "motion"));
    plan.getJSONObject("card").put("uri", dir.resolve("absent.webp").toUri().toString());
    for (String name : new String[]{"missing", "legacy"}) {
      if (name.equals("legacy")) plan.remove("card");
      Scene movie = scene(plan.toString());
      try {
        movie.frame(53);
        Bitmap last = card(movie, name);
        assertTrue(name, last.sameAs(movie.frame(149)));
        last.recycle();
      } finally { movie.release(); }
    }
  }

  // Nonzero offsets, unpadded last rows and shared interleaved chroma make
  // accidental writes outside the image observable.
  private static final class Channel extends Image.Plane {
    final ByteBuffer bytes;
    final int row, step, start;
    Channel(ByteBuffer bytes, int start, int row, int step) {
      this.bytes = bytes.duplicate().position(start);
      this.start = start;
      this.row = row;
      this.step = step;
    }
    public ByteBuffer getBuffer() { return bytes; }
    public int getRowStride() { return row; }
    public int getPixelStride() { return step; }

    void read(byte[] raw, int index, int width, int height) {
      for (int r = 0; r < height; ++r) {
        int src = start + r * row;
        if (step == 1) bytes.get(src, raw, index, width);
        else for (int c = 0; c < width; ++c) raw[index+c] = bytes.get(src + step*c);
        index += width;
      }
    }
  }

  private static final class Planes extends Image {
    final Channel y, u, v;
    private static ByteBuffer pixels(int width, int height, int stride, int start) {
      // Leave the gaps filled with zero. Valid limited-range samples are positive.
      return ByteBuffer.allocateDirect(start + (height-1) * stride + width);
    }
    Planes(int pad, int interleave) {
      int offset = pad == 0 ? 0 : 11;
      int stride = W + pad;
      y = new Channel(pixels(W, H, stride, offset), offset, stride, 1);
      if (interleave == 0) {
        u = new Channel(pixels(W/2, H/2, W/2 + pad, offset), offset, W/2 + pad, 1);
        v = new Channel(pixels(W/2, H/2, W/2 + 2*pad, offset), offset, W/2 + 2*pad, 1);
      } else {
        ByteBuffer uv = pixels(W, H/2, stride, offset);
        u = new Channel(uv, offset + (interleave < 0 ? 1 : 0), stride, 2);
        v = new Channel(uv, offset + (interleave < 0 ? 0 : 1), stride, 2);
      }
    }
    public int getFormat() { return ImageFormat.YUV_420_888; }
    public int getWidth() { return W; }
    public int getHeight() { return H; }
    public long getTimestamp() { return 0; }
    public int getTransform() { return 0; }
    public int getScalingMode() { return 0; }
    public Image.Plane[] getPlanes() { return new Image.Plane[]{ y, u, v }; }
    public void close() {}
    void unpack(byte[] raw) {
      y.read(raw, 0, W, H);
      u.read(raw, W*H, W/2, H/2);
      v.read(raw, W*H*5/4, W/2, H/2);
    }
    void checkGaps() {
      for (Channel c : new Channel[]{y, u, v}) {
        int begin = c.step == 1 ? c.start : Math.min(u.start, v.start);
        int width = c == y ? W : W/2*c.step;
        for (int i = 0; i < begin; ++i) assertEquals(0, c.bytes.get(i));
        for (int i = begin; i + c.row < c.bytes.capacity(); i += c.row) {
          for (int x = width; x < c.row; x++) assertEquals(0, c.bytes.get(i + x));
        }
      }
    }
  }

  private static final int SIZE = W*H*3/2;

  @Test public void limitedRangeAndChromaAveraging() {
    Bitmap b = Bitmap.createBitmap(W, H, Bitmap.Config.ARGB_8888);
    b.eraseColor(Color.BLACK);
    int[] patches = { Color.BLACK, Color.WHITE, Color.RED, Color.GREEN, Color.BLUE };
    int[][] ref = {{16,128,128}, {235,128,128}, {82,90,240}, {144,54,34}, {41,240,110}};
    try {
      for (int i = 0; i < patches.length; i++)
        for (int dx = 0; dx < 2; dx++) for (int dy = 0; dy < 2; dy++)
          b.setPixel(2*i + dx, dy, patches[i]);
      b.setPixel(10,0,Color.RED); b.setPixel(11,0,Color.GREEN);
      b.setPixel(10,1,Color.BLUE); b.setPixel(11,1,Color.WHITE);
      Planes planes = new Planes(0, 0);
      new Yuv().write(b, planes);
      byte[] raw = new byte[SIZE];
      planes.unpack(raw);
      for (int i = 0; i < ref.length; ++i)
        assertArrayEquals(ref[i], new int[]{raw[2*i]&255,raw[W*H+i]&255,raw[W*H*5/4+i]&255});
      assertEquals(128,raw[W*H+5]&255);
      assertEquals(128,raw[W*H*5/4+5]&255);
    } finally { b.recycle(); }
  }

  @Test public void paddedYuvMatchesBothOrdersOfInterleavedChroma() throws Exception {
    Scene movie = scene(plan(21, "motion"));
    try {
      Bitmap frame = movie.frame(87);
      Yuv converter = new Yuv();
      byte[] reference = new byte[SIZE];
      Planes compact = new Planes(0,0);
      converter.write(frame, compact);
      compact.unpack(reference);
      for (int order : new int[]{0, 1, -1}) {
        Planes layout = new Planes(32, order);
        converter.write(frame, layout);
        byte[] raw = new byte[SIZE];
        layout.unpack(raw);
        assertArrayEquals("chroma order " + order, reference, raw);
        layout.checkGaps();
      }
    } finally { movie.release(); }
  }

  @Test public void fiveSecondTimeline() throws Exception {
    boolean save = Boolean.getBoolean("wit.movie");
    Scene movie = scene(plan(21, "motion"));
    Set<Integer> samples = new HashSet<>();
    try (OutputStream file = save ?
        new BufferedOutputStream(Files.newOutputStream(dir.resolve("motion.yuv"))) : OutputStream.nullOutputStream()) {
      Yuv converter = new Yuv();
      Planes compact = new Planes(0, 0);
      byte[] raw = new byte[SIZE];
      for (int frame = 0; frame < 150; ++frame) {
        for (Image.Plane p : compact.getPlanes()) p.getBuffer().rewind();
        converter.write(movie.frame(frame), compact);
        compact.unpack(raw);
        file.write(raw);
        samples.add(Arrays.hashCode(raw));
      }
    } finally { movie.release(); }
    assertTrue("motion should span the timeline", samples.size() > 135);
    if (save) assertEquals((long)SIZE * 150, Files.size(dir.resolve("motion.yuv")));
    System.out.println("Timeline: " + samples.size() + " distinct frames from 150 samples");
  }
}
