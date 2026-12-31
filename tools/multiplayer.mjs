// Run only against the disposable loopback host. Never contacts a real account.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const host=process.env.GAME_URL??'http://127.0.0.1:8150/'
assert.match(host,/^http:\/\/127\.0\.0\.1:\d{4,5}\/$/)
const folder='design-log/'+(process.argv[2]||'multiplayer')
await mkdir(folder,{recursive:true})
const driver=process.env.BROWSER==='webkit'?webkit:chromium
const browser=await driver.launch(driver===chromium?{args:['--enable-unsafe-swiftshader']}:undefined)
const errors=[],proof={errors},players=[]
const play=async (p,body)=>p.evaluate(async body=>(await fetch('/_play',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})).json(),body)
async function device(i){
 const p=await browser.newPage({viewport:i?{width:360,height:740}:{width:390,height:844},isMobile:true,hasTouch:true,colorScheme:'dark',locale:'en-US'})
 players.push(p)
 p.setDefaultTimeout(11000)
 p.on('pageerror',e=>errors.push(e.message.slice(0,150)))
 p.on('response',r=>{if(r.status()>=400)errors.push([r.url().split('/').at(-1),r.status()])})
 const seen=[]
 p.on('request',req=>{
   if(!req.url().endsWith('/_play'))return
   const item=req.postDataJSON()
   if(item.op==='round.finish'){
     assert.deepEqual(Object.keys(item).sort(),['key','moves','op'])
     seen.push(item)
   }
 })
 const id=t=>p.getByTestId(t),tap=t=>id(t).tap(),see=t=>id(t).waitFor()
 const choose=t=>p.getByRole('button',{name:t,exact:true}).first().tap()
 const rounds=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.rounds)
 const shot=async name=>{
   await p.evaluate(()=>Promise.all(Array.from(document.images,i=>i.decode().catch(()=>null))))
   await p.screenshot({path:folder+'/'+name+'.png'})
 }
 await p.goto(host,{waitUntil:'domcontentloaded'})
 await see('drop')
 assert.ok(await p.locator('meta[name=witlands-local]').count())
 await tap('drop');await see('map')
 const home=async()=>{await p.goto(host);await see('map')}
 const arcade=async()=>{await choose('Play');await tap('pick-scale')}
 const enter=async()=>{await arcade();await tap('mode-duel');await tap('launch');await see('duels')}
 const crew=async()=>{await choose('Crew');await see('crew-live')}
 const siege=async(size,resume=false)=>{await crew();await choose('Siege');await tap(resume?'live-resume':'live-'+size);if(!resume)await tap('live-join')}
 return {p,id,tap,see,choose,rounds,shot,home,arcade,enter,crew,siege,seen,call:x=>play(p,x)}
}
try{
 const [a,b]=await Promise.all([device(0),device(1)])
 assert.notEqual((await a.call({op:'hello'})).user,(await b.call({op:'hello'})).user)
 const both=fn=>Promise.all([fn(a),fn(b)])
 // Simulate a lost response after settlement, then resubmit from the recovery screen.
 let lost=false
 const issued=[]
 await a.p.route('**/_play',async r=>{
   if(r.request().postDataJSON()?.op==='duel.create'){
     const response=await r.fetch()
     issued.push((await response.json()).duel?.code)
     if(issued.length%2===1)return r.abort('failed')
     return r.fulfill({response})
   }
   if(!lost&&r.request().postDataJSON()?.op==='round.finish'){
     await r.fetch()
     lost=true
     return r.abort('failed')
   }
   return r.continue()
 })
 await a.arcade();await a.tap('mode-daily');await a.tap('launch');await a.tap('drop')
 await a.see('retry-finish');assert.equal(await a.rounds(),1)
 await a.tap('retry-finish');await a.see('retry')
 await a.p.waitForFunction(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.rounds>=2)
 assert.equal(await a.rounds(),2)
 assert.equal(a.seen[0].key,a.seen[1].key)
 const status=await a.call({op:'daily.status'})
 assert.equal(status.games.scale.state,'done')
 assert.equal((await a.call({op:'round.start',game:'scale',mode:'daily',locale:'en'})).error,'daily_used')
 proof.daily={lostResponse:lost,retryCount:1,awardedOnce:true,score:status.games.scale.score}
 console.log('Daily response loss and retry passed')
 await a.home()
 for(const sync of [false,true]){
  await a.enter();await a.tap(sync?'duel-live':'duel-later')
  await a.see('duel-message')
  await a.tap(sync?'duel-live':'duel-later')
  await a.see('duel-code')
  const code=(await a.id('duel-code').textContent()).trim()
  assert.deepEqual(issued.slice(-2),[code,code])
  proof.duelCreationRetries=issued.length/2
  await b.p.goto(host+'?duel='+encodeURIComponent(code))
  await b.see('duel-entry')
  assert.equal(await b.id('duel-entry').inputValue(),code)
  if(!sync){
    await a.tap('duel-start');await a.tap('drop');await a.see('duel-share')
    await a.p.getByText('Waiting for your rival').waitFor()
  }
  await b.tap('duel-join');await b.see('duel-code')
  if(sync){
    await a.p.getByText('Both players joined').waitFor()
    await a.shot('friends')
    await both(d=>d.tap('duel-ready'))
    await both(d=>d.see('drop'))
    assert.equal(await a.id('guess').textContent(),await b.id('guess').textContent())
    await a.choose('Larger')
    await both(d=>d.tap('drop'))
  }else{await b.tap('duel-start');await b.tap('drop')}
  await both(d=>d.see('duel-again'))
  const score=async d=>[await d.id('duel-me').textContent(),await d.id('duel-rival').textContent()]
  const scores=await score(a)
  assert.deepEqual(scores,(await score(b)).reverse())
  proof[sync?'live':'async']=scores
  console.log(sync?'Live duel':'Async duel',scores)
  if(sync)await a.shot('duel')
  await both(d=>d.home())
 }
 await both(d=>d.crew())
 await a.tap('crew-live');await a.see('map')
 await b.tap('crew-live');await b.see('map')
 const realm=d=>d.call({op:'war.state',as:'traveller'})
 const [ra,rb]=await both(realm)
 assert.equal(ra.realm,rb.realm);assert.equal(ra.me.crew,rb.me.crew)
 await a.shot('first-frontier')
 await a.tap('attack')
 await a.see('drop')
 const open=(await a.call({op:'hello'})).war
 assert.equal(open.kind,'war')
 const openingGuess=await a.id('guess').textContent()
 await a.choose('Back');await a.see('resume-war')
 await a.home();await a.crew();await a.tap('crew-live')
 await a.see('resume-war');await a.tap('resume-war');await a.see('drop')
 assert.equal(await a.id('guess').textContent(),openingGuess)
 assert.deepEqual((await a.call({op:'hello'})).war,open)
 await a.tap('drop');await a.see('map')
 assert.equal((await a.call({op:'hello'})).war,undefined)
 const after=await realm(a)
 assert.equal(ra.me.banners-after.me.banners,1)
 await a.choose('Crew');await b.choose('Crew')
 await a.tap('emote-wow')
 await b.p.getByText(/· Wow/i).last().waitFor()
 proof.war={members:after.world.crews[ra.me.crew].members.length,banners:after.me.banners,resumed:true,emoteReceived:true}
 console.log('Joined and settled',proof.war)
 await both(d=>d.home())
 const size=Number(process.env.TEAM||1)
 await a.siege(size);await a.see('live-counts')
 await b.siege(size)
 if(size===5){
   await a.tap('live-consent-button')
   await b.see('live-consent')
   assert.equal(await a.id('choice-heavy').count(),0)
   assert.match(await b.id('live-consent').textContent(),/1\s*\/\s*2/)
   await b.tap('live-consent-button')
 }
 await both(d=>d.see('choice-heavy'))
 await a.tap('choice-heavy');await a.shot('siege')
 const before=await a.call({op:'hello'})
 assert.ok(before.siege)
 await a.home();await a.siege(size,true)
 await a.see('live-roster')
 const match=(await b.call({op:'siege.state',match:before.siege})).match
 assert.equal(match.humans,2);assert.equal(match.bots.length,size*2-2)
 await a.shot('rejoined')
 proof.siege={size,humans:match.humans,bots:match.bots.length,restored:true}
 console.log('Siege rejoined',proof.siege)
 assert.deepEqual(errors,[])
 await writeFile(folder+'/proof.json',JSON.stringify(proof,null,2)+'\n')
} catch(e){
 for(const [i,p] of players.entries()){
  console.log(i,(await p.locator('body').innerText()).slice(-580))
  await p.screenshot({path:folder+'/error-'+i+'.png'})
 }
 console.log(errors)
 throw e
}finally{await browser.close()}
