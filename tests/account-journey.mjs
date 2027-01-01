// Only synthetic identities. Every request is fulfilled in memory or from the local export.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {resolve,sep} from 'node:path'
import {chromium,webkit} from 'playwright'
import {translate} from '../src/words.ts'
import {rememberFinish} from '../src/finishQueue.ts'
const device=process.argv.includes('--device'),tabs=process.argv.includes('--tabs')
if(tabs)assert(device,'--tabs needs a dedicated device test build')
const build=process.env.ACCOUNT_BUILD||'device'
assert.match(build,/^[a-z0-9-]{1,24}$/)
const baseline=process.argv.includes('--before')
const root='.cache/quality/mesa/account/'+(device?build:baseline?'before':process.argv.includes('--erasure')?'erasure':'after')
const origin='http://127.0.0.1:8351',api='http://127.0.0.1:8188'
const journey='witlands.journey.2'
const user=n=>({id:'00000000-0000-4000-8000-00000000000'+n,email:'player'+n+'@example.invalid',role:'authenticated',aud:'authenticated',app_metadata:{provider:'email'},user_metadata:{}})
const session=n=>({user:user(n),access_token:'fixture-'+n,refresh_token:'local',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600})
async function run(browser,sr){
 const tag=browser.browserType().name()+(sr?'-sr':'-en')
 const c=await browser.newContext({viewport:sr?{width:320,height:568}:{width:390,height:844},hasTouch:true,isMobile:true,serviceWorkers:'block',reducedMotion:'reduce'})
 c.setDefaultTimeout(6500)
 const errors=[],calls=[]
 const entry=(n,letter,mode)=>rememberFinish({ticket:{
   id:'scale',seed:0,locale:sr?'sr':'en',mode,kind:mode,key:letter.repeat(26),
   difficulty:'medium',...(mode==='daily'?{day:new Date().toISOString().slice(0,10)}:{})
 },moves:{guess:22},elapsedMs:2500},user(n).id)
 const a=entry(1,'a','daily'),b=entry(2,'b','endless'),second=entry(1,'c','endless')
 const incoming=entry(1,'d','daily'),last='e'.repeat(26),remote='f'.repeat(26)
 const queue=[a,b,second]
 let permitRetry=false,retries=0
 let row,delay,fail=false,wrong=false,foreign=false
 await c.routeWebSocket('**/*',()=>{})
 await c.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url()),path=u.pathname
  if(u.protocol==='blob:')return r.continue()
  if(u.origin===origin){
   if(tabs&&path==='/writer')return r.fulfill({contentType:'text/html',body:'<!doctype html><title>Device storage</title>'})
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
  const auth=req.headers().authorization
  const n=auth==='Bearer fixture-2'?2:auth==='Bearer fixture-3'?3:1
  if(path==='/auth/v1/otp'||path==='/auth/v1/logout')return send({})
  if(path==='/auth/v1/verify')return send(session(1))
  if(path==='/auth/v1/user')return send(user(wrong?2:n))
  if(path==='/functions/v1/play'){
   if(device){
    const ask=req.postDataJSON()
    if(auth!=='Bearer fixture-'+n)errors.push('unexpected play identity')
    if(ask.op==='round.finish'){
     retries++
     if(!permitRetry||n!==2||ask.key!==b.ticket.key||ask.moves?.guess!==22)errors.push('wrong retry')
     permitRetry=false
     return send({message:'PRIVATE.provider@invalid'},503)
    }
    if(JSON.stringify(ask).includes('unconfirmed')||[...queue,incoming].some(e=>req.postData().includes(e.ticket.key)))errors.push('journal leaked')
   }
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
   if(device&&(/unconfirmed|lastSettlement/.test(req.postData())||
     [...queue,incoming].some(e=>req.postData().includes(e.ticket.key))||req.postData().includes(last)))errors.push('unsafe upload')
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
  if(!tabs)await remove.tap()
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
  if(tabs){
   // Another page on the same origin writes a real storage event. Its
   // contents are deliberately different from both XP values on review.
   await done()
   const other=await c.newPage()
   await other.goto(origin+'/writer')
   const raw=()=>other.evaluate(key=>localStorage.getItem(key),journey)
   const before=await raw()
   const replacement=JSON.parse(before)
   replacement.save.xp+=29
   const newer=JSON.stringify(replacement)
   const write=async value=>{
    await other.evaluate(([k,v])=>localStorage.setItem(k,v),[journey,value])
    await p.bringToFront()
    await p.waitForFunction(([k,v])=>localStorage.getItem(k)===v,[journey,value])
   }
   const expected=translate(sr?'sr':'en','Progress changed in another tab. Reload to keep saving.')
   const refused=async()=>{
    await id('notice').waitFor()
    assert.equal((await id('notice').innerText()).trim(),expected)
    assert.equal(await id('confirm').count(),0)
    await id('restore').waitFor()
    // A screen reader announcement alone cannot rescue a clipped notice.
    const inset=await id('notice').evaluate(async el=>{
     await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
     const b=el.getBoundingClientRect()
     let gap=Math.min(b.top,innerHeight-b.bottom)
     for(let p=el.parentElement;p;p=p.parentElement)if(getComputedStyle(p).overflowY!=='visible'){
      const clip=p.getBoundingClientRect()
      gap=Math.min(gap,b.top-clip.top,clip.bottom-b.bottom)
     }
     return gap
    })
    assert.ok(inset>=-1,'notice clipped by '+(-inset)+' px')
    assert.equal(await raw(),newer)
    assert.equal(row.revision,3)
    assert.ok(calls.every(([op])=>op==='GET'))
   }
   // A stale tab cannot review a hidden journey, in either direction.
   await write(newer)
   for(const action of ['upload','restore']){
    await id(action).tap()
    await refused()
   }
   // Now a known journey changes between the review and confirmation.
   await write(before)
   await arm('upload')
   await write(newer)
   await id('confirm').tap()
   await refused()
   // A racing write during the cloud read must also preserve the device.
   await write(before)
   await arm('restore')
   let release,enter
   const began=new Promise(r=>{enter=r})
   delay={op:'GET',enter,wait:new Promise(r=>{release=r})}
   try{
    await id('confirm').tap()
    await Promise.race([began,p.waitForTimeout(5500).then(()=>{throw Error('restore did not read the cloud copy')})])
    await write(newer)
   }finally{release()}
   await refused()
   await shot('tabs-preserved')
   await p.reload()
   await p.getByTestId('navigation').waitFor()
   assert.equal(await xp(),replacement.save.xp)
   assert.deepEqual(errors,[])
   console.log(tag,'four cross-tab refusals, no cloud writes, newer XP after reload')
   return
  }
  const authKey=await p.evaluate(()=>Object.keys(localStorage).find(k=>k.endsWith('-auth-token')))
  assert.ok(authKey)
  const identify=async n=>{
   await p.evaluate(([s,key])=>{
    localStorage.setItem(key,JSON.stringify(s))
    dispatchEvent(new StorageEvent('storage',{key}))
   },[session(n),authKey])
  }
  const switchTo=async n=>{
   await identify(n)
   await p.getByText(user(n).email,{exact:true}).waitFor()
   await done()
   assert.equal(await id('confirm').count(),0)
  }
  const block=op=>{
   const start=Promise.withResolvers(),end=Promise.withResolvers()
   delay={op,enter:start.resolve,wait:end.promise}
   return {started:start.promise,release:end.resolve}
  }
  const test=t=>p.getByTestId(t)
  async function checkDevice(expected){
   if(!device)return
   const slots=await p.evaluate(k=>[k,k+'.recovery'].map(key=>{
    const j=JSON.parse(localStorage.getItem(key))
    return {pending:j.unconfirmed,last:j.lastSettlement}
   }),journey)
   for(const slot of slots){
    assert.ok(slot.last===last,'device settlement changed')
    assert.ok(JSON.stringify(slot.pending)===JSON.stringify(expected),'wrong device queue')
   }
   const visible=await p.locator('body').innerText()
   assert.ok(!visible.includes('PRIVATE')&&![...queue,incoming].some(e=>visible.includes(e.ticket.key)))
  }
  async function later(){
   await test('recover-finish').waitFor()
   await test('finish-later').tap()
   await test('resume-finish').waitFor()
   await test('tab-Map').tap()
  }
  async function as(n){
   const ready=p.waitForResponse(r=>r.url().endsWith('/functions/v1/play')&&
    r.request().method()==='POST'&&r.request().headers().authorization==='Bearer fixture-'+n&&r.request().postDataJSON().op==='daily.status')
   await identify(n)
   await ready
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
  if(device){
   // Both owners share this installation. Verify A's prompt cannot survive a switch.
   await p.evaluate(([key,unconfirmed,lastSettlement])=>{
    const j={...JSON.parse(localStorage.getItem(key)),unconfirmed,lastSettlement}
    for(const k of [key,key+'.recovery'])localStorage.setItem(k,JSON.stringify(j))
   },[journey,queue,last])
   await p.reload()
   await test('recover-finish').waitFor()
   const daily=await test('recover-finish').innerText()
   await shot('pending-a')
   await as(2)
   await test('resume-finish').waitFor()
   assert.equal(await test('retry-finish').count(),0)
   await test('resume-finish').tap()
   await test('recover-finish').waitFor()
   assert.notEqual(await test('recover-finish').innerText(),daily)
   await shot('pending-b')
   await as(1)
   await test('resume-finish').tap()
   await later()
   await open();await done()
   await checkDevice(queue)
  }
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
  await checkDevice(queue)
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
  if(device){
   await checkDevice(queue)
   assert.ok(!('unconfirmed' in row.journey)&&!('lastSettlement' in row.journey))
   Object.assign(row.journey,{unconfirmed:[incoming],lastSettlement:remote})
  }
  await p.reload()
  if(device)await later()
  await open();await done()
  await arm('restore')
  await id('confirm').press('Enter')
  await p.getByTestId('navigation').waitFor()
  assert.equal(await xp(),local.save.xp+42)
  await checkDevice(queue)
  await open();await done()
  await arm('delete')
  if(sr){
   const marker='witlands.purchase.1.'+user(1).id+'.starter'
   await p.evaluate(([k,key])=>{
     localStorage.setItem(k,'starter')
     const original=Storage.prototype.removeItem
     Storage.prototype.removeItem=function(name){
       if(name===k)window.clearedFirst=[key,key+'.recovery'].every(slot=>JSON.parse(localStorage.getItem(slot)).unconfirmed?.length===1)
       return original.call(this,name)
     }
   },[marker,journey])
   const hold=block('DELETE')
   await id('confirm').evaluate(el=>{el.click();el.click()})
   await id('notice').waitFor({timeout:16000})
   assert.equal(delay,null)
   await switchTo(2)
   hold.release()
   await p.waitForFunction(k=>!localStorage.getItem(k),marker)
   if(device)assert.equal(await p.evaluate(()=>window.clearedFirst),true,'both journals pruned before purchase marker')
   await p.getByText(user(2).email,{exact:true}).waitFor()
   assert.equal(await id('notice').count(),0)
  }else{
   await id('confirm').evaluate(el=>{el.click();el.click()})
   await id('email').waitFor()
  }
  assert.equal(await xp(),local.save.xp+42)
  assert.equal(calls.filter(([op])=>op==='DELETE').length,3)
  assert.ok(calls.every(([op,n])=>op==='GET'||n===1))
  if(device){
   // The UI can become signed out while the provider reply is still pending.
   await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).unconfirmed?.length===1,journey)
   await checkDevice([b])
   assert.equal(retries,0)
   if(!sr)await identify(2)
   // Reproduce a shutdown after the primary committed the deletion, before
   // its safety copy was updated. No gameplay after boot should be required.
   await p.evaluate(([key,pending])=>{
     const mirror=key+'.recovery'
     const stale={...JSON.parse(localStorage.getItem(key)),unconfirmed:pending}
     localStorage.setItem(mirror,JSON.stringify(stale))
   },[journey,queue])
   await p.reload()
   await test('recover-finish').waitFor()
   await checkDevice([b])
   permitRetry=true
   await test('retry-finish').tap()
   await p.getByText(sr?'Веза је прекинута':'Connection interrupted',{exact:true}).first().waitFor()
   await test('retry-finish').waitFor()
   await shot('interrupted')
   await checkDevice([b])
   await as(3)
   await test('play-room').waitFor()
   for(const key of ['recover-finish','resume-finish','retry-finish'])assert.equal(await test(key).count(),0)
   assert.equal(retries,1)
   assert.equal(await xp(),local.save.xp+42)
  }
  assert.deepEqual(errors,[])
  console.log(tag,'passed',calls.length)
 }catch(e){console.error(tag,errors,calls);await shot('error');throw e}
 finally{await c.close()}
}
for(const engine of [chromium,webkit]){
 if(process.env.ENGINE&&process.env.ENGINE!==engine.name())continue
 const b=await engine.launch()
 try{for(const sr of [false,true])if(!process.env.PROFILE||process.env.PROFILE===(sr?'sr':'en'))await run(b,sr)}finally{await b.close()}
}
