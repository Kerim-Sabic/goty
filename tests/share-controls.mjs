// A real round, encoder and local file. Isolate clipboard and OS shares.
import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {init} from '../packages/game-core/progress.ts'
import {wearLook} from '../packages/game-core/expedition.ts'
import {collections} from '../packages/game-core/realmWardrobe.ts'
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
    window.painted=[]
    const draw=CanvasRenderingContext2D.prototype.drawImage
    CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
      if(this.canvas.width===720&&this.canvas.height===1280&&image?.src&&/wear|wardrobe/.test(image.src)){
        window.painted.push(new URL(image.src).pathname)
      }
      return draw.call(this,image,...args)
    }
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
   const hero=collections[5].looks[1]
   if(locale==='en'||locale==='sr'){
    const s={...init(locale),started:true,atlas:Array.from({length:24},(_,i)=>({id:'card-'+i,name:'Card '+i}))}
    Object.assign(s.settings,{sound:false,music:false,large:locale==='sr',calm:locale==='sr'})
    Object.assign(s,wearLook(s,hero.id))
    await p.goto(root)
    await p.waitForFunction(()=>!!localStorage.getItem('witlands.journey.2'))
    await p.evaluate(save=>{
      const key='witlands.journey.2'
      localStorage.setItem(key,JSON.stringify({...JSON.parse(localStorage.getItem(key)),save}))
    },s)
   }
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
    if(locale==='sr'){
     // Drop just the exporter's first portrait load. The on-page preview
     // was already presented and the next tap must start a fresh load.
     await p.evaluate(()=>{
       const proto=HTMLImageElement.prototype
       const src=Object.getOwnPropertyDescriptor(proto,'src')
       Object.defineProperty(proto,'src',{...src,set(url){
         if(String(url).includes('/sunken-wear/1.')){
           Object.defineProperty(proto,'src',src)
           window.lostPortrait=true
           return src.set.call(this,'data:image/webp;base64,AA==')
         }
         return src.set.call(this,url)
       }})
     })
     await tap('moment-clip')
     await p.waitForFunction(()=>window.lostPortrait&&document.querySelector('[data-testid="moment-status"]')?.textContent.trim())
     await id('moment-progress').waitFor({state:'hidden'})
     assert.deepEqual(await p.evaluate(()=>window.painted),[])
     assert.equal(downloads.length,0)
    }
    const received=p.waitForEvent('download',{timeout:30000})
    await tap('moment-clip')
    const file=await received
    const ext=file.suggestedFilename().split('.').at(-1)
    assert.ok(locale==='sr'?ext==='png':['webm','mp4'].includes(ext))
    const target=folder+'/'+locale+'.'+ext
    await file.saveAs(target)
    const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','stream=width,height,codec_name','-of','json',target]))
    assert.equal(info.streams[0].width*16,info.streams[0].height*9)
    const painted=await p.evaluate(()=>window.painted)
    assert.ok(painted.length>0)
    const expected=locale==='sr'?hero.art:hero.cheer
    assert.ok(painted.every(path=>path.includes('/'+expected+'.')),JSON.stringify([...new Set(painted)]))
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
