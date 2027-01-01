// Real introductory round and five Endless plays. Numeric loopback host only.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {translate} from '../src/words.ts'
import {collect,nextPrize} from '../packages/game-core/progress.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8568/'
assert(/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(base))
const root=new URL(base),mode=process.argv[2]?.slice(2)
assert(process.argv.length===3&&['before','strict','still','interrupted'].includes(mode),'Choose one of --before, --strict, --still, --interrupted')
const still=mode==='still',interrupted=mode==='interrupted'
const dir='.cache/quality/nabke/chest-short/'+root.port+'-'+mode+'-'+Date.now()
console.log(dir)
await mkdir(dir,{recursive:true})
const storage='witlands.journey.2'

function bounds(e){
 const r=e.getBoundingClientRect()
 let left=0,right=innerWidth,top=0,bottom=innerHeight
 const scroll=[]
 for(let t=e.parentElement;t;t=t.parentElement){
   const b=t.getBoundingClientRect(),s=getComputedStyle(t)
   if(s.overflowX!=='visible'){left=Math.max(left,b.left);right=Math.min(right,b.right)}
   if(s.overflowY!=='visible'){
     top=Math.max(top,b.top);bottom=Math.min(bottom,b.bottom)
     if(t.scrollHeight>t.clientHeight+1)scroll.push([t.dataset.testid??'inner',t.scrollTop,t.scrollHeight-t.clientHeight])
   }
 }
 const cx=r.x+r.width/2,cy=r.y+r.height/2
 return {rect:[r.x,r.y,r.width,r.height].map(Math.round),scroll,center:[cx,cy],
   fits:r.x>=left-1&&r.right<=right+1&&r.y>=top-1&&r.bottom<=bottom+1,
   visible:Math.round(Math.max(0,Math.min(r.bottom,bottom)-Math.max(top,r.top))),
   disabled:e.getAttribute('aria-disabled')==='true',hit:e.contains(document.elementFromPoint(cx,cy))}
}

// Record the displayed sprite crop, not just the clock. RN Web places the img
// in a drawing surface inside the clipping frame. The last pose uses open.webp.
function watch(){
 const start=performance.now(),samples=[]
 const sample=t=>{
   const frames=[...document.images].filter(i=>i.src.includes('/treasure/reveal-'))
   let step=-1,b,source
   for(const img of frames){
     const sprite=img.parentElement,clip=sprite.parentElement
     if(getComputedStyle(clip).opacity==='0')continue
     const a=sprite.getBoundingClientRect()
     b=clip.getBoundingClientRect()
     const sheet=Number(img.src.split('/reveal-')[1][0])
     step=9*sheet+Math.round((b.x-a.x)/b.width)+3*Math.round((b.y-a.y)/b.height)
     source=img
     break
   }
   const last=[...document.images].find(i=>i.src.includes('/treasure/open.'))
   if(last){
     source=last
     step=26
     b=last.parentElement.getBoundingClientRect()
   }
   if(step>=0&&(samples.at(-1)?.step!==step||samples.at(-1)?.w!==innerWidth)){
     samples.push({step,ms:Math.round(t-start),w:innerWidth,h:innerHeight,loaded:source.naturalWidth>0,
       top:Math.round(b.top),bottom:Math.round(b.bottom)})
   }
   if(!last&&t-start<2400)requestAnimationFrame(sample)
 }
 window.chestContacts=[]
 document.addEventListener('touchstart',e=>{
   if(e.isTrusted&&performance.now()-start<1500)window.chestContacts.push(Math.round(performance.now()-start))
 },{capture:true,passive:true})
 window.chestSample=samples
 requestAnimationFrame(sample)
}

