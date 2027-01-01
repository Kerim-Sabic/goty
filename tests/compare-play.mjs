// Stamped and ordinary Top That, isolated local guests. No save, clock or move injection.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {catalog} from '../content/top/compare-v1/catalog.ts'
import {compareCards,compareEdition,compareInsight,compareName,compareSource,compareTurns,compareValue} from '../packages/game-core/compareEdition.ts'
import {freshEdition,playableEdition} from '../packages/game-core/currentPlay.ts'
import {topMark} from '../packages/game-core/top.ts'

const profiles=[['en',390,844],['sr',320,568],['bs',568,250],['hr',640,320]]
const args=process.argv.slice(2),sanity=args.includes('--sanity')
const options=args.filter(a=>a!=='--sanity')
const port=/^\d+$/.test(options[0])?options.shift():undefined
const [engine='both',language]=options
assert(options.length<=2&&['both','chromium','webkit'].includes(engine)&&
  (!language||profiles.some(([l])=>l===language)),'[port] [both|chromium|webkit] [en|bs|hr|sr] [--sanity]')
const base=process.env.GAME_URL||'http://127.0.0.1:'+(port??8742)+'/'
assert(/^http:\/\/127\.0\.0\.1:\d{4,5}\/?$/.test(base),'Expected numeric loopback root with port')
const host=new URL(base)
assert(!port||host.port===port,'GAME_URL and port must agree')
const key='witlands.journey.2',sides=['top-left','top-right']
const clean=s=>s.replace(/[\s·\u00ad]/gu,'')
const link=locale=>host.href+'?game=top&mode=endless&difficulty=medium&seed=137&locale='+locale+'&edition=compare-1'
const names=(pair,locale)=>pair.map(f=>compareName(f,locale))
const copy={
 en:['Gap','Missed','Closer pair','New topic','See result'],
 bs:['Razlika','Promašaj','Drugi par','Nova tema','Rezultat'],
 hr:['Razlika','Promašaj','Drugi par','Nova tema','Rezultat'],
 sr:['Разлика','Промашај','Други пар','Нова тема','Резултат'],
}

// The ordinary deal's seed is unknown until settlement. Use only the public
// prompt and labels to pick a loser. Replay from the saved seed afterwards.
function identify(locale,question,scope,labels){
 const matches=Object.entries(catalog).filter(([,p])=>
   clean(p.question[locale])===clean(question)&&clean(p.scope[locale])===clean(scope))
 assert.equal(matches.length,1,question+' / '+scope)
 const [[topic,panel]]=matches
 const pair=labels.map(label=>{
   const found=panel.facts.filter(f=>clean(compareName(f,locale))===clean(label))
   assert.equal(found.length,1,topic+' / '+label)
   return found[0]
 })
 const diff=pair[0].value-pair[1].value
 assert.notEqual(diff,0)
 return {topic,panel,pair,winner:Number(panel.unit==='year'?diff>0:diff<0),gap:Math.abs(diff),carry:null}
}

function verify(round,picks,ms,score){
 const input={round,moves:{picks},elapsedMs:ms}
 assert(compareEdition.validate(input),'Illegal move prefix or elapsed time')
 assert.equal(compareEdition.score(input),score)
 return compareCards(round,input.moves)
}

