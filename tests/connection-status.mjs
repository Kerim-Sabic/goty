// Passive connection status through outages, dismissals and recoveries.
// Loopback only, guest only. While the link is "up", hello, daily.status, war.state and sync
// reach the local host's in-memory /_play; every other operation is refused. While it is
// "down", every /_play request is reset. The app's own periodic bootstrap (12 s on the local
// host) discovers each change; the test never sets app state.
// Usage: GAME_URL=http://127.0.0.1:<port>/ node tests/connection-status.mjs [--before] [568|320|390 ...]
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {translate} from '../src/words.ts'

const base=process.env.GAME_URL
const before=process.argv.includes('--before')
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base??'')&&new URL(base).href===base)
if(before)assert.equal(new URL(base).port,'8661')
const views={568:{width:568,height:234,locale:'sr',large:true},320:{width:320,height:568,locale:'en'},390:{width:390,height:844,locale:'en'}}
const chosen=process.argv.slice(2).filter(a=>!a.startsWith('--'))
const keys=chosen.length?chosen:Object.keys(views)
assert.ok(keys.length&&keys.every(k=>views[k]))
const out='.cache/quality/claude/connection-status/'+new URL(base).port+'-'+Date.now()+'/'
await mkdir(out,{recursive:true})
console.log(out)
const CYCLE=12000,SLACK=2500,WAIT=CYCLE*2+SLACK
// Screens with a Back, reached from the Map. '#' is a testID, '@' a translated button label.
const secondary=[['hero',['#tab-Hero']],['crew',['#tab-Crew']],['settings',['#tab-Hero','@Settings']],['wardrobe',['#tab-Hero','#hero-keepers']],
  ['shop',['#tab-Hero','#hero-shop']],['shop-saved',['#tab-Hero','#hero-shop','#shop-saved']],['season',['#tab-Hero','@Season rewards']],['events',['#tab-Hero','#hero-events']],
  ['plus',['#tab-Hero','#plus']],['rooms',['#tab-Play','#play-room']]]

function exposure(e){
  const r=e.getBoundingClientRect()
  let l=0,t=0,b=innerHeight,w=innerWidth
  for(let a=e.parentElement;a;a=a.parentElement){
    const v=a.getBoundingClientRect(),s=getComputedStyle(a)
    if(s.overflowX!=='visible'){l=Math.max(l,v.left);w=Math.min(w,v.right)}
    if(s.overflowY!=='visible'){t=Math.max(t,v.top);b=Math.min(b,v.bottom)}
  }
  const x=r.x+r.width/2,y=r.y+r.height/2
  return {rect:[r.x,r.y,r.width,r.height].map(Math.round),fits:r.width>0&&r.left>=l-.5&&r.top>=t-.5&&r.right<=w+.5&&r.bottom<=b+.5,
    hit:e.contains(document.elementFromPoint(x,y)),size:r.width>=43.9&&r.height>=43.9,point:[x,y]}
}
// The signal: inside its Back, passive, and covering no other control or heading.
function signalFacts(s){
  const back=s.parentElement.closest('[role=button],button')
  const r=s.getBoundingClientRect(),br=back?.getBoundingClientRect()
  const inside=!!br&&r.left>=br.left-.5&&r.top>=br.top-.5&&r.right<=br.right+.5&&r.bottom<=br.bottom+.5
  const focusables=[s,...s.querySelectorAll('*')].filter(n=>n.tabIndex>=0||n.hasAttribute('role')||n.hasAttribute('aria-label'))
  const area=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top))
  const covers=[...document.querySelectorAll('[role=button],[role=switch],[role=tab],[role=link],[role=heading],button,input')]
    .filter(o=>o!==back&&!back?.contains(o)&&!o.contains(back)&&o.getBoundingClientRect().width>0&&area(o.getBoundingClientRect(),r)>0)
    .map(o=>o.dataset.testid||o.getAttribute('aria-label')||o.innerText.slice(0,30))
  const centre=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)
  return {rect:[r.x,r.y,r.width,r.height].map(Math.round),inside,visible:r.width>0&&r.height>0,passiveTree:focusables.length===0,
    pointer:getComputedStyle(s).pointerEvents,centreActivatesBack:!!back&&back.contains(centre),covers,backId:back?.dataset.testid??null,
    backRect:br?[br.x,br.y,br.width,br.height].map(Math.round):null,backCount:document.querySelectorAll('[data-testid=connection-signal]').length}
}

