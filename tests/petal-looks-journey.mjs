// Exercise a fresh, isolated guest on a local Expo export. Only language,
// sound and accessibility preferences are seeded. Play supplies the award.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {petalLooks} from '../packages/game-core/petalLooks.ts'
import {translate} from '../src/words.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8332/'
assert.match(base,/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/)
const key='witlands.journey.2'
const folder='.cache/quality/mesa/petal'
await mkdir(folder,{recursive:true})
const played=async(p)=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
const ready=async p=>p.evaluate(async()=>{
 await document.fonts.ready
 await Promise.all(Array.from(document.images,i=>i.decode().catch(()=>{})))
 await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
})

async function exercise(b,locale,width,height,setting){
 const context=await b.newContext({viewport:{width,height},hasTouch:true,isMobile:width<=430,locale,
  reducedMotion:setting==='reduced'?'reduce':'no-preference',serviceWorkers:'block'})
 const p=await context.newPage()
 const id=name=>p.getByTestId(name)
 const tap=async n=>id('petal-'+n).tap()
 const errors=[]
 const title=async expected=>assert.equal(await id('petal-title').textContent(),expected)
 const tag=b.browserType().name()+'-'+locale
 const shot=async name=>{
  await ready(p)
  await p.screenshot({path:folder+'/'+tag+'-'+name+'.png'})
 }
 const check=async()=>{
  const fail=await id('petal-wardrobe').evaluate(root=>{
   const issue=[]
   const rect=root.getBoundingClientRect()
   for(const e of root.querySelectorAll('[role=button]')){
    const r=e.getBoundingClientRect()
    if(r.width<43.9||r.height<43.9||r.top<rect.top-1||r.bottom>rect.bottom+1||r.left<rect.left-1||r.right>rect.right+1||
       !e.getAttribute('aria-label')||!e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)))
     issue.push([e.dataset.testid,r.x,r.y,r.width,r.height])
   }
   for(const e of root.querySelectorAll('[dir=auto]'))
    if(e.clientWidth&&e.scrollWidth>e.clientWidth+1)issue.push(e.textContent)
   const last=root.querySelector('[data-testid="petal-7"]')
   const cta=root.querySelector('[data-testid="petal-equip"],[data-testid="petal-return"]')
   if(last.getBoundingClientRect().bottom>cta.getBoundingClientRect().top)issue.push('footer overlap')
   return issue
  })
  assert.deepEqual(fail,[],tag+' reachability '+JSON.stringify(fail))
 }
 p.setDefaultTimeout(10000)
 await p.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort())
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),new URL(r.url()).pathname])})
 try{
  await p.goto(base+'?expedition=1')
  await id('drop').waitFor()
  await p.waitForFunction(k=>localStorage.getItem(k)!=null,key)
  await p.evaluate(([k,l,s])=>{
   const current=JSON.parse(localStorage.getItem(k))
   current.save.locale=l
   Object.assign(current.save.settings,{sound:false,music:false,large:l!=='en',calm:s==='calm',reduced:s==='reduced'})
   localStorage.setItem(k,JSON.stringify(current))
  },[key,locale,setting])
  await p.reload()
  for(let i=0;i<3;i++){
   await id('drop').tap()
   await id('expedition').waitFor()
   if(i<2){
    assert.equal(await id('route-outfits').count(),0)
    if(i===0){
     await id('route-map').tap()
     await p.getByRole('button',{name:translate(locale,'Hero'),exact:true}).last().tap()
     await id('hero-keepers').tap()
     await id('petal-wardrobe').waitFor()
     const partial=await played(p)
     assert.equal(partial.bridge.steps.length,1)
     await shot('unearned')
     for(const x of petalLooks){
      await tap(x.index)
      assert.equal(await id('petal-equip').count(),0)
      assert.equal(await id('petal-return').count(),1)
      await check()
     }
     await tap('return')
     await id('hero-keepers').waitFor({state:'attached'})
     assert.deepEqual(await played(p),partial)
     console.log(tag,'Hero before repair, 8 locked previews, unchanged save')
     await p.reload()
    }
    await id('route-next').tap()
   }
  }
  await id('route-outfits').tap()
  await id('petal-wardrobe').waitFor()
  const original=await played(p)
  assert.equal(original.locale,locale)
  assert.equal(original.bridge.steps.length,3)
  assert.equal(original.bridge.outfit,undefined)
  await shot('first')
  for(const x of petalLooks){
   await tap(x.index)
   await title(x.name[locale])
   assert.equal(await id('petal-'+x.index).getAttribute('aria-pressed'),'true')
   assert.equal(await id('petal-equip').count(),x.index<4?1:0)
   await check()
   await tap('companion')
   await title(x.companion[locale])
   await check()
   if(x.index===7)await shot('pet')
   await tap('companion')
  }
  await tap(5)
  await tap('compare')
  await shot('compare')
  await check()
  for(const i of [1,5])assert.equal(await id('petal-pair-'+i).count(),1)
  await tap('cheer')
  if(setting==='motion'){
   // Wait for the middle atlas row rather than capturing the first, neutral cell.
   await p.waitForFunction(()=>{
    const img=[...document.images].find(i=>i.src.includes('/petalreach/1-cheer')&&i.complete)
    if(!img)return false
    const sheet=img.getBoundingClientRect(),mask=img.parentElement.parentElement.getBoundingClientRect()
    return Math.abs((mask.y-sheet.y)*3/sheet.height-1)<.05
   })
   await shot('cheer')
   await p.waitForFunction(()=>![...document.images].some(i=>i.src.includes('1-cheer')))
  }else{
   assert.equal(await id('petal-cheer').getAttribute('aria-pressed'),'true')
   await shot('held')
   await tap('cheer')
   assert.equal(await id('petal-cheer').getAttribute('aria-pressed'),'false')
  }
  await tap('pair-1')
  await title(petalLooks[1].name[locale])
  await tap('compare')
  assert.deepEqual(await played(p),original,'preview wrote to save')
  for(const x of petalLooks.slice(0,4)){
   await tap(x.index)
   await tap('equip')
   await p.waitForFunction(([k,s])=>JSON.parse(localStorage.getItem(k))?.save.bridge.outfit===s,[key,x.id])
   const now=await played(p)
   assert.equal(now.role,x.role)
   assert.deepEqual(now.bridge,{...original.bridge,outfit:x.id})
   for(const field of ['owned','xp','rounds','heroSkins','stats','atlas','daily','scouts'])
    assert.deepEqual(now[field],original[field],field)
  }
  await shot('worn')
  await tap(7)
  assert.equal(await id('petal-equip').count(),0)
  await tap('return')
  await id('expedition').waitFor()
  await p.reload()
  await id('route-outfits').tap()
  await title(petalLooks[3].name[locale])
  await tap('back')
  await id('route-map').tap()
  await p.getByRole('button',{name:translate(locale,'Hero'),exact:true}).last().tap()
  await id('hero-keepers').waitFor({state:'attached'})
  await ready(p)
  assert.ok((await p.locator('body').textContent()).includes(petalLooks[3].name[locale]))
  await shot('hero')
  await id('hero-keepers').tap()
  await title(petalLooks[3].name[locale])
  await tap('back')
  await id('hero-keepers').waitFor({state:'attached'})
  assert.deepEqual(errors,[])
  console.log(tag,width,height,setting,'3 rounds, 8 previews, 8 pets, compare, cheer, 4 equips, reload, hero OK')
 }catch(e){
  await shot('error').catch(()=>{})
  console.error(tag,errors,await p.locator('body').innerText().then(t=>t.slice(0,280)))
  throw e
 }finally{
  await p.unrouteAll({behavior:'ignoreErrors'})
  await context.close()
 }
}

for(const engine of [chromium,webkit]){
 const b=await engine.launch()
 try{
  for(const pair of [[['sr',320,568,'reduced'],['en',390,844,'motion']],[['bs',430,932,'calm'],['hr',1440,900,'motion']]]){
   const outcomes=await Promise.allSettled(pair.map(profile=>exercise(b,...profile)))
   for(const x of outcomes)if(x.status==='rejected')throw x.reason
  }
 }finally{await b.close()}
 console.log(engine.name(),'closed')
}
