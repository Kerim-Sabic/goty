// node tests/personal-retry.mjs PORT [--before]
// The first island should recover in place even while its camera is moving.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {personalLayout} from '../src/personalLayout.ts'

const [port,mode]=process.argv.slice(2)
assert(/^[1-9]\d{3,4}$/.test(port)&&Number(port)<=65535&&(!mode||mode==='--before'))
const origin='http://127.0.0.1:'+port
const out='.cache/quality/personal-retry/'+port+'-'+Date.now()
await mkdir(out,{recursive:true})
console.log(out)
const rows=[]
for(const driver of [chromium,webkit]){
 const browser=await driver.launch()
 try{
  for(const [width,height,locale] of [[568,234,'sr'],[640,280,'hr'],[568,320,'en'],[390,844,'bs']]){
   const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,
     serviceWorkers:'block',deviceScaleFactor:1})
   const row={name:driver.name()+'-'+width+'-'+height,errors:[],holds:0,sheets:[],seen:[]}
   rows.push(row)
   page.setDefaultTimeout(14000)
   const id=k=>page.getByTestId(k)
   let release,held=true
   const gate=new Promise(r=>{release=r})
   const layout=personalLayout(width,height,false)
   await page.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url())
     if(['data:','blob:'].includes(url.protocol))return route.continue()
     if(req.method()!=='GET'||url.origin!==origin||url.pathname==='/_play'){
       row.errors.push('Unexpected '+req.method()+' '+url.pathname)
       return route.abort()
     }
     if(req.isNavigationRequest()){
        const response=await route.fetch({maxRedirects:0})
        return route.fulfill({response,body:(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')})
     }
     const match=url.pathname.match(/\/atlas\/(128|256)-6\./)
     if(match){
       row.sheets.push(+match[1])
       if(held){
         row.holds++
         await gate
         return route.fulfill({status:503,body:'Offline'})
       }
     }
     return route.continue()
   })
   page.on('pageerror',e=>row.errors.push(e.message))
   const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save)
   async function measure(name){
     const el=id('island-'+name)
     await el.waitFor()
     const b=await el.evaluate(e=>{
       const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
       return {x,y,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(x,y))}
     })
     row.seen.push(b)
     const issue=Math.abs(b.x-layout.mapWidth/2)>2||Math.abs(b.y-layout.terrainHeight/2)>2||
       b.x<b.w/2||b.x+b.w/2>layout.mapWidth+1||b.y<b.h/2||b.y+b.h/2>layout.terrainHeight+1||
       (name==='retry'&&(!b.hit||b.h<44))
     if(issue)row.placementError=true
     assert.equal(await page.locator('[data-testid^=plot-],[data-testid^=score-]').count(),0)
     assert(await id('attack').isDisabled())
     return b
   }
   try{
     await page.goto(origin+'/?locale='+locale)
     await id('size-plus').tap()
     await id('drop').tap()
     await measure('loading')
     assert(row.holds>0)
     const before=await read()
     assert.equal(before.rounds,1)
     held=false
     release()
     await measure('retry')
     await page.waitForTimeout(860)
     const retry=await measure('retry')
     await page.screenshot({path:out+'/'+row.name+'-retry.png'})
     if(retry.hit){
       await page.touchscreen.tap(retry.x,retry.y)
       await id('plotNext').waitFor()
       assert.equal(await page.locator('[data-testid^=plot-]').count(),14)
       assert.equal(await id('island-retry').count(),0)
       assert.deepEqual(await read(),before)
       row.restored=true
     }
     assert.deepEqual(row.errors,[])
     console.log(row.name,'x',Math.round(retry.x),'expected',layout.mapWidth/2,'hit',retry.hit,'sheets',row.sheets)
     if(!mode){
       assert(!row.placementError&&row.restored)
       assert.deepEqual(row.sheets,Array(2).fill(layout.side<72?128:256))
     }
   }finally{
     release()
     await page.close()
     await writeFile(out+'/report.json',JSON.stringify(rows,null,2))
   }
  }
 }finally{await browser.close()}
}
