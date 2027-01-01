// Isolated guest. Compare the same accepted enclosure with the rope still held and after release.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {lasso} from '../packages/game-core/lasso.ts'
import {generateLassoWorkshop} from '../packages/game-core/lassoWorkshop.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8615/'
assert(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const before=process.argv.includes('--before')
assert.notEqual(before,process.argv.includes('--strict'))
const engine=process.argv.includes('--webkit')?webkit:chromium
const dir='.cache/quality/mesa/lasso-motion/'+new URL(base).port+'/'+engine.name()
await mkdir(dir,{recursive:true})
const browser=await engine.launch()
async function run(locale,workshop=false){
 const sr=locale==='sr',seed=sr?194:109,tag=locale+(workshop?'-workshop':'')
 const ctx=await browser.newContext({viewport:sr?{width:320,height:568}:{width:390,height:844},isMobile:true,hasTouch:true,locale,
  serviceWorkers:'block',reducedMotion:workshop&&sr?'reduce':'no-preference'})
 try{
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
  const p=await ctx.newPage(),id=k=>p.getByTestId(k),shot=k=>p.screenshot({path:dir+'/'+tag+'-'+k+'.png'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(12000)
  const cdp=engine===chromium?await ctx.newCDPSession(p):null
  const touch=(type,pt)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pt?[{...pt,id:1}]:[]})
  const tiles=p.locator('[data-testid^="tile-"]')
  const selected=()=>tiles.evaluateAll(ns=>ns.filter(n=>n.getAttribute('aria-pressed')==='true').map(n=>+n.dataset.testid.slice(5)).sort((a,b)=>a-b))
  await p.goto(base+'?locale='+locale+(sr?'&large=1':'')+(workshop?'':'&game=lasso&mode=endless&difficulty=easy&seed='+seed))
  if(workshop){
   for(const k of ['size-plus','drop','tab-Play','pick-lasso','mode-endless','workshop-start']){
    await id(k).waitFor()
    if(await id('network-notice').isVisible())await id('network-notice').tap()
    await id(k).tap()
   }
  }
  await id('tile-15').waitFor()
  const round=workshop?generateLassoWorkshop(Number(await id('workshop').getAttribute('data-workshop-seed')),locale,true):lasso.generate(seed,'easy',locale,'endless')
  assert.deepEqual(await tiles.evaluateAll(ns=>ns.map(n=>n.ariaLabel)),round.words)
  await p.waitForTimeout(560)
  const first=await id('tile-0').boundingBox(),last=await id('tile-5').boundingBox()
  const l=2,r=Math.round(last.x+last.width+1),t=Math.round(first.y-3),b=Math.round(last.y+last.height+3)
  const path=[{x:l,y:t}]
  for(const [x,y] of [[r,t+2],[r-2,b],[l+3,b-2],[l,t+5]]){
   const a=path.at(-1)
   for(let i=1;i<=6;i++)path.push({x:Math.round(a.x+(x-a.x)*i/6),y:Math.round(a.y+(y-a.y)*i/6)})
  }
  if(cdp)await touch('touchStart',path[0])
  else{await p.mouse.move(l,t);await p.mouse.down()}
  for(const pt of path.slice(1))if(cdp)await touch('touchMove',pt);else await p.mouse.move(pt.x,pt.y)
  await p.waitForFunction(()=>document.querySelectorAll('img[src*="strand"]').length>40)
  await shot('held')
  await p.evaluate(()=>{
   const state=window.contact={frames:[]}
   document.addEventListener('pointerup',()=>{
    state.up=performance.now()
    function sample(){
     const t=performance.now()-state.up
     const binding=document.querySelector('[data-testid="lasso-binding-0"]')
     state.frames.push([Math.round(t),document.querySelectorAll('[data-testid^="tile-"][aria-pressed=true]').length,document.querySelectorAll('img[src*="strand"]').length,binding?.getBoundingClientRect().x??null])
     if(t<480)requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
   },{once:true,capture:true})
  })
  if(cdp)await touch('touchEnd');else await p.mouse.up()
  await shot('release')
  await shot('cinch')
  await p.waitForFunction(()=>window.contact.frames.at(-1)?.[0]>=480)
  assert.deepEqual(await selected(),[0,1,4,5])
  assert(await id('lasso-pull').isEnabled())
  await shot('caught')
  const frames=await p.evaluate(()=>window.contact.frames)
  assert.equal(frames.at(-1)[2],0)
  const bindings=p.locator('[data-testid^="lasso-binding-"]')
  const verify=async()=>{
   assert.equal(await bindings.count(),before?0:4)
   if(before)return
   assert(await bindings.evaluateAll(nodes=>nodes.every(n=>{
    const tile=n.closest('[role=button]')
    const label=[...tile.querySelectorAll('div')].find(e=>!e.childElementCount&&e.innerText)
    const r=n.getBoundingClientRect()
    return tile.getAttribute('aria-pressed')==='true'&&r.top>=0&&r.left>=0&&r.right<=innerWidth&&
      r.bottom<=label.getBoundingClientRect().top&&tile.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height*.9))
   })),'binding cut, overlaps label, or interferes with taps')
  }
  await verify()
  const xs=frames.map(f=>f[3]).filter(x=>x!==null)
  if(!before){
   assert(xs.length>1)
   const travel=Math.max(...xs)-Math.min(...xs)
   if(workshop&&sr)assert(travel<.5)
   else assert(travel>1,'no closing movement')
  }
  await id('lasso-drop').tap()
  assert.equal(await bindings.count(),0)
  assert.deepEqual(await selected(),[])
  const group=workshop?round.groups[0]:round.groups.find(g=>g.members.join()==='0,1,4,5')
  if(workshop){
   for(const i of group.members)await id('tile-'+i).tap()
  }else{
   for(const i of [0,1,4,15])await id('tile-'+i).tap()
   await id('lasso-pull').tap()
   await id('lasso-recall').tap()
   await p.waitForTimeout(350)
   assert.deepEqual(await selected(),[0,1,4,15])
   assert(await id('lasso-pull').isDisabled())
   await shot('recall')
   await verify()
   await id('tile-15').focus()
   await p.keyboard.press('Enter')
   assert.deepEqual(await selected(),[0,1,4])
   await id('tile-5').tap()
  }
  await id('lasso-pull').tap()
  await p.getByText(group.name,{exact:true}).first().waitFor()
  await p.waitForTimeout(620)
  await shot('bundle')
  assert.equal(await bindings.count(),0)
  if(workshop)assert.equal(await id('workshop-count').innerText(),'1/4')
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+tag+'.json',JSON.stringify({first,path,frames}))
  console.log(tag,'first selected / clear ms',frames.find(f=>f[1]===4)?.[0],frames.find(f=>!f[2])?.[0])
 }finally{await ctx.close()}
}
try{
 for(const workshop of [false,true])for(const locale of ['sr','en'])await run(locale,workshop)
}finally{await browser.close()}
