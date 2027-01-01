// Real guest browsing. Only the two XP boundary cases edit the disposable local save.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {translate} from '../src/words.ts'
import {seasonCopy,rangeText,turnText} from '../src/SeasonCopy.ts'
import {settleSeason} from '../packages/game-core/achievements.ts'
import {seasonDates,seasonSku} from '../packages/game-core/seasons.ts'
import {ids} from '../packages/game-core/common.ts'

const before=process.argv.includes('--before')
const base=process.env.GAME_URL??'http://127.0.0.1:8654/'
assert.match(base,/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/$/)
const origin=new URL(base).origin,key='witlands.journey.2'
const out='.cache/quality/mesa/season-track/'+new URL(base).port+(before?'-before':'')
await mkdir(out,{recursive:true})
const report=[],problems=[],errors=[]
const now=Date.now(),{start,end}=seasonDates(now)
function fixture(guest,xp){
 const history=Array.from({length:40},(_,i)=>({game:ids[i%ids.length],seed:500+i,mode:'endless',
  day:new Date(start).toISOString().slice(0,10),score:i===0&&xp===2399?81:83,ms:9000}))
 const save={...guest.save,history,rounds:40,keepsakes:undefined}
 save.keepsakes=settleSeason(save,guest.solo,'traveller',now)
 assert.equal(save.keepsakes.xp,xp)
 return {...guest,save}
}

function measure(){
 const by=k=>document.querySelector('[data-testid="'+k+'"]')
 const visible=e=>{
  const {left,top,width,height,right,bottom}=e.getBoundingClientRect()
  return left>=-0.5&&top>=-0.5&&right<=innerWidth+.5&&bottom<=innerHeight+.5&&
    [top+2,top+height/2,bottom-2].every(y=>e.contains(document.elementFromPoint(left+width/2,y)))
 }
 const buttons=[...document.querySelectorAll('[role=button],button')]
 const rect=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round)}
 const action=by('pin-reward')||by('mastery-play'),tab=by('season-tab-track')
 const bad=buttons.filter(e=>{const r=e.getBoundingClientRect();return r.width<43.5||r.height<43.5||!(e.ariaLabel||e.innerText)}).map(e=>e.dataset.testid||'back')
 const clipped=[...document.querySelectorAll('[data-testid=playfield] div')].filter(e=>{
  if(e.children.length||!e.innerText.trim()||!e.clientWidth)return false
  const r=e.getBoundingClientRect()
  return r.left< -1||r.right>innerWidth+1||e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1
 }).map(e=>e.innerText.slice(0,32))
 const prize=by('season-prize')
 return {tab:rect(tab),tabs:['track','mastery','seasons'].every(s=>visible(by('season-tab-'+s))),
  action:action&&rect(action),reachable:!action||visible(action),
  prize:prize&&rect(prize),readable:!prize||visible(prize),bad,clipped,
  tiers:buttons.filter(e=>e.dataset.testid?.startsWith('tier-')&&visible(e)).length}
}

