// Local campaign only. A real three-building fixture, then five daily lights through the UI.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {init} from '../packages/game-core/progress.ts'
import {createWorld,joinCrew,build,HOUR,DAY} from '../packages/game-core/world.ts'
import {opponents} from '../packages/game-core/practice.ts'
import {fairText,fairTitle} from '../src/FairCopy.ts'
import {translate} from '../src/words.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8150/'
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const out='.cache/quality/lead/lantern/'+new URL(base).port+'/'
await mkdir(out,{recursive:true})
const key='witlands.journey.2',start=Date.UTC(2026,11,31)
const sizes={sr:[320,568],en:[390,844],bs:[360,740],hr:[820,1080]}

async function play(b,locale){
 const [width,height]=sizes[locale],tag=b.browserType().name()+'-'+locale
 const ctx=await b.newContext({viewport:{width,height},locale,isMobile:true,hasTouch:true,
   reducedMotion:'reduce',serviceWorkers:'block'})
 const p=await ctx.newPage(),errors=[]
 p.on('pageerror',()=>errors.push('page error'))
 const id=k=>p.getByTestId(k),tap=k=>id(k).tap(),read=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)
 p.setDefaultTimeout(6500)
 const shot=async name=>{
   await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(v=>v.decode().catch(()=>{})))})
   await p.screenshot({path:out+tag+'-'+name+'.png'})
 }
 try{
   await ctx.routeWebSocket('**/*',s=>{s.close();errors.push('socket')})
   await ctx.route('**/*',async r=>{
     const req=r.request(),u=new URL(req.url())
     if(u.origin+'/'!==base||req.method()!=='GET'){errors.push('non-local or write');return r.abort()}
     if(req.resourceType()==='document'){
       const response=await r.fetch({maxRedirects:0})
       return r.fulfill({response,body:(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')})
     }
     return r.continue()
   })
   const now=start+36*HOUR,save={...init(locale),started:true,chosen:true}
   Object.assign(save.settings,{sound:false,music:false,haptics:false,reduced:true,large:width<365})
   let solo=opponents(joinCrew(createWorld(319,true,start),'traveller',0,start),'traveller')
   for(const building of ['watchtower','road','harbor'])solo=build(solo,0,building,'scale',now)
   await p.addInitScript(([k,file])=>{
     if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(file))
   },[key,{solo,save,territory:true,preview:{}}])
   async function open(day){
     await p.clock.setFixedTime(new Date(now+day*DAY))
     if(!day)await p.goto(base)
     else await p.reload()
     await id('navigation').waitFor()
     // A reload can mount the navigation before simulated opponents have
     // caught up. Wait for the same saved map the replay describes.
     await p.waitForFunction(([k,at])=>JSON.parse(localStorage.getItem(k)).solo.now>=at,[key,now+day*DAY])
     const replay=p.getByRole('button',{name:translate(locale,'Close replay'),exact:true})
     if(await replay.isVisible())await replay.tap()
     await tap('tab-Crew')
     await tap('capital')
     await tap('fair-open')
     await id('fair-stage-'+Math.min(day,5)).waitFor()
     assert.ok((await id('fair-caption').innerText()).includes(fairTitle(locale,day)))
     assert.ok((await id('fair-sheet').innerText()).includes(fairText(locale,'personal')))
   }
   for(let day=0;day<5;day++){
     await open(day)
     const before=await read()
     assert.equal(before.solo.lanterns?.count??0,day)
     const balance=before.solo.crews[0].gold
     assert.ok(balance>=50)
     if(!day){
       const target=await id('fair-review').boundingBox()
       const x=target.x+target.width/2,y=target.y+target.height/2
       await p.touchscreen.tap(x,y)
       await id('fair-cancel').waitFor()
       const confirm=await id('fair-confirm').boundingBox()
       assert.ok(y<confirm.y||y>confirm.y+confirm.height,'confirm under first tap')
       await p.touchscreen.tap(x,y)
       if(await id('fair-cancel').isVisible())await tap('fair-cancel')
       assert.deepEqual((await read()).solo,before.solo)
     }
     if(locale==='hr'){
       await id('fair-review').focus()
       await p.keyboard.press('Enter')
       await p.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='fair-cancel')
       await p.keyboard.press('Escape')
       await id('fair-review').waitFor()
       assert.deepEqual((await read()).solo,before.solo)
     }
     await tap('fair-review')
     await p.waitForFunction(()=>document.querySelector('[data-testid=fair-confirm]')?.getAttribute('aria-disabled')!=='true')
     if(!day)await shot('review')
     if(locale==='hr'){
       await id('fair-confirm').focus()
       await p.keyboard.press('Enter')
     }else await tap('fair-confirm')
     await id('fair-stage-'+(day+1)).waitFor()
     await p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k))?.solo?.lanterns?.count===n,[key,day+1])
     const after=await read()
     assert.equal(after.solo.crews[0].gold,balance-50)
     assert.deepEqual(after.save,before.save)
     assert.equal(after.solo.lanterns.stage,day+1)
     assert.equal(await id('fair-review').count(),0)
     if(day===4)await shot('flying')
     await tap('fair-back')
     await tap('fair-open')
     if(day!==4)await id('fair-lit').waitFor()
     assert.equal(await id('fair-review').count(),0)
   }
   await open(5)
   assert.equal(await id('fair-review').count(),0)
   assert.equal(await id('fair-confirm').count(),0)
   assert.deepEqual(errors,[])
   console.log(tag,'PASS 5 stages, no double debit, progress unchanged')
 }catch(e){await shot('failed').catch(()=>{});throw e}
 finally{await ctx.close()}
}
for(const engine of [chromium,webkit]){
 const b=await engine.launch()
 try{for(const loc of Object.keys(sizes))await play(b,loc)}
 finally{await b.close()}
}