function checkFixture(locale){
 const query=Object.fromEntries(new URL(link(locale)).searchParams)
 const round=compareEdition.generate(Number(query.seed),query.difficulty,query.locale,query.mode)
 assert.deepEqual([query.game,query.edition,round.seed,round.difficulty,round.locale,round.mode],
   ['top','compare-1',137,'medium',locale,'endless'])
 assert.equal(freshEdition(query.game),query.edition)
 assert(playableEdition({...query,id:query.game,seed:round.seed}))
 assert.deepEqual(round.groups,['tech','rio','water','residents','tower'])
 const turns=compareTurns(round),picks=turns.map(t=>t.winner)
 assert.equal(picks.join(''),'0111000111')
 assert.deepEqual(round.sequence.slice(0,3),['game-NB','game-XO','game-AT'])
 for(const [i,t] of turns.entries()){
   const observed=identify(locale,t.panel.question[locale],t.panel.scope[locale],names(t.pair,locale))
   assert.equal(observed.winner,t.winner)
   assert.equal(t.carry,i%2?turns[i-1].winner:null)
   if(i%2){
     assert.equal(t.pair[t.carry].qid,turns[i-1].pair[t.carry].qid)
     assert(t.gap<turns[i-1].gap)
   }
 }
 assert.equal(verify(round,picks,2000,100).length,15)
 assert.equal(verify(round,[0,0],400,10).length,3)
 assert.equal(verify(round,[1],200,0).length,2)
 return turns
}

// One layout read per state. Check the real clip chain, even in the split
// layout where a perfectly on-screen label can be cut off by its own pane.
function snapshot(){
 const boxes={}
 for(const el of document.querySelectorAll('[data-testid^="top-"],[data-testid="result-score"],[data-testid="result-atlas"]')){
   const id=el.dataset.testid
   if(id==='top-beam')continue
   const b=el.getBoundingClientRect(),{width:w,height:h,left:x,top:y}=b
   let left=0,right=innerWidth,top=0,bottom=innerHeight
   for(let a=el.parentElement;a;a=a.parentElement){
     const r=a.getBoundingClientRect(),s=getComputedStyle(a)
     if(s.overflowX!=='visible'){left=Math.max(left,r.left);right=Math.min(right,r.right)}
     if(s.overflowY!=='visible'){top=Math.max(top,r.top);bottom=Math.min(bottom,r.bottom)}
   }
   boxes[id]={text:el.textContent,x,y,w,h,clip:Math.max(0,left-x,top-y,b.right-right,b.bottom-bottom),
     overflow:Math.max(0,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight),
     hit:el.contains(document.elementFromPoint(x+w/2,y+h/2)),
     label:el.closest('[aria-label]')?.getAttribute('aria-label'),
     track:id.startsWith('top-bar-')?el.parentElement.getBoundingClientRect().width:undefined}
 }
 return {width:innerWidth,height:innerHeight,boxes}
}

