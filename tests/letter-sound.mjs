// Real local Endless guests. Keep the rendered audio graph intact and tap its output.
// A fresh guest Endless round is a five-prompt Oddsea dive (dive-2): one answer per prompt, no Encore,
// no second answer and one Guess mine handover. Every accepted answer starts the dive wake
// ('dive-wake', files plunge-N), the crowd bus, and then the layers of its find from findCue() in
// src/answerCue.ts, the stamp bus. The find is read on the question's own board: oddity(score,picks).
// Prompts 1-4 take Common or Uncommon answers (a bubble, or a knock and a splash after 800 ms: never a
// ping or a bloom). The measured final prompt takes an Epic answer: water-float at 300 ms, the sonar
// ('dive-sonar', file ping) at 620 ms and the bloom (great-hit) at 1060 ms after the reveal.
// Next unlocks at 260 ms. quick leaves before the ping and the bloom can begin, overlap leaves while
// wake and ping sound and before the bloom, normal leaves during the bloom, and pending leaves while
// the ping is still loading. Every layer that had begun must be stopped and no later one may begin.
// Dive Results use the quiet RoundScore: no 'score-lands', unless a new
// collection replaces the dive podium with the ordinary one. The test never taps the sub (odd-sonar)
// or the hint, either of which would ping, and fails if any such pointer event is seen.
// Minimum run for this dive: serve an export with `node tools/host.mjs dist <port>` (plain root, with its
// local marker), then `node --no-warnings tests/letter-sound.mjs <port> --strict overlap` (or normal, quick, pending).
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {dealDiscovery,discoveryBank,discovery} from '../packages/game-core/rare.ts'
import {sessionPanel,sessionOffer,sessionResult} from '../packages/game-core/answerSession.ts'
import {PROMPT_MS} from '../packages/game-core/nobody.ts'
import {startFriend} from '../packages/game-core/nobodyFriend.ts'
import {oddity} from '../packages/game-core/oddity.ts'
import {findCue} from '../src/answerCue.ts'
import {probe} from './playback-probe.mjs'

const [port,mode,filter,...extra]=process.argv.slice(2)
const cases=['normal','quick','overlap','podium','pending','pending-podium','cold-catch','cold-slip','cancel','off']
assert(/^[1-9]\d{0,4}$/.test(port)&&+port<=65535,'Expected a numeric loopback port')
assert(['--before','--strict'].includes(mode)&&!extra.length&&(!filter||cases.includes(filter)),'Use --before or --strict and an optional case name')
const base='http://127.0.0.1:'+port+'/',block=512
const root='.cache/quality/nabke/letter-sound/'+port+mode.slice(1)+'-'+Date.now()
const clean=s=>s.replace(/[\s\u00ad]/gu,'')
const DIVE='dive-2',EDITION='discovery-1'
// A prompt's answers and estimates do not depend on the seed: a one-prompt sample reads them.
const sample=id=>({version:EDITION,seed:1,difficulty:'easy',locale:'en',mode:'endless',ids:[id],variant:DIVE})
const prompts=new Map(discoveryBank.map(c=>[clean(sessionPanel(sample(c.id),0).question),c.id]))
/** Listed names accepted outright, with their single-answer score and the find on this question's board. */
const accepted=id=>{
  const r=sample(id),{picks}=sessionPanel(r,0)
  return picks.filter(x=>sessionOffer(r,0,x.name).kind==='accept'&&sessionResult(r,0,x.name)?.pick?.qid===x.qid)
    .map(x=>({name:x.name,score:100-x.hands,find:oddity(100-x.hands,picks)?.id??'unranked'}))
}
const coldCase=name=>name==='cold-catch'||name==='cold-slip'
const family=name=>name.replace(/-\d+$/,'')
// The measured reveal. Bank names map to file families: the wake is plunge-N, the sonar is ping.
const MEASURED='epic',QUIET=['common','uncommon','unranked']
const file=name=>({'dive-wake':'plunge','dive-sonar':'ping'})[name]??name
const layers=findCue(MEASURED).slice(1).map(([at,name])=>({at,file:file(name)}))
const sonarAt=layers.find(x=>x.file==='ping').at,before=Math.max(...layers.filter(x=>x.at<sonarAt).map(x=>x.at))
assert.deepEqual(layers.map(x=>x.file),['water-float','ping','great-hit'],'the measured find changed: review the cases')
assert(QUIET.every(find=>findCue(find).every(([,name])=>!['dive-sonar','great-hit','cloud-clears'].includes(name))))
const results=[]

