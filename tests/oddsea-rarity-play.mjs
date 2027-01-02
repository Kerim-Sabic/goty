// Oddsea five finds in real browser play: Common, Uncommon, Rare, Epic and Legendary must each
// reveal their own named rank and creature, with one accepted answer per prompt.
//   node --no-warnings tests/oddsea-rarity-play.mjs PORT [chromium|webkit|both] [OUTPUT_PATH] [journey]
//   node --no-warnings tests/oddsea-rarity-play.mjs model        (answer plans only, no browser)
// Loopback guest seed links only (?solo=1 ... seed=96). Requests are observed, never rewritten.
// Every expected rank comes from the shared oddity(score,picks) helper, so a changed cutoff
// changes the plan instead of breaking it. Screenshots are small JPEGs in OUTPUT_PATH
// (default .cache/quality/oddsea-rarity/PORT, overwritten on each run).
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import easy from '../content/nobody/discovery/sparks.json' with {type:'json'}
import plus from '../content/nobody/discovery/sparks-plus.json' with {type:'json'}
import {dealDiscovery,discoveryPanel,discoveryMatch,discoveryResult} from '../packages/game-core/rare.ts'
import {sessionOffer} from '../packages/game-core/answerSession.ts'
import {DIVE,FIELD_LOCAL} from '../packages/game-core/fieldVariant.ts'
import {points} from '../packages/game-core/common.ts'
import {ODDITIES,oddity} from '../packages/game-core/oddity.ts'

export const SEED=96
export const POOR='zzexampleword'
const LOCALES=['en','bs','hr','sr']
const TIERS=ODDITIES.map(o=>o.id)
const squash=s=>s.toLowerCase().replace(/[\s\u00ad]+/gu,'')
const clean=s=>s.replace(/\s+/gu,' ').trim()
// A rank name as a whole word: "Uncommon" is not "Common", "Neobičan" is not "Običan".
const word=name=>new RegExp('(?<![\\p{L}\\p{N}])'+name+'(?![\\p{L}\\p{N}])','iu')
const named=(text,locale)=>ODDITIES.filter(o=>word(o.name[locale]).test(text)).map(o=>o.id)

// prefer: typed words per prompt, first match wins. wish: rank per prompt, null = pass.
// long: take the longest list name of the rank, to press on the layout.
export const JOURNEYS=[
 {name:'dive',locale:'en',w:390,h:844,variant:DIVE,motion:'no-preference',shots:'all',drawer:[0,3],
  prefer:[['plate'],['barium','iodine'],['oryx'],['gabon','palau'],['anise']]},
 {name:'short',locale:'sr',w:568,h:285,large:true,variant:DIVE,motion:'reduce',shots:['legendary'],drawer:[0],long:true,
  wish:['legendary','epic','rare','uncommon','common']},
 {name:'pass',locale:'bs',w:320,h:568,variant:DIVE,motion:'reduce',drawer:[2],
  wish:[null,'legendary','common','epic','uncommon']},
 {name:'dip',locale:'en',w:1280,h:800,touch:false,variant:FIELD_LOCAL,motion:'no-preference',drawer:[0],
  prefer:[['sahan']],wish:['legendary']},
 {name:'dip-wide',locale:'hr',w:667,h:375,variant:FIELD_LOCAL,motion:'reduce',long:true,wish:['uncommon']},
]

