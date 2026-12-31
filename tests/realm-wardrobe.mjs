import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {collections} from '../packages/game-core/realmWardrobe.ts'
import {reward} from '../packages/game-core/progress.ts'
import {wornKeeper} from '../packages/game-core/expedition.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8406/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const key='witlands.journey.2',dir='.cache/quality/wardrobe/'+new URL(base).port
await mkdir(dir,{recursive:true})
const profiles=[['sr',320,568],['en',390,844],['hr',552,880],['bs',820,1060]]
const cards=Array.from({length:24},(_,i)=>({id:'find-'+i,name:'Find '+i}))

async function run(browser,[locale,width,height],role){
 const ctx=await browser.newContext({locale,viewport:{width,height},isMobile:width<600,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
 const p=await ctx.newPage(),errors=[],tag=browser.browserType().name()+'-'+locale
 p.setDefaultTimeout(7800)
 p.on('pageerror',e=>errors.push(e.message))
 await ctx.route('**/*',r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort())
 await ctx.routeWebSocket('**/*',s=>s.close())
 const id=n=>p.getByTestId(n),tap=n=>id(n).tap(),read=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
 const open=async()=>{await id('map').waitFor();await tap('tab-Hero');await tap('hero-keepers');await id('petal-wardrobe').waitFor()}
 const prepare=async save=>{
   await p.evaluate(([k,s])=>{
     const a=JSON.parse(localStorage.getItem(k))
     a.save=s
     localStorage.setItem(k,JSON.stringify(a))
   },[key,save])
   await p.goto(base)
   await open()
 }
 const family=async w=>{
   const control=id(collections[w].id)
   if(w%2)await control.press('Enter')
   else await control.tap()
   await control.and(p.locator('[aria-pressed=true]')).waitFor()
   const boxes=[]
   for(const c of collections){
     const button=id(c.id),b=await button.boundingBox()
     assert.ok(b&&b.x>=-.5&&b.x+b.width<=width+.5&&b.height>=43.5&&b.width>=43.5,c.id+' '+JSON.stringify(b))
     assert.equal(await button.getAttribute('aria-pressed'),String(c.id===collections[w].id))
     assert.ok(await button.evaluate(n=>{
       const b=n.getBoundingClientRect()
       return n.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))&&
         [...n.querySelectorAll('*')].every(c=>c.childElementCount>0||!c.innerText?.trim()||c.scrollWidth<=c.clientWidth+1)
     }),c.id)
     for(const r of boxes)assert.ok(Math.min(b.x+b.width,r.x+r.width)-Math.max(b.x,r.x)<.5)
     boxes.push(b)
   }
 }
 const snap=async name=>{
   await p.evaluate(async()=>{await document.fonts.ready;await Promise.allSettled([...document.images].map(n=>n.decode()));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))})
   await p.screenshot({path:dir+'/'+tag+'-'+name+'.png'})
   if(name!=='problem'){
     const bottom=await id('petal-7').boundingBox(),actions=await p.locator('[data-testid="petal-return"], [data-testid="petal-equip"]').boundingBox()
     assert.ok(bottom.height>=43.5&&bottom.y+bottom.height<=actions.y+.5,name+' last tile '+JSON.stringify([bottom,actions]))
     assert.ok(actions.y+actions.height<=height+.5,name+' action')
   }
 }
 const see=async name=>p.waitForFunction(name=>[...document.images].some(im=>im.src.includes('/'+name+'.')&&
    im.naturalWidth>0&&im.parentElement.getBoundingClientRect().width>84),name)
 try{
   await p.goto(base+'?expedition=1&locale='+locale)
   for(let i=0;i<3;i++){
     await tap('drop');await id('expedition').waitFor()
     if(i<2)await tap('route-next')
   }
   let player=await read()
   player.locale=locale
   Object.assign(player.settings,{sound:false,music:false,score:false,large:locale!=='en',calm:true})
   const add=(s,g)=>reward(s,{game:g,mode:'endless',seed:s.rounds+1,day:'2026-12-31',ms:1200,score:75})
   for(const g of ['line','lockpick','line','lockpick','line','lasso','top','top'])player=add(player,g)
   player.atlas=cards.slice(0,23)
   await prepare(player)
   for(const w of [4,5]){
     await family(w)
     await tap('petal-0')
     await id('petal-return').waitFor()
     assert.match(await id('petal-wardrobe').innerText(),w===4?/2\/3/:/23\/24/)
     await snap('locked-'+w)
   }
   player=add(player,'lockpick')
   player.atlas=cards
   await prepare(player)
   let count=0
   for(const w of [0,1,2,3,4,5]){
     await family(w)
     const looks=collections[w].looks
     if(w>3){
       for(const x of looks){
         await tap('petal-'+x.index)
         await see(x.art)
         assert.equal(await id('petal-title').innerText(),x.name[locale])
         await id(x.index<4?'petal-equip':'petal-return').waitFor()
         assert.equal(await id('petal-equip').count(),x.index<4?1:0)
         await tap('petal-companion')
         await see(x.pet)
         assert.equal(await id('petal-title').innerText(),x.companion[locale])
         const title=await id('petal-title').boundingBox(),tab=await id(collections[w].id).boundingBox()
         assert.ok(title.y>=0&&title.y+title.height<=tab.y+1&&title.x>=42&&title.x+title.width<width-42,x.id+' title')
         if(x.index===7||x.index===role)await snap('pet-'+w+'-'+x.index)
         await tap('petal-companion')
         await tap('petal-cheer')
         await see(x.cheer)
         await tap('petal-cheer')
       }
       await tap('petal-'+role)
       await tap('petal-compare')
       await see(looks[role].art);await see(looks[role+4].art)
       await snap('pair-'+w)
       await tap('petal-compare')
     }
     const order=w>3?[1,2,3,0]:[0]
     for(const j of order){
       const x=looks[(role+j)%4]
       await tap('petal-'+x.index)
       await tap('petal-equip')
       await p.waitForFunction(([k,v])=>{
         const s=JSON.parse(localStorage.getItem(k)).save
         return [s.realmOutfit,s.ridgeOutfit,s.stationOutfit,s.bridge?.outfit].includes(v)
       },[key,x.id])
       const s=await read()
       assert.equal(wornKeeper(s)?.id,x.id)
       for(const prop of ['atlas','stats','rounds','history','xp','owned'])assert.deepEqual(s[prop],player[prop])
       count++
     }
     if(w>3){
       await snap('set-'+w)
       await tap('petal-back');await p.reload();await open()
       assert.equal(await id(collections[w].id).getAttribute('aria-pressed'),'true')
       await see(looks[role].art)
     }
   }
   assert.equal(count,12)
   assert.deepEqual(errors,[])
   console.log(tag,'six collections, 12 equips, 16 new poses and buddies, 2 reloads')
 }catch(e){
   await snap('problem')
   console.error(tag,errors.slice(-1),(await p.locator('body').innerText()).slice(-200))
   throw e
 }finally{await ctx.close()}
}
for(const engine of [chromium,webkit].filter(x=>!process.env.BROWSER||x.name()===process.env.BROWSER)){
 const b=await engine.launch()
 try{for(const [i,p] of profiles.entries())if(!process.env.LANG_ONLY||p[0]===process.env.LANG_ONLY)await run(b,p,i)}
 finally{await b.close()}
}
