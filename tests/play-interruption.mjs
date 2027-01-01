import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {translate} from '../src/words.ts'

const base=process.env.GAME_URL,before=process.argv.includes('--before')
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
if(before)assert.equal(new URL(base).port,'8648')
const browser=await chromium.launch()
try{
 for(const [width,height] of [[568,234],[320,568],[390,844]]){
  const ctx=await browser.newContext({viewport:{width,height},locale:'sr',isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
  const p=await ctx.newPage(),id=k=>p.getByTestId(k)
  p.setDefaultTimeout(7000)
  let hello=0
  const blocked=[],errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url())
    if(u.origin+'/'!==base)return r.abort()
    if(req.method()==='GET')return r.continue()
    if(req.method()!=='POST'||u.pathname!=='/_play')return r.abort()
    const {op}=req.postDataJSON()
    if(op!=='hello'){blocked.push(op);return r.abort()}
    const res=await r.fetch({maxRedirects:0})
    if(res.ok()&&(await res.json()).ok)hello++
    return r.fulfill({response:res})
  })
  try{
   await p.goto(base+'?locale=sr&large=1')
   await id('size-plus').tap();await id('drop').tap()
   await id('plotNext').waitFor()
   await id('tab-Play').tap()
   await id('network-notice').waitFor()
   await id('launch').waitFor()
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   assert.ok(hello>0&&blocked.includes('daily.status'))
   const sr=s=>translate('sr',s),button=s=>p.getByRole('button',{name:sr(s),exact:true})
   const notice=id('network-notice'),games=['nobody','lockpick','scale','touchdown','lasso','line','perfect','top']
   const frame=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
   const selected=async game=>assert.equal(await id('pick-'+game).getAttribute('aria-pressed'),'true',game)
   const inspect=loc=>loc.evaluate(e=>{
     const b=e.getBoundingClientRect(),n=document.querySelector('[data-testid=network-notice]')
     const a=n?.getBoundingClientRect()
     const overlap=a&&n!==e?Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*
       Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)):0
     const center=e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
     const fits=b.left>=-.5&&b.top>=-.5&&b.right<=innerWidth+.5&&b.bottom<=innerHeight+.5
     return {overlap,center,fits,w:b.width,h:b.height,label:e.getAttribute('aria-label')}
   })
   async function exposed(loc){
     const x=await inspect(loc)
     assert.ok(x.center&&x.fits&&x.w>=43.9&&x.h>=43.9&&!x.overlap&&x.label?.trim(),JSON.stringify(x))
   }
   async function checkNotice(){
     await exposed(notice)
     const crop=await notice.evaluate(e=>{
       const range=document.createRange()
       range.selectNodeContents(e)
       const b=e.getBoundingClientRect()
       return [...range.getClientRects()].some(r=>r.left<b.left-1||r.right>b.right+1||r.top<b.top-1||r.bottom>b.bottom+1)
     })
     assert.equal(crop,false,'notice text outside target')
   }
   await frame()
   await checkNotice()
   assert.equal(await notice.getAttribute('aria-label'),sr('Connection interrupted')+' · '+sr('Dismiss'))
   assert.ok((await notice.innerText()).includes(sr('Connection interrupted')))
   const covered=[],missed=[]
   for(const key of [...games.map(g=>'pick-'+g),'play-events','mode-endless','mode-daily','mode-duel','mode-war']){
     const x=await inspect(id(key))
     if(x.overlap>0)covered.push(key)
     if(x.fits&&!x.center)missed.push(key)
   }
   console.log(width,'overlap',covered.join(',')||'none','centers blocked',missed.join(',')||'none')
   async function dismiss(){
     await notice.tap()
     await notice.waitFor({state:'detached'})
     await frame()
   }
   if(before){
     assert.deepEqual(missed,width===568?['pick-scale','pick-touchdown','pick-lasso','pick-line','pick-perfect']:width===320?['play-events']:[])
     assert.ok(covered.includes(width===568?'mode-endless':'play-events'))
     await dismiss()
   }else{
     assert.deepEqual(covered,[])
     assert.deepEqual(missed,[])
   }
   for(const s of ['Back','Settings','Previous game','Next game'])await exposed(button(s))
   for(const k of ['play-events','tab-Map','tab-Play','tab-Crew','tab-Hero','launch','play-room','staff-practice','discovery-start'])await exposed(id(k))
   await selected('scale')
   // Real Tab traversal reveals the clipped last pick on narrow screens.
   await id('pick-nobody').focus()
   for(const game of games){
     const tile=id('pick-'+game)
     if(game!=='nobody')await p.keyboard.press('Tab')
     await frame()
     assert.ok(await tile.evaluate(e=>e===document.activeElement),game)
     await exposed(tile)
     await selected('scale')
   }
   await p.keyboard.press('Enter');await selected('top')
   await button('Next game').tap();await selected('nobody')
   await button('Previous game').tap();await selected('top')
   for(const game of [...games].reverse()){
     const tile=id('pick-'+game)
     await exposed(tile)
     await tile.tap()
     await selected(game)
     await frame()
     if(!before)await checkNotice()
     await exposed(id('launch'))
     assert.ok((await id('play-title').innerText()).trim())
     for(const mode of ['daily','duel','war','endless'])await exposed(id('mode-'+mode))
     if(['lockpick','nobody'].includes(game))await exposed(button('Switch variant'))
     const options={scale:['staff-practice','discovery-start'],perfect:['precision-entry'],lasso:['workshop-start'],lockpick:['play-openings']}
     for(const k of options[game]??[])await exposed(id(k))
   }
   await id('pick-scale').tap()
   for(const mode of ['daily','duel','war','endless']){
     await id('mode-'+mode).tap()
     await exposed(id('launch'))
   }
   if(!before){
     await checkNotice()
     if(width===568)await dismiss()
     if(width===320){
       await notice.focus()
       await p.keyboard.press('Enter')
       await notice.waitFor({state:'detached'})
     }
     await selected('scale')
   }
   await id('launch').tap()
   await id('drop').waitFor()
   assert.equal(await notice.count(),0)
   await exposed(id('drop'))
   assert.ok(!blocked.includes('round.start'))
   assert.deepEqual(errors,[])
   console.log(width,'8 picks, modes, local Scale launch OK')
  }catch(e){console.error(width,hello,blocked,(await p.locator('body').innerText()).slice(-300));throw e}
  finally{await ctx.close()}
 }
}finally{await browser.close()}
