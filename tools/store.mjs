// Render real, unmodified views from the web build for composition review.
// Recheck each design on signed devices before using it in a store.
import {chromium} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const base=process.env.GAME_URL??'http://127.0.0.1:8150/'
assert.match(base,/^http:\/\/(localhost|127\.0\.0\.1):\d{4,5}\/$/)
const root='dist/store'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const failures=[],frames=[]
async function capture(model,width,height){
 const dir=root+'/'+model
 await mkdir(dir,{recursive:true})
 await mkdir('design-log/launch',{recursive:true})
 const p=await browser.newPage({viewport:{width,height},deviceScaleFactor:3,locale:'en-US',isMobile:true,hasTouch:true})
 p.setDefaultTimeout(15000)
 p.on('pageerror',e=>failures.push(e.message.slice(0,160)))
 p.on('response',r=>{if(r.status()>=400)failures.push([r.url().split('/').at(-1),r.status()])})
 const id=t=>p.getByTestId(t),tap=t=>id(t).tap()
 const choose=t=>p.getByRole('button',{name:t,exact:true}).first().tap()
 const go=async (q,ready)=>{await p.goto(base+q,{waitUntil:'domcontentloaded'});await id(ready).waitFor()}
 const shot=async (name,ms=630)=>{
  await p.evaluate(async ms=>{
    const start=performance.now()
    await document.fonts.ready
    await Promise.all([...document.images].map(i=>i.decode()))
    await new Promise(done=>requestAnimationFrame(function step(){if(performance.now()-start>=ms)done();else requestAnimationFrame(step)}))
  },ms)
  const png=await p.screenshot({path:dir+'/'+name+'.png',scale:'device'})
  const dims=[png.readUInt32BE(16),png.readUInt32BE(20)]
  assert.deepEqual(dims,[width*3,height*3])
  assert.ok([2,6].includes(png[25]))
  frames.push({model,name,dims,bytes:png.length})
  console.log(model,name,dims)
  await p.screenshot({path:'design-log/launch/'+model+'-'+name+'.png',scale:'css'})
 }
 try{
  await go('','drop')
  await shot('07-pip')
  const track=await id('ruler').boundingBox()
  await p.touchscreen.tap(track.x+track.width*.52,track.y+25)
  await tap('drop')
  await id('map').waitFor()
  await shot('01-bloom',1450)
  await tap('attack')
  await p.getByText('Size the TV',{exact:true}).waitFor()
  await tap('drop')
  await p.getByText('Size the fridge',{exact:true}).waitFor()
  await shot('02-fridge')
  await tap('drop')
  await p.getByText('Size the city car',{exact:true}).waitFor()
  await go('','map')
  await choose('Hero');await tap('chest');await choose('Open chest')
  await shot('06-treasure',1410)
  await p.goto(base+'?game=nobody&seed=25&mode=endless&locale=en',{waitUntil:'domcontentloaded'})
  await p.getByRole('textbox').first().fill('Emu')
  await choose('Show hands');await id('nobody-missed').waitFor()
  await shot('04-arena',970)
  await go('?game=siege&size=5&seed=25','choice-heavy')
  await shot('03-siege',720)
  await go('?game=touchdown&seed=1','globe')
  await shot('05-globe',990)
  await go('?game=lockpick&seed=25','lockpick')
  await shot('08-lock')
  await p.goto(base+'privacy.html')
  await p.getByRole('link',{name:'Remove an account or a local save'}).click()
  await p.getByRole('link',{name:'Open account management'}).click()
  await p.getByText('Saved on this device',{exact:true}).waitFor()
 }catch(e){
  console.log((await p.locator('body').innerText()).slice(-290))
  throw e
 }finally{await p.close()}
}
try{
 await capture('tall',440,956)
 await capture('compact',360,640)
 assert.deepEqual(failures,[])
 await writeFile('design-log/launch/screens.json',JSON.stringify({source:'Chromium · web previews',frames,failures},null,2)+'\n')
}finally{await browser.close()}
