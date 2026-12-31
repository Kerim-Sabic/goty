// Challenge links, end to end: a real sender plays and shares, a fresh browser profile opens the link.
// Loopback only, disposable guest profiles. The clipboard and the share sheet are stand-ins inside
// the page, so nothing is copied, shared or sent outside the test.
//   GAME_URL=http://127.0.0.1:8150/ node tests/challenge-roundtrip.mjs [part ...]
// Parts: daily endless duel midnight steps garbled screen. No part named runs all of them.
// SERVICE=off plays without the local game service (rounds dealt on the device). GAMES="lasso top" narrows the games.
// Every failed check is listed at the end, and the exit code is 1 if there is any.
import assert from 'node:assert/strict'
import {isDeepStrictEqual} from 'node:util'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {dailySeed,seedFor,ids as GAMES} from '../packages/game-core/common.ts'
import {nobody,nobodyPanel} from '../packages/game-core/nobody.ts'
import {lockpick,lockpickLetters} from '../packages/game-core/lockpick.ts'
import {lasso,lassoSolution} from '../packages/game-core/lasso.ts'
import {line,solveLine} from '../packages/game-core/line.ts'
import {top,topTurns,topName} from '../packages/game-core/top.ts'
import {chain} from '../packages/game-core/scale.ts'
import * as nativeClip from '../src/clip.ts'
import * as webClip from '../src/clip.web.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8150/'
assert.match(base,/^http:\/\/(127\.0\.0\.1|localhost):\d{4,5}\/$/)
const offline=process.env.SERVICE==='off'
const parts=process.argv.slice(2),wanted=name=>!parts.length||parts.includes(name)
const only=(process.env.GAMES??GAMES.join(' ')).split(' ')
const out='.cache/challenge-roundtrip/'+new URL(base).port+(offline?'-offline':'')
await mkdir(out,{recursive:true})
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const failed=[],crashes=[],checks={count:0}
const ok=(value,message)=>{checks.count++;if(!value)failed.push(message);return !!value}
const same=(a,b,message)=>ok(isDeepStrictEqual(a,b),message+' · got '+JSON.stringify(a)?.slice(0,260)+' · wanted '+JSON.stringify(b)?.slice(0,260))
const LOCALES=['en','bs','hr','sr']
const LINK_KEYS=['game','mode','locale','difficulty','seed','variant','day']
const today=()=>new Date().toISOString().slice(0,10)
const flat=text=>text.replace(/\s*\n\s*/g,' / ')

/** A browser profile of its own. `locale` chooses the language of a new guest save. Nothing else is preset. */
async function profile(name,{locale,time,width=390,height=844,mobile=true,sharing=true,large=false,calm=false,service=!offline}={}){
 const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,
  locale:{en:'en-US',bs:'bs-BA',hr:'hr-HR',sr:'sr-RS'}[locale??'en'],reducedMotion:'reduce'})
 const p=await context.newPage()
 p.setDefaultTimeout(15000)
 if(time)await p.clock.install({time:new Date(time)})
 const outside=[],dealt=[]
 p.on('pageerror',e=>crashes.push(name+': '+e.message.slice(0,160)))
 p.on('response',async r=>{
  if(!r.url().endsWith('/_play')||r.request().postDataJSON()?.op!=='round.start')return
  const reply=await r.json().catch(()=>null)
  if(reply?.ok)dealt.push(reply.ticket)
 })
 await p.route('**/*',r=>{
  const url=r.request().url()
  if(url.startsWith('data:')||url.startsWith('blob:'))return r.continue()
  if(!url.startsWith(base)){outside.push(url.slice(0,90));return r.abort()}
  return !service&&/\/_(play|rooms)$/.test(new URL(url).pathname)?r.abort():r.continue()
 })
 await p.addInitScript(({locale,sharing,large,calm})=>{
  window.__copies=[];window.__shares=[];window.__commands=[]
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.__copies.push(String(text))},readText:async()=>''}})
  document.execCommand=name=>{window.__commands.push(name);return false}
  Object.defineProperty(navigator,'share',{configurable:true,value:sharing?async data=>{
   window.__shares.push({title:data.title,text:data.text,url:data.url,files:(data.files??[]).length})}:undefined})
  Object.defineProperty(navigator,'canShare',{configurable:true,value:sharing?data=>!data?.files:undefined})
  if(locale&&!localStorage.getItem('witlands.journey.2'))
   localStorage.setItem('witlands.save.1',JSON.stringify({locale,reduced:true,sound:false,large,calm}))
 },{locale,sharing,large,calm})
 const id=k=>p.getByTestId(k).first()
 const tap=k=>mobile?id(k).tap():id(k).click()
 const button=label=>{const b=p.getByRole('button',{name:label,exact:true}).first();return mobile?b.tap():b.click()}
 const stored=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')??'null'))
 const calls=()=>p.evaluate(()=>({copies:window.__copies,shares:window.__shares,commands:window.__commands}))
 const settle=ms=>p.evaluate(ms=>new Promise(done=>{const from=performance.now();(function frame(){performance.now()-from>=ms?done(true):requestAnimationFrame(frame)})()}),ms)
 const shot=async file=>{await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>null))));await p.screenshot({path:out+'/'+file+'.png'})}
 const open=link=>p.goto(link,{waitUntil:'domcontentloaded',timeout:240000})
 const served=()=>p.evaluate(()=>!!document.querySelector('meta[name="witlands-local"]')).then(hosted=>hosted&&service)
 return {name,locale:locale??'en',context,p,id,tap,button,stored,calls,settle,shot,open,served,outside,dealt,mobile,close:()=>context.close()}
}

/** A new player: the first drop, then the map and the arcade. */
async function arrive(s){
 await s.open(base)
 await s.id('drop').waitFor({timeout:240000});await s.settle(600);await s.tap('drop')
 await s.id('map').waitFor();await s.settle(1300)
}
async function arcade(s){
 await s.p.getByRole('button',{name:/^(Play|Igraj|Играј)$/}).last().tap()
 await s.id('arcade').waitFor()
}
/** Tap the launch button and return the round that was dealt: from the service's own reply, or, on the device,
 * from the day and the clock. Endless and duel seeds come from the clock, so it is held still for that one tap. */
