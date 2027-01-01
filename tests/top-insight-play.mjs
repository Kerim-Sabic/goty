// Solo challenges only. All answers entered through the visible UI.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {top,topName,topTurns,topValue} from '../packages/game-core/top.ts'
import {topInsight} from '../packages/game-core/topInsight.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8581/'
assert(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const before=process.argv.includes('--before')
const dir='.cache/quality/mesa/top-insight/'+new URL(base).port+(before?'-before':'')
await mkdir(dir,{recursive:true})
const clean=s=>s.replace(/[\s\u00ad]/gu,'')
const rows=[]
async function play(browser,width,height,locale,seed,miss){
 const round=top.generate(seed,'medium',locale,'endless')
 const turns=topTurns(round),picks=[]
 const tag=[browser.browserType().name(),width,locale,seed].join('-')
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,
   reducedMotion:miss?'reduce':'no-preference',serviceWorkers:'block'})
 await ctx.routeWebSocket('**/*',s=>s.close())
 await ctx.route('**/*',r=>new URL(r.request().url()).origin+'/'===base&&r.request().method()==='GET'?r.continue():r.abort())
 const p=await ctx.newPage(),id=k=>p.getByTestId(k)
 p.setDefaultTimeout(5000)
 const shot=name=>p.screenshot({path:dir+'/'+tag+'-'+name+'.png'})
 const errors=[]
 p.on('pageerror',()=>errors.push('page error'))
 async function inspect(k,button=false){
   const box=await id(k).evaluate(e=>{
     const b=e.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2
     let left=0,right=innerWidth,t=0,bottom=innerHeight
     for(let a=e.parentElement;a;a=a.parentElement){
       const r=a.getBoundingClientRect(),s=getComputedStyle(a)
       if(s.overflowX!=='visible'){left=Math.max(left,r.left);right=Math.min(right,r.right)}
       if(s.overflowY!=='visible'){t=Math.max(t,r.top);bottom=Math.min(bottom,r.bottom)}
     }
     const full=b.left>=left-1&&b.right<=right+1&&b.top>=t-1&&b.bottom<=bottom+1
     return {x,y,w:b.width,h:b.height,full,hit:e.contains(document.elementFromPoint(x,y)),
       overflow:Math.max(e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight)}
   })
   assert(box.full&&box.h>0&&box.overflow<=2,k+' '+JSON.stringify(box))
   if(button)assert(box.hit&&box.h>=44&&box.w>=44,k+' touch')
   return box
 }
 const tap=b=>p.touchscreen.tap(b.x,b.y)
 const frames=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true)))))
 try{
   await p.goto(base+'?game=top&mode=endless&difficulty=medium&seed='+seed+'&locale='+locale+(width===390?'':'&large=1'))
   await id('top-left').waitFor()
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   for(const [i,t] of turns.entries()){
     await id('top-left').waitFor()
     await frames()
     assert.equal(await id('top-insight').count(),0)
     assert.equal(await id('top-gap').count(),0)
     await inspect('top-question')
     await inspect('top-scope')
     await inspect('top-score')
     if(!before){
       const label=await id('top-score').evaluate(e=>e.previousElementSibling?.textContent)
       assert.equal(label,{en:'Score',bs:'Bodovi',hr:'Bodovi',sr:'Поени'}[locale])
     }
     const buttons=[]
     for(const side of [0,1]){
       const name='top-name-'+side
       assert.equal(clean(await id(name).innerText()),clean(topName(t.pair[side],locale)))
       await inspect(name)
       buttons.push(await inspect(side?'top-right':'top-left',true))
       assert.equal(await id('top-value-'+side).count(),Number(i>0&&turns[i-1].winner===side))
     }
     if(i===0)await shot('choice')
     const choice=miss?1-t.winner:t.winner
     picks.push(choice)
     if(i===1)await p.keyboard.press(choice?'ArrowRight':'ArrowLeft')
     else await tap(buttons[choice])
     await id('top-next').waitFor()
     const {text,tilt}=topInsight(round.kind,t,locale)
     if(!before){
       assert.equal(await id('top-insight').innerText(),text)
       assert(clean(await id('top-gap').innerText()).includes(clean(topValue(round.kind,t.gap))))
       await inspect('top-insight')
       await inspect('top-gap')
     }
     await inspect('top-feedback')
     await inspect('top-score')
     assert.equal(Number(await id('top-score').innerText()),miss?0:(i+1)*10)
     for(const s of [0,1]){
       assert.equal(clean(await id('top-value-'+s).innerText()),clean(topValue(round.kind,t.pair[s].value)))
       await inspect('top-name-'+s)
       await inspect('top-value-'+s)
     }
     if(!i||i===9){
       await p.waitForFunction(target=>{
         const b=document.querySelector('[data-testid=top-beam]')
         const m=new DOMMatrix(getComputedStyle(b).transform)
         return Math.abs(Math.atan2(m.b,m.a)*180/Math.PI-target)<.25
       },(t.winner?1:-1)*(before?11:tilt))
       await shot('reveal-'+i)
     }
     await tap(await inspect('top-next',true))
     if(miss)break
   }
   await p.waitForFunction(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history.length===1)
   const [game,actual,ms]=await p.evaluate(()=>{
     const r=JSON.parse(localStorage.getItem('witlands.journey.2')).save.history[0]
     return [r.game,r.score,r.ms]
   })
   const input={round,moves:{picks},elapsedMs:ms}
   assert.equal(game,'top')
   assert(top.validate(input))
   assert.equal(actual,top.score(input))
   assert.equal(actual,miss?0:100)
   assert.deepEqual(errors,[])
   rows.push(picks.length)
   console.log(tag,'picks',picks.length,'score',actual)
 }catch(e){
   await shot('error')
   console.error(tag,e.message.slice(0,200))
   process.exitCode=1
 }finally{await ctx.close()}
}
const engines=[chromium,webkit].filter(b=>!process.env.ENGINE||b.name()===process.env.ENGINE)
assert(engines.length)
for(const engine of engines){
 const browser=await engine.launch()
 try{
   await play(browser,390,844,'en',24,false)
   await play(browser,320,568,'bs',25,false)
   await play(browser,320,568,'hr',26,false)
   await play(browser,568,234,'sr',27,false)
   await play(browser,320,568,'sr',26,true)
   await play(browser,568,234,'hr',3,true)
   await play(browser,320,568,'sr',3,true)
   if(!before)for(const [lang,seed] of [['sr',567],['en',23],['bs',2171],['hr',2171]]){
     await play(browser,320,568,lang,seed,true)
   }
 }finally{await browser.close()}
}
assert.equal(rows.reduce((a,b)=>a+b,0),(before?43:47)*engines.length)
