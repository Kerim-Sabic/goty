// A real round, encoder and local file. Isolate clipboard and OS shares.
import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
const root=process.env.GAME_URL??'http://127.0.0.1:8150/'
assert.match(root,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const driver=process.env.BROWSER==='webkit'?webkit:chromium
const folder='.cache/quality/sharing/'+new URL(root).port+'/'+driver.name()
await mkdir(folder,{recursive:true})
const browser=await driver.launch()
try{
 for(const [locale,width,height] of [['sr',320,568],['en',390,844],['bs',360,740],['hr',412,915]]){
  const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,locale,
    reducedMotion:locale==='en'?'no-preference':'reduce',serviceWorkers:'block'})
  const errors=[],downloads=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('download',d=>downloads.push(d))
  p.setDefaultTimeout(10000)
  await p.route('**/*',r=>new URL(r.request().url()).origin===new URL(root).origin?r.continue():r.abort())
  await p.addInitScript(l=>{
    localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,locale:l,large:l!=='en',sound:false,calm:l==='sr'}))
    window.shares=0
    window.copies=[]
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>window.copies.push(t)}})
    Object.defineProperty(navigator,'share',{value:async()=>{window.shares++}})
    if(l==='sr')Object.defineProperty(window,'MediaRecorder',{value:undefined})
  },locale)
  const id=n=>p.getByTestId(n),tap=n=>id(n).tap()
  async function review(label){
    await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(x=>x.decode().catch(()=>{})))})
    await p.waitForTimeout(120)
    await p.screenshot({path:folder+'/'+locale+'-'+label+'.png'})
    const bad=await p.getByRole('button').evaluateAll(els=>els.flatMap(el=>{
      const r=el.getBoundingClientRect()
      const clip=[...el.querySelectorAll('*')].some(x=>x.childElementCount===0&&x.textContent.trim()&&
         (x.scrollWidth>x.clientWidth+1||x.scrollHeight>x.clientHeight+1))
      return clip||r.width<43.9||r.height<43.9||r.left<-.1||r.right>innerWidth+.1||r.top<-.1||r.bottom>innerHeight+.1?
       [{id:el.dataset.testid,clip,text:el.innerText,x:r.left,y:r.top,w:r.width,h:r.height}]:[]
    }))
    assert.deepEqual(bad,[],label+JSON.stringify(bad))
  }
  try{
   await p.goto(root+'?game=scale&mode=endless&seed=8&locale='+locale)
   await tap('drop')
   await tap('share')
   await id('moment-card').waitFor()
   await review('card')
   if(locale==='en'&&driver===chromium){
    await tap('moment-clip')
    await id('moment-progress').waitFor()
    await tap('moment-cancel')
    await id('moment-progress').waitFor({state:'hidden'})
    await review('cancel')
    await tap('moment-clip')
    await id('moment-progress').waitFor()
    await tap('moment-exit')
    await id('results').waitFor()
    await tap('share')
    await id('moment-card').waitFor()
   }
   if(locale==='sr'||(locale==='en'&&driver===chromium)){
    const received=p.waitForEvent('download',{timeout:30000})
    await tap('moment-clip')
    const file=await received
    const ext=file.suggestedFilename().split('.').at(-1)
    assert.ok(locale==='sr'?ext==='png':['webm','mp4'].includes(ext))
    const target=folder+'/'+locale+'.'+ext
    await file.saveAs(target)
    const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=width,height,codec_name','-of','json',target]))
    assert.equal(info.streams[0].width*16,info.streams[0].height*9)
    await review('export')
    console.log(locale,info.streams[0])
   }
   await tap('moment-copy')
   await p.waitForFunction(()=>window.copies.length===1)
   await review('copied')
   await tap('moment-exit')
   await id('results').waitFor()
   assert.equal(await p.evaluate(()=>window.shares),0)
   assert.deepEqual(errors,[])
   assert.equal(downloads.length,locale==='sr'||locale==='en'&&driver===chromium?1:0)
   console.log(locale,width,'controls clear,',downloads.length,'downloads')
  }finally{await p.close()}
 }
}finally{await browser.close()}