async function deal(s,game,mode,variant){
 const before=s.dealt.length,served=await s.served()
 const at=await s.p.evaluate(()=>{const t=Date.now(),real=Date.now;Date.now=()=>t;window.__thaw=()=>{Date.now=real};return t})
 await s.tap('launch')
 await s.p.waitForFunction(()=>!document.querySelector('[data-testid="arcade"]'))
 await s.p.evaluate(()=>window.__thaw())
 if(served){
  for(let i=0;i<40&&s.dealt.length===before;i++)await s.settle(50)
  const t=s.dealt.at(-1)
  assert.ok(s.dealt.length>before&&t.id===game,'the service dealt '+game)
  return {id:t.id,mode:t.mode,locale:t.locale,difficulty:t.difficulty,seed:t.seed,variant:t.variant??(game==='nobody'?variant:undefined),
   day:t.day,snapshot:t.snapshot,key:t.key,served}
 }
 const day=new Date(at).toISOString().slice(0,10)
 return mode==='daily'?{id:game,mode,locale:s.locale,difficulty:'medium',seed:dailySeed(game,day),day,served}
  :{id:game,mode,locale:s.locale,difficulty:mode==='endless'?'easy':'medium',seed:seedFor(at,0,game),variant,served}
}

/** What the round shows before the first move, without clocks and running totals. */
async function opening(s){
 await s.settle(900)
 return s.p.evaluate(()=>{
  const moving=/clock|speed|worth|readout|score|status|progress|tries|hands|seat-|feedback/
  const shown=el=>{for(let n=el;n&&n!==document.body;n=n.parentElement)if(n.dataset?.testid&&moving.test(n.dataset.testid))return false;return true}
  const words=[]
  const walk=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT)
  const notice=['×','Connection interrupted','Veza je prekinuta','Веза је прекинута']
  for(let n=walk.nextNode();n;n=walk.nextNode()){const t=n.textContent.trim();if(t&&!notice.includes(t)&&shown(n.parentElement))words.push(t)}
  const marks=[...document.querySelectorAll('[data-testid]')].filter(shown).map(el=>{
   const b=el.getBoundingClientRect(),c=getComputedStyle(el)
   return [el.dataset.testid,el.getAttribute('aria-label')??'',Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height),c.backgroundColor,c.transform==='none'?'':c.transform].join(' ')
  })
  const drawn=[...document.querySelectorAll('svg path,svg circle,svg rect,svg line')].map(n=>n.outerHTML.slice(0,160))
  return {words,marks,drawn}
 })
}

function ticketOf(link){
 const q=new URL(link).searchParams
 return {id:q.get('game'),mode:q.get('mode')??'endless',locale:q.get('locale')??'en',difficulty:q.get('difficulty')??'easy',seed:Number(q.get('seed'))>>>0,
  variant:q.get('variant')??undefined,day:q.get('day')??undefined}
}

/** Play the round with real touches and keys, using the answers the same seed gives outside the browser.
 * Returns what identifies the round on screen. The answers typed never depend on who plays. */
