// Run only against the private web export, with the serial browser slot.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {knowledgeQuestions} from '../packages/game-core/clueKnowledge.ts'
import {chain} from '../packages/game-core/scale.ts'
import {sequenceScore,solveSequence,specimenCm} from '../packages/game-core/scaleSequence.ts'
import {translate} from '../src/words.ts'
import places from '../content/touchdown/atlas/places.json' with {type:'json'}

const [port,only,section,engine="chromium"]=process.argv.slice(2)
assert(/^\d{4,5}$/.test(port)&&Number(port)<=65535)
const base='http://127.0.0.1:'+port+'/'
const root='.cache/quality/arcade-choices/'+port+'-'+Date.now()
const profiles=[['sr',320,568],['bs',568,250],['en',390,844],['hr',640,320]]
const cases=profiles.filter(([l])=>!only||only==='all'||l===only)
assert(cases.length&&(!section||['scale','quiz','menu','atlas'].includes(section)))
const failures=[]
const key='witlands.journey.2'
await mkdir(root,{recursive:true})
console.log(root)

async function run(browser,[locale,width,height]){
 const page=await browser.newPage({viewport:{width,height},locale,isMobile:true,hasTouch:true,
   serviceWorkers:'block',reducedMotion:locale==='en'?'no-preference':'reduce'})
 page.setDefaultTimeout(7000)
 const tag=locale+'-'+width+'x'+height
 const record={tag,shots:[],geometry:[],issues:[],checks:[],overflows:[]}
 const issue=detail=>{record.issues.push(detail);console.error(tag,detail)}
 const id=k=>page.getByTestId(k)
 const txt=k=>id(k).innerText().then(s=>s.trim())
 const shot=async name=>{
   await page.evaluate(async()=>{await document.fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))})
   const file=tag+'-'+name+'.png'
   await page.screenshot({path:root+'/'+file})
   record.shots.push(file)
 }
 const saved=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
 page.on('pageerror',e=>issue(e.message))
 await page.routeWebSocket('**/*',s=>{issue('WebSocket blocked');s.close()})
 await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url())
   if(req.method()!=='GET'||u.origin+'/'!==base||u.pathname.startsWith('/_play')){
     issue('Blocked '+req.method()+' '+u.pathname)
     return route.abort()
   }
   if(!req.isNavigationRequest())return route.continue()
   const response=await route.fetch({maxRedirects:0})
   assert.equal(response.status(),200)
   return route.fulfill({response,body:(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')})
 })
 async function hit(k,scroll=false){
   const el=id(k)
   await el.waitFor()
   if(scroll)await el.scrollIntoViewIfNeeded()
   const b=await el.evaluate(e=>{
     const {x,y,width:w,height:h}=e.getBoundingClientRect()
     return {x,y,w,h,center:e.contains(document.elementFromPoint(x+w/2,y+h/2)),
       onScreen:x>=-1&&y>=-1&&x+w<=innerWidth+1&&y+h<=innerHeight+1}
   })
   record.geometry.push({k,...b})
   if(!b.onScreen||!b.center||b.w<43.99||b.h<43.99)issue(k+' '+JSON.stringify(b))
 }
 async function tap(k,scroll=false){
   await hit(k,scroll)
   await id(k).tap()
 }
 const press=k=>tap(k,true)
 async function inspect(name,scope){
   await shot(name)
   // Font ascent can exceed a line box even with every glyph visible.
   // Keep small overhangs for screenshot review. Fail missing lines or width.
   const overflows=await id(scope).evaluate(e=>[...e.querySelectorAll('*')].filter(n=>
     [...n.childNodes].some(c=>c.nodeType===3&&c.textContent.trim())&&
     (n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+1)).map(n=>({
       label:n.textContent,dx:n.scrollWidth-n.clientWidth,dy:n.scrollHeight-n.clientHeight,
       overflow:getComputedStyle(n).overflow,lineHeight:getComputedStyle(n).lineHeight
     })))
   if(overflows.length)record.overflows.push({name,overflows})
   for(const o of overflows)if(o.dx>1||o.dy>3)issue(name+' overflow '+JSON.stringify(o))
 }
 async function play(){
   await page.reload()
   await id('tab-Play').tap()
   await id('play-options').waitFor()
 }
 async function menu(){
   await tap('play-options')
   await id('arcade-options').waitFor()
 }
 async function legacy(){
   await shot('play')
   await menu()
   await inspect('menu','arcade-options')
   const order=()=>page.locator('[data-testid^=start-]').evaluateAll(els=>els.map(e=>e.dataset.testid))
   const original=await order()
   await press('fav-line')
   await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).save.favourites?.includes('line'),key)
   assert.deepEqual(await order(),original)
   await play()
   await menu()
   assert.equal(await id('fav-line').getAttribute('aria-pressed'),'true')
   await press('fav-line')
   await page.waitForFunction(k=>!JSON.parse(localStorage.getItem(k)).save.favourites?.includes('line'),key)
   await press('difficulty-hard')
   await press('start-line')
   await id('line-board').waitFor()
   assert.match(await txt('line-progress'),/49/)
   await shot('line')
   await tap('line-exit')
   await menu()
   assert.match(await txt('extra-Instinct'),/\b16\b/)
   await press('extra-Instinct')
   await id('instinct-studio').waitFor()
   await shot('instinct')
   await press('practice-circle')
   await id('instinct-circle').waitFor()
   await tap('instinct-back')
   await id('instinct-studio').waitFor()
   await tap('instinct-back')
   await id('play-options').waitFor()
 }
 async function scale(){
   const before=(await saved()).history
   await menu()
   await press('extra-ScaleSequence')
   await id('scale-sequence').waitFor()
   for(const mode of ['pair','order','gap']){
     await tap('scale-mode-'+mode)
     for(let turn=0;turn<5;turn++){
       const label=mode+'-'+turn
       await page.waitForSelector('[data-testid="scale-choice-0"]:not([aria-disabled="true"])')
       const options=page.locator('[data-testid^="scale-choice-"]')
       const labels=await options.evaluateAll(els=>els.map(el=>el.getAttribute('aria-label').trim()))
       let q
       if(mode==='gap'){
         const s=await id('scale-span').boundingBox(),r=await id('scale-reference').boundingBox()
         const ref=await id('scale-bench').innerText()
         const cm=Number(ref.match(/(\d+) (cm|см)/)?.[1])
         const span=Math.round(cm*s.width/r.width)
         const values=labels.map(v=>parseInt(v,10))
         assert.ok(values.includes(span),'gap '+JSON.stringify({cm,span,values,ref}))
         q={mode,span,options:values}
       }else{
         const pieces=labels.map(v=>chain.findIndex(p=>translate(locale,p.name)===v))
         assert.ok(pieces.every(i=>i>=0),JSON.stringify(labels))
         assert.equal(new Set(pieces.map(i=>chain[i].axis)).size,1)
         assert.equal(pieces.length,mode==='pair'?2:turn<2?3:4)
         q={mode,pieces}
       }
       const answer=solveSequence(q)
       const choice=turn===0?(mode==='order'?[...answer].reverse():[(answer[0]+1)%labels.length]):answer
       if(turn===0||turn===4)await inspect(label,'scale-sequence')
       if(mode==='order'&&turn===0){await tap('scale-choice-0');await tap('scale-undo')}
       for(const i of choice)await tap('scale-choice-'+i)
       await tap('scale-check')
       const next=turn===4?'scale-again':'scale-next'
       await id(next).waitFor()
       assert.ok((await txt('scale-feedback')).endsWith(sequenceScore(q,choice)+'/100'))
       if(mode==='gap')assert.equal(parseInt(await txt('scale-span-value')),q.span)
       else for(const [i,p] of q.pieces.entries()){
         const measure=await txt('scale-measure-'+i)
         assert.ok(measure.includes(specimenCm(p)+' '),measure)
       }
       if(turn===0||turn===4)await inspect(label+'-reveal','scale-sequence')
       if(turn===4)assert.match(await txt('scale-turn'),/80$/)
       await tap(next)
     }
     assert.match(await txt('scale-turn'),/1\s*\/\s*5/)
   }
   await tap('scale-exit')
   await id('play-options').waitFor()
   assert.deepEqual((await saved()).history,before)
 }
 async function quiz(){
   await menu()
   await press('extra-Cluefall')
   await id('clue-line').waitFor()
   assert.equal(await id('clue-knowledge').getAttribute('aria-pressed'),'true')
   const line=await txt('clue-line')
   const q=knowledgeQuestions.find(q=>q.lines[locale][0]===line)
   assert.ok(q,line)
   await tap('clue-back')
   await menu()
   await press('extra-Cluefall')
   assert.equal(await txt('clue-line'),line)
   await tap('clue-more')
   assert.equal(await txt('clue-line'),q.lines[locale][1])
   await shot('knowledge')
   await tap('clue-history')
   assert.equal(await txt('clue-note-0'),line)
   assert.equal(await txt('clue-note-1'),q.lines[locale][1])
   assert.equal(await id('clue-note-2').count(),0)
   assert.equal(await id('clue-sources').count(),0)
   await hit('clue-close')
   await page.keyboard.press('2')
   await shot('knowledge-history')
   await tap('clue-close')
   await id('clue-close').waitFor({state:'hidden'})
   assert.equal(await id('clue-why').count(),0)
   await tap('clue-back')
   await menu()
   await press('extra-Cluefall')
   assert.equal(await txt('clue-line'),q.lines[locale][1])
   assert.match(await txt('clue-value'),/^70/)
   const labels=await page.locator('[data-testid^=clue-option-]').evaluateAll(els=>els.map(n=>n.getAttribute('aria-label')))
   const i=labels.findIndex(s=>s.endsWith(' · '+q.name[locale]))
   assert.ok(i>=0,labels.join())
   await tap('clue-option-'+i)
   assert.equal(await txt('clue-why'),q.why[locale])
   assert.match(await txt('clue-total'),/^70\//)
   await shot('knowledge-reveal')
   await tap('clue-history')
   assert.equal(await txt('clue-note-2'),q.lines[locale][2])
   assert.ok((await txt('clue-sources')).includes(new URL(q.sources[0]).hostname.replace(/^www\./,'')))
   await id('clue-sources').scrollIntoViewIfNeeded()
   await shot('knowledge-sources')
   await tap('clue-close')
   await id('clue-close').waitFor({state:'hidden'})
   await tap('clue-next')
   await id('clue-more').waitFor()
   const next=await txt('clue-line')
   assert.notEqual(next,line)
   await tap('clue-back')
   await menu()
   await press('extra-Cluefall')
   assert.equal(await txt('clue-line'),next)
   assert.match(await txt('clue-total'),/^70\//)
   await tap('clue-back')
   await id('play-options').waitFor()
 }
 async function atlas(){
   await press('pick-touchdown')
   await menu()
   await press('difficulty-hard')
   await press('region-europe')
   await shot('regions')
   await press('start-touchdown')
   const name=await txt('touchdown-city')
   assert.ok(places.some(p=>p.names[locale]===name&&p.level==='hard'&&p.region==='europe'),name)
   await id('coordinates').waitFor()
   await tap('zoom-in')
   await shot('atlas')
   await tap('touchdown-action')
   await id('atlas-discovery').waitFor()
   assert.equal(await txt('atlas-discovery'),places.find(p=>p.names[locale]===name).discovery[locale])
   await inspect('atlas-reveal','touchdown')
   await tap('touchdown-action')
   await id('results').waitFor()
   const item=(await saved()).history[0]
   assert.equal(item.game,'touchdown')
   assert.equal(item.edition,'atlas-1')
   assert.equal(item.variant,'europe')
   assert.equal(item.difficulty,'hard')
   await shot('result')
 }
 try{
   await page.goto(base+'?locale='+locale+(locale==='sr'?'&large=1':''))
   await id('size-plus').tap()
   await id('drop').tap()
   await id('plotNext').waitFor()
   await play()
   for(const [name,fn] of Object.entries({menu:legacy,scale,quiz,atlas})){
     if(section&&section!==name)continue
     try{
       if(!await id('play-options').count())await play()
       await fn()
       record.checks.push(name)
     }catch(e){
       issue(name+' '+e.message.slice(0,400))
       await shot('failure-'+name)
     }
   }
 }catch(e){issue(e.message.slice(0,400));await shot('failure')}
 finally{
   await page.close()
   await writeFile(root+'/'+tag+'.json',JSON.stringify(record,null,2))
   if(record.issues.length)failures.push(tag)
   console.log(tag,record.checks)
 }
}
assert(['chromium','webkit'].includes(engine))
const browser=engine==='webkit'?await webkit.launch():await chromium.launch({args:['--disable-background-networking','--disable-component-update','--disable-sync']})
try{for(const profile of cases)await run(browser,profile)}
finally{await browser.close()}
assert.deepEqual(failures,[])
