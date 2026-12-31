import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {meridianLooks} from '../packages/game-core/meridianLooks.ts'
import {petalLooks} from '../packages/game-core/petalLooks.ts'
import {cloudLooks} from '../packages/game-core/cloudLooks.ts'
import {wornKeeper} from '../packages/game-core/expedition.ts'
import {reward} from '../packages/game-core/progress.ts'
import {emberLooks} from '../packages/game-core/emberLooks.ts'

const before=process.argv.includes('--before')
const base=process.env.GAME_URL??(before?'http://127.0.0.1:8400/':'http://127.0.0.1:8401/')
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/,'provide a loopback GAME_URL')
const path='.cache/quality/mesa/ember-journey/'+new URL(base).port
const key='witlands.journey.2'
const sizes=[['sr',320,568],['en',390,844],['hr',430,932],['bs',820,1060]]
const tab={canal:'petal-canal',cloud:'petal-cloud',meridian:'family-meridian',ember:'family-emberfall'}
const add=(s,game,score)=>reward(s,{game,score,day:'2026-12-31',seed:s.rounds+1,ms:3000,mode:'endless'})
async function run(browser,[locale,width,height],guest=false){
 const ctx=await browser.newContext({locale,viewport:{width,height},hasTouch:true,isMobile:width<500,
  reducedMotion:width===320?'reduce':'no-preference',serviceWorkers:'block'})
 const errors=[]
 await ctx.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await ctx.route('**/*',r=>{
  const u=new URL(r.request().url())
  if(u.origin!==new URL(base).origin||/checkout|purchase/.test(u.pathname)){errors.push('unexpected request');return r.abort()}
  return r.continue()
 })
 const p=await ctx.newPage()
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(r.status()>=400)errors.push(new URL(r.url()).pathname)})
 p.setDefaultTimeout(9500)
 const tag=browser.browserType().name()+'-'+locale+(guest?'-guest':'')
 const id=x=>p.getByTestId(x),tap=x=>id(x).tap(),pick=x=>tap('petal-'+x)
 const save=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
 const photo=async label=>{
  await p.evaluate(async()=>{
   await document.fonts.ready
   await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  })
  await p.screenshot({path:path+'/'+tag+'-'+label+'.png'})
 }
 const family=async f=>{
  const b=id(tab[f])
  if(f==='cloud')await b.press('Enter')
  else await b.tap()
  await b.and(p.locator('[aria-pressed=true]')).waitFor()
  const boxes=[]
  for(const name of before?['canal','cloud','meridian']:Object.keys(tab)){
   const el=id(tab[name]),r=await el.boundingBox()
   assert.equal(await el.getAttribute('aria-pressed'),String(f===name))
   assert.equal(await el.getAttribute('aria-label'),({canal:'Petalreach',cloud:'Cloudbreak',meridian:'Meridian',ember:'Emberfall'})[name])
   assert.deepEqual(await el.evaluate(b=>[...b.querySelectorAll('*')].filter(e=>
    e.childElementCount===0&&e.innerText?.trim()&&e.scrollWidth>e.clientWidth+1).map(e=>e.innerText)),[],name)
   assert.ok(r&&r.height>=43.5&&r.width>=43.5&&r.x>=-.5&&r.x+r.width<=width+.5&&r.y>=0&&r.y+r.height<=height+.5,name+JSON.stringify(r))
   assert.ok(await el.evaluate(b=>{const r=b.getBoundingClientRect();return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}))
   for(const a of boxes)assert.ok(Math.min(r.x+r.width,a.x+a.width)-Math.max(r.x,a.x)<.5||Math.min(r.y+r.height,a.y+a.height)-Math.max(r.y,a.y)<.5)
   boxes.push(r)
  }
 }
 const wardrobe=async()=>{await tap('tab-Hero');await tap('hero-keepers');await id('petal-wardrobe').waitFor()}
 try{
  await p.goto(base+(guest?'':'?expedition=1'))
  await id('drop').waitFor()
  await p.waitForFunction(k=>!!localStorage.getItem(k),key)
  await p.evaluate(([k,l])=>{
   const j=JSON.parse(localStorage.getItem(k))
   j.save.locale=l
   Object.assign(j.save.settings,{large:l!=='en',reduced:false,calm:l==='hr',music:false,sound:false})
   localStorage.setItem(k,JSON.stringify(j))
  },[key,locale])
  await p.reload()
  if(guest){
   await tap('drop')
   await wardrobe()
   assert.equal((await save()).bridge,undefined)
  }else{
   for(let n=0;n<3;n++){
    await tap('drop')
    await id('expedition').waitFor()
    if(n<2)await tap('route-next')
   }
   await tap('route-outfits')
  }
  await family('canal')
  await pick(0)
  await photo('canal')
  await family('cloud')
  await pick(1)
  await photo('cloud')
  await family('meridian')
  await pick(2)
  await photo('meridian')
  if(before){console.log(tag,'three families');return}
  const open=async()=>{await p.goto(base);await wardrobe();await family('ember')}
  const blocked=async()=>{await id('petal-return').waitFor();assert.equal(await id('petal-equip').count(),0)}
  const stage=name=>p.waitForFunction(name=>[...document.images].some(img=>img.src.includes('/'+name+'.')&&
    img.complete&&img.naturalWidth&&img.parentElement.getBoundingClientRect().width>100),name)
  const round=async n=>{
   await p.goto(base+'?game=scale&mode=endless&difficulty=easy&locale='+locale+'&seed='+(21+n))
   await tap('drop')
   await id('results').waitFor()
   await p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).save.rounds===n,[key,n])
  }
  const initial=await save()
  await family('ember')
  await pick(3)
  await blocked()
  await photo('locked')
  assert.deepEqual(await save(),initial)
  if(guest){
   for(let n=initial.rounds+1;n<=11;n++)await round(n)
  }else{
   // Isolated progress fixture. Bridge, inventory and equipment stay as earned.
   let s=initial
   for(const game of ['line','lockpick','top'])s=add(s,game,70)
   while(s.rounds<11)s=add(s,'scale',0)
   await p.evaluate(([k,s])=>{
    const j=JSON.parse(localStorage.getItem(k))
    j.save=s
    localStorage.setItem(k,JSON.stringify(j))
   },[key,s])
  }
  await open()
  const near=await save()
  assert.equal(near.rounds,11)
  assert.match(await id('petal-wardrobe').innerText(),/11\/12/)
  for(let n=0;n<8;n++){await pick(n);await blocked()}
  await photo('near')
  assert.deepEqual(await save(),near)
  // Abandon an unsubmitted local attempt. No additional round or unlock.
  await p.goto(base+'?game=scale&mode=endless&seed=32&locale='+locale)
  await id('ruler').waitFor()
  await open()
  await pick(0)
  await blocked()
  assert.deepEqual(await save(),near)
  await round(12)
  await open()
  const earned=await save()
  assert.equal(earned.rounds,12)
  assert.equal(earned.history.length,near.history.length+1)
  assert.deepEqual(earned.owned,near.owned)
  const still=locale==='sr'||locale==='hr'
  const slot=sizes.findIndex(x=>x[0]===locale)
  const track=async x=>{
   // Sample the actual clipped image offset at browser paints.
   await p.evaluate(name=>{
    window.framesSeen=[]
    const start=performance.now()
    function sample(now){
     const img=[...document.images].find(i=>i.src.includes('/'+name+'.')&&i.naturalWidth)
     if(img){
      const a=img.parentElement.getBoundingClientRect(),v=img.parentElement.parentElement.getBoundingClientRect()
      const j=Math.round((v.x-a.x)/v.width)+4*Math.round((v.y-a.y)/v.height)
      if(window.framesSeen.at(-1)!==j)window.framesSeen.push(j)
     }
     if(now-start<2250)requestAnimationFrame(sample)
     else window.doneSampling=true
    }
    window.doneSampling=false
    requestAnimationFrame(sample)
   },x.cheer)
   await pick('cheer')
   await p.waitForFunction(()=>window.framesSeen.length>0&&window.framesSeen.at(-1)>=4)
   await photo('reaction-'+x.index)
   await p.waitForFunction(()=>window.doneSampling)
   const seen=await p.evaluate(()=>window.framesSeen)
   console.log(tag,'cells',seen.join(','))
   if(still){
    assert.deepEqual(seen,[6])
    await pick('cheer')
   }else{
    assert.ok(seen.length>=9&&seen.at(-1)===11)
    for(let n=0;n<seen.length;n++)assert.ok(seen[n]>=0&&seen[n]<=11&&(!n||seen[n]>seen[n-1]))
   }
   await stage(x.art)
  }
  for(const x of emberLooks){
   await pick(x.index)
   await stage(x.art)
   assert.equal(await id('petal-title').innerText(),x.name[locale])
   if(x.index<4)await id('petal-equip').waitFor()
   else{
    await blocked()
    assert.doesNotMatch(await id('petal-wardrobe').innerText(),/[€$£]|\b(?:USD|EUR|BAM|GBP)\b/)
   }
   if(x.index===slot||x.index===slot+4)await photo(x.set)
   await pick('companion')
   assert.equal(await id('petal-title').innerText(),x.companion[locale])
   await stage(x.pet)
   await pick('companion')
   if(x.index===slot||x.index===slot+4)await track(x)
   else{
    await pick('cheer')
    await p.locator('img[src*="/'+x.cheer+'."]').first().waitFor()
   }
  }
  await pick('compare')
  await pick('pair-3')
  await id('petal-equip').waitFor()
  await pick('pair-7')
  await blocked()
  await photo('compare')
  await pick('compare')
  await pick(0)
  // Press on Wear and release over preview instead. Neither action should commit.
  const point=async name=>{
   const r=await id(name).boundingBox()
   return [r.x+r.width/2,r.y+r.height/2]
  }
  await p.mouse.move(...await point('petal-equip'))
  await p.mouse.down()
  await p.mouse.move(...await point('petal-6'),{steps:6})
  await p.mouse.up()
  await pick('cheer')
  await family('cloud')
  assert.equal(await p.locator('img[src*="emberfall-wear/0-cheer."]').count(),0)
  assert.deepEqual(await save(),earned)
  const preserved=s=>{
   for(const key of ['owned','stats','xp','heroSkins','history','scouts','rounds','daily'])assert.deepEqual(s[key],earned[key],key)
   if(guest)assert.equal(s.bridge,undefined)
   else assert.deepEqual({...s.bridge,outfit:null},{...earned.bridge,outfit:null})
  }
  const equip=async x=>{
   await pick(x.index)
   await pick('equip')
   await p.waitForFunction(([k,id])=>{
    const s=JSON.parse(localStorage.getItem(k)).save
    return [s.realmOutfit,s.stationOutfit,s.ridgeOutfit,s.bridge?.outfit].includes(id)
   },[key,x.id])
   const s=await save()
   assert.deepEqual([s.realmOutfit,s.stationOutfit,s.ridgeOutfit,s.bridge?.outfit].filter(Boolean),[x.id])
   assert.equal(wornKeeper(s)?.id,x.id)
   assert.equal(s.role,x.role)
   assert.equal(s.skin,0)
   preserved(s)
  }
  if(!guest){
   for(const x of cloudLooks.slice(0,4))await equip(x)
   await family('meridian')
   for(const x of meridianLooks.slice(0,4))await equip(x)
   await family('canal')
   for(const x of petalLooks.slice(0,4))await equip(x)
  }else{
   await pick(0)
   await blocked()
   await family('canal')
   await blocked()
   await family('meridian')
   await blocked()
  }
  const i=slot
  await family('ember')
  for(let j=1;j<=4;j++)await equip(emberLooks[(i+j)%4])
  await pick('back')
  await p.reload()
  const x=emberLooks[i]
  const art=look=>p.locator('img[src*="/'+look.art+'."]').first().waitFor()
  await id('map').waitFor()
  await art(x)
  await photo('map')
  assert.equal((await save()).realmOutfit,x.id)
  await tap('tab-Hero')
  await id('hero-pose').locator('img[src*="/'+x.art+'."]').waitFor()
  await photo('worn')
  await tap('hero-keepers')
  await family('ember')
  await pick(6)
  await blocked()
  preserved(await save())
  assert.equal(wornKeeper(await save())?.id,x.id)
  if(!guest){
   await family('cloud')
   await equip(cloudLooks[i])
   await family('ember')
   await equip(x)
   await family('canal')
   await equip(petalLooks[i])
   await pick('back')
   await art(petalLooks[i])
  }
  console.log(tag,'8 looks, 8 companions, 8 cheers,',guest?4:19,'equips, persistence OK')
 }catch(e){
  await photo('error').catch(()=>{})
  console.error(tag,errors,(await p.locator('body').innerText()).slice(0,350))
  throw e
 }finally{await ctx.close();assert.deepEqual(errors,[])}
}
if(process.env.BROWSER)assert.ok(['chromium','webkit'].includes(process.env.BROWSER))
if(process.env.LANG_ONLY)assert.ok(sizes.some(s=>s[0]===process.env.LANG_ONLY))
for(const engine of [chromium,webkit]){
 if(process.env.BROWSER&&engine.name()!==process.env.BROWSER)continue
 const browser=await engine.launch()
 try{
  for(const size of sizes)if(!process.env.LANG_ONLY||size[0]===process.env.LANG_ONLY)await run(browser,size)
  if(!before&&!process.env.LANG_ONLY)await run(browser,sizes[1],true)
 }finally{await browser.close()}
}