async function finish(s,t){
 const {p,id,tap}=s
 const facts={}
 if(t.id==='nobody'){
  const round=nobody.generate(t.seed,t.difficulty,t.locale,t.mode)
  facts.questions=[]
  for(let i=0;i<round.ids.length;i++){
   const panel=nobodyPanel(round,i)
   await id('answer').waitFor()
   await p.getByText(panel.question,{exact:true}).first().waitFor()
   facts.questions.push(panel.question)
   await id('answer').fill(panel.picks[0].name)
   await tap('answer-submit');await id('nobody-next').waitFor();await tap('nobody-next')
  }
 }
 if(t.id==='lockpick'){
  const round=lockpick.generate(t.seed,t.difficulty,t.locale,t.mode,t.variant)
  await id('lockpick').waitFor()
  facts.locks=round.locks
  for(const secret of round.secrets){
   for(const k of lockpickLetters(secret,t.locale))await tap('key-'+k)
   await tap('lockpick-try')
   await s.settle(250)
  }
  await id('lockpick-continue').waitFor()
  facts.opened=await id('lockpick-score').innerText()
  await tap('lockpick-continue')
 }
 if(t.id==='lasso'){
  const round=lasso.generate(t.seed,t.difficulty,t.locale,t.mode,t.variant)
  await id('lasso').waitFor()
  facts.words=await p.evaluate(()=>[...document.querySelectorAll('[data-testid^="tile-"]')].map(el=>el.innerText.trim()))
  facts.timed=round.timed
  same(facts.words.map(w=>w.toLocaleLowerCase(t.locale)).sort(),[...round.words].map(w=>w.toLocaleLowerCase(t.locale)).sort(),s.name+': lasso words are the round for this seed')
  for(const pull of lassoSolution(round).pulls){
   for(const n of pull)await tap('tile-'+n)
   await tap('lasso-pull')
   await s.settle(350)
  }
  if(await id('lasso-continue').waitFor({timeout:6000}).then(()=>true,()=>false))await tap('lasso-continue')
 }
 if(t.id==='line'){
  const round=line.generate(t.seed,t.difficulty,t.locale,t.mode,t.variant),path=solveLine(round)
  await id('line').waitFor()
  facts.board=round.cols+'x'+round.rows
  facts.total=await id('line-progress').innerText()
  facts.clock=await p.getByTestId('line-clock').count()
  for(let i=1;i<path.length;i++){
   const d=path[i]-path[i-1]
   await p.keyboard.press(d===1?'ArrowRight':d===-1?'ArrowLeft':d>0?'ArrowDown':'ArrowUp')
  }
 }
 if(t.id==='top'){
  const round=top.generate(t.seed,t.difficulty,t.locale,t.mode),turns=topTurns(round)
  await id('top-question').waitFor()
  facts.question=await id('top-question').innerText()
  facts.names=[await id('top-name-0').innerText(),await id('top-name-1').innerText()]
  same(facts.names,turns[0].pair.map(item=>topName(item,t.locale)),s.name+': top pair is the round for this seed')
  for(const [i,turn] of turns.entries()){
   await tap(turn.winner===0?'top-left':'top-right')
   await id('top-next').waitFor();await tap('top-next')
   if(i<turns.length-1)await p.getByText(topName(turns[i+1].pair[1-turn.winner],t.locale),{exact:true}).first().waitFor()
  }
 }
 if(t.id==='touchdown'){
  await id('globe').waitFor()
  facts.city=await id('touchdown-city').innerText()
  await tap('touchdown-action');await id('steering').waitFor()
  const a=await id('globe').boundingBox()
  await p.touchscreen.tap(a.x+a.width*.52,a.y+a.height*.43)
  await id('distance').waitFor();await tap('touchdown-action')
 }
 if(t.id==='perfect'){
  await id('perfect').waitFor()
  facts.crafts=[]
  for(let step=0;step<3;step++){
   const kind=await p.waitForFunction(()=>['stopwatch-touch','slice-pad','circle-pad','color-target','angle-pad'].find(k=>document.querySelector('[data-testid="'+k+'"]')))
    .then(h=>h.jsonValue())
   facts.crafts.push(kind.split('-')[0])
   if(kind==='stopwatch-touch'){await tap('perfect-cta');await s.settle(700);await tap('perfect-cta')}
   if(kind==='color-target'){await tap('perfect-cta');await id('color-mix').waitFor();await tap('perfect-cta')}
   if(kind==='angle-pad')await tap('perfect-cta')
   if(kind==='slice-pad'||kind==='circle-pad'){
    const a=await id(kind).boundingBox()
    if(kind==='slice-pad'){
     await p.mouse.move(a.x+2,a.y+a.height*.51);await p.mouse.down();await p.mouse.move(a.x+a.width-2,a.y+a.height*.49,{steps:17});await p.mouse.up()
    }else{
     const r=Math.min(a.width,a.height)*.3,cx=a.x+a.width/2,cy=a.y+a.height/2
     await p.mouse.move(cx+r,cy);await p.mouse.down()
     for(let k=1;k<=40;k++)await p.mouse.move(cx+r*Math.cos(k*Math.PI/20),cy+r*Math.sin(k*Math.PI/20))
     await p.mouse.up()
    }
   }
   await id('perfect-craft-score').waitFor();await tap('perfect-cta')
   if(step<2)await p.waitForFunction(()=>!document.querySelector('[data-testid="perfect-craft-score"]'))
  }
 }
 if(t.id==='scale'){
  await id('drop').waitFor()
  await s.settle(450)
  facts.target=(await opening(s)).words.filter(w=>!/^\d/.test(w)).slice(0,6).join(' | ')
  await tap('drop')
 }
 await id('retry').waitFor()
 return facts
}

