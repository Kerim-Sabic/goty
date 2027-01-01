import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {canal} from '../packages/game-core/garden.ts'
import {solveLine} from '../packages/game-core/line.ts'
import {validBook,keepersEarned,built,stepOf} from '../packages/game-core/expedition.ts'
import {bridgeGuide} from '../src/bridgeGuide.ts'
import {wordsFor} from '../src/bridgeCopy.ts'
import {translate} from '../src/words.ts'

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const before=process.argv.includes('--before')
if(before)assert.equal(new URL(base).port,'8640')
const portrait={width:320,height:568},landscape={width:568,height:234}
const browser=await chromium.launch()
try{
for(const [locale,direct] of [['en',true],['hr',false],['sr',true],['bs',false]]){
 const t=wordsFor(locale),errors=[],observed=[]
 const ctx=await browser.newContext({viewport:portrait,isMobile:true,hasTouch:true,locale,serviceWorkers:'block',reducedMotion:'reduce'})
 await ctx.routeWebSocket('**/*',s=>s.close())
 await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
 const p=await ctx.newPage(),id=k=>p.getByTestId(k)
 const tap=async k=>{
   await id(k).waitFor()
   if(await id('network-notice').isVisible())await id('network-notice').tap()
   await id(k).tap()
 }
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>errors.push(e.message))
 const key='witlands.journey.2'
 const read=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
 const ready=async()=>{
   await id('plotPrevious').waitFor()
   if(await id('network-notice').isVisible())await id('network-notice').tap()
   await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))})
 }
 async function control(k,text,label=text){
   const el=id(k)
   await el.waitFor()
   assert.equal(await el.getAttribute('aria-label'),label,k+' accessible name')
   assert.equal(await el.getAttribute('role'),'button')
   const visual=(await el.innerText()).replace(/\s+/g,' ').trim()
   assert.ok(visual===text||k==='attack'&&visual.startsWith(text+' '),k+' '+visual+' expected '+text)
   const problem=await el.evaluate(e=>{
     const b=e.getBoundingClientRect()
     if(b.left<-.5||b.top<-.5||b.right>innerWidth+.5||b.bottom>innerHeight+.5||b.height<44||b.width<44)return ['bounds',b.toJSON()]
     if(!e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)))return ['center',b.toJSON()]
     for(const node of e.querySelectorAll('*')){
       // Only the explicitly linked description is nonvisual. Its text is checked in the AX tree.
       if(node.hidden&&node.id&&node.id===e.getAttribute('aria-describedby'))continue
       if(node.childElementCount||!node.textContent.trim())continue
       const r=node.getBoundingClientRect()
       if(node.scrollWidth>node.clientWidth+1||node.scrollHeight>node.clientHeight+1||r.left<b.left-1||r.right>b.right+1||r.top<b.top-1||r.bottom>b.bottom+1)return ['crop',node.textContent,r.toJSON(),b.toJSON()]
     }
   })
   assert.ok(!problem,k+' '+JSON.stringify(problem))
 }
 async function hub(next){
   await id('route-next').waitFor()
   const s=await read()
   assert.ok(validBook(s.bridge))
   assert.equal(bridgeGuide(s).next,next)
   await control('route-next',t(next))
 }
 async function reload(next){
   const s=await read(),b=s.bridge,g=bridgeGuide(s)
   await p.reload()
   await ready()
   assert.equal(g.next,next)
   assert.deepEqual((await read()).bridge,b)
   const title=t('bridge')+(b?' '+built(b)+'/3':'')
   const hint=before?t(built(b)===3?'visit':'title'):(b?title:t('title'))+' · '+g.label
   const primary=b?(before?t(built(b)===3?'visit':'continue'):g.label):translate(locale,'Play again')
   for(const size of [portrait,landscape]){
     await p.setViewportSize(size)
     await ready()
     await control('attack',primary)
     await control('map-expedition',title,hint)
     await tap('plotPrevious')
     await ready()
     await control('map-expedition',before||!b?title:g.compact,hint)
     await tap('plotNext')
   }
   await p.setViewportSize(portrait)
   await ready()
   if(b){
     await tap('attack')
     await hub(next)
     await tap('route-map')
     await ready()
   }
   await tap('plotPrevious')
   await tap('map-expedition')
   await hub(next)
   observed.push(next)
 }
 try{
   await p.goto(base)
   await id('drop').waitFor()
   await p.waitForFunction(k=>!!localStorage.getItem(k),key)
   await p.evaluate(([key,locale])=>{
     const j=JSON.parse(localStorage.getItem(key))
     j.save.locale=locale
     Object.assign(j.save.settings,{large:true,reduced:true})
     localStorage.setItem(key,JSON.stringify(j))
   },[key,locale])
   await p.reload()
   await tap('size-plus');await tap('drop');await id('map-canal').waitFor()
   const first=await read()
   await ready()
   await control('map-canal',t('pipBridge'))
   const session=await ctx.newCDPSession(p)
   const {root}=await session.send('DOM.getDocument')
   const {nodeId}=await session.send('DOM.querySelector',{nodeId:root.nodeId,selector:'[data-testid="map-canal"]'})
   const {nodes}=await session.send('Accessibility.getPartialAXTree',{nodeId})
   const offer=nodes.find(n=>n.role?.value==='button')
   assert.equal(offer.name.value,t('pipBridge'))
   if(!before){
     assert.equal(offer.description?.value,t('measure'))
     const scores=await session.send('DOM.querySelector',{nodeId:root.nodeId,selector:'[data-testid="map-scores"]'})
     const tree=await session.send('Accessibility.getPartialAXTree',{nodeId:scores.nodeId})
     const desc=tree.nodes.find(n=>n.role?.value==='button')?.description?.value
     assert.ok(desc&&desc!==offer.description.value&&desc.length>28,'dot explanation must be distinct and exposed')
   }
   console.log(locale,'survey AX description',offer.description?.value??'absent')
   await session.detach()
   await p.setViewportSize(landscape)
   await ready()
   await control('map-canal',t('pipBridge'))
   await p.setViewportSize(portrait)
   await ready()
   if(direct){
     await tap('map-canal');await tap('survey-plus');await tap('survey-back')
     await id('map').waitFor()
     assert.equal((await read()).bridge,undefined)
     await tap('map-canal');await tap('survey-lock')
     await control('survey-garden',t('garden'))
     await tap('survey-garden');await tap('pool-5')
     assert.match(await id('garden-count').innerText(),/^2\s*\//)
     await tap('garden-back');await hub('garden')
     await reload('garden')
     await tap('route-details')
     assert.equal(await id('route-comparison').innerText(),t('start'))
     await tap('route-next')
     await tap('route-next');await id('garden-board').waitFor()
     assert.match(await id('garden-count').innerText(),/^1\s*\//)
     for(const n of solveLine(canal).slice(1))await tap('pool-'+n)
     await id('garden-market').waitFor()
     await reload('festival')
     await tap('route-next');await tap('gift-koi')
     await reload('festival')
     await tap('route-next');await tap('gift-koi');await tap('market-place');await tap('market-done')
     await hub('chooseLook');await reload('chooseLook')
     await tap('route-next');await id('petal-wardrobe').waitFor();await tap('petal-back');await hub('chooseLook')
     const s=await read()
     assert.equal(stepOf(s.bridge),0)
     assert.ok(keepersEarned(s.bridge))
     assert.deepEqual([s.rounds,s.xp,s.scouts],[first.rounds,first.xp,first.scouts])
     await tap('route-survey');await tap('survey-next');await tap('survey-plus');await tap('survey-lock')
     await control('survey-garden',t('festival'))
     await tap('survey-back');await hub('chooseLook')
     const replay=await read()
     for(const k of ['steps','water','flower'])assert.deepEqual(replay.bridge[k],s.bridge[k])
     assert.equal(replay.rounds,s.rounds)
   }else{
     await reload('start')
     for(let i=1;i<=3;i++){
       await tap('route-next')
       if(i===2){
         await id('drop').waitFor()
         await p.getByRole('button',{name:translate(locale,'Back'),exact:true}).tap()
         await hub('next');assert.equal((await read()).rounds,2);await tap('route-next')
       }
       await tap('size-plus');await tap('drop')
       const next=['start','next','last','measure'][i]
       await hub(next)
       assert.equal(stepOf((await read()).bridge),i)
       await reload(next)
     }
     assert.ok(keepersEarned((await read()).bridge))
     await tap('route-next');await tap('survey-lock');await tap('survey-back');await hub('garden')
     assert.equal((await read()).rounds,4)
   }
   assert.deepEqual(errors,[])
   console.log(locale,observed.join(','))
 }catch(e){console.error((await p.locator('body').innerText()).slice(-350));throw e}
 finally{await ctx.close()}
}
}finally{await browser.close()}
