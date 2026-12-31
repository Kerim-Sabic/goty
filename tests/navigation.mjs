// Exercise all four destinations in a production export. A separate development
// export can expose the five material studies for comparison on the same route.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const url=process.env.GAME_URL||'http://127.0.0.1:8344/'
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const driver=process.env.BROWSER==='webkit'?webkit:chromium
const root='.cache/quality/navigation/'+new URL(url).port+'/'+driver.name()
await mkdir(root,{recursive:true})
const compare=!!process.env.NAV_STUDY
const versions=compare?['pier','float','compass','banner','case']:['release']
const destinations=['Map','Play','Crew','Hero']
const profiles=compare?[[390,844,'en'],[320,568,'sr']]:[[320,568,'sr'],[360,640,'hr'],[390,844,'en'],[430,932,'bs'],[1366,768,'en']]
const browser=await driver.launch(),errors=[],rows=[]
try{
 for(const [width,height,locale] of profiles){
  const dir=root+'/'+width
  await mkdir(dir,{recursive:true})
  const page=await browser.newPage({viewport:{width,height},locale,hasTouch:true,isMobile:width<700,reducedMotion:compare||width===320?'reduce':'no-preference'})
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(7500)
  await page.addInitScript(low=>{
    localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,attempts:1,best:70,large:low,sound:false,haptics:false,calm:low}))
  },width===320)
  const id=k=>page.getByTestId(k),bar=id('navigation'),tab=k=>id('tab-'+k)
  try{
   for(const v of versions){
    await page.goto(url+'?dock='+v+'&locale='+locale)
    await bar.waitFor()
    for(const destination of destinations){
      await tab(destination).tap()
      await page.waitForFunction(k=>document.querySelector('[data-testid="tab-'+k+'"]')?.getAttribute('aria-pressed')==='true',destination)
      await page.evaluate(async()=>{
        await document.fonts.ready
        await Promise.all(Array.from(document.images,x=>x.decode().catch(()=>null)))
      })
      await page.waitForTimeout(compare?230:360)
      const buttons=await bar.getByRole('button').evaluateAll(nodes=>nodes.map(el=>{
        const r=el.getBoundingClientRect()
        return [el.dataset.testid,el.getAttribute('aria-label'),el.getAttribute('aria-pressed'),r.x,r.y,r.width,r.height,r.bottom,r.right,document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('[role="button"]')===el]
      }))
      assert.equal(buttons.length,4)
      assert.equal(buttons.filter(b=>b[2]==='true').length,1)
      for(const b of buttons)assert.ok(b[1]&&b[3]>=-.1&&b[5]>=48&&b[6]>=48&&b[7]<=height+.1&&b[8]<=width+.1&&b[9],JSON.stringify({b,destination,width,v}))
      const name=v+'-'+destination
      const bb=await bar.boundingBox()
      rows.push({width,height,locale,name,buttons})
      await page.screenshot({path:dir+'/'+name+'.png'})
      await page.screenshot({path:dir+'/'+name+'-nav.png',clip:{x:0,y:Math.max(0,Math.round(bb.y)-6),width,height:height-Math.max(0,Math.round(bb.y)-6)}})
    }
    await tab('Hero').tap()
    await tab('Play').focus()
    await page.keyboard.press('Enter')
    await id('launch').waitFor()
    for(const d of ['Crew','Hero','Map'])await tab(d).click()
    await id('map').waitFor()
    console.log(width,locale,v,'labels, hits, selection, reselect, keyboard, fast switch')
   }
  }catch(e){await page.screenshot({path:dir+'/issue.png'});console.log((await page.locator('body').innerText()).slice(0,180));throw e}
  finally{await page.close()}
  if(compare){
   const board=await browser.newPage({viewport:{width:width*2+62,height:614}})
   let rows=''
   for(const v of versions){
    rows+='<section>'+v.toUpperCase()+'<div>'
    for(const d of ['Map','Hero'])rows+='<img src="data:image/png;base64,'+(await readFile(dir+'/'+v+'-'+d+'-nav.png')).toString('base64')+'">'
    rows+='</div></section>'
   }
   await board.setContent('<style>body{background:#142032;color:#e1e9f6;font:700 12px system-ui;letter-spacing:.15em;margin:14px}div{display:flex;gap:14px;margin:4px 0 12px}section{break-inside:avoid}</style>'+rows)
   await board.screenshot({path:dir+'/comparison.png',fullPage:true})
   await board.close()
  }
 }
 assert.deepEqual(errors,[])
}finally{
 await writeFile(root+'/observations.json',JSON.stringify({rows,errors},null,2))
 await browser.close()
}