const status=s=>s.p.waitForFunction(()=>document.querySelector('[data-testid="moment-status"]')?.innerText.trim()).then(h=>h.jsonValue())
/** Results to the share screen, and what the player can hand on from there. */
async function share(s){
 const {id,tap}=s
 const before=await s.calls()
 await tap('share');await id('moment-card').waitFor()
 await s.settle(500)
 const idle=await s.calls()
 same([idle.copies.length-before.copies.length,idle.shares.length-before.shares.length,idle.commands.length],[0,0,0],s.name+': nothing is copied or shared before a tap')
 const card=flat(await id('moment-card').innerText())
 await tap('moment-copy')
 const said=await status(s)
 const after=await s.calls()
 same(after.copies.length-idle.copies.length,1,s.name+': one tap on Copy link writes once')
 const copy=after.copies.at(-1)??''
 const link=copy.split('\n').find(l=>/^https?:\/\//.test(l))
 assert.ok(link,s.name+': the copied text holds a link: '+copy)
 return {card,copy,link,status:said}
}

function checkLink(link,want,who){
 const url=new URL(link),q=url.searchParams
 same(url.origin+url.pathname,base,who+': the link opens this game')
 same([...q.keys()].filter(k=>!LINK_KEYS.includes(k)),[],who+': the link carries nothing but the round')
 same([...q.keys()].length,new Set(q.keys()).size,who+': no field is repeated')
 for(const [k,v] of Object.entries(want))same(q.get(k),v==null?null:String(v),who+': link '+k)
 ok(link.length<200,who+': the link is short ('+link.length+')')
}
const fields=t=>({game:t.id,mode:t.mode,locale:t.locale,difficulty:t.difficulty,seed:t.seed,variant:t.variant??null,day:t.mode==='daily'?t.day:null})

/** The sender finishes and shares. A new profile opens the link, plays the same answers and shares in turn. */
async function relay(label,a,t,{strict=true,service}={}){
 const first=await opening(a)
 const factsA=await finish(a,t)
 const scoreA=(await a.stored()).save.history[0].score
 const sent=await share(a)
 checkLink(sent.link,fields(t),label+' sender')
 if(t.key)ok(!sent.copy.includes(t.key),label+': the one-use round key stays out of the share')
 const b=await profile(label+' receiver',{service})
 await b.open(sent.link)
 const second=await opening(b)
 const factsB=await finish(b,ticketOf(sent.link))
 const savedB=await b.stored(),scoreB=savedB.save.history[0].score
 same(factsB,factsA,label+': the receiver gets the sender’s round')
 if(strict){
  same(second.words,first.words,label+': the receiver opens on the same words')
  same(second.drawn,first.drawn,label+': the receiver opens on the same drawing')
 }
 same(Object.keys(savedB.save.daily??{}),[],label+': a link does not use up the receiver’s daily')
 const back=await share(b)
 same(back.link,sent.link,label+': the receiver passes on the same link')
 return {b,first,second,sent,back,scoreA,scoreB,factsA,
  outside:[...new Set([...a.outside,...b.outside])]}
}
async function attempt(label,run){
 const open=browser.contexts().length
 try{await run()}catch(e){
  failed.push(label+' stopped: '+String(e.message??e).split('\n')[0].slice(0,300))
  // Keep what each player was looking at, and where the script was.
  const file=label.replace(/[^a-z0-9]+/gi,'-')
  for(const [i,c] of browser.contexts().slice(open).entries())for(const page of c.pages())await page.screenshot({path:out+'/stopped-'+file+'-'+i+'.png'}).catch(()=>{})
  report.stopped[label]=String(e.stack??e).split('\n').filter(line=>!line.includes('node_modules')).slice(0,12).join(' | ').slice(0,1500)
 }
 for(const c of browser.contexts().slice(open))await c.close().catch(()=>{})
}

/** Layout and accessibility of the share screen as a person meets it. */
function audit(s){
 return s.p.evaluate(()=>{
  const seen=el=>{if(!el)return false;const b=el.getBoundingClientRect(),c=getComputedStyle(el);return b.width>0&&b.height>0&&c.visibility!=='hidden'&&c.display!=='none'}
  const name=el=>(el.getAttribute('aria-label')||el.innerText||'').trim()
  const tag=el=>el.dataset.testid||name(el).slice(0,24)
  const card=document.querySelector('[data-testid="moment-card"]')
  const buttons=[...document.querySelectorAll('[role=button]')].filter(seen),bad=[]
  for(const b of buttons){
   const r=b.getBoundingClientRect()
   if(!name(b))bad.push('button without a name: '+tag(b))
   if(r.width<43.5||r.height<43.5)bad.push('small target '+tag(b)+' '+Math.round(r.width)+'x'+Math.round(r.height))
   if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)bad.push('off screen: '+tag(b))
  }
  for(let i=0;i<buttons.length;i++)for(let k=i+1;k<buttons.length;k++){
   const a=buttons[i].getBoundingClientRect(),b=buttons[k].getBoundingClientRect()
   if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)bad.push('overlap '+tag(buttons[i])+' / '+tag(buttons[k]))
  }
  if(card){const r=card.getBoundingClientRect();if(r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)bad.push('card off screen')}
  let least=99,cardLeast=99
  for(const el of document.querySelectorAll('[dir]')){
   if(!seen(el)||!el.textContent.trim()||[...el.children].some(c=>c.matches('[dir]')))continue
   const size=parseFloat(getComputedStyle(el).fontSize),inside=card?.contains(el)
   if(inside)cardLeast=Math.min(cardLeast,size);else least=Math.min(least,size)
   if(el.scrollWidth>el.clientWidth+1)bad.push('clipped text: '+el.textContent.trim().slice(0,28))
   if(!inside&&size<14.5)bad.push('small text '+size+': '+el.textContent.trim().slice(0,28))
  }
  if(document.scrollingElement.scrollWidth>innerWidth+1||document.scrollingElement.scrollHeight>innerHeight+1)bad.push('page scrolls')
  return {bad,least,cardLeast,
   headings:[...document.querySelectorAll('[role=heading],h1,h2')].filter(seen).map(e=>e.innerText.trim()),
   live:[...document.querySelectorAll('[aria-live],[role=status]')].map(e=>({id:e.dataset.testid??'',live:e.getAttribute('aria-live'),role:e.getAttribute('role'),text:e.innerText.trim()})),
   card:{role:card?.getAttribute('role')??'',label:card?.getAttribute('aria-label')??''},
   buttons:buttons.map(b=>({id:b.dataset.testid??'',name:name(b),tab:b.tabIndex}))}
 })
}

const report={base,offline,daily:{},endless:{},duel:{},midnight:{},steps:{},garbled:{},screen:{},stopped:{}}

// The hero outfit on the card and in the clip: the same answer on every platform.
for(const role of ['knight','mage','rogue','barbarian']){
 const spec=nativeClip.resolveHeroSprite('first-flight/'+role)
 same([spec.portraitKey,spec.animKey,spec.columns,spec.rows,spec.frames],['first-flight/'+role,'first-flight/'+role+'-cheer',4,3,12],'First Flight '+role+' is worn on the card')
 same(webClip.resolveHeroSprite('first-flight/'+role),spec,'First Flight '+role+' is the same on the web')
}
for(const locale of LOCALES)for(const clip of [nativeClip,webClip]){
 const loose=clip.buildSharePayload({title:'',game:'top',score:70,mode:'daily',href:base+'?game=top&mode=daily&seed=5',world:0,hero:'',locale})
 ok(!/\d{4}-\d{2}-\d{2}/.test(loose.text+loose.title)&&loose.day===undefined,'a daily with no known day is not dated ('+locale+'): '+flat(loose.text))
}

if(wanted('daily'))for(const [n,game] of GAMES.entries()){
 // Every game, today's round, through the arcade. Two games in each language.
 if(only.includes(game))await attempt('daily '+game,async()=>{
  const locale=LOCALES[n%4]
  const a=await profile('daily '+game+' sender',{locale})
  await arrive(a);await arcade(a)
  await a.tap('pick-'+game);await a.tap('mode-daily')
  const t=await deal(a,game,'daily')
  same([t.seed,t.difficulty,t.mode],[dailySeed(game,t.day),'medium','daily'],'daily '+game+': the round dealt is the day’s round')
  const run=await relay('daily '+game,a,t)
  ok(run.sent.card.includes(t.day)&&run.back.card.includes(t.day),'daily '+game+': both cards name the day')
  await a.shot('daily-'+game+'-sender');await run.b.shot('daily-'+game+'-receiver')
  // The neighbouring seed must look different, or comparing what the two players see proves nothing.
  const c=await profile('daily '+game+' control')
  const near=new URL(run.sent.link);near.searchParams.set('seed',String(t.seed+1));near.searchParams.delete('day')
  await c.open(near.href)
  await c.p.waitForFunction(()=>document.querySelectorAll('[data-testid]').length>3)
  const other=await opening(c)
  const telling=!isDeepStrictEqual([other.words,other.drawn,other.marks],[run.first.words,run.first.drawn,run.first.marks])
  report.daily[game]={locale,served:t.served,link:run.sent.link,scoreA:run.scoreA,scoreB:run.scoreB,facts:run.factsA,telling,copy:run.sent.copy,status:run.sent.status,outside:run.outside}
  console.log('daily',game,locale,t.served?'served':'on device','sender',run.scoreA,'receiver',run.scoreB,'opening tells seeds apart',telling)
 })
}

