// Disposable loopback guests only. Never print or persist cookies, keys or room codes.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {chain} from '../packages/game-core/scale.ts'
import {band} from '../packages/game-core/scalePresentation.ts'
import {readyEditions} from '../packages/game-core/currentPlay.ts'
import {CLIENT_SCALE_REVS,dealScale,replayScale} from '../packages/game-core/scaleRevision.ts'

const active=process.env.SIGHT_URL??'http://127.0.0.1:8388/'
const legacy=process.env.LEGACY_URL??'http://127.0.0.1:8389/'
const storage='witlands.journey.2'
const rev=process.argv.includes('--ruler')?'ruler-1':'sight-1'
const supportsFor=op=>({scale:[...CLIENT_SCALE_REVS],...(op==='round.start'?{editions:[...readyEditions]}:{})})
const linkMode=t=>t.scaleRev==='sight-1'?'endless':t.mode
const output='.cache/quality/scale-wire/'+Date.now()+'/'
const scoreOf=(t,moves,ms)=>{
 const result=replayScale(t,moves,ms)
 assert.equal(result.ok,true)
 assert.equal(result.rules,t.scaleRev??'legacy')
 return result.score
}

async function guest(browser,base,sr){
 const width=sr?320:390,height=sr?568:844,locale=sr?'sr':'en'
 const ctx=await browser.newContext({viewport:{width,height},locale,hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:'reduce'})
 const errors=[],traffic=[]
 let strip=false,blockSubjects=false
 await ctx.routeWebSocket('**/*',s=>{errors.push('unexpected socket');s.close()})
 await ctx.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url())
  if(u.origin!==new URL(base).origin){errors.push('external request');return r.abort()}
  if(blockSubjects&&/\/scale\/(?!stage\.)[^/]+\.webp$/.test(u.pathname))return r.abort('failed')
  if(['/_play','/_rooms'].includes(u.pathname)){
   const body=req.postDataJSON()
   traffic.push(body.op)
   if(strip&&['round.start','join'].includes(body.op)){
    assert.deepEqual(body.supports,supportsFor(body.op))
    delete body.supports
    return r.continue({postData:JSON.stringify(body)})
   }
  }
  await r.continue()
 })
 await ctx.addInitScript(()=>{
  const create=URL.createObjectURL.bind(URL),release=URL.revokeObjectURL.bind(URL)
  window.props=new Map()
  URL.createObjectURL=blob=>{
   const uri=create(blob)
   if(blob.type==='image/webp')window.props.set(uri,blob.size)
   return uri
  }
  URL.revokeObjectURL=uri=>{window.props.delete(uri);release(uri)}
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copied=text}}})
 })
 const p=await ctx.newPage(),tag=browser.browserType().name()+'-'+locale
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(13500)
 const id=n=>p.getByTestId(n),tap=n=>id(n).tap()
 const save=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,storage)
 const shot=async n=>{
  await p.evaluate(async()=>{
   await document.fonts.ready
   await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  })
  await p.screenshot({path:output+new URL(base).port+'/'+tag+'-'+n+'.png'})
 }
 async function wire(op,button,ok=true){
  const [res]=await Promise.all([p.waitForResponse(r=>['_play','_rooms'].some(path=>r.url()===base+path)&&r.request().postDataJSON().op===op),tap(button)])
  const ask=res.request().postDataJSON(),body=await res.json()
  if(!strip&&['round.start','create','join','start','play','finish'].includes(op))assert.deepEqual(ask.supports,supportsFor(op),op)
  assert.equal(body.ok,ok,op+' '+(body.error??''))
  return {ask,body}
 }
 const home=async()=>{
  await p.goto(base)
  await id('drop').waitFor()
  await p.waitForFunction(k=>!!localStorage.getItem(k),storage)
  await p.evaluate(([k,l])=>{
   const s=JSON.parse(localStorage.getItem(k))
   s.save.locale=l
   Object.assign(s.save.settings,{sound:false,music:false,reduced:true,large:l==='sr'})
   localStorage.setItem(k,JSON.stringify(s))
  },[storage,locale])
  await p.reload()
  await tap('drop')
  await lobby()
 }
 async function lobby(){
  await tap('tab-Play')
  await id('play-room').waitFor()
  await tap('pick-scale')
 }
 const artReady=()=>p.waitForFunction(()=>['scale-reference','scale-target'].every(id=>{
  const img=document.querySelector('[data-testid="'+id+'"] img')
  return img?.complete&&img.naturalWidth>0
 }))
 async function board(ticket,label){
  assert.equal(ticket.id,'scale')
  const round=dealScale(ticket),item=chain[round.piece]
  const {lo,hi,step}=ticket.scaleRev?band(item.unit):item
  await id('ruler').waitFor()
  const now=async()=>Number(await id('ruler').getAttribute('aria-valuenow'))
  assert.equal(await id('size-fine').count(),ticket.scaleRev?1:0,label)
  for(const [attr,value] of [['min',lo],['max',hi],['now',round.start]]){
   assert.equal(Number(await id('ruler').getAttribute('aria-value'+attr)),value,label+' '+attr)
  }
  for(const n of ['size-minus','ruler','size-plus','drop',...(ticket.scaleRev?['size-fine','size-reset']:[])]){
   const b=await id(n).boundingBox()
   assert.ok(b.height>=43.5&&b.x>=-.5&&b.y>=-.5&&b.x+b.width<=width+.5&&b.y+b.height<=height+.5,label+' '+n+' '+JSON.stringify(b))
  }
  await artReady()
  await shot(label)
  const by=round.start+step<=hi?1:-1
  await tap(by===1?'size-plus':'size-minus')
  const expected=Number((round.start+by*step).toFixed(2))
  await p.waitForFunction(v=>Number(document.querySelector('[data-testid=ruler]')?.getAttribute('aria-valuenow'))===v,expected)
  assert.equal(await now(),expected)
  return expected
 }
 async function submit(t,label){
  const guess=await board(t,label)
  const {ask,body}=await wire('round.finish','drop')
  assert.ok(ask.key===t.key)
  assert.deepEqual(ask.moves,{guess})
  assert.equal(body.score,scoreOf(t,ask.moves,body.elapsedMs))
  await id('results').waitFor()
  await p.waitForFunction(([k,seed])=>JSON.parse(localStorage.getItem(k)).save.history[0]?.seed===seed,[storage,t.seed])
  const entry=(await save()).history[0]
  assert.equal(entry.score,body.score)
  assert.equal(entry.mode,t.mode)
  assert.equal(entry.scaleRev,t.scaleRev)
  if(t.mode==='daily')assert.equal((await save()).scaleDays?.[t.day],t.scaleRev)
  console.log(tag,label,t.mode,t.scaleRev??'legacy','score',body.score)
 }
 async function issue(mode,button,revision){
  const loss=process.argv.includes('--loss')&&mode==='daily'
  const before=await save(),n=traffic.length
  blockSubjects=loss
  const {ask,body}=await wire('round.start',button)
  if(loss){
   await id('scale-art-problem').waitFor()
   await p.keyboard.press('Enter')
   assert.equal((await save()).rounds,before.rounds)
   assert.equal(traffic.slice(n).includes('round.finish'),false)
   await shot('pending-art')
   console.log(tag,'blocked missing art on the issued Daily')
   blockSubjects=false
   await tap('scale-art-retry')
   await artReady()
   assert.equal(traffic.slice(n).filter(x=>x==='round.start').length,1)
  }
  assert.equal(ask.mode,mode)
  assert.equal(ask.game,'scale')
  const t=body.ticket
  assert.equal(t.scaleRev,revision)
  assert.equal(t.locale,locale)
  assert.equal(t.mode,mode)
  assert.ok(t.key)
  return t
 }
 async function copy(t){
  await p.evaluate(()=>{window.copied=''})
  await tap('share')
  await tap('moment-copy')
  await p.waitForFunction(()=>!!window.copied)
  const url=new URL(await p.evaluate(()=>window.copied))
  assert.equal(url.origin,new URL(base).origin)
  const expected={game:'scale',mode:linkMode(t),locale:t.locale,difficulty:t.difficulty,seed:String(t.seed)}
  if(t.scaleRev)expected.scaleRev=t.scaleRev
  if(t.day&&linkMode(t)==='daily')expected.day=t.day
  assert.deepEqual([...url.searchParams].sort(),Object.entries(expected).sort())
  await tap('moment-exit')
  return url.href
 }
 return {p,id,save,artReady,ctx,tag,shot,tap,home,lobby,board,wire,issue,submit,copy,traffic,errors,strip:v=>{strip=v}}
}

