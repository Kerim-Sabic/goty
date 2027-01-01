import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {startVolley,playVolley,volleyReview,volleyCost} from '../packages/game-core/lastVolley.ts'
import {neighbors,SIEGE_MS} from '../packages/game-core/siege.ts'
import {translate} from '../src/words.ts'
import specimens from '../art/benchmarks/sizes.json' with {type:'json'}

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const clean=s=>s.replace(/\s+/g,' ').trim()
const actions=['light','heavy','shield']
const guests=[
 ['en',390,844,false,false],
 ['sr',568,234,true,true],
 ['hr',320,568,true,false],
 ['bs',360,740,false,true],
]
const plans=[
 [['heavy'],['light','light']],
 [['shield','light'],['heavy']],
 [['heavy','heavy'],['light','heavy']],
]

function line(path){
 if(path.length===9)return path
 for(let i=0;i<9;i++)if(!path.includes(i)&&neighbors(i,path.at(-1))){
   const solved=line([...path,i])
   if(solved)return solved
 }
}

async function journey(browser,[locale,width,height,large,reduced]){
 const tag=browser.browserType().name()+' '+locale
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,locale,
   reducedMotion:reduced?'reduce':'no-preference',serviceWorkers:'block'})
 const p=await ctx.newPage(),id=k=>p.getByTestId(k)
 const text=async k=>clean(await id(k).innerText())
 const frame=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
 const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')))
 const errors=[],results=[]
 const [light,heavy,shield,hit,blocked,guarded,saved,late,previousLabel,win,loss,draw]=locale==='en'
   ?['Light','Heavy','Shield','Direct hit','Blocked','Shield up','Your shield stopped the shot','Too late','Before','Victory!','Defeat','Draw']
   :locale==='sr'
     ?['Лаки','Тешки','Штит','Погодак','Блокирано','Штит је ту','Твој штит је зауставио хитац','Прекасно','Пре','Победа!','Пораз','Нерешено']
     :['Laki','Teški','Štit','Pogodak','Blokirano','Štit je tu','Tvoj štit je zaustavio hitac','Prekasno','Prije','Pobjeda!','Poraz','Neriješeno']
 const name=a=>({light,heavy,shield})[a]
 const seconds=ms=>String(Math.round(ms/10)/100).replace('.',locale==='en'?'.':',')+' s'
 async function walls(s){
   for(const side of [0,1])assert.equal(await text('volley-wall-'+side),String(s.hp[side]))
   assert.equal(await text('volley-time'),seconds(SIEGE_MS-s.at))
 }
 async function report(r,prior){
   const copy=await text('volley-review')
   assert.ok(copy.startsWith(({win,loss,draw})[r.outcome]),copy)
   for(const e of r.shots){
     const result=e.result==='shield'?guarded:e.result==='blocked'?blocked:hit+' −'+e.damage
     assert.ok(copy.includes(name(e.action)+' · '+result),copy)
   }
   for(const e of r.blocks)assert.ok(copy.includes(saved+' · '+name(e.action)),copy)
   if(r.late)assert.ok(copy.includes(name(r.late)+' · '+late+' · '+seconds(volleyCost(r.late))),copy)
   if(prior){
     const history=prior.shots.map(e=>name(e.action))
     if(prior.late)history.push(name(prior.late))
     assert.ok(copy.includes(previousLabel+' · '+history.join(' → ')),copy)
   }
 }
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>errors.push(e.message))
 await ctx.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await ctx.route('**/*',async r=>{
   const req=r.request()
   if(req.method()!=='GET'||new URL(req.url()).origin+'/'!==base){
     errors.push(req.method()+' '+req.resourceType())
     return r.abort()
   }
   if(req.resourceType()!=='document')return r.continue()
   const response=await r.fetch({maxRedirects:0})
   const body=(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')
   return r.fulfill({response,body})
 })
 const enabled=k=>p.locator('[data-testid="'+k+'"]:not([aria-disabled=true]):not([disabled])').waitFor()
 async function press(k,keys=false){
   await enabled(k)
   if(keys){
     await id(k).focus()
     assert.ok(await id(k).evaluate(e=>e===document.activeElement),k)
     await p.keyboard.press('Enter')
   }else await id(k).tap()
 }
 async function fit(k){
   const issue=await id(k).evaluate(e=>{
     const b=e.getBoundingClientRect()
     if(!b.width||!b.height||b.top<-.5||b.bottom>innerHeight+.5||b.left<-.5||b.right>innerWidth+.5)return ['bounds',b.toJSON()]
     if(e.getAttribute('role')==='button'){
       if(!e.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)))return ['covered']
       if(!e.getAttribute('aria-label')?.trim()&&!e.innerText.trim())return ['unnamed']
     }
     if(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1)return ['crop',e.innerText]
   })
   assert.ok(!issue,k+' '+JSON.stringify(issue))
 }
 async function settled(){
   await p.waitForFunction(()=>{
     const r=document.querySelector('[data-testid="volley-practice"]')?.getBoundingClientRect()
     return r&&Math.abs(r.height-innerHeight)<1&&Math.abs(r.width-innerWidth)<1
   })
   await frame()
 }
 async function rotate(){
   const v=p.viewportSize()
   await p.setViewportSize(v.width>v.height?{width:320,height:568}:{width:568,height:234})
   await settled()
 }
 async function solve(f,keys){
   await id('flash-'+f.kind).waitFor()
   await fit('siege-prompt')
   assert.equal(await id('siege-remaining').count(),0)
   if(f.kind==='scale'){
     const correct=Math.round(specimens.find(x=>x.id===f.item).meters*100)
     assert.equal(parseInt(await text('scale-guess')),f.cm[0],'previous guess leaked into replay')
     for(let i=0;i<f.cm.length&&parseInt(await text('scale-guess'))!==correct;i++)await press('more',keys)
     assert.equal(parseInt(await text('scale-guess')),correct)
     await press('submit',keys)
     return correct
   }
   if(f.kind==='nobody'){
     const names=await Promise.all(f.words.map((_,i)=>text('word-'+i)))
     assert.equal(new Set(names).size,(f.words.length+1)/2)
     const index=names.findIndex(n=>names.indexOf(n)===names.lastIndexOf(n))
     assert.ok(index>=0)
     await press('word-'+index,keys)
     return index
   }
   if(f.kind==='touchdown'){
     const track=id('drop-track')
     assert.ok((await text('siege-prompt')).includes(f.target+'%'))
     if(keys){
       await track.focus()
       let d=f.target-50
       while(d){
         const step=Math.abs(d)>=5?5:1
         await p.keyboard.press((step===5?'Shift+':'')+(d>0?'ArrowRight':'ArrowLeft'))
         d-=Math.sign(d)*step
       }
     }else{
       await track.scrollIntoViewIfNeeded()
       const b=await track.boundingBox()
       await p.touchscreen.tap(b.x+b.width*f.target/100,b.y+b.height/2)
     }
     const v=parseInt(await text('drop-value'))
     assert.ok(Math.abs(f.target-v)<=f.tolerance)
     await press('submit',keys)
     return v
   }
   assert.equal(f.kind,'line')
   for(const [i,n] of f.path.entries())assert.equal(await text('cell-'+n),String(i+1))
   const path=line(f.path).slice(f.path.length)
   for(const n of path)await press('cell-'+n,keys)
   return path
 }
 async function ready(i,s){
   await enabled('volley-heavy')
   assert.equal((await text('volley-stage')).replace(/\s/g,''),(i+1)+'/3')
   if(s.at===startVolley(i).at){
     const clue=(await text('volley-scout')).replaceAll(',','.')
     const numbers=(clue.match(/\d+(?:\.\d+)?/g)??[]).map(Number)
     assert.deepEqual(numbers,[[30,32],[4,2.72],[2.51,4.22]][i])
     await fit('volley-scout')
   }
   const time=await text('volley-time')
   await walls(s)
   for(const a of actions){
     const key='volley-'+a,label=await id(key).getAttribute('aria-label')
     assert.ok(clean(label).startsWith(name(a)+' · '+seconds(volleyCost(a))),label)
     assert.equal(label.includes(late),volleyCost(a)>=SIEGE_MS-s.at)
   }
   for(const k of ['back',...actions])await fit('volley-'+k)
   return time
 }
 try{
   await p.goto(base+'?locale='+locale+(large?'&large=1':''))
   await press('size-plus');await press('drop');await id('plotNext').waitFor()
   await press('tab-Crew')
   await p.getByRole('button',{name:translate(locale,'Siege'),exact:true}).tap()
   await id('siege-lobby').waitFor()
   assert.equal(await id('live-1').count(),0)
   const initial=await save()
   const lobby=await text('siege-lobby')
   assert.equal(initial.save.locale,locale)
   await press('siege-volley',locale==='en')
   await id('volley-practice').waitFor()
   assert.equal(await id('siege').count(),0)
   assert.equal(await id('siege-lobby').count(),0)
   // Hold Enter across the transition to the flash, then leave mid-question.
   // The repeated key must not submit the default answer or reopen the drill.
   await ready(0,startVolley(0))
   await id('volley-heavy').focus()
   await p.keyboard.down('Enter')
   await id('flash-scale').waitFor()
   await p.keyboard.down('Enter');await p.keyboard.up('Enter')
   const original=await text('scale-guess')
   await press('more')
   const guess=await text('scale-guess')
   assert.notEqual(guess,original)
   await rotate()
   assert.equal(await text('scale-guess'),guess,'lost the active measurement on rotation')
   await press('volley-back')
   await id('siege-lobby').waitFor()
   assert.deepEqual(await save(),initial)
   await p.setViewportSize({width,height});await frame()
   await press('siege-volley')
   for(const [i,attempts] of plans.entries()){
     let previous
     for(const [attempt,plan] of attempts.entries()){
       let s=startVolley(i)
       const keys=locale==='en'&&attempt===0
       const time=await ready(i,s)
       if(i===0&&!attempt){
         await rotate()
         assert.equal(await ready(i,s),time)
         await p.setViewportSize({width,height});await settled()
       }
       for(const [turn,action] of plan.entries()){
         if(turn)await ready(i,s)
         const seq=s.players[0].seq
         s=playVolley(s,{type:'choose',seq,action})
         if(keys&&i>0)await p.keyboard.press(String(1+actions.indexOf(action)))
         else await press('volley-'+action,keys)
         if(s.ended)break
         const f=s.players[0].round.flash
         const value=await solve(f,keys)
         s=playVolley(s,{type:'answer',seq:seq+1,value})
       }
       const r=volleyReview(s)
       assert.ok(r)
       await id('volley-review').waitFor()
       await fit('volley-hp')
       await fit('volley-next')
       await fit('volley-retry')
       const numbers=async k=>(await text(k)).match(/\d+/g)?.map(Number)
       assert.deepEqual(await numbers('volley-hp'),r.hp)
       if(previous)assert.deepEqual(await numbers('volley-previous'),previous.hp)
       else assert.equal(await id('volley-previous').count(),0)
       await walls(s)
       await report(r,previous)
       if(i===1&&!attempt){
         assert.equal(r.blocks[0].action,'heavy')
         assert.equal(r.shots[1].result,'blocked')
       }
       if(i===2&&!attempt)assert.equal(r.late,'heavy')
       previous=r
       results.push(r.hp.join('-'))
       assert.deepEqual(await save(),initial,'practice changed journey')
       if(keys){
         await id('volley-retry').focus()
         await p.keyboard.down('Enter')
         await p.keyboard.down('Enter')
         await p.keyboard.up('Enter')
       }else await press(attempt?'volley-next':'volley-retry')
     }
   }
   await ready(0,startVolley(0))
   // Repeated shortcut with the key held must leave just one outstanding prompt.
   await p.keyboard.down('2')
   await p.keyboard.down('2');await p.keyboard.up('2')
   await id('flash-scale').waitFor()
   assert.equal(await id('volley-review').count(),0)
   await p.keyboard.press('Escape')
   await id('siege-lobby').waitFor()
   assert.equal(await text('siege-lobby'),lobby)
   assert.deepEqual(await save(),initial)
   assert.deepEqual(errors,[])
   console.log(tag,results.join(' '),'unchanged')
 }catch(e){
   console.error(tag,(await p.locator('body').innerText()).slice(-480))
   throw e
 }finally{await ctx.close()}
}
// Optional narrow reruns still play every scenario and comparison.
const selected=guests.filter(([locale])=>!process.env.VOLLEY_LOCALE||locale===process.env.VOLLEY_LOCALE)
assert.ok(selected.length)
for(const engine of [chromium,webkit]){
 if(process.argv.includes('--webkit')&&engine!==webkit)continue
 const browser=await engine.launch()
 try{for(const guest of selected)await journey(browser,guest)}
 finally{await browser.close()}
}