if(wanted('endless')){
 // Endless rounds, with every rule variant a player can reach. The receiver must get the sender's rules, whatever their own settings.
 const cases=[...GAMES.map((game,n)=>({game,locale:LOCALES[(n+1)%4]})),
  {game:'nobody',variant:'day',locale:'en',switched:true},
  {game:'lockpick',variant:'four',locale:'en',switched:true},
  {game:'line',variant:'calm',locale:'bs',calm:true},
  {game:'lasso',variant:'calm',locale:'hr',calm:true},
  {game:'perfect',variant:'calm',locale:'sr',calm:true}]
 for(const c of cases){
  const label='endless '+c.game+(c.variant?' '+c.variant:'')
  if(only.includes(c.game))await attempt(label,async()=>{
   const a=await profile(label+' sender',{locale:c.locale,calm:c.calm})
   await arrive(a);await arcade(a)
   await a.tap('pick-'+c.game);await a.tap('mode-endless')
   if(c.switched)await a.button('Switch variant')
   const t=await deal(a,c.game,'endless',c.variant)
   same(t.variant,c.variant,label+': the round dealt has the chosen rules')
   const run=await relay(label,a,t,{strict:!c.calm})
   ok(!/\d{4}-\d{2}-\d{2}/.test(run.sent.card),label+': the card has no date')
   report.endless[label]={locale:c.locale,served:t.served,link:run.sent.link,scoreA:run.scoreA,scoreB:run.scoreB,facts:run.factsA}
   console.log(label,c.locale,t.served?'served':'on device','sender',run.scoreA,'receiver',run.scoreB)
  })
 }
 // Board sizes are dealt by the service only (rooms), so no arcade sender exists for them: open the link shape a sender would produce.
 if(only.includes('line'))for(const size of ['5x5','6x6','7x7'])await attempt('line '+size,async()=>{
  const link=base+'?game=line&mode=endless&locale=en&difficulty=easy&seed='+(4242+size.charCodeAt(0))+'&variant='+size
  const b=await profile('line '+size)
  await b.open(link)
  const facts=await finish(b,ticketOf(link))
  same(facts.board,size,'line '+size+': the board has the size in the link')
  same((await share(b)).link,link,'line '+size+': the link survives')
  report.endless['line '+size]={link,facts,score:(await b.stored()).save.history[0].score}
  console.log('line',size,JSON.stringify(facts))
 })
}

if(wanted('duel'))for(const [n,game] of GAMES.entries()){
 // "Set a challenge": the round a friend is meant to beat. Without the service this is the arcade's duel.
 if(only.includes(game))await attempt('duel '+game,async()=>{
  const locale=LOCALES[(n+2)%4]
  const a=await profile('duel '+game+' sender',{locale,service:false})
  await arrive(a);await arcade(a)
  await a.tap('pick-'+game);await a.tap('mode-duel')
  const t=await deal(a,game,'duel')
  const run=await relay('duel '+game,a,t,{service:false})
  ok(!/\d{4}-\d{2}-\d{2}/.test(run.sent.card),'duel '+game+': the card has no date')
  report.duel[game]={locale,link:run.sent.link,scoreA:run.scoreA,scoreB:run.scoreB,facts:run.factsA}
  console.log('duel',game,locale,'sender',run.scoreA,'receiver',run.scoreB)
 })
}

