import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const repoRoot = path.resolve(__dirname, '..')
const cacheRoot = path.join(repoRoot, '.cache', 'moments')
const appDir = path.join(cacheRoot, 'app')
const distDir = path.join(cacheRoot, 'dist')
const framesDir = path.join(cacheRoot, 'frames')
const logDir = path.join(repoRoot, 'design-log', 'moments')

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ico': 'image/x-icon',
}

async function writeHarnessApp() {
  await mkdir(appDir, { recursive: true })
  await mkdir(framesDir, { recursive: true })
  await mkdir(logDir, { recursive: true })

  const relFonts = '../../../assets/fonts'
  const relMoment = '../../../src/Moment'
  const relUi = '../../../src/ui'

  await writeFile(
    path.join(appDir, 'package.json'),
    JSON.stringify({ name: 'moment-harness', private: true, version: '0.0.1', main: 'index.ts' }, null, 2),
  )

  await writeFile(
    path.join(appDir, 'app.json'),
    JSON.stringify(
      {
        expo: {
          name: 'Moment Harness',
          slug: 'moment-harness',
          version: '0.0.1',
          web: { bundler: 'metro', output: 'single', name: 'Moment Harness' },
        },
      },
      null,
      2,
    ),
  )

  await writeFile(
    path.join(appDir, 'metro.config.js'),
    `const path = require('node:path')
const { getDefaultConfig } = require(${JSON.stringify(path.join(repoRoot, 'node_modules', 'expo', 'metro-config.js'))})

const repoRoot = ${JSON.stringify(repoRoot)}
const config = getDefaultConfig(__dirname)
config.watchFolders = [repoRoot]
config.resolver.nodeModulesPaths = [path.join(repoRoot, 'node_modules')]
config.resolver.disableHierarchicalLookup = false
module.exports = config
`,
  )

  await writeFile(
    path.join(appDir, 'tsconfig.json'),
    JSON.stringify({ extends: 'expo/tsconfig.base', compilerOptions: { strict: true } }, null, 2),
  )

  await writeFile(
    path.join(appDir, 'index.ts'),
    `import { registerRootComponent } from 'expo'
import App from './App'
registerRootComponent(App)
`,
  )

  await writeFile(
    path.join(appDir, 'App.tsx'),
    `import React from 'react'
import { StatusBar, View, useWindowDimensions } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import { useFonts } from 'expo-font'
import { Moment } from '${relMoment}'
import { Screen, center, ink } from '${relUi}'
import type { GameId, Locale, Mode } from '../../../packages/game-core/common'

function Stage() {
  const { width, height } = useWindowDimensions()
  const safe = useSafeAreaInsets()
  const h = height - safe.top - safe.bottom
  const w = Math.round(Math.min(width - safe.left - safe.right, Math.max(420, h * 0.615), 650))
  const q = new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '')
  const game = (q.get('game') || 'scale') as GameId
  const mode = (q.get('mode') || 'daily') as Mode
  const locale = (q.get('locale') || 'en') as Locale
  const score = Number(q.get('score') ?? 92)
  const world = Number(q.get('world') ?? 1)
  const title = q.get('title') || 'To Scale'
  const hero = q.get('hero') || 'wardrobe/knight-0'
  const href = q.get('href') || 'https://witlands.app/c?game=scale&mode=daily&seed=25'
  const reduced = q.get('reduced') === '1'
  const large = q.get('large') === '1'
  const calm = q.get('calm') === '1'
  return (
    <View style={{ flex: 1, ...center, backgroundColor: ink, marginTop: safe.top, marginBottom: safe.bottom }}>
      <Screen.Provider value={{ w, h, reduced, large, calm, tap: () => {} }}>
        <View style={{ width: w, height: h, overflow: 'hidden', backgroundColor: ink }}>
          <Moment
            title={title}
            game={game}
            score={score}
            mode={mode}
            href={href}
            world={world}
            hero={hero}
            locale={locale}
            exit={() => { (window as any).__momentExited = true }}
          />
        </View>
      </Screen.Provider>
    </View>
  )
}

export default function App() {
  const [ready, error] = useFonts({
    Bricolage: require('${relFonts}/Bricolage.ttf'),
    Onest: require('${relFonts}/Onest.ttf'),
    Black: require('${relFonts}/Black.ttf'),
  })
  if (error) throw error
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: ink }}>
      <StatusBar hidden />
      <SafeAreaProvider>{ready && <Stage />}</SafeAreaProvider>
    </GestureHandlerRootView>
  )
}
`,
  )
}

