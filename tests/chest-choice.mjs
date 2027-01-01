// Ordinary guest play only. No save fixtures, services or shop routes.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {nextPrize,collect,earned,outfits} from '../packages/game-core/progress.ts'
import {translate} from '../src/words.ts'

const base=process.env.GAME_URL,before=process.argv.includes('--before')
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const proof='.cache/quality/chest-choice/'+new URL(base).port+'-'+Date.now()
await mkdir(proof,{recursive:true})
console.log(proof)
const key='witlands.journey.2'
const clean=s=>s.replace(/[\s\u00ad]+/gu,'')
const cap=s=>s[0].toUpperCase()+s.slice(1)

async function journey(browser,locale,width,height){
 const p=await browser.newPage({viewport:{width,height},locale,isMobile:true,hasTouch:true,
   reducedMotion:locale==='sr'?'reduce':'no-preference',serviceWorkers:'block'})
 p.setDefaultTimeout(8000)
 const errors=[],offers=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.context().routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
 await p.context().route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url())
   if(req.method()!=='GET'||url.origin+'/'!==base||url.pathname.startsWith('/_play')){
     errors.push(req.method()+' '+url.pathname);return route.abort()
   }
   if(req.resourceType()!=='document')return route.continue()
   const response=await route.fetch({maxRedirects:0})
   const body=(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')
   return route.fulfill({response,body})
 })
 const tr=s=>translate(locale,s),id=k=>p.getByTestId(k),tap=k=>id(k).tap()
 const button=s=>p.getByRole('button',{name:tr(s),exact:true}),press=s=>button(s).tap()
 const prizeName=prize=>tr(outfits[prize.skin]+' '+cap(prize.role))
 const chest=id('chest'),hint=id('chest-choice')
 const snapshot=()=>p.evaluate(key=>{
   const {save,solo}=JSON.parse(localStorage.getItem(key))
   const player=solo.players.traveller,team=solo.crews[player.crew]
   return {save,banners:player.banners,scouts:player.scouts,gold:team.gold}
 },key)
 async function expectState(expected){
   await p.waitForFunction(([key,role,skin,opened])=>{
     const s=JSON.parse(localStorage.getItem(key)).save
     return s.role===role&&s.skin===skin&&s.opened===opened
   },[key,expected.save.role,expected.save.skin,expected.save.opened])
   assert.deepEqual(await snapshot(),expected)
 }
 async function readable(loc,control=false){
   await loc.scrollIntoViewIfNeeded()
   const problem=await loc.evaluate((e,button)=>{
     const b=e.getBoundingClientRect()
     if(!b.width||!b.height||b.left<-.5||b.top<-.5||b.right>innerWidth+.5||b.bottom>innerHeight+.5)return b.toJSON()
     if(button&&(b.height<44||!e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))))return 'hit'
     for(const node of [e,...e.querySelectorAll('*')]){
       if(!node.innerText||!node.clientWidth)continue
       if(node.scrollWidth>node.clientWidth+1||node.scrollHeight>node.clientHeight+1)return 'clipped '+node.innerText
     }
   },control)
   assert.ok(!problem,locale+' '+JSON.stringify(problem))
 }
 // Capture the initial view before Playwright scrolls either element into view.
 async function exposure(){
   await hint.waitFor()
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   return p.evaluate(()=>['chest','chest-choice'].map(k=>{
     const e=document.querySelector('[data-testid='+k+']'),b=e.getBoundingClientRect()
     let top=0,bottom=innerHeight
     for(let t=e.parentElement;t;t=t.parentElement)if(getComputedStyle(t).overflowY!=='visible'){
       const a=t.getBoundingClientRect()
       top=Math.max(a.top,top);bottom=Math.min(a.bottom,bottom)
     }
     const visible=Math.max(0,Math.min(bottom,b.bottom)-Math.max(b.top,top))
     return {name:k,visible,full:b.height}
   }))
 }
 async function card(state,role=state.save.role){
   await chest.waitFor()
   await expectState(state)
   const actual=nextPrize(state.save),preview=nextPrize({...state.save,role})
   const change=preview&&preview.role===role&&preview.role!==actual?.role
   const visible=clean(await chest.innerText())
   const spoken=clean(await chest.evaluate(e=>[e.ariaLabel,...(e.getAttribute('aria-describedby')||'').split(/\s+/)
     .map(id=>document.getElementById(id)?.textContent)].join(' ')))
   await readable(chest,true)
   if(actual){
     const name=clean(prizeName(actual))
     if(before){
       assert.ok(visible.includes(clean(tr('Ready to open'))))
       assert.ok(!visible.includes(name)&&!spoken.includes(name))
     }else{
       assert.ok(visible.includes(name),visible+' expected '+name)
       assert.ok(spoken.includes(name)&&spoken.includes(clean(tr('Ready to open'))),spoken)
     }
   }else{
     const left=3-state.save.rounds%3
     assert.ok(visible.includes(String(left)),visible)
     assert.equal(await button('Open chest').count(),0)
   }
   if(change&&!before){
     const name=prizeName(preview)
     const expected=locale==='en'?'Want '+name+'? Equip Cloudbreak first.':
       locale==='sr'?'Желиш '+name+'? Изабери Cloudbreak па „Примени“.':'Želiš '+name+'? Odaberi Cloudbreak pa „Primijeni“.'
     await readable(hint)
     assert.equal(clean(await hint.innerText()),clean(expected))
     assert.ok(spoken.includes(clean(expected)),spoken)
   }else assert.equal(await hint.count(),0)
 }
 async function inspect(state,role){
   const prize=nextPrize(state.save)
   assert.equal(prize.role,role)
   await tap('chest')
   await readable(p.getByText(prizeName(prize),{exact:true}))
   await readable(button('Open chest'),true)
   await expectState(state)
   offers.push(prizeName(prize))
 }
 async function equip(state,role){
   await press(cap(role));await card(state,role)
   await tap('choose-hero')
   const equipped={...state,save:{...state.save,role,skin:0,chosen:true}}
   await card(equipped)
   return equipped
 }
 async function claim(state){
   const prize=nextPrize(state.save),name=prizeName(prize)
   const opened={...state,save:collect(state.save)}
   assert.equal(opened.save.opened,state.save.opened+1)
   const b=await button('Open chest').boundingBox()
   // Repeat at the original point before the guarded Wear action can take effect.
   for(let i=0;i<2;i++)await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2)
   const wear=button('Wear it')
   await wear.waitFor()
   assert.ok(await wear.isDisabled(),'unguarded Wear')
   await expectState(opened)
   await p.waitForFunction(label=>[...document.querySelectorAll('[role=button]')].some(e=>
     e.ariaLabel===label&&e.getAttribute('aria-disabled')!=='true'),tr('Wear it'))
   await readable(p.getByText(name,{exact:true}))
   await expectState(opened)
   await wear.tap()
   const worn={...opened,save:{...opened.save,...prize,chosen:true}}
   await card(worn)
   assert.equal(nextPrize(worn.save),undefined)
   return worn
 }
 async function reload(state){
   await p.reload()
   await tap('tab-Hero')
   await card(state)
 }
 async function finish(n){
   await tap('drop')
   await id(n===1?'plotNext':'result-return').waitFor()
   await p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).save.rounds>=n,[key,n])
   const state=await snapshot(),s=state.save
   assert.equal(s.locale,locale)
   assert.equal(s.rounds,n);assert.equal(s.history.length,n)
   assert.ok(s.history.every(h=>h.game==='scale'))
   assert.equal(s.xp,s.history.reduce((v,h)=>v+10+Math.ceil(h.score*.6),0))
   assert.deepEqual([state.scouts,s.scouts,state.banners,state.gold,s.crew,s.owned],[n,n,4,0,null,[]])
   assert.equal(earned(s),Math.floor(n/3))
   return state
 }
 try{
   await p.goto(base+'?locale='+locale)
   await id('drop').waitFor({timeout:18000})
   await tap('size-plus')
   const first=await finish(1)
   assert.ok(first.save.history[0].score>42)
   await tap('tab-Hero');await card(first)
   await tap('chest')
   await button('Play a round').waitFor()
   assert.equal(await button('Open chest').count(),0)
   await press('Play a round');await tap('launch')
   await finish(2);await tap('retry')
   const third=await finish(3)
   await tap('result-return');await tap('tab-Hero')
   await card(third)
   await press('Mage')
   if(!before){
     const boxes=await exposure()
     await p.screenshot({path:proof+'/'+locale+'.png'})
     console.log(locale,'before scrolling',boxes.map(b=>b.name+' '+b.visible.toFixed(2)+'/'+b.full))
     for(const b of boxes)assert.ok(b.full>0&&b.visible>=b.full-.1,locale+' clipped '+JSON.stringify(b))
   }
   await card(third,'mage')
   await press('Next outfit')
   assert.ok(await id('choose-hero').isDisabled())
   await card(third,'mage')
   await inspect(third,'knight');await press('Back')
   const mage=await equip(third,'mage')
   await reload(mage);await inspect(mage,'mage')
   const worn=await claim(mage)
   await reload(worn)
   for(const k of ['tab-Play','pick-scale','mode-endless','launch'])await tap(k)
   await finish(4);await tap('retry');await finish(5);await tap('retry')
   const sixth=await finish(6)
   await tap('result-return');await tap('tab-Hero')
   assert.equal(sixth.save.role,'mage')
   await card(sixth)
   await press('Knight');await card(sixth,'knight')
   await inspect(sixth,'knight');await press('Back')
   const rogue=await equip(sixth,'rogue')
   await reload(rogue);await inspect(rogue,'rogue')
   const final=await claim(rogue)
   await reload(final)
   assert.deepEqual(final.save.heroSkins,[...first.save.heroSkins,'mage-1','rogue-1'])
   assert.deepEqual(errors,[])
   console.log(locale,width,height,offers.join(' → '),'opened',final.save.opened,'XP',final.save.xp)
 }catch(e){console.error(locale,errors,(await p.locator('body').innerText()).slice(0,420));throw e}
 finally{await p.close()}
}
const browser=await (process.argv.includes('--webkit')?webkit:chromium).launch()
try{
 for(const guest of [['en',390,844],['sr',320,568],['bs',568,234],['hr',360,740]])await journey(browser,...guest)
}finally{await browser.close()}
