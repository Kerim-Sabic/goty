// Observe the actual media players. No playback or decode stubs.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const browserType=process.env.BROWSER==='webkit'?webkit:chromium
const url=process.env.GAME_URL||'http://127.0.0.1:8346/'
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const dir='.cache/quality/mix/'+new URL(url).port+'/'+browserType.name()
await mkdir(dir,{recursive:true})
const browser=await browserType.launch(),errors=[]
try{
 const page=await browser.newPage({viewport:{width:390,height:844},locale:'en',isMobile:true,hasTouch:true})
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(7000)
 await page.addInitScript(()=>{
   if(!localStorage.getItem('witlands.journey.2'))localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,attempts:1,best:60,sound:true}))
   window.players=new Set()
   window.sounds=[]
   const play=HTMLMediaElement.prototype.play
   HTMLMediaElement.prototype.play=function(){
     window.players.add(this)
     const rec={url:this.src.split('/').pop(),time:performance.now(),volume:this.volume,success:false}
     window.sounds.push(rec)
     return play.call(this).then(()=>{rec.success=true},e=>{rec.error=e.name;throw e})
   }
   window.live=()=>[...window.players].filter(a=>a.src&&!a.paused).map(a=>({src:a.src.split('/').pop(),t:a.currentTime,v:a.volume,loop:a.loop}))
 })
 const id=n=>page.getByTestId(n),settings=()=>page.getByRole('button',{name:'Settings',exact:true}).first().tap()
 const live=()=>page.evaluate(()=>window.live())
 const waitForMusic=()=>page.waitForFunction(()=>window.live().some(a=>!a.loop&&a.v>.18&&a.t>.075))
 const toggle=async(name)=>{
  const target=id('toggle-'+name)
  const before=await target.getAttribute('aria-checked')
  await target.tap()
  assert.notEqual(before,await target.getAttribute('aria-checked'))
 }
 const pref=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.settings)
 try{
  await page.goto(url)
  await id('tab-Hero').tap()
  await settings()
  await id('toggle-score').waitFor()
  const codecs=await page.evaluate(()=>({mp3:new Audio().canPlayType('audio/mpeg'),context:!!window.AudioContext}))
  if(codecs.mp3)await waitForMusic()
  await page.screenshot({path:dir+'/mixer.png'})
  await toggle('sound')
  if(codecs.mp3)assert.ok((await live()).some(a=>a.v>0))
  await toggle('music')
  if(codecs.mp3)assert.ok((await live()).some(a=>a.v>0&&!a.loop))
  await toggle('score')
  assert.deepEqual(await live(),[])
  await toggle('haptics')
  const s=await pref()
  assert.equal([s.score,s.music,s.sound,s.haptics].some(Boolean),false)
  await page.reload()
  await id('map').waitFor()
  assert.deepEqual(await pref(),s)
  await page.waitForTimeout(250)
  assert.deepEqual(await live(),[])
  await settings()
  await toggle('score')
  if(codecs.mp3)await waitForMusic()
  await page.getByRole('button',{name:'Back',exact:true}).first().click()
  await id('next-realm').waitFor()
  const seen=new Set()
  for(let i=0;i<6;i++){
    await id('next-realm').tap()
    await page.waitForTimeout(875)
    if(codecs.mp3){
     const active=await live()
     assert.equal(active.length,1)
     assert.ok(active[0].t>.05&&!active[0].loop)
     seen.add(active[0].src)
    }
  }
  if(codecs.mp3)assert.equal(seen.size,6)
  for(let i=0;i<6;i++)await id('previous-realm').click()
  await page.waitForTimeout(660)
  if(codecs.mp3)assert.equal((await live()).length,1)
  await id('tab-Play').tap()
  await id('launch').tap()
  await id('drop').waitFor()
  await page.waitForTimeout(480)
  assert.deepEqual(await live(),[])
  assert.deepEqual(errors,[])
  console.log(browserType.name(),codecs,'music players verified',seen.size,'saved preferences, fast switches, quiet puzzle')
 }finally{
  await writeFile(dir+'/playback.json',JSON.stringify({audio:await page.evaluate(()=>window.sounds),active:await live(),errors},null,2))
 }
}finally{await browser.close()}
