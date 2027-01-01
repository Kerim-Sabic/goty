// Strict autoplay on the actual guest opening. Avoid evaluating anything in
// the page before first touch, because CDP evaluation can confer activation.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
const [port='8590',flag]=process.argv.slice(2)
assert(/^[1-9]\d{0,4}$/.test(port)&&+port<=65535&&(!flag||flag==='--before'))
const origin='http://127.0.0.1:'+port+'/'
const dir='.cache/quality/nabke/score-envelope/'+port+'-activation-'+Date.now()
await mkdir(dir,{recursive:true})

function listen(){
  const events=[],gains=new WeakMap(),players=new Set()
  const play=HTMLMediaElement.prototype.play,bind=AudioContext.prototype.createMediaElementSource
  const add=event=>events.push({event,active:navigator.userActivation.isActive,at:performance.now()})
  for(const e of ['pointerdown','pointerup','touchend'])window.addEventListener(e,()=>add(e),true)
  AudioContext.prototype.createMediaElementSource=function(el){
    const source=bind.call(this,el)
    if(players.has(el)){
      add('bound')
      const wire=source.connect
      source.connect=function(dest,...args){
        if(dest instanceof GainNode)gains.set(el,dest)
        return wire.call(this,dest,...args)
      }
    }
    return source
  }
  HTMLMediaElement.prototype.play=function(...args){
    if(!this.src.includes('/music/gate.'))return play.apply(this,args)
    if(!players.has(this)){
      players.add(this)
      this.addEventListener('playing',()=>add('playing'))
    }
    add('play')
    return play.apply(this,args).catch(e=>{
      add(e.name)
      if(e.name==='NotAllowedError')console.debug('gate blocked')
      throw e
    })
  }
  window.gate=()=>({events,players:players.size,active:[...players].filter(a=>a.src&&!a.paused&&!a.error).map(a=>({
    pos:a.currentTime,level:gains.get(a)?.gain.value??a.volume
  }))})
}

const browser=await chromium.launch({args:['--autoplay-policy=user-gesture-required']})
const requests=[],errors=[],shots={}
try{
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'en',serviceWorkers:'block'})
  p.setDefaultTimeout(8000)
  p.on('pageerror',e=>errors.push(e.name))
  await p.routeWebSocket('**/*',s=>{errors.push('socket');s.close()})
  await p.route('**/*',r=>{
    const u=r.request().url()
    if(!u.startsWith(origin)&&!u.startsWith('blob:'+origin)){errors.push('off-origin');return r.abort()}
    if(u.includes('/music/'))requests.push(u.split('/').pop().split('.')[0])
    return r.continue()
  })
  await p.addInitScript(listen)
  await Promise.all([p.waitForEvent('console',{predicate:m=>m.text()==='gate blocked'}),p.goto(origin)])
  const sample=async name=>{
    await p.waitForTimeout(620)
    return shots[name]=await p.evaluate(()=>gate())
  }
  const touch=()=>p.touchscreen.tap(170,86)
  await touch()
  const first=await sample('first')
  assert(first.events.some(e=>e.event==='NotAllowedError'&&!e.active))
  assert(first.events.some(e=>e.event==='pointerdown'&&!e.active))
  assert(first.events.some(e=>e.event==='pointerup'&&e.active))
  if(flag){
    assert.equal(first.active.length,0,'baseline should miss the first gesture')
    await touch()
  }
  const playing=flag?await sample('second'):first
  assert.equal(playing.players,1)
  assert.equal(playing.active.length,1,'one audible opening')
  assert(playing.active[0].pos>.08&&playing.active[0].level>.18)
  assert.equal(playing.events.filter(e=>e.event==='playing').length,1)
  assert.equal(playing.events.filter(e=>e.event==='bound').length,1)
  await p.getByTestId('size-plus').tap()
  await p.waitForTimeout(320)
  await touch()
  const after=await sample('adjusted')
  assert.equal(after.active.length,0)
  assert.equal(after.events.filter(e=>e.event==='play').length,playing.events.filter(e=>e.event==='play').length)
  assert.deepEqual(requests,['gate'])
  assert.deepEqual(errors,[])
  console.log('PASS',port,'opening on touch',flag?2:1,'one stream and request, silent after adjustment',dir)
}finally{
  await writeFile(dir+'/trace.json',JSON.stringify({shots,requests,errors},null,2))
  await browser.close()
}
