// Focused Siege control, clock-sync, rejoin, last-seconds, and 4-locale checks.
// Usage: node tests/siege-controls.mjs (defaults to http://127.0.0.1:8255/, chromium)
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium, webkit } from 'playwright'
import { flashFor } from '../packages/game-core/siege.ts'
import { translate } from '../src/words.ts'
import specimens from '../art/benchmarks/sizes.json' with { type: 'json' }

const BASE = process.env.GAME_URL ?? 'http://127.0.0.1:8255/'
assert.match(BASE, /^http:\/\/127\.0\.0\.1:\d{4,5}\/$/)
const driver = process.env.BROWSER === 'webkit' ? webkit : chromium
const shotDir = resolve(process.env.SHOT_DIR ?? `.cache/quality/siege/shots-${driver.name()}`)
await mkdir(shotDir, { recursive: true })

const SEEDS = { lasso: 1, scale: 2, line: 3, lockpick: 4, perfect: 7, top: 8, nobody: 10, touchdown: 17 }
const heights = new Map(specimens.filter(s => s.axis === 'height').map(s => [s.id, Math.round(s.meters * 100)]))

function solveFlash(f) {
  switch (f.kind) {
    case 'nobody':
    case 'lasso': {
      const groups = f.words.map(n => f.kind === 'nobody' ? n : Math.floor(n / 6))
      return groups.findIndex(g => groups.indexOf(g) === groups.lastIndexOf(g))
    }
    case 'lockpick': return f.target
    case 'scale': return heights.get(f.item)
    case 'touchdown': return f.target
    case 'perfect': return 0
    case 'top': {
      const [a, b] = f.terms.map(([x, y]) => f.level === 2 ? x * y : x + y)
      return b > a ? 1 : 0
    }
    case 'line': {
      const nbrs = (a, b) => Math.abs(a % 3 - b % 3) + Math.abs(Math.floor(a / 3) - Math.floor(b / 3)) === 1
      const dfs = path => {
        if (path.length === 9) return path.slice(f.path.length)
        for (let c = 0; c < 9; c++) {
          if (path.includes(c) || !nbrs(path[path.length - 1], c)) continue
          const res = dfs([...path, c])
          if (res) return res
        }
        return null
      }
      return dfs(f.path)
    }
  }
}

async function auditDom(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth, vh = window.innerHeight
    const issues = []
    for (const el of document.querySelectorAll('[role="button"], [role="adjustable"], [role="slider"], [data-testid]')) {
      const r = el.getBoundingClientRect()
      if (r.width === 0 && r.height === 0) continue
      const id = el.getAttribute('data-testid') || el.getAttribute('aria-label') || el.tagName
      if (r.top < -0.5 || r.left < -0.5 || r.right > vw + 0.5 || r.bottom > vh + 0.5) {
        issues.push(`OOB:${id}(${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)})`)
      }
      const role = el.getAttribute('role')
      if ((role === 'button' || role === 'adjustable' || role === 'slider') && (r.width < 43.5 || r.height < 43.5)) {
        issues.push(`SMALL:${id}(${Math.round(r.width)}x${Math.round(r.height)})`)
      }
    }
    for (const el of document.querySelectorAll('*')) {
      if (el.children.length > 0) continue
      const txt = el.textContent?.trim()
      if (!txt) continue
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      const cs = getComputedStyle(el)
      if (el.scrollWidth > el.clientWidth + 1.5) {
        issues.push(`CLIP-X:"${txt}"(${el.scrollWidth}>${el.clientWidth},fs=${parseFloat(cs.fontSize).toFixed(1)})`)
      }
      if (r.left < -0.5 || r.right > vw + 0.5 || r.top < -0.5 || r.bottom > vh + 0.5) {
        issues.push(`TXT-OOB:"${txt}"(${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)})`)
      }
      const btn = el.closest('[role="button"]')
      if (btn) {
        const br = btn.getBoundingClientRect()
        if (r.left < br.left - 1.5 || r.right > br.right + 1.5 || r.top < br.top - 1.5 || r.bottom > br.bottom + 1.5) {
          issues.push(`BTN-OVER:"${txt}" in ${btn.getAttribute('data-testid')}`)
        }
      }
    }
    const overlap = (a, b) => {
      const ba = document.querySelector(`[data-testid="${a}"]`)?.getBoundingClientRect()
      const bb = document.querySelector(`[data-testid="${b}"]`)?.getBoundingClientRect()
      if (!ba || !bb) return false
      return !(ba.right <= bb.left + 1 || bb.right <= ba.left + 1 || ba.bottom <= bb.top + 1 || bb.bottom <= ba.top + 1)
    }
    for (const [a, b] of [
      ['team-0', 'hp-0'], ['team-1', 'hp-1'],
      ['siege-back', 'team-0'], ['siege-back', 'hp-0'],
    ]) {
      if (overlap(a, b)) issues.push(`OVERLAP:${a}/${b}`)
    }
    return issues
  })
}

