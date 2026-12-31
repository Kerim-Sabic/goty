import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {lasso,lassoSolution} from '../packages/game-core/lasso.ts'
import {line,solveLine} from '../packages/game-core/line.ts'
import {lockpick,lockpickLetters} from '../packages/game-core/lockpick.ts'
const timing=process.env.TIMING==='1'
const controls={chain:'drop',top:'top-right',touchdown:'touchdown-action',line:'line-board',lineDrag:'line-board',
  lasso:'tile-0',perfect:['circle-pad','slice-pad','stopwatch-touch','color-target','angle-pad'],nobody:'answer',lockpick:'key-a'}
const base=process.env.GAME_URL||'http://localhost:8137/'
const out='design-log/'+(process.argv[2]||'arcade-journey')
const driver=process.env.BROWSER==='webkit'?webkit:chromium
const browser=await driver.launch(driver===chromium?{args:['--enable-unsafe-swiftshader']}:undefined)
await mkdir(out,{recursive:true})
const issues=[],result={},width=Number(process.env.WIDTH||390),height=Number(process.env.HEIGHT||844)
async function trial(key,query,play) {
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,colorScheme:process.env.THEME||'light'})
 p.setDefaultTimeout(8900)
 const id=k=>p.getByTestId(k),tap=k=>id(k).tap(),frames=ms=>p.evaluate(ms=>new Promise(done=>{const now=performance.now();function frame(){if(performance.now()-now>=ms)done();else requestAnimationFrame(frame)}frame()}),ms)
 const shot=async(name,ms=180)=>{await frames(ms);await p.screenshot({path:out+'/'+name+'.png'})}
 const stored=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')))
 p.on('pageerror',e=>issues.push(key+' '+e.message.slice(0,165)))
 p.on('response',r=>{if(r.status()>=400)issues.push(key+' '+r.status()+' '+r.url().split('/').at(-1).slice(0,120))})
 await p.addInitScript(()=>{
   window.audible=[]
   const play=HTMLMediaElement.prototype.play
   HTMLMediaElement.prototype.play=function(...args){
     const q=play.apply(this,args)
     q?.then(()=>window.audible.push(['running',this.duration,this.loop])).catch(()=>{})
     return q
   }
   if(window.AudioBufferSourceNode){
    const old=AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start=function(...args){
      if(this.buffer)window.audible.push([this.context.state,this.buffer.duration,this.loop])
      return old.call(this,...args)
    }
   }
 })
 try{
  await p.goto(base+query,{waitUntil:'domcontentloaded'})
  await play({id,tap,p,shot,frames,stored})
  const hist=(await stored()).save.history
  const sounds=await p.evaluate(()=>window.audible.filter(x=>x[0]==='running').length)
  result[key]={last:hist[0],completed:hist.length,sounds}
  if(timing){
    // Measure the release through the next painted, enabled board. Include
    // the real local round-start request. Do not include driver tap latency.
    const box=await id('retry').boundingBox()
    assert.ok(box&&box.y>=0&&box.y+box.height<=height&&box.x>=0&&box.x+box.width<=width)
    await p.evaluate(control=>{
      document.addEventListener('pointerup',()=>{
        const start=performance.now()
        function check(){
          const el=document.querySelector([control].flat().map(name=>'[data-testid="'+name+'"]').join(','))
          if(!el||el.closest('[aria-disabled="true"],[disabled]')||el.getBoundingClientRect().height<=0){
            requestAnimationFrame(check);return
          }
          requestAnimationFrame(()=>{window.restartElapsed=performance.now()-start})
        }
        requestAnimationFrame(check)
      },{once:true,capture:true})
    },controls[key])
    await tap('retry')
    await p.waitForFunction(()=>window.restartElapsed>0)
    result[key].restartMs=Math.round(await p.evaluate(()=>window.restartElapsed))
    assert.equal((await stored()).save.history.length,hist.length)
    assert.ok(result[key].restartMs<400,'restart '+result[key].restartMs+'ms')
  }
  console.log(key,JSON.stringify(result[key]))
 }catch(e){issues.push(key+' '+e.message.slice(0,210));console.error(key,issues.at(-1),(await p.locator('body').innerText()).slice(-140));await shot('failure-'+key)}
 finally{await p.close()}
}
const tasks={
  chain:()=>trial('chain','',async({id,tap,p,shot,frames,stored})=>{
   await tap('drop');await id('map').waitFor()
   await frames(1160)
   await tap('attack')
   for(const [i,name] of ['TV','fridge','city car','blue whale','sky tower','moon'].entries()){
    await p.getByText('Size the '+name,{exact:true}).waitFor()
    await shot('chain-'+i,425)
    await tap('drop')
   }
   await id('retry').waitFor()
   assert.equal((await stored()).save.history.length,7)
   await tap('share');await id('moment-card').waitFor();await shot('chain-end')
   if(timing){await tap('moment-exit');await id('retry').waitFor()}
  }),
  nobody:()=>trial('nobody','?game=nobody&seed=25&locale=en&mode=endless',async({id,tap,shot})=>{
   await id('answer').fill('Kiwi')
   await tap('answer-submit');await id('nobody-next').waitFor()
   await shot('stadium',900);await tap('nobody-next');await id('retry').waitFor()
  }),
  lockpick:()=>trial('lockpick','?game=lockpick&seed=25&locale=en&mode=endless',async({id,tap,shot,stored})=>{
   const round=lockpick.generate(25,'easy','en','endless')
   for(const k of lockpickLetters(round.secrets[0],'en'))await tap('key-'+k)
   await tap('lockpick-try');await id('lockpick-continue').waitFor();await shot('opened')
   await tap('lockpick-continue');await id('retry').waitFor()
   assert.equal((await stored()).save.history[0].score,100)
  }),
  top:()=>trial('top','?game=top&seed=25',async({p,id,tap,shot,stored})=>{
   await id('top-right').waitFor();await shot('top')
   await tap('top-right');await id('top-next').waitFor();await shot('top-reveal',470);await tap('top-next')
   await id('retry').waitFor();assert.equal((await stored()).save.history[0].score,0)
   if(!timing){await tap('retry');await id('top-question').waitFor()}
  }),
  touchdown:()=>trial('touchdown','?game=touchdown&seed=1',async({p,id,tap,shot})=>{
   await id('globe').waitFor()
   await tap('zoom-in');await shot('globe',400);await tap('touchdown-action')
   await id('steering').waitFor()
   const a=await id('globe').boundingBox()
   await p.touchscreen.tap(a.x+a.width*.52,a.y+a.height*.43)
   await id('distance').waitFor();await shot('landing',1060);await tap('touchdown-action');await id('retry').waitFor()
  }),
  perfect:()=>trial('perfect','?game=perfect&seed=25',async({p,id,tap,shot,frames})=>{
   await id('stopwatch-touch').waitFor();await tap('perfect-cta');await shot('watch',950);await tap('perfect-cta')
   await id('perfect-craft-score').waitFor();await tap('perfect-cta');await id('slice-pad').waitFor()
   const a=await id('slice-pad').boundingBox()
   await p.mouse.move(a.x+2,a.y+a.height*.51);await p.mouse.down();await p.mouse.move(a.x+a.width-2,a.y+a.height*.49,{steps:17});await p.mouse.up()
   await id('perfect-craft-score').waitFor();await shot('slice')
   await tap('perfect-cta');await id('color-target').waitFor()
   await tap('perfect-cta');await id('color-mix').waitFor();await shot('color');await tap('perfect-cta')
   await id('perfect-craft-score').waitFor();await tap('perfect-cta');await id('retry').waitFor()
  }),
  lasso:()=>trial('lasso','?game=lasso&seed=25',async({p,id,tap,shot,stored})=>{
   const {pulls}=lassoSolution(lasso.generate(25,'easy','en','endless'))
   await id('lasso').waitFor()
   for(const [i,pull] of pulls.entries()){
    for(const n of pull)await tap('tile-'+n)
    if(i===1)await shot('lasso-roped')
    await tap('lasso-pull')
   }
   await id('retry').waitFor()
   await p.waitForFunction(()=>JSON.parse(localStorage.getItem('witlands.journey.2'))?.save?.atlas?.length>=4)
   assert.equal((await stored()).save.history[0].score,100)
  }),
  lineDrag:()=>trial('lineDrag','?game=line&mode=endless&seed=25',async({p,id,shot,stored})=>{
   const round=line.generate(25,'easy','en','endless'),solution=solveLine(round)
   const board=id('line-board')
   await board.waitFor()
   const box=await board.boundingBox(),pad=Math.round(box.width*62/1024),unit=Math.floor(box.width*900/1024)/round.cols
   const move=i=>p.mouse.move(box.x+pad+(i%round.cols+.5)*unit,box.y+pad+(Math.floor(i/round.cols)+.5)*unit,{steps:3})
   await move(solution[0]);await p.mouse.down()
   for(const n of [1,2,3,2,1])await move(solution[n])
   await id('line-progress').getByText('2 / 25',{exact:true}).waitFor()
   for(let n=2;n<solution.length;n++){
    await move(solution[n])
    if(n===12)await shot('line-drag')
   }
   await p.mouse.up()
   await id('retry').waitFor()
   assert.equal((await stored()).save.history[0].score,100)
  }),
  line:()=>trial('line','?game=line&mode=endless&seed=25',async({p,id,shot,stored})=>{
   const round=line.generate(25,'easy','en','endless'),solution=solveLine(round)
   await id('line').waitFor()
   for(let i=1;i<solution.length;i++){
    const d=solution[i]-solution[i-1]
    await p.keyboard.press(d===1?'ArrowRight':d===-1?'ArrowLeft':d>0?'ArrowDown':'ArrowUp')
    if(i===15)await shot('line')
   }
   await id('retry').waitFor()
   assert.equal((await stored()).save.history[0].score,100)
  })
}
try{
 const requested=(process.env.GAMES||Object.keys(tasks).join(' ')).split(' ')
 const queue=requested.map(name=>tasks[name])
 async function run(){while(queue.length)await queue.shift()()}
 if(timing)await run()
 else await Promise.all([run(),run()])
 await writeFile(out+'/summary.json',JSON.stringify({result,issues},null,2))
 assert.deepEqual(issues,[])
}finally{await browser.close()}
