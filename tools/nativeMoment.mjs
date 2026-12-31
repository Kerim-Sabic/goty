// Offline reference compositor for the native timeline. Does not emulate the device codecs.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright'
import { makeScene } from '../src/nativeMoment.ts'

const out = process.env.MOMENT_PROOF ? process.env.MOMENT_PROOF + '/' : 'tools/nativeMomentProof/'
mkdirSync(out, { recursive: true })
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const input = { world: 2, game: 'touchdown', score: 98, day: '2026-12-31', mode: 'daily',
    title: '', href: '', locale: 'en', hero: 'wardrobe/knight-0' }
  const shots = [input, { ...input, world: 0, game: 'nobody', locale: 'sr', hero: 'realm/heroes/mage', reduced: true },
    { ...input, world: 1, game: 'perfect', score: 100, locale: 'hr', hero: 'divine/mage' },
    { ...input, world: 4, game: 'scale', locale: 'bs', hero: 'wardrobe/rogue-2' }]
  const scenes = shots.map(makeScene)
  const assets = {}
  for (const key of new Set(scenes.flatMap(s => s.keys))) {
    assets[key] = 'data:image/webp;base64,' + readFileSync('assets/' + key + '.webp').toString('base64')
  }
  await page.evaluate(async ({ assets, scenes }) => {
    const images = {}
    await Promise.all(Object.entries(assets).map(async ([key, url]) => {
      const img = images[key] = new Image()
      img.src = url
      await img.decode()
    }))
    const canvas = document.createElement('canvas')
    canvas.width = 720
    canvas.height = 1280
    const c = canvas.getContext('2d')
    window.draw = (index, frame) => {
      for (const a of scenes[index].frames[frame]) {
        c.save()
        c.globalAlpha = a.alpha ?? 1
        if (a.kind === 'wash') {
          const g = c.createLinearGradient(0, a.y, 0, a.y + a.h)
          for (const [i, v] of [a.top, a.bottom].entries()) g.addColorStop(i, '#' + v.slice(3) + v.slice(1, 3))
          c.fillStyle = g
          c.fillRect(0, a.y, 720, a.h)
        } else if (a.kind === 'art') {
          for (const spot of a.contacts ?? []) {
            c.save()
            c.translate(spot.x, spot.y)
            c.scale(spot.rx, spot.ry)
            const shade = c.createRadialGradient(0, 0, 0, 0, 0, 1)
            shade.addColorStop(0, '#0C1C34')
            shade.addColorStop(1, '#0C1C3400')
            c.globalAlpha = spot.alpha
            c.fillStyle = shade
            c.fillRect(-1, -1, 2, 2)
            c.restore()
          }
          const img = images[a.key]
          const w = img.width / a.cols, h = img.height / a.rows
          const f = Math.min(a.w / w, a.h / h)
          c.drawImage(img, w * (a.cell % a.cols), h * Math.floor(a.cell / a.cols), w, h,
            a.x - w*f/2, a.y - h*f/2, w*f, h*f)
        } else {
          c.font = '900 ' + a.size + 'px Arial'
          if (c.measureText(a.text).width > a.width) {
            c.font = '900 ' + a.size * a.width / c.measureText(a.text).width + 'px Arial'
          }
          c.fillStyle = a.color
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.shadowColor = '#061830cc'
          c.shadowOffsetY = Math.max(2, a.size / 18)
          c.fillText(a.text, a.x, a.y)
        }
        c.restore()
      }
      return canvas
    }
  }, { assets, scenes })
  const preview = await page.evaluate(() => {
    const sheet = document.createElement('canvas')
    sheet.width = 1296
    sheet.height = 384
    ;[[0,0],[0,38],[0,149],[1,149],[2,149],[3,149]].forEach(([s,f],i) =>
      sheet.getContext('2d').drawImage(window.draw(s,f), 216 * i, 0, 216, 384))
    return sheet.toDataURL().split(',')[1]
  })
  writeFileSync(out + 'frames.png', Buffer.from(preview, 'base64'))
  const file = out + 'sample.mp4'
  const encoder = spawn('ffmpeg', ['-loglevel','error','-y','-f','image2pipe','-framerate','30',
    '-i','pipe:0','-an','-c:v','libx264','-threads','3','-preset','veryfast','-pix_fmt','yuv420p',
    '-movflags','+faststart',file], { stdio:['pipe','ignore','inherit'] })
  const done = once(encoder, 'close')
  for (let i = 0; i < 150; i++) {
    const data = await page.evaluate(i => window.draw(0,i).toDataURL('image/jpeg', .97).split(',')[1], i)
    if (!encoder.stdin.write(Buffer.from(data, 'base64'))) await once(encoder.stdin, 'drain')
  }
  encoder.stdin.end()
  assert.equal((await done)[0], 0)
  const streams = JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-of','json',file])).streams
  assert.equal(streams.length, 1)
  const { codec_name, width, height, duration, r_frame_rate, nb_frames } = streams[0]
  assert.deepEqual([codec_name, width, height, +duration, r_frame_rate, +nb_frames],
    ['h264',720,1280,5,'30/1',150])
  console.log('PASS reference', codec_name, width, height, duration, r_frame_rate, nb_frames, 'silent')
} finally {
  await browser.close()
}
