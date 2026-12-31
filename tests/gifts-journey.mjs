// Run against a fresh private export with node tools/host.mjs <export> 8292.
// Two isolated cookie jars, real loopback sessions, no store or cloud traffic.
import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {translate} from '../src/words.ts'
const root=process.env.GAME_URL??'http://127.0.0.1:8292/'
assert.match(root,/^http:\/\/127\.0\.0\.1:\d{4,5}\/$/)
const out='.cache/mesa-commerce/gifts'
await mkdir(out,{recursive:true})
const url=(small,code)=>root+'?large='+(small?'1':'0')+(code?'&gift='+code:'')
const saved=async p=>p.evaluate(()=>{
 const {role,skin,owned,heroSkins,xp,rounds,wishlist,landmark,keepsakes}=JSON.parse(localStorage.getItem('witlands.journey.2')).save
 return {role,skin,owned,heroSkins,xp,rounds,wishlist,landmark,keepsakes}
})

async function player(browser,locale,small){
 const name=browser.browserType().name()+'-'+locale+(small&&['bs','hr'].includes(locale)?'-tiny':'')
 const p=await browser.newPage({locale,viewport:small?{width:320,height:568}:{width:390,height:844},
  isMobile:true,hasTouch:true,colorScheme:small?'dark':'light',reducedMotion:small?'reduce':'no-preference',serviceWorkers:'block'})
 const errors=[],events=[]
 p.setDefaultTimeout(10500)
 await p.route('**/*',r=>new URL(r.request().url()).origin===new URL(root).origin?r.continue():r.abort())
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>{if(r.url()===root+'_gifts')events.push(r.postDataJSON())})
 const id=k=>p.getByTestId(k),tap=k=>id(k).tap()
 const shot=async k=>{
  await p.evaluate(async()=>{
   await document.fonts.ready
   await Promise.all(Array.from(document.images,img=>img.decode().catch(()=>{})))
   await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  })
  await p.screenshot({path:out+'/'+name+'-'+k+'.png'})
 }
 const check=async()=>{
  const bad=await id('gifts').evaluate(el=>Array.from(el.querySelectorAll('[role=button]')).flatMap(v=>{
   const r=v.getBoundingClientRect()
   const clipped=Array.from(v.querySelectorAll('div')).some(k=>k.firstChild?.nodeType===3&&k.clientWidth>0&&k.scrollWidth>k.clientWidth+2)
   return r.width<43.9||r.height<43.9||r.x<-.1||r.right>innerWidth+.1||!v.getAttribute('aria-label')||clipped?[v.dataset.testid]:[]
  }))
  assert.deepEqual(bad,[],'button targets '+name)
 }
 const at=async(k,label)=>{
  await id(k).waitFor()
  await check()
  if(label)await shot(label)
 }
 const open=async()=>{
  await id('map').waitFor()
  await p.getByRole('button',{name:translate(locale,'Hero'),exact:true}).last().tap()
  await tap('hero-shop');await tap('section-crew');await tap('shop-gifts')
  await id('gifts').waitFor()
 }
 await p.goto(url(small))
 assert.equal(await p.locator('meta[name=witlands-local]').count(),1)
 await tap('drop');await id('map').waitFor()
 await open()
 await at('gift-invite','home')
 return {p,id,tap,shot,at,open,errors,events,snapshot:await saved(p)}
}