const deal=v=>dealDiscovery({seed:SEED,difficulty:'easy',locale:v.locale,mode:'endless',variant:v.variant})
const rank=(round,i,score)=>score>0?oddity(score,discoveryPanel(round,i).picks):null
// List names the game takes outright for prompt i: no spelling offer, no choice, same entry back.
function accepted(round,i){
 const id=round.ids[i]
 return discoveryPanel(round,i).picks.map(p=>({text:p.name,name:p.name,qid:p.qid,score:100-p.hands}))
  .filter(p=>sessionOffer(round,i,p.text).kind==='accept'&&discoveryMatch(id,p.text,round.locale,round.variant)?.qid===p.qid&&
   discoveryResult(round,i,p.text)?.pick?.qid===p.qid&&discoveryResult(round,i,p.text).score===p.score)
  .map(p=>({...p,tier:rank(round,i,p.score)}))
}
function typed(round,i,text){
 const r=sessionOffer(round,i,text).kind==='accept'?discoveryResult(round,i,text):null
 return r?.pick?{text,name:r.pick.name,qid:r.pick.qid,score:r.score,tier:rank(round,i,r.score)}:null
}
function* arrangements(items,n,used=[]){
 if(used.length===n){yield used;return}
 for(const x of items)if(!used.includes(x))yield* arrangements(items,n,[...used,x])
}
// One answer per prompt, every answered prompt a different rank. Keeps as many preferred
// words and wished ranks as the current cutoffs allow.
export function plan(round,{prefer=[],wish=[],long=false}={}){
 const n=round.ids.length
 const pools=round.ids.map((_,i)=>accepted(round,i))
 const words=round.ids.map((_,i)=>(prefer[i]??[]).map(t=>typed(round,i,t)).filter(x=>x?.tier))
 let best
 for(const order of arrangements(TIERS,n)){
  let ok=true,value=0
  for(let i=0;i<n&&ok;i++){
   if(wish[i]===null)continue
   const word=words[i].some(x=>x.tier.id===order[i])
   if(!word&&!pools[i].some(x=>x.tier?.id===order[i]))ok=false
   else value+=(word?10:0)+(wish[i]===order[i]?1:0)
  }
  if(ok&&(!best||value>best.value))best={order,value}
 }
 assert(best,'seed '+SEED+' '+round.locale+' cannot give each answered prompt its own rank')
 return round.ids.map((id,i)=>{
  const question=discoveryPanel(round,i).question
  if(wish[i]===null)return {index:i,id,question,pass:true,text:null,name:null,score:0,tier:null,result:discoveryResult(round,i,null)}
  const pool=pools[i].filter(x=>x.tier?.id===best.order[i])
  const pick=words[i].find(x=>x.tier.id===best.order[i])??(long?[...pool].sort((a,b)=>b.name.length-a.name.length)[0]:pool[0])
  return {index:i,id,question,pass:false,...pick,result:discoveryResult(round,i,pick.text)}
 })
}

// What must hold before any browser opens. Returns the printed lines.
export function model(){
 const lines=[]
 assert.deepEqual(TIERS,['common','uncommon','rare','epic','legendary'])
 assert.deepEqual(ODDITIES.map(o=>o.rank),[1,2,3,4,5])
 for(const locale of LOCALES){
  const names=ODDITIES.map(o=>o.name[locale])
  assert.equal(new Set(names).size,5,locale+' rank names repeat')
  for(const n of names){
   assert.match(n,/^\p{Lu}\p{Ll}+$/u,locale+' '+n+' is not title case')
   assert.match(n,locale==='sr'?/^\p{Script=Cyrillic}+$/u:/^\p{Script=Latin}+$/u,locale+' '+n+' script')
  }
 }
 assert.equal(oddity(0),null,'a pass has no rank')
 for(const v of JOURNEYS){
  const round=deal(v),steps=plan(round,v)
  assert.equal(round.ids.length,v.variant===DIVE?5:1)
  assert.equal(sessionOffer(round,0,POOR).kind,'reject','the poor word is refused')
  round.ids.forEach((id,i)=>{
   const picks=discoveryPanel(round,i).picks,sorted=[...picks].sort((a,b)=>a.hands-b.hands)
   // Rarer never ranks lower, inside one prompt.
   for(let j=1;j<sorted.length;j++)assert((oddity(100-sorted[j].hands,picks)?.rank??0)<=(oddity(100-sorted[j-1].hands,picks)?.rank??0),id+' ranks out of order')
   assert.equal(oddity(0,picks),null)
   if(oddity(100-sorted[0].hands,picks)?.id!=='legendary')lines.push('NOTE '+v.locale+' '+id+' has no Legendary with the helper on disk')
   // Nothing a player reads before answering may name a rank.
   const cues=[...easy,...plus].find(s=>s.id===id)?.[v.locale]??[]
   for(const text of [discoveryPanel(round,i).question,...cues])assert.deepEqual(named(text,v.locale),[],id+' copy names a rank: '+text)
  })
  const answered=steps.filter(s=>!s.pass)
  assert.equal(new Set(answered.map(s=>s.tier.id)).size,answered.length)
  if(v.name==='dive')assert.deepEqual([...new Set(steps.map(s=>s.tier?.id))].sort(),[...TIERS].sort(),'the main dive shows all five ranks')
  for(const s of answered)assert.equal(s.result.pick.qid,s.qid)
  const total=steps.reduce((a,s)=>a+s.score,0)
  lines.push(v.name+' '+v.locale+' '+v.w+'x'+v.h+' '+v.variant+': '+steps.map(s=>s.pass?s.id+' pass 0':s.text+' > '+s.name+' '+s.score+' '+s.tier.name[v.locale]).join(' | ')+
   ' | depth '+total+' m, average '+points(total/steps.length))
 }
 return [...new Set(lines)]
}