async function run(base,revision,prior){
 assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
 const browsers=await Promise.all([chromium.launch(),webkit.launch()])
 const guests=[]
 try{
  const a=await guest(browsers[0],base,false),b=await guest(browsers[1],base,true)
  guests.push(a,b)
  await Promise.all(guests.map(g=>g.home()))
  const daily=await Promise.all(guests.map(async g=>{
   await g.tap('mode-daily')
   const t=await g.issue('daily','launch',revision)
   await g.submit(t,'daily')
   return t
  }))
  assert.equal(daily[0].seed,daily[1].seed)
  assert.equal(daily[0].day,daily[1].day)
  const challenge=await a.copy(daily[0])
  const endless=await a.issue('endless','retry',revision)
  await a.submit(endless,'endless')
  const another=await a.copy(endless)
  await a.tap('result-return')
  await a.lobby()
  await a.tap('play-room')
  const created=await a.wire('create','room-create')
  assert.equal(created.ask.game,'scale')
  const code=await a.id('room-code').innerText()
  assert.ok(code===created.body.room.code)
  await b.p.goto(base+'?room='+code)
  if(revision){
   b.strip(true)
   const rejected=await b.wire('join','room-join',false)
   assert.equal(rejected.body.error,'upgrade')
   await b.id('room-error').waitFor()
   assert.equal(await b.id('room-play').count(),0)
   b.strip(false)
  }
  await b.wire('join','room-join')
  await a.id('room-name-2').waitFor()
  await a.wire('start','room-start')
  const seats=await Promise.all(guests.map(async (g,i)=>{
   const {body:{ticket:t}}=await g.wire('play','room-play')
   assert.equal(t.scaleRev,revision)
   assert.equal(t.mode,'duel')
   const guess=await g.board(t,'room')
   const {ask,body}=await g.wire('finish','drop')
   assert.deepEqual(ask.moves,{guess})
   const seat=body.room.standings.find(x=>x.seat===i+1)
   assert.equal(seat.score,scoreOf(t,ask.moves,seat.ms))
   return {seed:t.seed,locale:t.locale,score:seat.score,guess}
  }))
  assert.deepEqual(seats[0],seats[1])
  for(const g of guests)for(let i=1;i<=2;i++){
   await g.id('room-score-'+i).waitFor()
   assert.equal(Number(await g.id('room-score-'+i).innerText()),seats[i-1].score)
  }
  console.log('same room, scores',seats.map(x=>x.score))
  if(revision){
   await a.p.goto(base)
   await a.lobby()
   await a.tap('mode-endless')
   a.strip(true)
   const {body}=await a.wire('round.start','launch',false)
   assert.equal(body.error,'upgrade')
   assert.equal(body.need,'scale:'+revision)
   await a.id('network-notice').waitFor()
   assert.equal(await a.id('ruler').count(),0)
   await a.shot('upgrade')
   a.strip(false)
  }
  const old=new URL(another)
  old.searchParams.delete('scaleRev')
  const links=[[challenge,daily[0],'daily-link'],[another,endless,'endless-link'],[old.href,{...endless,scaleRev:undefined},'historical']]
  if(prior)links.push([base+prior.search,prior.t,'pre-cutover-daily'])
  for(const [url,t,label] of links){
   const count=b.traffic.length
   await b.p.goto(url)
   const replay={id:'scale',mode:linkMode(t),seed:t.seed,locale:t.locale,difficulty:t.difficulty,scaleRev:t.scaleRev,...(linkMode(t)==='daily'?{day:t.day}:{})}
   await b.id('ruler').waitFor()
   await b.artReady()
   // Retry picks new objects. Disconnect after this page has received those files.
   if(label==='historical'&&!process.argv.includes('--baseline')){
    await b.p.waitForFunction(n=>window.props.size>=n,chain.length)
    const sizes=await b.p.evaluate(()=>Array.from(window.props.values()))
    assert.equal(sizes.length,chain.length)
    assert.ok(sizes.reduce((a,b)=>a+b,0)<=2*1024*1024)
   }
   await b.ctx.setOffline(true)
   try{
    const guess=await b.board(replay,label)
    const before=(await b.save()).rounds
    await b.tap('drop')
    await b.id('results').waitFor()
    await b.p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).save.rounds===n,[storage,before+1])
    const entry=(await b.save()).history[0]
    assert.equal(entry.seed,t.seed)
    assert.equal(entry.score,scoreOf(replay,{guess},entry.ms))
    if(label==='historical'){
     await b.tap('retry')
     await b.id('size-fine').waitFor()
     const start=Number(await b.id('ruler').getAttribute('aria-valuenow'))
     await b.artReady()
     if(!process.argv.includes('--baseline'))assert.equal(await b.p.evaluate(()=>['target','reference'].every(side=>
       document.querySelector('[data-testid="scale-'+side+'"] img')?.src.startsWith('blob:'))),true)
     await b.tap('drop')
     await b.id('results').waitFor()
     await b.p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).save.rounds===n,[storage,before+2])
     const local=(await b.save()).history[0]
     const fresh={id:'scale',mode:'endless',locale:'sr',difficulty:'easy',scaleRev:rev,seed:local.seed}
     assert.equal(local.mode,'endless')
     assert.equal(start,dealScale(fresh).start)
     assert.equal(local.score,scoreOf(fresh,{guess:start},local.ms))
    }
    assert.equal(b.traffic.slice(count).some(op=>['round.start','round.finish'].includes(op)),false)
   }finally{await b.ctx.setOffline(false)}
  }
  const future=new URL(another)
  future.searchParams.set('scaleRev','sight-999')
  const before=(await b.save()).rounds
  await b.p.goto(future.href)
  await b.id('unsupported-round').waitFor()
  assert.equal(await b.id('ruler').count(),0)
  assert.equal((await b.save()).rounds,before)
  await b.shot('unsupported')
  for(const g of guests)assert.deepEqual(g.errors,[])
  console.log(new URL(base).port,revision??'legacy','passed',links.length,'links')
  const {seed,locale,difficulty,mode}=daily[0]
  return {search:new URL(challenge).search,t:{seed,locale,difficulty,mode}}
 }catch(e){
  for(const g of guests){
   await g.shot('error').catch(()=>{})
   console.error(g.tag,g.errors,g.traffic.slice(-12),await g.p.evaluate(()=>window.props?.size),await g.p.locator('[data-testid]').evaluateAll(els=>els.map(e=>e.dataset.testid).slice(-14)))
  }
  throw e
 }finally{await Promise.all(browsers.map(b=>b.close()))}
}
assert.ok(!process.argv.includes('--active-only')||!process.argv.includes('--legacy-only'))
const prior=process.argv.includes('--active-only')?undefined:await run(legacy,undefined)
if(!process.argv.includes('--legacy-only'))await run(active,rev,prior)
