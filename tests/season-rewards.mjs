// Season rewards in a real browser, against a local Expo web export served by tools/host.mjs.
//   GAME_URL=http://127.0.0.1:8286/ node tests/season-rewards.mjs [output folder]
// No account, payment or cloud is used. A verified pass cannot be reached without the
// store, so for the pass cases the ownership mirror of an UNMINIFIED export is given a
// fixture list inside this browser only. Against a minified export those cases are skipped
// and the run says so.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium} from 'playwright'
import {translate} from '../src/words.ts'
import {seasonCopy} from '../src/SeasonCopy.ts'
import {settleSeason,wear,mastery} from '../packages/game-core/achievements.ts'
import {seasonDates,seasonSku,DAY_MS,SEASON_MS} from '../packages/game-core/seasons.ts'
import {ids,seedFor} from '../packages/game-core/common.ts'
import {createWorld,joinCrew} from '../packages/game-core/world.ts'
import {opponents} from '../packages/game-core/practice.ts'
import {seasonIndex} from '../packages/game-core/seasons.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8150/'
assert.match(base,/^http:\/\/(127\.0\.0\.1|localhost):\d+\/$/)
const out=process.argv[2]??'.cache/claude-commerce/shots'
await mkdir(out,{recursive:true})
const key='witlands.journey.2'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const errors=[],failed=[]
let checks=0,patched=0
const ok=(pass,what)=>{checks++;if(!pass){failed.push(what);console.log('FAIL',what)}}
const hook='function mirrorRights(profile, owned, now = Date.now()) {'

const now=Date.now(),{start}=seasonDates(now),live=seasonSku(now)
const day=ms=>new Date(ms).toISOString().slice(0,10)
const today=Math.floor(now/DAY_MS)*DAY_MS
// One round of 83 is 60 XP, exactly one tier.
const round=(at,i=0,score=83,mode='endless')=>({game:ids[i%ids.length],seed:1000+i,mode,day:day(at),score,ms:9000})
const sizes={small:[320,568,true],android:[360,640,false],phone:[390,844,false],tablet:[768,1024,false],desk:[1366,768,false]}

async function open(size,locale,journey,owned=[]){
 const [width,height,large]=sizes[size]
 const context=await browser.newContext({viewport:{width,height},locale,hasTouch:true,isMobile:width<700,serviceWorkers:'block',
  reducedMotion:size==='small'?'reduce':'no-preference'})
 await context.route('**/*',async r=>{
  const url=new URL(r.request().url())
  if(url.origin!==new URL(base).origin)return r.abort()
  if(!url.pathname.endsWith('.js'))return r.continue()
  const response=await r.fetch(),code=await response.text()
  if(!code.includes(hook))return r.fulfill({response})
  patched++
  return r.fulfill({response,body:code.replace(hook,hook+'owned = owned.concat(globalThis.__fixtureOwned || []);')})
 })
 const p=await context.newPage()
 p.setDefaultTimeout(12000)
 p.on('pageerror',e=>errors.push(e.message))
 if(journey){
  const save={...journey.save,locale,settings:{...journey.save.settings,large,sound:false,music:false,reduced:size==='small'}}
  await p.addInitScript(([key,j,owned])=>{
   globalThis.__fixtureOwned=owned
   if(!sessionStorage.getItem(key)){sessionStorage.setItem(key,'seeded');localStorage.setItem(key,JSON.stringify(j))}
  },[key,{...journey,save},owned])
 }
 const tr=text=>translate(locale,text),id=t=>p.getByTestId(t)
 const tap=name=>p.getByRole('button',{name:tr(name),exact:true}).first().tap()
 const saved=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
 const shot=async name=>{
  await p.evaluate(async()=>{
   await document.fonts.ready
   await Promise.all(Array.from(document.images,i=>i.decode().catch(()=>null)))
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  })
  await p.screenshot({path:out+'/'+name+'-'+size+'-'+locale+'.png'})
 }
 // Nothing may be wider than the play column, every control needs a name and a finger-sized target.
 const layout=async where=>{
  const report=await p.evaluate(()=>{
   const field=document.querySelector('[data-testid=playfield]').getBoundingClientRect(),bad=[]
   if(document.documentElement.scrollWidth>innerWidth)bad.push('page scrolls sideways')
   for(const el of document.querySelectorAll('[data-testid=playfield] *')){
    const b=el.getBoundingClientRect()
    if(!b.width||!b.height)continue
    const text=el.childElementCount===0&&el.textContent.trim()
    if(text&&(b.left<field.left-1||b.right>field.right+1))bad.push('text outside the column: '+text.slice(0,40))
    if(el.getAttribute('role')==='button'){
     const name=el.getAttribute('aria-label')||el.textContent.trim()
     if(!name)bad.push('button without a name')
     if(b.width<43.5||b.height<43.5)bad.push('small button '+Math.round(b.width)+'x'+Math.round(b.height)+' '+name.slice(0,30))
    }
   }
   return bad
  })
  ok(report.length===0,where+' '+size+' '+locale+': '+report.slice(0,4).join(' | '))
 }
 const toRewards=async()=>{
  await p.goto(base);await tap('Hero');await tap('Season rewards')
  await id('tier-40').waitFor({state:'attached'})
 }
 return {p,id,tap,tr,saved,shot,layout,toRewards,c:seasonCopy[locale],close:()=>context.close()}
}

