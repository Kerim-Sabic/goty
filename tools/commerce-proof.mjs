// Run ONLY against an unminified web export with loopback Supabase URL and
// dummy public keys. Replace two external boundaries inside Playwright only.
// The regular exported app, authentication code, quote and confirmation stay intact.
import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {seasonSku} from '../packages/game-core/seasons.ts'
import {rights} from '../packages/game-core/receipts.ts'
const origin=process.env.AUTH_URL??'http://127.0.0.1:8166/'
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const api='http://127.0.0.1:8188'
const engine=process.env.BROWSER==='webkit'?webkit:chromium
const fault=process.env.STORE_FAULT??''
assert.ok(['','1','2','6','20','storage','parallel'].includes(fault))
const root='.cache/quality/checkout/'+new URL(origin).port+'/'+engine.name()+(fault?'-fault-'+fault:'')
await mkdir(root,{recursive:true})
const browser=await engine.launch()
const context=await browser.newContext({viewport:{width:390,height:844},locale:'en',hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:'reduce'})
const errors=[],calls=[],paid=new Map()
let owner,issued=0,injected=0,verification=0,waiting=true
const offers={dominion:'€34.99','divine-knight':'€9.99','divine-barbarian':'€9.99','divine-rogue':'€9.99',starter:'€1.99','divine-mage':'€9.99','capital-moon':'€14.99','capital-sun':'€14.99',[seasonSku()]:'€5.99','plus-month':'€4.99','plus-year':'€29.99'}
if(process.env.NO_CHANNEL)await context.addInitScript(()=>{delete window.BroadcastChannel})
await context.routeWebSocket('**/*',s=>{if(!s.url().startsWith('ws://127.0.0.1:8188/'))errors.push('Unexpected socket')})
await context.exposeFunction('fixturePayment',async (user,product)=>{
 assert.equal(user,owner.id)
 calls.push([user,product])
 if(!product||fault==='1')return
 const now=Date.now()
 paid.set(product,{purchase_date:new Date(now).toISOString(),is_sandbox:true})
})
await context.addInitScript(({offers,fault})=>{
 if(fault==='storage'){
  const set=Storage.prototype.setItem
  Storage.prototype.setItem=function(key,value){
   if(key.startsWith('witlands.purchase.'))throw new DOMException('Full','QuotaExceededError')
   return set.call(this,key,value)
  }
 }
 let current
 window.fixturePurchases={
   isConfigured:async()=>!!current,configure:({appUserID})=>{current=appUserID},
   logIn:async id=>{current=id},getAppUserID:async()=>current,
   getOfferings:async()=>({current:{availablePackages:Object.entries(offers).map(([identifier,priceString])=>({
     product:{identifier,priceString,price:Number(priceString.slice(1)),currencyCode:'EUR',subscriptionPeriod:identifier==='plus-month'?'P1M':identifier==='plus-year'?'P1Y':null,
      productCategory:identifier.startsWith('plus-')?'SUBSCRIPTION':'NON_SUBSCRIPTION'}
   }))}}),
   purchasePackage:async({product})=>{
     await window.fixturePayment(current,product.identifier)
     if(fault)throw {code:fault,message:'mock provider detail must stay private'}
     return {customerInfo:{entitlements:{active:{}}}}
   },
   restorePurchases:async()=>window.fixturePayment(current,null)
 }
},{offers,fault})
await context.route('**/*',async r=>{
 const req=r.request(),url=new URL(req.url()),path=url.pathname
 if(url.origin===new URL(origin).origin){
  if(!path.endsWith('.js'))return r.continue()
  const response=await r.fetch(),code=await response.text()
  if(!code.includes('await rc.isConfigured()'))return r.fulfill({response})
  assert.ok(code.includes('test_fixture')&&code.includes(api),'Use the isolated fixture export only')
  const replaced=code.replace(/const \{\s*default: rc\s*\} = await require\([^\n]+;/,'const rc = window.fixturePurchases;')
  assert.notEqual(replaced===code,true,'RevenueCat boundary was not found')
  injected++
  return r.fulfill({response,body:replaced})
 }
 if(url.origin!==api){errors.push('Unexpected host '+url.hostname);return r.abort()}
 const send=json=>r.fulfill({json,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'GET, POST, PATCH, OPTIONS','access-control-allow-headers':'*'}})
 if(req.method()==='OPTIONS')return send({})
 if(path==='/auth/v1/otp')return send({})
 if(path==='/auth/v1/verify'){
  ++issued
  owner={id:'00000000-0000-4000-8000-00000000000'+issued,email:req.postDataJSON().email,role:'authenticated',aud:'authenticated',app_metadata:{provider:'email'},user_metadata:{}}
  return send({user:owner,access_token:'fixture-'+issued,refresh_token:'local',token_type:'bearer',expires_in:3600})
 }
 if(path==='/auth/v1/user')return send(owner)
 if(path==='/auth/v1/logout')return send({})
 if(path==='/rest/v1/personal_saves'&&req.method()==='GET')return send([])
 if(path==='/functions/v1/play'){
  const now=Date.now(),day=new Date(now).toISOString().slice(0,10)
  return send({ok:true,now,wire:2,user:owner.id,realm:null,siege:null,duels:[],feed:0,day,streak:0,games:{},resetAt:now+86400000})
 }
 if(path==='/functions/v1/purchases'){
  verification++
  const subscriber={entitlements:{},non_subscriptions:{}}
  if(!waiting&&issued===1)for(const [id,tx] of paid){
   subscriber.entitlements[id]={product_identifier:id,expires_date:null}
   subscriber.non_subscriptions[id]=[tx]
  }
  return send({owned:rights(subscriber,Date.now(),true)})
 }
 errors.push('Unexpected API '+path)
 return r.abort()
})
const page=await context.newPage()
const id=t=>page.getByTestId(t)
const tap=(p,n)=>p.getByRole('button',{name:n,exact:true}).first().tap()
const screen=async name=>{
 await page.evaluate(async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images,i=>i.decode().catch(()=>null)))})
 // Expo web uses background images and CanvasKit in addition to DOM images.
 await page.evaluate(()=>new Promise(done=>{
  let frames=0
  const next=()=>{if(++frames===18)done();else requestAnimationFrame(next)}
  requestAnimationFrame(next)
 }))
 await page.screenshot({path:root+'/'+name+'.png'})
}
const verify=async p=>{
 await p.getByTestId('account-email').fill('shop'+issued+'@example.invalid')
 await tap(p,'Email a code')
 await p.getByTestId('account-code').fill('123456')
 await tap(p,'Verify email')
}
const expectSkin=async n=>page.waitForFunction(n=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.skin===n,n)
const action=async t=>page.waitForFunction(t=>document.querySelector('[data-testid=shop-action]')?.textContent.includes(t),t)
const selected=async id=>page.waitForFunction(key=>document.querySelector('[data-testid=product-'+key+']')?.getAttribute('aria-pressed')==='true',id)
context.setDefaultTimeout(8000)
context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)))
page.on('pageerror',e=>errors.push(e.message))
try{
 await page.goto(origin)
 await id('drop').waitFor({timeout:25000})
 await id('drop').tap()
 await tap(page,'Hero');await id('hero-shop').tap()
 await selected('starter')
 await id('section-kingdom').tap()
 await id('product-capital-moon').tap()
 await id('shop-connect').tap()
 await id('shop-auth').waitFor()
 await screen('connect')
 await verify(page)
 await selected('capital-moon')
 await action(offers['capital-moon'])
 assert.equal(calls.length,0,'authentication cannot cause a payment')
 await id('section-heroes').tap();await id('product-starter').tap()
 await action(offers.starter);await id('shop-action').tap()
 await id('shop-review').waitFor()
 await screen('review')
 await id('shop-cancel').tap()
 assert.equal(calls.length,0)
 let competing
 if(fault==='parallel'){
   competing=await context.newPage()
   await competing.goto(new URL('privacy.html',origin).href)
   await competing.evaluate(()=>{void navigator.locks.request('witlands-checkout',()=>new Promise(resolve=>{window.release=resolve}))})
   await competing.waitForFunction(()=>typeof window.release==='function')
   await page.bringToFront()
 }
 await id('shop-action').tap();await id('shop-confirm').tap()
 if(fault){
   await id('shop-review').waitFor({state:'detached'})
   await screen('after-sheet')
   const activeHold=()=>page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('witlands.purchase.')).length)
   assert.doesNotMatch(await page.locator('body').innerText(),/mock provider detail/)
   assert.equal(calls.length,competing||fault==='storage'?0:1,'sheet count')
   assert.equal(await activeHold(),['2','6','20'].includes(fault)?1:0,'persistent payment holds')
   if(competing){
     assert.match(await id('shop-status').innerText(),/Checkout is open in another tab/)
     await competing.evaluate(()=>window.release())
     await competing.close()
     await page.evaluate(()=>navigator.locks.request('witlands-checkout',()=>{}))
     assert.equal(calls.length,0,'competing payment must not queue')
     await id('shop-refresh').tap()
     await action(offers.starter)
   }else if(fault==='1'){
     assert.match(await id('shop-status').innerText(),/Purchase cancelled/)
     await action(offers.starter)
   }else if(fault==='storage'){
     assert.match(await id('shop-status').innerText(),/Purchase paused/)
     await id('shop-refresh').waitFor()
   }else{
     await action('Check purchase')
     await expectSkin(0)
     await page.reload()
     await id('map').waitFor()
     await tap(page,'Hero');await id('hero-shop').tap()
     await selected('starter')
     await action('Check purchase')
     await id('shop-action').tap()
     await id('shop-action').waitFor()
     await expectSkin(0)
     assert.equal(await activeHold(),1)
     await screen('after-restart')
     waiting=false
     await id('shop-action').tap()
     await expectSkin(17)
     assert.equal(await activeHold(),0)
     assert.equal(calls.length,1,'a late grant must not reopen checkout')
   }
   assert.deepEqual(errors,[])
   console.log('PASS',engine.name(),'injected outcome',fault,'sheet calls',calls.length,'remaining holds',await activeHold())
 }else{
   await action('Check purchase');await screen('pending')
   await id('shop-action').tap()
   await expectSkin(0);assert.equal(calls.length,1)
   waiting=false
   await id('shop-action').tap()
   await expectSkin(17)
   await screen('verified')
   await id('restore').tap()
   await page.getByText('Purchases restored',{exact:true}).waitFor()
   assert.equal(calls.filter(a=>a[1]).length,1)
   await id('shop-back').tap()
   await id('chest').waitFor()
   await screen('profile')
   await tap(page,'Map');await id('map').waitFor()
   await screen('island')
   await tap(page,'Hero');await id('hero-shop').tap()
   paid.get('starter').refunded_at=new Date().toISOString()
   await id('restore').tap()
   await expectSkin(0)
   await id('section-kingdom').tap()
   await id('product-capital-moon').tap()
   await action(offers['capital-moon'])
   await id('shop-action').tap()
   await id('shop-confirm').waitFor()
   const second=await context.newPage()
   await second.bringToFront()
   await second.goto(origin)
   await tap(second,'Settings');await tap(second,'Save your land')
   await second.getByText('This account has no cloud save.',{exact:true}).waitFor()
   await tap(second,'Sign out')
   await second.getByTestId('account-email').waitFor()
   await page.bringToFront()
   await id('shop-confirm').waitFor({state:'detached'})
   await second.bringToFront()
   await verify(second)
   await second.getByText('Connected',{exact:true}).waitFor()
   await page.bringToFront()
   await action(offers.starter)
   assert.equal(await id('shop-confirm').count(),0)
   assert.equal(calls.filter(a=>a[1]).length,1)
   await id('section-featured').tap()
   await id('product-dominion').tap()
   await action(offers.dominion)
   await id('shop-dominion').tap()
   await id('dominion-mage').tap()
   await id('dominion-moon').tap()
   await id('dominion-preview').tap()
   await screen('set-map')
   await id('fitting-done').tap()
   assert.equal(await id('dominion-mage').getAttribute('aria-pressed'),'true')
   assert.equal(await id('dominion-moon').getAttribute('aria-pressed'),'true')
   await screen('set')
   await id('dominion-compare').tap()
   await page.getByText(/69[.,]94/).waitFor()
   await page.getByText(/34[.,]95/).waitFor()
   await screen('comparison')
   await id('dominion-bundle').tap()
   await selected('dominion')
   await action(offers.dominion)
   await id('shop-action').tap()
   await screen('set-review')
   await id('shop-cancel').tap()
   assert.equal(calls.filter(a=>a[1]).length,1)
   assert.ok(verification>4&&injected>0)
   assert.deepEqual(errors,[])
   console.log(engine.name(),{logins:issued,verifications:verification,sheetCalls:calls.filter(a=>a[1]).length,restores:calls.filter(a=>!a[1]).length},'PASS simulated only')
 }
}catch(e){
 for(const p of context.pages())console.log((await p.locator('body').innerText()).slice(0,430),errors.slice(0,3),{issued,injected,verification})
 await screen('failed')
 throw e
}finally{await browser.close()}