if(wanted('midnight'))await attempt('midnight',async()=>{
 // The device's clock decides the day only when rounds are dealt on the device, so these players are off the service.
 const D='2027-03-14',N='2027-03-15',minute=60000
 // Shared before midnight, shared again after it.
 const a=await profile('late sender',{locale:'en',time:D+'T23:55:00Z',service:false})
 await arrive(a);await arcade(a)
 await a.tap('pick-lasso');await a.tap('mode-daily')
 const t=await deal(a,'lasso','daily')
 same(t.day,D,'the late sender is dealt the round of the day')
 await finish(a,t)
 const before=await share(a)
 checkLink(before.link,fields(t),'before midnight')
 ok(before.card.includes(D),'before midnight the card names the day played: '+before.card)
 await a.tap('moment-exit');await a.id('retry').waitFor()
 await a.p.clock.fastForward(8*minute)
 same(await a.p.evaluate(()=>new Date().toISOString().slice(0,10)),N,'the sender’s clock passed midnight')
 const after=await share(a)
 same(after.link,before.link,'after midnight the sender still shares the round played')
 ok(after.card.includes(D)&&!after.card.includes(N)&&after.copy.includes(D)&&!after.copy.includes(N),'after midnight card and text keep the day played: '+after.card)
 await a.shot('midnight-sender-after')
 // Started before midnight, finished after it.
 const s=await profile('straddling sender',{locale:'hr',time:D+'T23:59:20Z',service:false})
 await arrive(s);await arcade(s)
 await s.tap('pick-scale');await s.tap('mode-daily')
 const ts=await deal(s,'scale','daily')
 await s.id('drop').waitFor()
 await s.p.clock.fastForward(2*minute)
 await finish(s,ts)
 const straddle=await share(s)
 checkLink(straddle.link,{...fields(ts),day:D},'straddling midnight')
 ok(straddle.card.includes(D)&&!straddle.card.includes(N),'a round started before midnight stays that day’s round on the card: '+straddle.card)
 same(Object.keys((await s.stored()).save.daily),[D+'/scale'],'and it counts for the day it started')
 // The receiver opens yesterday's link today.
 const b=await profile('next-day receiver',{time:N+'T00:10:00Z',service:false})
 await b.open(before.link)
 await finish(b,ticketOf(before.link))
 same((await b.stored()).save.history[0].score,100,'the next-day receiver plays yesterday’s round')
 const passed=await share(b)
 same(passed.link,before.link,'the next-day receiver passes on the same link')
 ok(passed.card.includes(D)&&!passed.card.includes(N),'the next-day receiver’s card names the round’s day, not today: '+passed.card)
 await b.shot('midnight-receiver')
 same(Object.keys((await b.stored()).save.daily??{}),[],'yesterday’s link leaves today’s daily unplayed')
 // Today's own daily is still there, and it is a different round.
 await b.tap('moment-exit');await b.id('retry').waitFor()
 await b.button('Back')
 await b.id('arcade').waitFor()
 await b.tap('pick-lasso');await b.tap('mode-daily')
 same(await b.id('launch').getAttribute('aria-label'),'Play today’s round','today’s daily is still open to the receiver')
 const mine=await deal(b,'lasso','daily')
 same([mine.day,mine.seed===t.seed],[N,false],'the receiver’s own daily is today’s, a different round')
 await finish(b,mine)
 same(Object.keys((await b.stored()).save.daily),[N+'/lasso'],'and it is credited to today')
 checkLink((await share(b)).link,fields(mine),'the receiver’s own daily')
 // A daily link whose day is missing, or does not belong to its seed, must not be passed off as today's daily.
 for(const [what,edit] of [['without a day',q=>q.delete('day')],['with another day',q=>q.set('day',N)]]){
  const url=new URL(before.link);edit(url.searchParams)
  const c=await profile('receiver of a link '+what,{time:N+'T00:10:00Z',service:false})
  await c.open(url.href)
  await finish(c,ticketOf(before.link))
  same((await c.stored()).save.history[0].score,100,'a daily link '+what+' still opens the same round')
  const loose=await share(c)
  report.midnight[what]={card:loose.card,copy:loose.copy,link:loose.link}
  ok(!loose.card.includes(N)&&!loose.copy.includes(N),'a daily link '+what+' is not labelled as today’s daily: '+loose.card)
  ok(!new URL(loose.link).searchParams.has('day'),'a daily link '+what+' is passed on without a day')
  await c.shot('midnight-'+what.replace(/ /g,'-'))
 }
 report.midnight.link=before.link
 console.log('midnight',before.link)
})

if(wanted('steps')){
 // The opening journey ends on the Moon: the only To Scale step a player can share.
 await attempt('steps chain',async()=>{
  const a=await profile('chain sender',{locale:'en'})
  await arrive(a)
  await a.tap('attack')
  let first
  for(const name of ['TV','fridge','city car','blue whale','sky tower','moon']){
   await a.p.getByText('Size the '+name,{exact:true}).waitFor()
   if(name==='moon')first=await opening(a)
   await a.settle(450);await a.tap('drop')
  }
  await a.id('retry').waitFor()
  const scoreA=(await a.stored()).save.history[0].score
  const sent=await share(a)
  checkLink(sent.link,{game:'scale',mode:'endless',locale:'en',difficulty:'easy',variant:'step-6',day:null},'chain sender')
  const b=await profile('chain receiver')
  await b.open(sent.link)
  await b.p.getByText('Size the moon',{exact:true}).waitFor()
  const second=await opening(b)
  same(second.words,first.words,'the receiver sizes the same Moon from the same starting guess')
  await b.tap('drop');await b.id('retry').waitFor()
  const scoreB=(await b.stored()).save.history[0].score
  same(scoreB,scoreA,'an untouched drop scores the same for both')
  same((await share(b)).link,sent.link,'the receiver passes on the same step')
  report.steps.chain={link:sent.link,scoreA,scoreB}
  console.log('steps chain',sent.link,scoreA,scoreB)
 })
 // The other steps cannot be shared by a player today. Old or hand-made links must still open, end and pass on unchanged.
 for(let step=0;step<=6;step++)await attempt('step '+step,async()=>{
  const locale=LOCALES[step%4],link=base+'?game=scale&mode=endless&locale='+locale+'&difficulty=easy&seed='+(9000+step)+'&variant=step-'+step
  const c=await profile('step '+step),twin=await profile('step '+step+' twin')
  await c.open(link);await twin.open(link)
  await c.id('drop').waitFor();await twin.id('drop').waitFor()
  same((await opening(twin)).words,(await opening(c)).words,'step '+step+' opens the same for two receivers')
  await c.tap('drop');await c.id('retry').waitFor()
  same((await share(c)).link,link,'step '+step+': the link survives')
  report.steps[step]={locale,target:chain[step].name,score:(await c.stored()).save.history[0].score}
 })
 console.log('steps 0-6',JSON.stringify(report.steps).slice(0,300))
}