async function waitStable(page) {
  await page.evaluate(async () => {
    await document.fonts.ready
    await Promise.all([...document.images].map(i => i.decode().catch(() => null)))
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))
  })
}

async function openSiege(browser, { width = 390, height = 844, locale = 'en', large = false, reduced = true, calm = false, size = 1, seed = 1, jumpable = false } = {}) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    hasTouch: width < 600,
    isMobile: width < 600,
    reducedMotion: reduced ? 'reduce' : 'no-preference',
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', r => {
    const u = r.request().url()
    return u.startsWith(BASE) || u.startsWith('blob:') || u.startsWith('data:') ? r.continue() : r.abort()
  })
  await page.addInitScript(({ locale, large, reduced, calm, jumpable }) => {
    localStorage.setItem('witlands.save.1', JSON.stringify({
      captured: true, locale, large, reduced, calm, sound: false,
    }))
    if (jumpable) {
      const realNow = performance.now.bind(performance)
      let offset = 0
      window.__jumpMs = ms => { offset += ms }
      performance.now = () => realNow() + offset
    }
  }, { locale, large, reduced, calm, jumpable })
  await page.goto(`${BASE}?game=siege&size=${size}&seed=${seed}&locale=${locale}`, { waitUntil: 'domcontentloaded' })
  await page.getByTestId('choice-heavy').waitFor()
  await waitStable(page)
  return { ctx, page, errors }
}

const shot = async (page, name) => {
  await waitStable(page)
  await page.screenshot({ path: resolve(shotDir, `${name}.png`) })
}

const hpOf = async (page, side) => Number(await page.getByTestId(`hp-${side}`).textContent())

