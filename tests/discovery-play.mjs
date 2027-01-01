import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {chain,meters} from '../packages/game-core/scale.ts'
import {generateDiscovery,reviewDiscovery} from '../packages/game-core/discovery.ts'
import additions from '../art/benchmarks/discovery/sizes.json' with {type:'json'}
import household from '../art/benchmarks/sizes.json' with {type:'json'}
import anchors from '../art/scale/anchors.json' with {type:'json'}

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d{1,5}\/$/.test(base)&&new URL(base).href===base)
const catalog=[...chain.filter(x=>x.id!=='moon').map(x=>({...x,meters:meters(x)})),...additions]
const fresh=additions.map(x=>x.id)
const bounds=new Map([...household,...additions].map(x=>[x.id,x]))
for(const [id,x] of Object.entries(anchors))bounds.set(id,{width:x.pxWidth,height:x.pxHeight})
bounds.set('fridge',{width:338,height:687})
const engine=process.env.ENGINE==='webkit'?webkit:chromium
const dir='.cache/quality/cipher/discovery/'+new URL(base).port+'/'+engine.name()
await mkdir(dir,{recursive:true})
const key='witlands.journey.2'
const browser=await engine.launch()
try{
 for(const [locale,width,height,colorScheme] of [['sr',320,568,'dark'],['hr',568,234,'light'],['bs',390,844,'light'],['en',1280,800,'dark']]){
   if(process.env.LOCALE&&process.env.LOCALE!==locale)continue
   const mobile=width<600
   const ctx=await browser.newContext({viewport:{width,height},locale,colorScheme,hasTouch:mobile,isMobile:mobile,
     serviceWorkers:'block',reducedMotion:locale==='sr'?'reduce':'no-preference'})
   const p=await ctx.newPage(),id=k=>p.getByTestId(k),d=k=>id('discovery-'+k),errors=[],calls=[]
   p.on('pageerror',e=>errors.push(e.message))
   p.setDefaultTimeout(8000)
   await ctx.routeWebSocket('**/*',s=>s.close())
   await ctx.route('**/*',r=>{
     const req=r.request()
     if(req.method()!=='GET')calls.push(req.postDataJSON()?.op)
     return req.method()==='GET'&&new URL(req.url()).origin+'/'===base?r.continue():r.abort()
   })
   const save=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
   const press=async k=>mobile?id(k).tap():id(k).click()
   const read=async()=>Number(await d('rail').getAttribute('aria-valuenow'))
   const capture=async name=>{
     await p.evaluate(async()=>{
       await document.fonts.ready
       await Promise.all([...document.images].map(e=>e.decode().catch(()=>{})))
       await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
     })
     await p.screenshot({path:dir+'/'+locale+'-'+name+'.png'})
   }
   const inspect=async()=>{
     const issues=await id('discovery').evaluate(root=>{
       const bad=[]
       for(const el of root.querySelectorAll('[role=button],[data-testid=discovery-rail],div[dir=auto]')){
         const b=el.getBoundingClientRect()
         if(!b.width||!b.height)continue
         if(b.left<-.5||b.top<-.5||b.right>innerWidth+.5||b.bottom>innerHeight+.5||
           (el.getAttribute('role')==='button'&&Math.min(b.height,b.width)<43.9)||
           (el.childElementCount===0&&(el.scrollHeight>el.clientHeight+1||el.scrollWidth>el.clientWidth+1)))
           bad.push([el.dataset.testid,el.textContent,b.toJSON()])
       }
       return bad
     })
     assert.deepEqual(issues,[])
   }
   const ready=()=>p.waitForFunction(()=>['reference','subject'].every(k=>{
     const img=document.querySelector('[data-testid=discovery-'+k+'] img')
     return img?.complete&&img.naturalWidth===768
   })&&document.querySelector('[data-testid=discovery-lock]')?.getAttribute('aria-disabled')!=='true')
   const checkSpan=async(t,v)=>{
     const captions=await d('stage').evaluate(el=>Array.from(el.previousElementSibling.children,x=>x.firstElementChild.textContent.trim()))
     assert.equal(captions.length,2)
     assert.ok(captions.every(Boolean),JSON.stringify(captions))
     const unitLabel=await d('known').innerText()
     const unitNumber=Number(unitLabel.split(' ')[0].replace(',','.'))
     assert.ok(Math.abs(unitNumber-(t.start<1?t.start*100:t.start))<=.0051)
     // The first stage layout can arrive between two async locator reads.
     // Read the two image planes in one frame after the stage has fitted.
     const [left,right]=await p.evaluate(async()=>{
       await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
       return ['reference','subject'].map(k=>document.querySelector('[data-testid=discovery-'+k+']').getBoundingClientRect().width)
     })
     const span=(side,id,axis)=>side*bounds.get(id)[axis==='height'?'height':'width']/768
     const a=span(left,t.referenceId,t.referenceAxis),b=span(right,t.id,t.axis)
     assert.ok(Math.abs(b-a*v/t.start)<.3,[a,b,t.start,v].join(' '))
   }
   try{
     await p.goto(base)
     await id('drop').waitFor({timeout:18000})
     await p.waitForFunction(k=>!!localStorage.getItem(k),key)
     await p.evaluate(([k,l])=>{
       const data=JSON.parse(localStorage.getItem(k))
       data.save.locale=l
       Object.assign(data.save.settings,{large:l!=='en',calm:l==='sr',reduced:l==='sr',sound:false,music:false})
       localStorage.setItem(k,JSON.stringify(data))
     },[key,locale])
     await p.reload()
     for(const k of ['size-plus','drop','tab-Play','pick-scale','mode-endless']){
       if(await id('network-notice').isVisible())await press('network-notice')
       await press(k)
     }
     await d('start').waitFor()
     if(await id('network-notice').isVisible())await press('network-notice')
     const before=await save()
     calls.length=0
     await press('discovery-start')
     await ready()
     const raw=await id('discovery').getAttribute('data-discovery-seed')
     assert.ok(raw)
     const seed=Number(raw),round=generateDiscovery(seed,catalog,fresh),guesses=[]
     for(const [i,t] of round.items.entries()){
       await ready()
       assert.equal(await d('step').innerText(),(i+1)+'/3')
       for(const k of ['score','review','truth','error','ratio'])assert.equal(await d(k).count(),0)
       assert.equal(await read(),t.start)
       await checkSpan(t,t.start)
       await capture('pair'+i)
       await inspect()
       if(i===0){
         await press('discovery-plus')
         assert.ok(await read()>t.start)
         await press('discovery-minus')
         const b=await d('rail').boundingBox()
         await p.mouse.move(b.x+b.width/2,b.y+b.height/2)
         await p.mouse.down()
         await p.mouse.move(b.x+b.width*.65,b.y+b.height/2,{steps:4})
         await p.mouse.up()
         assert.ok(await read()>t.start)
       }else if(i===1){
         await d('rail').focus()
         for(const [k,v] of [['Home',t.start/8],['End',t.start*8],['r',t.start],['PageDown',t.start/2]]){
           await p.keyboard.press(k)
           assert.ok(Math.abs(await read()-v)<1e-7,k)
         }
       }else{
         const b=await d('stage').boundingBox()
         await p.mouse.move(b.x+b.width*.7,b.y+b.height*.75)
         await p.mouse.down()
         await p.mouse.move(b.x+b.width*.7,b.y+b.height*.55,{steps:4})
         await p.mouse.up()
         assert.ok(await read()>t.start)
       }
       guesses.push(await read())
       await checkSpan(t,guesses[i])
       if(!mobile){await d('lock').focus();await p.keyboard.press('Enter')}
       else await press('discovery-lock')
     }
     await d('review').waitFor()
     const review=reviewDiscovery(round,catalog,guesses)
     assert.equal(await d('score').innerText(),review.score+'/100')
     for(const [j,m] of review.marks.entries()){
       await ready()
       await capture('review'+j)
       await inspect()
       await checkSpan(round.items[j],m.meters)
       const parse=s=>Number(s.replace(',','.').replace('\u2212','-').replace('%',''))
       const actual=await d('truth').innerText()
       assert.ok(Math.abs(parse(actual.split(' ')[0])-(m.meters<1?m.meters*100:m.meters))<=.0051)
       assert.ok(Math.abs(parse(await d('error').innerText())-(m.ratio-1)*100)<=.0051)
       if(j<2)await press('discovery-next')
     }
     await press('discovery-again')
     await ready()
     assert.equal(await d('score').count(),0)
     assert.equal(Number(await id('discovery').getAttribute('data-discovery-seed')),(seed+1)>>>0)
     await press('discovery-exit')
     await d('start').waitFor()
     assert.deepEqual(await save(),before)
     assert.deepEqual(calls.filter(op=>op!=='hello'),[])
     assert.deepEqual(errors,[])
     console.log(locale,width,height,seed,round.items.map(t=>t.id),review.score,'scale, gestures, review, reset, save passed')
   }catch(e){
     await capture('failure')
     throw e
   }finally{await ctx.close()}
 }
}finally{await browser.close()}
