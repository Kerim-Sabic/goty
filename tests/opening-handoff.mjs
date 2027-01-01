// A real guest, including the gesture which straddles the last image response.
// The observation code never focuses anything, unlocks audio or writes a save.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'

const [port,mode,...only]=process.argv.slice(2)
assert(/^[1-9]\d{0,4}$/.test(port)&&+port<=65535,'Numeric loopback port required')
assert(['--before','--strict'].includes(mode),'Choose --before or --strict')
const root='http://127.0.0.1:'+port+'/'
const dir='.cache/quality/nabke/opening-handoff/'+port+'-'+Date.now()
const cases=['fast','slow','missing','stall','boot','boot-key','retry','retry-key','touch','second','hold','pending','arrow','enter','tab','webkit-ball','webkit-touch','webkit-missing']
assert(only.every(k=>cases.includes(k)))
// Use a previous guest's measured Lock centre before React has any geometry.
if(only.includes('boot')&&!only.includes('fast'))only.unshift('fast')
const strict=mode==='--strict'
const rows=[]
await mkdir(dir,{recursive:true})
console.log(dir)

// Send readiness out of the page. Evaluating scripts, even a locator read,
// before a first gesture can confer transient activation under automation.
function observe(){
  const by=k=>document.querySelector('[data-testid="'+k+'"]')
  const splash=()=>document.getElementById('first-light')
  const ms=()=>Math.round(performance.now())
  const events=[],frames=[],signals=new Set()
  const log=(what,data={})=>events.push({what,at:ms(),...data})
  const signal=(name,data={})=>{
    if(signals.has(name))return
    signals.add(name)
    console.debug('handoff '+JSON.stringify({name,at:ms(),...data}))
  }
  const guess=()=>by('ruler')?.getAttribute('aria-valuenow')
  const point=k=>{
    const b=by(k)?.getBoundingClientRect()
    if(b?.width)return [Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)]
  }
  for(const type of ['pointerdown','pointerup','click','keydown','keyup']){
    addEventListener(type,e=>{
      if(e.isTrusted)log(type,{target:e.target.closest?.('[data-testid]')?.dataset.testid??(splash()?.contains(e.target)?'title':'page'),
        key:e.key,repeat:e.repeat,title:!!splash(),active:navigator.userActivation?.isActive,value:guess()})
    },true)
  }

  // Observe only Gate and any routing the game itself establishes.
  const play=HTMLMediaElement.prototype.play
  const players=new Map()
  const active=()=>[...players.keys()].filter(el=>!el.paused&&!el.error&&el.src)
  HTMLMediaElement.prototype.play=function(...args){
    if(!this.src.includes('/music/gate.'))return play.apply(this,args)
    if(!players.has(this)){
      players.set(this,{})
      for(const name of ['playing','pause','emptied','ended'])this.addEventListener(name,()=>log(name))
    }
    log('play',{active:navigator.userActivation?.isActive})
    const r=play.apply(this,args)
    r.then(()=>log('accepted'),e=>log(e.name))
    return r
  }
  const bind=window.AudioContext?.prototype.createMediaElementSource
  if(bind)AudioContext.prototype.createMediaElementSource=function(el){
    const source=bind.call(this,el),p=players.get(el)
    if(p){
      log('bound')
      const connect=source.connect
      source.connect=function(dest,...a){
        const result=connect.call(this,dest,...a)
        if(dest instanceof GainNode){
          p.gain=dest.gain
          const meter=this.context.createAnalyser()
          p.block=new Float32Array(meter.fftSize)
          dest.connect(meter)
          p.meter=meter
        }
        return result
      }
    }
    return source
  }
  let peak=0,firstSignal,level=0,advancing=false
  function audio(){
    for(const [el,p] of players){
      if(el.paused||!el.src)continue
      const gain=p.gain?.value??el.volume
      level=Math.max(level,gain)
      if(gain>0&&el.currentTime>0)advancing=true
      if(p.meter&&firstSignal==null){
        p.meter.getFloatTimeDomainData(p.block)
        for(const v of p.block)peak=Math.max(peak,Math.abs(v))
        if(peak>0)firstSignal=ms()
      }
    }
  }
  let mounted=false,lastState,firstFrame
  // A cached reload can pass through the splash between two frames.
  const watch=new MutationObserver(()=>{
    if(splash()){mounted=true;log('splash');watch.disconnect()}
  })
  watch.observe(document,{childList:true,subtree:true})
  const painted=el=>!!el?.getBoundingClientRect().width&&
    (el.checkVisibility?.({checkOpacity:true,checkVisibilityCSS:true})??true)
  const loaded=el=>!!(el?.complete&&el.naturalWidth>0&&el.getBoundingClientRect().width)
  function sample(){
    requestAnimationFrame(sample)
    const title=splash(),drop=by('drop')
    if(!mounted)return
    audio()
    const cover=painted(title?.querySelector('h1')),face=title?.querySelector('img')
    const icon=cover&&loaded(face)&&painted(face)
    const inert=!!document.querySelector('#root')?.inert
    const right=by('scale-target')?.querySelector('img'),left=by('scale-reference')?.querySelector('img')
    const cat=loaded(right),ball=loaded(left)
    // ScaleView enters at zero opacity. Time that separately from missing data.
    const visible=cat&&ball&&painted(right)&&painted(left)
    const enabled=!!drop&&drop.getAttribute('aria-disabled')!=='true'
    const error=!!by('scale-art-problem'),map=!!by('map'),reveal=!!by('scale-stamp')
    const state={cover,icon,inert,cat,ball,visible,lock:!drop?'none':enabled?'on':'off',error,map,reveal,value:guess()}
    const key=JSON.stringify(state)
    if(lastState!==key){frames.push({at:ms(),...state});lastState=key}
    if(icon)signal('title')
    const retry=title?.querySelector('#witlands-recovery button')
    if(painted(retry)&&!signals.has('retry')){
      const b=retry.getBoundingClientRect()
      signal('retry',{point:[Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)]})
    }
    if(!cover)signal('uncovered')
    if(drop&&point('size-plus')&&point('drop')){
      firstFrame??=ms()
      signal('mount')
      if(!enabled&&ms()-firstFrame>=350&&(cat||ball)){
        signal('held',{...state,plus:point('size-plus'),drop:point('drop')})
      }
    }
    if(!cover&&visible&&enabled&&!inert)signal('ready',{...state,plus:point('size-plus'),drop:point('drop')})
    if(error&&!cover)signal('error',{retry:point('scale-art-retry')})
    if(map&&!cover&&by('plot-7'))signal('home')
  }
  requestAnimationFrame(sample)
  window.handoffRead=()=>{
    const saved=JSON.parse(localStorage.getItem('witlands.journey.2'))?.save
    return {at:ms(),value:guess(),title:!!splash(),focus:document.activeElement?.dataset.testid,retryFocus:!!document.activeElement?.matches('#witlands-recovery button'),
      stamp:!!by('scale-stamp'),map:!!by('map'),started:saved?.started,rounds:saved?.rounds??0,xp:saved?.xp??0,
      gate:{players:players.size,active:active().length,level,advancing,firstSignal},events,frames,
      hints:[...document.querySelectorAll('link[rel=preload]')].map(e=>e.href.split('/').at(-1).split('.')[0])
        .filter(s=>/^key-(soft|primary)-/.test(s)),
      assets:performance.getEntriesByType('resource').filter(e=>/\/(pip\.png|scale\/(ball|cat)\.|music\/gate\.|contact\/key-(soft|primary)-\d+\.)/.test(e.name))
         .map(e=>({via:e.initiatorType,name:e.name.split('/').at(-1).split('.')[0],at:Math.round(e.startTime),
           bytes:e.transferSize,size:e.encodedBodySize,status:e.responseStatus,end:Math.round(e.responseEnd)}))}
  }
}

