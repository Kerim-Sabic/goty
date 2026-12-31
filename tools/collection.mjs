import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const host=process.env.GAME_URL??'http://127.0.0.1:8154/'
const out='design-log/'+(process.argv[2]||'collection')
await mkdir(out,{recursive:true})
const driver=process.env.BROWSER==='webkit'?webkit:chromium
const b=await driver.launch(driver===chromium?{args:['--enable-unsafe-swiftshader']}:undefined)
const errors=[]
try{
for(const [width,height] of [[390,844],[320,568]]){
 const p=await b.newPage({isMobile:true,hasTouch:true,viewport:{width,height}})
 p.on('pageerror',e=>errors.push(e.message.slice(0,100)))
 p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url().split('/').at(-1))})
 p.setDefaultTimeout(10000)
 const test=id=>p.getByTestId(id),tap=key=>test(key).tap()
 const button=name=>p.getByRole('button',{name,exact:true}).first().tap()
 const get=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')))
 const shot=async(name,ms=355)=>{
  await p.evaluate(async ms=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))
   await new Promise(ok=>{let a=performance.now();function frame(){if(performance.now()-a>ms)ok();else requestAnimationFrame(frame)}frame()})},ms)
  await p.screenshot({path:out+'/'+width+'-'+name+'.png'})
 }
 try{
  await p.goto(host)
  await tap('drop');await test('map').waitFor()
  await button('Crew');await tap('board-169');await tap('join')
  await test('overview').waitFor();await tap('overview')
  await shot('expedition')
  let j=await get();assert.equal(j.realm.tiles.length,169)
  await button('Crew');await button('Return to solo')
  await test('overview').waitFor()
  await button('Crew');await tap('board-91');await tap('join')
  await test('overview').waitFor()
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).realm?.tiles.length===91)
  j=await get();assert.equal(j.reserves['0-169'].tiles.length,169)
  await button('Crew');await button('Return to solo')
  await button('Hero');await tap('plus');await shot('plus')
  await tap('monthly-link');await test('monthly').waitFor()
  await tap('month-0');await shot('january',570)
  for(let i=1;i<12;i++)await tap('month-'+i)
  await shot('december',625)
  await tap('monthly-wear')
  await test('product-plus-month').waitFor()
  assert.deepEqual((await get()).save.owned,[])
  await button('Back');await button('Play');await tap('pick-nobody');await shot('arcade')
  await p.goto(host+'?account=delete')
  await p.getByText('Saved on this device').waitFor()
  console.log(width,'separate campaign saves, all 12 looks, guest gate and account link passed')
 }catch(e){console.log((await p.locator('body').innerText()).slice(-470));await shot('error',0);throw e}
 finally{await p.close()}
}
assert.deepEqual(errors,[])
await writeFile(out+'/proof.json',JSON.stringify({driver:driver.name(),screens:[320,390],looks:12,worlds:[91,169],errors},null,2))
}finally{await b.close()}
