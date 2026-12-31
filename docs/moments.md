# Spoiler-Free Moment Cards & 5-Second Vertical Clips

Local share card component and platform clip exporter for Witlands. Triggered strictly by user tap (no auto-sharing, auto-copying, or auto-recording on mount) and with zero network uploads or new runtime dependencies.

## Interfaces

### `src/Moment.tsx`
Named export `Moment` taking `MomentProps`:

```ts
export type MomentProps = {
  title: string
  game: GameId
  score: number
  mode: Mode
  href: string
  world: number
  hero: string
  locale: Locale
  exit: () => void
}
```

- Uses shared Witlands UI primitives (`src/ui.tsx`, `src/Chrome.tsx`, `src/Motion.tsx`, `src/Realms.tsx`) and real Blender WebP art/sprites (`src/art.ts`).
- `hero` accepts `wardrobe/{knight,mage,rogue,barbarian}-{0..3}` (`4×3` cheer sheet, 12 frames), `divine/{knight,mage,rogue,barbarian}` (`4×4` loop sheet, 16 frames), or `realm/heroes/{knight,mage}` (`4×3` cheer sheet, 12 frames). Unknown keys fall back safely to `wardrobe/knight-0`.
- `world` maps `0..5` directly to `src/Realms.tsx` (`Cloudbreak`, `Petalreach`, `Meridian`, `Emberfall`, `Frostveil`, `Sunken Crown`).
- `testID` hooks: `moment`, `moment-card`, `moment-exit`, `moment-share`, `moment-clip`, `moment-cancel`, `moment-copy`, `moment-progress`, `moment-status`, `moment-score`.

### `src/clip.ts` & `src/clip.web.ts`
Both files stay free of top-level `react-native`, `expo-asset`, or `./art` imports so Node 24 tests import them directly. `src/clip.web.ts` does not import `./clip` (avoiding Metro web self-import).

- **Native (`src/clip.ts`):** `getClipCapabilities()` reports `{ canRecordVideo: false, canShareNative: true }`; `exportClip()` returns `{ ok: false, reason: 'codec-unavailable' }`. `Moment` shares the spoiler-free card summary + browser challenge link via React Native `Share.share` (iOS passes `url` separately; Android includes `href` in `message`) and shows a selectable URL fallback.
- **Web (`src/clip.web.ts`):** Renders a `720×1280` 5-second vertical animation at `30 fps` onto an offscreen Canvas 2D using loaded real Blender WebPs (`realm/sky/*`, `realm/parallax/meridian`, `realm/flight/*`, `realm/atlas/256-*`, `icons/*`, `games/*`, and real `cheer`/`loop` sprite sheets), records locally via `HTMLCanvasElement.captureStream(30)` + `MediaRecorder` (`3.5 Mbps`) trying H.264 MP4 then VP9/VP8 WebM, and falls back to a crisp `720×1280` PNG card when no video codec is available.

## Spoiler-Free & Two-Tap Share Flow

- `buildSharePayload()` accepts only brand, localized mode label, UTC `YYYY-MM-DD` (when `mode === 'daily'`), game title, realm name, clamped integer score `0–100`, 5-pip diamond mastery bar (`◆`/`◇`), localized challenge callout (`Beat {score} in browser`), and sanitized `href` (`https:`, `http:`, or relative `/path`). Control characters, `javascript:`, `data:`, `vbscript:`, and `//` protocol-relative URLs are rejected. Prompts, answers, and move histories are never accepted or displayed.
- **Tap 1 (`moment-share`):** Opens native Share or Web Share immediately with the spoiler-free summary and playable browser link; falls back to copying the link if Web Share is unavailable or denied.
- **Clip export (`moment-clip`):** On supported browsers, records & downloads the 5s MP4/WebM clip (or PNG fallback card when `MediaRecorder`/codecs are absent) with live progress and cancel support, keeping the `Blob` ready so tapping `moment-share` shares the actual file via Web Share Level 2 (`navigator.canShare({ files })` with base MIME stripped of `;codecs=...`).
- **Reduced motion / Calm mode:** Holds static hero portrait and full settled score immediately.

## Verification Results (2026-12-31)

Run these commands from the repository root.
- `npm.cmd run check` (`tsc --noEmit`) — exit `0`.
- `npm.cmd test` (`node --test tests/*.test.mjs`) — exit `0` (`28/28` pass, including 6 new tests in `tests/moment.test.mjs`).
- `node tools/moment.mjs` — exports an isolated Expo Web harness into gitignored `.cache/moments/dist`, verifies zero console/page/HTTP errors, zero auto-share/copy on mount, zero overflow across `390×844`, `360×740` (dark + `large=1` + Serbian Cyrillic), `430×932` (Bosnian), `1366×768` (Croatian), and `390×844` (`reduced=1`, Meridian), Copy link, Web Share Tap 1 (link), Web Share Tap 2 (`video/mp4` file), Web Share unavailable fallback to copy, and `ffprobe`/`ffmpeg` decode:

| Export | Codec / Format | Dimensions | Duration | Decoded Frames | Bytes |
| :--- | :--- | :--- | ---: | ---: | ---: |
| `witlands-daily-scale-92.mp4` | `h264` (`mov,mp4,m4a,3gp,3g2,mj2`) | `720×1280` | `4.979 s` | `142` | `1,018,938` |
| `witlands-daily-perfect-88.webm` | `vp9` (`matroska,webm`) | `720×1280` | `4.924 s` | `147` | `1,786,533` |
| `witlands-daily-scale-92.png` (fallback) | `image/png` | `720×1280` | still | `1` | `1,192,746` |

Decoded MP4 frame-to-frame mean RGB diffs (`0.3s → 1.5s → 3.0s → 4.6s`): `[12.242, 8.654, 7.004]`. Visual artifacts are saved in `design-log/moments/` (`clip-decoded-strip.png` and the 5 viewport PNGs).

## Official Documentation References (checked 2026-12-31)

- React Native `Share`: https://reactnative.dev/docs/share
- MDN Web Share API (`navigator.share`, `navigator.canShare`, shareable types): https://developer.mozilla.org/en-US/docs/Web/API/Web_Share_API
- MDN `MediaRecorder.isTypeSupported()`: https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/isTypeSupported_static
- MDN `HTMLCanvasElement.captureStream()`: https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/captureStream
- Expo `Asset`: https://docs.expo.dev/versions/latest/sdk/asset/

## Open / Unverified Areas

- Physical iOS (`UIActivityViewController`) and Android Sharesheet invocation via React Native `Share.share` were not tested on hardware.
- Live `MediaRecorder` encoding on Safari/iOS WebKit and Firefox was not run locally (only Chromium MP4/VP9/PNG fallback plus unit tests).
- Wiring `Moment` into the win/results screen and challenge URL routing belongs to the shell owner (`App.tsx` / `src/Game.tsx` untouched).
