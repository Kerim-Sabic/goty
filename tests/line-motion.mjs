import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {line,solveLine} from '../packages/game-core/line.ts'

const before=process.argv.includes('--before')
assert.notEqual(before,process.argv.includes('--strict'))
const base=process.env.GAME_URL??'http://127.0.0.1:8606/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const engine=process.argv.includes('--webkit')?webkit:chromium
const dir='.cache/quality/mesa/line-motion/'+new URL(base).port+'/'+engine.name()
await mkdir(dir,{recursive:true})
const browser=await engine.launch()
async function exercise(width,height,difficulty,quiet=false){
 const locale=width===390?'en':'sr',tag=width+'-'+difficulty+(quiet?'-quiet':'')
 const p=await browser.newPage({viewport:{width,height},locale,isMobile:true,hasTouch:true,serviceWorkers:'block',
  reducedMotion:quiet?'reduce':'no-preference'})
 const round=line.generate(25,difficulty,locale,'endless'),solution=solveLine(round),cols=round.cols
 const cdp=engine===chromium?await p.context().newCDPSession(p):null
 try{
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.routeWebSocket('**/*',s=>s.close())
  await p.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
  const id=k=>p.getByTestId('line-'+k),shot=k=>p.screenshot({path:dir+'/'+tag+'-'+k+'.png'})
  p.setDefaultTimeout(9000)
  await p.goto(base+'?game=line&mode=endless&seed=25&difficulty='+difficulty+'&locale='+locale+(locale==='sr'?'&large=1':''))
  await id('board').locator('canvas').waitFor()
  await p.evaluate(()=>document.fonts.ready.then(()=>true))
  await p.waitForTimeout(500)
  const g=await id('board').locator('canvas').boundingBox(),unit=g.width/cols
  const point=n=>({x:Math.round(g.x+(solution[n]%cols+.5)*unit),y:Math.round(g.y+(Math.floor(solution[n]/cols)+.5)*unit)})
  const tap=n=>{const {x,y}=point(n);return p.touchscreen.tap(x,y)}
  const expect=n=>p.waitForFunction(n=>parseInt(document.querySelector('[data-testid=line-progress]')?.textContent)===n&&
   Number(document.querySelector('[data-testid=line-board]')?.ariaLabel.match(/\d+/)?.[0])===n,n)
  await expect(1)
  await p.evaluate(()=>{
   const query=k=>document.querySelector('[data-testid=line-'+k+']')
   const log=window.trace={counts:[],motion:[],inputs:[]}
   for(const evt of ['pointerdown','pointerup','pointermove','keydown'])document.addEventListener(evt,e=>{
    if(e.isTrusted)log.inputs.push([evt,performance.now()])
   },true)
   new MutationObserver(()=>{
    const n=parseInt(query('progress').textContent)
    if(log.counts.at(-1)?.[0]!==n)log.counts.push([n,performance.now()])
   }).observe(query('progress'),{subtree:true,childList:true,characterData:true})
   function sample(t){
    if(!query('board')){log.exit=performance.now();return}
    const ring=query('pulse')
    if(ring)log.motion.push([parseInt(query('progress').textContent),t,ring.getBoundingClientRect().width,+getComputedStyle(ring).opacity])
    requestAnimationFrame(sample)
   }
   requestAnimationFrame(sample)
  })
  await shot('start')
  for(let i=1;i<=6;i++){await tap(i);await expect(i+1)}
  await p.waitForTimeout(280)
  await shot('settled')
  const mark=id('pulse')
  if(before||quiet)assert.equal(await mark.count(),0)
  else{
   const box=await mark.boundingBox(),end=point(6)
   assert(box&&Math.abs(box.x+box.width/2-end.x)<2&&Math.abs(box.y+box.height/2-end.y)<2)
   assert.equal(await mark.evaluate(e=>+getComputedStyle(e).opacity),0)
  }
  await p.keyboard.press('Backspace')
  await expect(6)
  const delta=solution[6]-solution[5]
  await p.keyboard.press(delta===1?'ArrowRight':delta===-1?'ArrowLeft':delta===cols?'ArrowDown':'ArrowUp')
  await expect(7)
  await id('clear').tap()
  await expect(1)
  assert.equal(await mark.count(),0)
  await id('undo').tap()
  await expect(7)
  const send=(type,n)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:n==null?[]:[{...point(n),id:1}]})
  if(cdp){
   await send('touchStart',6)
   await send('touchMove',7)
   await expect(8)
   await send('touchCancel')
   await expect(8)
   await send('touchStart',7)
  }else await tap(7)
  for(let n=8;n<solution.length;n++){
   if(cdp)await send('touchMove',n)
   else await tap(n)
   if(n===11||n===solution.length-2){
    await expect(n+1)
    await shot(n===11?'drag':'last')
   }
  }
  if(cdp)await send('touchEnd')
  if(!quiet){await expect(solution.length);await shot('finish');await p.waitForTimeout(110);await shot('hold')}
  await p.getByTestId('results').waitFor()
  await p.waitForFunction(()=>Number.isFinite(window.trace.exit))
  const {history,trace}=await p.evaluate(()=>({trace:window.trace,history:JSON.parse(localStorage.getItem('witlands.journey.2')).save.history}))
  assert.equal(history.length,1)
  const [r]=history,replay={round,moves:{path:solution},elapsedMs:r.ms}
  assert(line.validate(replay)&&r.seed===25&&r.game==='line'&&line.score(replay)===r.score)
  assert.deepEqual(errors,[])
  const delays=trace.counts.slice(0,6).map(([,t],i)=>+(t-trace.inputs.filter(x=>x[0]==='pointerdown')[i][1]).toFixed(1))
  assert.equal(trace.counts.at(-1)[0],solution.length)
  const widths=n=>trace.motion.filter(a=>a[0]===n&&a[3]>.05).map(a=>a[2])
  const move=widths(7),finish=widths(solution.length)
  const summary={tag,unit,score:r.score,ms:r.ms,delays,exitMs:Math.round(trace.exit-trace.counts.at(-1)[1]),samples:trace.motion.length,move:move.length,finish:finish.length}
  console.log(summary)
  await writeFile(dir+'/'+tag+'.json',JSON.stringify({summary,trace}))
  if(before||quiet)assert.equal(trace.motion.length,0)
  else{
   for(const series of [move,finish])assert(series.length>1&&Math.max(...series)-Math.min(...series)>1,'contact mark did not expand')
   assert(trace.motion.some(([n,,,a])=>n===solution.length&&a<.05),'final mark did not settle')
  }
 }finally{await p.close()}
}
try{
 await exercise(320,568,'hard')
 await exercise(390,844,'easy')
 await exercise(320,568,'hard',true)
}finally{await browser.close()}
