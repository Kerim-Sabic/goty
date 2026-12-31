// Exercise only a loopback build. The only fixture writes are local preferences.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {cloudLooks} from '../packages/game-core/cloudLooks.ts'
import {petalLooks} from '../packages/game-core/petalLooks.ts'
import {translate} from '../src/words.ts'
import {line,solveLine} from '../packages/game-core/line.ts'
import {top,topTurns} from '../packages/game-core/top.ts'
import {lockpick} from '../packages/game-core/lockpick.ts'

const baseline=process.argv.includes('--before')
const base=process.env.GAME_URL??'http://127.0.0.1:'+(baseline?8383:8385)+'/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const key='witlands.journey.2'
const folder='.cache/quality/mesa/cloud-journey/'+new URL(base).port
const profiles=[['sr',320,568,'calm'],['en',390,844,'motion'],['hr',430,932,'reduced'],['bs',820,1060,'motion']]

// Pure boundary sweep. Never write these objects into a browser profile.
if(!baseline){
 const {init,reward}=await import('../packages/game-core/progress.ts')
 const {ids}=await import('../packages/game-core/common.ts')
 const {wearLook,wornKeeper}=await import('../packages/game-core/expedition.ts')
 let equipped=0
 for(let mask=0;mask<2**ids.length;mask++){
  const games=ids.filter((_,i)=>mask&(1<<i))
  let state=init()
  for(const game of games)for(let seed=0;seed<4;seed++)
   state=reward(state,{game,seed,mode:'endless',score:0,ms:6000,day:'2026-12-31'})
  for(const look of cloudLooks){
   const patch=wearLook(state,look.id)
   if(games.length<4||look.index>=4){assert.equal(patch,undefined);continue}
   assert.equal(wornKeeper({...state,...patch})?.id,look.id)
   assert.equal(patch.bridge,undefined)
   assert.equal(patch.owned,undefined)
   equipped++
  }
 }
 assert.equal(equipped,652)
 console.log('256 game subsets, 2048 choices,',equipped,'eligible')
}
async function run(browser,[locale,width,height,mode],plain=false){
 const c=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:width<=430,locale,
  reducedMotion:mode==='reduced'?'reduce':'no-preference',serviceWorkers:'block'})
 await c.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort())
 const p=await c.newPage(),tag=browser.browserType().name()+'-'+locale+(plain?'-plain':'')
 p.setDefaultTimeout(12000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(r.status()>=400)errors.push([r.status(),new URL(r.url()).pathname])})
 const id=n=>p.getByTestId(n),tap=n=>id(n).tap(),pick=n=>tap('petal-'+n)
 const art=n=>p.locator('img[src*="/'+n+'."]').first()
 const save=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
 const shot=async label=>{
  await p.evaluate(async()=>{
   await document.fonts.ready
   await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  })
  await p.screenshot({path:folder+'/'+tag+'-'+label+'.png'})
 }
 const index=['hr','bs','en','sr'].indexOf(locale)
 try{
  await p.goto(plain?base:base+'?expedition=1')
  await id('drop').waitFor()
  await p.waitForFunction(k=>localStorage.getItem(k)!=null,key)
  await p.evaluate(([k,l,m])=>{
   const j=JSON.parse(localStorage.getItem(k))
   j.save.locale=l
   Object.assign(j.save.settings,{large:l!=='en',sound:false,music:false,calm:m==='calm',reduced:m==='reduced'})
   localStorage.setItem(k,JSON.stringify(j))
  },[key,locale,mode])
  await p.reload()
  const hero=async()=>{await tap('tab-Hero');await id('hero-keepers').waitFor()}
  if(plain){
   await tap('drop')
   await hero()
  }else for(let i=0;i<3;i++){
   await tap('drop')
   await id('expedition').waitFor()
   if(i<2)await tap('route-next')
  }
  const canal=petalLooks[index]
  if(!plain){
   await tap('route-outfits')
   await pick(index)
   assert.equal(await id('petal-title').textContent(),canal.name[locale])
   await shot('canal')
   await pick('equip')
   await p.waitForFunction(([k,x])=>JSON.parse(localStorage.getItem(k)).save.bridge.outfit===x,[key,canal.id])
   await pick('back')
   await tap('route-map')
   await art(canal.art).waitFor()
   await tap('tab-Hero')
   await id('hero-keepers').waitFor()
   await shot('hero')
  }
  const worn=await save()
  if(plain)assert.equal(worn.bridge,undefined)
  assert.deepEqual(errors,[])
  if(baseline){console.log(tag,'canal',Object.keys(worn.stats));return}
  const count=s=>Object.values(s.stats).filter(g=>g.count>0).length
  assert.equal(count(worn),1)
  const play=async game=>{
   const seed=25,args=[seed,'easy',locale,'endless']
   const prev=await save()
   await p.goto(base+'?game='+game+'&mode=endless&difficulty=easy&locale='+locale+'&seed='+seed)
   if(game==='top'){
    await id('top-left').waitFor()
    const [turn]=topTurns(top.generate(...args))
    await p.keyboard.press(turn.winner?'ArrowLeft':'ArrowRight')
    await tap('top-next')
   }else if(game==='lockpick'){
    for(const ch of lockpick.generate(...args).secrets[0])await tap('key-'+ch)
    await tap('lockpick-try')
    await tap('lockpick-continue')
   }else if(game==='line'){
    await id('line-board').waitFor()
    const r=line.generate(...args),path=solveLine(r)
    for(let i=1;i<path.length;i++)await p.keyboard.press('Arrow'+({1:'Right','-1':'Left',[r.cols]:'Down',[-r.cols]:'Up'})[path[i]-path[i-1]])
   }
   await id('results').waitFor()
   await p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).save.rounds===n+1,[key,prev.rounds])
   assert.equal((await save()).stats[game].count,(prev.stats[game]?.count??0)+1)
  }
  const wardrobe=async()=>{
   await tap('hero-keepers')
   await id('petal-wardrobe').waitFor()
  }
  const pressed=async n=>id('petal-'+n).and(p.locator('[aria-pressed=true]')).waitFor()
  const family=async n=>{
   await id('petal-'+n).press('Enter')
   await pressed(n)
  }
  const checkTitle=async text=>assert.equal(await id('petal-title').textContent(),text)
  const stageImage=async name=>{
   await p.waitForFunction(name=>Array.from(document.images).some(img=>
    img.src.includes('/'+name+'.')&&img.complete&&img.naturalWidth>0&&img.parentElement.getBoundingClientRect().width>100),name)
  }
  const blocked=async()=>assert.equal(await id('petal-equip').count(),0)
  const checkButtons=async()=>{
   const faults=await id('petal-wardrobe').evaluate(root=>[...root.querySelectorAll('[role=button]')].flatMap(b=>{
    const r=b.getBoundingClientRect()
    const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
    return r.x<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5||r.y<-.5||r.height<43.5||r.width<43.5||!b.contains(hit)||!b.getAttribute('aria-label')?[[b.dataset.testid,r.toJSON()]]:[]
   }))
   assert.deepEqual(faults,[])
  }
  await wardrobe()
  await family('cloud')
  for(let i=0;i<4;i++){await pick(i);await blocked()}
  await shot('locked')
  await pick('back')
  assert.deepEqual(await save(),worn)
  await play('top')
  await play('lockpick')
  assert.equal(count(await save()),3)
  if(plain)await p.goto(base)
  else await tap('result-return')
  await hero()
  await wardrobe()
  await family('cloud')
  await pick(index)
  await blocked()
  await shot('three')
  await play('line')
  assert.equal(count(await save()),4)
  await tap('result-return')
  await hero()
  await wardrobe()
  await family('cloud')
  const earned=await save()
  assert.deepEqual(earned.owned,worn.owned)
  for(const look of cloudLooks){
   await pick(look.index)
   await pressed(look.index)
   await checkTitle(look.name[locale])
   await stageImage(look.art)
   if(look.index<4)await id('petal-equip').waitFor()
   else {
    await blocked()
    assert.doesNotMatch(await id('petal-wardrobe').innerText(),/[€$£]|\b(?:USD|EUR|BAM|GBP)\b/)
   }
   if(look.index===index)await shot('ridge')
   if(look.index===index+4)await shot('trial')
   await checkButtons()
   await pick('companion')
   await checkTitle(look.companion[locale])
   await stageImage(look.pet)
   if(look.index===index+4)await shot('pet')
   await pick('companion')
   await pick('cheer')
   await art(look.cheer).waitFor()
   if(mode!=='motion')await pressed('cheer')
  }
  await pick('compare')
  await shot('compare')
  await pick('pair-3')
  await checkTitle(cloudLooks[3].name[locale])
  await id('petal-equip').waitFor()
  await pick('pair-7')
  await blocked()
  await family('canal')
  await pick(index)
  await checkTitle(canal.name[locale])
  await family('cloud')
  assert.deepEqual(await save(),earned)
  const x=cloudLooks[index]
  for(let j=1;j<=4;j++){
   const current=cloudLooks[(index+j)%4]
   await pick(current.index)
   await pick('equip')
   await p.waitForFunction(([k,x])=>JSON.parse(localStorage.getItem(k)).save.ridgeOutfit===x,[key,current.id])
   const now=await save()
   assert.equal(now.role,current.role)
   assert.equal(now.skin,0)
   assert.ok(!now.bridge?.outfit)
   if(plain)assert.equal(now.bridge,undefined)
   assert.deepEqual(now.bridge?.steps,earned.bridge?.steps)
   assert.deepEqual(now.owned,earned.owned)
  }
  await pick('back')
  await p.goto(base)
  await p.reload()
  await id('map').waitFor()
  await art(x.art).waitFor()
  await shot('map')
  await hero()
  const pose=id('hero-pose')
  await pose.locator('img[src*="/'+x.art+'."]').waitFor()
  await shot('worn')
  await pose.tap()
  await art(x.cheer).waitFor()
  await shot('cheer')
  if(mode!=='motion')await pose.tap()
  await art(x.cheer).waitFor({state:'detached'})
  await p.goto(base+'?game=scale&mode=endless&seed=8&locale='+locale)
  await id('ruler').waitFor()
  const r=await id('ruler').boundingBox()
  await p.touchscreen.tap(r.x+14+(r.width-28)*.48,r.y+r.height/2)
  await tap('drop')
  await id('results').waitFor()
  if(mode==='motion')await art(x.cheer).waitFor()
  else assert.equal(await art(x.cheer).count(),0)
  await shot('result')
  await art(x.art).waitFor()
  await tap('result-return')
  await hero()
  await p.getByRole('button',{name:translate(locale,'Next outfit'),exact:true}).last().tap()
  await tap('choose-hero')
  await p.waitForFunction(k=>!JSON.parse(localStorage.getItem(k)).save.ridgeOutfit,key)
  assert.equal((await save()).skin,0)
  await wardrobe()
  await family('cloud')
  await pick(index)
  await pick('equip')
  await pick('back')
  await wardrobe()
  await family('canal')
  await pick(index)
  if(plain){
   await blocked()
   assert.equal((await save()).bridge,undefined)
   assert.equal((await save()).ridgeOutfit,x.id)
   assert.deepEqual(errors,[])
   console.log(tag,'no fabricated bridge, locked Keepers OK')
   return
  }
  await pick('equip')
  await pick('back')
  await art(canal.art).waitFor()
  const final=await save()
  assert.equal(final.bridge.outfit,canal.id)
  assert.ok(!final.ridgeOutfit)
  assert.deepEqual(final.owned,worn.owned)
  assert.deepEqual(final.bridge.steps,worn.bridge.steps)
  assert.deepEqual(errors,[])
  console.log(tag,'8 previews, 5 equips, reload, map, Hero, result, base, Canal OK')
 }catch(e){
  await shot('error').catch(()=>{})
  console.error(tag,errors,(await p.locator('body').innerText()).slice(0,400))
  throw e
 }finally{await c.close()}
}
if(process.env.BROWSER)assert.ok(['chromium','webkit','core'].includes(process.env.BROWSER))
if(process.env.LANG_ONLY)assert.ok(profiles.some(([l])=>l===process.env.LANG_ONLY))
for(const engine of [chromium,webkit]){
 if(process.env.BROWSER&&process.env.BROWSER!==engine.name())continue
 const browser=await engine.launch()
 try{
  for(const profile of profiles)if(!process.env.LANG_ONLY||process.env.LANG_ONLY===profile[0])await run(browser,profile)
  if(!baseline&&!process.env.LANG_ONLY)await run(browser,profiles[1],true)
 }finally{await browser.close()}
}
