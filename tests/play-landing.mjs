// Without a directory exercise the source with an event/clock harness only.
// Pass a fresh pack directory for the file-only Chromium layout and input pass.
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {flightPoint,spatialBoard,spatialTarget} from '../packages/game-core/spatialTrial.ts'
import {trialScore} from '../packages/game-core/instinct.ts'

const score=(seed,value)=>trialScore({kind:'landing',seed},{value})+' / 100'
const pct=v=>(v/10).toFixed(1)+'%'

async function source(){
  const nodes=new Map(),events={}
  function element(){
    return {style:{},dataset:{},setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},
      setPointerCapture(){},getBoundingClientRect:()=>({left:10,width:300}),
      click(){if(!this.disabled)this.onclick()}}
  }
  const el=id=>{
    if(!nodes.has(id))nodes.set(id,element())
    return nodes.get(id)
  }
  el('trail').children=Array.from({length:7},element)
  el('game').querySelector=el
  el('game').querySelectorAll=()=>[]
  const listen=(k,f)=>{events[k]=f}
  let frame,timer
  globalThis.window={addEventListener:listen,setTimeout(fn,delay){assert.equal(delay,2300);timer=fn}}
  globalThis.document={getElementById:el,addEventListener:listen}
  globalThis.matchMedia=()=>({matches:false,addEventListener:listen})
  globalThis.requestAnimationFrame=f=>{frame=f}
  await import('../creative/playable/landing.ts')
  const phase=p=>assert.equal(el('game').dataset.phase,p)
  const go=()=>el('go').click()
  const key=(key,shiftKey=false)=>events.keydown({key,shiftKey,preventDefault(){}})
  const pointer=(type,x)=>el('field')['onpointer'+type]({pointerId:1,isPrimary:true,button:0,clientX:10+x*.3})
  phase('ready')
  for(let seed=8;seed<72;seed++){
    const b=spatialBoard('landing',seed)
    const target=spatialTarget(b).value
    go()
    phase('watch')
    assert.equal(el('truth').d,undefined)
    assert.equal(el('pin').style.display,'none')
    const flight=()=>{
      frame(0)
      const p=flightPoint(b,.3)
      frame(300)
      assert.equal(el('ball').transform,`translate(${p.x} ${p.y})`)
      frame(Math.ceil(b.time*b.visible*1000)+1)
      phase('aim')
      assert.equal(el('ball').style.display,'none')
    }
    flight()
    assert.equal(el('go').disabled,true)
    key('ArrowRight',true)
    key('ArrowLeft')
    assert.equal(el('position').textContent,'54.5%')
    pointer('down',400)
    assert.equal(el('go').disabled,true)
    pointer('cancel',500)
    assert.equal(el('position').textContent,'54.5%')
    el('again').click()
    flight()
    assert.equal(el('position').textContent,'54.5%')
    const value=seed%2===0?target:300
    pointer('down',150)
    pointer('move',250)
    pointer('up',value)
    go()
    phase('result')
    assert.equal(el('question').textContent,score(seed,value))
    assert.ok(el('record').innerHTML.includes('Ball '+pct(target)))
    assert.equal(el('hit').transform,'translate('+target+' 430)')
    if(value!==target)assert.ok(el('message').textContent.includes(value<target?'right':'left'))
  }
  el('mode').click()
  go()
  phase('watch')
  timer()
  phase('aim')
  console.log('64 flights, replays, cancellations, keyboard, reveal and still mode passed in Node')
}

