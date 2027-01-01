import assert from 'node:assert/strict'
import {chromium} from 'playwright'

const base=process.env.GAME_URL??'http://127.0.0.1:8612/'
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const routes=[
 ['scale','staff-practice','staff-trial','staff-back'],
 ['scale','discovery-start','discovery','discovery-exit'],
 ['perfect','precision-entry','precision-practice','precision-exit'],
 ['lasso','workshop-start','workshop','workshop-close'],
 ['lockpick','play-openings','lockpick-study','opening-exit']
]
if(process.argv.includes('--all'))routes.push(
 ['touchdown','flight-entry','next-flight','flight-back'],
 ['top','gap-entry','top-gap','gap-back']
)
const issues=[],errors=[],key='witlands.journey.2'
const browser=await chromium.launch()
try{
 const ctx=await browser.newContext({viewport:{width:1280,height:800},hasTouch:true,locale:'en-US',serviceWorkers:'block'})
 await ctx.routeWebSocket('**/*',s=>s.close())
 const blocked=[]
 await ctx.route('**/*',r=>{
   const req=r.request()
   if(req.method()==='GET'&&new URL(req.url()).origin+'/'===base)return r.continue()
   blocked.push(req.method()+' '+(req.postDataJSON()?.op??''))
   return r.abort()
 })
 const p=await ctx.newPage(),id=k=>p.getByTestId(k),press=k=>p.keyboard.press(k)
 p.setDefaultTimeout(7500)
 p.on('pageerror',e=>errors.push(e.message))
 const frames=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
 const save=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
 const active=()=>p.evaluate(()=>document.activeElement?.dataset.testid??document.activeElement?.tagName)
 const cdp=await ctx.newCDPSession(p)
 const ax=async root=>{
   const tree=await cdp.send('Accessibility.getFullAXTree')
   const controls=tree.nodes.filter(n=>!n.ignored&&['slider','button'].includes(n.role?.value))
   const missing=controls.filter(n=>!n.name?.value)
   if(missing.length)issues.push(root+' unnamed controls '+missing.length)
   if(!controls.some(n=>n.name.value==='Back'))issues.push(root+' missing Back')
   if(['staff-trial','discovery'].includes(root)){
     const rail=id(root).getByRole('slider')
     await tabTo(await rail.getAttribute('data-testid'))
     const initial=Number(await rail.getAttribute('aria-valuenow'))
     await press('ArrowRight')
     await frames()
     const current=(await cdp.send('Accessibility.getFullAXTree')).nodes.find(n=>!n.ignored&&n.role.value==='slider')
     assert.ok(current?.properties.some(x=>x.name==='focused'&&x.value.value))
     const display=await id(root==='staff-trial'?'staff-reading':'discovery-size').innerText()
     // CDP reports empty valuetext even on a standalone ARIA slider in this build.
     assert.equal(await rail.getAttribute('aria-valuetext'),display)
     assert.ok(Number(await rail.getAttribute('aria-valuenow'))>initial)
     console.log(root,'keyboard reading',display)
   }
   console.log(root,'AX roles',Array.from(new Set(controls.map(n=>n.role.value))).join(','))
 }
 const pair=async k=>{
   const pos=await id(k).boundingBox()
   const tap=()=>p.touchscreen.tap(pos.x+pos.width/2,pos.y+pos.height/2)
   // A second contact goes to the original screen point even if a route unmounts.
   const start=performance.now()
   await tap()
   await frames()
   const interval=Math.round(performance.now()-start)
   await tap()
   await frames()
   if(interval>240)throw Error(k+' repeat interval '+interval+' ms, rerun without load')
   return interval
 }
 async function tabTo(k){
   const path=[]
   for(let i=0;i<48;i++){
     const now=await active()
     if(now===k)return path
     path.push(now)
     await press('Tab')
   }
   throw Error('Tab cannot reach '+k+' via '+path.join(' '))
 }
 const enter=async k=>{await tabTo(k);await press('Enter');await frames()}
 await p.goto(base)
 for(const k of ['size-plus','drop','tab-Play','mode-endless']){
   if(await id('network-notice').isVisible())await id('network-notice').tap()
   await id(k).click({timeout:18000})
 }
 const startup=blocked.splice(0)
 for(const [game,entry,root,back] of routes){
   await id('pick-'+game).click()
   await id('mode-daily').click()
   assert.equal(await id(entry).count(),0)
   await id('mode-endless').click()
   await id(entry).waitFor()
   const before=await save()
   const variant=p.getByRole('button',{name:'Switch variant',exact:true})
   if(game==='lockpick'){
     await variant.click()
     assert.match(await variant.innerText(),/Four locks/)
   }
   await enter(entry)
   await id(root).waitFor()
   assert.ok(await id(entry).count()===0)
   const start=await active()
   await ax(root)
   await tabTo(back)
   await p.keyboard.down('Enter')
   await frames()
   await id(entry).waitFor()
   const returned=await active()
   if(game==='lockpick'){
     const label=await variant.innerText()
     console.log('return variant',label)
     if(!label.includes('Four locks'))issues.push('Four locks selection lost on Back')
   }
   await p.keyboard.down('Enter')
   await p.keyboard.up('Enter')
   await frames()
   const reopened=await id(root).isVisible()
   console.log(entry,'entry focus',start,'Back returns to',returned,'held Enter reopened',reopened)
   if(reopened){
     issues.push(entry+' held Enter reopened')
     await enter(back)
   }
   if(returned!==entry)issues.push(entry+' returned to '+returned)
   // Releasing Enter must permit a fresh, intentional keyboard visit.
   await tabTo(entry)
   await press('Space')
   await id(root).waitFor()
   await enter(back)
   await id(entry).waitFor()
   assert.deepEqual(await save(),before)
 }
 await p.setViewportSize({width:390,height:844})
 for(const [game,entry,root,back] of routes){
   await id('pick-'+game).tap()
   await id(entry).waitFor()
   const before=await save()
   await id(entry).tap()
   await id(root).waitFor()
   await frames()
   if(game==='scale'){
     const tag=entry==='staff-practice'?'staff':'discovery'
     await id(tag+'-lock').waitFor()
     await p.waitForFunction(k=>document.querySelector('[data-testid='+k+']')?.getAttribute('aria-disabled')!=='true',tag+'-lock')
     const interval=await pair(tag+'-lock')
     const step=await id(tag+(tag==='staff'?'-index':'-step')).innerText()
     console.log(tag,'two taps',interval,'ms',step)
     if(!step.startsWith('2/'))issues.push(tag+' second tap advanced to '+step)
   }
   if(game==='lockpick'){
     await id('opening-pick-1').tap()
     await id('lockpick-review').waitFor()
   }
   if(game==='lockpick'||game==='lasso'){
     const button=game==='lockpick'?'lockpick-try':'lasso-pull'
     assert.equal(await id(button).getAttribute('aria-disabled'),'true')
     await pair(button)
     assert.equal(await id(button).isDisabled(),true)
     assert.equal(await id(game==='lasso'?'workshop-count':'opening-turn').innerText(),game==='lasso'?'0/4':'1/6')
   }
   const interval=await pair(game==='lockpick'?'opening-close':back)
   const stayed=await id(entry).isVisible()
   console.log(entry,'Back pair',interval,'ms',stayed?'Play':await id('map').isVisible()?'Map':await active())
   if(!stayed){
     issues.push(entry+' Back pair left Play')
     if(await id('tab-Play').isVisible())await id('tab-Play').tap()
     await id('mode-endless').tap()
   }
   assert.deepEqual(await save(),before)
 }
 console.log('startup blocked',startup,'practice blocked',blocked,'errors',errors,'issues',issues)
 assert.deepEqual(blocked,[])
 assert.deepEqual(errors,[])
 if(!process.argv.includes('--observe'))assert.deepEqual(issues,[])
}finally{await browser.close()}
