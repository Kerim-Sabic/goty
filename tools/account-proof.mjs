// Export a local web build with the fixture URL and publishable placeholder in docs/environment.md.
// No live API or checkout. The test rejects non-local traffic and replaces both identities.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const base=process.env.AUTH_URL??'http://127.0.0.1:8166/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const api='http://127.0.0.1:8188'
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'})
const errors=[],writes=[],rows=new Map()
p.on('pageerror',e=>errors.push(e.message))
p.setDefaultTimeout(6900)
let user,identity=0
await p.routeWebSocket('**/*', ws=>{if(!ws.url().startsWith('ws://127.0.0.1:8188/'))errors.push('Unexpected socket')})
await p.route('**/*',async route=>{
 const r=route.request(),url=new URL(r.url()),path=url.pathname
 if(url.origin===new URL(base).origin)return route.continue()
 if(url.origin!==api){errors.push('Unexpected host '+url.hostname);return route.abort()}
 const send=json=>route.fulfill({json,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'GET, POST, PATCH, OPTIONS','access-control-allow-headers':'*'}})
 if(r.method()==='OPTIONS')return send({})
 const body=r.postDataJSON()
 if(path==='/auth/v1/otp')return send({})
 if(path==='/auth/v1/verify'){
  identity++
  user={id:'00000000-0000-4000-8000-00000000000'+identity,email:body.email,role:'authenticated',aud:'authenticated',app_metadata:{provider:'email'},user_metadata:{}}
  return send({user,access_token:'fixture-access-'+identity,refresh_token:'fixture-refresh',token_type:'bearer',expires_in:3600})
 }
 if(path==='/auth/v1/user')return send(user)
 if(path==='/auth/v1/logout')return send({})
 if(path==='/rest/v1/personal_saves'){
  if(r.method()==='GET'){
   assert.equal(url.searchParams.get('user_id'),'eq.'+user.id)
   const row=rows.get(user.id)
   return send(r.headers().accept?.includes('object')?row??null:row?[row]:[])
  }
  assert.equal(body.user_id,user.id)
  writes.push(user.email)
  rows.set(user.id,body)
  return send({user_id:user.id,revision:body.revision})
 }
 if(path==='/functions/v1/play'){
   const now=Date.now(),day=new Date(now).toISOString().slice(0,10)
   return send({ok:true,now,wire:2,user:user.id,realm:null,siege:null,duels:[],feed:0,day,streak:0,games:{},resetAt:now+86400000})
 }
 if(path==='/functions/v1/purchases')return send({owned:identity===1?['plus-year','divine-mage']:[]})
 errors.push('Unexpected API '+path)
 return route.abort()
})
const id=t=>p.getByTestId(t)
const choose=t=>p.getByRole('button',{name:t,exact:true}).first().tap()
const see=t=>p.getByText(t,{exact:true}).first().waitFor()
async function login(email){
 await p.getByPlaceholder('Email address').fill(email)
 await choose('Email a code')
 await p.getByPlaceholder('Email code').fill('123456')
 await choose('Verify email')
 await see(email)
 await see('This account has no cloud save.')
}
try{
 await p.goto(base)
 await id('drop').waitFor({timeout:24000})
 await id('drop').tap()
 await id('map').waitFor()
 await choose('Settings')
 await choose('Save your land')
 await login('one@example.invalid')
 assert.deepEqual(writes,[])
 await choose('Save now')
 await see('Confirm first save')
 assert.deepEqual(writes,[])
 assert.ok(await id('account-confirm').isDisabled())
 await id('account-ack').tap()
 await choose('Confirm first save')
 await see('Land saved.')
 assert.deepEqual(writes,['one@example.invalid'])
 await choose('Back to map')
 await choose('Hero')
 await see('1 round played')
 await choose('Shop')
 await id('section-crew').tap()
 await id('product-plus-month').tap()
 await see('You have the annual plan')
 await see('View Plus')
 await choose('Back')
 await choose('Map')
 await choose('Settings')
 await choose('Save your land')
 await see('Load from cloud')
 await choose('Save now')
 await see('Replace cloud save')
 await id('account-ack').tap()
 await choose('Cancel')
 await choose('Sign out')
 await login('two@example.invalid')
 await choose('Save now')
 await see('Confirm first save')
 assert.deepEqual(writes,['one@example.invalid'])
 assert.ok(await id('account-confirm').isDisabled())
 assert.equal(rows.size,1)
 assert.deepEqual(errors,[])
 console.log('PASS two accounts, one explicit first upload, annual terms on monthly tab, old confirmation cleared, zero unexpected calls')
} catch(e){console.error((await p.locator('body').innerText()).slice(-650),errors); throw e}
finally{await browser.close()}