function buildHarness() {
  console.log('Exporting isolated Expo Web harness into .cache/moments/dist ...')
  const expoCli = path.join(repoRoot, 'node_modules', 'expo', 'bin', 'cli')
  const res = spawnSync(
    process.execPath,
    [expoCli, 'export', '--platform', 'web', '--output-dir', distDir],
    {
      cwd: appDir,
      stdio: 'inherit',
      env: { ...process.env, NODE_ENV: 'production', CI: '1' },
    },
  )
  if (res.status !== 0) {
    throw new Error(`expo export failed with exit code ${res.status}`)
  }
}

function startStaticServer(rootDir) {
  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      try {
        const reqPath = decodeURIComponent((req.url || '/').split('?')[0])
        if (reqPath === '/favicon.ico') {
          res.writeHead(204)
          res.end()
          return
        }
        let filePath = path.join(rootDir, reqPath === '/' ? 'index.html' : reqPath)
        if (!filePath.startsWith(rootDir)) {
          res.writeHead(403)
          res.end()
          return
        }
        let data
        try {
          const st = await stat(filePath)
          if (st.isDirectory()) filePath = path.join(filePath, 'index.html')
          data = await readFile(filePath)
        } catch {
          filePath = path.join(rootDir, 'index.html')
          data = await readFile(filePath)
        }
        const ext = path.extname(filePath).toLowerCase()
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' })
        res.end(data)
      } catch (err) {
        res.writeHead(500)
        res.end(String(err))
      }
    })
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      resolve({ server, url: `http://127.0.0.1:${addr.port}/` })
    })
  })
}

async function waitReady(page) {
  await page.getByTestId('moment').waitFor({ timeout: 25000 })
  await page.getByTestId('moment-card').waitFor({ timeout: 25000 })
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all(Array.from(document.images, (img) => img.decode().catch(() => {})))
  })
  await page.waitForTimeout(300)
}

function probeVideo(filePath) {
  const raw = execFileSync(
    'ffprobe',
    ['-v', 'error', '-count_frames', '-show_format', '-show_streams', '-print_format', 'json', filePath],
    { encoding: 'utf8' },
  )
  const parsed = JSON.parse(raw)
  const stream = parsed.streams.find((s) => s.codec_type === 'video')
  assert.ok(stream, `No video stream in ${filePath}`)
  let duration = Number(stream.duration ?? parsed.format?.duration ?? NaN)
  if (!Number.isFinite(duration) || duration <= 0) {
    // Some MediaRecorder WebM files omit header duration; derive from last packet pts_time.
    const pktRaw = execFileSync(
      'ffprobe',
      ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', filePath],
      { encoding: 'utf8' },
    )
    const times = pktRaw
      .trim()
      .split(/\r?\n/)
      .map(Number)
      .filter((n) => Number.isFinite(n))
    if (times.length > 0) duration = Math.max(...times)
  }
  const frames = Number(stream.nb_read_frames ?? 0)
  return {
    codec: stream.codec_name,
    width: stream.width,
    height: stream.height,
    durationSec: Number(duration.toFixed(3)),
    frames,
    bytes: Number(parsed.format?.size ?? 0),
    formatName: parsed.format?.format_name,
  }
}

