import assert from 'node:assert/strict'
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright'
import { LOCAL_EXPORT_SCHEMA } from '../packages/game-core/analytics.ts'
import { analyzeDataset, buildMockFixture, renderDashboardHtml } from '../tools/analytics.mjs'

const proofRoot = path.resolve('.cache/quality/analytics')
await mkdir(proofRoot, { recursive: true })
const outDir = await mkdtemp(path.join(proofRoot, 'dashboard-'))
console.log('Offline dashboard evidence', outDir)
const shotsDir = path.join(outDir, 'shots')
await mkdir(shotsDir, { recursive: true })

const fixture = buildMockFixture({ seed: 20261231 })
const bundle = analyzeDataset(fixture)
const fixturePath = path.join(outDir, 'mock-fixture.json')
const dashboardPath = path.join(outDir, 'dashboard.html')
const localExportPath = path.join(outDir, 'sample-local-export.json')

await writeFile(fixturePath, JSON.stringify(fixture, null, 2), 'utf8')
await writeFile(dashboardPath, renderDashboardHtml(bundle), 'utf8')
await writeFile(
  localExportPath,
  JSON.stringify(
    {
      schema: LOCAL_EXPORT_SCHEMA,
      dataOrigin: 'local_device_export',
      isMockFixture: false,
      environment: 'local',
      exportedAt: Date.parse('2026-12-31T00:00:00Z'),
      consent: true,
      eventCount: 4,
      events: [
        { at: Date.parse('2026-12-30T10:00:00Z'), name: 'first_round_completed', game: 'scale', mode: 'endless' },
        { at: Date.parse('2026-12-30T10:02:00Z'), name: 'first_capture', game: 'scale', mode: 'endless' },
        { at: Date.parse('2026-12-30T10:05:00Z'), name: 'shop_opened', product: 'starter' },
        { at: Date.parse('2026-12-30T10:06:00Z'), name: 'offer_viewed', product: 'starter' },
      ],
      experiments: [
        {
          enrolled: true,
          experimentId: 'shop-try-on-emphasis',
          variantId: 'try-on-first',
          params: { emphasis: 'highlight', showTryBadge: true },
          reason: 'assigned',
          noUnquotedPriceVerified: true,
        },
      ],
    },
    null,
    2,
  ),
  'utf8',
)

const fileUrl = pathToFileURL(dashboardPath).href

