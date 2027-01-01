// Local Shop browsing only. No provider, sign-in, entitlement or checkout fixtures.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {translate} from '../src/words.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8658/'
assert.match(base,/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/$/)
const origin=new URL(base).origin,before=process.argv.includes('--before')
const out='.cache/quality/mesa/shop-layout/'+new URL(base).port+(before?'-before':'-strict')
await mkdir(out,{recursive:true})
const report=[],issues=[],errors=[],interruptions=[]
const tabs=['forYou','featured','heroes','kingdom','season','crew']
const heroes=['starter','divine-knight','divine-mage','divine-rogue','divine-barbarian']
const capitals=['capital-sun','capital-moon']
const only={en:'Preview only',bs:'Samo pregled',hr:'Samo pregled',sr:'Само преглед'}
const benefits={en:'Both plans include the same benefits.',bs:'Obje pretplate nude iste pogodnosti.',
 hr:'Obje pretplate nude iste pogodnosti.',sr:'Обе претплате нуде исте погодности.'}
const safe=new Set(['size-plus','drop','network-notice','tab-Hero','hero-shop','shop-back','shop-saved','shop-save',
 'return-shop','shop-compare','shop-preview','fitting-before','fitting-after','fitting-done',
 ...tabs.map(t=>'section-'+t),...[...heroes,...capitals,'dominion','season','plus-month','plus-year'].map(k=>'product-'+k)])