function extractStripAndDiff(mp4Path, stripOutPath) {
  const timestamps = [0.3, 1.5, 3.0, 4.6]
  const frameFiles = []
  for (let i = 0; i < timestamps.length; i++) {
    const out = path.join(framesDir, `f${i + 1}.png`)
    execFileSync('ffmpeg', ['-y', '-ss', String(timestamps[i]), '-i', mp4Path, '-frames:v', '1', out], {
      stdio: 'pipe',
    })
    frameFiles.push(out)
  }
  // Stitch 4-panel horizontal contact strip scaled to 270x480 each (1080x480 total)
  execFileSync(
    'ffmpeg',
    [
      '-y',
      '-i', frameFiles[0],
      '-i', frameFiles[1],
      '-i', frameFiles[2],
      '-i', frameFiles[3],
      '-filter_complex',
      '[0:v]scale=270:480[v0];[1:v]scale=270:480[v1];[2:v]scale=270:480[v2];[3:v]scale=270:480[v3];[v0][v1][v2][v3]hstack=inputs=4',
      stripOutPath,
    ],
    { stdio: 'pipe' },
  )

  // Compute mean absolute RGB diff between consecutive decoded frames via Python + Pillow
  const py = `
from PIL import Image, ImageChops, ImageStat
import json, sys
paths = sys.argv[1:]
imgs = [Image.open(p).convert('RGB') for p in paths]
diffs = []
for i in range(1, len(imgs)):
    d = ImageChops.difference(imgs[i-1], imgs[i])
    stat = ImageStat.Stat(d)
    diffs.append(round(sum(stat.mean)/3, 3))
print(json.dumps(diffs))
`
  const diffsRaw = execFileSync('python', ['-c', py, ...frameFiles], { encoding: 'utf8' })
  return JSON.parse(diffsRaw)
}