const forbidden=['rare-beat','rare-bank','rare-compare','rare-higher','rare-change','encore-open','nobody-offer']
const entry=['answer','answer-submit','odd-entry','nobody-skip','rare-hint']
const hex=c=>{const m=/rgba?\((\d+), (\d+), (\d+)/u.exec(c);return m?'#'+m.slice(1,4).map(n=>(+n).toString(16).padStart(2,'0')).join('').toUpperCase():c}
const overlap=(a,b)=>({w:Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),h:Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)})
// Runs in the page: boxes of named elements and every creature on screen.
const probe=keys=>{
 const seen=e=>{
  let o=1
  for(let n=e;n&&n.nodeType===1;n=n.parentElement){const s=getComputedStyle(n);if(s.display==='none'||s.visibility==='hidden')return 0;o*=+s.opacity}
  return o
 }
 const box=e=>{
  const r=e.getBoundingClientRect(),s=getComputedStyle(e)
  return {x:r.x,y:r.y,w:r.width,h:r.height,sw:e.scrollWidth,cw:e.clientWidth,sh:e.scrollHeight,ch:e.clientHeight,size:parseFloat(s.fontSize),color:s.color,seen:seen(e)}
 }
 const finds=[...document.querySelectorAll('[data-testid^="odd-find-"]')].map(e=>{
  const nodes=[e,...e.querySelectorAll('*')],imgs=nodes.filter(n=>n.tagName==='IMG'),urls=[]
  for(const n of nodes){
   if(n.tagName==='IMG')urls.push(n.currentSrc||n.src)
   const m=/url\(["']?([^"')]+)/u.exec(getComputedStyle(n).backgroundImage)
   if(m)urls.push(m[1])
  }
  return {...box(e),id:e.getAttribute('data-testid').slice(9),urls,art:urls.length,loaded:imgs.every(i=>i.complete&&i.naturalWidth>0)}
 })
 return {W:innerWidth,H:innerHeight,finds,boxes:Object.fromEntries(keys.map(k=>{const e=document.querySelector('[data-testid="'+k+'"]');return [k,e&&box(e)]}))}
}

async function journey(browser,v,base,out){
 const {locale,w,h,touch=true}=v
 const tag=browser.browserType().name()+'-'+v.name+'-'+locale
 const round=deal(v),steps=plan(round,v),n=steps.length,dive=v.variant===DIVE
 const page=await browser.newPage({viewport:{width:w,height:h},isMobile:touch,hasTouch:touch,locale,reducedMotion:v.motion,serviceWorkers:'block'})
 const errors=[],notes=[],id=k=>page.getByTestId(k),press=k=>touch?id(k).tap():id(k).click(),wait=ms=>page.waitForTimeout(ms)
 const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save)
 const ready=k=>page.waitForFunction(t=>{
  const e=document.querySelector('[data-testid="'+t+'"]')
  return !!e&&!e.disabled&&e.getAttribute('aria-disabled')!=='true'
 },k)
 const textIs=(k,want,timeout=4000)=>page.waitForFunction(([t,x])=>document.querySelector('[data-testid="'+t+'"]')?.textContent?.replace(/\s+/gu,' ').trim()===x,[k,want],{timeout})
  .catch(async()=>assert.fail(tag+' '+k+' reads '+JSON.stringify(await id(k).allInnerTexts())+', expected '+JSON.stringify(want)))
 const shot=async label=>{
  await page.evaluate(()=>document.fonts.ready)
  await page.screenshot({path:out+'/'+tag+'-'+label+'.jpg',type:'jpeg',quality:80})
 }
 page.setDefaultTimeout(9500)
 page.on('pageerror',e=>errors.push('page error '+e.message))
 await page.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 // A guest page talks to nobody: same-origin GET only, no play server.
 await page.route('**/*',r=>{
  const req=r.request(),u=new URL(req.url())
  if(['blob:','data:'].includes(u.protocol))return r.continue()
  if(u.origin+'/'!==base||req.method()!=='GET'||u.pathname==='/_play'){errors.push('unexpected '+req.method()+' '+u.origin+u.pathname);return r.abort()}
  return r.continue()
 })
 const found=[],scores=[],looks=[]
 const finds=async()=>(await page.evaluate(probe,[])).finds
 // While a question is open nothing may hint at a rank: no label, creature, points or list of
 // other answers. A trail may keep creatures already earned in this dive, nothing else.
 const sealed=async where=>{
  for(const k of ['discovery-tier','rare-points','arena-answer','odd-others','nobody-missed'])assert.equal(await id(k).count(),0,tag+' '+where+': '+k+' is shown')
  assert.equal(await page.locator('[data-testid^="odd-stop"]').count(),0,tag+' '+where+': stops belong to the results')
  const early=(await finds()).map(f=>f.id).filter(x=>!found.includes(x))
  assert.deepEqual(early,[],tag+' '+where+': a creature is shown before the answer')
  const early2=named(await id('oddsea').innerText(),locale).filter(x=>!found.includes(x))
  assert.deepEqual(early2,[],tag+' '+where+': a rank is named before the answer')
 }
 const single=async where=>{
  for(const k of [...entry,...forbidden])assert.equal(await id(k).count(),0,tag+' '+where+': '+k+' is shown after the one answer')
  assert.doesNotMatch(await id('oddsea').innerText(),/(?<!\d)[1-3] ?\/ ?3(?!\d)/u,tag+' '+where+': a try counter is shown')
 }
 const counter=async(i,where)=>assert(clean(await id('nobody-round').innerText()).endsWith((i+1)+' / '+n),tag+' '+where+': round counter')
 const depthIs=total=>page.waitForFunction(d=>{
  const m=/^(\d+) [mм]$/u.exec(document.querySelector('[data-testid="odd-depth"]')?.textContent?.replace(/\s+/gu,' ').trim()??'')
  return !!m&&Number(m[1])===d
 },total,{timeout:2600}).catch(async()=>assert.fail(tag+' depth reads '+JSON.stringify(await id('odd-depth').allInnerTexts())+', expected '+total+' m'))
 const keys=['discovery-tier','arena-answer','rare-points','nobody-next','odd-others','arena-score','nobody-exit','nobody-info','nobody-round']
 // The rank label is whole, on screen, opaque and clear of the other text and controls.
 const layout=async(step,where)=>{
  const {W,H,boxes}=await page.evaluate(probe,keys),t=boxes['discovery-tier']
  assert(t&&t.w>0&&t.h>0,tag+' '+where+': rank label has no box')
  assert(t.x>=-.5&&t.y>=-.5&&t.x+t.w<=W+.5&&t.y+t.h<=H+.5,tag+' '+where+': rank label leaves the screen '+JSON.stringify(t))
  // An inline text box reports no client size. Only a sized box can clip.
  assert(!t.cw||t.sw<=t.cw+1&&t.sh<=t.ch+1,tag+' '+where+': rank label is cut '+JSON.stringify(t))
  assert(t.seen>=.95,tag+' '+where+': rank label opacity '+t.seen)
  assert(t.size>=15,tag+' '+where+': rank label type '+t.size)
  for(const k of keys.slice(1)){
   const b=boxes[k]
   if(!b)continue
   const o=overlap(t,b)
   assert(!(o.w>1&&o.h>4),tag+' '+where+': rank label overlaps '+k+' '+JSON.stringify([t,b]))
  }
  const next=boxes['nobody-next']
  assert(next&&next.h>=43.9&&next.x>=-.5&&next.y>=-.5&&next.x+next.w<=W+.5&&next.y+next.h<=H+.5,tag+' '+where+': Next is off screen or small '+JSON.stringify(next))
  looks.push({tier:step.tier.id,label:step.tier.name[locale],size:t.size,color:hex(t.color)})
 }
 // Exactly this rank's creature: present, painted, mostly on screen, its own artwork.
 const creature=async(step,where)=>{
  let last
  for(let spent=0;spent<=5000;spent+=200){
   const {W,H,finds:all}=await page.evaluate(probe,[])
   const mine=all.filter(f=>f.id===step.tier.id),f=mine[0]
   const inside=f?Math.max(0,Math.min(f.x+f.w,W)-Math.max(f.x,0))*Math.max(0,Math.min(f.y+f.h,H)-Math.max(f.y,0))/Math.max(1,f.w*f.h):0
   last={all,mine,inside}
   if(mine.length===1&&f.art>0&&f.loaded&&f.seen>=.9&&Math.min(f.w,f.h)>=32&&inside>=.5)break
   last.failed=true
   await wait(200)
  }
  assert(!last.failed,tag+' '+where+': creature odd-find-'+step.tier.id+' is not shown whole '+JSON.stringify(last))
  const strangers=last.all.map(f=>f.id).filter(x=>x!==step.tier.id&&!found.includes(x))
  assert.deepEqual(strangers,[],tag+' '+where+': another rank\'s creature is shown')
  const art=last.mine[0].urls.filter(u=>!/^(data|blob):/u.test(u)).map(u=>/(?:^|\/)(uncommon|common|rare|epic|legendary)[.\-_][^/]*$/u.exec(new URL(u,base).pathname)?.[1]).filter(Boolean)
  if(art.length)assert.deepEqual([...new Set(art)],[step.tier.id],tag+' '+where+': creature artwork')
  else notes.push(where+' artwork file is not named after its rank')
  looks.at(-1).art=last.mine[0].urls.find(u=>!/^(data|blob):/u.test(u))?.split('/').pop()
 }
 // Other answers: five rows, each with its metres and the rank those metres earn on this prompt.
 const others=async(step,where)=>{
  const picks=discoveryPanel(round,step.index).picks
  await ready('odd-others')
  await press('odd-others')
  await id('nobody-missed').waitFor()
  const rows=await page.locator('[data-testid^="missed-"]').allInnerTexts()
  assert.equal(rows.length,step.result.missed.length,tag+' '+where+': other answers')
  for(const [j,x] of step.result.missed.entries()){
   const row=clean(rows[j]),score=100-x.hands,want=oddity(score,picks)
   assert(squash(row).includes(squash(x.name)),tag+' '+where+': row '+j+' '+row+' is not '+x.name)
   assert(new RegExp('(?<!\\d)'+score+'(?!\\d)','u').test(row),tag+' '+where+': row '+j+' '+row+' lacks '+score)
   // Take the answer's own name out first: a list name may contain a rank word.
   const rest=row.replace(clean(x.name),' ')
   assert.deepEqual(named(rest,locale),[want.id],tag+' '+where+': row '+j+' "'+row+'" should read '+want.name[locale])
  }
  if(step.pass)assert.equal(await id('arena-split').count(),0,tag+' '+where+': a pass has no own line')
  else{
   const split=clean(await id('arena-split').innerText())
   const tail=dive?step.tier.name[locale]+' · '+step.score+(locale==='sr'?' м':' m'):'= '+step.score
   assert(squash(split).includes(squash(step.name))&&split.endsWith(tail),tag+' '+where+': '+split)
   const own=named(split.replace(clean(step.name),' '),locale)
   assert(own.length===0||own.length===1&&own[0]===step.tier.id,tag+' '+where+': own line names '+own)
  }
  if(v.shots==='all')await shot('others-'+(step.index+1))
  await id('odd-close').scrollIntoViewIfNeeded()
  await press('odd-close')
  await page.waitForFunction(()=>!document.querySelector('[data-testid="nobody-missed"]'))
 }
 try{
  await page.goto(base+'?solo=1&game=nobody&mode=endless&difficulty=easy&seed='+SEED+'&edition=discovery-1&variant='+v.variant+'&locale='+locale+(v.large?'&large=1':''))
  for(const step of steps){
   const i=step.index,where='prompt '+(i+1)+' '+step.id
   await id('answer').waitFor()
   assert.equal(squash(await id('arena-marquee').innerText()),squash(step.question),tag+' '+where+': question')
   await counter(i,where)
   await sealed(where)
   if(i===0){
    await wait(350)
    if(v.shots==='all')await shot('0-open')
    if(await id('rare-hint').count()){
     await press('rare-hint')
     await id('rare-cue').waitFor()
     await sealed(where+' with a clue')
    }
    // A refused word is not a guess: the field clears and nothing is revealed.
    await id('answer').fill(POOR)
    await ready('answer-submit')
    await press('answer-submit')
    await id('nobody-retry-hint').waitFor()
    await page.waitForFunction(()=>document.querySelector('[data-testid="answer"]')?.value==='')
    await sealed(where+' after a refused word')
    await counter(0,where+' after a refused word')
   }
   scores.push(step.score)
   const total=scores.reduce((a,b)=>a+b,0),average=String(points(total/scores.length))
   if(step.pass){
    await press('nobody-skip')
    await id('arena-answer').waitFor()
    await textIs('rare-points','0')
    await depthIs(total)
    await wait(v.motion==='reduce'?500:1500)
    // No rank for a pass, also after any reveal motion has had its time.
    assert.equal(await id('discovery-tier').count(),0,tag+' '+where+': a pass shows a rank')
    assert.deepEqual((await finds()).map(f=>f.id).filter(x=>!found.includes(x)),[],tag+' '+where+': a pass shows a creature')
    assert.deepEqual(named(await id('oddsea').innerText(),locale).filter(x=>!found.includes(x)),[],tag+' '+where+': a pass names a rank')
    await textIs('arena-score',average)
   }else{
    await id('answer').fill(step.text)
    await ready('answer-submit')
    await press('answer-submit')
    await id('discovery-tier').waitFor()
    const want=step.tier.name[locale]
    // The label may arrive with motion. It must settle on exactly the rank's name.
    await textIs('discovery-tier',want)
    await textIs('rare-points',String(step.score))
    assert.equal(squash(await id('arena-answer').innerText()),squash(step.name),tag+' '+where+': answer shown')
    await depthIs(total)
    await wait(v.motion==='reduce'?500:1500)
    assert.equal(await id('discovery-tier').count(),1)
    assert.equal(clean(await id('discovery-tier').innerText()),want,tag+' '+where+': rank label after the reveal')
    assert.equal(clean(await id('rare-points').innerText()),String(step.score))
    await textIs('arena-score',average)
    await layout(step,where)
    await creature(step,where)
    assert.equal((await id('odd-stars').textContent()).trim(),'★'.repeat(step.tier.rank))
    if(dive)assert.equal(step.score,[30,50,70,85,100][step.tier.rank-1])
    found.push(step.tier.id)
   }
   await single(where)
   await counter(i,where+' revealed')
   if(v.shots==='all'||!step.pass&&v.shots?.includes?.(step.tier.id))await shot((i+1)+'-'+(step.tier?.id??'pass'))
   if(v.drawer?.includes(i)){
    await others(step,where)
    if(!step.pass)assert.equal(clean(await id('discovery-tier').innerText()),step.tier.name[locale],tag+' '+where+': rank label after closing the list')
    await single(where+' after the list')
   }
   await ready('nobody-next')
   await press('nobody-next')
  }
  // The last Next goes straight to the results.
  await id('results').waitFor({timeout:12000})
  for(const k of [...entry,...forbidden])assert.equal(await id(k).count(),0,tag+' results: '+k)
  const total=scores.reduce((a,b)=>a+b,0),mean=points(total/n)
  await textIs('result-score',String(mean),9500)
  if(dive){
   await textIs('odd-total',total+' m')
   await id('odd-stops').waitFor()
   assert.equal(await page.locator('[data-testid^="odd-stop-"]').count(),5,tag+' results: five stops')
   const drops=[]
   for(const step of steps){
    const stop=id('odd-stops').locator('[data-testid="odd-stop-'+step.index+'"]')
    assert.equal(await stop.count(),1,tag+' results: odd-stop-'+step.index+' inside odd-stops')
    const text=clean(await stop.innerText()),label=await stop.getAttribute('aria-label')??''
    assert.match(text,/^\d+$/u,tag+' results: stop '+step.index+' reads '+text)
    assert.equal(Number(text),step.score,tag+' results: stop '+step.index)
    drops.push(Number(text))
    // Stop text is the drop alone. A spoken label may name the rank, but only the right one.
    const spoken=named(label,locale)
    assert(step.pass?spoken.length===0:spoken.length===0||spoken.length===1&&spoken[0]===step.tier.id,tag+' results: stop '+step.index+' is labelled '+label)
    const box=await stop.boundingBox()
    assert(box&&box.x>=-.5&&box.y>=-.5&&box.x+box.width<=w+.5&&box.y+box.height<=h+.5,tag+' results: stop '+step.index+' is off screen')
   }
   if(v.shots==='all'){
    for(const step of steps){
     await press('odd-stop-'+step.index)
     assert.equal(await id('odd-recap-tier').innerText(),step.tier.name[locale])
     assert.equal(await id('odd-total').innerText(),total+' m')
    }
   }
   assert.equal(drops.reduce((a,b)=>a+b,0),total,tag+' results: stops add up to the depth')
  }
  await wait(300)
  if(v.shots==='all')await shot('6-recap')
  // A seed link is a challenge ticket: campaign.ts files its Endless result under 'duel'.
  await page.waitForFunction(seed=>JSON.parse(localStorage.getItem('witlands.journey.2')??'{}').save?.history?.[0]?.seed===seed,SEED,{timeout:4000})
   .catch(()=>assert.fail(tag+' results: the dive was not saved'))
  const record=(await saved()).history[0]
  assert.deepEqual([record.game,record.mode,record.variant,record.edition,record.seed,record.score],['nobody','duel',v.variant,'discovery-1',SEED,mean],tag+' saved result')
  const answered=steps.filter(s=>!s.pass)
  assert.equal(new Set(looks.map(l=>l.label)).size,answered.length,tag+' every rank has its own name')
  const art=looks.map(l=>l.art).filter(Boolean)
  assert.equal(new Set(art).size,art.length,tag+' every rank has its own creature artwork')
  if(new Set(looks.map(l=>l.color)).size<looks.length)notes.push('rank labels share a colour: '+looks.map(l=>l.tier+' '+l.color).join(', '))
  assert.deepEqual(errors,[],tag)
  console.log(tag,steps.map(s=>s.pass?'pass 0':s.text+' '+s.score+' '+s.tier.name[locale]).join(' | '),'depth',total,'m average',mean)
  console.log(tag,'labels',looks.map(l=>l.label+' '+l.size+'px '+l.color+(l.color===ODDITIES.find(o=>o.id===l.tier).color.toUpperCase()?' (rank colour)':'')+(l.art?' '+l.art:'')).join(' | '))
  for(const x of new Set(notes))console.log(tag,'NOTE',x)
 }catch(e){await shot('error').catch(()=>{});console.log(tag,'errors',errors);throw e}
 finally{await page.close()}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const usage='usage: node tests/oddsea-rarity-play.mjs PORT [chromium|webkit|both] [OUTPUT_PATH] [journey] | model'
 const [port,only='both',dest,pick]=process.argv.slice(2)
 for(const line of model())console.log(line)
 if(port!=='model'){
  assert(/^\d{4,5}$/u.test(port??''),usage)
  assert(['both','chromium','webkit'].includes(only),usage)
  assert(!pick||JOURNEYS.some(v=>v.name===pick),'journey is one of '+JOURNEYS.map(v=>v.name).join(', '))
  const base='http://127.0.0.1:'+port+'/'
  assert((await fetch(base+'?solo=1',{redirect:'error'})).ok,'no page at '+base)
  const out=dest||'.cache/quality/oddsea-rarity/'+port
  await mkdir(out,{recursive:true})
  console.log(out)
  const {chromium,webkit}=await import('playwright')
  for(const b of [chromium,webkit]){
   if(only!=='both'&&b.name()!==only)continue
   const browser=await b.launch()
   try{
    for(const v of JOURNEYS)if(!pick||pick===v.name)await journey(browser,v,base,out)
   }finally{await browser.close()}
  }
  console.log('ok')
 }
}
