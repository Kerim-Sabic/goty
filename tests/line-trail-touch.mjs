// One Line: restoring a cut line in the real game. Static loopback only.
//   $env:GAME_URL='http://127.0.0.1:8577/'; node --no-warnings tests/line-trail-touch.mjs --before
//   $env:GAME_URL='http://127.0.0.1:<build with src/Line.tsx>/'; node --no-warnings tests/line-trail-touch.mjs --strict
// One browser at a time. ENGINE=chromium (default) or webkit.
// --before reproduces the lost line on an older build. --strict checks Restore.
import { chromium, webkit } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { line, solveLine, extendPathToCell, clearPath } from '../packages/game-core/line.ts'

const base = process.env.GAME_URL ?? 'http://127.0.0.1:8577/'
if (!/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base) || new URL(base).href !== base) throw Error('Numeric HTTP loopback only')
const before = process.argv.includes('--before')
if (before === process.argv.includes('--strict')) throw Error('Choose --before or --strict')
const engine = process.env.ENGINE ?? 'chromium'
const driver = { chromium, webkit }[engine]
if (!driver) throw Error('ENGINE must be chromium or webkit')
const out = '.cache/quality/claude/line-trail/' + new URL(base).port + '/' + (before ? 'before' : 'strict')
await mkdir(out, { recursive: true })

// Seed 25, easy. Start 18. Cells 0..24 in reading order.
const round = line.generate(25, 'easy', 'en', 'endless')
const sol = solveLine(round)
const model = (cells) => cells.reduce((p, c) => extendPathToCell(round, p, c).path, clearPath(round))
// Draw to 16 (15 squares), brush 21 (drawn 9 steps earlier), keep moving back onto 16.
const upTo16 = sol.slice(0, sol.indexOf(16) + 1)
const afterSlip = model([...upTo16.slice(1), 21, 16])
const RESTORE = { en: 'Restore', sr: 'Врати' }
const UNDO = { en: 'Undo', sr: 'Корак назад' }

const reports = []
const browser = await driver.launch()
try {
  for (const locale of ['en', 'sr']) reports.push(await exercise(locale))
} finally {
  await browser.close()
}
await writeFile(out + '/' + engine + '.json', JSON.stringify(reports, null, 2))
for (const r of reports) console.log(r.tag, r.issues.length ? r.issues : 'ok', JSON.stringify(r.observed))
if (reports.some((r) => r.issues.length)) process.exitCode = 1

