import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import panels from '../content/top/panels.json' with {type:'json'}
import {top,topKinds,topMark,topName,topScope,topTurns,topValue} from '../packages/game-core/top.ts'

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const clean=s=>s.replace(/[\s\u00ad·]/gu,'')
const guests=[['en',1000,800],['sr',568,234],['hr',320,568],['bs',390,844]]
const byValue=(a,b)=>a.value-b.value
const distinct=(a,b)=>a.value!==b.value&&guests.every(([l])=>topMark(a,l)!==topMark(b,l))
// Reconstruct legal slots and continuations from the published facts alone.
function legal(pool,[a,b]){
 if(!distinct(a,b))return false
 const bins=new Set()
 for(const f of pool)if(distinct(a,f)&&distinct(b,f)){
   bins.add(Number(f.value>a.value)+Number(f.value>b.value))
   if(bins.size===3)return true
 }
 return false
}

async function play(browser,[locale,width,height]){
 const tag=browser.browserType().name()+' '+locale,keys=locale==='en'
 const ctx=await browser.newContext({locale,viewport:{width,height},isMobile:!keys,hasTouch:true,
   serviceWorkers:'block',reducedMotion:locale==='bs'?'no-preference':'reduce'})
 const p=await ctx.newPage(),id=k=>p.getByTestId(k),tap=k=>id(k).tap()
 const text=async k=>clean(await id(k).innerText())
 const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')))
 const name=f=>clean(topName(f,locale))
 const scope=async k=>{
   const s=await text(k)
   const kind=topKinds.find(t=>clean(topScope[t][locale])===s)
   assert.ok(kind,s)
   return kind
 }
 p.setDefaultTimeout(9000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await ctx.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await ctx.route('**/*',async r=>{
   const req=r.request()
   if(req.method()!=='GET'||new URL(req.url()).origin+'/'!==base){errors.push(req.method());return r.abort()}
   if(req.resourceType()!=='document')return r.continue()
   const response=await r.fetch({maxRedirects:0})
   return r.fulfill({response,body:(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')})
 })
 const pick=async()=>{for(const k of ['tab-Play','pick-top','mode-endless'])await tap(k)}
 async function loss(){
   const previous=(await save()).save
   await tap('launch');await id('top-left').waitFor()
   const kind=await scope('top-scope'),pair=[]
   for(const i of [0,1]){
     const title=await text('top-name-'+i)
     const fact=panels[kind].find(f=>name(f)===title)
     assert.ok(fact,title)
     pair.push(fact)
     assert.equal(await id('top-value-'+i).count(),0)
   }
   const leftWins=kind==='birth'?pair[0].value<pair[1].value:pair[0].value>pair[1].value
   await tap(leftWins?'top-right':'top-left')
   await id('top-next').waitFor()
   for(const [i,f] of pair.entries())assert.equal(await text('top-value-'+i),clean(topValue(kind,f.value)))
   assert.equal(await text('top-score'),'0')
   await tap('top-next');await id('result-score').waitFor()
   const current=(await save()).save,h=current.history[0]
   assert.equal(current.rounds,previous.rounds+1)
   assert.equal(current.history.length,previous.history.length+1)
   assert.equal(h.game,'top');assert.equal(h.mode,'endless');assert.equal(h.score,0)
   const r=top.generate(h.seed,'easy',locale,'endless')
   assert.deepEqual(topTurns(r)[0].pair,pair)
   assert.equal(current.atlas.filter(c=>c.id.startsWith('top-')).length,2)
   await tap('result-return');await pick()
   return {kind,pair}
 }
 const words={
   en:['Card','Next','New set','Correct','Your pick','Lower','Between','Higher','Earlier','Later'],
   sr:['Карта','Даље','Нов сет','Тачно','Твој избор','Мање','Између','Више','Раније','Касније'],
   hr:['Karta','Dalje','Novi set','Točno','Tvoj izbor','Manje','Između','Više','Ranije','Kasnije'],
   bs:['Karta','Dalje','Novi set','Tačno','Tvoj izbor','Manje','Između','Više','Ranije','Kasnije']
 }[locale]
 const [step,next,reset,correct,picked,low,mid,high,early,late]=words
 const press=k=>keys?id(k).press('Enter'):tap(k)
 // Measure the published double-activation guards from the observed transition.
 const guard=ms=>p.evaluate(ms=>new Promise(done=>{
   const start=performance.now()
   function frame(){if(performance.now()-start>=ms)done(true);else requestAnimationFrame(frame)}
   requestAnimationFrame(frame)
 }),ms)
 async function rotate(){
   const v=p.viewportSize().width===568?{width:320,height:568}:{width:568,height:234}
   await p.setViewportSize(v)
   await p.waitForFunction(({width,height})=>{
     const r=document.querySelector('[data-testid=top-gap]')?.getBoundingClientRect()
     return r&&r.width===width&&r.height===height
   },v)
 }
 async function fit(k,button=false){
   const problem=await id(k).evaluate((e,button)=>{
     const b=e.getBoundingClientRect()
     if(b.left<-.5||b.top<-.5||b.right>innerWidth+.5||b.bottom>innerHeight+.5)return b.toJSON()
     if(button&&(b.width<43.9||b.height<43.9||!e.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2))))return 'hit'
     if(e.scrollHeight>e.clientHeight+2||e.scrollWidth>e.clientWidth+2)return 'overflow '+e.innerText
   },button)
   assert.ok(!problem,k+' '+JSON.stringify(problem))
 }
 const [years,gap,past,entry]={
   en:['yr','Difference','Your last pair','Find the gap · Practice'],
   bs:['god.','Razlika','Tvoj zadnji par','Nađi mjesto · Vježba'],
   hr:['god.','Razlika','Tvoj zadnji par','Nađi mjesto · Vježba'],
   sr:['год.','Разлика','Твој последњи пар','Нађи место · Вежба']
 }[locale]
 async function focused(k){
   if(keys)assert.equal(await p.evaluate(()=>document.activeElement?.dataset.testid),k,'keyboard focus')
 }
 async function trip(prior){
   const initial=await save()
   assert.equal(await id('gap-entry').getAttribute('aria-label'),entry)
   await press('gap-entry')
   await id('top-gap').waitFor()
   await focused('gap-back')
   const kind=await scope('gap-scope'),deck=panels[kind]
   const value=n=>clean(topValue(kind,n))
   const labels=kind==='birth'?[early,mid,late]:[low,mid,high]
   if(prior)assert.equal(kind,prior.kind)
   const used=new Set(prior?.pair.map(f=>f.value))
   const free=()=>deck.filter(f=>!used.has(f.value))
   const trace=[]
   let carry,previous
   for(let n=1;n<=3;n++){
     await id('gap-target').waitFor()
     await guard(220)
     if(n>1)await focused('gap-slot-0')
     const targetText=await text('gap-target')
     const target=deck.find(f=>name(f)===targetText)
     assert.ok(target&&!used.has(target.value),targetText)
     const anchors=[]
     for(const j of [0,1]){
       const s=await text('gap-anchor-'+j)
       const card=deck.find(f=>s.includes(name(f))&&s.includes(value(f.value)))
       assert.ok(card,s)
       anchors.push(card)
     }
     assert.ok(anchors[0].value<anchors[1].value&&legal(free(),anchors))
     if(carry){
       assert.ok(anchors.includes(carry))
       const preferred=previous.find(f=>legal(free(),[carry,f]))
       if(preferred)assert.ok(anchors.includes(preferred))
     }else if(prior){
       const retained=anchors.filter(f=>prior.pair.includes(f))
       if(legal(free(),prior.pair))assert.equal(retained.length,2)
       else if(prior.pair.some(f=>free().some(b=>legal(free(),[f,b]))))assert.equal(retained.length,1)
     }
     const ordered=[...anchors,target].sort(byValue),answer=ordered.indexOf(target)
     assert.ok(anchors.every(f=>distinct(f,target)))
     const checkQuestion=async()=>{
       assert.equal(await text('gap-step'),clean(step+n))
       assert.equal(await scope('gap-scope'),kind)
       assert.equal(await text('gap-target'),name(target))
       assert.equal(await id('gap-review').count(),0)
       assert.equal(await id('gap-verdict').count(),0)
       const root=id('top-gap')
       assert.ok(await root.evaluate(e=>[e,...e.querySelectorAll('*')].every(node=>
         node.getAttributeNames().every(a=>!/^data-.*(seed|answer|correct)/.test(a)))))
       const visible=await text('top-gap'),spoken=clean(await root.ariaSnapshot())
       for(const s of [visible,spoken])assert.ok(!s.includes(value(target.value)),s)
       for(const k of ['gap-step','gap-scope','gap-target'])await fit(k)
       for(const [i,f] of anchors.entries()){
         const row=await text('gap-anchor-'+i)
         assert.ok(row.includes(name(f))&&row.includes(value(f.value)),row)
         await fit('gap-anchor-'+i)
       }
       for(const [i,label] of labels.entries()){
         const k='gap-slot-'+i
         assert.ok((await text(k)).includes(label))
         const [a,b]=anchors.map(f=>topValue(kind,f.value))
         const bounds=[a,a+' – '+b,b][i]
         assert.equal(await id(k).getAttribute('aria-label'),label+' · '+bounds)
         const hint=await id(k).evaluate(e=>document.getElementById(e.getAttribute('aria-describedby'))?.textContent??'')
         assert.equal(hint,n===1&&prior&&legal(free(),prior.pair)?past:'')
         await fit(k,true)
       }
       await fit('gap-back',true)
     }
     const choices=n===1?[0,1,2]:[(answer+1)%3,answer]
     for(const [idx,choice] of choices.entries()){
       if(idx){await id('gap-target').waitFor();await guard(220);await focused('gap-slot-0')}
       await checkQuestion()
       if(locale==='sr'&&prior&&n===1&&idx===1){await rotate();await guard(40);await checkQuestion()}
       if(keys)await p.keyboard.press(String(choice+1))
       else await tap('gap-slot-'+choice)
       await id('gap-review').waitFor()
       if(locale==='sr'&&prior&&n===1&&idx===1)await rotate()
       await guard(360)
       await focused('gap-next')
       const verdict=choice===answer?correct:picked+' · '+labels[choice]+' → '+labels[answer]
       const delta=i=>{
         const d=topValue(kind,ordered[i+1].value-ordered[i].value)
         return kind==='birth'?d+' '+years:kind==='mass'?d:'+'+d
       }
       const rows=ordered.map((f,i)=>[topName(f,locale),topValue(kind,f.value),...(i===2?[]:[gap+' '+delta(i)])].join(', '))
       assert.equal(await id('gap-review').getAttribute('aria-label'),[verdict,...rows].join('. '))
       assert.equal(await id('gap-review').getAttribute('aria-live'),'polite')
       await p.waitForFunction(()=>['gap-verdict','gap-distance-0','gap-distance-1'].every(k=>{
         for(let e=document.querySelector('[data-testid="'+k+'"]');e;e=e.parentElement)
           if(Number(getComputedStyle(e).opacity)<.99)return false
         return true
       }))
       assert.equal(await text('gap-verdict'),clean(verdict))
       await fit('gap-verdict')
       for(const [i,f] of ordered.entries()){
         const k='gap-placed-'+i,s=await text(k)
         assert.ok(s.includes(name(f))&&s.includes(value(f.value)),s)
         await fit(k)
         if(i<2){
           const d='gap-distance-'+i
           assert.equal(await text(d),clean(delta(i)))
           await fit(d)
         }
       }
       await fit('gap-next',true);await fit('gap-retry',true)
       assert.deepEqual(await save(),initial)
       if(idx+1<choices.length)await press('gap-retry')
     }
     trace.push(answer)
     ordered.forEach(f=>used.add(f.value))
     carry=target;previous=anchors
     const more=n<3&&[...anchors,...free()].some(f=>legal(free(),[target,f]))
     assert.equal(await text('gap-next'),clean(more?next:reset))
     await press('gap-next')
     await id('gap-target').waitFor()
     if(!more){
       assert.equal(await text('gap-step'),clean(step+1))
       break
     }
   }
   if(keys)await p.keyboard.press('Escape')
   else await tap('gap-back')
   await id('gap-entry').waitFor()
   await focused('gap-entry')
   assert.deepEqual(await save(),initial)
   console.log(tag,prior?'loss':'fresh',kind,trace.join(','),'unchanged')
 }
 try{
   await p.goto(base+'?locale='+locale+(keys?'':'&large=1'))
   await tap('size-plus');await tap('drop');await pick()
   for(const mode of ['daily','duel','war']){
     await tap('mode-'+mode)
     assert.equal(await id('mode-'+mode).getAttribute('aria-pressed'),'true')
     assert.equal(await id('gap-entry').count(),0)
   }
   await tap('mode-endless')
   await trip()
   const prior=await loss()
   console.log(tag,prior.kind,prior.pair.map(f=>f.en))
   await trip(prior)
   assert.deepEqual(errors,[])
 }catch(e){console.log(tag,(await p.locator('body').innerText()).slice(-520));throw e}
 finally{await ctx.close()}
}
for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{for(const guest of guests)await play(browser,guest)}
 finally{await browser.close()}
}
