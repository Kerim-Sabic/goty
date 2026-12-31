import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {meridianLooks} from '../packages/game-core/meridianLooks.ts'
import {petalLooks} from '../packages/game-core/petalLooks.ts'
import {cloudLooks} from '../packages/game-core/cloudLooks.ts'
import {wearLook,wornKeeper} from '../packages/game-core/expedition.ts'
import {init,reward} from '../packages/game-core/progress.ts'
import {top,topTurns} from '../packages/game-core/top.ts'
import {line,solveLine} from '../packages/game-core/line.ts'
import {lockpick} from '../packages/game-core/lockpick.ts'

const before=process.argv.includes('--before')
const base=process.env.GAME_URL??(before?'http://127.0.0.1:8391/':'')
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/,'provide a loopback GAME_URL')
const path='.cache/quality/mesa/meridian/'+new URL(base).port
const key='witlands.journey.2'
const sizes=[['sr',320,568],['en',390,844],['hr',430,932],['bs',820,1060]]
const tab={canal:'petal-canal',cloud:'petal-cloud',meridian:'family-meridian'}
const add=(s,game,score)=>reward(s,{game,score,day:'2026-12-31',seed:s.rounds+1,ms:3000,mode:'endless'})
const boundary=(s,all)=>{
 let state=add(s,'lockpick',all?0:70)
 state=add(state,'lockpick',all?0:100)
 state=add(state,'line',all?0:70)
 if(all)for(const game of ['nobody','touchdown','lasso','perfect'])state=add(state,game,0)
 else state=add(add(state,'nobody',0),'scale',69) // Fourth game for Ridge Post.
 return state
}
const unlock=(s,all)=>add(s,all?'top':'scale',all?0:70)
if(!before){
 // Pure preservation check only. No ownership flags are injected in the browser.
 for(const all of [false,true]){
  const s=boundary(add({...init(),owned:['starter'],skin:17},'scale',55),all)
  assert.equal(Object.keys(s.stats).length,all?7:4)
  for(const x of meridianLooks){
   assert.equal(wearLook(s,x.id),undefined)
   const eligible=unlock(s,all)
   const patch=wearLook(eligible,x.id)
   if(x.index>=4){assert.equal(patch,undefined);continue}
   const dressed={...eligible,...patch}
   assert.equal(wornKeeper(dressed)?.id,x.id)
   assert.deepEqual(dressed.owned,['starter'])
   assert.equal(dressed.bridge,undefined)
  }
 }
}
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
  for(const name of before?['canal','cloud']:Object.keys(tab)){
   const el=id(tab[name]),r=await el.boundingBox()
   assert.equal(await el.getAttribute('aria-pressed'),String(f===name))
   assert.ok(await el.getAttribute('aria-label'))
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
   Object.assign(j.save.settings,{large:l!=='en',reduced:l==='sr',music:false,sound:false})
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
  if(before){console.log(tag,'two families');return}
  const blocked=async()=>{await id('petal-return').waitFor();assert.equal(await id('petal-equip').count(),0)}
  const stage=async name=>p.waitForFunction(name=>[...document.images].some(img=>
    img.src.includes('/'+name+'.')&&img.naturalWidth>0&&img.parentElement.getBoundingClientRect().width>100),name)
  await family('meridian')
  await pick(0)
  await blocked()
  await photo('locked')
  const open=async()=>{await p.goto(base);await wardrobe()}
  if(guest){
   const play=async(game,seed)=>{
    const prev=await save()
    await p.goto(base+'?game='+game+'&mode=endless&difficulty=easy&locale='+locale+'&seed='+seed)
    if(game==='scale')await tap('drop')
    if(game==='lockpick'){
     for(const ch of lockpick.generate(seed,'easy',locale,'endless').secrets[0])await tap('key-'+ch)
     await tap('lockpick-try')
     await tap('lockpick-continue')
    }
    if(game==='line'){
     await id('line-board').waitFor()
     const r=line.generate(seed,'easy',locale,'endless'),route=solveLine(r)
     for(let i=1;i<route.length;i++)await p.keyboard.press('Arrow'+({1:'Right','-1':'Left',[r.cols]:'Down',[-r.cols]:'Up'})[route[i]-route[i-1]])
    }
    await id('results').waitFor()
    await p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).save.rounds===n+1,[key,prev.rounds])
    const s=await save()
    assert.equal(s.bridge,undefined)
    assert.ok(s.stats[game].best>=70)
    return Object.values(s.stats).filter(x=>x.best>=70).length
   }
   assert.equal(await play('scale',2),1)
   assert.equal(await play('lockpick',25),2)
   await open()
   await family('meridian')
   await pick(1)
   await blocked()
   assert.equal(await play('line',25),3)
   await open()
  }else{
   // Add only local game progress through reward(). Keep the actual earned bridge.
   const all=locale==='sr'||locale==='bs'
   const write=async s=>{
    await p.evaluate(([k,s])=>{
     const j=JSON.parse(localStorage.getItem(k))
     j.save=s
     localStorage.setItem(k,JSON.stringify(j))
    },[key,s])
    await open()
    assert.deepEqual((await save()).stats,s.stats)
    await family('meridian')
   }
   const start=await save()
   assert.deepEqual(Object.keys(start.stats),['scale'])
   const near=boundary(start,all)
   assert.equal(Object.values(near.stats).filter(x=>x.best>=70).length,all?0:2)
   await write(near)
   for(let i=0;i<4;i++){await pick(i);await blocked()}
   await photo('near')
   // Play the deciding round in the browser on both unlock paths.
   const game=all?'top':'scale',seed=all?25:2
   await p.goto(base+'?game='+game+'&mode=endless&difficulty=easy&locale='+locale+'&seed='+seed)
   if(all){
    const [turn]=topTurns(top.generate(seed,'easy',locale,'endless'))
    await id('top-left').waitFor()
    await p.keyboard.press(turn.winner?'ArrowLeft':'ArrowRight')
    await tap('top-next')
   }else await tap('drop')
   await id('results').waitFor()
   await p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).save.rounds===n+1,[key,near.rounds])
   const won=await save()
   assert.equal(Object.keys(won.stats).length,all?8:4)
   assert.equal(Object.values(won.stats).filter(x=>x.best>=70).length,all?0:3)
   assert.equal(won.stats[game].best,all?0:70)
   await open()
  }
  const earned=await save()
  await family('meridian')
  const i=sizes.findIndex(x=>x[0]===locale)
  for(const x of meridianLooks){
   await pick(x.index)
   assert.equal(await id('petal-title').innerText(),x.name[locale])
   await stage(x.art)
   if(x.index<4)await id('petal-equip').waitFor()
   else{
    await blocked()
    assert.doesNotMatch(await id('petal-wardrobe').innerText(),/[€$£]|\b(?:USD|EUR|BAM|GBP)\b/)
   }
   if(x.index===i||x.index===i+4)await photo(x.set)
   await pick('companion')
   assert.equal(await id('petal-title').innerText(),x.companion[locale])
   await stage(x.pet)
   await pick('companion')
   await pick('cheer')
   await p.locator('img[src*="/'+x.cheer+'."]').first().waitFor()
  }
  await pick('compare')
  for(const n of [3,7])await id('petal-pair-'+n).locator('img[src*="/'+meridianLooks[n].art+'."]').waitFor()
  await photo('compare')
  await pick('pair-3')
  await id('petal-equip').waitFor()
  await pick('pair-7')
  await blocked()
  await pick('compare')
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
    return [s.stationOutfit,s.ridgeOutfit,s.bridge?.outfit].includes(id)
   },[key,x.id])
   const s=await save()
   assert.deepEqual([s.stationOutfit,s.ridgeOutfit,s.bridge?.outfit].filter(Boolean),[x.id])
   assert.equal(wornKeeper(s)?.id,x.id)
   assert.equal(s.role,x.role)
   assert.equal(s.skin,0)
   preserved(s)
  }
  await family('cloud')
  if(!guest){
   for(const x of cloudLooks.slice(0,4))await equip(x)
   await family('canal')
   for(const x of petalLooks.slice(0,4))await equip(x)
  }else{
   await pick(0)
   await blocked()
   await family('canal')
   await blocked()
  }
  await family('meridian')
  for(let j=1;j<=4;j++)await equip(meridianLooks[(i+j)%4])
  await pick('back')
  await p.reload()
  const x=meridianLooks[i]
  const art=look=>p.locator('img[src*="/'+look.art+'."]').first().waitFor()
  await id('map').waitFor()
  await art(x)
  await photo('map')
  assert.equal((await save()).stationOutfit,x.id)
  await tap('tab-Hero')
  await id('hero-pose').locator('img[src*="/'+x.art+'."]').waitFor()
  await photo('worn')
  await tap('hero-keepers')
  await family('meridian')
  await pick(6)
  await blocked()
  preserved(await save())
  assert.equal(wornKeeper(await save())?.id,x.id)
  if(!guest){
   await family('cloud')
   await equip(cloudLooks[i])
   await family('meridian')
   await equip(x)
   await family('canal')
   await equip(petalLooks[i])
   await pick('back')
   await art(petalLooks[i])
  }
  console.log(tag,'8 looks, 8 companions, 8 cheers,',guest?4:15,'equips, persistence OK')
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