async function exercise(locale) {
  const sr = locale === 'sr'
  const viewport = sr ? { width: 320, height: 568 } : { width: 390, height: 844 }
  const ctx = await browser.newContext({ isMobile: engine === 'chromium', hasTouch: true, viewport, locale: sr ? 'sr-RS' : 'en-US', serviceWorkers: 'block' })
  const p = await ctx.newPage()
  const cdp = engine === 'chromium' ? await ctx.newCDPSession(p) : null
  const tag = engine + '-' + locale
  const row = { tag, observed: {}, issues: [] }
  const check = (flag, label) => { if (!flag) row.issues.push(label) }
  const id = (k) => p.getByTestId('line-' + k)
  const shot = (k) => p.screenshot({ path: out + '/' + tag + '-' + k + '.png' })
  const frame = () => p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(true)))))
  let grid, held, stage = 'open'
  const point = (i) => ({ x: Math.round(grid.x + ((i % 5) + 0.5) * grid.unit), y: Math.round(grid.y + (Math.floor(i / 5) + 0.5) * grid.unit) })
  const send = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints })
  async function down(i) {
    held = { ...point(i), id: 1 }
    if (cdp) await send('touchStart', [held])
    else { await p.mouse.move(held.x, held.y); await p.mouse.down() }
  }
  async function move(i, steps = 3) {
    const to = point(i), from = held
    for (let n = 1; n <= steps; n++) {
      held = { id: 1, x: Math.round(from.x + ((to.x - from.x) * n) / steps), y: Math.round(from.y + ((to.y - from.y) * n) / steps) }
      if (cdp) await send('touchMove', [held])
      else await p.mouse.move(held.x, held.y)
    }
  }
  async function up() {
    if (cdp) await send('touchEnd', [])
    else await p.mouse.up()
    held = null
  }
  async function press(name) {
    const b = await id(name).boundingBox()
    check(b && b.width >= 44 && b.height >= 44 && b.x >= 0 && b.y >= 0 && b.x + b.width <= viewport.width && b.y + b.height <= viewport.height, name + ' bounds')
    await p.touchscreen.tap(Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2))
  }
  async function read() {
    await frame()
    return p.evaluate(() => {
      const board = document.querySelector('[data-testid=line-board]')
      const undo = document.querySelector('[data-testid=line-undo]')
      const nums = board.getAttribute('aria-label').match(/\d+/g).map(Number)
      const text = undo.textContent.trim()
      const label = undo.getAttribute('aria-label')
      let clipped = false
      for (const el of undo.querySelectorAll('*')) if (el.scrollWidth > el.clientWidth + 1 && el.textContent.trim()) clipped = true
      const disabled = undo.getAttribute('aria-disabled') === 'true' || undo.hasAttribute('disabled')
      return {
        n: nums[0], next: nums[2], count: parseInt(document.querySelector('[data-testid=line-progress]').textContent, 10),
        undo: text, undoLabel: label, clipped, disabled,
        hint: document.querySelector('[data-testid=line-hint]').textContent.trim(),
      }
    })
  }
  const expectN = async (name, n) => {
    const s = (row.observed[name] = await read())
    check(s.n === n && s.count === n, `${name} count ${s.n}/${s.count} expected ${n}`)
    return s
  }
  try {
    p.setDefaultTimeout(8000)
    p.on('pageerror', (e) => row.issues.push('page error ' + e.message))
    await ctx.routeWebSocket('**/*', (s) => s.close())
    await ctx.route('**/*', (route) => {
      const r = route.request()
      return r.method() === 'GET' && new URL(r.url()).origin + '/' === base ? route.continue() : route.abort()
    })
    await p.goto(base + '?game=line&mode=endless&difficulty=easy&locale=' + locale + '&seed=25' + (sr ? '&large=1' : ''), { waitUntil: 'domcontentloaded' })
    await id('board').waitFor({ timeout: 18000 })
    await p.evaluate(() => document.fonts.ready.then(() => true))
    await frame(); await frame()
    grid = await id('board').evaluate((el) => { const g = el.querySelector('canvas').getBoundingClientRect(); return { x: g.x, y: g.y, unit: g.width / 5 } })
    const history = () => p.evaluate(() => JSON.parse(localStorage.getItem('witlands.journey.2') ?? '{"save":{"history":[]}}').save.history ?? [])
    const initial = await history()

    stage = 'slip'
    await down(18)
    for (const c of upTo16.slice(1)) await move(c)
    await expectN('drawn', upTo16.length)
    await move(21)
    await move(16)
    await up()
    const slipped = await expectN('slipped', afterSlip.length)
    await shot('slip')

    if (before) {
      check(slipped.undo === UNDO[locale], 'old label')
      await press('undo')
      const s = await expectN('old undo', afterSlip.length - 1)
      row.observed.lostSquares = upTo16.length - s.n
      await shot('old-undo')
    } else {
      check(slipped.undo === `${RESTORE[locale]} 9` && /9/.test(slipped.undoLabel ?? '') && !slipped.clipped && !slipped.disabled, 'restore offer ' + slipped.undo)
      check(/9/.test(slipped.hint), 'cut hint ' + slipped.hint)
      stage = 'restore'
      await press('undo')
      const r = await expectN('restored', upTo16.length)
      check(r.undo === UNDO[locale], 'label back to undo')
      await shot('restored')
      // The restored line is exactly the old one: the next solution square extends it.
      await p.touchscreen.tap(point(sol[upTo16.length]).x, point(sol[upTo16.length]).y)
      await expectN('extends', upTo16.length + 1)
      stage = 'single undo'
      await press('undo')
      await expectN('single undo', upTo16.length)
      await press('undo')
      await expectN('single undo 2', upTo16.length - 1)
      stage = 'short step back'
      const len = upTo16.length - 1
      await down(sol[len - 1])
      await move(sol[len - 2])
      await move(sol[len - 3])
      await up()
      const stepBack = await expectN('step back 2', len - 2)
      check(stepBack.undo === UNDO[locale], 'no offer for 2-square step back')
      await press('undo')
      await expectN('undo after step back', len - 3)
      stage = 'clear'
      const kept = len - 3
      await press('clear')
      const cleared = await expectN('cleared', 1)
      check(cleared.undo === `${RESTORE[locale]} ${kept - 1}` && !cleared.disabled && !cleared.clipped, 'clear offer ' + cleared.undo)
      await shot('cleared')
      await press('undo')
      await expectN('clear restored', kept)
      if (!sr) {
        stage = 'keyboard'
        await p.keyboard.press('Escape')
        await expectN('esc clear', 1)
        await p.keyboard.press('Backspace')
        await expectN('backspace restore', kept)
        await p.keyboard.press('z')
        await expectN('z single undo', kept - 1)
      }
      stage = 'finish'
      const have = (await read()).n
      for (const c of sol.slice(have)) await p.touchscreen.tap(point(c).x, point(c).y)
      await p.getByTestId('results').waitFor()
      const saved = await history()
      const rec = saved[0]
      const expected = line.score({ round, moves: { path: sol }, elapsedMs: rec.ms })
      row.observed.result = { score: rec.score, expected, ms: rec.ms }
      check(rec.game === 'line' && rec.seed === 25 && rec.score === expected && saved.length === initial.length + 1, 'score matches core')
      await shot('result')
    }
  } catch (e) {
    row.issues.push(stage + ' ' + e.name + ' ' + (e.message ?? '').split('\n')[0])
    await shot('failure').catch(() => {})
  } finally {
    await ctx.close()
  }
  return row
}