// A genuine journey to vary: a fresh guest plays the opening round.
async function firstJourney(){
 const s=await open('phone','en')
 await s.p.goto(base)
 const box=await s.id('ruler').boundingBox()
 await s.p.touchscreen.tap(box.x+14+(box.width-28)*16/30,box.y+25)
 await s.p.getByText('30 cm',{exact:true}).first().waitFor({timeout:1500}).catch(()=>{})
 await s.id('drop').tap();await s.id('map').waitFor()
 await s.p.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.save.rounds===1,key)
 const journey=await s.p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
 await s.close()
 return journey
}
// The keepsakes are settled with the real rules, the way the app does after every round.
function vary(guest,history,owned=[],dress){
 const save={...guest.save,history,owned,keepsakes:undefined}
 save.keepsakes=settleSeason(save,guest.solo,'traveller',now)
 if(dress)for(const tier of dress)save.keepsakes=wear(save.keepsakes,tier)
 return {...guest,save:{...save,owned:[]}}
}
const cta=s=>s.id('pin-reward').innerText()
// Pieces that are worn, not the one being tried on.
const worn=(s,within='')=>s.p.locator(within+'[data-testid^=kit-]:not([data-testid=kit-try])').count()
const pick=async(s,tier)=>{await s.id('tier-'+tier).tap();await s.p.waitForFunction(t=>document.querySelector('[data-testid=tier-'+t+']')?.getAttribute('aria-pressed')==='true',tier)}

