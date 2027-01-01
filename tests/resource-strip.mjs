import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {resourceGuide} from '../packages/game-core/resourceGuide.ts'

const base=process.env.GAME_URL||'http://127.0.0.1:8638/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d{1,5}\/?$/)
const {origin,port}=new URL(base)
const out='.cache/quality/mesa/resource-strip/'+port
await mkdir(out,{recursive:true})
const keys=['banner','scout','gold']
const failures=[]
const check=(ok,note)=>{if(!ok){console.error(note);failures.push(note)}}
const store='witlands.journey.2'

async function run(browser,engine,width,height,locale){
 const page=await browser.newPage({viewport:{width,height},locale,isMobile:true,hasTouch:true,serviceWorkers:'block'})
 const label=engine+'-'+locale+'-'+width
 const id=k=>page.getByTestId(k),tap=k=>id(k).tap()
 const shot=k=>page.screenshot({path:out+'/'+label+'-'+k+'.png'})
 const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
 const target=async (loc,key)=>{
  const ok=await loc.evaluate(e=>{
   const b=e.getBoundingClientRect()
   return b.width>=44&&b.height>=44&&b.left>=0&&b.right<=innerWidth+.1&&b.top>=0&&b.bottom<=innerHeight&&
    e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
  })
  check(ok,label+' '+key+' reach')
 }
 const ready=async()=>{
  await id('resource-banner').waitFor()
  if(await id('network-notice').isVisible())await tap('network-notice')
  await settle()
 }
 const inspect=async (name,fixture=false)=>{
  const values=[]
  await settle()
  for(const k of keys){
   const button=id('resource-'+k),value=await id('map-'+k).innerText()
   values.push(value)
   const {name:title,description}=resourceGuide[locale][k]
   assert.equal(await id('resource-name-'+k).innerText(),title)
   assert.equal(await button.getAttribute('aria-label'),title+', '+value)
   await target(button,name+' '+k)
   const source=await button.evaluate(async e=>{
    const img=e.querySelector('img')
    await img.decode()
    const box=e.getBoundingClientRect()
    for(const el of [img,...e.querySelectorAll('[data-testid]')]){
     const b=el.getBoundingClientRect()
     if(b.left<box.left-.6||b.right>box.right+.6||b.top<box.top-.6||b.bottom>box.bottom+.6||
       el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)return ''
    }
    return img.naturalWidth===180&&img.width>=20?img.src:''
   })
   check(source.startsWith('data:image/svg+xml,'),label+' '+name+' '+k+' fit or art')
   await button.tap()
   const guide=id('resource-guide')
   await guide.waitFor()
   const text=await guide.innerText()
   assert(text.includes(title)&&text.includes(value)&&text.includes(description))
   const same=await guide.locator('img').first().evaluate(async (im,src)=>{
    await im.decode()
    return im.width>=44&&im.src===src
   },source)
   if(source)check(same,label+' '+k+' guide')
   await target(id('resource-close'),name+' close')
   if(name==='personal')await shot('guide-'+k)
   if(k==='banner')await page.keyboard.press('Escape')
   else await tap('resource-close')
   await guide.waitFor({state:'detached'})
   await settle()
   check(await button.evaluate(e=>document.activeElement===e),label+' '+name+' '+k+' focus')
   assert.equal(await id('map-'+k).innerText(),value)
  }
  if(fixture)assert.deepEqual(values.slice(1),['999999','1234567'])
  console.log(label,name,values.join(' '))
  await shot(name)
 }
 try{
  page.setDefaultTimeout(7500)
  await page.routeWebSocket('**/*',s=>s.close())
  await page.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin===origin?r.continue():r.abort())
  page.on('pageerror',e=>failures.push(label+' '+e.name))
  await page.goto(origin+'/?locale='+locale+(locale==='en'?'':'&large=1'))
  await tap('size-plus');await tap('drop');await ready()
  await inspect('personal')
  if(locale==='en'||locale==='sr'){
   await tap('tab-Crew')
   await id('crew-content').waitFor()
   await tap('board-169')
   await tap('join')
   await id('war-board').waitFor()
   await inspect('crew')
   // Disposable offline guest fixture, no requests can submit this state.
   await page.evaluate(key=>{
    const j=JSON.parse(localStorage.getItem(key))
    const w=j.realm,me=w.players.traveller
    if(w.tiles.length!==169||j.save.crew!==me.crew)throw Error('Expected local crew')
    j.save.scouts=me.scouts=999999
    w.crews[me.crew].gold=1234567
    localStorage.setItem(key,JSON.stringify(j))
   },store)
   await page.reload()
   await ready()
   await inspect('large',true)
  }
  const gear=id('resource-banner').locator('../..').getByRole('button').last()
  await target(gear,'gear')
  await gear.tap()
  await id('toggle-calm').waitFor({state:'attached'})
 }catch(e){
  await shot('failure')
  throw e
 }finally{await page.close()}
}

for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{
  for(const [w,h,locale] of [[320,568,'sr'],[390,844,'en'],[568,234,'sr'],[320,568,'bs'],[320,568,'hr']]){
   await run(browser,engine.name(),w,h,locale)
  }
 }finally{await browser.close()}
}
assert.deepEqual(failures,[])
console.log('Resource strip passed')
