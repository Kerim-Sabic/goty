import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {petalLooks} from '../packages/game-core/petalLooks.ts'
import {canal} from '../packages/game-core/garden.ts'
import {solveLine} from '../packages/game-core/line.ts'
const url=process.env.GAME_URL||'http://127.0.0.1:8348/'
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const driver=process.env.BROWSER==='webkit'?webkit:chromium
const root='.cache/quality/garden/'+new URL(url).port+'/'+driver.name()
await mkdir(root,{recursive:true})
const browser=await driver.launch(),route=solveLine(canal)
const variants=[[390,844,'en','Dragon','tap'],[320,568,'sr','Зец','keys'],[360,740,'bs','Zmaj','drag'],[430,932,'hr','Konj','icons']]
try{
 for(const [width,height,locale,word,input] of variants){
  const page=await browser.newPage({viewport:{width,height},locale,isMobile:true,hasTouch:true,reducedMotion:locale==='en'?'no-preference':'reduce'})
  page.setDefaultTimeout(5100)
  await page.addInitScript(still=>{
    if(!localStorage.getItem('witlands.journey.2'))localStorage.setItem('witlands.save.1',JSON.stringify({large:still,calm:still,sound:false,haptics:false}))
  },locale!=='en')
  const id=n=>page.getByTestId(n),tap=n=>id(n).tap(),save=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  async function snap(name){
   await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()))})
   await page.waitForTimeout(150)
   await page.screenshot({path:root+'/'+width+'-'+name+'.png'})
   const bad=await page.getByRole('button').evaluateAll(els=>els.flatMap(e=>{
    const r=e.getBoundingClientRect()
    return r.left<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+1||Math.min(r.width,r.height)<43.5?[e.dataset.testid+' '+Math.round(r.bottom)]:[]
   }))
   assert.deepEqual(bad,[],name+' '+bad)
  }
  try{
   await page.goto(url+'?expedition=survey')
   await tap('survey-lock')
   await tap('survey-garden')
   await id('garden-board').waitFor()
   await snap('canal')
   await tap('pool-15')
   assert.match(await id('garden-count').innerText(),/^1\s*\//)
   await tap('garden-clue')
   await tap('pool-5')
   assert.match(await id('garden-count').innerText(),/^2\s*\//)
   await tap('garden-undo')
   assert.match(await id('garden-count').innerText(),/^1\s*\//)
   const cell=async n=>{const r=await id('pool-'+n).boundingBox();return [r.x+r.width/2,r.y+r.height/2]}
   if(input==='drag'){
    await page.mouse.move(...await cell(10))
    await page.mouse.down()
    await page.mouse.move(...await cell(5),{steps:4})
    await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
    await page.mouse.up()
    assert.match(await id('garden-count').innerText(),/^1\s*\//)
    await page.mouse.move(...await cell(10))
    await page.mouse.down()
   }
   for(let i=1;i<route.length;i++){
    if(input==='keys')await page.keyboard.press(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'][[-1,1,-5,5].indexOf(route[i]-route[i-1])])
    else if(input==='drag')await page.mouse.move(...await cell(route[i]),{steps:5})
    else await tap('pool-'+route[i])
    if(i===12)await snap('turn')
   }
   if(input==='drag')await page.mouse.up()
   await id('garden-market').waitFor()
   assert.deepEqual((await save()).bridge.water,route)
   await snap('bloom')
   await tap('garden-market')
   await id('market-word').waitFor()
   await snap('market')
   if(input==='icons')await tap('gift-lotus')
   else{
    await id('market-word').fill('unlisted')
    await tap('market-check')
    assert.ok(await id('market-place').isDisabled())
    await id('market-word').fill(word)
    await tap('market-check')
    assert.match(await id('market-message').innerText(),/→/)
   }
   await snap('preview')
   assert.ok(!(await save()).bridge.flower)
   await tap('market-place')
   await id('market-result').waitFor()
   await snap('settled')
   const s=await save()
   assert.equal(s.rounds,0)
   assert.equal(s.bridge.flower,{tap:'lantern',keys:'lotus',drag:'lantern',icons:'lotus'}[input])
   assert.ok(!JSON.stringify(s.bridge).includes(word))
   await tap('market-change')
   await tap('gift-koi');await tap('market-place')
   await tap('market-done')
   await id('installed-koi').waitFor()
   await snap('return')
   const keeper=variants.findIndex(row=>row[2]===locale)
   const lineup=width>=390
   const prompt=lineup?'route-keeper-'+keeper:'route-next'
   await tap(prompt)
   await id('petal-wardrobe').waitFor()
   if(lineup)assert.equal(await id('petal-title').textContent(),petalLooks[keeper].name[locale])
   await tap('petal-'+(keeper+4))
   assert.equal(await id('petal-equip').count(),0)
   await tap('petal-'+keeper)
   await tap('petal-equip')
   await page.waitForFunction(id=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.bridge.outfit===id,petalLooks[keeper].id)
   await tap('petal-back')
   assert.deepEqual((await save()).bridge.steps,[])
   await snap('wardrobe-return')
   await page.reload()
   await tap('survey-back')
   await id('installed-koi').waitFor()
   assert.equal((await save()).bridge.flower,'koi')
   assert.equal((await save()).bridge.outfit,petalLooks[keeper].id)
   assert.equal((await save()).rounds,0)
   assert.deepEqual((await save()).bridge.water,route)
   assert.deepEqual(errors,[])
   console.log(locale,width,input,'blocked wall, undo, 25 cells, word or icon, preview, equip, change, reload')
  }catch(e){await page.screenshot({path:root+'/'+width+'-error.png'});console.error(width,await page.locator('body').innerText());throw e}
  finally{await page.close()}
 }
}finally{await browser.close()}