function monitor(block){
  const routes=new WeakMap(),starts=new WeakMap(),buffers=new WeakMap()
  const events=[],chunks=[],issues=[]
  let ac,buses,origin,view=''
  const note=(kind,data={})=>events.push({kind,at:ac?.currentTime,ms:performance.now(),...data})
  window.trace=()=>({events,issues,origin,rate:ac?.sampleRate,blocks:chunks.length})
  window.pcm=(i,n)=>chunks.slice(i,n).map(x=>btoa(String.fromCharCode(...new Uint8Array(x.buffer))))
  let trial='opening',serial=0
  window.mark=k=>{trial=k;note('trial',{trial})}
  // Observe both the initial request and completion of the real decoder.
  const fetch0=window.fetch,read=Response.prototype.arrayBuffer,decode=AudioContext.prototype.decodeAudioData
  const clip=url=>url?.split('/').pop().match(/^(key-(?:card|catch|slip)|many-hands|score-lands|great-hit|nobody|plunge|water-(?:step|gate|float)|cloud-clears)-\d+|^ping(?=\.|$)/)?.[0]
  window.fetch=function(input,...args){
    const name=clip(typeof input==='string'?input:input.url)
    if(name)note('fetch',{name,trial,view})
    return fetch0.call(this,input,...args)
  }
  Response.prototype.arrayBuffer=async function(...args){
    const bytes=await read.apply(this,args)
    buffers.set(bytes,clip(this.url))
    return bytes
  }
  AudioContext.prototype.decodeAudioData=async function(bytes,...args){
    const decoded=await decode.call(this,bytes,...args)
    const name=buffers.get(bytes)
    if(name)note('decoded',{name,trial,view})
    return decoded
  }
  window.unlock=()=>note('unlock',{trial,view})
  function check(){
    const next=['friend-owner','friend-pass','friend-guess','friend-review','results','nobody-next','answer','tab-Play','drop']
       .find(k=>document.querySelector('[data-testid="'+k+'"]'))
    if(next&&view!==next){view=next;note('view',{view,trial})}
  }
  new MutationObserver(check).observe(document,{childList:true,subtree:true})
  for(const k of ['pointerdown','pointerup','pointercancel','click'])addEventListener(k,e=>{
    if(!e.isTrusted)return
    const id=e.target.closest?.('[data-testid^="friend-"],[data-testid="nobody-next"],[data-testid="answer-submit"],[data-testid="odd-sonar"],[data-testid="rare-hint"]')?.dataset.testid
    if(!id)return
    note(k,{id,view,trial})
  },true)
  const wire=AudioNode.prototype.connect
  async function attach(ctx){
    ac=ctx
    buses=Array.from({length:5},()=>ac.createGain())
    // A 1-sample ramp on the render clock detects skipped or duplicated quanta.
    const js=`registerProcessor('letters',class extends AudioWorkletProcessor {
      static get parameterDescriptors(){return [{name:'clock',defaultValue:0,minValue:0,maxValue:131072}]}
      count=0; sign=1; seq=0; n=0; bad=0
      process(inputs,_,{clock}){
        if(!this.armed){
          if(clock.length!==128||Math.round(clock[127])!==127)return true
          this.armed=true
        }
        if(!this.n)this.pcm=new Int16Array(${10*block})
        for(let i=0;i<128;i++){
          if(Math.round(clock[i])!==this.count)this.bad++
          this.count+=this.sign
          if(this.count===131072||!this.count)this.sign*=-1
          for(const bus of inputs)for(let c=0;c<2;c++){
            const x=bus[c]?.[i]??0
            if(!Number.isFinite(x)||Math.abs(x)>=1)this.bad++
            this.pcm[this.n++]=Math.round(x*32767)
          }
        }
        if(this.n===this.pcm.length){
          this.port.postMessage({i:this.seq++,bad:this.bad,pcm:this.pcm},[this.pcm.buffer])
          this.n=0
        }
        return true
      }
    })`
    const url=URL.createObjectURL(new Blob([js],{type:'text/javascript'}))
    try{await ac.audioWorklet.addModule(url)}finally{URL.revokeObjectURL(url)}
    const sink=new AudioWorkletNode(ac,'letters',{numberOfInputs:5,numberOfOutputs:0,
      channelCount:2,channelCountMode:'explicit'})
    sink.port.onmessage=({data:{i,bad,pcm}})=>{
      if((i!==chunks.length||bad)&&!issues.length)issues.push('audio continuity or overload at '+i)
      chunks.push(pcm)
    }
    buses.forEach((bus,k)=>wire.call(bus,sink,0,k))
    const clock=sink.parameters.get('clock')
    origin=(Math.ceil(ac.currentTime*ac.sampleRate/128)+8)*128
    clock.setValueAtTime(0,origin/ac.sampleRate)
    for(let i=1;i<=40;i++)clock.linearRampToValueAtTime(i%2?131072:0,(origin+131072*i)/ac.sampleRate)
  }
  AudioNode.prototype.connect=function(dest,...args){
    const r=wire.call(this,dest,...args)
    routes.set(this,dest)
    if(this instanceof AudioBufferSourceNode){
      const voice=++serial
      starts.set(this,{voice})
      note('reserve',{voice,trial,view,level:dest.gain?.value})
    }
    if(dest===this.context.destination){
      if(!ac)attach(this.context).catch(e=>issues.push(e.message))
      if(this.context!==ac)issues.push('second context')
      else wire.call(this,buses[0])
    }
    return r
  }
  const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop
  AudioBufferSourceNode.prototype.start=function(...args){
    const r=start.apply(this,args)
    const {name,rate,level}=window.played.at(-1)
    const bus=name.startsWith('key-')?1:/^(many-hands|hand-raised|nobody|plunge)-/.test(name)?2:/^(score-lands|great-hit|water-(step|gate|float)|cloud-clears)-|^ping$/.test(name)?3:0
    if(bus){
      let node=this
      while(routes.has(node)&&routes.get(node)!==ac.destination)node=routes.get(node)
      if(routes.get(node)!==ac.destination)issues.push('lost key path')
      else{
        wire.call(node,buses[bus])
        if(/^key-(card|catch|slip)-/.test(name))wire.call(node,buses[4])
      }
    }
    const {voice}=starts.get(this)
    note('start',{name,rate,level,duration:this.buffer.duration/rate,voice,view,trial})
    starts.set(this,{voice,name})
    this.addEventListener('ended',()=>note('ended',{name,voice,view,trial}))
    return r
  }
  AudioBufferSourceNode.prototype.stop=function(...args){
    if(starts.has(this))note('stop',{...starts.get(this),view,trial,until:args[0]??ac.currentTime})
    return stop.apply(this,args)
  }
}