async function packed(folder,engine){
  const url=pathToFileURL(resolve(folder,'landing.html')).href
  const browsers=await import('playwright')
  const browser=await browsers[engine].launch(engine==='chromium'?{args:['--disable-gpu']}:{})
  const shots=process.argv.includes('--shots')?'.cache/quality/play-landing/'+engine+'-'+Date.now():undefined
  if(shots){await (await import('node:fs/promises')).mkdir(shots,{recursive:true});console.log(shots)}
  try{
    const errors=[]
    const ctx=await browser.newContext({serviceWorkers:'block',hasTouch:true})
    await ctx.route('**/*',r=>{
      if(r.request().url()===url&&r.request().method()==='GET')return r.continue()
      errors.push(r.request().url())
      return r.abort()
    })
    await ctx.routeWebSocket('**/*',s=>{errors.push(s.url());s.close()})
    const page=await ctx.newPage()
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(5500)
    const at=s=>page.locator(s)
    const text=s=>at(s).textContent()
    const phase=async name=>{
      await at('#game[data-phase="'+name+'"]').waitFor()
      const issues=await page.evaluate(()=>{
        const bad=[]
        if(document.documentElement.scrollHeight>innerHeight+1||document.documentElement.scrollWidth>innerWidth)bad.push('scroll')
        for(const el of document.querySelectorAll('.brand,button,#field,h1,p,output')){
          const r=el.getBoundingClientRect()
          if(!r.height)continue
          if(r.left<-.1||r.right>innerWidth+.1||r.bottom>innerHeight+.1||el.scrollWidth>el.clientWidth+1)bad.push(el.id||el.textContent)
          if(el.matches('button')&&(r.width<43.9||r.height<43.9||!el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))))bad.push('hit '+el.textContent)
        }
        return bad
      })
      assert.deepEqual(issues,[],name)
    }
    for(const [width,height,reducedMotion] of [[320,568,'reduce'],[568,250,'no-preference']]){
      await page.setViewportSize({width,height})
      await page.emulateMedia({reducedMotion})
      await page.goto(url)
      await page.evaluate(()=>document.fonts.ready)
      assert.equal(await text('.brand span'),'Instinct · Landing')
      await phase('ready')
      if(shots)await page.screenshot({path:shots+'/'+width+'-ready.png'})
      assert.equal(await at('#mode').getAttribute('aria-pressed'),String(reducedMotion==='reduce'))
      await at('#go').tap()
      await phase('watch')
      assert.equal(await text('#question'),reducedMotion==='reduce'?'Study the trail':'Follow the ball')
      await phase('aim')
      assert.equal(await at('#truth').getAttribute('d'),null)
      assert.equal(await at('#ball').isVisible(),false)
      assert(await at('#go').isDisabled())
      await page.keyboard.press('Shift+ArrowRight')
      await page.keyboard.press('ArrowLeft')
      assert.equal(await text('#position'),'54.5%')
      await at('#again').click()
      await phase('aim')
      assert.equal(await text('#position'),'54.5%')
      const r=await at('#field').boundingBox()
      const point=x=>[r.x+r.width*x,r.y+r.height*.8]
      await page.mouse.move(...point(.1))
      await page.mouse.down()
      await page.mouse.move(...point(.3))
      await page.keyboard.press('Escape')
      await page.mouse.up()
      assert.equal(await text('#position'),'54.5%')
      await page.touchscreen.tap(...point(.25))
      const value=Math.round(parseFloat(await text('#position'))*10)
      assert.ok(Math.abs(value-250)<=5)
      await at('#go').click()
      await phase('result')
      if(shots)await page.screenshot({path:shots+'/'+width+'-landing.png'})
      assert.equal(await text('#question'),score(8,value))
      assert.match(await text('#message'),/right/)
      assert.ok(await at('#estimate').isVisible()&&await at('#truth').isVisible())
      await at('#go').click()
      await phase('aim')
      assert(await at('#go').isDisabled())
      for(let i=0;i<6;i++)await page.keyboard.press('Shift+ArrowLeft')
      for(let i=0;i<5;i++)await page.keyboard.press('ArrowLeft')
      assert.equal(await text('#position'),'17.5%')
      await at('#go').press('Enter')
      await phase('result')
      assert.equal(await text('#question'),score(9,175))
      assert.match(await text('#message'),/Right on/)
      console.log(width,height,reducedMotion,'passed')
    }
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
}
if(process.argv[2])for(const engine of ['chromium','webkit'])await packed(process.argv[2],engine)
else await source()