async function journey(engine,small,festival=!small){
 const browser=await engine.launch()
 const actors=[]
 try{
  const [A,B]=await Promise.all((!festival?['en','sr']:['bs','hr']).map(locale=>player(browser,locale,small)))
  actors.push(A,B)
  const kind=festival?'festival':'medal'
  if(festival){
   const crew=(engine===chromium?0:1)+(small?2:0)
   // Real local war seats. The gifts endpoint never accepts a crew from a client.
   for(const X of actors){
    const joined=await X.p.evaluate(async crew=>{
     const res=await fetch('/_play',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'war.join',crew})})
     return (await res.json()).me.crew
    },crew)
    assert.equal(joined,crew)
   }
   await A.tap('gifts-back');await A.tap('shop-gifts')
   await A.tap('gift-kind-festival');await A.at('gift-invite','festival')
  }
  await A.tap('gift-next');const note=await A.id('gift-note').innerText()
  await A.tap('gift-invite');await A.at('gift-code','invite')
  const code=(await A.id('gift-code').innerText()).replaceAll(' ','')
  assert.match(code,/^[A-HJ-NP-Z2-9]{8}$/)
  await A.p.reload();await A.open()
  assert.equal((await A.id('gift-code').innerText()).replaceAll(' ',''),code)
  if(festival)await B.p.goto(url(small,code))
  else {
   await B.tap('gift-tab-join')
   await B.id('gift-input').fill('a')
   assert.ok(await B.id('gift-check').isDisabled())
   await B.id('gift-input').fill(code.toLowerCase())
  }
  await B.at('gift-check','join')
  await B.tap('gift-check');await B.at('gift-accept','inspect')
  assert.equal(await A.id('gift-send').count(),0)
  await B.tap('gift-decline')
  await B.tap('gift-check');await B.tap('gift-accept')
  await B.at('gift-accepted','accepted')
  await A.at('gift-send','ready')
  assert.ok((await A.id('gifts').innerText()).includes(note))
  if(!festival){
   // Deliver the request to the real host but discard the HTTP reply.
   await A.p.route(root+'_gifts',async route=>{
    if(route.request().postDataJSON().op!=='send')return route.continue()
    const delivered=await route.fetch()
    assert.equal((await delivered.json()).ok,true)
    await route.abort('failed')
   })
  }
  await A.tap('gift-send')
  await A.at('gift-album-done','sent')
  assert.equal(A.events.filter(ev=>ev.op==='send').length,1,'a lost receipt should not resend')
  await B.at('gift-wear','opening')
  await B.at('gift-revealed','celebration')
  await B.tap('gift-wear')
  const choice='gift-wear-'+kind
  await B.at(choice,'badge')
  assert.equal(await B.id(choice).getAttribute('aria-pressed'),'true')
  await B.p.goto(url(small));await B.open();await B.tap('gift-tab-album')
  assert.equal(await B.id(choice).getAttribute('aria-pressed'),'true')
  await B.tap(choice);await B.p.waitForFunction(k=>document.querySelector('[data-testid="'+k+'"]')?.getAttribute('aria-pressed')==='false',choice)
  await B.tap(choice)
  await A.tap('gift-album-done')
  if(festival){
   await A.tap(choice)
   await B.tap('gift-publish')
   await A.p.waitForFunction(()=>document.querySelector('[data-testid=gift-count-festival]')?.textContent==='1')
   await A.shot('board')
  }
  assert.ok((await A.id('gift-undo-0').getAttribute('aria-label')).replaceAll(' ','').includes(code))
  await A.tap('gift-undo-0');await A.at('gift-confirm-undo','undo')
  assert.ok((await A.id('gifts').innerText()).replaceAll(' ','').includes(code))
  await A.tap('gift-confirm-undo')
  await B.id(choice).waitFor({state:'detached'})
  await B.at('gift-history-0','reversed')
  if(festival){
   await A.id(choice).waitFor({state:'detached'})
   assert.equal(await B.id('gift-count-festival').innerText(),'0')
  }
  for(const actor of actors){
   await actor.tap('gifts-back')
   assert.equal(await actor.id('section-crew').getAttribute('aria-pressed'),'true')
   assert.deepEqual(await saved(actor.p),actor.snapshot)
   assert.deepEqual(actor.errors,[])
   assert.equal(actor.events.some(e=>'user' in e||'price' in e||'product' in e||'owned' in e),false)
  }
  console.log(engine.name(),small?'320 large':'390',kind,'accept → confirm → wear → reload → reverse, unchanged save')
 }catch(e){
  for(const x of actors){
   await x.shot('failure')
   console.log((await x.p.locator('body').innerText()).slice(0,260),x.errors)
  }
  throw e
 }finally{await browser.close()}
}
for(const engine of [chromium,webkit]){
 await Promise.all([journey(engine,true),journey(engine,false),journey(engine,true,true)])
}
