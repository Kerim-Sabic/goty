// Observe the real HTML while withholding the local application bundle.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {PNG} from 'pngjs'

const url=process.env.GAME_URL
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const folder='.cache/quality/title-art/'+new URL(url).port
await mkdir(folder,{recursive:true})
const variants=[
 [320,568,'sr',true],[390,844,'en',false],[568,234,'sr',false],
 [768,768,'hr',true],[1152,720,'bs',false],[320,430,'en',true]
]
const retry={en:'Try again',bs:'Pokušaj ponovo',hr:'Pokušaj ponovno',sr:'Покушај поново'}
const loading={en:'Loading the islands…',bs:'Učitavanje otoka…',hr:'Učitavanje otoka…',sr:'Учитавање острва…'}
const luma=(r,g,b)=>[r,g,b].map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4)
 .reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0)

// Sample only opaque letter cores. The backdrop includes the real shadow and sky.
function legibility(frame,under,rect){
 const samples=[]
 for(let y=Math.ceil(rect.y);y<Math.floor(rect.y+rect.height);y++)for(let x=Math.ceil(rect.x);x<Math.floor(rect.x+rect.width);x++){
  const i=(y*frame.width+x)*4
  const rgb=p=>[...p.data.subarray(i,i+3)]
  const [r,g,b]=rgb(frame)
  if(r<247||g<237||b<213||b>232)continue
  samples.push((.05+luma(r,g,b))/(.05+luma(...rgb(under))))
 }
 assert.ok(samples.length>35,'visible status ink')
 return +samples.sort((a,b)=>a-b)[Math.floor(samples.length*.1)].toFixed(2)
}

const cases=[]
for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{
  for(const [width,height,locale,quiet] of variants){
   const key=[engine.name(),locale,width,height].join('-')
   const ctx=await browser.newContext({viewport:{width,height},locale,hasTouch:true,
    reducedMotion:quiet?'reduce':'no-preference',deviceScaleFactor:1,serviceWorkers:'block'})
   const page=await ctx.newPage()
   page.setDefaultTimeout(8000)
   const assets=[],bad=[],requests=[]
   let fail=false
   await page.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url())
    if(u.origin!==new URL(url).origin||req.method()!=='GET'){bad.push(u.pathname);return r.abort()}
    if(req.resourceType()==='script'){
     requests.push(u.pathname)
     // Allow document.fonts.ready to resolve on WebKit without mounting the app.
     return fail?r.abort('failed'):r.fulfill({status:200,contentType:'application/javascript',body:''})
    }
    if(req.resourceType()==='image')assets.push(u.pathname)
    return r.continue()
   })
   await page.goto(url+'?locale='+locale,{waitUntil:'commit'})
   const shell=page.locator('#first-light')
   const pip=shell.locator('img.loaded'),status=shell.locator('p'),button=shell.locator('button')
   await pip.waitFor()
   assert.equal(await shell.getAttribute('lang'),locale)
   assert.equal(await pip.evaluate(x=>x.naturalWidth),64)
   assert.equal(await status.textContent(),loading[locale])
   assert.equal(await shell.getByRole('heading',{name:'Witlands'}).count(),1)
   assert.equal(await button.isVisible(),false)
   const scene=shell.locator('#wit-day[aria-hidden=true]')
   assert.equal(await scene.evaluate(e=>getComputedStyle(e).pointerEvents),'none')
   assert.equal(await scene.locator('use').evaluateAll(ns=>ns.every(n=>document.querySelector(n.getAttribute('href')))),true)
   const sunrise=scene.locator('svg')
   const drawn=width>440||height>490
   assert.equal(await sunrise.isVisible(),drawn)
   const effects=await shell.evaluate(el=>['img','svg>path.lit'].map(q=>getComputedStyle(el.querySelector(q)).animationName))
   assert.deepEqual(effects,quiet?['none','none']:['drift','glow'])
   await page.addStyleTag({content:'#first-light *{animation-play-state:paused!important}'})
   const measure=async failed=>{
    const file=folder+'/'+key+(failed?'-retry':'-arrival')+'.png'
    const frame=PNG.sync.read(await page.screenshot({path:file}))
    for(const item of [shell.locator('h1'),status,failed?button:pip]){
     const rect=await item.boundingBox()
     assert.ok(rect&&rect.x>=-1&&rect.y>=-1&&rect.x+rect.width<=width+1&&rect.y+rect.height<=height+1,
      key+' clipped '+JSON.stringify(rect))
    }
    if(failed){
     assert.equal(await button.textContent(),retry[locale])
     const box=await button.boundingBox()
     assert.ok(box.width>=44&&box.height>=44)
     assert.ok(await button.evaluate(el=>{
      const b=el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
     }))
    }
    const hide=await page.addStyleTag({content:'#first-light p{color:transparent!important}'})
    const background=PNG.sync.read(await page.screenshot())
    await hide.evaluate(e=>e.remove())
    const contrast=legibility(frame,background,await status.boundingBox())
    assert.ok(contrast>=4.5,key+' status '+contrast)
    cases.push({key,failed,contrast})
    console.log(key,failed?'retry':'opening',contrast)
   }
   await measure(false)
   assert.ok(requests.length>0)
   assert.deepEqual(assets,['/pip.png'])
   fail=true
   assets.length=0
   await page.reload({waitUntil:'load'})
   await page.addStyleTag({content:'#first-light *{animation-play-state:paused!important}'})
   await button.waitFor()
   assert.equal(await status.getAttribute('role'),'alert')
   await measure(true)
   assert.deepEqual(assets,['/pip.png'])
   assert.deepEqual(bad,[])
   assert.equal(await page.evaluate(()=>localStorage.getItem('witlands.journey.2')),null)
   await ctx.close()
  }
 }finally{await browser.close()}
}
await writeFile(folder+'/measurements.json',JSON.stringify(cases,null,2)+'\n')
console.log('Title states',cases.length,'minimum tenth percentile',Math.min(...cases.map(c=>c.contrast)))
