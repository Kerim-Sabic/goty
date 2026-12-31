// Check the real Settings screen. No browser notification privileges are touched.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {translate} from '../src/words.ts'

const before=process.argv.includes('--before')
const base=process.env.GAME_URL??'http://127.0.0.1:8150/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const folder='.cache/quality/lead/reminders-'+new URL(base).port
await mkdir(folder,{recursive:true})
const names={en:'English',bs:'Bosanski',hr:'Hrvatski',sr:'Српски'}
const copy='Daily reminders need a phone with notifications enabled.'
for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{
  for(const compact of [false,true]){
   const width=compact?320:390,height=compact?568:844
   const ctx=await browser.newContext({locale:'en',viewport:{width,height},isMobile:true,hasTouch:true,
       reducedMotion:'reduce',serviceWorkers:'block'})
   const errors=[]
   try{
    const page=await ctx.newPage()
    page.setDefaultTimeout(9000)
    page.on('pageerror',e=>errors.push(e.message))
    await ctx.route('**/*',route=>new URL(route.request().url()).origin+'/'===base?route.continue():route.abort())
    const id=k=>page.getByTestId(k)
    const settings=()=>page.locator('[role=button]:not([data-testid])').first().tap()
    const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.settings)
    await page.goto(base)
    await id('size-plus').tap()
    await id('drop').tap()
    await id('navigation').waitFor()
    await settings()
    await id('toggle-large').tap()
    await id('toggle-sound').tap()
    await id('toggle-reduced').tap()
    for(const lang of compact?['hr','sr']:['bs','en']){
      await page.getByText(names[lang],{exact:true}).first().tap()
      await id('toggle-alerts').tap()
      const alert=page.getByText(translate(lang,copy),{exact:true})
      await alert.waitFor()
      assert.equal(await id('toggle-alerts').getAttribute('aria-checked'),'false')
      const row=await id('toggle-alerts').boundingBox(),box=await alert.boundingBox()
      const gap=Math.round(box.y-row.y-row.height)
      if(!before){
        assert.equal(await id('reminder-notice').getAttribute('role'),'alert')
        assert.ok(gap>=-1&&gap<16,'warning belongs with the toggle')
        assert.ok(box.x>=0&&box.x+box.width<=width+1,'local copy fits')
      }
      console.log(engine.name(),lang,'warning distance',gap)
      await page.screenshot({path:folder+'/'+engine.name()+'-'+lang+'.png'})
      await id('toggle-calm').tap()
      assert.equal(await id('toggle-alerts').getAttribute('aria-disabled'),'true')
      if(!before)assert.equal(await id('reminder-notice').count(),0)
      await id('toggle-calm').tap()
      assert.equal(await id('toggle-alerts').getAttribute('aria-checked'),'false')
    }
    const saved=await state()
    assert.ok(saved.large&&!saved.alerts&&!saved.calm&&!saved.sound&&saved.reduced)
    await id('back-map').tap()
    await page.reload()
    await id('navigation').waitFor()
    await settings()
    await id('toggle-alerts').waitFor()
    assert.deepEqual(await state(),saved)
    assert.equal(await id('toggle-alerts').getAttribute('aria-checked'),'false')
    assert.deepEqual(errors,[])
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
}
