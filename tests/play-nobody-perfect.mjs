// node tests/play-nobody-perfect.mjs <archive with nobody.html and perfect.html> [pack with discovery.html]
// Keep the original campaign pinned. tests/play-discovery.mjs covers the standalone Oddsea pack.
// One headless Chromium, fresh contexts, file:// only: every other request fails the run.
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {nobody,nobodyPanel,nobodyResult} from '../packages/game-core/nobody.ts'
import {generate,evaluateAngle} from '../packages/game-core/perfect.ts'

const [folder,current]=process.argv.slice(2)
if(!folder||!existsSync(resolve(folder,'nobody.html'))||!existsSync(resolve(folder,'perfect.html')))throw Error('Pass the pack folder')
if(current&&!existsSync(resolve(current,'discovery.html')))throw Error('Missing Oddsea discovery.html')
const archiveTitle='Nobody Said That'
const url=id=>pathToFileURL(resolve(id==='discovery'?current:folder,id+'.html')).href
const hands=n=>n===1?'1 hand':n+' hands'
const passed=[]
const check=async(name,fn)=>{await fn();passed.push(name);console.log('ok',name)}

const browser=await chromium.launch({headless:true})
async function open(id,{width=390,height=844,reducedMotion='no-preference'}={}){
 const ctx=await browser.newContext({viewport:{width,height},reducedMotion,serviceWorkers:'block'})
 const problems=[]
 await ctx.route('**/*',route=>{
  const u=route.request().url()
  if(u===url(id)||u.startsWith('data:'))return route.continue()
  problems.push('request '+u);return route.abort()
 })
 const page=await ctx.newPage()
 page.on('pageerror',e=>problems.push('error '+e.message))
 page.on('console',m=>{if(m.type()==='error')problems.push('console '+m.text())})
 await page.goto(url(id))
 return {ctx,page,problems,done:async()=>{await ctx.close();assert.deepEqual(problems,[])}}
}
async function headings(page,title,want){
 assert.equal((await page.textContent('header.brand b')).trim(),'WITLANDS')
 assert.equal((await page.textContent('header.brand span')).trim(),title)
 assert.deepEqual(await page.$$eval('#game h1, #game h2',x=>x.map(h=>h.tagName+':'+h.textContent)),want)
}
async function fits(page,width){
 const w=await page.evaluate(()=>document.documentElement.scrollWidth)
 assert.ok(w<=width,'horizontal overflow '+w+' > '+width)
}

