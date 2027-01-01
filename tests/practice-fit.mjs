// Check the exposed hit area without Playwright's automatic scroll-into-view.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {seasonDates} from '../packages/game-core/seasons.ts'
import {challenges} from '../packages/game-core/mastery.ts'

const url=new URL(process.env.GAME_URL)
assert.match(url.href,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const before=process.argv.includes('--before')
const engine=process.argv.includes('--webkit')?webkit:chromium
const output='.cache/quality/practice-fit/'+url.port+'/'+engine.name()
await mkdir(output,{recursive:true})
const browser=await engine.launch(),results=[],errors=[]
const week=challenges(seasonDates(Date.UTC(2027,0,1)).start).find(c=>c.kind==='variety')
try{
 for(const locale of ['sr','en','bs','hr']){
  const ctx=await browser.newContext({locale,viewport:{width:320,height:568},hasTouch:true,serviceWorkers:'block'})
  const page=await ctx.newPage(),id=k=>page.getByTestId(k)
  page.setDefaultTimeout(10000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.routeWebSocket('**/*',s=>s.close())
  await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
  await page.clock.setFixedTime(week.from+3600000)
  await page.goto(url+'?locale='+locale+'&large=1')
  for(const k of ['size-plus','drop','tab-Play','mode-endless'])await id(k).tap()
  await id('arcade').waitFor()
  for(const [width,height] of [[320,568],[568,234],[390,844],[1280,800]]){
   await page.setViewportSize({width,height})
   await page.waitForTimeout(280)
   for(const [game,links] of Object.entries({scale:['staff-practice','discovery-start'],perfect:['precision-entry'],lasso:['workshop-start'],lockpick:['play-openings']})){
    await id('pick-'+game).tap()
    await id(links[0]).waitFor()
    await page.waitForTimeout(260)
    for(const key of [...links,'launch']){
     const {hit,width:w,center}=await id(key).evaluate(el=>{
      const r=el.getBoundingClientRect(),at=y=>el.contains(document.elementFromPoint(r.left+r.width/2,y))
      let hit=0
      for(let y=r.top+.5;y<r.bottom;y++)if(at(y))hit++
      return {hit,width:r.width,center:at(r.top+r.height/2)}
     })
     results.push({locale,width,height,game,key,hit,w,center})
     if(hit<44||!center||width===1280&&locale==='sr'||width===320&&game==='lockpick'){
      await page.screenshot({path:output+'/'+[locale,width,game].join('-')+'.png'})
     }
    }
   }
   await id('mode-daily').tap()
   assert.equal(await id('play-openings').count(),0)
   await id('mode-endless').tap()
  }
  await ctx.close()
 }
}finally{
 await browser.close()
 await writeFile(output+'/hits.json',JSON.stringify({results,errors},null,2))
}
assert.deepEqual(errors,[])
const hidden=results.filter(c=>c.hit<44||c.w<44||!c.center)
console.log(engine.name(),results.length,'measured',hidden.length,'obstructed',hidden.slice(0,4))
if(before)assert.ok(hidden.some(c=>c.width===1280))
else assert.deepEqual(hidden,[])