if(wanted('garbled')){
 const day='2026-12-30'
 const cases=[
  ['unknown game','?game=chess&seed=5','drop'],
  ['game only','?game=lasso','lasso'],
  ['seed is a word','?game=lasso&seed=abc','lasso'],
  ['negative seed','?game=top&seed=-5','top-question'],
  ['huge seed','?game=top&seed=99999999999999999999','top-question'],
  ['fraction seed','?game=line&seed=12.75','line'],
  ['empty seed','?game=lockpick&seed=','lockpick'],
  ['unknown variant, line','?game=line&seed=7&variant=zzz','line'],
  ['unknown variant, perfect','?game=perfect&seed=7&variant=zzz','perfect'],
  ['markup in a variant','?game=lasso&seed=7&variant=%00%3Cscript%3Ealert(1)%3C/script%3E','lasso'],
  ['wrong case variant','?game=lockpick&seed=7&variant=FOUR','lockpick'],
  ['step out of range','?game=scale&seed=7&variant=step-9','drop'],
  ['step with seed 0','?game=scale&seed=0&variant=step-6','drop'],
  ['calm on a game without it','?game=top&seed=7&variant=calm','top-question'],
  ['unknown mode, level, language','?game=touchdown&seed=7&mode=arena&difficulty=insane&locale=de','globe'],
  ['impossible day','?game=nobody&mode=daily&seed=7&day=2026-13-45','answer'],
  ['old valid day','?game=top&mode=daily&locale=sr&difficulty=medium&seed='+dailySeed('top',day)+'&day='+day,'top-question'],
  ['war link','?game=lasso&mode=war&seed=7&difficulty=hard','lasso'],
  ['repeated fields','?game=lasso&game=top&seed=7&seed=8','lasso'],
  ['upper-case key','?GAME=lasso&seed=7','drop'],
  ['only a fragment','#game=lasso&seed=7','drop'],
  ['very long link','?game=lasso&seed=7&x='+'a'.repeat(3000),'lasso'],
  ['trailing text from a chat','?game=lasso&seed=7&mode=endless).','lasso'],
 ]
 for(const [what,query,lands] of cases)await attempt('garbled '+what,async()=>{
  const c=await profile('garbled link ('+what+')'),count=crashes.length
  await c.open(base+query)
  const seen=await c.id(lands).waitFor({timeout:20000}).then(()=>true,()=>false)
  ok(seen,'garbled link ('+what+') lands on a screen with '+lands)
  ok(await c.p.getByRole('button').count()>0&&crashes.length===count,'garbled link ('+what+') leaves a working screen')
  report.garbled[what]={lands,seen}
 })
 console.log('garbled',cases.length,'links tried')
 // A receiver who has never played can always get on: leave mid-round, finish, play again, go home.
 await attempt('first-time receiver',async()=>{
  const r=await profile('first-time receiver')
  await r.open(base+'?game=top&mode=duel&locale=en&difficulty=medium&seed=77')
  await r.id('top-question').waitFor();await r.tap('top-back')
  ok(await r.id('arcade').waitFor().then(()=>true,()=>false),'leaving a challenge mid-round lands in the arcade')
  await r.open(base+'?game=scale&mode=duel&locale=en&difficulty=medium&seed=77')
  await r.id('drop').waitFor();await r.settle(400);await r.tap('drop');await r.id('retry').waitFor()
  report.garbled.heading=flat(await r.id('results').innerText()).split(' / ').slice(0,3).join(' / ')
  await r.shot('receiver-results')
  await r.tap('retry')
  ok(await r.id('drop').waitFor().then(()=>true,()=>false),'"play again" after a challenge starts a new round')
  await r.settle(400);await r.tap('drop');await r.id('retry').waitFor()
  await r.button('Back to map')
  ok(await r.id('map').waitFor().then(()=>true,()=>false),'"back to map" after a challenge shows the map')
  await r.settle(1200);await r.shot('receiver-map')
  ok(await r.p.getByRole('button').count()>2,'and the map can be used')
 })
}