async function run(browser,name,policy){
  const apple=name.startsWith('webkit-'),kind=name.replace('webkit-','')
  const failed=kind==='missing',boot=kind==='boot'||kind==='boot-key',stall=kind==='stall'
  const retry=kind==='retry'||kind==='retry-key'
  const target=boot||retry?'bundle':(kind==='ball'||(apple&&failed))?'ball':'cat'
  const covered=!failed&&!retry&&kind!=='fast'
  const row={name,policy,signals:{},fetches:[],errors:[],regressions:[]}
  const script=Promise.withResolvers()
  rows.push(row)
  const ctx=await browser.newContext({viewport:apple?{width:320,height:568}:{width:390,height:844},
    hasTouch:true,isMobile:true,serviceWorkers:'block',locale:apple?'sr':'en-US'})
  await ctx.routeWebSocket('**/*',s=>{row.errors.push('socket');s.close()})
  const p=await ctx.newPage()
  const cdp=apple?null:await ctx.newCDPSession(p)
  p.setDefaultTimeout(9000)
  p.on('pageerror',e=>row.errors.push(e.name+' '+e.message.split('\n')[0].slice(0,90)))
  await p.addInitScript(observe)
  const latch=Promise.withResolvers()
  let fault=kind!=='fast',attempt=0,signals=row.signals
  const release=()=>{fault=false;latch.resolve()}
  const asset=url=>url.match(/\/(?:scale\/(ball|cat)|music\/(gate)|(pip)|contact\/(key-(?:soft|primary)-\d+))\./)?.slice(1).find(Boolean)
  const requests=new Map()
  async function policyFor(req,requestId){
    const url=req.url
    if(url.startsWith(root)&&req.method==='POST'&&url===root+'_play'){
      const action=JSON.parse(req.postData||'{}').op
      if(['hello','sync','look.set','daily.status'].includes(action))return 'pass'
    }
    if(req.method!=='GET'||!url.startsWith(root)&&!url.startsWith('blob:'+root)){
      row.errors.push('blocked unexpected request')
      return 'block'
    }
    const file=(boot||retry)&&url.includes('/_expo/static/js/web/')?'bundle':asset(url)
    if(!file)return 'pass'
    const entry={file,attempt}
    row.fetches.push(entry)
    if(requestId)requests.set(requestId,entry)
    if(fault&&file===target){
      if(failed||retry){entry.failed=true;return 'missing'}
      entry.held=true
      if(boot)script.resolve()
      await latch.promise
    }
    return 'pass'
  }
  if(cdp){
    // Playwright route() disables the HTTP cache. Inspect actual wire transfers
    // including revalidation and memory hits separately on Chromium.
    cdp.on('Network.responseReceived',({requestId,response:r})=>{
      const item=requests.get(requestId)
      if(item){item.status=r.status;item.cache=r.fromDiskCache}
    })
    cdp.on('Network.loadingFinished',({requestId,encodedDataLength})=>{
      const item=requests.get(requestId)
      if(item)item.bytes=encodedDataLength
    })
    cdp.on('Fetch.requestPaused',async({requestId,request,networkId})=>{
      try{
        const action=await policyFor(request,networkId)
        if(action==='block')await cdp.send('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'})
        else if(action==='missing')await cdp.send('Fetch.fulfillRequest',{requestId,responseCode:503,body:''})
        else await cdp.send('Fetch.continueRequest',{requestId})
      }catch(e){if(!p.isClosed())row.errors.push(e.name)}
    })
    await cdp.send('Network.enable')
    await cdp.send('Fetch.enable')
  }else await ctx.route('**/*',async r=>{
    const req=r.request()
    const action=await policyFor({url:req.url(),method:req.method(),postData:req.postData()})
    if(action==='block')return r.abort()
    if(action==='missing')return r.fulfill({status:503,body:''})
    return r.continue()
  })

  p.on('console',msg=>{
    if(msg.text().startsWith('handoff ')){
      const info=JSON.parse(msg.text().slice(8))
      signals[info.name]=info
    }
  })
  const until=async k=>{
    if(!signals[k])await p.waitForEvent('console',{predicate:()=>!!signals[k],timeout:11000})
    return signals[k]
  }
  const delay=ms=>p.waitForTimeout(ms)
  const read=()=>p.evaluate(()=>window.handoffRead())
  const warn=(ok,why)=>{if(!ok)row.regressions.push(why)}
  const tap=pt=>p.touchscreen.tap(...pt)
  const touch=(type,pt)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pt?[{x:pt[0],y:pt[1],id:1}]:[]})
  const picture=async label=>{
    if(!cdp)return
    const {data}=await cdp.send('Page.captureScreenshot',{format:'png'})
    await writeFile(dir+'/'+name+'-'+label+'.png',Buffer.from(data,'base64'))
  }
  try{
    await p.goto(root,{waitUntil:'commit'})
    if(retry){
      const button=await until('retry')
      assert(row.fetches.some(x=>x.file==='bundle'&&x.failed)&&!signals.mount)
      if(kind==='retry-key')await p.keyboard.press('Tab')
      else await tap([120,68]) // a previous title press must not eat Retry
      const interrupted=row.interrupted=await read()
      assert(interrupted.title&&!interrupted.gate.players&&!interrupted.rounds&&!interrupted.xp)
      release()
      attempt=1
      row.interruptedSignals=signals
      row.signals=signals={}
      if(kind==='retry-key'){
        assert(interrupted.retryFocus,'Tab missed script retry')
        await p.keyboard.press('Enter')
      }else await tap(button.point)
    }else if(boot){
      await until('title')
      await Promise.race([script.promise,delay(11000)])
      assert(!signals.mount&&row.fetches.some(x=>x.file==='bundle'&&x.held),'bundle was not held')
      if(kind==='boot'){
        const calibrated=rows.find(r=>r.name==='fast').signals.ready.drop
        await touch('touchStart',calibrated)
        release()
        const ready=await until('ready')
        assert.deepEqual(ready.drop,calibrated)
        await touch('touchEnd')
      }else{
        await p.keyboard.down('ArrowRight')
        release()
        await until('ready')
        await p.keyboard.down('ArrowRight')
        await p.keyboard.up('ArrowRight')
      }
    }else if(failed||stall){
      if(stall){
        const hold=await until('held')
        warn(hold.cover&&hold.icon&&hold.inert,'stalled pair exposed')
      }
      const issue=await until('error')
      assert(row.fetches.some(x=>stall?x.held:x.failed)&&issue.retry,'missing-art case did not run')
      assert(!signals.ready,'ready before recovery')
      release()
      attempt=1
      await tap(issue.retry)
    }else if(covered){
      const hold=await until('held')
      assert(row.fetches.some(x=>x.held),'did not intercept final image')
      assert(hold[target]===false&&hold.lock==='off','bad held setup')
      warn(hold.cover&&hold.icon&&hold.inert,'incomplete pair exposed')
      if(kind==='slow'||kind==='ball'){
        await delay(950)
        if(kind==='slow')await picture('held')
        release()
      }else if(kind==='hold'||kind==='second'){
        await touch('touchStart',kind==='hold'?hold.drop:hold.plus)
        release()
        const ready=await until('ready')
        if(kind==='hold')await delay(1000)
        await touch('touchEnd')
        if(kind==='second')await tap(ready.plus)
      }else if(kind==='pending'){
        await tap([120,68])
        await until('uncovered')
        await p.keyboard.press('Enter')
        await tap(hold.drop)
        await delay(390)
        const pending=row.pending=await read()
        const last=pending.frames.at(-1)
        assert(!last.cat&&!last.cover&&last.lock==='off'&&!pending.title,'missing-image Lock was actionable')
        assert(pending.events.some(e=>e.key==='Enter')&&pending.events.some(e=>e.what==='pointerdown'&&e.target==='drop'))
        warn(!pending.rounds&&!pending.xp&&!pending.stamp&&!pending.map,'scored while pending')
        release()
      }else if(kind==='touch'){
        await tap(hold.plus)
        await delay(370)
        release()
      }else{
        const key={arrow:'ArrowRight',enter:'Enter',tab:'Tab'}[kind]
        await p.keyboard.down(key)
        release()
        await until('ready')
        if(kind!=='tab')await p.keyboard.down(key) // same physical press, auto-repeat
        await p.keyboard.up(key)
      }
    }
    const ready=await until('ready')
    if(kind==='slow')await picture('pair')
    if(retry||['fast','slow','ball'].includes(kind)){
      // Trusted neutral contact. A fresh, intentional nudge should retire Gate.
      await tap([120,68])
    }
    await delay(430)
    const first=row.first=await read()
    const count=k=>first.events.filter(e=>e.what===k).length
    const controls=first.frames.filter(f=>f.lock!=='none')
    const initial=controls.find(f=>f.value!=null)?.value
    assert(initial!=null&&controls.length&&ready,'no opening comparison')
    assert(!first.title&&first.events.some(e=>e.what==='pointerdown'||e.what==='keydown'))
    const firstPress=first.events.find(e=>e.what==='pointerdown'||e.what==='keydown')
    const incomplete=controls.filter(f=>!f.cover&&(!f.cat||!f.ball))
    const beforeAction=incomplete.filter(f=>f.at<firstPress.at)
    const fade=controls.find(f=>!f.cover&&f.cat&&f.ball&&!f.visible&&f.at<ready.at)
    row.fade=fade?ready.at-fade.at:0
    row.exposed=beforeAction.length?Math.max(0,Math.min(firstPress.at,ready.at,signals.error?.at??Infinity)-beforeAction[0].at):0
    warn(!beforeAction.length,'uncovered before pair')
    warn(!fade,'invisible entrance after load')
    warn(!controls.some(f=>f.lock==='on'&&(!f.cat||!f.ball)),'enabled before load')
    warn(!first.frames.some(f=>!f.cover&&!f.map&&!f.error&&!f.reveal&&f.lock==='none'&&f.at<ready.at),'blank handoff')
    warn(!first.stamp&&!first.map&&!first.rounds&&!first.xp,'unsolicited result')
    warn(+first.value===+initial+(kind==='second'?1:0),'unexpected adjustment')
    if(covered&&!stall&&!['slow','ball'].includes(kind))warn(firstPress.title,'dismiss missed title')
    if(kind==='tab')warn(!!first.focus,'Tab lost focus')
    if(kind==='arrow'||kind==='enter'||kind==='boot-key')assert(first.events.some(e=>e.what==='keydown'&&e.repeat))
    if(boot){
      assert(firstPress.at<signals.mount.at,'first contact came after mount')
      if(kind==='boot-key')assert(first.events.some(e=>e.repeat&&e.at>=ready.at),'repeat missed ready')
    }
    if(kind==='boot'||kind==='hold'||kind==='second'){
      const up=first.events.find(e=>e.what==='pointerup')
      assert(firstPress.at<=ready.at&&up.at>=ready.at,'touch did not straddle readiness')
      if(kind==='hold')assert(up.at-firstPress.at>=1000)
      else if(kind==='second')assert.equal(count('pointerdown'),2)
    }
    if(policy==='strict'){
      assert(count('NotAllowedError')&&first.events.find(e=>e.what==='NotAllowedError').at<=firstPress.at,'autoplay not denied before gesture')
      if(kind!=='second'){
        warn(count('playing')===1&&first.gate.advancing&&first.gate.active===1,'first gesture missed Gate')
        if(count('bound'))warn(first.gate.firstSignal!=null,'silent Gate gain')
      }
    }
    warn(first.gate.players===1&&count('playing')<=1&&count('bound')<=1,'duplicate Gate')
    if(!apple){
      const transfers=row.fetches.filter(e=>(!retry||e.attempt===1)&&!e.failed&&!e.cache&&e.bytes>0&&(e.status===200||e.status===206))
      const files=new Set(['cat','ball','pip','gate',...first.hints,...transfers.map(e=>e.file)])
      for(const file of files){
        const n=transfers.filter(e=>e.file===file).length
        if(n>1)row.regressions.push('duplicate transfer '+file)
        if(!n&&kind==='fast')row.regressions.push('no cold transfer '+file)
      }
      if(kind==='fast')warn(first.hints.length===new Set(first.hints).size,'repeated contact preload')
    }
    if(first.stamp||first.map){
      await until('home')
      row.unwanted=await read()
      return
    }
    if(kind!=='second'){
      if(kind==='arrow'||kind==='enter'||kind==='tab'||kind==='boot-key')await p.keyboard.press('ArrowRight')
      else await tap(ready.plus)
    }
    await delay(320)
    const adjusted=await read()
    row.adjusted={at:adjusted.at,value:adjusted.value,gate:adjusted.gate}
    warn(+adjusted.value===+initial+1,'wrong single-step value')
    warn(!adjusted.gate.active,'Gate still running after nudge')
    assert.equal(adjusted.rounds,0)
    if(kind==='enter'||kind==='arrow')await p.keyboard.press('Enter')
    else await tap(ready.drop)
    await until('home')
    const home=row.home=await read()
    assert.equal(home.rounds,1)
    assert(home.xp>0&&!home.title&&home.map)
    warn(!home.gate.active&&home.gate.players===1,'Gate on map')
    warn(home.events.filter(e=>e.what==='playing').length<=1,'Gate replayed')
    assert(home.frames.some(f=>f.reveal),'no reveal before map')
    if(kind==='fast'){
      attempt=2
      row.returnSignals=signals={}
      await p.reload({waitUntil:'commit'})
      await until('home')
      const back=row.return=await read()
      assert.equal(back.rounds,home.rounds)
      assert.equal(back.xp,home.xp)
      assert(!back.title&&back.map&&!back.gate.players&&!signals.mount,'intro replay on return')
    }
  }catch(e){row.errors.push(e.message.split('\n')[0].slice(0,160))}
  finally{
    release()
    await ctx.close()
    console.log(name,'gap',row.exposed,'ms',row.regressions,row.errors)
    await writeFile(dir+'/'+name+'.json',JSON.stringify(row,null,2))
  }
}

for(const [engine,policy,labels] of [[chromium,'default',['fast','slow','missing','stall','boot','boot-key','retry','retry-key']],
  [chromium,'strict',['touch','second','hold','pending','arrow','enter','tab']],
  [webkit,'default',['webkit-ball','webkit-touch','webkit-missing']]]){
  const names=labels.filter(k=>!only.length||only.includes(k))
  if(!names.length)continue
  const browser=await engine.launch(policy==='strict'?{args:['--autoplay-policy=user-gesture-required']}:{})
  try{for(const name of names)await run(browser,name,policy)}finally{await browser.close()}
}
const summary=rows.map(r=>({name:r.name,exposed:r.exposed,fade:r.fade,first:r.first?.value,rounds:r.home?.rounds??r.unwanted?.rounds,
  cue:r.first?.gate,errors:r.errors,regressions:r.regressions}))
await writeFile(dir+'/summary.json',JSON.stringify(summary,null,2))
assert.equal(rows.length,only.length||cases.length)
assert(rows.every(r=>!r.errors.length),'incomplete checks')
if(strict)assert(rows.every(r=>!r.regressions.length),'handoff regressions')
console.log('Completed',rows.length,mode)