async function run(browser,engine,width,height,locale,large,boundary){
 const title=[engine,width,locale].join('-'),tr=k=>translate(locale,k),c=seasonCopy[locale]
 const p=await browser.newPage({timezoneId:Intl.DateTimeFormat().resolvedOptions().timeZone,viewport:{width,height},locale,hasTouch:true,isMobile:true,
  serviceWorkers:'block',reducedMotion:large?'reduce':'no-preference'})
 p.setDefaultTimeout(9000)
 p.on('pageerror',e=>errors.push(title+' '+e.message))
 await p.route('**/*',r=>{
  const u=new URL(r.request().url())
  return u.origin===origin&&r.request().method()==='GET'&&!/^\/(api|auth|store|v1)/.test(u.pathname)?r.continue():r.abort()
 })
 await p.routeWebSocket('**/*',s=>s.close())
 const id=k=>p.getByTestId(k),tap=k=>id(k).tap()
 const check=(ok,note)=>{if(!ok)problems.push(title+' '+note)}
 async function shot(state){
  await p.evaluate(async()=>{await document.fonts.ready
   await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
  const dismissed=await id('network-notice').isVisible()
  if(dismissed)await tap('network-notice')
  const m=await p.evaluate(measure)
  report.push({title,state,dismissed,...m})
  check(m.tabs&&m.reachable&&m.readable&&!m.bad.length&&!m.clipped.length,state+' fit')
  await p.screenshot({path:out+'/'+title+'-'+state+'.png'})
  return m
 }
 async function open(){
  await id('tab-Hero').waitFor()
  if(await id('network-notice').isVisible())await tap('network-notice')
  await tap('tab-Hero')
  await p.getByRole('button',{name:tr('Season rewards')}).first().tap()
  await id('tier-40').waitFor({state:'attached'})
  assert.equal(await p.locator('[data-testid^=tier-]').count(),40)
  const body=await p.locator('body').innerText()
  assert(body.includes(c.reset(turnText(end,locale)))&&body.includes(rangeText(start,end,locale)))
  assert.equal(await id('season-pass-on').count(),0)
 }
 async function selected(n,action,info){
  await p.waitForFunction(n=>document.querySelector('[data-testid=tier-'+n+']')?.getAttribute('aria-pressed')==='true',n)
  assert.equal(await id('pin-reward').innerText(),tr(action))
  assert((await p.locator('body').innerText()).includes(info))
  if(!before)assert((await id('season-prize').innerText()).includes(info))
 }
 const xp=async()=>Number(await p.getByRole('progressbar').first().getAttribute('aria-valuenow'))
 try{
  await p.goto(base+'?locale='+locale+(large?'&large=1':''))
  await tap('size-plus');await tap('drop');await id('plotNext').waitFor()
  await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k))?.save.rounds===1,key)
  const guest=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
  await open()
  const first=await xp()
  assert(first>0&&first<=70)
  await selected(4,'Play a round',c.freeXP(240-first))
  const initial=await shot('fresh')
  check(initial.tiers>=(width===390?20:10),'fresh grid '+initial.tiers)
  if(before)await tap('tier-1')
  else{
   const r=await id('tier-1').boundingBox()
   await p.touchscreen.tap(r.x+r.width/2,r.y+r.height/2)
  }
  await selected(1,'Preview in shop',first>=60?c.reached:c.passXP(60-first))
  await shot('preview')
  await tap('season-tab-mastery');await id('mastery-card').waitFor()
  const mastery=await shot('mastery')
  check(Math.abs(initial.tab[1]-mastery.tab[1])<=1,'tab jump')
  await tap('season-tab-seasons');await id('season-page-'+seasonSku(now)).waitFor()
  await shot('archive')
  await tap('season-tab-track');await selected(1,'Preview in shop',first>=60?c.reached:c.passXP(60-first))
  await p.reload();await open();assert.equal(await xp(),first)
  await shot('return')
  if(boundary)for(const count of [2399,2400]){
   await p.evaluate(([k,j])=>localStorage.setItem(k,JSON.stringify(j)),[key,fixture(guest,count)])
   await p.reload();await open();assert.equal(await xp(),count)
   await id('season-pass-offer').waitFor({state:'attached'})
   await selected(count===2399?36:40,'Wear pin',c.owned)
   await shot('entry-'+count)
   await tap('tier-40')
   await selected(40,count===2399?'Play a round':'Wear pin',count===2399?c.freeXP(1):c.owned)
   await shot('tier40-'+count)
   await tap('tier-39');await selected(39,'Preview in shop',c.reached)
   await shot('pass-'+count)
  }
  console.log(title,initial.tiers,'tiers',initial.action,'completed')
 }finally{await p.close()}
}
for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{
  const cases=[[568,234,'sr',true,true],[320,568,'sr',true,true],[390,844,'en',false,false]]
  if(engine===chromium)cases.push([568,234,'bs',true,false],[568,234,'hr',true,false])
  for(const profile of cases){
   try{await run(browser,engine.name(),...profile)}
   catch(e){console.error(profile,e.message.slice(0,300),e.stack.split('\n').find(l=>l.includes('at run')));errors.push(profile.join('-')+' incomplete')}
   await writeFile(out+'/results.json',JSON.stringify({report,problems,errors},null,2))
  }
 }finally{await browser.close()}
}
console.log(report.length,'screens',problems.length,'layout issues',errors.length,'errors',out)
assert.equal(errors.length,0)
assert.equal(report.length,64)
if(!before)assert.deepEqual(problems,[])