async function run(key){
  const v=views[key],tr=s=>translate(v.locale,s)
  const browser=await chromium.launch()
  const ctx=await browser.newContext({viewport:{width:v.width,height:v.height},locale:v.locale,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
  const p=await ctx.newPage(),id=k=>p.getByTestId(k)
  p.setDefaultTimeout(9000)
  const row={key,...v,mode:before?'before':'candidate',log:[],events:[],screens:{},errors:[],refused:{}}
  let link='up'
  const waiters=new Set()
  const note=e=>{row.log.push(e);for(const w of waiters)w()}
  p.on('pageerror',e=>row.errors.push(e.message))
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url())
    if(u.protocol==='blob:'||u.protocol==='data:')return r.continue()
    if(u.origin+'/'!==base)return r.abort()
    if(req.method()==='GET')return r.continue()
    if(req.method()!=='POST'||u.pathname!=='/_play')return r.abort()
    const op=req.postDataJSON()?.op,at=Date.now()
    if(link==='down'){note({op,at,ok:false});return r.abort('connectionreset')}
    if(!['hello','daily.status','war.state','sync'].includes(op)){row.refused[op]=(row.refused[op]??0)+1;note({op,at,ok:false,refused:true});return r.abort()}
    const res=await r.fetch({maxRedirects:0,maxRetries:0})
    note({op,at,ok:res.ok()})
    return r.fulfill({response:res})
  })
  const until=(pred,ms,label)=>new Promise((resolve,reject)=>{
    const check=()=>{const hit=pred();if(hit){waiters.delete(check);clearTimeout(t);resolve(hit)}}
    const t=setTimeout(()=>{waiters.delete(check);reject(Error('timeout: '+label))},ms)
    waiters.add(check);check()
  })
  const mark=()=>row.log.length
  const failed=(from,n)=>until(()=>row.log.slice(from).filter(e=>e.op==='hello'&&!e.ok).length>=n,n*CYCLE+WAIT,n+' failed bootstraps')
  const heartbeat=from=>until(()=>row.log.slice(from).find(e=>e.op==='daily.status'&&e.ok),WAIT,'successful heartbeat')
  const paint=()=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame)})
  const settle=async()=>{await paint();await p.waitForTimeout(150);await paint()}
  const shot=label=>p.screenshot({path:out+key+'-'+label+'.png'})
  const event=(what,extra={})=>{row.events.push({what,at:Date.now(),...extra})}
  const count=async k=>{await settle();return id(k).count()}
  async function exposed(loc,label){
    await paint()
    const m=await loc.evaluate(exposure)
    assert.ok(m.fits&&m.hit&&m.size,label+' '+JSON.stringify(m))
    return m
  }
  async function tapSafe(loc,label){
    await loc.evaluate(e=>e.scrollIntoView({block:'nearest',inline:'nearest'}))
    await paint()
    const m=await loc.evaluate(exposure)
    if(m.hit)await p.touchscreen.tap(...m.point)
    else{event('keyboard entry',{label});await loc.focus();await p.keyboard.press('Enter')}
  }
  const cdp=await ctx.newCDPSession(p)
  await cdp.send('Accessibility.enable')
  async function axOf(loc){
    await loc.evaluate(e=>{window.__axTarget=e})
    const {result}=await cdp.send('Runtime.evaluate',{expression:'window.__axTarget'})
    const {node}=await cdp.send('DOM.describeNode',{objectId:result.objectId})
    const {nodes}=await cdp.send('Accessibility.getPartialAXTree',{backendNodeId:node.backendNodeId,fetchRelatives:false})
    await p.evaluate(()=>{delete window.__axTarget})
    const n=nodes[0]
    return {role:n.role?.value,name:n.name?.value??'',description:n.description?.value??'',focusable:!!n.properties?.find(q=>q.name==='focusable')?.value?.value}
  }
  const signalBack=()=>id('connection-signal').locator('xpath=ancestor::*[@role="button" or self::button][1]')
  async function toMap(){
    for(let i=0;i<4&&!(await id('tab-Map').isVisible().catch(()=>false));i++){
      const b=p.getByRole('button',{name:tr('Back'),exact:true}).first()
      if(await b.count())await tapSafe(b,'back '+i);else break
      await settle()
    }
    if(!(await id('plotNext').isVisible().catch(()=>false)))await tapSafe(id('tab-Map'),'tab-Map')
    await id('plotNext').waitFor()
  }
  async function open(name,steps){
    await toMap()
    for(const step of steps){
      const loc=step.startsWith('#')?id(step.slice(1)):p.getByRole('button',{name:tr(step.slice(1)),exact:true}).first()
      await loc.waitFor()
      await tapSafe(loc,name+' '+step)
      await settle()
    }
  }
  // Full check of the passive signal on the current screen.
  async function checkSignal(name){
    const s={}
    s.notice=await count('network-notice')
    s.signal=await count('connection-signal')
    assert.equal(s.notice,0,name+' has no floating notice')
    assert.equal(s.signal,1,name+' shows one connection signal')
    const f=s.facts=await id('connection-signal').evaluate(signalFacts)
    assert.ok(f.visible&&f.inside,name+' signal inside the Back rim '+JSON.stringify(f))
    assert.ok(f.passiveTree&&f.pointer==='none'&&f.centreActivatesBack,name+' signal is passive '+JSON.stringify(f))
    assert.deepEqual(f.covers,[],name+' signal covers no other control')
    s.back=await exposed(signalBack(),name+' Back')
    const a=s.ax=await axOf(signalBack())
    assert.equal(a.name,tr('Back'),name+' Back keeps its name')
    assert.ok(a.focusable,name+' Back stays focusable')
    assert.ok(a.description.includes(tr('Connection interrupted')),name+' Back describes the status '+JSON.stringify(a))
    // The rest of the visible header: tabs and the Saved toggle stay exposed.
    s.header=[]
    for(const k of ['tab-Map','tab-Play','tab-Crew','tab-Hero','shop-saved'])if(await id(k).isVisible().catch(()=>false)){await exposed(id(k),name+' '+k);s.header.push(k)}
    return s
  }
  try{
    // 1. Connected start: opening round, then the map with no notice and no signal.
    await p.goto(base+'?locale='+v.locale+(v.large?'&large=1':''))
    await id('size-plus').tap();await id('drop').tap()
    await id('plotNext').waitFor()
    await heartbeat(0)
    assert.equal(await count('network-notice'),0,'no notice while connected')
    await tapSafe(id('tab-Hero'),'hero');await settle()
    assert.equal(await count('connection-signal'),0,'no signal while connected')
    await toMap()
    // 2. First outage on the Map: the next automatic bootstrap announces it inline.
    link='down';const down1=Date.now();event('outage 1')
    await id('network-notice').waitFor({timeout:WAIT})
    row.announce1=Date.now()-down1
    assert.ok(row.announce1<=CYCLE+SLACK,'announced within one cycle ('+row.announce1+' ms)')
    await exposed(id('network-notice'),'map notice')
    await exposed(id('tab-Map'),'map tab');await exposed(id('plotNext'),'map action')
    assert.equal(await id('network-notice').getAttribute('aria-label'),tr('Connection interrupted')+' · '+tr('Dismiss'))
    await shot('map-outage')
    if(!before){
      // Edge: leave the Map without dismissing. Hero carries the signal, the Map keeps the notice.
      // Each screen is shot before it is left.
      for(const [name,steps] of secondary.filter(([n])=>['hero','plus','rooms'].includes(n))){
        await open(name+'-undismissed',steps)
        row.screens[name+'-undismissed']=await checkSignal(name+' before dismissal')
        await shot(name+'-undismissed')
      }
      await toMap()
      assert.equal(await count('network-notice'),1,'undismissed notice still on the Map')
    }
    // 3. Dismiss by touch. The same outage must stay dismissed across two more bootstraps.
    await tapSafe(id('network-notice'),'dismiss')
    await id('network-notice').waitFor({state:'detached'})
    const d1=Date.now(),m2=mark()
    if(before){
      await id('network-notice').waitFor({timeout:WAIT})
      row.reappearAfterDismiss=Date.now()-d1
      await tapSafe(id('network-notice'),'dismiss again')
      await id('network-notice').waitFor({state:'detached'})
      const d2=Date.now()
      await id('network-notice').waitFor({timeout:WAIT})
      row.reappearAfterSecondDismiss=Date.now()-d2
    }else{
      await failed(m2,2)
      assert.equal(await count('network-notice'),0,'same outage stays dismissed on the Map after two failed bootstraps')
      row.heldDismissedMs=Date.now()-d1
      // Play: dismissed outage leaves no inline notice; the quiet rim sits on Play's Back.
      await tapSafe(id('tab-Play'),'play');await id('launch').waitFor()
      row.screens['play-quiet']=await checkSignal('play after dismissal')
      await shot('play-quiet')
    }
    // 4. Secondary screens during the same outage.
    for(const [name,steps] of secondary){
      await open(name,steps)
      if(before){
        row.screens[name]={notice:await count('network-notice'),signal:await count('connection-signal')}
        await shot(name)
        assert.equal(row.screens[name].signal,0)
      }else{
        row.screens[name]=await checkSignal(name)
        // The heading beside Back stays readable (not under the signal or anything else).
        const t=row.screens[name].title=await signalBack().evaluate(b=>{const e=b.nextElementSibling,r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2
          return {text:e.innerText,rect:[r.x,r.y,r.width,r.height].map(Math.round),hit:e.contains(document.elementFromPoint(x,y))}})
        if(t.text)assert.ok(t.hit,name+' heading exposed '+JSON.stringify(t))
        if(name==='shop-saved')assert.ok(['Saved','Sačuvano','Spremljeno','Сачувано'].includes(t.text),'Saved section open '+JSON.stringify(t))
        await shot(name)
        // Back still works while it carries the signal.
        await tapSafe(signalBack(),name+' back');await settle()
        assert.equal(await count('network-notice'),0,name+' leaving adds no notice')
      }
    }
    if(!before){
      // 5. Recovery while on Hero: the first successful heartbeat clears the signal.
      await open('hero',['#tab-Hero'])
      link='up';const up=Date.now(),m3=mark();event('recovery 1')
      await heartbeat(m3)
      await id('connection-signal').waitFor({state:'detached',timeout:3000})
      row.recovered1=Date.now()-up
      assert.equal(await count('network-notice'),0,'no notice after recovery')
      // 6. Outage that starts on a secondary screen: signal only there, announced afresh on Play.
      link='down';const down2=Date.now();event('outage 2 on hero')
      await id('connection-signal').waitFor({timeout:WAIT})
      row.signal2=Date.now()-down2
      assert.ok(row.signal2<=CYCLE+SLACK,'signal within one cycle ('+row.signal2+' ms)')
      assert.equal(await count('network-notice'),0,'no floating notice on Hero for outage 2')
      await toMap();await tapSafe(id('tab-Play'),'play');await id('launch').waitFor()
      await id('network-notice').waitFor({timeout:2000})
      assert.equal(await count('connection-signal'),0,'Play shows the notice, not the rim, before dismissal')
      await exposed(id('network-notice'),'play notice');await exposed(id('launch'),'play launch')
      await shot('play-outage-2')
      // Repeated dismissal, by keyboard this time.
      await id('network-notice').focus();await p.keyboard.press('Enter')
      await id('network-notice').waitFor({state:'detached'})
      const m5=mark()
      await failed(m5,1)
      assert.equal(await count('network-notice'),0,'outage 2 stays dismissed on Play')
      assert.equal(await count('connection-signal'),1,'quiet rim on Play for outage 2')
      await toMap()
      assert.equal(await count('network-notice'),0,'outage 2 stays dismissed on the Map')
      // 7. Recovery while the Map notice is still up: a new outage, then the link returns undismissed.
      link='up';const m6=mark();event('recovery 2');await heartbeat(m6)
      await settle()
      link='down';const down3=Date.now();event('outage 3')
      await id('network-notice').waitFor({timeout:WAIT})
      row.announce3=Date.now()-down3
      link='up';const up3=Date.now(),m7=mark();event('recovery 3 undismissed')
      await heartbeat(m7)
      await id('network-notice').waitFor({state:'detached',timeout:3000})
      row.clearedUndismissed=Date.now()-up3
      await tapSafe(id('tab-Hero'),'hero');await settle()
      assert.equal(await count('connection-signal'),0,'no rim after recovery 3')
      await toMap()
    }
    // 8. A remote launch while offline (round.start is reset by the route, never served).
    await toMap();await tapSafe(id('tab-Play'),'play');await id('launch').waitFor()
    link='down';event('offline launch')
    await tapSafe(id('launch'),'launch')
    await id('network-notice').waitFor({timeout:5000}).catch(()=>{})
    row.offlineLaunch=await id('network-notice').count()?{label:await id('network-notice').getAttribute('aria-label'),
      geometry:await id('network-notice').evaluate(exposure),covers:await id('network-notice').evaluate(n=>{const r=n.getBoundingClientRect()
        return [...document.querySelectorAll('[role=button]')].filter(o=>o!==n&&!o.contains(n)&&!n.contains(o)).filter(o=>{const q=o.getBoundingClientRect();return q.width>0&&q.left<r.right&&q.right>r.left&&q.top<r.bottom&&q.bottom>r.top}).map(o=>o.dataset.testid||o.getAttribute('aria-label'))}),
      signal:await id('connection-signal').count()}:null
    await shot('offline-launch')
    if(!before){
      // A failed remote launch reads as the same localized interruption, inline on Play, over nothing.
      assert.ok(row.offlineLaunch,'offline launch is announced')
      assert.equal(row.offlineLaunch.label,tr('Connection interrupted')+' · '+tr('Dismiss'),'offline launch uses the localized interruption')
      assert.deepEqual(row.offlineLaunch.covers,[],'offline launch notice covers no control')
      assert.ok(row.offlineLaunch.geometry.fits&&row.offlineLaunch.geometry.hit&&row.offlineLaunch.geometry.size,'offline launch notice exposed')
      for(const k of ['launch','tab-Map','tab-Play'])await exposed(id(k),'offline launch '+k)
    }
    if(row.offlineLaunch){await id('network-notice').focus();await p.keyboard.press('Enter');await id('network-notice').waitFor({state:'detached'})}
    // 9. Games still defer the status: in a local practice page nothing announces through a failed bootstrap.
    // (8661 starts a local round straight from the offline launch; that round is the game checked here.)
    row.launchEnteredGame=!(await id('arcade').count())
    if(before&&row.launchEnteredGame)row.practice='offline launch round'
    else{
      let practice
      for(const k of ['precision-entry','discovery-start','staff-practice'])if(await id(k).isVisible().catch(()=>false)){practice=k;break}
      assert.ok(practice,'a local practice entry on Play')
      row.practice=practice
      await tapSafe(id(practice),'practice')
      await id('arcade').waitFor({state:'detached'})
    }
    const m8=mark()
    await failed(m8,1)
    row.inGame={notice:await count('network-notice'),signal:await count('connection-signal')}
    assert.deepEqual(row.inGame,{notice:0,signal:0},'games defer the status')
    await shot('game')
    assert.deepEqual(row.errors,[],'no page errors')
    row.pass=true
    const brief=Object.fromEntries(Object.entries(row.screens).map(([k,s])=>[k,s.facts?{sig:s.facts.rect,back:s.facts.backRect,desc:!!s.ax?.description}:{notice:s.notice,signal:s.signal}]))
    console.log('PASS',key,JSON.stringify({announce1:row.announce1,held:row.heldDismissedMs,reappear:row.reappearAfterDismiss,reappear2:row.reappearAfterSecondDismiss,
      recovered1:row.recovered1,signal2:row.signal2,announce3:row.announce3,clearedUndismissed:row.clearedUndismissed,refused:row.refused}))
    console.log(' screens',JSON.stringify(brief))
  }catch(e){
    row.failure=e.message.split('\n')[0]
    console.log('FAIL',key,row.failure)
    await shot('failure').catch(()=>{})
  }finally{
    await writeFile(out+key+'.json',JSON.stringify(row,null,1))
    await ctx.close();await browser.close()
  }
  return row
}
const rows=[]
for(const k of keys)rows.push(await run(k))
process.exitCode=rows.every(r=>r.pass)?0:1