async function run() {
  const skipBuild = process.env.SKIP_BUILD === '1'
  await writeHarnessApp()
  if (!skipBuild) buildHarness()

  const { server, url } = await startStaticServer(distDir)
  const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const errors = []
  const httpErrors = []
  const report = { url, shots: [], checks: {}, exports: {}, errors, httpErrors }

  try {
    // 1. Multi-viewport visual captures + auto-share guard + real animation check
    const scenarios = [
      {
        file: '390-daily-en-petalreach.png',
        viewport: { width: 390, height: 844 },
        colorScheme: 'light',
        query: 'mode=daily&game=scale&score=92&world=1&hero=wardrobe/knight-0&locale=en&title=To%20Scale',
        checkMotion: true,
      },
      {
        file: '320-daily-sr-large.png',
        viewport: { width: 320, height: 568 },
        colorScheme: 'dark',
        query: 'mode=daily&game=nobody&score=100&world=2&hero=monthly/0&locale=sr&large=1&title=' + encodeURIComponent('Нико то није рекао'),
      },
      {
        file: '360-win-sr-emberfall-large.png',
        viewport: { width: 360, height: 740 },
        colorScheme: 'dark',
        query: 'mode=endless&game=perfect&score=88&world=3&hero=divine/mage&locale=sr&large=1&title=%D0%A1%D0%B0%D0%B2%D1%80%D1%88%D0%B5%D0%BD%D0%BE',
      },
      {
        file: '430-duel-bs-sunken.png',
        viewport: { width: 430, height: 932 },
        colorScheme: 'light',
        query: 'mode=duel&game=nobody&score=100&world=5&hero=wardrobe/rogue-3&locale=bs&title=Niko%20to%20nije%20rekao',
      },
      {
        file: '1366-daily-hr-cloudbreak.png',
        viewport: { width: 1366, height: 768 },
        colorScheme: 'light',
        query: 'mode=daily&game=lockpick&score=76&world=0&hero=wardrobe/barbarian-1&locale=hr&title=Brava',
      },
      {
        file: '390-reduced-meridian.png',
        viewport: { width: 390, height: 844 },
        colorScheme: 'dark',
        query: 'mode=war&game=touchdown&score=64&world=2&hero=wardrobe/mage-2&locale=en&reduced=1&title=Touchdown',
      },
    ]

    for (const s of scenarios) {
      const ctx = await browser.newContext({
        viewport: s.viewport,
        colorScheme: s.colorScheme,
        isMobile: s.viewport.width < 600,
        hasTouch: s.viewport.width < 600,
      })
      const page = await ctx.newPage()
      await page.addInitScript(() => {
        window.__shareCalls = []
        window.__copyCalls = []
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: async (text) => { window.__copyCalls.push(text) },
          },
        })
        Object.defineProperty(navigator, 'share', {
          configurable: true,
          value: async (data) => {
            window.__shareCalls.push({
              title: data.title,
              text: data.text,
              url: data.url,
              files: data.files ? data.files.map((f) => ({ name: f.name, type: f.type, size: f.size })) : [],
            })
          },
        })
        Object.defineProperty(navigator, 'canShare', {
          configurable: true,
          value: (data) => Boolean(data && (!data.files || data.files.length > 0)),
        })
      })
      page.on('pageerror', (e) => errors.push(`${s.file}: ${e.message}`))
      page.on('console', (m) => { if (m.type() === 'error') errors.push(`${s.file} console: ${m.text()}`) })
      page.on('response', (r) => { if (r.status() >= 400) httpErrors.push(`${s.file} ${r.status()} ${r.url()}`) })

      await page.goto(`${url}?${s.query}`, { waitUntil: 'domcontentloaded' })
      await waitReady(page)

      // Zero auto-share / auto-copy on mount
      const autoShares = await page.evaluate(() => window.__shareCalls.length)
      const autoCopies = await page.evaluate(() => window.__copyCalls.length)
      assert.equal(autoShares, 0, `${s.file} auto-shared on mount!`)
      assert.equal(autoCopies, 0, `${s.file} auto-copied on mount!`)

      // Zero horizontal overflow
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
      assert.equal(scrollWidth, s.viewport.width, `${s.file} overflow: ${scrollWidth} != ${s.viewport.width}`)

      // All visible images loaded cleanly
      const imgReport = await page.evaluate(() => {
        const imgs = Array.from(document.images)
        return {
          total: imgs.length,
          broken: imgs.filter((i) => i.naturalWidth === 0).map((i) => i.src),
        }
      })
      assert.equal(imgReport.broken.length, 0, `${s.file} broken images: ${imgReport.broken.join(', ')}`)

      // Primary CTA and secondary buttons visible inside viewport without clipping
      const btnBoxes = await page.evaluate(() => {
        const ids = ['moment-share', 'moment-card', 'moment-clip', 'moment-copy']
        return ids.map((id) => {
          const el = document.querySelector(`[data-testid="${id}"]`)
          if (!el) return { id, missing: true }
          const r = el.getBoundingClientRect()
          return { id, top: r.top, bottom: r.bottom, left: r.left, right: r.right, height: r.height }
        })
      })
      for (const b of btnBoxes) {
        assert.ok(!b.missing, `${s.file} missing ${b.id}`)
        assert.ok(b.top >= 0 && b.bottom <= s.viewport.height + 1, `${s.file} ${b.id} clipped vertically: ${JSON.stringify(b)}`)
      }

      if (s.checkMotion) {
        const card = page.getByTestId('moment-card')
        const snap1 = await card.screenshot()
        await page.waitForTimeout(380)
        const snap2 = await card.screenshot()
        assert.notEqual(Buffer.compare(snap1, snap2), 0, 'Expected live animated sprite motion in moment-card')
        report.checks.cardAnimates = true
      }

      // Capture final settled screenshot (allow Tally 600ms settle on non-reduced)
      await page.waitForTimeout(550)
      await page.screenshot({ path: path.join(logDir, s.file) })
      report.shots.push({ file: s.file, viewport: s.viewport, scrollWidth, images: imgReport.total })
      console.log(`Shot: design-log/moments/${s.file}`)

      if (s.file === '390-daily-en-petalreach.png') {
        // Test Copy link
        await page.getByTestId('moment-copy').click()
        await page.getByTestId('moment-status').waitFor({ timeout: 3000 })
        const copied = await page.evaluate(() => window.__copyCalls)
        assert.equal(copied.length, 1)
        assert.ok(copied[0].includes('92/100'))
        assert.ok(copied[0].includes('https://witlands.app/c?game=scale&mode=daily&seed=25'))
        report.checks.copyLink = true

        // Test Web Share Tap 1 (link share before clip)
        await page.getByTestId('moment-share').click()
        await page.waitForTimeout(200)
        const shares1 = await page.evaluate(() => window.__shareCalls)
        assert.equal(shares1.length, 1)
        assert.equal(shares1[0].url, 'https://witlands.app/c?game=scale&mode=daily&seed=25')
        assert.equal(shares1[0].files.length, 0)
        report.checks.webShareLinkTap = true

        // Test real 5s MP4 Clip Export + download + Web Share Tap 2 (file share)
        const downloadPromise = page.waitForEvent('download', { timeout: 25000 })
        await page.getByTestId('moment-clip').click()
        await page.getByTestId('moment-progress').waitFor({ timeout: 5000 })
        report.checks.progressBarShown = true
        const download = await downloadPromise
        const mp4Path = path.join(cacheRoot, 'clip-mp4.mp4')
        await download.saveAs(mp4Path)
        console.log('Saved MP4:', download.suggestedFilename(), '->', mp4Path)

        // Tap 2: Share recorded 5s MP4 file via Web Share Level 2
        await page.waitForTimeout(250)
        await page.getByTestId('moment-share').click()
        await page.waitForTimeout(250)
        const shares2 = await page.evaluate(() => window.__shareCalls)
        assert.equal(shares2.length, 2)
        assert.equal(shares2[1].files.length, 1)
        assert.equal(shares2[1].files[0].type, 'video/mp4')
        assert.ok(shares2[1].files[0].size > 20000)
        report.checks.webShareFileTap = shares2[1].files[0]

        const mp4Probe = probeVideo(mp4Path)
        assert.equal(mp4Probe.width, 720)
        assert.equal(mp4Probe.height, 1280)
        assert.ok(mp4Probe.durationSec >= 4.5 && mp4Probe.durationSec <= 5.8, `MP4 duration out of bounds: ${mp4Probe.durationSec}`)
        assert.ok(mp4Probe.frames >= 60, `MP4 frame count too low: ${mp4Probe.frames}`)
        assert.ok(mp4Probe.bytes > 20000, `MP4 size too small: ${mp4Probe.bytes}`)

        const stripPath = path.join(logDir, 'clip-decoded-strip.png')
        const frameDiffs = extractStripAndDiff(mp4Path, stripPath)
        assert.ok(frameDiffs.some((d) => d > 0.5), `MP4 frames look frozen: ${JSON.stringify(frameDiffs)}`)
        report.exports.mp4 = { filename: download.suggestedFilename(), ...mp4Probe, frameDiffs }
      }

      await ctx.close()
    }

    // 2. Web Share unavailable fallback -> copies link cleanly
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
      const page = await ctx.newPage()
      await page.addInitScript(() => {
        window.__copyCalls = []
        Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
        Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined })
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: { writeText: async (text) => { window.__copyCalls.push(text) } },
        })
      })
      await page.goto(`${url}?mode=daily&game=scale&score=92&world=1&hero=wardrobe/knight-0&locale=en`, { waitUntil: 'domcontentloaded' })
      await waitReady(page)
      await page.getByTestId('moment-share').click()
      await page.getByTestId('moment-status').waitFor({ timeout: 3000 })
      const copied = await page.evaluate(() => window.__copyCalls)
      assert.equal(copied.length, 1)
      report.checks.shareUnavailableFallbackToCopy = true
      await ctx.close()
    }

    // 3. Forced WebM export (hide video/mp4)
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
      const page = await ctx.newPage()
      await page.addInitScript(() => {
        const orig = MediaRecorder.isTypeSupported.bind(MediaRecorder)
        MediaRecorder.isTypeSupported = (m) => (m.startsWith('video/mp4') ? false : orig(m))
      })
      page.on('pageerror', (e) => errors.push(`webm: ${e.message}`))
      await page.goto(`${url}?mode=daily&game=perfect&score=88&world=3&hero=divine/mage&locale=en&title=Perfect`, { waitUntil: 'domcontentloaded' })
      await waitReady(page)
      const downloadPromise = page.waitForEvent('download', { timeout: 25000 })
      await page.getByTestId('moment-clip').click()
      const download = await downloadPromise
      const webmPath = path.join(cacheRoot, 'clip-webm.webm')
      await download.saveAs(webmPath)
      console.log('Saved WebM:', download.suggestedFilename(), '->', webmPath)
      const webmProbe = probeVideo(webmPath)
      assert.equal(webmProbe.width, 720)
      assert.equal(webmProbe.height, 1280)
      assert.ok(webmProbe.durationSec >= 4.5 && webmProbe.durationSec <= 5.8, `WebM duration out of bounds: ${webmProbe.durationSec}`)
      assert.ok(webmProbe.frames >= 60, `WebM frame count too low: ${webmProbe.frames}`)
      assert.ok(webmProbe.bytes > 20000, `WebM size too small: ${webmProbe.bytes}`)
      report.exports.webm = { filename: download.suggestedFilename(), ...webmProbe }
      await ctx.close()
    }

    // 4. Codec-unavailable PNG card fallback
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
      const page = await ctx.newPage()
      await page.addInitScript(() => {
        Object.defineProperty(window, 'MediaRecorder', { configurable: true, value: undefined })
      })
      await page.goto(`${url}?mode=daily&game=scale&score=92&world=1&hero=wardrobe/knight-0&locale=en`, { waitUntil: 'domcontentloaded' })
      await waitReady(page)
      const clipBtnText = await page.getByTestId('moment-clip').innerText()
      assert.match(clipBtnText, /Save card/i, `Expected fallback button label, got: ${clipBtnText}`)
      const downloadPromise = page.waitForEvent('download', { timeout: 10000 })
      await page.getByTestId('moment-clip').click()
      const download = await downloadPromise
      const pngPath = path.join(cacheRoot, 'fallback-card.png')
      await download.saveAs(pngPath)
      const buf = readFileSync(pngPath)
      assert.equal(buf[0], 0x89)
      assert.equal(buf[1], 0x50)
      assert.equal(buf[2], 0x4e)
      assert.equal(buf[3], 0x47)
      const dims = JSON.parse(
        execFileSync('python', ['-c', 'from PIL import Image; import json,sys; print(json.dumps(Image.open(sys.argv[1]).size))', pngPath], { encoding: 'utf8' }),
      )
      assert.deepEqual(dims, [720, 1280])
      report.exports.pngFallback = { filename: download.suggestedFilename(), width: dims[0], height: dims[1], bytes: buf.length }
      console.log('Saved PNG fallback:', download.suggestedFilename(), '->', pngPath)
      await ctx.close()
    }

    assert.equal(errors.length, 0, `Page/console errors: ${errors.join(' | ')}`)
    assert.equal(httpErrors.length, 0, `HTTP errors: ${httpErrors.join(' | ')}`)

    await writeFile(path.join(logDir, 'verification.json'), JSON.stringify(report, null, 2))
    console.log('\nVerification passed!')
    console.log(JSON.stringify(report.exports, null, 2))
  } finally {
    await browser.close()
    server.close()
  }
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