try{
 const guest=await firstJourney()
 const twelve=Array.from({length:12},(_,i)=>round(start,i))

 // 1. New player: everything closed, the action says how to get there.
 for(const [size,locale] of [['small','en'],['desk','sr']]){
  const s=await open(size,locale,vary(guest,[]))
  await s.toRewards()
  ok(await s.p.locator('[data-testid^=tier-]').count()===40,'new: forty tiers attached')
  ok(await cta(s)===s.tr('Play a round'),'new: a free tier asks for play, got '+await cta(s))
  await pick(s,1)
  ok(await cta(s)===s.tr('Preview in shop'),'new: a pass tier leads to the shop')
  const bar=s.p.locator('[role=progressbar]').first()
  ok(await bar.getAttribute('aria-valuenow')==='0'&&await bar.getAttribute('aria-valuemax')==='2400'&&await bar.getAttribute('aria-valuemin')==='0','new: progress bar values')
  await s.layout('new');await s.shot('new')
  await s.close()
 }

 // 2. Tier 12 without the pass: free tiers are worn, pass tiers are reached and say so.
 for(const [size,locale] of [['small','en'],['small','sr'],['android','sr'],['phone','bs'],['tablet','en'],['desk','hr']]){
  const s=await open(size,locale,vary(guest,twelve))
  await s.toRewards()
  await s.shot('free-open')
  ok(await s.p.locator('[role=progressbar]').first().getAttribute('aria-valuenow')==='720','free: 720 XP on the bar')
  await s.id('season-pass-offer').waitFor()
  await pick(s,1)
  ok(await cta(s)===s.tr('Preview in shop'),'free: reached pass tier leads to the shop')
  ok(await s.p.getByText(s.c.reached,{exact:true}).count()===1,'free: reached pass tier says the pass opens it at once')
  await pick(s,13)
  ok(await s.p.getByText(s.c.freeXP(60)).count()===0&&await s.p.getByText(s.c.passXP(60),{exact:true}).count()===1,'free: next pass tier shows the XP to go')
  await pick(s,16)
  ok(await cta(s)===s.tr('Play a round')&&await s.p.getByText(s.c.freeXP(240),{exact:true}).count()===1,'free: next free tier needs play')
  await pick(s,4)
  ok(await cta(s)===s.tr('Wear pin'),'free: reached free tier can be worn')
  await s.layout('free track');await s.shot('free')
  await s.tap('Wear pin')
  await s.p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).save.keepsakes.pin===4,key)
  ok(await cta(s)===s.tr('Remove pin'),'free: worn pin can be removed')
  ok(await worn(s,'[data-testid=season-stand] ')===1,'free: the worn pin is on the stand')
  if(size==='phone'){
   await s.tap('Back');await s.id('chest').waitFor();await s.shot('free-hero')
   ok(await worn(s)===1,'free: the worn pin is on the hero screen')
   await s.tap('Season rewards');await pick(s,1);await s.id('pin-reward').tap()
   await s.id('product-season').waitFor()
   ok((await s.saved()).keepsakes.pin===4,'free: looking at the pass in the shop changes nothing worn')
  }
  await s.close()
 }

 // 3 to 6 need a verified pass.
 const probe=await open('phone','en',vary(guest,twelve),[live]);await probe.p.goto(base);await probe.id('map').waitFor();await probe.close()
 if(!patched)console.log('SKIPPED the pass cases: this export is minified, so the ownership fixture cannot be placed')
 else{
  // 3. The same player with this season's pass: everything reached is open at once, five kinds are worn together.
  for(const [size,locale] of [['small','sr'],['phone','en'],['desk','en']]){
   const s=await open(size,locale,vary(guest,twelve),[live])
   await s.toRewards()
   await s.id('season-pass-on').waitFor()
   ok(await s.id('season-pass-offer').count()===0,'pass: no offer once the pass is held')
   for(const tier of [6,7,3,4,5]){
    await pick(s,tier)
    ok(await cta(s)===s.tr('Wear pin'),'pass: tier '+tier+' opened by the pass')
    await s.id('pin-reward').tap()
    await s.p.waitForFunction(([k,t])=>JSON.parse(localStorage.getItem(k)).save.keepsakes.pin===t,[key,tier])
   }
   const kit=(await s.saved()).keepsakes.kit
   ok(JSON.stringify(kit)===JSON.stringify({banner:6,tower:7,trail:3,companion:4,crest:5}),'pass: one of each kind is kept, got '+JSON.stringify(kit))
   ok(await worn(s,'[data-testid=season-stand] ')===5,'pass: five pieces on the stand')
   await pick(s,1)
   ok(await s.p.getByText(s.c.owned+' · '+s.c.swaps(s.tr('Banner of Ash')),{exact:true}).count()===1,'pass: a second banner says which one it replaces')
   await s.layout('pass track');await s.shot('pass')
   await s.tap('Back');await s.id('chest').waitFor();await s.shot('pass-hero')
   ok(await worn(s)===5,'pass: five pieces on the hero screen')
   await s.close()
  }
  // 4. Refund: the pass is gone, its tiers close and come off, free ones stay.
  {
   const s=await open('phone','en',vary(guest,twelve,[live],[6,7,3,4,5]),[])
   await s.toRewards()
   ok(await worn(s,'[data-testid=season-stand] ')===1,'refund: only the free piece is still worn')
   await pick(s,6)
   ok(await cta(s)===s.tr('Preview in shop'),'refund: the pass tier is closed again')
   await pick(s,4)
   ok(await cta(s)===s.tr('Remove pin'),'refund: the free tier is still worn')
   const kept=(await s.saved()).keepsakes
   ok(kept.earned.includes(4)&&kept.earned.includes(8)&&kept.earned.includes(12),'refund: earned free tiers are kept')
   await s.shot('refund')
   await s.close()
  }
  // 5. Tier 40 with mastery: weekly goals from history, crew goals ask for a crew.
  {
   const days=Math.min(27,Math.round((today-start)/DAY_MS))
   const forty=Array.from({length:40},(_,i)=>round(start+Math.min(days,i%7)*DAY_MS,i,i%8<3?90:83,i%5===0?'daily':'endless'))
   // Every kind of weekly goal is met in each week that has fully begun, so two such weeks give the first prestige rank.
   const weeksIn=Math.min(4,Math.floor(days/7))
   for(let week=1;week<weeksIn;week++)for(let i=0;i<8;i++)forty.push(round(start+(7*week+i%4)*DAY_MS,i,90,i<4?'daily':'endless'))
   const rank=weeksIn>=2?1:0
   for(const [size,locale] of [['small','en'],['small','sr'],['small','bs'],['desk','hr']]){
    const s=await open(size,locale,vary(guest,forty,[live],[38,40]),[live])
    await s.toRewards()
    await s.id('season-tab-mastery').tap();await s.id('mastery-card').waitFor()
    const weeks=Math.min(4,Math.floor((now-start)/(7*DAY_MS))+1)
    ok(await s.p.locator('[data-testid=season-tiers] [role=progressbar]').count()===weeks+3,'mastery: each week that has begun and each solo twin shows its progress ('+weeks+'+3)')
    for(const kind of ['ground','golden','flags'])ok(await s.id('goal-'+kind+'-solo').count()===1,'mastery: '+kind+' can also be met on your own')
    ok(await s.p.getByText(s.c.pathNote,{exact:true}).count()===1,'mastery: says each goal counts once, by either path')
    ok(await s.p.getByText(s.c.joinCrew,{exact:true}).count()===1,'mastery: crew goals ask a solo player to join a crew')
    ok(await s.p.getByText(s.c.cosmetic,{exact:true}).count()===1,'mastery: says it is only a finish')
    await s.layout('mastery');await s.shot('mastery')
    await s.p.getByText(s.c.joinCrew,{exact:true}).scrollIntoViewIfNeeded();await s.shot('mastery-end')
    await s.id('season-tab-track').tap();await s.id('tier-40').waitFor();await s.shot('forty')
    const kept=(await s.saved()).keepsakes
    ok((kept.marks?.[live]?.length??0)>=2*rank,'mastery: goals met are recorded with the season ('+JSON.stringify(kept.marks)+')')
    ok(kept.xp===(await s.saved()).history.reduce((n,e)=>n+10+Math.ceil(.6*e.score),0),'mastery: XP is the sum of the rounds played, nothing added')
    if(size==='small'){await s.tap('Back');await s.id('chest').waitFor();await s.shot('forty-hero')}
    await s.close()
   }
  }
  // 5b. No crew, all three solo twins met: prestige follows the real rules, and reaches 3 once three weeks are met.
  {
   const days=Math.min(27,Math.round((today-start)/DAY_MS))
   const seven=[]
   for(let week=0;7*week<=days;week++)for(let i=0;i<8;i++)seven.push(round(start+Math.min(days,7*week+i%4)*DAY_MS,i,90,i<4?'daily':'endless'))
   for(let d=0;d<=Math.min(days,13);d++)seven.push(round(start+d*DAY_MS,2,75))
   for(let i=0;i<3;i++)seven.push(round(start,i,100))
   const journey=vary(guest,seven,[],[])
   const m=mastery(journey.save,undefined,'traveller',now)
   const weeksMet=m.list.filter(v=>v.challenge.scope==='week'&&v.done).length
   ok(m.list.filter(v=>v.solo?.done).length===3&&m.rank===(weeksMet>=3?3:2),'solo: rules give rank '+m.rank+' with '+weeksMet+' weeks and 3 twins')
   for(const locale of ['en','bs','hr','sr']){
    const s=await open('small',locale,journey)
    await s.toRewards()
    await s.id('season-tab-mastery').tap();await s.id('mastery-card').waitFor()
    ok(await s.id('mastery-card').getByText(s.c.prestige(m.rank),{exact:true}).count()===1,'solo '+locale+': card shows '+s.c.prestige(m.rank))
    for(const kind of ['ground','golden','flags']){
     const card=s.id('goal-'+kind)
     ok(await card.getByText(s.c.done,{exact:true}).count()===1,'solo '+locale+': '+kind+' is done without a crew')
     const box=await card.boundingBox()
     ok(box&&box.x>=0&&box.x+box.width<=320.5,'solo '+locale+': '+kind+' card fits 320 ('+JSON.stringify(box)+')')
    }
    await s.layout('solo-mastery');await s.shot('solo-mastery')
    await s.id('goal-flags').scrollIntoViewIfNeeded();await s.shot('solo-mastery-end')
    const kept=(await s.saved()).keepsakes
    ok((kept.marks?.[live]?.length??0)===m.marks,'solo '+locale+': marks recorded with the season ('+(kept.marks?.[live]?.length??0)+'/'+m.marks+')')
    await s.close()
   }
  }
  // 5c. Who earned each crew-or-solo goal: solo, crew, both, or only a record. Synthetic progress only.
  {
   const days=Math.min(27,Math.round((today-start)/DAY_MS))
   const seven=[]
   for(let week=0;7*week<=days;week++)for(let i=0;i<8;i++)seven.push(round(start+Math.min(days,7*week+i%4)*DAY_MS,i,90,i<4?'daily':'endless'))
   for(let d=0;d<=Math.min(days,13);d++)seven.push(round(start+d*DAY_MS,2,75))
   for(let i=0;i<3;i++)seven.push(round(start,i,100))
   // Tier 40 today in seven games at 83: no solo twin, and the weeks before this one end unmet.
   const plain=Array.from({length:40},(_,i)=>round(today,i%7,83))
   // A local realm: the home ring plus captures made a minute ago, three golden days and a flag.
   let realm=opponents(joinCrew(createWorld(seedFor('Cloud fleet',1),true,now),'traveller',0,now),'traveller')
   const tiles=realm.tiles.map(t=>({...t})),home=tiles.filter(t=>t.owner===0).length
   for(const t of tiles.filter(t=>t.owner===null&&!t.water&&!t.protected).slice(0,12-home)){t.owner=0;t.capturedAt=now-60000;t.decay=0}
   realm={...realm,tiles,flags:[{at:now-60000,winner:0,loser:1,capital:realm.crews[1].capital}],
    awards:[0,1,2].map(k=>({day:Math.floor(now/DAY_MS)-k,crew:0,hex:realm.golden,ms:3600000,members:['traveller'],outfit:'golden-'+k}))}
   const withCrew=j=>({...j,realm,save:{...j.save,crew:0}})
   const recorded=j=>({...j,save:{...j.save,keepsakes:{...j.save.keepsakes,marks:{[live]:['ground','flags'].map(k=>'m'+seasonIndex(now)+'-'+k)}}}})
   const kinds=['ground','golden','flags']
   const cases=[
    ['solo',vary(guest,seven,[],[]),{ground:'solo',golden:'solo',flags:'solo'}],
    ['crew',withCrew(vary(guest,plain,[],[])),{ground:'crew',golden:'crew',flags:'crew'}],
    ['both',withCrew(vary(guest,seven,[],[])),{ground:'both',golden:'both',flags:'both'}],
    ['recorded',recorded(vary(guest,plain,[],[])),{ground:'recorded',flags:'recorded'}]]
   for(const [name,journey,routes] of cases)for(const locale of ['en','bs','hr','sr']){
    const s=await open('small',locale,journey)
    await s.toRewards()
    await s.id('season-tab-mastery').tap();await s.id('mastery-card').waitFor()
    for(const kind of kinds){
     const card=s.id('goal-'+kind),want=routes[kind],route=s.id('goal-'+kind+'-route')
     await card.scrollIntoViewIfNeeded()
     if(want)ok(await route.count()===1&&(await route.innerText())===s.c.route[want],name+' '+locale+': '+kind+' says '+s.c.route[want])
     else ok(await route.count()===0,name+' '+locale+': '+kind+' claims no route')
     // What a screen reader is given: the goal, its state, the route and the solo progress.
     const said=await card.ariaSnapshot()
     const target={ground:12,golden:3,flags:1}[kind]
     ok(said.includes(s.c.feats[kind](target))&&said.includes(want?s.c.done:s.c.seasonLive)&&(!want||said.includes(s.c.route[want]))&&said.includes('progressbar'),
      name+' '+locale+': '+kind+' reads in full ('+said.replace(/\s+/g,' ').slice(0,160)+')')
     const box=await card.boundingBox()
     ok(box&&box.x>=0&&box.x+box.width<=320.5,name+' '+locale+': '+kind+' fits 320')
    }
    if(name==='crew'||name==='both')ok(await s.id('goal-ground').getByText('12 / 12',{exact:true}).count()===1,name+' '+locale+': the crew count is the realm count')
    if(name==='recorded'){
     ok(await s.p.locator('[data-testid=season-tiers]').getByText(s.c.ended,{exact:true}).count()>=1,'recorded '+locale+': an ended, unmet week says so')
     ok(await s.id('goal-golden').getByText(s.c.seasonLive,{exact:true}).count()===1,'recorded '+locale+': a goal with no record stays open')
     let reached=false
     for(let i=0;i<60&&!reached;i++){await s.p.keyboard.press('Tab');reached=await s.p.evaluate(()=>document.activeElement?.closest?.('[data-testid=mastery-crew]')!=null)}
     ok(reached,'recorded '+locale+': the crew button is reachable with Tab')
    }
    await s.layout('route-'+name);await s.id('goal-ground').scrollIntoViewIfNeeded();await s.shot('route-'+name)
    await s.close()
   }
  }
  // 6. Two finished seasons: one with its pass, one without, both kept.
  {
   const before=start-SEASON_MS,earlier=start-2*SEASON_MS
   const history=[...Array.from({length:5},(_,i)=>round(start,i)),...Array.from({length:22},(_,i)=>round(before+3*DAY_MS,i)),...Array.from({length:9},(_,i)=>round(earlier+5*DAY_MS,i))]
   const held=[seasonSku(before)]
   for(const [size,locale] of [['small','bs'],['desk','en']]){
    const s=await open(size,locale,vary(guest,history,held,[21,22]),held)
    await s.toRewards()
    await pick(s,22)
    ok(await cta(s)===s.tr('Remove pin'),'past: a tier opened by an earlier pass is still worn')
    await pick(s,9)
    ok(await cta(s)===s.tr('Wear pin'),'past: a tier of an earlier pass can be worn in a later season')
    await pick(s,23)
    ok(await cta(s)===s.tr('Preview in shop'),'past: a tier never reached with a pass stays closed')
    await s.shot('past-track')
    await s.id('season-tab-seasons').tap()
    for(const sku of [live,seasonSku(before),seasonSku(earlier)])await s.id('season-page-'+sku).waitFor()
    ok(await s.p.locator('[data-testid^=season-page-]').count()===3,'past: three seasons in the collection')
    ok(await s.p.locator('[data-testid="season-page-'+seasonSku(before)+'"]').getByText(s.c.pass+' · '+s.c.opened(22),{exact:true}).count()===1,'past: the season with a pass kept all 22')
    ok(await s.p.locator('[data-testid="season-page-'+seasonSku(earlier)+'"]').getByText(s.c.freeTrack+' · '+s.c.opened(2),{exact:true}).count()===1,'past: the season without a pass kept its 2 free tiers')
    await s.layout('seasons');await s.shot('seasons')
    await s.close()
   }
  }
 }
 ok(errors.length===0,'page errors: '+errors.slice(0,3).join(' | '))
}finally{await browser.close()}
console.log(checks+' checks, '+failed.length+' failed'+(patched?'':' (pass cases skipped)'))
process.exit(failed.length?1:0)
