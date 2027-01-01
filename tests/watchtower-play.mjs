import {attackTicket,nextHex,inspectHex,HOUR,SEASON} from '../packages/game-core/world.ts'
import {generate,chain} from '../packages/game-core/scale.ts'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {translate} from '../src/words.ts'

const base=process.env.GAME_URL,before=process.argv.includes('--before')
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
if(before)assert.equal(new URL(base).port,'8655')
const player='traveller'
// The watchtower describes the map game. Its saved ID stays 'nobody'.
const titles={scale:'To Scale',nobody:'Oddsea',lockpick:'Lockpick',line:'One Line',touchdown:'Touchdown',perfect:'Perfect',top:'Top That',lasso:'Lasso'}
function previews(w){
 return w.tiles.flatMap(({id})=>{
   const {visible,game,score}=inspectHex(w,w.players[player].crew,id)
   return visible||score===null||score>=100||game===null?[]:[{id,game,score}]
 }).sort((a,b)=>a.score-b.score||a.id-b.id)
}
const engine=process.argv.includes('--webkit')?webkit:chromium
const dir='.cache/quality/amrudin/watchtower/'+new URL(base).port+'-'+engine.name()+'-'+Date.now()
await mkdir(dir,{recursive:true})
console.log(dir)
const browser=await engine.launch()
try{for(const [locale,size,width,height] of [['sr',169,568,234],['en',91,320,568],['hr',169,320,568],['bs',91,390,844]]){
  const start=Date.UTC(2027,0,1)+(size===91?SEASON:0)
  const tr=s=>translate(locale,s)
  const [compare,cycle,show]={
    en:['Compare','Next preview','Show preview'],bs:['Uporedi','Sljedeći pregled','Prikaži pregled'],
    hr:['Usporedi','Sljedeći pregled','Prikaži pregled'],sr:['Упореди','Следећи преглед','Прикажи преглед']
  }[locale]
  const ctx=await browser.newContext({viewport:{width,height},locale,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
  const p=await ctx.newPage(),id=k=>p.getByTestId(k)
  p.setDefaultTimeout(7000)
  let offline=false
  const blocked=[],errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url())
    if(u.origin+'/'!==base)return r.abort()
    if(req.resourceType()==='document'&&req.method()==='GET'){
      const res=await r.fetch({maxRedirects:0})
      const html=await res.text(),marker='<meta name="witlands-local" content="in-memory">'
      offline=html.includes(marker)
      return r.fulfill({response:res,body:html.replace(marker,'')})
    }
    if(req.method()==='GET')return r.continue()
    blocked.push(req.method())
    return r.abort()
  })
  try{
   await p.clock.setFixedTime(start)
   await p.goto(base+'?locale='+locale+'&large=1')
   await id('size-plus').tap();await id('drop').tap()
   await id('plotNext').waitFor()
   const tap=k=>id(k).tap()
   const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')))
   await tap('tab-Crew');if(size===169)await tap('board-169')
   await tap('join');await id('war-board').waitFor()
   assert.ok(offline)
   const label=k=>id(k).getAttribute('aria-label')
   const text=k=>id(k).innerText().then(s=>s.replace(/\s+/g,' ').trim())
   const active=async n=>assert.equal(await id('plot-'+n).getAttribute('aria-pressed'),'true','plot '+n)
   const absent=async()=>assert.equal(await id('tower-position').count(),0)
   // Mobile WebKit can report the new viewport while React Native still
   // lays out the old orientation. Wait for that actual resize, then sample.
   const rotate=async viewport=>{
     await p.setViewportSize(viewport)
     await p.waitForFunction(({width,height})=>{
       const b=document.querySelector('[data-testid=playfield]').getBoundingClientRect()
       return b.width===width&&b.height===height&&innerWidth===width&&innerHeight===height
     },viewport,{timeout:1500})
     await frames()
   }
   const frames=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
   async function fit(k){
     const problem=await id(k).evaluate(e=>{
       const b=e.getBoundingClientRect()
       if(b.x<-.5||b.y<-.5||b.right>innerWidth+.5||b.bottom>innerHeight+.5)return ['off screen',b.toJSON()]
       if(e.getAttribute('role')==='button'&&(b.width<43.9||b.height<43.9||!e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))))return ['hit',b.toJSON()]
       for(const n of e.querySelectorAll('*')){
         if(n.hidden||n.childElementCount||!n.textContent.trim())continue
         if(n.scrollWidth>n.clientWidth+1||n.scrollHeight>n.clientHeight+1)return ['overflow',n.textContent]
       }
     })
     if(problem){
       const trace=await id(k).evaluate(async e=>{
         const frames=[]
         const start=performance.now()
         for(let i=0;i<55;i++){
           const nodes=[]
           for(let n=e;n;n=n.parentElement){
            const {x,y,width,height}=n.getBoundingClientRect()
            if(i===0||n.scrollTop||n.dataset.testid==='playfield')nodes.push([n.dataset.testid||n.tagName,x,y,width,height,n.scrollTop])
           }
           frames.push({ms:performance.now()-start,y:e.getBoundingClientRect().y,viewport:[innerWidth,innerHeight,scrollY,visualViewport?.offsetTop],nodes})
           await new Promise(requestAnimationFrame)
         }
         return frames
       })
       await writeFile(dir+'/'+locale+'-'+k+'.json',JSON.stringify(trace))
       await p.screenshot({path:dir+'/'+locale+'-fail.png'})
     }
     assert.ok(!problem,k+' '+JSON.stringify(problem))
   }
   async function capture(w,n){
     const ticket=attackTicket(w,player,n,w.now)
     assert.equal(ticket.game,'scale')
     const r=generate(ticket.seed,'medium',locale,'war'),item=chain[r.piece]
     await tap('attack');await id('drop').waitFor()
     const diff=Math.round((item.truth-r.start)/item.step)
     for(let i=0;i<Math.abs(diff);i++)await p.keyboard.press(diff<0?'ArrowLeft':'ArrowRight')
     await tap('drop');await id('war-board').waitFor()
     const after=(await read()).realm
     assert.equal(after.tiles[n].owner,0)
     assert.equal(after.players[player].banners,w.players[player].banners-1)
     assert.equal(after.players[player].scouts,w.players[player].scouts+1)
     await id('share-war').waitFor()
     await absent()
   }
   let w=(await read()).realm
   const first=nextHex(w,player)
   await absent();await active(first)
   await capture(w,first)
   await p.clock.setFixedTime(start+6*HOUR)
   await p.reload();await id('war-board').waitFor()
   await p.getByRole('button',{name:tr('Close replay'),exact:true}).tap()
   await absent()
   await tap('tab-Crew');await tap('capital');await id('building-watchtower').waitFor()
   await p.getByRole('button',{name:tr('Build · 36 gold'),exact:true}).tap()
   await tap('tab-Map');await id('war-board').waitFor()
   const entry=await read()
   w=entry.realm
   assert.equal(w.crews[0].gold,12)
   const list=previews(w),old=nextHex(w,player)
   assert.ok(list.length>2&&list.some(t=>t.id===old))
   // The larger fixture covers Oddsea in both the next scout hint and the compact status.
   if(!before&&size===169)assert.ok(list.some(t=>t.game==='nobody'),'missing Oddsea preview')
   const check=async i=>{
     const pos=i<0?compare:(i+1)+'/'+list.length
     const offer=list[(i+1)%list.length]
     assert.equal(await text('tower-position'),pos)
     assert.equal(await label('frontier'),tr('Watchtower')+' · '+pos)
     const desc=await id('frontier').evaluate(e=>document.getElementById(e.getAttribute('aria-describedby'))?.textContent)
     assert.equal(desc,[i<0?show:cycle,tr(titles[offer.game]),tr('Beat '+offer.score)].join(' · '))
     for(const k of ['frontier','overview','islands','attack','map-status'])await fit(k)
     if(i<0)return
     const {id:n,score,game}=list[i]
     await active(n)
     const target=game==='nobody'?'> '+score:tr('Beat '+score)
     assert.equal(await text('map-status'),tr(titles[game])+' '+target)
     assert.equal(await label('attack'),tr('Use a scout'))
     assert.equal(await id('score-'+n).count(),0)
   }
   const scale=list.findIndex(t=>t.game==='scale')
   assert.ok(scale>=0)
   const goal=list[scale].id
   if(before){
     await absent()
     await tap('frontier');await active(old)
     await tap('frontier');await active(old)
     await tap('overview');await tap('plot-'+goal)
   }else{
     await check(0)
     await p.screenshot({path:dir+'/'+locale+'-lowest.png'})
     await tap('overview');await tap('plot-'+w.crews[0].capital)
     await check(-1)
     await p.screenshot({path:dir+'/'+locale+'-compare.png'})
     await id('frontier').focus();await p.keyboard.press('Enter')
     await check(0)
     for(let i=1;i<=list.length;i++){
       await tap('frontier')
       await check(i%list.length)
     }
     for(let i=0;i<scale;i++)await tap('frontier')
     await check(scale)
     await rotate(width===568?{width:320,height:568}:{width:568,height:234})
     await check(scale)
     await rotate({width,height})
     await check(scale)
   }
   await active(goal)
   assert.deepEqual(await read(),entry,'navigation changed saved state')
   await tap('attack');await id('score-'+goal).waitFor()
   await absent()
   const seen=(await read()).realm
   assert.equal(seen.players[player].scouts,0)
   assert.equal(seen.players[player].banners,4)
   assert.equal(nextHex(seen,player),goal)
   assert.equal(await label('attack'),tr('Attack · 1 banner'))
   await tap('frontier');await active(goal)
   await capture(seen,goal)
   // With a road, the direct attack takes the comparison slot on a legal cloud.
   await p.clock.setFixedTime(start+12*HOUR)
   await p.reload();await id('war-board').waitFor()
   const replay=p.getByRole('button',{name:tr('Close replay'),exact:true})
   await replay.tap()
   await tap('tab-Crew');await tap('capital');await tap('building-road')
   await p.getByRole('button',{name:tr('Build · 60 gold'),exact:true}).tap()
   await tap('tab-Map');await id('war-board').waitFor()
   await id('road-attack').waitFor()
   await absent()
   assert.equal(await label('attack'),tr('Use a scout'))
   await fit('road-attack')
   await p.screenshot({path:dir+'/'+locale+'-road.png'})
   const road=(await read()).realm
   assert.ok(road.crews[0].buildings.includes('road'))
   assert.equal(road.players[player].scouts,1)
   assert.equal(road.players[player].banners,3)
   console.log(locale,size,'old',inspectHex(w,0,old).score,'lowest',list[0].score,before?'baseline':'wrapped',list.length,'scout, capture and road OK')
   assert.deepEqual(errors,[]);assert.deepEqual(blocked,[])
  }catch(e){console.log((await p.locator('body').innerText()).slice(-380));throw e}
  finally{await ctx.close()}
 }
}finally{await browser.close()}
