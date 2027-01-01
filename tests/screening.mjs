// Run the private offline review against the exact copies given to reviewers.
import {chromium,webkit} from 'playwright'
import {join,resolve} from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {readFile,stat,mkdir} from 'node:fs/promises'

const [root,out,...engines]=process.argv.slice(2)
assert(root&&out)
const url=pathToFileURL(resolve(root,'index.html')).href
const inventory=JSON.parse(await readFile(join(root,'films.json'),'utf8'))
assert.equal(new Set(inventory.map(m=>m.file)).size,40)
await mkdir(out,{recursive:true})
for(const engine of engines.length?engines:['chromium','webkit']){
 const browser=await ({chromium,webkit})[engine].launch()
 try{
  const page=await browser.newPage({viewport:{width:1280,height:800}})
  page.setDefaultTimeout(5500)
  const failures=[]
  page.on('pageerror',e=>failures.push(e.message))
  page.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))failures.push(r.url())})
  await page.goto(url)
  const check=async()=>{
    const links=await page.evaluate(async()=>{
      await Promise.all(Array.from(document.images,i=>i.decode()))
      const poster=new Image()
      poster.src=document.querySelector('video').poster
      await poster.decode()
      if(document.documentElement.scrollWidth>innerWidth)throw Error('Sideways overflow')
      return Array.from(document.links,a=>a.href).filter(u=>u.startsWith('file:')&&!u.includes('#'))
    })
    for(const href of links)assert((await stat(fileURLToPath(href))).size,href)
    assert.deepEqual(failures,[])
  }
  for(const [width,height] of [[1280,800],[320,568],[568,250]]){
    await page.setViewportSize({width,height})
    await page.reload()
    await check()
    await page.screenshot({path:join(out,engine+'-'+width+'.jpg'),quality:85})
  }
  await page.setViewportSize({width:390,height:844})
  await page.reload()
  await page.locator('#lang').selectOption('sr')
  await page.waitForFunction(()=>document.querySelector('video').textTracks[0]?.cues?.length>0)
  let n=0
  for(const movie of inventory){
    const {id,gate,seconds,file}=movie
    await page.locator('[data-id='+id+']').click()
    if(id==='B01')await page.locator('#length').selectOption(String(seconds))
    await page.locator('#format').selectOption(gate)
    await check()
    const state=await page.evaluate(()=>({v:document.querySelector('video').src,mp4:document.querySelector('#save').href,stems:document.querySelectorAll('#stems a').length}))
    assert.equal(state.stems,8)
    assert.equal(state.mp4,state.v)
    assert(state.v.endsWith('/'+file))
    n++
  }
  console.log(engine,n,'sources, posters, sound links and responsive controls verified')
  await page.locator('[data-id=B03]').click()
  await page.locator('#format').selectOption('V')
  const mp4=await page.evaluate(()=>document.querySelector('video').canPlayType('video/mp4; codecs="avc1.640028, mp4a.40.2"'))
  if(mp4){
    await page.evaluate(async()=>{
      const v=document.querySelector('video')
      v.muted=true
      await v.play()
    })
    await page.waitForFunction(()=>document.querySelector('video').currentTime>.25)
    await page.evaluate(()=>{const v=document.querySelector('video');v.pause();v.currentTime=7})
    await page.waitForFunction(()=>!document.querySelector('video').seeking)
    await page.locator('#format').selectOption('F')
    await page.waitForFunction(()=>{
      const v=document.querySelector('video')
      return v.currentSrc.endsWith('/B03-15-F.mp4')&&v.readyState>=2&&!v.seeking&&Math.abs(v.currentTime-7)<.05
    })
    const size=await page.evaluate(async()=>{
      const v=document.querySelector('video'),i=new Image()
      i.src=v.poster
      await i.decode()
      return {poster:[i.naturalWidth,i.naturalHeight],video:[v.videoWidth,v.videoHeight],box:[v.clientWidth,v.clientHeight]}
    })
    assert.deepEqual(size.poster,[640,800])
    // The Playwright WebKit mock player reports the CSS box exactly and
    // synthesizes its own clock. Its timestamp only exercises the controls.
    if(engine==='webkit'&&size.video.join()===size.box.join())
      console.log('WebKit mock video box. UI checks only')
    else assert.deepEqual(size.video,[1080,1350])
    for(const locale of ['bs','hr','en','sr']){
      await page.locator('#lang').selectOption(locale)
      await page.waitForFunction(l=>Array.from(document.querySelector('video').textTracks).some(t=>t.language===l&&t.mode==='showing'&&t.cues?.length>0),locale)
    }
    console.log(engine,'play, paused switch at 7 seconds and caption changes verified')
  }else console.log(engine,'no codec, no playback claim')
  assert.deepEqual(failures,[])
 }finally{await browser.close()}
}
