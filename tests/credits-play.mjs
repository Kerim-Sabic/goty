// No external host, user data or remote notice links. Exercise the bundled text offline.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {mkdir,readFile} from 'node:fs/promises'
import {creditText} from '../src/CreditCopy.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8150/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const out='.cache/quality/lead/credits-'+new URL(base).port
await mkdir(out,{recursive:true})
const data=JSON.parse(await readFile('licenses/in-app/notices.json','utf8'))
const expected=data.packages.filter(p=>p.platforms.includes('web'))
const languages={en:'English',bs:'Bosanski',hr:'Hrvatski',sr:'Српски'}
for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{
  for(const k of ['sr','en','hr','bs']){
   const small=k==='sr'||k==='hr',width=small?320:390,height=small?568:844
   const ctx=await browser.newContext({locale:'en',viewport:{width,height},isMobile:true,hasTouch:true,
       reducedMotion:'reduce',serviceWorkers:'block'})
   const errors=[],name=engine.name()+'-'+k
   try{
    const page=await ctx.newPage(),id=k=>page.getByTestId(k),c=creditText(k)
    page.setDefaultTimeout(6300)
    page.on('pageerror',e=>errors.push(e.message))
    await ctx.route('**/*',route=>new URL(route.request().url()).origin+'/'===base?route.continue():route.abort())
    const snap=async suffix=>page.screenshot({path:out+'/'+name+'-'+suffix+'.png'})
    const focused=async key=>page.waitForFunction(id=>document.activeElement?.getAttribute('data-testid')===id,key)
    const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save)
    const checkFit=async()=>{
      const over=await id('credits-sheet').evaluate(root=>[root,...root.querySelectorAll('*')]
        .filter(x=>x.clientWidth>0&&x.scrollWidth>x.clientWidth+2&&x.tagName!=='INPUT')
        .map(x=>[x.getAttribute('data-testid')??x.textContent.slice(0,18),x.clientWidth,x.scrollWidth]).slice(-5))
      assert.deepEqual(over,[])
    }
    await page.goto(base)
    await id('size-plus').tap()
    await id('drop').tap()
    await id('navigation').waitFor()
    await page.locator('[role=button]:not([data-testid])').first().tap()
    if(small)await id('toggle-large').tap()
    await page.getByText(languages[k],{exact:true}).first().tap()
    await id('credits').scrollIntoViewIfNeeded()
    await page.waitForFunction(l=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.locale===l,k)
    const before=await state()
    assert.equal(await id('credits').getAttribute('aria-label'),c.entry)
    await ctx.setOffline(true)
    await id('credits').tap()
    await focused('credits-back')
    await snap('main')
    await checkFit()
    assert.equal(await id('credits-billing').count(),0)
    await id('credits-libraries').tap()
    await id('credits-filter').waitFor()
    assert.equal(await id('credits-filter').getAttribute('aria-label'),c.search)
    const buttons=page.locator('[data-testid^="library-"]')
    assert.deepEqual(await buttons.evaluateAll(ns=>ns.map(n=>n.getAttribute('aria-label'))),expected.map(e=>e.title))
    await checkFit()
    await snap('libraries')
    await id('credits-filter').fill('no-match-xyz')
    await page.getByText(c.empty,{exact:true}).waitFor()
    await id('credits-filter').fill('CaNvAsKiT')
    const index=expected.findIndex(x=>x.title.includes('canvaskit-wasm'))
    assert.equal(await buttons.count(),1)
    const key='library-'+index
    await id(key).press('Enter')
    await id('credit-name').waitFor()
    assert.equal(await id('credit-name').textContent(),expected[index].title)
    assert.equal(await id('credit-body').textContent(),data.bodies[expected[index].body])
    await checkFit()
    await snap('canvas')
    await page.keyboard.press('Escape')
    await focused(key)
    assert.equal(await id('credits-filter').inputValue(),'CaNvAsKiT')
    await id('credits-back').tap()
    await focused('credits-libraries')
    for(const [label,which] of Object.entries({'credits-bricolage':'Bricolage Grotesque','credits-onest':'Onest',
      'credits-adventurers':'KayKit Adventurers','credits-hexagon':'KayKit Medieval Hexagon'})){
      await id(label).tap()
      await id('credit-body').waitFor()
      assert.equal(await id('credit-body').textContent(),data.assets[which])
      await checkFit()
      if(label==='credits-bricolage')await snap('font')
      await id('credits-back').tap()
      await focused(label)
    }
    await page.getByText(/Made with Natural Earth/).scrollIntoViewIfNeeded()
    await snap('end')
    await page.keyboard.press('Escape')
    await focused('credits')
    assert.deepEqual(await state(),before)
    assert.deepEqual(errors,[])
    console.log(name,'PASS',expected.length,'web packages, 4 assets, offline, keyboard, save unchanged')
   }finally{await ctx.close()}
  }
 }finally{await browser.close()}
}
