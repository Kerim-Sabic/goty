// Integration check against an explicitly marked localhost development server.
// No browser storage is seeded. Do not write requests, tickets or identifiers to disk.
import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {readyEditions} from '../packages/game-core/currentPlay.ts'
import {registry,deal,pluginOf} from '../server/registry.ts'
import {oddity} from '../packages/game-core/oddity.ts'
import {discoveryBank,discoveryResult,discoveryPanel} from '../packages/game-core/rare.ts'
import {lockpickLetters} from '../packages/game-core/lockpick.ts'
import {compareTurns} from '../packages/game-core/compareEdition.ts'
import {solveLine} from '../packages/game-core/line.ts'

const [port,engine='chromium',subset]=process.argv.slice(2)
assert(/^\d{4,5}$/.test(port))
const url='http://127.0.0.1:'+port+'/'
const marker='<meta name="witlands-local" content="in-memory">'
assert((await (await fetch(url,{redirect:'error'})).text()).includes(marker))
assert(['chromium','webkit'].includes(engine))
const browser=await ({chromium,webkit})[engine].launch()
const key='witlands.journey.2'
const ids=['nobody','scale','lockpick','lasso','touchdown','line','top']
try{
 for(const game of subset?subset.split(','):ids){
  assert(ids.includes(game))
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',locale:'en',serviceWorkers:'block'})
  page.setDefaultTimeout(16000)
  const errors=[],id=k=>page.getByTestId(k),tap=k=>id(k).tap(),wait=n=>page.waitForTimeout(n)
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
  page.on('pageerror',e=>errors.push(e.name))
  await page.routeWebSocket('**/*',ws=>{errors.push('socket');ws.close()})
  await page.route('**/*',r=>{
   const u=new URL(r.request().url())
   if(['blob:','data:'].includes(u.protocol))return r.continue()
   if(u.origin+'/'!==url||r.request().method()!=='GET'&&!['/_play','/_rooms'].includes(u.pathname)){
    errors.push('unexpected request')
    return r.abort()
   }
   return r.continue()
  })
  const wire=async(op,work)=>{
   const [reply]=await Promise.all([page.waitForResponse(r=>r.url()===url+'_play'&&r.request().postDataJSON().op===op,{timeout:60000}),work()])
   const data=await reply.json()
   assert.equal(data.ok,true,game+' '+op+' '+(data.error??reply.status()))
   return [reply.request().postDataJSON(),data]
  }
  try{
   console.log(engine,game,'opening')
   await page.goto(url)
   await tap('size-plus')
   await tap('drop')
   await id('plotNext').waitFor()
   await page.reload()
   await tap('tab-Play')
   await id('play-room').waitFor()
   await tap('pick-'+game)
   await tap('mode-daily')
   const [start,{ticket:t}]=await wire('round.start',()=>tap('launch'))
   assert.deepEqual(start.supports.editions,readyEditions)
   assert.equal(t.id,game)
   assert.equal(t.mode,'daily')
   const entry=registry[game]
   assert.equal(t.edition,entry.edition)
   if(game==='scale')assert.equal(t.scaleRev,t.day>='2027-01-02'?'ruler-1':'sight-1')
   const d={...t,game},round=deal(entry,d,t.snapshot)
   const [request,verdict]=await wire('round.finish',async()=>{
    await wait(660)
    if(game==='nobody'){
     let sum=0
     for(const [i,name] of round.ids.entries()){
       const card=discoveryBank.find(c=>c.id===name)
       await id('answer').waitFor()
       await wait(390)
       const value=card.answers[0].en
       await id('answer').fill(value)
       await tap('answer-submit')
       await id('discovery-tier').waitFor()
       await wait(700)
       const {score}=discoveryResult(round,i,value)
       sum+=score
       assert.equal(await id('discovery-tier').innerText(),oddity(score,discoveryPanel(round,i).picks).name.en)
       assert.equal(await id('rare-points').innerText(),String(score))
       assert.equal(await id('arena-score').innerText(),String(Math.round(sum/(i+1))))
       await tap('nobody-next')
     }
    }else if(game==='lockpick'){
     for(const letter of lockpickLetters(round.secrets[0],'en'))await tap('key-'+letter)
     await tap('lockpick-try')
     await tap('lockpick-continue')
    }else if(game==='scale'){
     await id('size-fine').waitFor()
     await tap('size-plus')
     await tap('drop')
    }else if(game==='top'){
     for(const turn of compareTurns(round)){
      await tap(turn.winner?'top-right':'top-left')
      await id('top-insight').waitFor()
      await wait(440)
      await tap('top-next')
      await wait(120)
     }
    }else if(game==='touchdown'){
     await tap('globe')
     await tap('touchdown-action')
     await id('touchdown-score').waitFor()
     await tap('touchdown-action')
    }else if(game==='lasso'){
     for(const group of round.groups){
      for(const tile of group.members)await tap('tile-'+tile)
      await tap('lasso-pull')
      await wait(780)
     }
     if(!round.timed)await tap('lasso-continue')
    }else if(game==='line'){
     await id('line-board').waitFor()
     assert.equal(await id('line-coach').count(),0)
     const path=solveLine(round)
     assert(path)
     for(let i=1;i<path.length;i++){
      const dx=path[i]-path[i-1]
      await page.keyboard.press('Arrow'+(dx===1?'Right':dx===-1?'Left':dx>0?'Down':'Up'))
      await wait(41)
     }
    }
   })
   assert(request.key===t.key,'settled another ticket')
   const plugin=pluginOf(entry,d)
   const input={round,moves:request.moves,elapsedMs:verdict.elapsedMs}
   assert(plugin.validate(input))
   assert.equal(plugin.score(input),verdict.score)
   await id('results').waitFor()
   await page.waitForFunction(([key,game])=>JSON.parse(localStorage.getItem(key)).save.history[0]?.game===game,[key,game])
   const {save,unconfirmed}=await read()
   assert.equal(unconfirmed?.length??0,0)
   const h=save.history[0]
   assert.equal(h.score,verdict.score)
   assert.equal(h.seed,t.seed)
   assert.equal(h.edition,t.edition)
   if(t.edition)assert.equal(save.editionDays[t.day+'/'+game],t.edition)
   assert.equal(save.daily[t.day+'/'+game],h.score)
   assert.deepEqual(errors,[])
   console.log(engine,game,t.edition??t.scaleRev??'original','server and device',h.score)
  }catch(err){
   console.log(game,errors,await page.locator('[data-testid]').evaluateAll(els=>els.map(e=>e.dataset.testid).slice(-20).join(' ')))
   throw err
  }finally{await page.close()}
 }
}finally{await browser.close()}