function fit(boxes,id,touch=false){
 const b=boxes[id],msg=id+' '+JSON.stringify(b)
 assert(b&&b.w>0&&b.h>0&&b.clip<=1,msg)
 if(touch)assert(b.w>=44&&b.h>=44&&b.hit,msg)
 else assert(b.overflow<=2,msg)
 return b
}
function checkBoard(boxes,t,prior,locale,index,pick){
 const open=pick===undefined,hit=pick===t.winner
 const read=id=>clean(fit(boxes,'top-'+id).text)
 const value=f=>compareValue(t.panel,f.value,locale)
 assert.equal(read('question'),clean(t.panel.question[locale]))
 assert.equal(read('scope'),clean(t.panel.scope[locale]))
 assert.equal(read('score'),String((index+Number(hit))*10))
 for(const [s,f] of t.pair.entries()){
   const name=compareName(f,locale),known=!open||t.carry===s
   assert.equal(read('name-'+s),clean(name))
   if(known)assert.equal(read('value-'+s),clean(value(f)))
   else assert(!boxes['top-value-'+s],'Unrevealed value on side '+s)
   if(open){
     const button=fit(boxes,sides[s],true)
     assert.equal(button.label,name+(known?' · '+value(f):''))
   }else assert(!boxes[sides[s]],'Choice still active')
 }
 if(open){
   for(const k of ['next','feedback','insight','gap','ruler','bar-0','bar-1','date-0','date-1','date-2'])
     assert(!boxes['top-'+k],'Premature '+k)
   fit(boxes,'top-info',true)
   return
 }
 const [gapLabel,miss,closer,change,result]=copy[locale]
 const next=fit(boxes,'top-next',true)
 const action=(!hit||index===9)?result:t.carry===null?closer:change
 assert.equal(next.text,action)
 assert.equal(next.label,action)
 const feedback=read('feedback')
 if(hit)assert(feedback.endsWith('+10'),feedback)
 else assert.equal(feedback,miss)
 const gap=clean(compareValue(t.panel,t.gap,locale,true))
 assert.equal(read('gap'),clean(gapLabel)+gap)
 const spoken=clean(boxes['top-feedback'].label??'')
 assert(spoken.includes(clean(compareName(t.pair[t.winner],locale)))&&spoken.includes(gap),spoken)
 if(t.panel.unit==='year'){
   const events=[...t.pair]
   if(t.carry!==null)events.push(prior.pair[1-t.carry])
   events.sort((a,b)=>a.value-b.value)
   assert(!boxes['top-ruler'])
   fit(boxes,'top-insight')
   assert.equal(Object.keys(boxes).filter(k=>k.startsWith('top-date-')).length,events.length)
   for(const [j,f] of events.entries()){
     assert.equal(read('date-'+j),clean(topMark(f,locale)+f.value))
     assert(spoken.includes(clean(compareName(f,locale)+f.value)),spoken)
     if(j)assert(boxes['top-date-'+j].x>boxes['top-date-'+(j-1)].x)
   }
 }else{
   const lesson=compareInsight(t,locale)
   assert.equal(read('insight'),clean(lesson.text))
   assert(spoken.includes(clean(lesson.text)),spoken)
   assert(!boxes['top-date-0'])
   fit(boxes,'top-ruler')
   const peak=t.panel.unit==='g'?100:t.pair[t.winner].value
   for(const [s,f] of t.pair.entries()){
     const bar=fit(boxes,'top-bar-'+s)
     assert(bar.track>0&&Math.abs(bar.w-bar.track*f.value/peak)<=1,'Incorrect ruler '+s)
   }
 }
}

// Do not let an asset redirect escape the guest origin. Release fetched
// responses promptly so short repeated plays do not retain the asset bank.
async function isolate(ctx,report){
 await ctx.routeWebSocket('**/*',ws=>{report.errors.push('Unexpected socket');ws.close()})
 await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url())
   if(u.protocol==='data:'||u.protocol==='blob:'&&u.origin===host.origin)return route.continue()
   if(u.origin!==host.origin||req.method()!=='GET'||/^\/_play(?:\/|$)/.test(u.pathname)){
     report.errors.push('Blocked '+req.method()+' '+u.pathname)
     return route.abort()
   }
   let response
   try{
     response=await route.fetch({maxRedirects:0})
     if(response.status()>=300&&response.status()<400){
       report.errors.push('Blocked redirect '+u.pathname)
       return await route.abort()
     }
     if(!req.isNavigationRequest())return await route.fulfill({response})
     const body=(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')
     return await route.fulfill({response,body})
   }catch(e){
     if(ctx.pages().length)report.errors.push('Guest request failed '+u.pathname+' '+e.message.slice(0,100))
     await route.abort().catch(()=>{})
   }finally{await response?.dispose()}
 })
}

