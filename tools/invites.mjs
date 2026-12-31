// Exercise the complete, local, two-profile invite. Never post a challenge externally.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const base=process.env.GAME_URL??'http://127.0.0.1:8150/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d{4,5}\/$/)
const folder='design-log/'+(process.argv[2]||'invitation')
await mkdir(folder,{recursive:true})
const driver=process.env.BROWSER==='webkit'?webkit:chromium
const browser=await driver.launch(driver===chromium?{args:['--enable-unsafe-swiftshader']}:undefined)
const errors=[],sent=[]
async function player(width,height,query=''){
 const p=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,locale:'en-US'})
 p.setDefaultTimeout(12000)
 p.on('pageerror',e=>errors.push(e.message.slice(0,120)))
 p.on('response',r=>{if(r.status()>=400)errors.push([r.url().split('/').at(-1),r.status()])})
 p.on('request',r=>{
  if(r.url()!==base+'_rooms')return
  const item=r.postDataJSON()
  if(item.op==='finish')sent.push(Object.keys(item).sort())
 })
 await p.addInitScript(()=>Object.defineProperty(navigator,'share',{value:async data=>{window.testShared=data.url}}))
 await p.goto(base+query,{waitUntil:'domcontentloaded'})
 assert.equal(await p.locator('meta[name=witlands-local]').count(),1)
 const id=k=>p.getByTestId(k),tap=k=>id(k).tap()
 const image=async k=>{await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>null))));await p.screenshot({path:folder+'/'+k+'.png'})}
 const states=async()=>Promise.all([1,2].map(i=>id('room-score-'+i).innerText()))
 return {id,tap,p,image,states}
}
try{
 const a=await player(390,844)
 const codes=[]
 await a.p.route('**/_rooms',async route=>{
  if(route.request().postDataJSON()?.op!=='create')return route.continue()
  const response=await route.fetch()
  codes.push((await response.json()).room?.code)
  if(codes.length===1)return route.abort('failed')
  return route.fulfill({response})
 })
 await a.tap('drop');await a.id('map').waitFor()
 await a.p.getByRole('button',{name:'Play',exact:true}).first().tap()
 await a.tap('pick-scale');await a.tap('play-room');await a.tap('room-cap-5');await a.tap('room-create')
 await a.id('room-error').waitFor()
 // The background listing can succeed while the creation reply is missing.
 await a.id('room-recent-'+codes[0]).waitFor()
 assert.equal(await a.id('room-error').innerText(),'Connection interrupted')
 assert.equal(await a.id('room-create').innerText(),'Retry')
 await a.image('retry')
 await a.tap('room-create')
 const code=await a.id('room-code').innerText()
 assert.deepEqual(codes,[code,code])
 await a.tap('room-share')
 await a.p.waitForFunction(()=>!!window.testShared)
 const invite=await a.p.evaluate(()=>window.testShared)
 assert.equal(invite,base+'?room='+code)
 const b=await player(320,568,invite.slice(base.length))
 assert.equal(await b.id('room-code-input').inputValue(),code)
 await b.tap('room-join');await b.id('room-code').waitFor()
 await a.p.waitForFunction(()=>document.querySelector('[data-testid=room-start]')?.getAttribute('aria-disabled')!=='true')
 await a.image('lobby');await a.tap('room-start')
 await Promise.all([a,b].map(async who=>{await who.tap('room-play');await who.id('drop').waitFor()}))
 await b.image('round')
 await Promise.all([a.tap('drop'),b.tap('drop')])
 const scores=await a.states()
 assert.deepEqual(scores,await b.states())
 assert.deepEqual(sent,[['code','moves','op'],['code','moves','op']])
 await a.image('standings');await b.image('compact')
 await b.p.reload({waitUntil:'domcontentloaded'});await b.tap('room-join')
 assert.deepEqual(await b.states(),scores)
 assert.deepEqual(errors,[])
 const result={engine:driver.name(),retryKeptCode:true,invitePrefilled:true,rejoined:true,scores,fields:sent,errors}
 await writeFile(folder+'/check.json',JSON.stringify(result,null,2)+'\n')
 console.log(JSON.stringify(result))
}finally{await browser.close()}
