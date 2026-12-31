// Local, isolated arcade QA. Usage: GAME_URL=http://127.0.0.1:8350/ node tests/puzzle-craft.mjs
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
const base=process.env.GAME_URL||'http://127.0.0.1:8350/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const engine=process.env.BROWSER==='webkit'?webkit:chromium
const out='.cache/quality/mesa/puzzles/'+new URL(base).port+'-'+engine.name()
await mkdir(out,{recursive:true})
const browser=await engine.launch({args:engine===chromium?['--enable-unsafe-swiftshader']:[]})
import {line,solveLine} from '../packages/game-core/line.ts'
import {top,topTurns} from '../packages/game-core/top.ts'
import {lasso} from '../packages/game-core/lasso.ts'
import {lockpick} from '../packages/game-core/lockpick.ts'
const failures=[]
const live=process.env.PUZZLE_MOTION==='1'
const games=(process.env.GAMES||'perfect-slice perfect-circle perfect-angle perfect-color perfect-stopwatch top line lasso touchdown scale nobody lockpick siege').split(' ')
async function play(name){
 const [game,variant]=name.split('-')
 const p=await browser.newPage({viewport:live?{width:390,height:844}:{width:1280,height:800},reducedMotion:live?'no-preference':'reduce',serviceWorkers:'block'})
 p.setDefaultTimeout(5400)
 const id=n=>p.getByTestId(n), key=k=>p.keyboard.press(k), click=n=>id(n).click(), see=n=>id(n).waitFor()
 const shot=n=>p.screenshot({path:out+(live?'/live-':'/play-')+name+'-'+n+'.png'})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort())
 await p.addInitScript(motion=>{
   if(!localStorage.getItem('witlands.journey.2'))localStorage.setItem('witlands.save.1',JSON.stringify({
     captured:true,locale:'en',large:false,reduced:!motion,calm:false,sound:motion,music:false
   }))
   window.sounds=0
   for(const proto of [HTMLMediaElement.prototype,window.AudioBufferSourceNode?.prototype]){
     if(!proto)continue
     const k=proto.play?'play':'start',orig=proto[k]
     proto[k]=function(...args){window.sounds++;return orig.apply(this,args)}
   }
 },live)
 const blur=()=>p.evaluate(()=>window.dispatchEvent(new Event('blur')))
 try{
   if(game==='siege')await p.clock.install()
   await p.goto(base+'?game='+game+'&mode=endless&difficulty=easy&locale=en&seed=25&variant='+(variant||''))
   const root=game==='nobody'?'arena':game==='top'?'top-score':game
   await see(root)
   assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.settings.sound),live)
   const args=[25,'easy','en','endless']
   if(game==='perfect'){
     const cta='perfect-cta',score='perfect-craft-score'
     const watch=()=>p.waitForFunction(()=>/0[.,][3-9]/.test(document.querySelector('[data-testid=stopwatch-readout]')?.textContent||''))
     if(['circle','slice'].includes(variant)){
       const board=id(variant+'-pad')
       const {x,y,width:w}=await board.boundingBox()
       await p.mouse.move(x+.1*w,y+.5*w)
       await p.mouse.down()
       if(variant==='circle'){
         for(let i=1;i<=32;i++)await p.mouse.move(x+w*(.5-.4*Math.cos(i*Math.PI/16)),y+w*(.5-.4*Math.sin(i*Math.PI/16)))
       }else await p.mouse.move(x+.9*w,y+.5*w,{steps:22})
       await blur()
       await p.mouse.up()
       assert.equal(await id(score).count(),0,'cancelled stroke scored')
       await board.focus()
       await key('ArrowRight')
       await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
       await shot('cursor')
       await key('Space')
       for(const d of (variant==='slice'?'RRRRRRRRRRRRR':'UUUURRRRRRRRDDDDDDDDLLLLLLLLUUUU'))
         await key('Arrow'+({R:'Right',L:'Left',U:'Up',D:'Down'})[d])
       await key('Space')
     }else if(variant==='stopwatch'){
       await click(cta)
       await watch()
       await click(cta)
     }else{
       if(variant==='color')await click(cta)
       const slider=id(variant==='angle'?'angle-pad':'slider-hue')
       await slider.focus()
       const value=()=>slider.getAttribute('aria-valuenow')
       const old=await value()
       await key(+old>50?'ArrowLeft':'ArrowRight')
       assert.notEqual(await value(),old)
       await click(cta)
     }
     await see(score)
     await shot('feedback')
     await click(cta)
     for(let step=1;step<3;step++){
       await id(score).waitFor({state:'hidden'})
       const pad=p.locator('[data-testid=circle-pad],[data-testid=slice-pad]').first()
       if(await pad.count()){
         const {x,y,width:w}=await pad.boundingBox()
         await p.mouse.move(x+.1*w,y+.5*w)
         await p.mouse.down()
         if(await id('circle-pad').count()){
           for(let i=1;i<=32;i++)await p.mouse.move(x+w*(.5-.4*Math.cos(i*Math.PI/16)),y+w*(.5-.4*Math.sin(i*Math.PI/16)))
         }else await p.mouse.move(x+.9*w,y+.5*w,{steps:8})
         await p.mouse.up()
       }else{
         const twice=await id('stopwatch-touch').count()||await id('color-target').count()
         await click(cta)
         if(await id('stopwatch-touch').count())await watch()
         if(twice)await click(cta)
       }
       await see(score)
       await click(cta)
     }
   }else if(game==='line'){
     const r=line.generate(...args), path=solveLine(r)
     for(let i=1;i<path.length;i++)await key('Arrow'+({1:'Right','-1':'Left',[r.cols]:'Down',[-r.cols]:'Up'})[path[i]-path[i-1]])
   }else if(game==='lasso'){
     for(const g of lasso.generate(...args).groups){
       for(const i of g.members)await click('tile-'+i)
       await click('lasso-pull')
       await id('lasso-pull').and(p.locator('[aria-disabled=true]')).or(id('results')).first().waitFor()
     }
   }else if(game==='lockpick'){
     await p.keyboard.type(lockpick.generate(...args).secrets[0])
     await key('Enter')
     await click('lockpick-continue')
   }else if(game==='top'){
     for(const turn of topTurns(top.generate(...args))){
       await key(turn.winner?'ArrowRight':'ArrowLeft')
       await see('top-next')
       await p.waitForFunction(t=>performance.now()-t>95,await p.evaluate(()=>performance.now()))
       await key('Enter')
       await id('top-next').waitFor({state:'hidden'})
     }
   }else if(game==='nobody'){
     await id('answer').fill('Emu')
     await key('Enter')
     await see('nobody-next')
     if(live)await p.waitForFunction(()=>document.querySelector('[data-testid=arena-marquee]')?.textContent==='76 hands')
     assert.equal(await p.locator('[data-testid^=seat-]').count(),76)
     await shot('hands')
     await key('Enter')
   }else if(game==='touchdown'){
     await key('ArrowRight')
     await click('touchdown-action')
     await see('distance')
     await click('touchdown-action')
   }else if(game==='scale'){
     await key('ArrowRight')
     await click('drop')
   }else if(game==='siege'){
     await see('choice-heavy')
     await key('2')
     await p.locator('[data-testid^=flash-]').waitFor()
     await p.clock.fastForward(62000)
     await see('siege-lobby')
     await click('siege-1')
   }
   if(game!=='siege'){
     await see('results')
     await shot('result')
     await click('retry')
   }
   await see(root)
   assert.deepEqual(errors,[])
   const sounds=await p.evaluate(()=>window.sounds)
   if(live)assert.ok(sounds>0,'no playback observed')
   else assert.equal(sounds,0,'sound in muted game')
   console.log('PASS',name,sounds,'audio starts')
 }catch(e){
   console.error('FAIL',name,e.message.slice(0,185),errors,(await p.locator('body').innerText()).slice(-115))
   failures.push(name)
   await shot('error')
 }finally{
   await p.unrouteAll({behavior:'ignoreErrors'})
   await p.context().close()
 }
}
try{
 for(let i=0;i<games.length;i+=2)await Promise.all(games.slice(i,i+2).map(play))
}finally{await browser.close()}
assert.deepEqual(failures,[])