if(wanted('screen')){
 // The share screen as a receiver meets it, from the smallest phone with large text to a desktop with a keyboard.
 const sizes=[[320,568,true,true],[360,640,true,false],[390,844,true,false],[768,1024,true,false],[1366,768,false,false]]
 for(const [n,locale] of LOCALES.entries())for(const [w,h,mobile,large] of sizes){
  const label=locale+' '+w+'x'+h+(large?' large':'')
  await attempt('screen '+label,async()=>{
   const day=today(),link=base+'?game=scale&mode=daily&locale='+locale+'&difficulty=medium&seed='+dailySeed('scale',day)+'&day='+day
   // The player's own language differs from the round's: the controls follow the player, the card follows the round.
   const own=LOCALES[(n+1)%4],mine=webClip.getMomentCopy(own),theirs=webClip.getMomentCopy(locale)
   const s=await profile('share screen '+label,{locale:own,width:w,height:h,mobile,large,sharing:mobile})
   await s.open(link)
   await s.id('drop').waitFor();await s.settle(400);await s.tap('drop');await s.id('retry').waitFor()
   await s.tap('share');await s.id('moment-card').waitFor();await s.settle(700)
   const quiet=await audit(s)
   same(quiet.bad,[],'share screen '+label+': everything fits, is big enough and reads')
   same(quiet.headings,[mine.screenTitle],'share screen '+label+': the title is the one heading, in the player’s language ('+own+')')
   same(quiet.buttons.map(b=>b.name),[mine.back,mine.shareChallenge,mine.makeClip,mine.copyLink],'share screen '+label+': the controls are in the player’s language ('+own+')')
   ok(quiet.live.some(l=>l.id==='moment-status'&&l.live==='polite'),'share screen '+label+': the status line is a live region before anything happens · got '+JSON.stringify(quiet.live))
   ok(quiet.card.role==='img'&&quiet.card.label.includes(day)&&quiet.card.label.includes(theirs.spoilerFree)&&/\d/.test(quiet.card.label),'share screen '+label+': the card reads as one summary, in the round’s language ('+locale+') · got '+JSON.stringify(quiet.card))
   ok(quiet.buttons.every(b=>b.name&&b.tab===0),'share screen '+label+': every control has a name and can be focused')
   await s.tap('moment-copy')
   const said=await status(s),loud=await audit(s)
   same(said,mine.statusCopied,'share screen '+label+': the confirmation is in the player’s language ('+own+')')
   same(loud.bad,[],'share screen '+label+': still fits after copying')
   ok(loud.live.some(l=>l.id==='moment-status'&&l.text===said),'share screen '+label+': the confirmation lands in the live region')
   await s.shot('screen-'+locale+'-'+w+'x'+h)
   const row={own,heading:quiet.headings[0],least:quiet.least,cardLeast:quiet.cardLeast,buttons:quiet.buttons.map(b=>b.name),said,card:quiet.card.label}
   if(!mobile){
    // Keyboard only: reach every control in reading order, and act with Enter.
    await s.p.evaluate(()=>document.activeElement?.blur())
    const order=[]
    for(let i=0;i<8;i++){
     await s.p.keyboard.press('Tab')
     order.push(await s.p.evaluate(()=>{const el=document.activeElement,c=getComputedStyle(el);return (el.dataset?.testid??el.tagName)+(c.outlineStyle!=='none'&&parseFloat(c.outlineWidth)>0||c.boxShadow!=='none'?'':' (no focus ring)')}))
    }
    const reached=order.filter((k,i)=>order.indexOf(k)===i&&k.startsWith('moment-'))
    same(reached,['moment-exit','moment-share','moment-clip','moment-copy'],'share screen '+label+': Tab walks the controls in reading order with a visible focus ring')
    const copies=(await s.calls()).copies.length
    await s.p.getByTestId('moment-copy').focus();await s.p.keyboard.press('Enter');await s.settle(300)
    same((await s.calls()).copies.length,copies+1,'share screen '+label+': Enter on Copy link copies')
    await s.p.getByTestId('moment-exit').focus();await s.p.keyboard.press('Enter')
    ok(await s.id('retry').waitFor().then(()=>true,()=>false),'share screen '+label+': Enter on Back returns to the result')
    row.order=order
   }
   report.screen[label]=row
  })
 }
 console.log('screen',Object.keys(report.screen).length,'of',LOCALES.length*sizes.length,'audited')
 // What each button hands over. Copy link is a link and nothing else, so it can be pasted into an address bar.
 await attempt('hand-over',async()=>{
  const day=today(),link=base+'?game=top&mode=daily&locale=en&difficulty=medium&seed='+dailySeed('top',day)+'&day='+day
  for(const sharing of [true,false]){
   const s=await profile('hand-over '+(sharing?'with':'without')+' a share sheet',{sharing})
   await s.open(link)
   await finish(s,ticketOf(link))
   await s.tap('share');await s.id('moment-card').waitFor();await s.settle(400)
   await s.tap('moment-copy');await status(s)
   const copied=(await s.calls()).copies.at(-1)
   same(copied,link,'Copy link copies the link alone ('+(sharing?'phone':'desktop')+')')
   await s.tap('moment-share');await s.settle(500)
   const calls=await s.calls()
   if(sharing){
    const sheet=calls.shares.at(-1)
    same([calls.shares.length,sheet?.url,sheet?.text.includes('http')],[1,link,false],'Share challenge opens the share sheet once, with the link given once')
    ok(sheet?.text.includes('100/100')&&sheet.text.includes(day),'and the message carries the score and the day: '+flat(sheet?.text??''))
    report.screen.sheet=sheet
   }else{
    const message=calls.copies.at(-1)
    ok(message.endsWith('\n'+link)&&message.includes('100/100')&&message.split(link).length===2,'without a share sheet, Share challenge copies the message with the link once: '+flat(message))
    report.screen.message=message
   }
   if(sharing){
    // Two quick taps: a browser refuses a second share while the sheet is open. Nothing may land on the clipboard instead.
    await s.p.evaluate(()=>{
     let open=false
     Object.defineProperty(navigator,'share',{configurable:true,value:async data=>{
      if(open)throw new DOMException('An earlier share has not yet completed.','InvalidStateError')
      open=true;window.__shares.push({title:data.title,text:data.text,url:data.url,files:(data.files??[]).length})
      await new Promise(done=>setTimeout(done,900));open=false}})
    })
    const quiet=await s.calls(),box=await s.id('moment-share').boundingBox()
    await s.p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);await s.p.touchscreen.tap(box.x+box.width/2,box.y+box.height/2)
    await s.settle(1500)
    const twice=await s.calls()
    same([twice.shares.length-quiet.shares.length,twice.copies.length-quiet.copies.length],[1,0],'a double tap on Share challenge shares once and leaves the clipboard alone')
   }else{
    // Recording a clip: the progress is a named progress bar with a value, and Cancel stops it.
    await s.tap('moment-clip')
    const bar=await s.id('moment-progress').waitFor({timeout:8000}).then(()=>s.p.evaluate(()=>{
     const el=document.querySelector('[data-testid="moment-progress"]')
     return {role:el.getAttribute('role'),name:el.getAttribute('aria-label'),now:el.getAttribute('aria-valuenow'),min:el.getAttribute('aria-valuemin'),max:el.getAttribute('aria-valuemax')}}),()=>null)
    report.screen.progress=bar
    ok(bar&&bar.role==='progressbar'&&bar.name&&bar.min==='0'&&bar.max==='100'&&/^\d+$/.test(bar.now??''),'the clip progress is a named progress bar with a value · got '+JSON.stringify(bar))
    if(bar){
     const en=webClip.getMomentCopy('en')
     await s.tap('moment-cancel')
     const said=await status(s).catch(()=>'')
     same([said,await s.id('moment-progress').count()],[en.statusCancelled,0],'Cancel stops the recording and says so')
     report.screen.cancelled=said
     if(said===en.statusCancelled){
      // The screen is usable again: a second clip records to the end.
      await s.tap('moment-clip')
      const saved=await s.p.waitForFunction(old=>{const t=document.querySelector('[data-testid="moment-status"]')?.innerText.trim();return t&&t!==old&&t},said,{timeout:25000}).then(h=>h.jsonValue(),()=>'')
      ok([en.statusDownloaded('mp4'),en.statusDownloaded('webm'),en.statusFallbackCard].includes(saved),'after Cancel a clip can still be recorded to the end · got '+JSON.stringify(saved))
      report.screen.saved=saved
     }
    }
   }
   for(const secret of topTurns(top.generate(dailySeed('top',day),'medium','en','daily')).flatMap(turn=>turn.pair.map(item=>topName(item,'en'))))
    ok(!JSON.stringify(calls).includes(secret),'nothing handed over names an answer ('+secret+')')
  }
 })
}

await writeFile(out+'/report-'+(parts.join('-')||'all')+'.json',JSON.stringify({...report,checks:checks.count,failed,crashes},null,1))
await browser.close()
console.log('\n'+checks.count+' checks, '+failed.length+' failed, '+crashes.length+' page errors')
for(const line of [...failed,...crashes.map(c=>'page error · '+c)])console.log(' ✗ '+line)
process.exitCode=failed.length||crashes.length?1:0
