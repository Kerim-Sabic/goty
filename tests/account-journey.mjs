// Only synthetic identities. Every request is fulfilled in memory or from the local export.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {resolve,sep} from 'node:path'
import {chromium,webkit} from 'playwright'
const baseline=process.argv.includes('--before')
const root='.cache/quality/mesa/account/'+(baseline?'before':process.argv.includes('--erasure')?'erasure':'after')
const origin='http://127.0.0.1:8351',api='http://127.0.0.1:8188'
const journey='witlands.journey.2'
const user=n=>({id:'00000000-0000-4000-8000-00000000000'+n,email:'player'+n+'@example.invalid',role:'authenticated',aud:'authenticated',app_metadata:{provider:'email'},user_metadata:{}})
const session=n=>({user:user(n),access_token:'fixture-'+n,refresh_token:'local',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600})
async function run(browser,sr){
 const tag=browser.browserType().name()+(sr?'-sr':'-en')
 const c=await browser.newContext({viewport:sr?{width:320,height:568}:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:'reduce'})
 c.setDefaultTimeout(6500)
 const errors=[],calls=[]
 let row,delay,fail=false,wrong=false,foreign=false
 await c.routeWebSocket('**/*',()=>{})
 await c.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url()),path=u.pathname
  if(u.protocol==='blob:')return r.continue()
  if(u.origin===origin){
   const file=resolve(root,'.'+(path==='/'?'/index.html':decodeURIComponent(path)))
   assert.ok(file.startsWith(resolve(root)+sep))
   if(path.endsWith('.js')){
    const js=await readFile(file,'utf8')
    if(js.includes('personal_saves'))assert.ok(js.includes(api)&&js.includes('test_fixture'))
   }
   return r.fulfill({path:file})
  }
  if(u.origin!==api){errors.push(u.origin);return r.abort()}
  const send=(json,status=200)=>r.fulfill({json,status,headers:{'access-control-allow-origin':'*','access-control-allow-methods':'GET, POST, PATCH, OPTIONS','access-control-allow-headers':'*'}})
  const method=req.method()
  if(method==='OPTIONS')return send({})
  const n=req.headers().authorization?.endsWith('fixture-2')?2:1
  if(path==='/auth/v1/otp'||path==='/auth/v1/logout')return send({})
  if(path==='/auth/v1/verify')return send(session(1))
  if(path==='/auth/v1/user')return send(user(wrong?2:n))
  if(path==='/functions/v1/play'){
   const now=Date.now()
   return send({ok:true,now,wire:2,user:user(n).id,realm:null,siege:null,duels:[],feed:0,day:new Date(now).toISOString().slice(0,10),streak:0,games:{},resetAt:now+86400000})
  }
  if(path==='/functions/v1/purchases')return send({owned:[]})
  const del=path==='/functions/v1/account-delete'
  if(del||path==='/rest/v1/personal_saves'){
   const op=del?'DELETE':method
   calls.push([op,n])
   if(delay?.op===op){const d=delay;delay=null;d.enter();await d.wait}
   if(fail)return send({message:'PRIVATE.provider@invalid'},403)
   if(del)return send({deleted:true,user:user(foreign?2:n).id})
   if(method==='GET')return send(n===1&&row?[{...row,user_id:user(foreign?2:n).id}]:[])
   if(method==='PATCH'&&u.searchParams.get('revision')!=='eq.'+row.revision)return send(null)
   row=req.postDataJSON()
   return send({revision:row.revision,user_id:user(n).id})
  }
  errors.push(path);return r.abort()
 })
 const p=await c.newPage()
 p.on('pageerror',e=>errors.push(e.message))
 const id=t=>p.getByTestId('account-'+t),btn=name=>p.getByRole('button',{name,exact:true}).first()
 const shot=async name=>{await p.evaluate(()=>document.fonts.ready.then(()=>{}));await p.screenshot({path:root+'/shots/'+tag+'-'+name+'.png'})}
 const open=async()=>{
  await p.getByTestId('navigation').waitFor()
  await btn(sr?'Подешавања':'Settings').tap()
  await btn(sr?'Сачувај посед':'Save your land').tap()
 }
 try{
  await p.goto(origin)
  await p.getByTestId('drop').tap({timeout:20000})
  await p.getByTestId('navigation').waitFor()
  const local=await p.evaluate(([k,sr])=>{
   const j=JSON.parse(localStorage.getItem(k))
   j.save.locale=sr?'sr':'en'
   Object.assign(j.save.settings,{large:sr,calm:true,sound:false,music:false})
   localStorage.setItem(k,JSON.stringify(j))
   return j
  },[journey,sr])
  row={journey:structuredClone(local),revision:3}
  row.journey.save.xp+=123
  await p.reload()
  await open()
  await id('email').fill(user(1).email)
  await id('email').press('Enter')
  if(!baseline)await p.waitForFunction(()=>document.activeElement?.dataset.testid==='account-code')
  await id('code').fill('123456')
  await shot('code')
  await id('code').press('Enter')
  const remove=btn(sr?'Избриши налог':'Delete account')
  await btn(sr?'Учитај из облака':'Load from cloud').waitFor()
  await remove.tap()
  if(baseline){
   await shot('review')
   console.log(tag,'review',calls)
   return
  }
  const focus=key=>p.waitForFunction(k=>document.activeElement?.dataset.testid==='account-'+k,key)
  const done=()=>p.waitForFunction(()=>document.querySelector('[data-testid=account-upload]')?.getAttribute('aria-disabled')!=='true'&&!!document.querySelector('[data-testid=account-upload]'))
  const xp=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save.xp,journey)
  const arm=async action=>{
   await id(action).tap()
   await focus('cancel')
   assert.ok(await id('confirm').isDisabled())
   await id('ack').tap()
  }
  const retry=async()=>{await btn(sr?'Покушај поново':'Retry').tap();await done()}
  const switchTo=async n=>{
   await p.evaluate(s=>{
    const key=Object.keys(localStorage).find(k=>k.endsWith('-auth-token'))
    localStorage.setItem(key,JSON.stringify(s))
    dispatchEvent(new StorageEvent('storage',{key}))
   },session(n))
   await p.getByText(user(n).email,{exact:true}).waitFor()
   await done()
   assert.equal(await id('confirm').count(),0)
  }
  const block=op=>{
   const start=Promise.withResolvers(),end=Promise.withResolvers()
   delay={op,enter:start.resolve,wait:end.promise}
   return {started:start.promise,release:end.resolve}
  }
  await focus('cancel')
  await shot('review')
  for(const k of ['cancel','ack','confirm']){
   const b=await id(k).boundingBox()
   assert.ok(b.x>=0&&b.x+b.width<=p.viewportSize().width+1&&b.height>=44&&b.y>=0&&b.y+b.height<=p.viewportSize().height)
  }
  await p.keyboard.press('Escape')
  await focus('delete')
  assert.deepEqual(calls,[['GET',1]])
  for(const action of ['restore','upload','delete']){
   await arm(action)
   await switchTo(2)
   assert.equal(await id('restore').count(),0)
   await switchTo(1)
  }
  assert.ok(calls.every(([op])=>op==='GET'))
  await arm('restore')
  row.revision++
  await id('confirm').tap()
  await id('notice').waitFor()
  assert.equal(await xp(),local.save.xp)
  await arm('upload')
  row.revision++
  await id('confirm').tap()
  await id('notice').waitFor()
  assert.equal(row.journey.save.xp,local.save.xp+123)
  await retry()
  await arm('restore')
  wrong=true
  await id('confirm').tap()
  await id('notice').waitFor()
  wrong=false
  assert.equal(await xp(),local.save.xp)
  await retry()
  for(const [action,op] of [['restore','GET'],['upload','PATCH']]){
   await arm(action)
   const hold=block(op),before=calls.length
   await id('confirm').evaluate(el=>{el.click();el.click()})
   await Promise.race([hold.started,new Promise((_,reject)=>setTimeout(()=>reject(Error('No '+op)),7000).unref())])
   assert.equal(calls.length,before+1)
   await switchTo(2)
   const settled=p.waitForResponse(r=>r.url().endsWith('/account-delete')||r.url().includes('/personal_saves'))
   hold.release()
   await (await settled).finished()
   await p.waitForFunction(()=>!document.body.innerText.includes('player1@'))
   await switchTo(1)
   assert.equal(await xp(),local.save.xp)
   assert.equal(calls.slice(before).filter(([k,n])=>k===op&&n===1).length,op==='GET'?2:1)
   assert.equal(await id('notice').count(),0)
  }
  await arm('restore')
  foreign=true
  await id('confirm').tap()
  await id('notice').waitFor()
  assert.equal(await xp(),local.save.xp)
  foreign=false
  await retry()
  await arm('delete')
  foreign=true
  await id('confirm').tap()
  await id('notice').waitFor()
  foreign=false
  await arm('delete')
  fail=true
  await id('confirm').tap()
  await id('notice').waitFor()
  assert.ok(!(await p.locator('body').innerText()).includes('PRIVATE'))
  fail=false
  if(sr){
   await arm('restore')
   const hold=block('GET')
   await id('confirm').tap()
   await id('notice').waitFor({timeout:16000})
   hold.release()
   await retry()
   assert.equal(await xp(),local.save.xp)
  }
  await arm('upload')
  await id('confirm').tap()
  await id('notice').waitFor()
  assert.equal(row.journey.save.xp,local.save.xp)
  row.journey.save.xp+=42;row.revision++
  await p.reload();await open();await done()
  await arm('restore')
  await id('confirm').press('Enter')
  await p.getByTestId('navigation').waitFor()
  assert.equal(await xp(),local.save.xp+42)
  await open();await done()
  await arm('delete')
  if(sr){
   const marker='witlands.purchase.1.'+user(1).id+'.starter'
   await p.evaluate(k=>localStorage.setItem(k,'starter'),marker)
   const hold=block('DELETE')
   await id('confirm').evaluate(el=>{el.click();el.click()})
   await id('notice').waitFor({timeout:16000})
   assert.equal(delay,null)
   await switchTo(2)
   hold.release()
   await p.waitForFunction(k=>!localStorage.getItem(k),marker)
   await p.getByText(user(2).email,{exact:true}).waitFor()
   assert.equal(await id('notice').count(),0)
  }else{
   await id('confirm').evaluate(el=>{el.click();el.click()})
   await id('email').waitFor()
  }
  assert.equal(await xp(),local.save.xp+42)
  assert.equal(calls.filter(([op])=>op==='DELETE').length,3)
  assert.ok(calls.every(([op,n])=>op==='GET'||n===1))
  assert.deepEqual(errors,[])
  console.log(tag,'passed',calls.length)
 }catch(e){console.error(tag,errors,calls,await p.locator('body').innerText());throw e}
 finally{await c.close()}
}
for(const engine of [chromium,webkit]){
 const b=await engine.launch()
 try{for(const sr of [true,false])await run(b,sr)}finally{await b.close()}
}