try{
 if(current)await check('Oddsea: one answer per question, five drops, then a fresh dive',async()=>{
  const {dealDiscovery,discoveryPanel,discoveryResult}=await import('../packages/game-core/rare.ts')
  const {DIVE}=await import('../packages/game-core/fieldVariant.ts')
  const {oddity}=await import('../packages/game-core/oddity.ts')
  const deal=seed=>dealDiscovery({mode:'endless',difficulty:'easy',locale:'en',variant:DIVE,seed})
  const round=deal(557)
  assert.equal(round.ids.length,5)
  assert.equal(new Set(round.ids).size,5)
  const {page,done}=await open('discovery',{reducedMotion:'reduce'})
  let depth=0
  for(const i of round.ids.keys()){
   const panel=discoveryPanel(round,i)
   await headings(page,'Oddsea',['H1:'+panel.question])
   if(!i)assert.equal(await page.textContent('#dive-goal'),'Find a Legendary for 100 m.')
   assert.equal(await page.textContent('#progress'),'Dive · '+(i+1)+' / 5')
   assert.equal(await page.textContent('#metres'),String(depth))
   const answer=i===0?'kuvalo':i===1?'šupeljka':panel.picks[0].name
   const result=discoveryResult(round,i,answer)
   assert.ok(result?.pick,answer)
   await page.fill('#word',answer)
   await page.press('#word','Enter')
   depth+=result.score
   const tier=oddity(result.score,panel.picks)
   assert.equal(result.score,tier.metres)
   assert.equal(await page.textContent('#discovery-tier'),tier.name.en)
   assert.equal(await page.textContent('#rare-points'),String(result.score))
   assert.equal(await page.textContent('#status strong'),result.pick.name)
   assert.equal(await page.locator('#status output').count(),0)
   if(i===4)assert.ok((await page.textContent('#status')).endsWith(depth+' m · '+Math.round(depth/5)+'/100'))
   assert.equal(await page.textContent('#metres'),String(depth))
   assert.ok(await page.isHidden('#answer'))
   assert.equal(await page.getAttribute('#next','data-end'),String(i===4))
   await page.click('#next')
  }
  assert.equal(await page.textContent('#metres'),'0')
  await headings(page,'Oddsea',['H1:'+discoveryPanel(deal(1),0).question])
  await done()
 })

 const round=s=>nobody.generate(s,'easy','en','endless')
 const r1=round(1),panel1=nobodyPanel(r1,0)

 await check('archive: distinct quick picks for one answer, misses and unconfirmed forms never score',async()=>{
  const {page,done}=await open('nobody')
  await headings(page,archiveTitle,['H1:'+panel1.question])
  const picks=await page.$$eval('.ns-pick',b=>b.map(x=>x.textContent))
  assert.equal(picks.length,3)
  assert.equal(new Set(picks).size,picks.length)
  for(const p of picks)assert.ok(panel1.picks.some(q=>q.name===p),p)
  assert.equal(await page.isDisabled('#ns-send'),true)
  // Untrusted text stays text and is a miss.
  await page.fill('#ns-answer','<img src=x onerror=alert(1)>');await page.press('#ns-answer','Enter')
  assert.match(await page.textContent('.ns-note'),/not on this list/)
  assert.equal(await page.locator('#game img').count(),0)
  assert.equal(await page.locator('#ns-result').count(),0)
  // A known plural form is offered, never silently scored; No keeps the round open.
  await page.fill('#ns-answer','emus');await page.click('#ns-send')
  assert.equal(await page.textContent('#ns-offer p'),'Did you mean Emu?')
  await page.click('#ns-offer button[aria-label^="No"]')
  assert.equal(await page.locator('#ns-result').count(),0)
  await page.fill('#ns-answer','emus');await page.click('#ns-send')
  await page.click('#ns-offer button[aria-label="Yes, count it as Emu"]')
  const emu=nobodyResult(r1,0,'Emu')
  assert.equal(await page.textContent('#ns-score'),'+'+emu.score)
  assert.equal(await page.textContent('#ns-name'),'Emu')
  assert.equal(await page.locator('#ns-answer,.ns-pick').count(),0)
  await headings(page,archiveTitle,['H2:'+panel1.question,'H2:Five more answers'])
  await done()
 })

 await check('nobody: typed typo matches like the game; hands, score and missed list equal nobodyResult',async()=>{
  const {page,done}=await open('nobody',{reducedMotion:'reduce'})
  await page.fill('#ns-answer','Ostrch');await page.press('#ns-answer','Enter')
  const want=nobodyResult(r1,0,'Ostrch')
  assert.equal(want.corrected,true)
  assert.equal(await page.textContent('#ns-name'),'Matched · '+want.pick.name)
  assert.equal((await page.textContent('#ns-hands')).trim(),want.pick.hands?hands(want.pick.hands):'Nobody!')
  assert.equal(await page.textContent('#ns-score'),'+'+want.score)
  assert.equal(await page.locator('.ns-grid i.on').count(),want.pick.hands,'reduced motion lights the count at once')
  assert.deepEqual(await page.$$eval('#ns-missed li span',x=>x.map(s=>s.textContent)),want.missed.map(m=>m.name))
  assert.match(await page.textContent('#ns-about'),/not from a survey/)
  // Replay: the same question again, then the next easy prompt.
  await page.click('#ns-again')
  assert.equal(await page.textContent('#ns-question'),panel1.question)
  await page.click('#ns-pass')
  assert.equal(await page.textContent('#ns-score'),'+0')
  await page.click('#ns-next')
  const r2=round(2)
  assert.equal(await page.textContent('#ns-question'),nobodyPanel(r2,0).question)
  const pick=await page.textContent('.ns-pick')
  await page.click('.ns-pick')
  assert.equal(await page.textContent('#ns-score'),'+'+nobodyResult(r2,0,pick).score)
  // Rapid taps after settling change nothing.
  assert.equal(await page.locator('.ns-pick').count(),0)
  await done()
 })

 for(const [w,h] of [[320,568],[568,250]])await check(`nobody: no sideways overflow at ${w}x${h}, controls reachable`,async()=>{
  const {page,done}=await open('nobody',{width:w,height:h})
  await fits(page,w)
  for(const sel of ['#ns-answer','#ns-send','.ns-pick >> nth=2','#ns-pass']){
   const b=await page.locator(sel).boundingBox()
   assert.ok(b.x>=0&&b.x+b.width<=w&&b.height>=44,sel+' '+JSON.stringify(b))
  }
  await page.locator('.ns-pick >> nth=0').click()
  await fits(page,w)
  await page.locator('#ns-next').scrollIntoViewIfNeeded()
  assert.ok((await page.locator('#ns-next').boundingBox()).height>=44)
  await done()
 })

 const angle=s=>generate(s,'medium','en','endless','angle').tests[0]
 const t1=angle(1)

 await check('perfect: keyboard and buttons adjust; score equals evaluateAngle; one result on rapid taps',async()=>{
  const {page,done}=await open('perfect')
  const now=async()=>Number(await page.getAttribute('#pf-pad','aria-valuenow'))
  assert.equal(await now(),t1.startDeg)
  await headings(page,'Perfect',['H1:Copy the angle'])
  assert.equal(await page.textContent('#pf-target'),'Target','no number before locking')
  await page.focus('#pf-pad')
  await page.keyboard.press('ArrowUp');await page.keyboard.press('ArrowUp')
  assert.equal(await now(),t1.startDeg+2)
  await page.keyboard.press('PageDown')
  assert.equal(await now(),Math.max(1,t1.startDeg-8))
  await page.click('#pf-inc');await page.click('#pf-inc');await page.click('#pf-dec')
  const chosen=await now()
  assert.equal(chosen,Math.max(1,t1.startDeg-8)+1)
  await page.click('#pf-lock',{clickCount:2})
  const want=evaluateAngle(t1,{kind:'angle',angleDeg:chosen},'medium')
  assert.equal(await page.locator('#pf-result').count(),1)
  assert.equal(await page.locator('#pf-lock').count(),0)
  assert.equal((await page.textContent('#pf-score')).replace(/\s+/g,' ').trim(),want.score+' / 100')
  assert.equal(await page.textContent('#pf-vs'),'Yours '+chosen+'° · Target '+t1.targetDeg+'°')
  const d=Math.round(Math.abs(want.diffDeg))
  assert.equal(await page.textContent('#pf-feedback'),want.feedbackKey==='exact'?`Sharp eye! ${chosen}° vs ${t1.targetDeg}°`:`${d}° too ${want.feedbackKey} (${chosen}° vs ${t1.targetDeg}°)`)
  assert.equal(await page.textContent('#pf-target'),'Target '+t1.targetDeg+'°')
  assert.equal(await page.locator('#pf-true').count(),1)
  assert.equal(await page.getAttribute('#pf-pad','role'),'img')
  await headings(page,'Perfect',['H1:Copy the angle'])
  await page.click('#pf-again')
  assert.equal(await now(),t1.startDeg,'same angle again')
  assert.equal(await page.locator('#pf-result').count(),0)
  await page.click('#pf-lock')
  await page.click('#pf-new')
  assert.equal(await now(),angle(2).startDeg)
  await headings(page,'Perfect',['H1:Copy the angle'])
  await done()
 })

 await check('perfect: dragging to the true opening scores full marks, as the game would',async()=>{
  const {page,done}=await open('perfect',{width:320,height:568})
  await fits(page,320)
  const box=await page.locator('#pf-pad').boundingBox()
  const cx=box.x+box.width/2,cy=box.y+box.height/2,r=box.width*.4
  const rad=(t1.playerBaseDeg+t1.targetDeg)*Math.PI/180
  const start=(t1.playerBaseDeg+t1.startDeg)*Math.PI/180
  await page.mouse.move(cx+Math.cos(start)*r,cy-Math.sin(start)*r)
  await page.mouse.down()
  for(let i=1;i<=8;i++){
   const a=start+(rad-start)*i/8
   await page.mouse.move(cx+Math.cos(a)*r,cy-Math.sin(a)*r)
  }
  await page.mouse.up()
  const chosen=Number(await page.getAttribute('#pf-pad','aria-valuenow'))
  assert.ok(Math.abs(chosen-t1.targetDeg)<=1,chosen+' vs '+t1.targetDeg)
  await page.locator('#pf-lock').scrollIntoViewIfNeeded()
  await page.click('#pf-lock')
  const want=evaluateAngle(t1,{kind:'angle',angleDeg:chosen},'medium')
  assert.ok(want.score>=97)
  assert.match(await page.textContent('#pf-score'),new RegExp('^'+want.score))
  await done()
 })

 await check('perfect: stated scoring bounds hold in evaluateAngle (medium)',async()=>{
  const t={...t1,targetDeg:90}
  assert.equal(evaluateAngle(t,{kind:'angle',angleDeg:90.5},'medium').score,100)
  assert.equal(evaluateAngle(t,{kind:'angle',angleDeg:122.5},'medium').score,0)
  assert.ok(evaluateAngle(t,{kind:'angle',angleDeg:122},'medium').score<=1)
  assert.equal(evaluateAngle(t,{kind:'angle',angleDeg:91},'medium').feedbackKey,'exact')
 })

 await check('perfect: 568x250 landscape fits and every control is at least 44 px',async()=>{
  const {page,done}=await open('perfect',{width:568,height:250,reducedMotion:'reduce'})
  await fits(page,568)
  for(const sel of ['#pf-dec','#pf-inc','#pf-lock']){
   const b=await page.locator(sel).boundingBox()
   assert.ok(b.height>=44&&b.width>=44&&b.x+b.width<=568,sel)
  }
  await done()
 })
}finally{await browser.close()}
console.log(passed.length,'checks passed')
