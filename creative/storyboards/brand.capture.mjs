// Preproduction Survey references only. Run from the game root against the local export.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const folder = '.cache/quality/mesa/film'
const base = 'http://127.0.0.1:8700/'
await mkdir(folder, {recursive:true})
const browser = await chromium.launch({args:['--disable-background-networking']})
try {
  const page = await browser.newPage({hasTouch:true, viewport:{width:390,height:844}, serviceWorkers:'block'})
  const id = name => page.getByTestId(name)
  const shot = name => page.screenshot({path:folder+'/'+name+'.png'})
  await page.routeWebSocket('**/*', socket => socket.close())
  await page.route('**/*', route => {
    const req = route.request()
    return req.method()==='GET' && req.url().startsWith(base) && !req.url().includes('_play')
      ? route.continue() : route.abort()
  })
  await page.goto(base+'?locale=en')
  await id('size-plus').tap()
  await id('drop').tap()
  await id('map-canal').waitFor()
  if (await id('network-notice').isVisible()) await id('network-notice').tap()
  await id('map-canal').tap()
  await page.locator('[data-testid=survey-lock]:not([aria-disabled=true])').waitFor()
  assert.equal(await id('survey-reading').innerText(),'3.0 m')
  await shot('gap')
  await id('survey-ruler').press('PageUp')
  await id('survey-ruler').press('PageUp')
  assert.equal(await id('survey-reading').innerText(),'5.0 m')
  await shot('ready')
  await id('survey-lock').tap()
  await id('survey-garden').waitFor()
  const actual = await page.locator('body').innerText()
  assert.match(actual,/Actual 5\.0 m\s+·\s+100\/100/)
  assert.match(actual,/You 5\.0 m\s+·\s+Exact/)
  console.log(actual)
} finally {
  await browser.close()
}