function wave(pcm,rate){
  const h=Buffer.alloc(44)
  h.write('RIFF');h.writeUInt32LE(pcm.length+36,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16)
  h.writeUInt16LE(1,20);h.writeUInt16LE(2,22);h.writeUInt32LE(rate,24);h.writeUInt32LE(rate*4,28)
  h.writeUInt16LE(4,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40)
  return Buffer.concat([h,pcm])
}

async function capture(p,path){
  const trace=await p.evaluate(()=>({...window.trace(),media:window.played.filter(x=>x.kind==='media').map(x=>x.name)}))
  const {rate,origin,blocks,events}=trace
  const pages=[]
  for(let i=0;i<blocks;i+=240){
    const parts=await p.evaluate(i=>window.pcm(i,i+240),i)
    for(const b of parts.slice(0,blocks-i))pages.push(Buffer.from(b,'base64'))
  }
  const data=Buffer.concat(pages)
  const layers=['mix','keys','crowd','stamp','paper'],pcm={}
  assert.equal(data.length,blocks*block*20)
  for(const [k,key] of layers.entries()){
    const b=Buffer.alloc(data.length/5)
    for(let i=0;i<data.length;i+=20)b.writeInt32LE(data.readInt32LE(i+4*k),i/5)
    pcm[key]=new Int16Array(b.buffer,b.byteOffset,b.length/2)
    if(key==='mix'||key==='paper')await writeFile(path+'/'+key+'.wav',wave(b,rate))
  }
  for(const e of events)for(const k of ['at','until'])if(e[k]!=null)e[k]=Math.round(e[k]*rate)-origin
  await writeFile(path+'/trace.json',JSON.stringify(trace,null,2))
  return {trace,pcm}
}