async function run(browser,locale){
 const sr=locale==='sr',viewport=sr?{width:568,height:234}:{width:844,height:390}
 const tag=browser.browserType().name()+'-'+locale
 const row={tag,viewport,sheets:[],views:{},issues:[],taps:[],connected:false,starts:0,finishes:0}
 const ctx=await browser.newContext({viewport,hasTouch:true,isMobile:true,locale:sr?'sr-RS':'en-US',
   reducedMotion:still?'reduce':'no-preference',colorScheme:sr?'dark':'light',serviceWorkers:'block'})
 const p=await ctx.newPage()
 p.setDefaultTimeout(6500)
 const id=k=>p.getByTestId(k),tr=t=>translate(locale,t)
 const btn=t=>p.getByRole('button',{name:tr(t),exact:true})
 const check=(ok,msg)=>{if(!ok&&!row.issues.includes(msg))row.issues.push(msg)}
 const frames=(count=4)=>p.evaluate(n=>new Promise(done=>{
   function frame(){if(--n)requestAnimationFrame(frame);else done(true)}
   requestAnimationFrame(frame)
 }),count)
 const shot=async name=>p.screenshot({path:dir+'/'+tag+'-'+name+'.png'})
 const save=()=>p.evaluate(k=>{
   const {save:s}=JSON.parse(localStorage.getItem(k))
   return {rounds:s.rounds,opened:s.opened,skin:s.skin,role:s.role,chosen:s.chosen,
     heroSkins:s.heroSkins,owned:s.owned,xp:s.xp,history:s.history.length,scouts:s.scouts}
 },storage)
 let phase='boot'
 const locate=async(k,e=id(k))=>{
   phase=k
   await e.waitFor()
   await frames()
   let b=await e.evaluate(bounds)
   if(!b.fits||!b.hit){
     await e.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest'}))
     await frames(7)
     b=await e.evaluate(bounds)
   }
   assert.ok(b.hit&&!b.disabled,k+' tap')
   check(b.fits,k+' cut at tap')
   row.taps.push({k,...b})
   return b.center
 }
 const tap=async(k,e)=>{
   await p.touchscreen.tap(...await locate(k,e))
   await frames()
 }
 const rounds=n=>p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k))?.save?.rounds===n,[storage,n])
 const play=async n=>{
   await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
   if(n===1)await tap('size-plus')
   await tap('drop')
   await id(n===1?'plotNext':'result-return').waitFor()
   await rounds(n)
 }
 const hero=async()=>{
   await tap('tab-Hero')
   await id('chest').waitFor()
   await frames(9)
   const link=await id('chest').evaluate(bounds)
   check(link.fits&&link.hit&&link.rect[3]>=44,'chest link clipped')
 }
 const inspect=async(name,e)=>{
   await e.waitFor()
   await frames()
   const b=row.views[name]=await e.evaluate(bounds)
   check(b.fits&&b.hit,name+' action offscreen')
   await shot(name)
   return b
 }
 await ctx.routeWebSocket('**/*',s=>s.close())
 await ctx.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin!==root.origin)return r.abort()
   if(req.method()==='GET'){
     const sheet=u.pathname.match(/\/treasure\/reveal-(\d)\./)
     if(sheet){
       row.sheets.push(Number(sheet[1]))
       if(interrupted&&sheet[1]==='1'){
         if(sr)return r.fulfill({status:503,body:''})
         // Let the first page decode. Hold the middle one far past the fallback.
         await new Promise(done=>setTimeout(done,1700))
       }
     }
     return r.continue()
   }
   if(u.pathname!=='/_play'||req.method()!=='POST'){row.forbidden=true;return r.abort()}
   const {op,game,mode}=req.postDataJSON()
   if(op==='round.start'&&game==='scale'&&mode==='endless')row.starts++
   else if(op==='round.finish'&&row.starts>row.finishes)row.finishes++
   else if(!['hello','daily.status','sync','look.set'].includes(op)){row.forbidden=true;return r.abort()}
   if(op!=='hello')return r.continue()
   const res=await r.fetch({maxRedirects:0}),reply=await res.json()
   row.connected=!!(res.ok()&&reply.ok&&reply.user)
   await r.fulfill({response:res})
 })
 p.on('pageerror',()=>{row.scriptError=true})
 try{
   await p.goto(root.href+'?locale='+locale+(sr?'&large=1':''),{waitUntil:'domcontentloaded'})
   await play(1)
   await hero()
   row.views.heroChest=await id('chest').evaluate(bounds)
   await shot('hero')
   await tap('chest')
   const more=btn('Play a round'),open=btn('Open chest'),wear=btn('Wear it')
   await inspect('locked',more)
   const remaining=p.getByText(tr('Play 2 more to unlock it.'),{exact:true})
   row.views.remaining=await remaining.evaluate(bounds)
   check(row.views.remaining.fits,'remaining rounds clipped')
   assert.equal(await open.count(),0)
   assert.equal(await wear.count(),0)
   await tap('more',more)
   await tap('launch')
   await play(2)
   await tap('retry')
   await play(3)
   await tap('result-return')
   await hero()
   await tap('chest')
   const visual=async(label,locator)=>{
     await locator.waitFor()
     const b=row.views[label]=await locator.evaluate(bounds)
     check(b.fits,label+' clipped')
     return b
   }
   const loaded=async(e)=>{
     await e.waitFor()
     await e.evaluate(img=>img.decode())
     assert.ok(await e.evaluate(i=>i.naturalWidth>0))
   }
   const art=path=>p.locator('img[src*="/'+path+'."]').first()
   const turn=async portrait=>{
     const v=portrait?{width:320,height:568}:viewport
     await p.setViewportSize(v)
     await p.waitForFunction(v=>innerWidth===v.width&&innerHeight===v.height,v)
     await frames(6)
   }
   const claim=async num=>{
     const key='prize'+num,prior=await save()
     assert.equal(prior.rounds,num*3)
     assert.equal(prior.opened,num-1)
     assert.equal(prior.history,num*3)
     const prize=nextPrize(prior)
     assert.ok(prize)
     const name='Emberfall '+(num===1?'Knight':'Mage')
     const title=p.getByText(tr(name),{exact:true})
     const piece=prize.role+'-'+prize.skin
     assert.equal(piece,num===1?'knight-1':'mage-1')
     const outfit='wardrobe/'+piece
     await loaded(art('treasure/closed'))
     await inspect(key+'-ready',open)
     await visual(key+'-closed',art('treasure/closed'))
     await visual(key+'-title',title)
     assert.equal(await id('chest-try').count(),0)
     const point=await locate('open',open)
     await p.evaluate(watch)
     for(let i=0;i<3;i++)await p.touchscreen.tap(...point)
     await wear.waitFor()
     assert.equal(await wear.getAttribute('aria-disabled'),'true')
     if(num===2)await turn(true)
     await p.waitForTimeout(num===1?610:350)
     await shot(key+'-moving')
     if(num===2)await turn(false)
     const final=async suffix=>{
       await loaded(art('treasure/open'))
       await loaded(art(outfit))
       await p.waitForFunction(t=>[...document.querySelectorAll('[role=button]')].some(e=>
         e.getAttribute('aria-label')===t&&e.getAttribute('aria-disabled')!=='true'),tr('Wear it'))
       await frames(7)
       await inspect(suffix,wear)
       await visual(suffix+'-outfit',art(outfit))
       await visual(suffix+'-open',art('treasure/open'))
       await visual(suffix+'-title',title)
       await visual(suffix+'-added',p.getByText(tr('Added to your wardrobe'),{exact:true}))
       await visual(suffix+'-back',btn('Back'))
       if(num===1)await visual(suffix+'-preview',id('chest-try'))
       else assert.equal(await id('chest-try').count(),0)
     }
     await final(key+'-held')
     const sample=row[key]=await p.evaluate(()=>window.chestSample)
     assert.equal(sample.at(-1)?.step,26)
     if(still||interrupted){
       assert.deepEqual(sample.map(s=>s.step),[26])
       if(still)assert.deepEqual(row.sheets,[])
       if(interrupted){
         assert.ok(row.sheets.includes(1)&&!row.sheets.includes(2))
         assert.ok(sample.at(-1).ms<1300,'stalled art held the reward')
       }
     }else{
       assert.ok([0,1,2].every(page=>sample.some(s=>s.loaded&&s.step<26&&Math.floor(s.step/9)===page)))
       if(num===2)assert.ok(sample.some(s=>s.w===320&&s.step<26),'rotation during opening')
     }
     // Retain transition samples, but judge sustained clipping within a single viewport.
     const cut=s=>s.top< -1||s.bottom>s.h+1
     check(!sample.some((s,i)=>i&&s.w===sample[i-1].w&&cut(s)&&cut(sample[i-1])),key+' animation clipped')
     const touches=row[key+'Taps']=await p.evaluate(()=>window.chestContacts)
     assert.equal(touches.length,3)
     if(still)assert.ok(touches[2]-touches[0]<380,'rapid taps must exercise the reduced-motion guard')
     else assert.ok(touches[2]<sample.at(-1).ms,'taps must precede equip')
     const expected=collect(prior)
     assert.equal(expected.heroSkins.length,prior.heroSkins.length+1)
     assert.equal(expected.opened,num)
     assert.ok(!prior.heroSkins.includes(piece)&&expected.heroSkins.includes(piece))
     row[key+'Grant']=await save()
     assert.deepEqual(row[key+'Grant'],expected)
     if(num===1){
       // Inspect the local fitting only. Leave the preview page immediately via Back.
       await tap('chest-try')
       await id('fitting-after').waitFor()
       assert.equal(await id('fitting-after').getAttribute('aria-pressed'),'true')
       await turn(true)
       await tap('fitting-done')
       await tap('shop-back')
       await final('preview-return')
       assert.deepEqual(await save(),expected)
       await turn(false)
       await final('turned')
     }
     await tap('wear',wear)
     await id('chest').waitFor()
     const equipped={...expected,role:prize.role,skin:prize.skin,chosen:true}
     await p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).save.skin===n,[storage,prize.skin])
     assert.deepEqual(await save(),equipped)
     const pose=id('hero-pose').locator('img[src*="/'+outfit+'."]').first()
     await loaded(pose)
     await visual(key+'-pose',pose)
     await shot(key+'-worn')
     await tap('tab-Map')
     await id('plotNext').waitFor()
     phase=key+'-persist'
     await p.reload()
     await id('plotNext').waitFor()
     await hero()
     await loaded(pose)
     row[key+'Saved']=await save()
     assert.deepEqual(row[key+'Saved'],equipped)
     await tap('chest')
     await more.waitFor()
     assert.equal(await open.count(),0)
     assert.equal(await wear.count(),0)
     assert.equal(await id('chest-try').count(),0)
     assert.deepEqual(await save(),equipped)
   }
   await claim(1)
   await tap('more',more)
   await tap('launch')
   await play(4)
   for(const i of [5,6]){
     await tap('retry')
     await play(i)
   }
   await tap('result-return')
   await hero()
   await tap('chest')
   await claim(2)
   await tap('back',btn('Back'))
   await id('chest').waitFor()
   await tap('tab-Map')
   await id('plotNext').waitFor()
   assert.deepEqual(await save(),row.prize2Saved)
   assert.equal(row.starts,5)
   assert.equal(row.finishes,5)
   row.complete=true
 }catch(e){
   row.error=phase+' '+e.name+' '+e.stack?.match(/chest-short\.mjs:(\d+)/)?.[1]
   await shot('error').catch(()=>{})
 }finally{
   await ctx.close()
   await writeFile(dir+'/'+tag+'.json',JSON.stringify(row,null,2))
   console.log(tag,row.error??'done',row.starts,row.finishes,row.issues.join(', '))
   if(!row.complete||row.error||row.forbidden||row.scriptError||!row.connected||mode!=='before'&&row.issues.length)process.exitCode=1
 }
}
await Promise.all([chromium,webkit].map(async type=>{
 const browser=await type.launch()
 try{await Promise.all(['sr','en'].map(l=>run(browser,l)))}finally{await browser.close()}
}))