function inspect(root){
 const get=k=>root.querySelector('[data-testid="'+k+'"]')
 const box=e=>{
  if(!e)return null
  const r=e.getBoundingClientRect()
  let l=0,t=0,b=innerHeight,a=innerWidth
  for(let p=e.parentElement;p;p=p.parentElement){
   const s=getComputedStyle(p),z=p.getBoundingClientRect()
   if(s.overflowY!=='visible'){t=Math.max(t,z.top);b=Math.min(b,z.bottom)}
   if(s.overflowX!=='visible'){l=Math.max(l,z.left);a=Math.min(a,z.right)}
  }
  return [r.x,r.y,r.width,r.height,Math.max(0,Math.min(a,r.right)-Math.max(l,r.x)),
   Math.max(0,Math.min(b,r.bottom)-Math.max(t,r.y))].map(Math.round)
 }
 const controls={},bad=[],clip=[]
 for(const e of root.querySelectorAll('button,[role=button]')){
  const id=e.dataset.testid||'unnamed'
  const r=box(e)
  controls[id]=r
  if(!e.getAttribute('aria-label')&&!e.innerText.trim()||r[2]<44||r[3]<44)bad.push(id)
 }
 const stage=get('shop-stage')
 for(const e of root.querySelectorAll('div,span')){
  if(e.children.length||!e.innerText?.trim()||!e.clientWidth)continue
  const r=e.getBoundingClientRect()
  if(r.left< -1||r.right>innerWidth+1||e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1)
   clip.push(e.innerText.slice(0,50))
  if(stage?.contains(e)){
   const z=stage.getBoundingClientRect()
   if(r.left<z.left-1||r.right>z.right+1||r.bottom>z.bottom+1||r.top<z.top-1)clip.push(e.innerText.slice(0,50))
  }
 }
 const selected=prefix=>root.querySelector('[data-testid^="'+prefix+'"][aria-pressed=true]')?.dataset.testid
 return {width:innerWidth,height:innerHeight,controls,bad,clip,stage:box(stage),offers:box(get('offers')),
  images:stage?[...stage.querySelectorAll('img')].filter(i=>i.naturalWidth).length:0,
  status:box(get('shop-status')),tab:selected('section-'),product:selected('product-')}
}
async function run(browser,engine,[width,height,locale,large]){
 const name=[engine,width,locale].join('-'),full=width===568&&locale==='sr'
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,locale,serviceWorkers:'block',
  timezoneId:'Europe/Warsaw',reducedMotion:large?'reduce':'no-preference'})
 const id=k=>p.getByTestId(k),shop=id('storefront')
 const issue=(ok,s)=>{if(!ok)issues.push(name+' '+s)}
 const selected=async k=>assert.equal(await id(k).getAttribute('aria-pressed'),'true',k)
 const frames=()=>p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
 const state=()=>p.evaluate(()=>{
  const {owned,role,skin,rounds,landmark,xp}=JSON.parse(localStorage.getItem('witlands.journey.2')).save
  return {owned,role,skin,rounds,landmark,xp}
 })
 const guarded=async()=>{
  assert.equal(await p.locator('[data-testid="shop-connect"],[data-testid="shop-action"],[data-testid="shop-review"],[data-testid="shop-confirm"]').count(),0)
  assert.doesNotMatch(await shop.innerText(),/[€£$]/)
 }
 async function tap(k){
  assert(safe.has(k),k)
  const button=id(k)
  await button.waitFor()
  await button.scrollIntoViewIfNeeded()
  await frames()
  const point=()=>button.evaluate(e=>{
   const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
   return e.contains(document.elementFromPoint(x,y))?[x,y]:null
  })
  let pt=await point()
  if(!pt&&k!=='network-notice'&&await id('network-notice').isVisible()){
   const covered=await button.evaluate(e=>{
    const r=e.getBoundingClientRect()
    return !!document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('[data-testid=network-notice]')
   })
   if(covered){
    interruptions.push({name,k})
    await p.screenshot({path:out+'/'+name+'-notice-'+k+'.png'})
    await tap('network-notice')
    await id('network-notice').waitFor({state:'hidden'})
    pt=await point()
   }
  }
  assert(pt,k+' center covered')
  await p.touchscreen.tap(...pt)
 }
 async function snap(label,save=true){
  await guarded()
  await shop.evaluate(async e=>{
   await document.fonts.ready
   await Promise.all([...e.querySelectorAll('[data-testid="shop-stage"] img')].map(i=>i.decode().catch(()=>{})))
  })
  await frames()
  const m=await shop.evaluate(inspect)
  report.push({name,label,...m})
  const check=(ok,msg)=>issue(ok,label+' '+msg)
  check(!m.clip.length&&!m.bad.length,'text/targets')
  const whole=r=>r&&r[2]<=r[4]+1&&r[3]<=r[5]+1
  if(label==='empty')check(whole(m.controls['return-shop']),'empty return')
  else{
   assert(m.stage,label+' missing stage')
   const action=['shop-preview','shop-tiers','shop-outfit','shop-dominion'].find(k=>m.controls[k])
   assert(action,label+' no guest action')
   check(whole(m.controls[action])&&whole(m.controls.restore)&&whole(m.status),'footer')
   check(whole(m.stage)&&m.images>=2,'stage')
   check(m.stage[1]+m.stage[3]<=m.status[1]+1||m.stage[0]>=m.status[0]+m.status[2]||m.stage[0]+m.stage[2]<=m.status[0],'overlap')
  }
  if(save)await p.screenshot({path:out+'/'+name+'-'+label+'.png'})
  return m
 }
 const section=async t=>{
  await tap('section-'+t);await selected('section-'+t)
  await id('shop-stage').waitFor()
 }
 const list=()=>shop.locator('[data-testid^=product-]').evaluateAll(es=>es.map(e=>e.dataset.testid.slice(8)))
 const compare=async label=>{
  await tap('shop-compare');await selected('shop-compare')
  await snap(label)
  await tap('shop-compare')
  assert.equal(await id('shop-compare').getAttribute('aria-pressed'),'false')
 }
 const tryOn=async (key,tab)=>{
  const prior=await state()
  await selected('product-'+key);await tap('shop-preview')
  await id('fitting').waitFor()
  await tap('fitting-before');await selected('fitting-before')
  await tap('fitting-after');await selected('fitting-after')
  await tap('fitting-done');await shop.waitFor()
  await selected('section-'+tab);await selected('product-'+key)
  assert.deepEqual(await state(),prior)
 }
 p.setDefaultTimeout(6500)
 p.on('pageerror',e=>errors.push(name+' '+e.message.slice(0,120)))
 await p.route('**/*',r=>{
  const u=new URL(r.request().url())
  return u.origin===origin&&r.request().method()==='GET'&&!/^\/(api|auth|store|v1|checkout)/.test(u.pathname)?r.continue():r.abort()
 })
 await p.routeWebSocket('**/*',s=>s.close())
 await p.clock.setFixedTime(new Date('2027-01-01T12:00:00Z'))
 try{
  await p.goto(base+'?locale='+locale+(large?'&large=1':''))
  assert.equal(await p.locator('meta[name=witlands-local]').count(),1)
  await tap('size-plus');await tap('drop');await id('plotNext').waitFor()
  if(await id('network-notice').isVisible())await tap('network-notice')
  await tap('tab-Hero');await tap('hero-shop');await shop.waitFor()
  await selected('section-forYou');await selected('product-starter')
  assert.equal(await id('shop-status').innerText(),only[locale])
  const first=await state()
  await snap('start')
  if(full&&engine==='chromium'){
   // Drag inside the scrolling offers, outside the pinned action area.
   const offers=id('offers'),r=await offers.boundingBox()
   const x=Math.round(r.x+r.width/2),y=Math.min(height-12,Math.floor(r.y+r.height-12))
   const cdp=await p.context().newCDPSession(p)
   for(let i=0;i<=6;i++){
    await cdp.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',touchPoints:[{x,y:y-i*10}]})
    await frames()
   }
   await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
   await cdp.detach()
   await frames()
   const delta=await offers.evaluate(e=>e.scrollTop)
   report.at(-1).drag=delta
   issue(delta>0,'offers drag')
   await offers.evaluate(async e=>{
    // Let touch momentum end before the next independent button press.
    let still=0,prev=e.scrollTop
    for(let i=0;i<100&&still<5;i++){
     await new Promise(requestAnimationFrame)
     still=prev===e.scrollTop?still+1:0;prev=e.scrollTop
    }
    e.scrollTo(0,0)
   })
   await frames()
  }
  await tap('shop-saved');await id('return-shop').waitFor();await snap('empty')
  await tap('return-shop');await selected('section-forYou')
  await compare('starter-compare')
  if(full)await tryOn('starter','forYou')
  await section('featured');await tap('product-dominion');await selected('product-dominion')
  await snap('set')
  if(full)await compare('set-compare')
  await section('heroes')
  assert.deepEqual((await list()).sort(),[...heroes].sort())
  for(const k of heroes.slice(1)){
   await tap('product-'+k);await selected('product-'+k);await selected('section-heroes')
   await snap(k,full||k==='divine-mage')
   if(full)await compare(k+'-compare')
   if(full||k==='divine-mage')await tryOn(k,'heroes')
  }
  await tap('shop-save');await selected('shop-save')
  await snap('wish')
  await tap('shop-saved');await selected('shop-saved');assert.deepEqual(await list(),['divine-barbarian'])
  await snap('saved')
  await tap('shop-back');await selected('section-heroes');await selected('product-divine-barbarian')
  await tap('shop-save')
  await section('kingdom')
  for(const k of capitals){
   await tap('product-'+k);await selected('product-'+k)
   await snap(k,full)
   if(full){await compare(k+'-compare');await tryOn(k,'kingdom')}
  }
  await id('section-kingdom').focus()
  await p.keyboard.press('Tab')
  assert(await id('section-season').evaluate(e=>document.activeElement===e))
  await p.keyboard.press('Enter');await selected('section-season')
  await selected('product-season')
  assert.match(await shop.innerText(),/00:00 UTC/)
  await snap('season')
  if(width===320){
   await p.setViewportSize({width:568,height:234});await frames()
   await selected('section-season');await snap('rotated')
   await p.setViewportSize({width,height});await frames()
   await selected('section-season')
  }
  await compare('season-compare')
  await section('crew')
  for(const term of ['month','year']){
   await tap('product-plus-'+term);await selected('product-plus-'+term)
   await snap(term)
   await tap('shop-compare');await selected('shop-compare')
   await snap(term+'-compare')
   const text=translate(locale,'Optional. Renews '+term+'ly until you cancel in the store.')
   const renewal=shop.getByText(text,{exact:true}).first()
   await renewal.waitFor()
   const equal=shop.getByText(benefits[locale],{exact:true})
   const claim=shop.getByText(/^(Claim each outfit|Preuzmi odjeću|Preuzmi odijelo|Преузми одело)/)
   const rooms=shop.getByText(/^(Rooms seat 5|Soba ima 5|Соба има 5)/)
   for(const [i,line] of [renewal,claim,equal,rooms].entries()){
    await line.scrollIntoViewIfNeeded();await frames()
    const shown=await line.evaluate(e=>{
     const r=e.getBoundingClientRect()
     return [r.top+2,r.bottom-2].every(y=>e.contains(document.elementFromPoint(r.x+r.width/2,y)))
    })
    issue(shown,term+' term '+i+' obscured')
    if(i===2)await p.screenshot({path:out+'/'+name+'-'+term+'-terms.png'})
   }
   await tap('shop-compare')
  }
  await section('forYou');await tap('shop-back');await id('hero-shop').waitFor()
  assert.deepEqual(await state(),first)
  console.log(name,'complete')
 }finally{await p.close()}
}
for(const engine of [chromium,webkit]){
 const b=await engine.launch()
 try{
  const cases=[[568,234,'sr',true],[320,568,'sr',true],[390,844,'en',false]]
  if(engine===chromium)cases.push([568,234,'bs',true],[568,234,'hr',true])
  for(const args of cases){
   try{await run(b,engine.name(),args)}
   catch(e){console.error(engine.name(),args,e.message.slice(0,220),e.stack.split('\n').find(l=>l.includes('at run')));errors.push(engine.name()+' '+args+' incomplete')}
   await writeFile(out+'/results.json',JSON.stringify({report,issues,errors,interruptions},null,2))
  }
 }finally{await b.close()}
}
console.log(out,report.length,'states',issues.length,'layout issues',errors.length,'errors')
assert.deepEqual(errors,[])
assert.equal(report.length,160)
if(!before)assert.deepEqual(issues,[])