async function verifyEngine(engineType) {
  const browser = await engineType.launch(
    engineType === chromium ? { args: ['--enable-unsafe-swiftshader'] } : undefined,
  )
  const name = engineType.name()
  try {
    const cases =
      engineType === chromium
        ? [
            { width: 320, height: 568, tag: '320-dark', light: false, large: false },
            { width: 320, height: 568, tag: '320-light', light: true, large: false },
            { width: 320, height: 568, tag: '320-large', light: false, large: true },
            { width: 390, height: 844, tag: '390-dark', light: false, large: false },
            { width: 1366, height: 900, tag: '1366-dark', light: false, large: false, fullFlow: true },
          ]
        : [
            { width: 320, height: 568, tag: '320-dark', light: false, large: false },
            { width: 1366, height: 900, tag: '1366-dark', light: false, large: false, fullFlow: true },
          ]

    for (const c of cases) {
      const ctx = await browser.newContext({ viewport: { width: c.width, height: c.height } })
      const page = await ctx.newPage()
      const networkRequests = []
      const errors = []
      const consoleErrors = []

      await page.route('**/*', (route) => {
        const url = route.request().url()
        if (url.startsWith('file://') || url.startsWith('data:') || url.startsWith('blob:')) {
          return route.continue()
        }
        networkRequests.push(url)
        return route.abort()
      })
      page.on('pageerror', (err) => errors.push(String(err)))
      page.on('console', (msg) => {
        if (msg.type() === 'error') consoleErrors.push(msg.text())
      })

      await page.goto(fileUrl, { waitUntil: 'load' })
      if (c.large) {
        await page.evaluate(() => { document.documentElement.style.fontSize = '19px' })
      }
      if (c.light) {
        await page.locator('#theme-toggle').click()
        const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'))
        assert.equal(theme, 'light')
      }

      const banner = await page.locator('#origin-banner').innerText()
      assert.ok(banner.includes('MOCK FIXTURE'), `Missing MOCK FIXTURE banner: ${banner}`)

      assert.match(await page.locator('#kpi-grid').innerText(), /D1 \/ D7 \/ D30 \/ D90/i)
      const columns = await page.locator('#cohort-table th').allTextContents()
      assert.deepEqual(columns.slice(2), ['D1','D7','D30','D90','LTV D1','LTV D7','LTV D30','LTV D90','Total LTV'])
      const overflow = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
      }))
      assert.ok(
        overflow.scrollW <= overflow.innerW + 1,
        `${name} ${c.tag} horizontal overflow: scrollWidth=${overflow.scrollW} > innerWidth=${overflow.innerW}`,
      )

      const dimText = await page.locator('#dimension-table').innerText()
      assert.ok(dimText.includes('Hidden (<20)'), `${name} ${c.tag} missing primary privacy suppression badge`)
      assert.ok(dimText.includes('Secondary guard'), `${name} ${c.tag} missing secondary differencing guard badge`)

      const expText = await page.locator('#experiments-grid').innerText()
      assert.ok(expText.includes('No unquoted price'), `${name} ${c.tag} missing no-unquoted-price guard badge`)

      await page.screenshot({ path: path.join(shotsDir, `${name}-${c.tag}.png`), fullPage: c.width >= 1000 })

      if (c.fullFlow) {
        // Light mode desktop screenshot
        await page.locator('#theme-toggle').click()
        await page.screenshot({ path: path.join(shotsDir, `${name}-1366-light.png`), fullPage: true })
        await page.locator('#theme-toggle').click()

        // Breakdown tabs
        for (const dim of ['source', 'platform', 'mode', 'country']) {
          await page.locator(`[data-dim="${dim}"]`).click()
          assert.equal(await page.locator(`[data-dim="${dim}"]`).getAttribute('aria-selected'), 'true')
        }

        // Production vs Sandbox isolation
        const prodRev = await page.locator('#kpi-grid').innerText()
        await page.locator('#env-sandbox').click()
        const sbxRev = await page.locator('#kpi-grid').innerText()
        assert.notEqual(prodRev, sbxRev, `${name} sandbox KPIs must differ from production`)
        assert.ok((await page.locator('#integrity-strip').innerText()).includes('Env: sandbox'))
        await page.screenshot({ path: path.join(shotsDir, `${name}-1366-sandbox.png`), fullPage: true })

        // Load offline local export JSON
        await page.locator('#file-loader').setInputFiles(localExportPath)
        await page.waitForFunction(() =>
          document.getElementById('origin-banner').textContent.includes('LOCAL DEVICE EXPORT'),
        )
        const localBanner = await page.locator('#origin-banner').innerText()
        assert.ok(localBanner.includes('LOCAL DEVICE EXPORT'))
        assert.ok((await page.locator('#integrity-strip').innerText()).includes('Env: local'))
        await page.screenshot({ path: path.join(shotsDir, `${name}-1366-local-export.png`), fullPage: true })
      }

      assert.deepEqual(networkRequests, [], `${name} ${c.tag} attempted network requests: ${networkRequests.join(', ')}`)
      assert.deepEqual(errors, [], `${name} ${c.tag} page errors: ${errors.join('; ')}`)
      assert.deepEqual(consoleErrors, [], `${name} ${c.tag} console errors: ${consoleErrors.join('; ')}`)
      console.log(`${name} ${c.tag} PASS (scrollW=${overflow.scrollW}/${overflow.innerW}, 0 network, 0 errors)`)
      await ctx.close()
    }
  } finally {
    await browser.close()
  }
}

await verifyEngine(chromium)
await verifyEngine(webkit)
console.log('ALL DASHBOARD CHECKS PASSED')
