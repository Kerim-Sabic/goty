// Run against a disposable loopback guest export. No real services.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {readFileSync} from 'node:fs'
import {chain} from '../packages/game-core/scale.ts'
import {generateStaffTrial,nudge,size,trialScores,scaleTrial,STAFF_POOL} from '../packages/game-core/scaleTrial.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8351/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const key='witlands.journey.2',out='.cache/quality/mesa/staff/'+new URL(base).port+'/'
const profiles=[[320,568,'sr',1],[390,844,'en',256],[430,932,'bs',1232],[820,1060,'hr',443]]
const json=f=>JSON.parse(readFileSync(new URL('../art/'+f,import.meta.url)))
const bounds={...json('scale/anchors.json'),fridge:{pxWidth:338,pxHeight:687}}
for(const b of json('benchmarks/sizes.json'))bounds[b.id]={pxWidth:b.width,pxHeight:b.height}

async function run(browser,[width,height,locale,seed],seen){
 const mobile=width<600,sr=locale==='sr',tag=browser.browserType().name()+'-'+locale
 const ctx=await browser.newContext({viewport:{width,height},locale,hasTouch:mobile,isMobile:mobile,
   serviceWorkers:'block',reducedMotion:sr?'reduce':'no-preference'})
 const p=await ctx.newPage()
 p.setDefaultTimeout(9000)
 const calls=[],errors=[]
 let comparisons=0,maxError=0,minGap=Infinity
 let blocked='',drops=0
 p.on('pageerror',e=>errors.push(e.message))
 await ctx.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await ctx.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin+'/'!==base){errors.push('external request');return r.abort()}
   if(req.method()!=='GET'){
     const msg=u.pathname==='/_play'&&!u.search&&req.method()==='POST'?req.postDataJSON():null
     calls.push({op:msg&&Object.keys(msg).length===1?msg.op:u.pathname,at:performance.now()})
   }
   if(blocked&&u.pathname.includes('/scale/'+blocked+'.')&&u.pathname.endsWith('.webp')){
     drops++
     return r.abort('failed')
   }
   return r.continue()
 })
 const id=n=>p.getByTestId(n),tap=n=>mobile?id(n).tap():id(n).click()
 const save=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
 const shot=async n=>{
   await p.evaluate(async()=>{
     await document.fonts.ready
     await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))
     await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
   })
   await p.screenshot({path:out+tag+'-'+n+'.png'})
 }
 const rail=id('staff-rail')
 const reading=async()=>Number(await rail.getAttribute('aria-valuenow'))
 const ready=()=>p.waitForFunction(()=>{
   const img=document.querySelector('[data-testid="staff-object"] img')
   return img?.complete&&img.naturalWidth===768&&document.querySelector('[data-testid="staff-lock"]')?.getAttribute('aria-disabled')!=='true'
 })
 try{
   await p.goto(base)
   await id('drop').waitFor()
   await p.waitForFunction(k=>!!localStorage.getItem(k),key)
   await p.evaluate(([k,l])=>{
     const j=JSON.parse(localStorage.getItem(k))
     j.save.locale=l
     Object.assign(j.save.settings,{large:l!=='en',reduced:l==='sr',sound:false,music:false})
     localStorage.setItem(k,JSON.stringify(j))
   },[key,locale])
   await p.reload()
   await tap('drop')
   await tap('tab-Play')
   await tap('pick-scale')
   await tap('mode-endless')
   await id('staff-practice').waitFor()
   await shot('entry')
   const before=await save(),board=generateStaffTrial(seed)
   // A hosted guest refreshes even on the menu. Time this from the last boot
   // request with Node's clock, independent of the fixed puzzle seed.
   let lastHello=calls.findLast(c=>c.op==='hello')?.at
   calls.length=0
   await p.clock.setFixedTime(new Date(418*2**32+seed))
   await tap('staff-practice')
   await ready()
   assert.equal(await rail.locator('img').count(),0,'the ruler grip is drawn without a coin texture')
   await shot('start')
   if(process.env.STAFF_POLL){
     await p.waitForTimeout(12800)
     assert.ok(calls.length>=2,'exercise the hosted guest refresh')
   }
   const check=async(item,n)=>{
     await ready()
     assert.equal(await id('staff-index').innerText(),(n+1)+'/5')
     assert.equal(await reading(),item.start)
     assert.equal(await id('staff-results').count(),0)
     assert.equal(await p.locator('[data-testid^="staff-truth-"]').count(),0)
     const image=await id('staff-object').locator('img').getAttribute('src')
     assert.ok(image.includes('/scale/'+item.id+'.'),image)
     assert.equal(chain[item.piece].id,item.id)
     if(locale!=='en')assert.notEqual(await id('staff-name').innerText(),chain[item.piece].name)
     seen.add(item.piece)
     const errors=await id('staff-trial').evaluate(el=>{
       const issues=[]
       for(const b of el.querySelectorAll('[role="button"],[role="slider"]')){
         const r=b.getBoundingClientRect(),hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
         if(r.width<43.5||r.height<43.5||r.y<-.5||r.bottom>innerHeight+.5||r.x<-.5||r.right>innerWidth+.5||
           (!b.contains(hit)&&b.getAttribute('aria-disabled')!=='true'))issues.push([b.dataset.testid,r.toJSON()])
       }
       for(const d of el.querySelectorAll('div'))if(d.firstChild?.nodeType===3&&d.scrollWidth>d.clientWidth+1)issues.push(d.textContent)
       return issues
     })
     assert.deepEqual(errors,[])
   }
   const geometry=async item=>{
     const span=bounds[item.id][chain[item.piece].axis==='length'?'pxWidth':'pxHeight']
     const data=await p.evaluate(()=>{
       const box=k=>document.querySelector('[data-testid="staff-'+k+'"]')?.getBoundingClientRect()
       const rod=document.querySelector('[data-testid="staff-stick"]').firstElementChild.getBoundingClientRect()
       return {rod,obj:box('object'),stage:box('stage'),lens:box('detail')}
     })
     const {rod,obj,stage,lens}=data
     const d=bounds[item.id],base=obj.bottom-46*obj.height/768
     const visible={x:obj.x+(768-d.pxWidth)*obj.width/1536,y:base-d.pxHeight*obj.height/768}
     const current=await reading()
     maxError=Math.max(maxError,Math.abs(rod.height*current-obj.width*span/768))
     minGap=Math.min(minGap,visible.y-stage.y,rod.top-stage.y)
     comparisons++
     assert.ok(maxError<.15,item.id+' projection')
     assert.ok(Math.abs(rod.bottom-base)<.15,item.id+' ground')
     assert.ok(visible.y>=stage.y+8&&rod.top>=stage.y+8,item.id+' title')
     if(lens){
       const factor=Number((await id('staff-detail').innerText()).replace('×',''))
       assert.ok(Number.isInteger(factor)&&factor>=2&&factor*Math.min(rod.height,obj.width)<69)
       assert.ok(lens.bottom<=rod.top||lens.left>=rod.right||lens.right<=rod.left,item.id+' lens vs rod')
       assert.ok(lens.bottom<=visible.y||lens.left>=obj.right||lens.right<=visible.x,item.id+' lens vs image')
     }
   }
   const press=async key=>{await rail.focus();await p.keyboard.press(key)}
   const drag=async(n,dy,cancel)=>{
     const rect=await id(n).boundingBox()
     const x=rect.x+rect.width*.5,y=rect.y+rect.height*.5
     const v=await reading()
     await p.mouse.move(x,y)
     await p.mouse.down()
     assert.equal(await reading(),v)
     await p.mouse.move(x+(dy?0:-35),y-(dy?40:0),{steps:4})
     await p.waitForFunction(([dy,v])=>{
       const val=Number(document.querySelector('[data-testid="staff-rail"]').getAttribute('aria-valuenow'))
       return dy?val>v:val<v
     },[dy,v])
     if(cancel)await p.evaluate(()=>window.dispatchEvent(new Event('blur')))
     await p.mouse.up()
     if(cancel)assert.equal(await reading(),v)
   }
   const guesses=[]
   for(const [i,item] of board.items.entries()){
     if(i===1&&sr){
       await id('staff-error').waitFor()
       assert.ok(drops>0)
       assert.equal(await id('staff-lock').getAttribute('aria-disabled'),'true')
       await id('staff-lock').evaluate(e=>e.click())
       assert.equal(await id('staff-index').innerText(),'2/5')
       await shot('failed')
       blocked=''
       await tap('staff-retry')
     }
     await check(item,i)
     await geometry(item)
     if(i===0){
       await drag('staff-stage',true,true)
       await drag('staff-rail',false,false)
       await tap('staff-reset')
       assert.equal(await reading(),item.start)
       await tap('staff-plus')
       assert.equal(await reading(),nudge(item.start,1,false))
       await tap('staff-reset')
       assert.equal(await id('staff-fine').getAttribute('aria-pressed'),'false')
       await tap('staff-fine')
       assert.equal(await id('staff-fine').getAttribute('aria-pressed'),'true')
       await tap('staff-minus')
       assert.equal(await reading(),nudge(item.start,-1,true))
       await press('ArrowRight')
       assert.equal(await reading(),item.start)
       await press('ArrowUp')
       assert.equal(await reading(),nudge(item.start,1,true))
       await press('r')
       assert.equal(await reading(),item.start)
       await drag('staff-rail',false,false)
       await shot('fine')
       await press('f')
     }
     await press('End')
     assert.equal(await reading(),512)
     await geometry(item)
     if(item.id==='whale'||item.id==='tower')await shot(item.id+'-max')
     await press('Home')
     assert.equal(await reading(),.05)
     await geometry(item)
     if(!i)await shot('minimum')
     if(sr&&i===0){
       let last='object'
       for(let j=0;j<48;j++){
         const where=await id('staff-detail').count()?await id('staff-detail').locator('img').count()?'object':'rod':'none'
         if(where!==last){
           await geometry(item)
           await shot('threshold-'+where)
           last=where
           if(where==='rod')break
         }
         await press('PageUp')
       }
       assert.equal(last,'rod')
     }
     await press('r')
     if(i===0&&sr)blocked=board.items[1].id
     // Shoot for a mix of near, close and distant estimates with real keys.
     const targets=[1.1,1.37,1,.41,1.17]
     const target=size(item.piece)*targets[i]
     for(let j=0;j<60;j++){
       const v=await reading()
       if(Math.abs(Math.log2(target/v))<.13)break
       await press(target>v?'PageUp':'PageDown')
     }
     guesses.push(await reading())
     await geometry(item)
     if(i===0||sr)await shot('piece-'+i)
     if(mobile)await tap('staff-lock')
     else{
       await id('staff-lock').focus()
       await p.keyboard.press('Enter')
       const target=i===4?'staff-scroll':'staff-rail'
       await p.waitForFunction(t=>document.activeElement?.dataset.testid===t,target)
     }
   }
   await id('staff-results').waitFor()
   await shot('results')
   const input={round:board,moves:{guesses},elapsedMs:0}
   assert.ok(scaleTrial.validate(input))
   const scores=trialScores(board,guesses)
   assert.ok((await id('staff-score').innerText()).endsWith(' '+scaleTrial.score(input)+'/100'))
   const metres=t=>{
     const [amount,unit]=t.replace(',','.').split(' ')
     return Number((Number(amount)/(unit==='cm'?100:1)).toPrecision(3))
   }
   for(const [i,item] of board.items.entries()){
     await id('staff-card-'+i).scrollIntoViewIfNeeded()
     assert.equal(await id('staff-points-'+i).innerText(),scores[i]+'/100')
     assert.equal(metres(await id('staff-guess-'+i).innerText()),guesses[i])
     assert.equal(metres(await id('staff-truth-'+i).innerText()),Number(size(item.piece).toPrecision(3)))
   }
   await shot('last')
   await tap('staff-again')
   const next=generateStaffTrial(seed+1)
   await check(next.items[0],0)
   const endpoints=async item=>{
     await press('Home')
     await geometry(item)
     await press('End')
     await geometry(item)
     if(item.id==='tower')await shot('tower-max')
   }
   await endpoints(next.items[0])
   await id('staff-lock').dblclick({delay:18})
   await check(next.items[1],1)
   await endpoints(next.items[1])
   if(sr){
     assert.equal(next.items[1].id,'car')
     await press('r')
     // Find the nearest coarse value, then walk one lattice unit at a time.
     for(let j=0;j<54;j++){
       const v=await reading()
       if(Math.abs(Math.log2(3.47/v))<.13)break
       await press(v<3.47?'PageUp':'PageDown')
     }
     await press('f')
     for(let j=0;j<40;j++){
       const v=await reading()
       if(v===3.47)break
       await press(v<3.47?'ArrowRight':'ArrowLeft')
     }
     assert.equal(await reading(),3.47)
     assert.equal(await id('staff-reading').innerText(),'3,47 m')
     assert.equal(await id('staff-results').count(),0)
     await shot('fine-car')
   }
   await tap('staff-back')
   await id('staff-practice').waitFor()
   if(sr){
     await p.clock.setFixedTime(new Date(418*2**32+17))
     await tap('staff-practice')
     const postbox=generateStaffTrial(17).items[0]
     await check(postbox,0)
     await geometry(postbox)
     await shot('postbox')
     await tap('staff-back')
   }
   await id('staff-practice').waitFor()
   assert.deepEqual(await save(),before)
   assert.deepEqual(errors,[])
   for(const [i,c] of calls.entries()){
     // Only the original, payload-free refresh sequence may cross this boundary.
     assert.equal(c.op,i%2?'daily.status':'hello')
     if(i%2===0){
       assert.ok(c.at-lastHello>=11000,'unexpected refresh during practice')
       lastHello=c.at
     }
   }
   if(calls.length)console.log(tag,'background reads',calls.length)
   console.log(tag,scaleTrial.score(input),'median',comparisons,'projections',maxError.toFixed(4),'max error',minGap.toFixed(2),'gap PASS')
 }catch(e){
   console.error(tag,errors,await p.locator('body').innerText())
   await p.screenshot({path:out+tag+'-failure.png'})
   throw e
 }finally{await ctx.close()}
}
for(const engine of [chromium,webkit]){
 if(process.env.ENGINE&&engine.name()!==process.env.ENGINE)continue
 const browser=await engine.launch({args:engine===chromium?['--enable-unsafe-swiftshader']:[]})
 const seen=new Set()
 try{
   for(const profile of profiles){
     if(process.env.LANGS&&!process.env.LANGS.includes(profile[2]))continue
     await run(browser,profile,seen)
   }
   if(!process.env.LANGS)assert.deepEqual(seen,new Set(STAFF_POOL))
 }finally{await browser.close()}
}