async function play(browser,name){
  const path=root+'/'+name
  await mkdir(path,{recursive:true})
  const ctx=await browser.newContext({isMobile:true,hasTouch:true,locale:'en-US',viewport:{width:390,height:844},serviceWorkers:'block'})
  const p=await ctx.newPage(),cdp=await ctx.newCDPSession(p)
  const errors=[],checks=[],turns=[],off=name==='off',normal=name==='normal',pending=name.startsWith('pending')
  const id=k=>p.getByTestId(k),tap=k=>id(k).tap(),f=k=>id('friend-'+k)
  const mark=k=>p.evaluate(v=>mark(v),k),wait=ms=>p.waitForTimeout(ms)
  const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save)
  p.setDefaultTimeout(7000)
  const held=new Set(),cold=coldCase(name)
  // pending holds the final prompt's sonar ping (and any podium behind it): no earlier find pings. The
  // wake is already decoded by the first four prompts. pending-podium holds only a podium landing.
  const blocked=new Set(cold?['key-card','key-slip','key-catch']:['score-lands'])
  if(name==='pending')blocked.add('ping')
  let hold=cold||pending,removed=false
  let release
  const barrier=new Promise(r=>release=r)
  const unlock=async()=>{hold=false;await p.evaluate(()=>window.unlock());release()}
  await ctx.routeWebSocket('**/*',s=>{errors.push('websocket');s.close()})
  await ctx.route('**/*',async r=>{
    const req=r.request(),u=req.url()
    if(req.method()!=='GET'||!u.startsWith(base)){errors.push('forbidden request');return r.abort()}
    if(req.resourceType()==='document'){
      const response=await r.fetch({maxRedirects:0})
      const marker='<meta name="witlands-local" content="in-memory">',s=await response.text()
      removed=s.includes(marker)
      return r.fulfill({response,body:s.replace(marker,'')})
    }
    const take=u.split('/').pop().match(/^(key-(?:card|catch|slip)|many-hands|score-lands|great-hit|nobody|plunge|water-(?:step|gate|float)|cloud-clears)-\d+|^ping(?=\.|$)/)?.[0]
    if(hold&&take&&blocked.has(family(take))){
      held.add(family(take))
      await barrier
    }
    return r.continue()
  })
  p.on('pageerror',e=>errors.push(e.name))
  await p.addInitScript({content:'('+probe.toString()+')();('+monitor.toString()+')('+block+')'})
  const point=async k=>{
    const pos=await f(k).evaluate(e=>{
      const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2
      return {x,y,hit:e.contains(document.elementFromPoint(x,y))}
    })
    assert(pos.hit,k+' centre not reachable')
    return {x:pos.x,y:pos.y}
  }
  const fast=async k=>{
    const {x,y}=await point(k)
    await p.touchscreen.tap(x,y)
  }
  let settled,score,mine,quiet
  const verify=async k=>{
    await f(k).waitFor()
    const state=await save()
    assert(JSON.stringify(state)===settled,'changed save in '+k)
    if(k==='entry')assert.equal(await id('result-score').innerText(),score)
    checks.push(k)
  }
  // Trusted down and up are separated so a choice-dependent response to a
  // finger resting on either answer cannot masquerade as a reveal.
  async function touch(k,cancel=false){
    const {x,y}=await point(k)
    const send=(type,touchPoints=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
    await send('touchStart',[{x,y}])
    await wait(165)
    if(cancel){
      await send('touchMove',[{x,y:y-110}])
      await send('touchCancel')
    }else await send('touchEnd')
  }
  async function turn(kind,exit='done'){
    const label=kind+'-'+turns.length
    turns.push({label,kind,exit})
    await mark(label)
    await fast('entry')
    await verify('owner')
    await wait(normal?1210:260)
    await fast('decoy-0')
    await verify('pass')
    if(exit!=='pass'){
      await wait(normal?1490:260)
      await fast('ready')
      await verify('guess')
      const labels=await Promise.all([0,1].map(i=>f('pick-'+i).getAttribute('aria-label')))
      const original=labels.findIndex((s,i)=>clean(s)===clean((i+1)+'. '+mine))
      assert(original!==-1,'no original')
      const key='pick-'+(kind==='match'?original:1-original)
      await wait(normal?1170:260)
      if(exit==='drag'){
        await touch(key,true)
        await verify('guess')
      }else{
        if(normal)await touch(key)
        else await fast(key)
        await verify('review')
        assert(clean(await f('heading').innerText())===clean(kind==='match'?'You know me!':'Fooled you!'),'wrong review')
        if(exit==='done')await wait(normal?1320:260)
      }
    }
    await fast(exit==='done'?'done':'back')
    await verify('entry')
    if(cold&&exit==='back')await unlock()
    await wait(normal?880:340)
  }
  const voice=(kind,trial,sound='score-lands')=>p.waitForFunction(([kind,trial,sound])=>window.trace().events.some(x=>
    x.trial===trial&&x.kind===kind&&(kind==='reserve'||x.name===sound||x.name.startsWith(sound+'-'))),[kind,trial,sound],{polling:8,timeout:3000})
  const noEncore=async()=>{
    for(const k of ['encore-open','result-find-three','rare-beat','rare-compare','rare-bank'])assert.equal(await id(k).count(),0,k+' is shown')
  }
  try{
    await p.goto(base)
    assert(removed)
    await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor({timeout:15000})
    await p.waitForFunction(()=>window.trace?.().blocks>5)
    await tap('size-plus')
    await tap('drop')
    await id('tab-Play').waitFor()
    if(off){
      await p.getByRole('button',{name:'Settings',exact:true}).tap()
      await tap('toggle-sound')
      await p.waitForFunction(()=>document.querySelector('[data-testid=toggle-sound]').getAttribute('aria-checked')==='false')
      await p.getByRole('button',{name:'Back',exact:true}).tap()
    }
    await mark('tour')
    const prior=await save()
    assert.equal(prior.settings.sound,!off)
    const launch=async()=>{for(const k of ['tab-Play','pick-nobody','mode-endless','launch'])if(k!=='tab-Play'||await id(k).count())await tap(k)}
    await launch()
    let raw,texts
    for(let attempt=0;!raw;attempt++){
      assert(attempt<8,'no final prompt with a suitable '+MEASURED+' answer')
      texts=[]
      let previous='',high=0
      for(let i=0;i<5;i++){
        await id('answer').waitFor()
        if(i)await p.waitForFunction(q=>document.querySelector('[data-testid=arena-marquee]')?.innerText!==q,previous)
        previous=await id('arena-marquee').innerText()
        const prompt=prompts.get(clean(previous))
        assert(prompt,previous)
        const list=accepted(prompt)
        if(i<4){
          // Common first, then Uncommon, then below Common: the wake and water. Never the measured voices.
          const common=QUIET.flatMap(find=>list.filter(x=>x.find===find).sort((a,b)=>a.score-b.score))[0]
          assert(common,'no quiet answer for '+prompt)
          high=Math.max(high,common.score)
          await id('answer').fill(common.name)
          await tap('answer-submit')
          await id('nobody-next').waitFor()
          await noEncore()
          texts.push(common.name)
          await wait(320)
          await tap('nobody-next')
          continue
        }
        // Guess mine hands over the best answer of the dive: it has to be this one.
        raw=list.filter(x=>x.find===MEASURED&&x.score>high).sort((a,b)=>a.name.length-b.name.length)[0]?.name
        if(raw)break
        // No such answer on this board. Leave the unfinished dive, which records nothing, and dive again.
        const kept=JSON.stringify(await save())
        await tap('nobody-exit')
        await id('pick-nobody').waitFor()
        assert.equal(JSON.stringify(await save()),kept,'leaving a dive changed the save')
        await launch()
      }
    }
    await id('answer').fill(raw)
    texts.push(raw)
    await wait(normal?1150:290)
    await mark('stadium')
    await tap('answer-submit')
    await id('nobody-next').waitFor()
    await noEncore()
    if(normal)await wait(1570)
    // overlap lets the ping start, then leaves while wake and ping both sound.
    if(name==='overlap')await voice('start','stadium','ping')
    if(name==='pending'){
      // Past the splash, before the ping. Observe the real unloaded ping being
      // allocated, then retire it before unblocking the requests.
      await p.waitForFunction(ms=>{
        const wake=window.trace().events.find(x=>x.kind==='start'&&x.trial==='stadium'&&x.name.startsWith('plunge-'))
        return !!wake&&performance.now()-wake.ms>=ms
      },(before+sonarAt)/2,{polling:8,timeout:3000})
      await mark('accent')
      await voice('reserve','accent')
    }
    await mark('result')
    await tap('nobody-next')
    await f('entry').waitFor()
    await noEncore()
    assert.equal(await id('friend-entry').count(),1,'one handover')
    // The dive podium (odd-stops) keeps the score quiet. A new collection shows the ordinary podium.
    quiet=await id('odd-stops').count()>0
    const state=await save()
    settled=JSON.stringify(state)
    score=await id('result-score').innerText()
    const h=state.history[0]
    assert.deepEqual([h.game,h.mode,h.variant,h.edition,h.difficulty],['nobody','endless',DIVE,EDITION,'easy'])
    assert.equal(state.history.length,prior.history.length+1)
    assert.equal(state.rounds,prior.rounds+1)
    const round=dealDiscovery({seed:h.seed,difficulty:'easy',locale:'en',mode:'endless',variant:DIVE})
    const answers=round.ids.map((pid,i)=>({id:pid,text:texts[i],ms:0})),input={round,moves:{answers},elapsedMs:5*PROMPT_MS}
    assert(discovery.validate(input))
    assert.equal(discovery.score(input),h.score)
    const owner=startFriend({...input,score:h.score,ticket:{id:'nobody',seed:h.seed,locale:'en',difficulty:'easy',mode:'endless',variant:DIVE,edition:EDITION}},0)
    assert(owner,'no handover')
    mine=sessionResult(round,4,raw).pick.name
    assert.equal(owner.original,mine,'the final '+MEASURED+' answer is handed over')
    if(name==='podium'){
      if(quiet)await wait(1200)
      else await voice('start','result')
    }
    if(name==='pending-podium'){
      await wait(175)
      await mark('landing')
      // The quiet score allocates no landing at all: wait past its 600 ms sweep instead.
      if(quiet)await wait(900)
      else await voice('reserve','landing')
    }
    if(normal||off||name==='cancel'||cold)await wait(1200)
    if(pending){
      await mark('leaving')
      await fast('entry')
      await verify('owner')
      await unlock()
      await wait(540)
      await fast('back')
      await verify('entry')
    }else if(cold){
      const kind=name==='cold-catch'?'match':'bluff'
      await turn(kind,'back')
      await turn(kind)
    }else if(name==='cancel'){
      for(const exit of ['back','drag'])for(const kind of ['match','bluff'])await turn(kind,exit)
    }else if(name==='overlap'||name==='podium'){
      await turn(name==='overlap'?'match':'bluff')
    }else{
      await turn(normal?'match':'bluff')
      await turn(normal?'bluff':'match')
      if(!normal)await turn('cancel','pass')
    }
    // Allow a late contact or a second podium landing to become audible.
    await wait(925)
    await verify('entry')
    assert.deepEqual(errors,[])
    const {trace,pcm}=await capture(p,path)
    const result=analyse(name,trace,pcm,turns,held,quiet)
    await writeFile(path+'/report.json',JSON.stringify({...result,checks:checks.length},null,2))
    results.push(result)
    console.log(name,checks.length,'saved-state checks',JSON.stringify(result))
  }finally{
    release()
    await ctx.close()
  }
}

