import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {translate} from '../src/words.ts'
import {band} from '../packages/game-core/scalePresentation.ts'
import {chromium,webkit} from 'playwright'
import {eventBoard} from '../src/eventBoard.ts'
import {weekLabels} from '../packages/game-core/eventCycle.ts'
import {addUtcDays} from '../packages/game-core/events.ts'
import {chain} from '../packages/game-core/scale.ts'

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const engine=process.env.BROWSER??'chromium'
assert.ok(['chromium','webkit'].includes(engine))
const out='.cache/quality/cipher/event-board/'+new URL(base).port+'/'+engine
await mkdir(out,{recursive:true})
const stamp={en:'Weekly stamp earned',bs:'Sedmični pečat osvojen',hr:'Tjedni pečat osvojen',sr:'Недељни печат освојен'}
const key='witlands.journey.2'
const normalize=text=>text.replace(/\s+/g,' ').trim()
const date=(d,l)=>{
 const [y,m,n]=d.split('-')
 return l==='en'?Number(n)+' '+'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[m-1]+' '+y:Number(n)+'. '+Number(m)+'. '+y+'.'
}
function range(w,l){
 const a=w.startDay,b=addUtcDays(w.endDay,-1)
 return (a.slice(0,7)===b.slice(0,7)?Number(a.slice(-2))+(l==='en'?'–':'.–'):date(a,l)+' – ')+date(b,l)+' UTC'
}