const browser = await driver.launch(driver === chromium ? { args: ['--enable-unsafe-swiftshader'] } : undefined)
const allErrors = []
try {
  // 1. Live Siege 1v1: RTT monotonicity, rejected move retry, reload & rejoin mid-flash
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })
    const p = await ctx.newPage()
    p.setDefaultTimeout(12000)
    const errors = []
    p.on('pageerror', e => errors.push(e.message))
    await p.addInitScript(() => {
      localStorage.setItem('witlands.save.1', JSON.stringify({ captured: true, large: false, reduced: false, calm: false, sound: false }))
    })
    let downDelay = 0
    let rejectNextMove = false
    let rejectedCount = 0
    await p.route('**/_play', async route => {
      const body = route.request().postDataJSON()
      const resp = await route.fetch()
      if (body?.op === 'siege.state' && downDelay > 0) {
        await new Promise(r => setTimeout(r, downDelay))
      }
      if (body?.op === 'siege.move' && rejectNextMove) {
        rejectNextMove = false
        rejectedCount++
        const data = await resp.json()
        return route.fulfill({ response: resp, json: { ...data, accepted: false } })
      }
      return route.fulfill({ response: resp })
    })
    await p.goto(BASE, { waitUntil: 'domcontentloaded' })
    await p.getByRole('button', { name: 'Crew', exact: true }).tap()
    await p.getByRole('button', { name: /Siege/i }).first().tap()
    await p.getByTestId('live-1').tap()
    await p.getByTestId('live-fill').tap()
    await p.getByTestId('siege').waitFor()
    await p.getByTestId('choice-heavy').waitFor()
    await p.getByTestId('choice-heavy').tap()
    await p.getByTestId('siege-remaining').waitFor()
    downDelay = 200
    const samples = []
    for (let i = 0; i < 32; i++) {
      await p.waitForTimeout(55)
      const s = await p.evaluate(() => ({
        rem: document.querySelector('[data-testid="siege-remaining"]')?.textContent?.match(/(\d+\.\d)/)?.[1] ?? null,
        sw: document.querySelector('[data-testid="stop-time"]')?.textContent?.trim() ?? null,
      }))
      if (s.rem) samples.push({ rem: parseFloat(s.rem), sw: s.sw ? parseFloat(s.sw) : null })
    }
    downDelay = 0
    let remBack = 0, swBack = 0
    for (let i = 1; i < samples.length; i++) {
      if (samples[i].rem > samples[i - 1].rem + 0.05) remBack++
      if (samples[i].sw != null && samples[i - 1].sw != null && samples[i].sw < samples[i - 1].sw - 0.01) swBack++
    }
    assert.equal(remBack, 0, `countdown jumped backward under 200ms RTT: ${samples.map(s => s.rem).join(',')}`)
    assert.equal(swBack, 0, `stopwatch jumped backward under 200ms RTT: ${samples.map(s => s.sw).join(',')}`)

    // Rejected move recovery check
    await p.getByTestId('choice-heavy').waitFor({ timeout: 9000 })
    rejectNextMove = true
    await p.getByTestId('choice-heavy').tap()
    await p.getByTestId('live-roster').filter({ hasText: /declined|prihvaćen|прихваћен/i }).waitFor({ timeout: 6000 })
    assert.equal(rejectedCount, 1)
    await p.getByTestId('choice-heavy').waitFor()
    await p.getByTestId('choice-heavy').tap()
    await p.locator('[data-testid^="flash-"]').waitFor()
    const activeKind = await p.locator('[data-testid^="flash-"]').getAttribute('data-testid')

    // Reload and rejoin mid-flash!
    await p.reload({ waitUntil: 'domcontentloaded' })
    await p.getByRole('button', { name: 'Crew', exact: true }).tap()
    await p.getByRole('button', { name: /Siege/i }).first().tap()
    await p.getByTestId('live-resume').waitFor({ timeout: 8000 })
    await p.getByTestId('live-resume').tap()
    await p.getByTestId('siege').waitFor()
    const resumedKind = await p.locator('[data-testid^="flash-"]').first().getAttribute('data-testid')
    assert.equal(resumedKind, activeKind, 'rejoined same live flash')
    const r1 = parseFloat((await p.getByTestId('siege-remaining').textContent()).match(/(\d+\.\d)/)[1])
    await p.waitForTimeout(450)
    const r2 = parseFloat((await p.getByTestId('siege-remaining').textContent()).match(/(\d+\.\d)/)[1])
    assert.ok(r2 < r1, `rejoined flash timer must tick down (${r1} -> ${r2})`)
    const pillCheck = await p.evaluate(() => {
      const pill = document.querySelector('[data-testid="live-roster"]')?.getBoundingClientRect()
      const field = document.querySelector('[data-testid="siege-field"]')?.getBoundingClientRect()
      const flash = document.querySelector('[data-testid^="flash-"]')?.getBoundingClientRect()
      return {
        insideField: !!pill && !!field && pill.top >= field.top && pill.bottom <= field.bottom + 1,
        noFlashOverlap: !!pill && !!flash && pill.bottom <= flash.top + 1,
      }
    })
    assert.ok(pillCheck.insideField && pillCheck.noFlashOverlap, `live-roster misalignment: ${JSON.stringify(pillCheck)}`)
    if (driver === chromium) await shot(p, 'live-1v1-rejoin')
    assert.deepEqual(errors, [])
    allErrors.push(...errors)
    console.log(driver.name(), 'PASS live 1v1 RTT monotonicity (0 jumps), rejected-move retry, mid-flash rejoin', { activeKind, r1, r2 })
    await ctx.close()
  }

  // 2. Live 5v5 compact 320x568 large=true Serbian
  {
    const ctx = await browser.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, locale: 'sr-RS' })
    const p = await ctx.newPage()
    p.setDefaultTimeout(12000)
    const errors = []
    p.on('pageerror', e => errors.push(e.message))
    await p.addInitScript(() => {
      localStorage.setItem('witlands.save.1', JSON.stringify({ captured: true, large: true, reduced: true, calm: false, sound: false }))
    })
    await p.goto(BASE, { waitUntil: 'domcontentloaded' })
    await p.getByRole('button', { name: translate('sr', 'Crew'), exact: true }).tap()
    await p.getByRole('button', { name: new RegExp(translate('sr', 'Siege'), 'i') }).first().tap()
    await p.getByTestId('live-5').tap()
    await p.getByTestId('live-fill').tap()
    await p.getByTestId('siege').waitFor()
    await waitStable(p)
    const issues = await auditDom(p)
    assert.deepEqual(issues, [], `live 5v5 320L sr issues: ${issues.join(' | ')}`)
    const pillCheck = await p.evaluate(() => {
      const pill = document.querySelector('[data-testid="live-roster"]')?.getBoundingClientRect()
      const field = document.querySelector('[data-testid="siege-field"]')?.getBoundingClientRect()
      return !!pill && !!field && pill.top >= field.top && pill.bottom <= field.bottom + 1
    })
    assert.ok(pillCheck, '5v5 live-roster pill outside siege-field')
    if (driver === chromium) await shot(p, 'live-5v5-320L-sr')
    assert.deepEqual(errors, [])
    allErrors.push(...errors)
    console.log(driver.name(), 'PASS live 5v5 320x568 large Serbian header & roster')
    await ctx.close()
  }

  // 3. All 8 flash controls: normal play (correct) + imperfect input (wrong) + drag/keyboard/backtrack
  {
    const playOne = async (kind, mode) => {
      const seed = SEEDS[kind]
      const { ctx, page, errors } = await openSiege(browser, { seed, locale: 'en', reduced: true, calm: false, size: 1 })
      const f = flashFor(seed, 0, 0, 'heavy')
      assert.equal(f.kind, kind)
      const best = solveFlash(f)
      await page.getByTestId('choice-heavy').tap()
      await page.getByTestId(`flash-${kind}`).waitFor()
      await page.waitForTimeout(160) // past 100ms gradeFlash floor

      if (kind === 'nobody' || kind === 'lasso') {
        const idx = mode === 'ok' ? best : (best + 1) % f.words.length
        await page.getByTestId(`word-${idx}`).tap()
      } else if (kind === 'top') {
        const idx = mode === 'ok' ? best : 1 - best
        await page.getByTestId(`bigger-${idx}`).tap()
      } else if (kind === 'lockpick') {
        if (mode === 'ok') {
          // Verify wraparound once if starting near 0/9, then step to target
          const d0 = Number(await page.getByTestId('dial-digit').textContent())
          for (let k = 0; k < d0 + 1; k++) await page.getByTestId('less').tap()
          assert.equal(await page.getByTestId('dial-digit').textContent(), '9', 'lockpick wraps 0->9')
          await page.getByTestId('more').tap()
          assert.equal(await page.getByTestId('dial-digit').textContent(), '0', 'lockpick wraps 9->0')
          for (let k = 0; k < f.target; k++) await page.getByTestId('more').tap()
          assert.equal(await page.getByTestId('dial-digit').textContent(), String(f.target))
        }
        await page.getByTestId('submit').tap()
      } else if (kind === 'scale') {
        const targetCm = mode === 'ok' ? best : f.cm.find(v => v !== best)
        for (let k = 0; k < f.cm.length; k++) {
          const cur = parseInt(await page.getByTestId('scale-guess').textContent(), 10)
          if (cur === targetCm) break
          await page.getByTestId('more').tap()
        }
        assert.equal(parseInt(await page.getByTestId('scale-guess').textContent(), 10), targetCm)
        await page.getByTestId('submit').tap()
      } else if (kind === 'touchdown') {
        const track = page.getByTestId('drop-track')
        const box = await track.boundingBox()
        // Live drag test (wait for React frame commit before mouseup)
        await page.mouse.move(box.x + box.width * 0.2, box.y + box.height / 2)
        await page.mouse.down()
        await page.mouse.move(box.x + box.width * 0.8, box.y + box.height / 2, { steps: 10 })
        await page.waitForFunction(() => {
          const v = parseInt(document.querySelector('[data-testid="drop-value"]')?.textContent || '0', 10)
          return v >= 70 && v <= 90
        }, null, { timeout: 2500 })
        const mid = parseInt(await page.getByTestId('drop-value').textContent(), 10)
        await page.mouse.up()
        assert.ok(mid >= 70 && mid <= 90, `touchdown live drag failed during move: got ${mid}%`)
        if (mode === 'ok') {
          await track.focus()
          await page.keyboard.press('Home')
          assert.equal(await track.getAttribute('aria-valuenow'), '0')
          await page.keyboard.press('End')
          assert.equal(await track.getAttribute('aria-valuenow'), '100')
          let cur = 100
          while (cur > f.target) { await page.getByTestId('less').tap(); cur-- }
          while (cur < f.target) { await page.getByTestId('more').tap(); cur++ }
          assert.equal(await page.getByTestId('drop-value').textContent(), `${f.target}%`)
          await page.getByTestId('submit').tap()
        } else {
          const wrong = f.target > 50 ? 0 : 100
          await track.focus()
          await page.keyboard.press(wrong === 0 ? 'Home' : 'End')
          await page.getByTestId('submit').tap()
        }
      } else if (kind === 'line') {
        if (mode === 'ok') {
          // Test tap + backtrack on first cell
          await page.getByTestId(`cell-${best[0]}`).tap()
          assert.equal((await page.getByTestId(`cell-${best[0]}`).textContent()).trim(), String(f.path.length + 1))
          await page.getByTestId(`cell-${best[0]}`).tap()
          assert.equal((await page.getByTestId(`cell-${best[0]}`).textContent()).trim(), '')
          // Drag smoothly across remaining adjacent cells!
          const pts = []
          for (const cell of best) {
            const b = await page.getByTestId(`cell-${cell}`).boundingBox()
            pts.push({ x: b.x + b.width / 2, y: b.y + b.height / 2 })
          }
          await page.mouse.move(pts[0].x, pts[0].y)
          await page.mouse.down()
          for (let i = 1; i < pts.length; i++) {
            await page.mouse.move(pts[i].x, pts[i].y, { steps: 6 })
          }
          await page.mouse.up()
        } else {
          // Wrong non-adjacent ordering must still count as miss (preserve fairness!)
          const wrong = [best[1], best[0], ...best.slice(2)]
          for (const cell of wrong) await page.getByTestId(`cell-${cell}`).tap()
        }
      } else if (kind === 'perfect') {
        if (mode === 'ok') {
          const t0 = parseFloat(await page.getByTestId('stop-time').textContent())
          await page.waitForTimeout(160)
          const t1 = parseFloat(await page.getByTestId('stop-time').textContent())
          assert.ok(t1 > t0, `perfect stopwatch must advance (${t0} -> ${t1})`)
          await page.waitForFunction(() => parseFloat(document.querySelector('[data-testid="stop-time"]')?.textContent || '0') >= 1.98, null, { timeout: 4000 })
          await page.getByTestId('submit').tap()
        } else {
          await page.getByTestId('submit').tap()
        }
      }

      const hp0Before = await hpOf(page, 0)
      const hp1Before = await hpOf(page, 1)
      await page.getByTestId('siege-message').waitFor()
      const msg = await page.getByTestId('siege-message').textContent()
      const hp0 = await hpOf(page, 0)
      const hp1 = await hpOf(page, 1)
      if (mode === 'ok') {
        assert.match(msg, /Direct hit\s*−3|Blocked/i, `${kind} ok expected Direct hit −3 or Blocked, got "${msg}"`)
        if (/Direct hit/i.test(msg)) assert.ok(hp1 <= hp1Before && hp1 <= 17, `${kind} ok expected rival hp <= 17, got ${hp1}`)
      } else {
        assert.match(msg, /Miss\s*−1/i, `${kind} miss expected Miss −1, got "${msg}"`)
        assert.ok(hp0 <= hp0Before && hp0 <= 19, `${kind} miss expected home hp <= 19, got ${hp0}`)
      }
      assert.deepEqual(errors, [])
      allErrors.push(...errors)
      await ctx.close()
    }

    for (const kind of Object.keys(SEEDS)) {
      await playOne(kind, 'ok')
      await playOne(kind, 'miss')
    }
    console.log(driver.name(), 'PASS all 8 flash controls (ok + miss + wraparound + drag + keyboard + backtrack)')
  }

  // 4. Touchdown 0% & 100% bounds at 320x568 large=true Serbian + Calm Perfect guard
  {
    const { ctx, page, errors } = await openSiege(browser, { width: 320, height: 568, locale: 'sr', large: true, reduced: true, calm: true, seed: SEEDS.touchdown })
    await page.getByTestId('choice-heavy').tap()
    await page.getByTestId('flash-touchdown').waitFor()
    const track = page.getByTestId('drop-track')
    const box = await track.boundingBox()
    await page.mouse.click(box.x + 1, box.y + box.height / 2)
    assert.equal(await page.getByTestId('drop-value').textContent(), '0%')
    assert.deepEqual(await auditDom(page), [], 'touchdown 0% 320L sr must stay in bounds')
    if (driver === chromium) await shot(page, '320L-sr-touchdown-0')
    await page.mouse.click(box.x + box.width - 1, box.y + box.height / 2)
    assert.equal(await page.getByTestId('drop-value').textContent(), '100%')
    assert.deepEqual(await auditDom(page), [], 'touchdown 100% 320L sr must stay in bounds')
    if (driver === chromium) await shot(page, '320L-sr-touchdown-100')
    assert.deepEqual(errors, [])
    allErrors.push(...errors)
    await ctx.close()

    const c2 = await openSiege(browser, { width: 390, height: 844, locale: 'en', calm: true, reduced: false, seed: SEEDS.perfect })
    await c2.page.getByTestId('choice-light').tap()
    await c2.page.getByTestId('flash-perfect').waitFor()
    assert.equal(await c2.page.getByTestId('stop-time').textContent(), '0.00')
    await c2.page.getByTestId('submit').tap()
    // Immediate double-tap <100ms must not accidentally stop in Calm practice
    await c2.page.getByTestId('submit').tap()
    assert.equal(await c2.page.getByTestId('flash-perfect').count(), 1, 'calm perfect must ignore <100ms Stop after Start')
    await c2.page.waitForTimeout(250)
    assert.ok(parseFloat(await c2.page.getByTestId('stop-time').textContent()) > 0.15)
    assert.deepEqual(c2.errors, [])
    await c2.ctx.close()
    console.log(driver.name(), 'PASS touchdown 0%/100% bounds at 320L sr + calm perfect <100ms guard')
  }

  // 5. Last seconds (56.5s clamp & 51s hit feedback sync & reload opacity)
  {
    const { ctx, page, errors } = await openSiege(browser, { width: 390, height: 844, locale: 'en', reduced: true, seed: SEEDS.top, jumpable: true })
    await page.evaluate(() => window.__jumpMs(56500))
    await page.waitForTimeout(120)
    await page.getByTestId('choice-heavy').tap()
    await page.getByTestId('siege-remaining').waitFor()
    await page.waitForTimeout(60)
    const remText = await page.getByTestId('siege-remaining').textContent()
    const remVal = parseFloat(remText)
    assert.ok(remVal <= 3.6 && remVal >= 2.0, `last-seconds flash timer must clamp to SIEGE_MS (got ${remText})`)
    if (driver === chromium) await shot(page, '390-en-last-seconds')
    await ctx.close()

    const c2 = await openSiege(browser, { width: 390, height: 844, locale: 'en', reduced: true, seed: SEEDS.top, jumpable: true })
    await c2.page.evaluate(() => window.__jumpMs(51000))
    await c2.page.waitForTimeout(120)
    await c2.page.getByTestId('choice-light').tap()
    await c2.page.getByTestId('flash-top').waitFor()
    await c2.page.waitForTimeout(160)
    const a = Number(await c2.page.getByTestId('bigger-0').textContent())
    const b = Number(await c2.page.getByTestId('bigger-1').textContent())
    await c2.page.getByTestId(a > b ? 'bigger-0' : 'bigger-1').tap()
    await c2.page.getByTestId('siege-message').waitFor()
    const reloadOpacity = await c2.page.getByTestId('choice-heavy').evaluate(el => parseFloat(getComputedStyle(el).opacity))
    assert.ok(reloadOpacity < 0.8, `reload disabled button should dim (<0.8), got ${reloadOpacity}`)
    const msg = await c2.page.getByTestId('siege-message').textContent()
    assert.match(msg, /Direct hit|Blocked/i, `late hit feedback clobbered: "${msg}"`)
    if (driver === chromium) await shot(c2.page, '390-en-late-hit-feedback')
    assert.deepEqual(c2.errors, [])
    await c2.ctx.close()

    // 320L Serbian Final Volley flash header
    const c3 = await openSiege(browser, { width: 320, height: 568, locale: 'sr', large: true, reduced: true, seed: SEEDS.top, jumpable: true })
    await c3.page.evaluate(() => window.__jumpMs(56500))
    await c3.page.waitForTimeout(120)
    await c3.page.getByTestId('choice-heavy').tap()
    await c3.page.getByTestId('siege-remaining').waitFor()
    await c3.page.waitForTimeout(60)
    const srIssues = await auditDom(c3.page)
    assert.deepEqual(srIssues, [], `320L sr final volley flash issues: ${srIssues.join(' | ')}`)
    if (driver === chromium) await shot(c3.page, '320L-sr-final-volley-flash')
    assert.deepEqual(c3.errors, [])
    await c3.ctx.close()
    assert.deepEqual(errors, [])
    console.log(driver.name(), 'PASS last-seconds clamp, 390 hit feedback sync, reload dimming, 320L sr final volley header', { remText, reloadOpacity, msg })
  }

  // 6. Full 4-locale layout sweep: 320x568 large (sr/bs/hr/en), 390x844, desktop 1280x760
  {
    const sweep = [
      { name: '320L-sr', width: 320, height: 568, locale: 'sr', large: true, size: 5 },
      { name: '320L-bs', width: 320, height: 568, locale: 'bs', large: true, size: 5 },
      { name: '320L-hr', width: 320, height: 568, locale: 'hr', large: true, size: 5 },
      { name: '320L-en', width: 320, height: 568, locale: 'en', large: true, size: 5 },
      { name: '390-sr', width: 390, height: 844, locale: 'sr', large: false, size: 5 },
      { name: 'desktop-en', width: 1280, height: 760, locale: 'en', large: false, size: 5 },
    ]
    for (const cfg of sweep) {
      const { ctx, page, errors } = await openSiege(browser, { ...cfg, seed: 1, reduced: true })
      const ldIssues = await auditDom(page)
      assert.deepEqual(ldIssues, [], `[${cfg.name}] loadout: ${ldIssues.join(' | ')}`)
      if (driver === chromium && cfg.name === '320L-sr') await shot(page, '320L-sr-loadout-5v5')
      if (driver === chromium && cfg.name === 'desktop-en') await shot(page, 'desktop-en-loadout')
      await ctx.close()
      if (cfg.name.startsWith('320L')) {
        for (const [kind, seed] of Object.entries(SEEDS)) {
          const fl = await openSiege(browser, { ...cfg, seed, reduced: true })
          await fl.page.getByTestId('choice-heavy').tap()
          await fl.page.getByTestId(`flash-${kind}`).waitFor()
          const flIssues = await auditDom(fl.page)
          assert.deepEqual(flIssues, [], `[${cfg.name}] flash ${kind}: ${flIssues.join(' | ')}`)
          if (driver === chromium && cfg.name === '320L-sr' && (kind === 'nobody' || kind === 'line')) {
            await shot(fl.page, `320L-sr-${kind}`)
          }
          assert.deepEqual(fl.errors, [])
          allErrors.push(...fl.errors)
          await fl.ctx.close()
        }
      }
      assert.deepEqual(errors, [])
      allErrors.push(...errors)
    }
    console.log(driver.name(), 'PASS 4-locale layout sweep (320L sr/bs/hr/en x 8 flashes, 390, desktop)')
  }

  assert.deepEqual(allErrors, [])
  console.log(driver.name(), 'ALL SIEGE CONTROL CHECKS PASSED')
} finally {
  await browser.close()
}
