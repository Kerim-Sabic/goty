// Fresh, isolated browser profiles against the local playtest host.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const engine=process.env.BROWSER==='webkit'?webkit:chromium
const dir='.cache/layout/'+engine.name()
await mkdir(dir,{recursive:true})
const base=process.env.GAME_URL||'http://127.0.0.1:8150/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d{4,5}\/$/)
const browser=await engine.launch(engine===chromium?{args:['--enable-unsafe-swiftshader']}:undefined)
const inspect=async (width,height,locale)=>{
 const p=await browser.newPage({viewport:{width,height},colorScheme:locale==='en'?'light':'dark',isMobile:width<650,hasTouch:true,locale})
 p.setDefaultTimeout(9000)
 const errors=[]
 p.on('pageerror',e=>errors.push(String(e)));p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().split('/').at(-1))})
 const id=t=>p.getByTestId(t),tap=t=>id(t).tap()
 const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')))
 const wait=(ms)=>p.evaluate(ms=>new Promise(r=>{const t0=performance.now();function f(){if(performance.now()-t0>ms)r();else requestAnimationFrame(f)};f()}),ms)
 const shot=async(t,ms=230)=>{await wait(ms);await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>{}))));await p.screenshot({path:dir+'/'+width+'-'+t+'.png'})}
 const info={width,height,locale,errors}
 try{
  await p.goto(base+(width<360?'?large=1':''),{waitUntil:'domcontentloaded'})
  await id('drop').waitFor({timeout:18000});await shot('intro',400);await tap('drop');await id('map').waitFor();await shot('map',1200)
  await p.getByRole('button').filter({hasText:locale==='sr'?/Игр|Играј/:/^Play$/}).last().tap()
  await tap('pick-nobody');await shot('play')
  const visible=async key=>{
   const box=await id(key).boundingBox()
   assert.ok(box && box.x>=0 && box.y>=0 && box.x+box.width<=width+.5 && box.y+box.height<=height+.5,key+' outside viewport')
   assert.ok(await id(key).evaluate(el=>{
    const {x,y,width,height}=el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(x+width/2,y+height/2))
   }),key+' obscured')
  }
  const choices=['nobody','lockpick','touchdown','top','lasso','perfect','line','scale']
  for(const k of choices)await visible('pick-'+k)
  for(const k of choices.slice(1)){
   await tap('pick-'+k)
   assert.equal(await id('pick-'+k).getAttribute('aria-pressed'),'true')
   if(width===390||k==='lockpick'||k==='scale')await shot(k)
  }
  await tap('mode-daily');await shot('daily')
  await visible('launch')
  const before=await saved()
  await tap('launch');await tap('drop');await id('retry').waitFor()
  await shot('result',850)
  const first=await saved()
  await visible('retry')
  await tap('retry');await id('drop').waitFor()
  await tap('drop');await id('retry').waitFor();await shot('replay',880)
  const after=await saved()
  const stats=j=>[j.save.rounds,j.solo.players.traveller.scouts,j.save.scouts,j.save.keepsakes?.xp]
  info.wallet=[before,first,after].map(stats)
  const buttons=p.getByRole('button');await buttons.last().tap();await id('map').waitFor();await shot('returned')
  await p.reload();await id('map').waitFor();await wait(200); info.saved=stats(await saved())
  assert.deepEqual(info.saved,info.wallet[2])
  assert.deepEqual(info.wallet.map(w=>w.slice(0,3)),[[1,1,1],[2,2,2],[3,3,3]])
  assert.deepEqual(errors,[])
 }catch(e){await shot('error');info.bug=e.message.slice(0,240);info.screen=(await p.locator('body').innerText()).slice(-310);process.exitCode=1}
 finally{console.log(JSON.stringify(info));await writeFile(dir+'/'+width+'.json',JSON.stringify(info,null,2));await p.close()}
}
try{await Promise.all([inspect(320,568,'sr'),inspect(390,844,'en'),inspect(1366,768,'en')])}finally{await browser.close()}