function analyse(name,trace,pcm,turns,held,quiet){
  const {rate,events,blocks,issues,media}=trace,frames=blocks*block
  assert.deepEqual(issues,[])
  const first=(kind,field,value)=>{
    const e=events.find(v=>v.kind===kind&&v[field]===value)
    assert(e,'missing '+value)
    return e
  }
  // The measured prompt is the last one: its submit carries the 'stadium' trial, and its Next follows.
  const submit=events.find(v=>v.kind==='pointerup'&&v.id==='answer-submit'&&v.trial==='stadium')
  assert(submit,'missing stadium submit')
  const next=events.find(v=>v.kind==='pointerup'&&v.id==='nobody-next'&&v.ms>submit.ms)
  assert(next,'missing final Next')
  const entry=first('pointerup','id','friend-entry'),owner=first('view','view','friend-owner')
  const starts=events.filter(e=>e.kind==='start'&&e.ms>=submit.ms)
  const keys=starts.filter(e=>e.ms>=entry.ms&&e.name.startsWith('key-'))
  const off=name==='off',pending=name.startsWith('pending'),cold=coldCase(name),faults=[],reveals=[]
  const check=(ok,why)=>{if(!ok)faults.push(why)}
  const ms=frames=>Math.round(frames/rate*10000)/10
  const peak=(layer,a,b=frames)=>{
    let p=0
    for(let i=2*a;i<2*b;i++)p=Math.max(p,Math.abs(pcm[layer][i]))
    return p
  }
  const last=layer=>{
    for(let i=2*frames-1;i>=2*submit.at;i--)if(pcm[layer][i])return Math.floor(i/2)+1
    return null
  }
  assert(submit.at>0&&submit.ms<next.ms&&next.ms<entry.ms&&owner.at<frames-rate*.7)
  assert(peak('mix',submit.at)>0,'mix missing')
  assert(!media.some(x=>/^(key-|score-lands|many-hands|great-hit|nobody-|plunge-|water-|cloud-clears|ping$)/.test(x)),'effect bypassed Web Audio')
  // The answer cue belongs to the player's own submit: nobody tapped the sub or the hint.
  check(!events.some(e=>e.id==='odd-sonar'||e.id==='rare-hint'),'sonar or hint tapped')
  check(!starts.some(x=>['many-hands','nobody','hand-raised','good-hit','level-up'].includes(family(x.name))),'crowd or musical voice in a dive')
  // The quiet finds of the earlier prompts never ping or bloom.
  const opened=first('pointerup','id','answer-submit')
  check(!events.some(e=>e.kind==='start'&&e.ms>=opened.ms&&e.ms<submit.ms&&['ping','great-hit','cloud-clears'].includes(family(e.name))),'a quiet find pinged or bloomed')
  const room=starts.filter(x=>family(x.name)==='plunge')
  const accents=starts.filter(x=>x.ms<entry.ms&&layers.some(l=>l.file===family(x.name)))
  const sonar=accents.filter(x=>x.name==='ping')
  const podium=starts.filter(x=>family(x.name)==='score-lands')
  const dropped=[],cut=[]
  if(off){
    check(!keys.length&&!room.length&&!accents.length&&!podium.length&&['keys','crowd','stamp','paper'].every(k=>!peak(k,submit.at)),'effects off leaked')
  }else{
    check(room.length===1,'wake count '+room.length)
    // Timers run from the reveal, where the decoded wake starts. Only a Next after a layer's time lets
    // it begin: normal waits past all three, overlap waits for the ping, the others leave at once.
    const reveal=room[0]?.ms??submit.ms,left=next.ms-reveal
    for(const l of layers){
      const got=accents.filter(x=>family(x.name)===l.file)
      check(got.length<=1,l.file+' count '+got.length)
      check(got.every(x=>x.ms-reveal>=l.at-60),l.file+' before its time')
      check(got.every(x=>x.ms<=next.ms+60),l.file+' began after Next')
      if(left<l.at-60)check(!got.length,l.file+' began although Next came first')
      else if(left>l.at+350&&!got.length){
        // A first take may still be loading. The engine drops a contact that decodes over 110 ms late
        // (240 ms for the others) instead of playing it out of time. A held request never decodes in time.
        const ready=events.find(v=>v.kind==='decoded'&&family(v.name)===l.file)
        if(held.has(l.file)||ready&&ready.ms-reveal-l.at>100)dropped.push(l.file)
        else check(false,l.file+' missing')
      }
    }
    check(sonar.length===(name==='normal'||name==='overlap'?1:0),'sonar count '+sonar.length)
    if(name==='quick')check(left<sonarAt-60,'quick Next came after the ping time')
    // Every wake or layer still sounding at Next is retired by the reveal's own cleanup.
    for(const v of [...room,...accents]){
      if(v.at>=next.at||v.at+rate*v.duration<=next.at+rate*.06)continue
      const stop=events.findLast(x=>x.kind==='stop'&&x.voice===v.voice)
      check(stop&&stop.ms>=next.ms&&stop.ms-next.ms<=250&&stop.until-stop.at<=rate*.05,family(v.name)+' not stopped at Next')
      cut.push(family(v.name))
    }
    if(name==='normal')check(cut.includes('great-hit'),'the bloom was not sounding at Next')
    if(name==='overlap')check(cut.includes('plunge')&&cut.includes('ping')&&!accents.some(x=>family(x.name)==='great-hit'),'overlap did not cut wake and ping before the bloom')
    const podiumCount=quiet?0:['normal','podium','cancel'].includes(name)||cold?1:0
    check(podium.length===podiumCount,(quiet?'quiet ':'')+'podium count '+podium.length)
    check(podium.every(x=>x.ms>next.ms),'podium after Next')
    if(name==='normal')check(sonar[0]?.ms<next.ms&&(quiet||podium[0]?.ms>next.ms),'sonar and podium timing')
    check(!starts.some(i=>i.ms>=entry.ms&&/^(many-hands|hand-raised|score-|level-up|great-hit|good-hit|miss|nobody-|plunge-|water-|cloud-clears|ping$)/.test(i.name)),'late reward or arena')
  }
  const tails={}
  function stopped(layer,v,boundary){
    // Require an actual interrupted take with rendered samples, not a naturally ended clip.
    assert(v&&v.at<boundary.at&&v.at+rate*v.duration>boundary.at+rate*.06&&peak(layer,v.at,boundary.at)>0,'missing live '+layer)
    const stop=events.find(x=>x.kind==='stop'&&x.voice===v.voice)
    const end=last(layer)
    tails[layer]=ms(end-boundary.at)
    check(stop&&stop.until-stop.at<=rate*.05&&end<=stop.until+128&&tails[layer]<=90,layer+' continued '+tails[layer]+' ms')
  }
  if(name==='quick'||name==='overlap')stopped('crowd',room[0],next)
  if(name==='overlap')stopped('stamp',sonar[0],next)
  if(name==='podium'&&!quiet)stopped('stamp',podium[0],entry)
  if(pending||cold){
    const unlock=events.find(x=>x.kind==='unlock')
    const idle=name==='pending-podium'&&quiet
    assert(unlock&&(held.size||idle),'no held response')
    if(pending){
      if(idle){
        // Quiet dive Results: no landing is ever allocated or heard. A splash cut at Next has faded by then.
        check(!events.some(x=>x.trial==='landing'&&x.kind==='reserve')&&!peak('stamp',next.at+Math.round(rate*.12)),'quiet score landed')
      }else{
        assert(name==='pending'?held.has('ping'):held.has('score-lands'),'missing held voice')
        const voice=first('reserve','trial',name==='pending'?'accent':'landing')
        assert.equal(voice.view,name==='pending'?'nobody-next':'results','wrong screen held')
        if(name==='pending'){
          // The observed reservation is the ping: armed after the splash and allocated at the ping's time.
          const armed=first('trial','trial','accent').ms-room[0].ms
          assert(armed>before&&armed<sonarAt-30&&voice.ms-room[0].ms>=sonarAt-60,'pending test missed the ping')
        }
        const ready=events.filter(v=>v.kind==='decoded'&&(name==='pending'?v.name==='ping':v.name.startsWith('score-lands-'))&&v.ms>unlock.ms)
        assert(ready.length>=(name==='pending'?1:3)&&ready.at(-1).ms-voice.ms<240,'pending test missed normal window')
        check(!starts.some(x=>x.voice===voice.voice)&&!peak('stamp',unlock.at),'pending voice escaped')
      }
    }else{
      assert(held.has('key-card')||held.has('key-catch')&&held.has('key-slip'),'missing held pair')
      const pick=events.find(v=>v.kind==='click'&&v.id.startsWith('friend-pick-'))
      const expected=held.has('key-catch')?name.replace('cold-','key-'):'key-card'
      const ready=events.filter(v=>v.kind==='decoded'&&family(v.name)===expected&&v.ms>unlock.ms)
      assert(ready.length===3&&ready.at(-1).ms-pick.ms<110,'missed contact window, cannot prove cancellation')
    }
  }
  const paper=/^key-(catch|slip)-/
  const warm=events.filter(v=>v.kind==='fetch'&&paper.test(v.name))
  check(!events.some(v=>v.kind==='start'&&paper.test(v.name)&&v.ms<entry.ms),'pre-entry reveal')
  if(off)check(!warm.length,'prepared reveal while muted')
  else{
    const until=events.find(v=>v.kind==='pointerdown'&&v.id.startsWith('friend-decoy'))??events.find(v=>v.kind==='pointerdown'&&v.id==='friend-back')
    const bank=['key-catch-0','key-catch-1','key-catch-2','key-slip-0','key-slip-1','key-slip-2']
    const decoded=events.filter(v=>v.kind==='decoded'&&paper.test(v.name))
    const complete=list=>list.map(v=>v.name).sort().join()===bank.join()
    check(complete(warm)&&warm.every(v=>v.ms>=entry.ms&&v.ms<until.ms),'pair not prepared together at entry')
    if(warm.length)check(complete(decoded)&&(cold||decoded.every(v=>v.ms<until.ms)),'pair decode incomplete at handoff')
  }
  // A tap may schedule its voice before React commits the review DOM, but
  // never before a trusted click. Inspect isolated PCM throughout held touches.
  for(const {label,kind,exit} of turns){
    const e=events.filter(x=>x.trial===label)
    const k=keys.filter(x=>x.trial===label)
    const expect=kind==='match'?'key-catch':'key-slip'
    const accepted=exit==='done'||exit==='back'
    const sounds=accepted&&!off&&!(cold&&exit==='back')
    const wanted=['key-social','key-clasp']
    if(exit!=='pass')wanted.push('key-primary')
    if(sounds)wanted.push(expect)
    wanted.push('key-dismiss')
    const got=k.map(x=>family(x.name))
    check(got.join()===(off?'':wanted.join()),label+' '+got.join())
    const press=e.find(x=>x.kind==='pointerdown'&&x.id.startsWith('friend-pick-'))
    const commit=e.find(x=>x.kind==='click'&&x.id.startsWith('friend-pick-'))
    assert.equal(!!commit,accepted)
    if(exit==='drag')assert(press&&e.some(x=>x.kind==='pointercancel'),'drag did not cancel')
    if(name==='normal')assert(press&&commit.ms-press.ms>=140,'finger hold missed')
    const end=e.find(x=>x.kind==='pointerup'&&['friend-back','friend-done'].includes(x.id))
    assert(end)
    check(!peak('paper',e[0].at,commit?.at??end.at),label+' premature reveal')
    if(press&&commit)check(!peak('keys',press.at,commit.at),label+' feedback on finger down')
    const papers=k.filter(x=>/^key-(catch|slip|card)-/.test(x.name))
    for(const v of papers){
      check(commit&&e.indexOf(v)>e.indexOf(commit),label+' cue before commit')
      const p=peak('paper',v.at,Math.min(frames,v.at+Math.round(rate*v.duration)))
      check(p>0,label+' silent reveal')
      reveals.push({name:v.name,at:ms(v.at),lag:commit?Math.round((v.ms-commit.ms)*10)/10:null,peak:p})
      if(exit==='back'){
        const stop=e.find(x=>x.kind==='stop'&&x.voice===v.voice)
        check(stop&&stop.until<=end.at+rate*.09&&!peak('paper',stop.until+128,end.at+Math.round(.25*rate)),label+' interruption')
      }
    }
  }
  check(!starts.some(v=>v.ms>=entry.ms&&/^(button|nav-|back-|camera-|reward-|object-lands)/.test(v.name)),'unexpected action sound')
  if(pending)check(keys.map(x=>family(x.name)).join()==='key-social,key-dismiss','handover cancel')
  return {name,warm:warm.length,tails,cut,dropped,reveals,faults}
}

const browser=await chromium.launch({channel:'chromium',args:['--autoplay-policy=user-gesture-required']})
console.log(root)
try{
  for(const name of filter?[filter]:cases)await play(browser,name)
}finally{await browser.close()}
assert.equal(results.length,filter?1:cases.length)
const faults=results.flatMap(x=>x.faults)
console.log(results.length,'cases,',faults.length,'differences from candidate contract')
if(mode==='--strict'&&faults.length)process.exitCode=1