async function visit(browser,locale,width,height,start,scenario){
 const ctx=await browser.newContext({viewport:{width,height},locale,timezoneId:'America/Los_Angeles',
  hasTouch:true,isMobile:true,serviceWorkers:'block',acceptDownloads:false,reducedMotion:'reduce'})
 const errors=[]
 await ctx.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await ctx.route('**/*',r=>{
  const req=r.request(),u=new URL(req.url())
  if(u.origin+'/'!==base){errors.push('external');return r.abort()}
  if(u.pathname.startsWith('/_play'))return r.abort()
  if(req.method()!=='GET'){errors.push('write');return r.abort()}
  return r.continue()
 })
 const p=await ctx.newPage(),id=k=>p.getByTestId(k)
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(10000)
 let day=start
 const read=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
 async function tap(k){
  await id(k).waitFor()
  if(await id('network-notice').isVisible())await id('network-notice').tap()
  await id(k).tap()
 }
 async function shot(name,focus){
  await p.evaluate(()=>document.fonts.ready.then(()=>true))
  if(focus)await id(focus).scrollIntoViewIfNeeded()
  await p.evaluate(async()=>{
   await Promise.all([...document.images].filter(img=>img.src).map(img=>img.decode()))
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  })
  await p.screenshot({path:out+'/'+locale+'-'+day+'-'+name+'.png'})
 }
 async function enter(){
  await tap('tab-Play')
  await tap('play-events')
  await id('events-screen').waitFor()
 }
 async function check(kind){
  const save=await read()
  assert.equal(save.locale,locale)
  const {snap:s,series}=eventBoard(save,Date.parse(day))
  const w=s.activeWeek,card=id('events-week-card'),cycle=kind==='cycle'
  assert.equal(await p.evaluate(()=>new Date().toISOString().slice(0,10)),day)
  assert.equal(!!w,kind!=='beyond')
  assert.equal(s.beyondSchedule,kind==='beyond')
  if(w){
   await card.getByText(w.def.title[locale],{exact:true}).waitFor()
   const text=normalize(await card.innerText())
   assert.ok(text.includes(range(w.def,locale)),text)
   assert.equal(await id('cycle-mark').count(),+cycle)
   if(cycle){
    const labels=weekLabels(w.def)
    assert.equal(await id('cycle-mark').innerText(),labels.mark[locale])
    assert.equal(await id('cycle-mark').locator('..').getAttribute('aria-label'),labels.spoken[locale])
   }
   assert.ok(text.includes(w.completedObjectives+'/'+w.objectives.length))
   assert.equal(text.includes(stamp[locale]),w.stampEarned)
   for(const o of w.objectives){
    const title=o.def.title[locale],counter=Math.min(o.current,o.target)+'/'+o.target
    const row=card.getByText(title,{exact:true}).locator('../..')
    assert.ok(normalize(await row.innerText()).includes('· '+counter),title+' '+counter)
    assert.equal(await row.getByTestId('event-play-'+o.def.id).count(),+!o.complete)
   }
   await shot(w.stampEarned?'stamp':'week','events-week-card')
  }else{
   await card.waitFor({state:'detached'})
   assert.equal(await id('cycle-mark').count(),0)
   assert.equal(await p.locator('[data-testid^="event-play-"]').count(),0)
  }
  if(series)assert.ok((await id('events-screen').innerText()).includes(series.title[locale]))
  const campaign=!!s.activeCampaign
  assert.equal(await id('events-tab-campaign').count(),+campaign)
  const locked=async()=>assert.equal(await p.locator('[data-testid^="event-claim-"],[data-testid^="event-equip-"]').count(),0)
  if(campaign){
   await tap('events-tab-campaign')
   await id('events-campaign-panel').waitFor()
   await locked()
  }
  await tap('events-tab-season')
  await id('events-season-panel').waitFor()
  await locked()
  assert.equal(await id('events-open-pass').count(),+!!s.activeSeason)
  if(!s.activeSeason)assert.equal(await p.locator('[data-testid^="event-spot-"]').count(),0)
  await tap('events-tab-calendar')
  const calendar=id('events-calendar-panel')
  const list=normalize(await calendar.innerText())
  assert.equal(await id('events-beyond-banner').count(),+s.beyondSchedule)
  if(s.beyondSchedule){
   const notice=(await id('events-beyond-banner').innerText()).split('\n')[0]
   assert.ok(notice.trim())
   assert.equal((await p.locator('body').innerText()).split(notice).length,2,'announce the end of the schedule once')
   const recent=range(s.endedWeeks[0].def,locale),campaign=range(s.endedCampaigns[0].def,locale)
   assert.ok(list.includes(recent)&&list.indexOf(recent)<list.indexOf(campaign),'latest weeks precede old campaigns')
  }
  for(const week of [w,...s.endedWeeks.slice(0,2),...s.upcomingWeeks.slice(0,3)].filter(Boolean)){
   assert.ok(list.includes(week.def.title[locale])&&list.includes(range(week.def,locale)),week.def.id+' '+list)
  }
  assert.ok(list.includes(date(s.publishedThroughUtc,locale)+' UTC'),list)
  await shot('calendar')
  await tap('events-tab-now')
  assert.deepEqual(await read(),save)
  console.log(locale,day,w?.def.id??'beyond',w?.objectives.map(o=>o.current),w?.stampEarned)
  return w
 }
 async function midnight(){
  day=addUtcDays(day,1)
  await p.clock.fastForward(125000)
 }
 try{
  await p.clock.install({time:new Date(day+'T23:58:00Z')})
  await p.goto(base+'?locale='+locale)
  for(let i=0;i<8;i++)await tap('size-plus')
  await tap('drop')
  await enter()
  const original=await read()
  assert.equal(original.rounds,1)
  assert.equal(original.history[0].day,day)
  assert.equal(original.history[0].score,100)
  if(scenario==='control')await check('official')
  if(scenario==='transition'){
   await check('official')
   await midnight()
   const week=await check('cycle')
   assert.equal(week.def.startDay,'2027-04-12')
   assert.deepEqual(week.objectives.map(o=>o.current),[0,0,0])
  }
  if(scenario==='leap'){
   const week=await check('cycle')
   assert.equal(week.def.startDay,'2028-02-28')
   const goal=week.objectives[0].def
   assert.equal(goal.playGame,'line')
   await tap('event-play-'+goal.id)
   await id('line-progress').waitFor()
   assert.deepEqual(await read(),original)
  }
  if(scenario==='last'){
   const w=await check('cycle')
   assert.equal(w.daysLeft,1)
   await midnight()
   await check('beyond')
  }
  if(scenario==='stamp'){
   const week=await check('cycle')
   assert.deepEqual(week.objectives.map(o=>o.current),[1,1,1])
   await midnight()
   const goal=week.objectives[0].def
   assert.equal(goal.playGame,'scale')
   await tap('event-play-'+goal.id)
   await id('drop').waitFor()
   const ruler=id('ruler'),label=await ruler.getAttribute('aria-label')
   const item=chain.find(o=>translate(locale,'Resize '+({cat:'Pip',tv:'TV'}[o.id]??o.name))===label)
   assert.ok(item,label)
   const guess=Number(await ruler.getAttribute('aria-valuenow'))
   const diff=Math.round((item.truth-guess)/band(item.unit).step)
   assert.ok(Number.isFinite(diff)&&Math.abs(diff)<52000)
   let left=Math.abs(diff)
   for(const [ticks,up,down] of [[100,'PageUp','PageDown'],[10,'Shift+ArrowRight','Shift+ArrowLeft'],[1,'ArrowRight','ArrowLeft']]){
    for(;left>=ticks;left-=ticks)await ruler.press(diff>0?up:down)
   }
   assert.equal(Number(await ruler.getAttribute('aria-valuenow')),item.truth)
   await tap('drop')
   await tap('result-return')
   await enter()
   const earned=await read(),entry=earned.history[0]
   assert.equal(earned.rounds,2)
   assert.deepEqual([entry.game,entry.mode,entry.day],['scale','endless',day])
   assert.ok(entry.score>=60)
   const end=await check('cycle')
   assert.deepEqual(end.objectives.map(o=>o.current),[2,2,2])
   assert.equal(end.stampEarned,true)
   await p.reload()
   await enter()
   assert.equal((await check('cycle')).stampEarned,true)
   assert.deepEqual(await read(),earned)
   day='2027-04-19'
   await p.clock.fastForward(6*86400000)
   const fresh=await check('cycle')
   assert.equal(fresh.def.startDay,day)
   assert.deepEqual(fresh.objectives.map(o=>o.current),[0,0,0])
   await tap('events-tab-calendar')
   const prior=id('events-calendar-panel').getByText(range(end.def,locale),{exact:true}).locator('../..')
   assert.ok((await prior.innerText()).includes('Испуњено'))
   await prior.scrollIntoViewIfNeeded()
   await shot('previous')
   assert.deepEqual(await read(),earned)
  }
  assert.deepEqual(errors,[])
 }catch(e){
  console.error(locale,day,errors,await p.locator('body').innerText())
  throw e
 }finally{await ctx.close()}
}
const browser=await ({chromium,webkit})[engine].launch()
try{
 for(const args of [
  ['en',390,844,'2027-01-01','control'],
  ['en',390,844,'2027-04-11','transition'],
  ['sr',320,568,'2027-04-12','stamp'],
  ['bs',360,740,'2028-02-29','leap'],
  ['hr',360,640,'2032-01-04','last']
 ])await visit(browser,...args)
}finally{await browser.close()}
