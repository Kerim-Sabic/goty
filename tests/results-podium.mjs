import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {writeFile,mkdir} from 'node:fs/promises'
import {collections} from '../packages/game-core/realmWardrobe.ts'
import {top,topTurns} from '../packages/game-core/top.ts'
import {init,reward} from '../packages/game-core/progress.ts'
import {earnedCollections} from '../packages/game-core/expedition.ts'
const before=process.argv.includes('--before')
const base=process.env.GAME_URL??(before?'http://127.0.0.1:8677/':'')
assert(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base),'Set GAME_URL to a loopback export with trailing slash')
const out='.cache/quality/mesa/results-podium/'+new URL(base).port+(before?'-before/':'/')
await mkdir(out,{recursive:true})
const storage='witlands.journey.2'
function fixture(locale,single){
  let s={...init(locale),started:true,chosen:true}
  Object.assign(s.settings,{large:locale==='sr',sound:false,haptics:false,music:false})
  for(const [game,count] of [['perfect',5],['line',4],['scale',single?1:2]])
    for(let seed=1;seed<=count;seed++)
      s=reward(s,{game,seed,mode:'endless',day:'2026-12-30',ms:2500,score:40})
  assert.deepEqual(earnedCollections(s),[])
  return s
}

// Include the nested Results scroller. A visible outer rectangle alone can be misleading.
function bounds(el){
  const r=el.getBoundingClientRect()
  let l=0,t=0,b=innerHeight,h=innerWidth
  const scroll=[]
  for(let e=el.parentElement;e;e=e.parentElement){
    const v=e.getBoundingClientRect(),s=getComputedStyle(e)
    if(s.overflowX!=='visible'){l=Math.max(l,v.left);h=Math.min(h,v.right)}
    if(s.overflowY!=='visible'){
      t=Math.max(t,v.top);b=Math.min(b,v.bottom)
      if(e.scrollHeight>e.clientHeight+1)scroll.push([e.scrollTop,e.scrollHeight-e.clientHeight])
    }
  }
  const point=[r.x+r.width/2,r.y+r.height/2]
  return {rect:[r.x,r.y,r.width,r.height].map(Math.round),point,scroll,
    fits:r.left>=l-1&&r.top>=t-1&&r.right<=h+1&&r.bottom<=b+1,
    height:Math.round(Math.max(0,Math.min(b,r.bottom)-Math.max(t,r.top))),
    hit:el.contains(document.elementFromPoint(...point)),size:r.width>=43.5&&r.height>=43.5}
}


// Installed before the last Next. Sample the first Results frame even if the score is absent.
function watch(){
 const get=k=>document.querySelector('[data-testid="'+k+'"]')
 const rect=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round)}
 function visible(el){
   if(!el)return false
   const r=el.getBoundingClientRect()
   let opacity=1
   for(let a=el;a;a=a.parentElement){
     const s=getComputedStyle(a)
     if(s.visibility!=='visible'||s.display==='none')return false
     opacity*=Number(s.opacity)
   }
   return opacity>.01&&r.width>0&&r.height>0&&r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1
 }
 let start,last,release
 const trace=[]
 document.addEventListener('pointerup',()=>release=performance.now(),{once:true,capture:true})
 function tick(){
   const root=get('results'),now=performance.now()
   if(root){
     start??=now
     const t=Math.round(now-start),num=get('result-score')
     const pets=[...root.querySelectorAll('[data-testid^="result-companion-"]')].map(el=>{
       const img=el.querySelector('img')
       // RN Web paints the background sibling. Its img is transparent and only indicates decode.
       const paint=img?.previousElementSibling
       return {shadow:!!el.querySelector('[data-testid^="result-shadow-"]'),rect:rect(paint??el),shown:visible(paint??el),loaded:!!img?.naturalWidth&&!!paint&&getComputedStyle(paint).backgroundImage.includes(img.src),path:img?.src.split('/').slice(-2).join('/').split('.')[0]}
     })
     const img=root.querySelector('img[src*="wardrobe/knight-0"]')
     let pose='idle'
     if(img?.src.includes('-cheer')){
       const r=img.getBoundingClientRect()
       let a=img.parentElement
       while(a&&a.getBoundingClientRect().width>r.width/2)a=a.parentElement
       if(a){
         const q=a.getBoundingClientRect()
         pose=Math.round((q.x-r.x)/q.width)+4*Math.round((q.y-r.y)/q.width)
       }
     }
     const frame={score:num?.innerText,visible:visible(num),best:get('result-stats')?.innerText.split('\n')[0],
       medal:!!root.querySelector('img[src*="icons/medal"]'),pose,pets}
     const state=JSON.stringify(frame)
     if(last!==state)trace.push({t,...frame})
     last=state
     window.podiumTime=t
     if(t>=2000){window.podium={delay:Math.round(start-release),trace};return}
   }
   requestAnimationFrame(tick)
 }
 requestAnimationFrame(tick)
}

