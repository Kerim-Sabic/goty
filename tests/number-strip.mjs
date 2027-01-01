import {chromium,webkit} from 'playwright'
import {mkdir} from 'node:fs/promises'
import {lockpick,lockpickLetters} from '../packages/game-core/lockpick.ts'
import assert from 'node:assert/strict'

const url=process.env.GAME_URL??'http://127.0.0.1:8643/'
assert.match(url,/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/?$/)
const {origin:base,port}=new URL(url)
const engine=process.argv.includes('--webkit')?webkit:chromium
const dir='.cache/quality/mesa/number-strip/'+port+'/'+engine.name()
await mkdir(dir,{recursive:true})
const b=await engine.launch()
const errors=[]
try{
for(const [width,height,locale,variant=''] of [
 [320,568,'sr'],[568,234,'sr'],[390,844,'en'],
 [568,234,'sr','extra'],[320,568,'bs','extra'],[320,568,'hr','extra'],[320,568,'sr','practice']
])for(const game of ['lockpick','perfect']){
 const lock=game==='lockpick',sr=locale==='sr',tag=[game,width,locale,variant||'single'].join('-')
 console.log(tag)
 const p=await b.newPage({viewport:{width,height},locale,isMobile:true,hasTouch:true,serviceWorkers:'block'})
 await p.routeWebSocket('**/*',s=>s.close())
 await p.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===base?r.continue():r.abort())
 p.setDefaultTimeout(10000)
 const id=k=>p.getByTestId(k),tap=k=>id(k).tap(),shot=k=>p.screenshot({path:dir+'/'+tag+'-'+k+'.png'})

 p.on('pageerror',e=>errors.push(e.message))
 const frame=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
 async function fit(k,label){
   const root=k?id(k):p.getByText(label,{exact:true}).first()
   await root.waitFor()
   const measured=await root.evaluate(el=>{
     const r=el.getBoundingClientRect()
     const clipped=[el,...el.querySelectorAll('*')].filter(n=>n.childElementCount===0&&n.textContent&&
       (n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+1)).map(n=>n.textContent)
     return {text:el.textContent,clipped,visible:r.width>0&&r.height>0&&r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth}
   })
   assert(measured.visible&&measured.text.includes(label)&&!measured.clipped.length,JSON.stringify(measured))
 }
 // Gold marks the next attempt in scored play, the used attempt in First move.
 async function checkTurn(n){
   const tries=id('lockpick-tries')
   assert.deepEqual((await tries.getAttribute('aria-label')).match(/\d+/g),[String(n),'6'])
   const colors=await tries.evaluate(el=>Array.from(el.lastElementChild.children,x=>getComputedStyle(x).backgroundColor))
   assert.equal(colors.length,6)
   assert.deepEqual(colors.flatMap((v,i)=>v==='rgb(255, 208, 101)'?[i+1]:[]),[n])
 }
 if(variant==='practice'){
   await p.goto(base+'/?locale='+locale+'&large=1')
   // Exercise a non-default guest role without touching progress or unlocks.
   const key='witlands.journey.2'
   await id('drop').waitFor()
   await p.waitForFunction(k=>!!localStorage.getItem(k),key)
   await p.evaluate(k=>{
     const j=JSON.parse(localStorage.getItem(k))
     j.save.role='mage'
     localStorage.setItem(k,JSON.stringify(j))
   },key)
   await p.reload()
   for(const k of ['size-plus','drop','tab-Play','pick-'+game,'mode-endless',lock?'play-openings':'precision-entry']){
     await id(k).waitFor()
     if(await id('network-notice').isVisible())await tap('network-notice')
     await tap(k)
   }
   if(lock){
     await tap('opening-pick-0')
     await id('lockpick-review').or(id('lockpick-continue')).first().waitFor()
     await fit('opening-turn','1/6')
     await checkTurn(1)
     await fit(null,'Први потез')
   }else{
     await id('precision-rule').waitFor()
     await fit(null,'Вежба')
   }
   assert.equal(await id(lock?'lockpick-worth':'perfect-avg').count(),0)
   assert.equal(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save.role,key),'mage')
   await shot('practice')
   await p.close()
   continue
 }
 const extra=variant==='extra'?'&variant='+(lock?'four':'calm'):''
 await p.goto(base+'/?game='+game+'&mode=endless&locale='+locale+(locale!=='en'?'&large=1':'')+extra+(lock?'&seed=25&difficulty=easy':'&seed=127&difficulty=medium'))
 await id(lock?'lockpick-erase':extra?'perfect-heading':'angle-pad').waitFor()
 await p.evaluate(()=>document.fonts.ready)
 await p.waitForTimeout(320)

 await shot('start')
 if(lock){
   await fit('lockpick-tries',({en:'Try',sr:'Покушај',bs:'Pokušaj',hr:'Pokušaj'})[locale]+' 1/'+(extra?9:6))
   await fit('lockpick-worth','100')
   await fit(null,sr?'Вреди':locale==='en'?'Worth':'Vrijedi')
 }else{
   await fit(null,(sr?'Тест':'Test')+' 1/3')
   await fit(null,extra?(sr?'Мирно':'Mirno'):sr?'Просек':'Average')
 }
 if(extra){
   if(lock){
     await p.keyboard.type('kreda')
     await tap('lockpick-try')
     await p.waitForFunction(()=>document.querySelector('[data-testid=lockpick-tries]')?.textContent.includes('2/9'))
     await p.waitForFunction(()=>document.querySelector('[data-testid^=key-]')?.getAttribute('aria-disabled')!=='true'&&document.querySelector('[data-testid=lockpick-status]')?.textContent.trim())
     await fit('lockpick-worth','100')
     await shot('four')
   }
   await p.close()
   continue
 }
 const check=async stem=>{
  const boxes=await p.locator(stem).evaluateAll(els=>els.map(e=>{
    const r=e.getBoundingClientRect()
    return [r.width,r.height,r.x>=0&&r.right<=innerWidth+.01&&r.y>=0&&r.bottom<=innerHeight+.01&&
      e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))]
  }))
  assert(boxes.length&&boxes.every(x=>x[2]),JSON.stringify(boxes))
  return [boxes.length,...[0,1].map(i=>Math.min(...boxes.map(b=>b[i])))]
 }

 const log={}
 if(lock){
  const read=()=>p.locator('[data-testid^="dial-0-"]').evaluateAll(ds=>ds.map(d=>{const glyph=d.getAttribute('aria-label').split(': ')[1].split(',')[0];return glyph.length===1?glyph.toLowerCase():'_'}).join(''))
  log.keys=await check('[data-testid^=key-]')
  await tap(sr?'key-а':'key-a');await frame()
  assert.equal(await read(),sr?'а____':'a____')
  await p.keyboard.press('Backspace');await frame();assert.equal(await read(),'_____')
  await p.keyboard.type('kreda');await frame()
  assert.equal(await read(),sr?'креда':'kreda')
  await tap('lockpick-erase');await frame()
  assert.equal(await read(),sr?'кред_':'kred_')
  await tap(sr?'key-т':'key-t');await frame()
  log.action=await check('[data-testid=lockpick-try],[data-testid=lockpick-erase]')
  await shot('full')
  if(width===390)await p.keyboard.press('Enter');else await tap('lockpick-try')
  await p.waitForFunction(()=>document.querySelector('[data-testid=lockpick-worth]')?.textContent==='95')
  await id('lockpick-review').waitFor()
  await fit('lockpick-tries','2/6')
  await checkTurn(2)
  log.worth=await id('lockpick-worth').innerText()
 }else{
  const angle=()=>id('angle-pad').getAttribute('aria-valuenow').then(Number)
  const n=await angle()
  await tap('angle-inc');await frame();assert.equal(await angle(),n+1)
  await tap('angle-dec');await frame();assert.equal(await angle(),n)
  await id('angle-pad').press('ArrowRight');await frame();assert.equal(await angle(),n+1)
  await id('angle-pad').press('ArrowLeft');await frame();assert.equal(await angle(),n)
  log.action=await check('[data-testid=angle-inc],[data-testid=angle-dec],[data-testid=perfect-cta]')
  const r=await id('angle-pad').boundingBox()
  await p.touchscreen.tap(r.x+.14*r.width,r.y+.57*r.height)
  await frame()
  assert.notEqual(await angle(),n)
  await tap('perfect-cta')
  await id('perfect-craft-score').waitFor()
  log.score=await id('perfect-craft-score').innerText()
  assert.equal(await id('perfect-avg').innerText(),log.score)
 }
 assert.equal(log.action[0],lock?2:3)
 assert(log.action[1]>=44&&log.action[2]>=44)
 await frame()
 await shot('result')
 if(lock&&width===390){
   // Finish the local fixed challenge with real keys. No online runs.
   const round=lockpick.generate(25,'easy','en','endless')
   for(const letter of lockpickLetters(round.secrets[0],locale))await tap('key-'+letter)
   await tap('lockpick-try')
   await fit('lockpick-score','95')
   await fit('lockpick-worth','95')
   await fit(null,'Score')
   await shot('solved')
 }
 if(!lock){
   await fit('perfect-pip-0',log.score)
   await tap('perfect-cta')
   const hue=id('slider-hue')
   await hue.waitFor()
   const get=async()=>Number(await hue.getAttribute('aria-valuenow'))
   const old=await get()
   await hue.press(old>100?'ArrowLeft':'ArrowRight')
   await frame()
   assert.equal(Math.abs(await get()-old),3)
   await tap('perfect-cta')
   await id('perfect-craft-score').waitFor()
   const second=await id('perfect-craft-score').innerText()
   await fit('perfect-pip-1',second)
   log.average=await id('perfect-avg').innerText()
   assert.equal(+log.average,Math.round((+log.score+Number(second))/2))
   await shot('second')
 }
 console.log(log)
 await p.close()
}
assert.deepEqual(errors,[])
}finally{await b.close()}
