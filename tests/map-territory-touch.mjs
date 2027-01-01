// Run against a private, loopback Expo web export. All saves are in fresh guest
// contexts. Only the real UI can spend a banner, reveal a hex or win a round.
import {chromium,webkit} from 'playwright'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {attackTicket,nextHex} from '../packages/game-core/world.ts'
import {chain,scale} from '../packages/game-core/scale.ts'

const base=new URL(process.env.GAME_URL??'http://127.0.0.1:8191/')
assert.equal(base.hostname,'127.0.0.1')
assert.equal(base.protocol,'http:')
const engine=process.env.BROWSER==='webkit'?webkit:chromium
const out='.cache/territory/proof-'+engine.name()
await mkdir(out,{recursive:true})
const browser=await engine.launch(engine===chromium?{args:['--enable-unsafe-swiftshader']}:undefined)

async function check(width,height,locale,still){
 const errors=[]
 const p=await browser.newPage({viewport:{width,height},isMobile:width<800,hasTouch:true,locale,
   colorScheme:still?'dark':'light',reducedMotion:still?'reduce':'no-preference'})
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>errors.push(e.message.slice(0,120)))
 // WebKit routes the renderer's same-origin blob through Playwright too.
 await p.route('**/*',r=>new URL(r.request().url()).origin===base.origin?r.continue():r.abort())
 const id=k=>p.getByTestId(k),tap=k=>id(k).tap(),key=width+'-'+locale
 const store=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')))
 const shot=name=>p.screenshot({path:out+'/'+key+'-'+name+'.png'})
 const frames=ms=>p.evaluate(ms=>new Promise(resolve=>{
   const start=performance.now()
   function frame(t){if(t-start>=ms)resolve(true);else requestAnimationFrame(frame)}
   requestAnimationFrame(frame)
 }),ms)
 const selected=()=>p.locator('[data-testid^=plot-][aria-pressed=true]').getAttribute('data-testid')
 const walk=async (n)=>{
   const plot=id('plot-'+n),box=await plot.boundingBox()
   await p.touchscreen.tap(box.x+box.width/2,box.y+box.height*.3)
   await p.locator('[data-testid=plot-'+n+'][aria-pressed=true]').waitFor()
 }
 const verifyHits=async (kind,count)=>{
   const misses=await p.evaluate(kind=>[...document.querySelectorAll('[data-testid^='+kind+'-]')].flatMap(el=>{
     const {x,y,width,height}=el.getBoundingClientRect(),want=el.dataset.testid.split('-')[1]
     const tests=kind==='score'?[.15,.5,.85]:[.5]
     return tests.flatMap(v=>{
       const target=document.elementFromPoint(x+width*v,y+height*.5)
       const got=target?.closest('[data-testid^=score-],[data-testid^=plot-]')?.dataset.testid.split('-')[1]
       return got===want?[]:[{want,got,x:Math.round(x+width*v),y:Math.round(y+height*.5)}]
     })
   }),kind)
   assert.equal(await p.locator('[data-testid^='+kind+'-]').count(),count)
   assert.deepEqual(misses,[])
 }
 try{
   await p.addInitScript(still=>localStorage.setItem('witlands.save.1',JSON.stringify({reduced:still,large:still,sound:false})),still)
   await p.goto(base.href,{waitUntil:'domcontentloaded'})
   await id('drop').waitFor({timeout:30000})
   await tap('drop')
   await id('map').waitFor()
   await frames(still?110:1230)
   await shot('home')
   const hero=await p.evaluate(async()=>{
     const knight=[...document.images].find(i=>i.src.includes('/knight-'))
     if(!knight)return 0
     const frames=new Set(),start=performance.now()
     do{
       frames.add(knight.parentElement.style.cssText)
       await new Promise(requestAnimationFrame)
     }while(performance.now()-start<360)
     return frames.size
   })
   assert.ok(still?hero===1:hero>=2,'expected hero pose changes with motion only')
   await tap('map-scores')
   await verifyHits('score',14)
   for(let n=0;n<14;n++){
     await tap('score-'+n)
     assert.equal(await selected(),'plot-'+n)
     if(n===8)await shot('long')
   }
   await walk(0)
   await walk(7)
   for(let i=0;i<6;i++){
     await tap('next-realm')
     assert.equal(await id('realm-title').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true)
   }
   await tap('war-map')
   await id('overview').waitFor()
   const j=await store()
   const target=nextHex(j.solo,'traveller')
   assert.equal(await selected(),'plot-'+target)
   await tap('overview')
   await frames(still?80:350)
   await verifyHits('plot',91)
   await shot('overview')
   await tap('plot-'+j.solo.crews[0].capital)
   await id('land-owner').waitFor()
   await frames(still?80:350)
   await shot('capital')
   await tap('frontier')
   await frames(still?80:350)
   assert.equal(await selected(),'plot-'+target)
   await shot('route')
   assert.equal(await p.locator('[data-testid^=approach-]').count(),1)
   if(width===390){
     for(const box of await p.locator('[data-testid^=score-]').evaluateAll(nodes=>nodes.map(e=>e.getBoundingClientRect().toJSON()))){
       assert.ok(box.x>=10&&box.right<=380,'visible opening scores clear both edges')
     }
   }
   await tap('attack')
   await id('score-'+target).waitFor()
   const after=await store()
   assert.equal(after.solo.players.traveller.scouts,j.solo.players.traveller.scouts-1)
   await tap('frontier')
   await frames(still?80:340)
   assert.equal(await selected(),'plot-'+target)
   await shot('scouted')
   assert.equal((await store()).solo.players.traveller.banners,j.solo.players.traveller.banners)
   assert.deepEqual(errors,[])
   if(locale!=='en')return
   await p.getByRole('button',{name:'Crew',exact:true}).tap()
   await tap('board-169')
   await tap('join')
   await id('overview').waitFor()
   await tap('overview')
   await frames(still?80:360)
   await verifyHits('plot',169)
   await shot('expedition')
   const crew=(await store()).realm
   const n=nextHex(crew,'traveller')
   const ticket=attackTicket(crew,'traveller',n,crew.now)
   const piece=chain[scale.generate(ticket.seed,'medium','en','war').piece]
   assert.equal(ticket.game,'scale')
   await tap('plot-'+n)
   await frames(still?80:350)
   await tap('frontier')
   await frames(still?80:350)
   assert.equal(await selected(),'plot-'+n)
   const box=await id('score-'+n).boundingBox()
   await p.mouse.move(box.x+box.width*.5,box.y+box.height*.5)
   await p.mouse.down()
   await p.mouse.move(box.x+box.width*.5+88,box.y+box.height*.5-24,{steps:9})
   await p.mouse.up()
   assert.equal(await selected(),'plot-'+n)
   const shifted=await id('score-'+n).boundingBox()
   assert.ok(Math.abs(shifted.x-box.x)>25,'board responded to pan')
   await tap('score-'+crew.crews[0].capital)
   assert.equal(await selected(),'plot-'+crew.crews[0].capital)
   await tap('frontier')
   await frames(still?80:360)
   await tap('attack')
   await id('ruler').waitFor()
   assert.equal(await id('dive-landmark').count(),still?0:1)
   if(!still)await shot('dive')
   await frames(still?60:420)
   const ruler=await id('ruler').boundingBox()
   await p.touchscreen.tap(ruler.x+14+(ruler.width-28)*(piece.truth-piece.lo)/(piece.hi-piece.lo),ruler.y+ruler.height/2)
   await tap('drop')
   await id('share-war').waitFor()
   const framesSeen=[]
   for(let i=0;i<9;i++){
     const r=await id('score-'+n).boundingBox()
     framesSeen.push(Math.round(r.y))
     if(!still&&[1,3,5,7].includes(i))await shot('return-'+i)
     await frames(75)
   }
   assert.equal(new Set(framesSeen).size===1,still)
   await frames(320)
   await shot('held')
   const held=(await store()).realm
   assert.equal(held.players.traveller.banners,crew.players.traveller.banners-1)
   assert.equal(held.tiles[n].owner,0)
   assert.equal(await selected(),'plot-'+n)
   // The opposing capital is hidden until the scout resolves. Keep the
   // active player's name and the bot designation independent of the tint.
   const enemy=held.crews[1].capital
   await tap('overview')
   await frames(still?80:350)
   await tap('plot-'+enemy)
   await frames(still?80:350)
   assert.equal(await id('land-owner').count(),0)
   await tap('attack')
   await id('land-owner').waitFor()
   assert.match(await id('land-owner').textContent(),/Red Foxes.*bot/i)
   await frames(210)
   await shot('rival')
   await p.reload({waitUntil:'domcontentloaded'})
   await id('map').waitFor()
   assert.equal((await store()).realm.tiles[n].owner,0)
   assert.deepEqual(errors,[])
   console.log(key,'169 centers, drag guard, dive, capture, one banner, rival, reload. Hero poses',hero,'return y',framesSeen.join(','))
 }catch(error){
   await shot('failure')
   console.log(key,(await p.locator('body').innerText()).slice(-280),errors)
   throw error
 }finally{
   await p.close()
 }
}
try{
 for(const [width,height,language,still] of [[390,844,'en',false],[320,568,'en',true],[1280,900,'hr',false],[360,740,'bs',true],[320,568,'sr',true]]){
   await check(width,height,language,still)
   console.log('PASS',engine.name(),width,height,language,'14 scores, 6 realms, 91 centers, scout, frontier')
 }
}finally{await browser.close()}