async function journey(browser,[locale,width,height],entry,root){
 const tag=[browser.browserType().name(),locale,entry].join('-')
 const report={tag,viewport:{width,height},frames:[],results:[],errors:[]}
 const ctx=await browser.newContext({locale,viewport:{width,height},isMobile:true,hasTouch:true,
   reducedMotion:locale==='en'?'no-preference':'reduce',serviceWorkers:'block'})
 const page=await ctx.newPage(),id=k=>page.getByTestId(k),tap=k=>id(k).tap()
 page.setDefaultTimeout(12000)
 page.on('pageerror',e=>report.errors.push(e.message))
 const prefix=root+'/'+tag
 const shot=name=>page.screenshot({path:prefix+'-'+name+'.png',timeout:5000})
 const settle=()=>page.evaluate(async()=>{
   await document.fonts.ready
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))
 })
 const capture=async phase=>{
   await settle()
   const frame=await page.evaluate(snapshot)
   report.frames.push({phase,...frame})
   const viewport=page.viewportSize()
   assert.deepEqual([frame.width,frame.height],[viewport.width,viewport.height],phase)
   return frame.boxes
 }
 const state=()=>page.evaluate(key=>{
   const save=JSON.parse(localStorage.getItem(key))?.save
   return {rounds:save?.rounds??0,history:save?.history.filter(h=>h.game==='top')??[],
     cards:save?.atlas.filter(c=>c.id.startsWith('top-'))??[],count:save?.atlas.length??0}
 },key)

 async function play(phase,turns,length,miss){
   const picks=[],observed=[]
   await id('top-left').waitFor()
   const before=await state()
   for(let i=0;i<length;i++){
     const step=phase+'-'+(i+1)
     await id('top-left').waitFor()
     const choice=await capture(step+'-choice')
     const t=turns?.[i]??identify(locale,choice['top-question'].text,choice['top-scope'].text,
       [0,1].map(s=>choice['top-name-'+s].text))
     checkBoard(choice,t,turns?.[i-1],locale,i)
     if(t.carry!==null){
       const bound=compareValue(t.panel,turns[i-1].gap,locale,true).replace('≈','')
       const clue=page.getByText(copy[locale][0]+' < '+bound,{exact:true})
       assert(await clue.isVisible(),'Missing previous-gap clue on '+step)
     }
     observed.push(t.pair.map(f=>f.qid))
     if(phase==='win'&&i<3)await shot(step+'-choice')
     if(phase==='win'&&i===0){
       await tap('top-info')
       await id('top-source').scrollIntoViewIfNeeded()
       assert.equal(clean(await id('top-source').innerText()),clean(compareSource(t.panel)))
       await shot('source')
       await tap('top-close')
       await id('top-source').waitFor({state:'detached'})
       checkBoard(await capture('after-source'),t,undefined,locale,i)
     }
     const pick=miss&&i===length-1?1-t.winner:t.winner
     picks.push(pick)
     await tap(sides[pick])
     await id('top-next').waitFor()
     const sample=phase!=='win'||[0,1,4,9].includes(i)
     if(sample){
       const target=(t.winner?1:-1)*compareInsight(t,locale).tilt
       await page.waitForFunction(target=>{
         const beam=document.querySelector('[data-testid="top-beam"]')
         if(!beam)return false
         const m=new DOMMatrix(getComputedStyle(beam).transform)
         return Math.abs(Math.atan2(m.b,m.a)*180/Math.PI-target)<.25
       },target)
     }
     const reveal=await capture(step+'-reveal')
     checkBoard(reveal,t,turns?.[i-1],locale,i,pick)
     if(sample)await shot(step+'-reveal')
     await tap('top-next')
   }
   await id('results').waitFor()
   await id('result-score').waitFor()
   await page.waitForFunction(({key,n})=>JSON.parse(localStorage.getItem(key))?.save.rounds>n,{key,n:before.rounds})
   const after=await state(),h=after.history[0]
   const score=miss?10*(length-1):100
   assert.equal(after.rounds,before.rounds+1)
   assert.deepEqual(after.history.slice(1),before.history)
   assert.deepEqual([h.game,h.edition,h.mode,h.locale,h.difficulty,h.score],
     ['top','compare-1',turns?'duel':'endless',locale,turns?'medium':'easy',score])
   if(turns)assert.equal(h.seed,137)
   const round=compareEdition.generate(h.seed,h.difficulty,locale,'endless')
   assert.deepEqual(compareTurns(round).slice(0,length).map(t=>t.pair.map(f=>f.qid)),observed)
   const cards=verify(round,picks,h.ms,score)
   const expected=[...new Map([...before.cards,...cards].map(c=>[c.id,c])).values()]
   assert.deepEqual(after.cards,expected)
   const added=expected.length-before.cards.length
   assert.equal(added,{win:15,replay:0,menu:2}[phase])
   assert.equal(after.count,before.count+added)
   const result=await capture(phase+'-result')
   assert.equal(fit(result,'result-score').text,String(score))
   assert.equal(!!result['result-atlas'],added>0)
   report.results.push({phase,seed:h.seed,mode:h.mode,edition:h.edition,ms:h.ms,score,picks,observed,added})
   await shot(phase+'-result')
   if(added){
     const button=fit(result,'result-atlas',true)
     assert(clean(button.text).endsWith('+'+added))
     await tap('result-atlas')
     await id('atlas-list').waitFor()
     // Recall the first losing fact, not just the latest award.
     const loser=cards[1-compareTurns(round)[0].winner]
     const index=before.count+cards.indexOf(loser)
     await page.getByRole('textbox').fill(loser.name)
     await id('atlas-clear').waitFor()
     const card=id('discovery-'+index)
     await card.scrollIntoViewIfNeeded()
     const text=clean(await card.innerText())
     assert(text.includes(clean(loser.name))&&text.includes(clean(loser.description)),text)
     report.results.at(-1).recalled=loser.id
     await shot(phase+'-recall')
     assert.deepEqual(await state(),after)
   }
   return after
 }

 try{
   await isolate(ctx,report)
   if(entry==='link'){
     const turns=checkFixture(locale)
     await page.goto(link(locale))
     const won=await play('win',turns,10,false)
     // Same guest, same link, other orientation. Keep the award ledger intact.
     await page.setViewportSize(width>height?{width:320,height:568}:{width:568,height:250})
     await page.goto(link(locale))
     await id('top-left').waitFor()
     assert.deepEqual(await state(),won)
     await play('replay',turns,2,true)
   }else{
     await page.goto(host.href+'?locale='+locale)
     await tap('size-plus')
     await tap('drop')
     await id('plotNext').waitFor()
     await page.reload()
     for(const k of ['tab-Play','pick-top','mode-endless','launch'])await tap(k)
     await play('menu',null,1,true)
   }
   assert.deepEqual(report.errors,[])
   console.log(tag,report.results.map(r=>r.phase+' '+r.score+' (+'+r.added+' cards)').join(', '))
 }catch(e){
   report.failure=e.message
   await shot('failure').catch(()=>{})
   console.error(tag,report.frames.at(-1)?.phase,report.errors.slice(-2),e.message.slice(0,500))
   process.exitCode=1
 }finally{
   await ctx.close()
   await writeFile(prefix+'.json',JSON.stringify(report,null,2),{flag:'wx'})
 }
}

if(sanity){
 for(const [locale] of profiles){
   checkFixture(locale)
   // The first ordinary pair can come from any panel. Each localized
   // prompt and each localized label within it must resolve unambiguously.
   const panels=Object.values(catalog)
   const prompts=panels.map(p=>clean(p.question[locale])+'|'+clean(p.scope[locale]))
   assert.equal(new Set(prompts).size,panels.length)
   for(const p of panels)assert.equal(new Set(names(p.facts,locale).map(clean)).size,p.facts.length)
 }
 console.log('Node only · seed 137 · four locales · '+Object.keys(catalog).length+' panels · 100/10/0 points · 15/3/2 cards on fresh rounds')
}else{
 const {chromium,webkit}=await import('playwright')
 const parent='.cache/quality/compare-play',root=parent+'/'+host.port+'-'+Date.now()
 await mkdir(parent,{recursive:true})
 await mkdir(root)
 console.log(root)
 for(const b of [chromium,webkit]){
   if(engine!=='both'&&engine!==b.name())continue
   const browser=await b.launch()
   try{
     for(const profile of profiles){
       if(language&&language!==profile[0])continue
       for(const entry of ['link','play'])await journey(browser,profile,entry,root)
     }
   }finally{await browser.close()}
 }
}