async function check(b,profile){
 const tag=b.browserType().name()+'-'+profile
 const [size,kind,motion]=profile.split('-'),width=+size,height=width===568?234:width===390?844:568,locale=width===390?'en':'sr'
 const p=await b.newPage({viewport:{width,height},locale,reducedMotion:motion==='reduced'?'reduce':'no-preference',hasTouch:true,isMobile:true,serviceWorkers:'block'})
 p.setDefaultTimeout(6000)
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 try{
 const id=k=>p.getByTestId(k),tap=k=>id(k).tap(),shot=k=>p.screenshot({path:out+tag+'-'+k+'.png'})
 await p.routeWebSocket('**/*',s=>s.close())
 await p.route('**/*',async r=>{
   const url=new URL(r.request().url())
   if(r.request().method()!=='GET'||url.origin+'/'!==base)return r.abort()
   if(!before&&['calm','reduced'].includes(motion)&&/-wear\/\d+-pet[.]/.test(url.pathname)){
     await new Promise(resolve=>setTimeout(resolve,335))
   }
   return r.continue()
 })
 const url=base+'?locale='+locale+(locale==='sr'?'&large=1':'')+'&game=top&mode=endless&seed=870&difficulty=medium'
 await p.goto(url)
 if(kind==='award'){
   await p.waitForFunction(k=>!!localStorage.getItem(k),storage)
   const initial=fixture(locale,motion==='single')
   Object.assign(initial.settings,{calm:motion==='calm',reduced:motion==='reduced'})
   await p.evaluate(([k,s])=>{let j=JSON.parse(localStorage.getItem(k));j.save=s;j.solo.players.traveller.scouts=s.scouts;localStorage.setItem(k,JSON.stringify(j))},[storage,initial])
   await p.reload()
 }
 const turns=topTurns(top.generate(870,'medium',locale,'endless'))
 const score=kind==='zero'?0:kind==='award'?80:100
 const count=Math.min(score/10+1,10)
 for(let i=0;i<count;i++){
   const side=i===score/10?1-turns[i].winner:turns[i].winner
   await tap(side?'top-right':'top-left')
   await id('top-next').waitFor()
   if(i===count-1)break
   await tap('top-next')
 }
 await shot('verdict')
 await p.evaluate(watch)
 await tap('top-next')
 await id('results').waitFor()
 await shot('entry')
 await p.waitForFunction(()=>window.podiumTime>=900)
 await shot('landing')
 await p.waitForFunction(()=>window.podium)
 await shot('settled')
 const log=await p.evaluate(()=>window.podium)
 const {trace}=log,first=trace[0],last=trace.at(-1)
 const families=kind==='award'?(motion==='single'?[0]:[0,3]):[]
 const quiet=motion==='reduced'||motion==='calm'
 const cards=families.map(i=>'outfit-earned-'+i)
 const actions=['retry','result-return','result-atlas','share',...cards]
 log.boxes={}
 for(const key of ['result-verdict','result-score','result-stats',...actions]){
   const el=id(key)
   const box=log.boxes[key]=await el.evaluate(bounds)
   box.text=await el.innerText()
   box.clipped=await el.evaluate(e=>[e,...e.querySelectorAll('*')].some(n=>n.childElementCount===0&&n.textContent?.trim()&&
     (n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+1)))
 }
 await writeFile(out+tag+'.json',JSON.stringify(log,null,2))
 console.log(tag,'first',first.score,'final at',trace.find(x=>x.score===String(score))?.t,'ms','pets',last.pets.length,'medal',first.medal)
 for(const [key,m] of Object.entries(log.boxes)){
   assert(m.fits&&!m.clipped&&m.text.trim(),key+' '+JSON.stringify(m))
   if(actions.includes(key))assert(m.size&&m.hit,key+' touch')
 }
 const title=log.boxes['result-verdict'].text
 assert(title.includes((locale==='sr'?['Рунда завршена','Савршено','Одлична рунда']:['Round complete','Perfect','Great round'])[['zero','win','award'].indexOf(kind)]),title)
 assert.equal(last.score,String(score))
 assert(last.visible)
 assert.equal(last.best,(locale==='sr'?'Почетник · Рекорд ':'Rookie · Best ')+score)
 const state=()=>p.evaluate(key=>JSON.parse(localStorage.getItem(key)).save,storage)
 const paid=await state()
 assert.equal(paid.rounds,kind==='award'?(motion==='single'?11:12):1)
 assert.equal(paid.stats.top.best,score)
 assert.deepEqual(earnedCollections(paid),families)
 assert.equal(await p.locator('[data-testid^="outfit-earned-"]').count(),cards.length)
 if(!before){
   assert(trace.every(x=>x.visible&&x.score===String(score)&&!x.medal&&x.best===last.best),'inconsistent score, record or medal')
   if(quiet||!score)assert(trace.every(x=>x.pose===first.pose))
   else assert(trace.some(x=>x.pose>=5&&x.pose<=7)&&last.pose==='idle')
   assert.equal(last.pets.length,families.length)
   for(const [j,i] of families.entries()){
     const family=collections[i],pet=last.pets[j]
     assert.equal(pet.path,family.looks[family.mascot].pet)
     assert(pet.shown&&pet.loaded&&pet.shadow,JSON.stringify(pet))
     assert(!trace.some(x=>x.pets[j]?.shadow&&!x.pets[j].loaded),'shadow without a decoded pet')
     assert((await id(cards[j]).innerText()).includes(family.title))
     await id('result-companion-'+j).waitFor()
     if(quiet)assert(trace.every(x=>x.pets[j]?.shown&&String(x.pets[j].rect)===String(pet.rect)),'quiet motion')
     if(!quiet){
       const start=trace.find(x=>x.pets[j]?.shown&&x.pets[j].loaded)
       const land=trace.find(x=>x.pets[j]?.shown&&x.pets[j].loaded&&x.pets[j].rect[1]>=pet.rect[1])
       console.log('companion',j,'first visible',start?.t,'at rest height',land?.t)
       assert(start&&land&&start.t<land.t&&start.pets[j].rect[1]<pet.rect[1])
     }
   }
   if(families.length===2){
     const [a,b]=last.pets.map(x=>x.rect)
     assert(a[0]+a[2]<=b[0]||b[0]+b[2]<=a[0],'overlapping companions')
   }
 }
 async function activate(k,key){
   if(key){
     await id(k).focus()
     assert(await id(k).evaluate(el=>el===document.activeElement))
     await p.keyboard.press('Enter')
   }else await p.touchscreen.tap(...(await id(k).evaluate(bounds)).point)
 }
 for(const [j,i] of families.entries()){
   await activate(cards[j],j===1)
   await id('petal-equip').waitFor()
   assert.equal(await id(collections[i].id).getAttribute('aria-pressed'),'true')
   await tap('petal-back')
   await id('retry').waitFor()
   assert.deepEqual(await state(),paid)
 }
 await activate('retry',kind==='win')
 await id('top-left').waitFor()
 await id('results').waitFor({state:'detached'})
 assert.equal((await state()).rounds,paid.rounds)
 assert.deepEqual(errors,[])
 }finally{await p.close()}
}
const failures=[]
for(const engine of [chromium,webkit]){
 const b=await engine.launch()
 try{
   for(const profile of ['390-win','390-zero','320-award','568-award','390-award-reduced','568-award-calm','390-award','320-award-single']){
     try{await check(b,profile)}catch(e){console.error(engine.name(),profile,e.message);failures.push(engine.name()+profile)}
   }
 }finally{await b.close()}
}
assert.deepEqual(failures,[])
