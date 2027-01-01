// Cold local web export, ordinary guest, no saved fixture, query or gameplay shortcut.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {probe} from './playback-probe.mjs'

const [port='8418',...requested]=process.argv.slice(2)
assert.match(port,/^[1-9]\d{0,4}$/)
assert.ok(+port<=65535)
const origin='http://127.0.0.1:'+port
const dir='.cache/quality/amrudin/first-play/'+port+'-'+Date.now()
const profiles=['chromium320','webkit320','chromium390','mobile','slowWasm','noWasm','slowCat','noCat']
const network={offline:false,latency:150,downloadThroughput:1_000_000,uploadThroughput:187_500}
const selected=requested.length?requested:profiles
assert.ok(selected.every(k=>[...profiles,'noJS','stallWasm','noFace'].includes(k)))
console.log(dir)

function observe(){
  performance.setResourceTimingBufferSize(3000)
  const times=window.firstPlay={}
  const by=k=>document.querySelector('[data-testid="'+k+'"]')
  const mark=k=>{times[k]??=Math.round(performance.now())}
  const loaded=i=>i?.complete&&i.naturalWidth>0&&i.getBoundingClientRect().width>0
  const key=document.querySelector.bind(document)
  const hit=e=>{
    if(!e.isTrusted)return
    const button=e.target.closest('[data-testid]')
    if(button?.getAttribute('aria-disabled')==='true')return
    const k=button?.dataset.testid
    if(k==='size-plus'||k==='drop')mark(k+e.type)
  }
  for(const type of ['pointerdown','pointerup','click'])document.addEventListener(type,hit,true)
  function sample(){
    const root=document.body
    if(!root)return requestAnimationFrame(sample)
    if(times.text==null&&root.innerText.trim())mark('text')
    if(key('#first-light')){
      mark('splash')
      if(times.icon==null&&loaded(key('#first-light img')))mark('icon')
    }else if(times.splash!=null)mark('splashGone')
    if(times.image==null&&[...root.querySelectorAll('img')].some(loaded))mark('image')
    if(key('#witlands-recovery'))mark('rendererRetry')
    if(by('scale-art-problem'))mark('artRetry')
    if(by('ruler')){
      mark('controls')
      const v=by('ruler').getAttribute('aria-valuenow')
      if(v!==null){
        times.initial??=v
        if(times['size-pluspointerup']!=null&&v!==times.initial){mark('changed');times.adjusted??=v}
      }
    }
    if(loaded(by('scale-target')?.querySelector('img')))mark('cat')
    if(loaded(by('scale-reference')?.querySelector('img')))mark('ball')
    const lock=by('drop')
    if(lock&&lock.getAttribute('aria-disabled')!=='true'){
      mark('enabled')
      if(times.cat!=null&&times.ball!=null)mark('ready')
    }
    // The claimed first playable frame: once neither the splash nor the first-pair loading
    // title covers the ruler, the pair and an enabled Lock must already be there.
    if(times.uncovered==null&&by('ruler')&&!key('#first-light')&&!key('#first-pair-loading')){
      mark('uncovered')
      const open=by('drop')
      times.uncoveredPlayable=!!(loaded(by('scale-target')?.querySelector('img'))&&
        loaded(by('scale-reference')?.querySelector('img'))&&open&&open.getAttribute('aria-disabled')!=='true')
    }
    if(by('scale-stamp'))mark('reveal')
    if(by('map'))mark('map')
    if(by('island-retry'))mark('islandRetry')
    if(by('map')&&root.querySelectorAll('[data-testid^="plot-"]').length===14){
      mark('plots')
      return
    }
    requestAnimationFrame(sample)
  }
  requestAnimationFrame(sample)
}
function kind(path){
  return path.endsWith('.wasm')?'wasm':path.endsWith('.js')?'js':
    /\.(webp|png|jpg|avif|svg|ico)$/.test(path)?'images':
    /\.(ttf|woff2?)$/.test(path)?'fonts':/\.(mp3|wav|m4a)$/.test(path)?'audio':'other'
}

async function run(name){
  const mobile=name==='mobile',small=name.endsWith('320')
  const engine=name==='webkit320'?webkit:chromium
  const viewport=small?{width:320,height:568}:{width:390,height:844}
  const folder=dir+'/'+name
  await mkdir(folder,{recursive:true})
  const browser=await engine.launch()
  const context=await browser.newContext({viewport,isMobile:true,hasTouch:true,serviceWorkers:'block',locale:'en-US'})
  const page=await context.newPage()
  const report={name,viewport,engine:engine.name(),version:browser.version(),network:mobile?network:null,
    faults:[],errors:[],shots:[],documents:[],blocked:[]}
  page.setDefaultTimeout(mobile?45000:16000)
  const id=k=>page.getByTestId(k)
  const clock=()=>page.evaluate(()=>Math.round(performance.now()))
  const rounds=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2'))?.save.rounds??0)
  const shot=async label=>{
    const at=await clock()
    await page.screenshot({path:folder+'/'+label+'.png',timeout:7000})
    report.shots.push({label,at,end:await clock()})
  }
  const trace=async()=>{
    const doc=await page.evaluate(()=>({
      times:firstPlay,
      paint:performance.getEntriesByType('paint').map(e=>[e.name,Math.round(e.startTime)]),
      end:Math.round(performance.now()),
      resources:performance.getEntriesByType('resource').filter(e=>e.name.startsWith(location.origin+'/'))
        .map(e=>({path:new URL(e.name).pathname,start:Math.round(e.startTime),end:Math.round(e.responseEnd),
          encoded:e.encodedBodySize,transfer:e.transferSize,decoded:e.decodedBodySize}))
    }))
    const groups={}
    for(const r of doc.resources){
      const k=kind(r.path)
      const row=groups[k]??={count:0,encoded:0,decoded:0,first:r.start,end:0,throughReady:0,throughMap:0}
      row.count++
      row.encoded+=r.encoded??0
      row.decoded+=r.decoded??0
      row.end=Math.max(row.end,r.end)
      if(r.end<=doc.times.ready)row.throughReady+=r.encoded??0
      if(r.end<=doc.times.plots)row.throughMap+=r.encoded??0
    }
    doc.groups=groups
    report.documents.push(doc)
    return doc
  }
  let blocked=true
  const seen=Promise.withResolvers(),gate=Promise.withResolvers()
  const waitFor=k=>page.waitForFunction(k=>window.firstPlay?.[k]!=null,k)
  const touch=async k=>{
    const b=await id(k).boundingBox()
    if(!b)throw Error('missing '+k)
    assert.ok(b.x>=-.5&&b.y>=-.5&&b.x+b.width<=viewport.width+.5&&b.y+b.height<=viewport.height+.5,k+' offscreen')
    await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2)
  }
  page.on('pageerror',e=>report.errors.push(e.message))
  const openingAssets=report.openingAssets=[]
  page.on('request',r=>{
    const url=new URL(r.url())
    const file=url.pathname.split('/').pop().split('.')[0]
    if(url.origin===origin&&/^(ball|cat|dais|(button|object-lands|stretching|key-[a-z]+)-\d+)$/.test(file))
      openingAssets.push({file})
  })
  await context.routeWebSocket('**/*',socket=>socket.close())
  const policy=async url=>{
    if(url.origin!==origin){report.blocked.push(url.protocol);return 'block'}
    const match=(name.endsWith('Wasm')&&url.pathname.endsWith('.wasm'))||
      (name.endsWith('Cat')&&/\/scale\/cat\..*webp$/.test(url.pathname))||
      (name==='noJS'&&url.pathname.startsWith('/_expo/static/js/')&&url.pathname.endsWith('.js'))||
      (name==='noFace'&&(url.pathname.includes('/controls/')||url.pathname.includes('/games/locked.')))
    if(blocked&&match){
      report.faults.push(url.pathname)
      seen.resolve()
      if(name.startsWith('no'))return 'fail'
      await gate.promise
    }
    return 'pass'
  }
  await page.addInitScript(observe)
  if(mobile)await page.addInitScript(probe,{record:process.env.RECORD_OPENING==='1'})
  if(engine===chromium){
    // Playwright routes suppress /favicon.ico even when used as a visible splash image.
    // Filter at the network layer in Chromium to keep that request intact.
    const client=await context.newCDPSession(page)
    client.on('Fetch.requestPaused',async ({requestId,request})=>{
      const action=await policy(new URL(request.url))
      const pending=action==='fail'?client.send('Fetch.fulfillRequest',{requestId,responseCode:503,body:''}):
        action==='block'?client.send('Fetch.failRequest',{requestId,errorReason:'BlockedByClient'}):
        client.send('Fetch.continueRequest',{requestId})
      await pending.catch(e=>{if(!page.isClosed())report.errors.push(e.message)})
    })
    await client.send('Network.enable')
    await client.send('Fetch.enable',{patterns:[{urlPattern:'*'}]})
    if(mobile)await client.send('Network.emulateNetworkConditions',network)
  }else await context.route('**/*',async r=>{
    const action=await policy(new URL(r.request().url()))
    if(action==='block')return r.abort()
    if(action==='fail')return r.fulfill({status:503,body:''})
    return r.continue()
  })
  try{
    await page.goto(origin+'/',{waitUntil:'commit'})
    if(mobile){
      await page.waitForTimeout(950)
      await shot('one-second')
      await Promise.race([waitFor('ready'),page.waitForTimeout(5250)])
      if(!await page.evaluate(()=>window.firstPlay?.ready))await shot('six-seconds')
    }
    if(name.startsWith('slow')||name==='stallWasm'){
      await Promise.race([seen.promise,page.waitForTimeout(5000)])
      assert.ok(report.faults.length,'missing held request')
      if(name==='slowCat'){
        await waitFor('controls')
        assert.equal(await id('drop').getAttribute('aria-disabled'),'true')
        await touch('drop')
        assert.equal(await rounds(),0)
      }
      if(name==='stallWasm')await page.locator('#witlands-recovery button').waitFor({timeout:23000})
      else await page.waitForTimeout(2100)
      await shot('held')
      assert.equal(await rounds(),0)
      report.held=await page.evaluate(()=>({...firstPlay,textContent:document.body.innerText}))
      blocked=false
      gate.resolve()
    }
    if(name.startsWith('no')&&name!=='noFace'){
      const boot=name==='noWasm'||name==='noJS'
      await waitFor(boot?'rendererRetry':'artRetry')
      assert.ok(report.faults.length,'missing failed request')
      await shot('unavailable')
      assert.equal(await rounds(),0)
      blocked=false
      if(boot){
        await trace()
        await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#witlands-recovery button').tap()])
      }else await id('scale-art-retry').tap()
    }
    await waitFor('ready')
    assert.equal(await rounds(),0)
    assert.equal(await id('drop').getAttribute('aria-disabled')==='true',false)
    await shot('opening')
    await touch('size-plus')
    await waitFor('changed')
    const adjusted=await page.evaluate(()=>({...firstPlay}))
    assert.ok(+adjusted.adjusted>+adjusted.initial)
    await shot('adjusted')
    if(name==='noFace'){
      await page.waitForTimeout(550)
      await shot('face-missing')
      if(await id('button-face').count()){
        assert.ok(await id('drop').getByTestId('button-face').isVisible())
      }else assert.fail('drawn primary action is missing')
    }
    await id('drop').tap()
    await waitFor('reveal')
    await shot('reveal')
    await page.waitForTimeout(560)
    await shot('score')
    await waitFor('map')
    await shot('arriving')
    await waitFor('plots')
    await page.waitForTimeout(1280)
    await shot('map')
    if(name==='noFace'){
      // The lock is used on Play. A prefetch failure alone proves nothing.
      await id('tab-Play').tap()
      await id('pick-lockpick').tap()
      const icon=id('pick-lockpick').locator('[data-witlands-pending="games/locked"]')
      await icon.waitFor()
      await page.waitForFunction(()=>{
        const img=document.querySelector('[data-testid="pick-lockpick"] [data-witlands-pending="games/locked"] img')
        return img?.complete&&!img.naturalWidth
      })
      const fallback=await icon.evaluate(el=>{
        const {width,height}=el.getBoundingClientRect()
        return width>0&&height>0&&getComputedStyle(el).backgroundImage.includes('data:image/svg+xml')
          &&getComputedStyle(el.firstElementChild).visibility==='hidden'
      })
      assert.ok(fallback,'expected the drawn lock in place of the blocked miniature')
      await shot('lock-fallback')
      assert.ok(report.faults.length,'expected a real blocked control request')
      // Any control, icon or lock art that failed on screen must show its
      // drawn fallback. The lock is actually painted here in Play.
      const art=await page.evaluate(()=>[...document.querySelectorAll('img')].filter(i=>{
        const src=i.getAttribute('src')||'';const r=i.getBoundingClientRect()
        return /\/(controls|icons)\/|\/games\/locked\./.test(src)&&r.width>0&&r.height>0&&i.complete&&!i.naturalWidth
      }).map(i=>({file:(i.getAttribute('src')||'').split('/').pop(),pending:i.parentElement?.getAttribute('data-witlands-pending')||null})))
      report.brokenArt=art
      assert.ok(art.some(x=>x.pending==='games/locked'))
      assert.ok(art.every(x=>x.pending),'broken control art without fallback '+JSON.stringify(art))
      await id('tab-Map').tap()
      await id('plot-7').waitFor()
    }
    report.rounds=await rounds()
    assert.equal(report.rounds,1)
    assert.equal(await id('plot-7').getAttribute('aria-pressed'),'true')
    await id('score-6').tap()
    await page.waitForFunction(()=>document.querySelector('[data-testid=plot-6]')?.getAttribute('aria-pressed')==='true')
    assert.equal(await rounds(),1)
    report.selected=6
    const {times:t,groups,resources}=await trace()
    if(mobile){
      const events=await page.evaluate(()=>window.played)
      const hits=events.filter(e=>/^(button|stretching|object-lands|key-[a-z]+)-/.test(e.name))
      report.opening={empty:Math.min(t.ball,t.cat)-t.controls,artGap:t.ready-t.controls,
        images:resources.filter(r=>/\/(ball|cat|dais)\.[^.]+\.webp$/.test(r.path)),
        hits:hits.map(e=>[e.name,Math.round(e.at-t['size-pluspointerdown']),Math.round(e.at-t.droppointerdown)])}
      report.played=events.map(e=>({...e,at:Math.round(e.at)}))
      report.audio=resources.filter(r=>kind(r.path)==='audio').map(r=>({file:r.path.split('/').pop().split('.')[0],start:r.start,end:r.end}))
      console.log('opening',JSON.stringify(report.opening))
      if(process.env.RECORD_OPENING==='1'){
        const {b64,begin,end}=await page.evaluate(()=>window.stopMix())
        report.mix={begin,end}
        await writeFile(folder+'/opening.webm',Buffer.from(b64,'base64'))
      }
      if(process.env.STRICT_OPENING==='1'){
        // Judge delivery order and the running game's voices. A cold wall
        // clock threshold would be misleading on a shared build machine.
        const {images}=report.opening
        assert.equal(images.length,3)
        assert.ok(images.every(r=>r.encoded>0&&r.end<=t.controls),'scene arrived after controls')
        assert.equal(t.uncoveredPlayable,true,'first uncovered frame at '+t.uncovered+' ms was not playable')
        // Taps commit on click with their action contact: + is secondary (key-soft),
        // Lock is primary (key-primary). The landing follows acceptance by about 241 ms.
        const onTime=(name,at,late=120)=>hits.find(e=>e.name.startsWith(name+'-')&&e.at>=at-1&&e.at<at+late)
        const plus=onTime('key-soft',t['size-plusclick']),lock=onTime('key-primary',t.dropclick)
        const landing=onTime('object-lands',t.dropclick+240)
        assert.ok(plus,'missing + feedback (key-soft at click '+t['size-plusclick']+' ms)')
        assert.ok(lock,'missing Lock feedback (key-primary at click '+t.dropclick+' ms)')
        assert.ok(landing,'missing landing')
        // A voice heard on a gesture must have been delivered before that gesture.
        const arrived=name=>resources.find(r=>r.path.split('/').pop().split('.')[0]===name)?.end
        for(const [voice,gesture] of [[plus,t['size-pluspointerdown']],[lock,t.droppointerdown]])
          assert.ok(arrived(voice.name)<=gesture,voice.name+' arrived after its tap')
        const names=openingAssets.map(a=>a.file)
        assert.deepEqual(['ball','cat','dais'].map(n=>names.filter(x=>x===n).length),[1,1,1])
        assert.equal(new Set(names).size,names.length,'duplicate request for an opening asset')
        const audio=resources.filter(r=>kind(r.path)==='audio'&&r.start<t.map).map(r=>r.path)
        assert.equal(new Set(audio).size,audio.length,'duplicate audio request before the map')
      }
    }
    assert.ok(t.enabled>=Math.max(t.ball,t.cat))
    assert.ok(t['dropclick']&&t.reveal>=t['dropclick'])
    assert.deepEqual(report.errors,[])
    assert.deepEqual(report.blocked,[])
    report.milestones={ready:t.ready,change:t.changed-t['size-plusclick'],lock:t.dropclick,reveal:t.reveal-t.dropclick,
      map:t.map,plots:t.plots,mapGap:t.plots-t.map,encodedToReady:Object.values(groups).reduce((n,g)=>n+g.throughReady,0)}
    console.log('PASS',name,JSON.stringify(report.milestones))
    report.pass=true
  }catch(e){
    report.error=e.message.slice(0,480)
    await shot('failure').catch(()=>{})
    await trace().catch(()=>{})
    console.error(name,report.error,report.documents.at(-1)?.times)
    process.exitCode=1
  }finally{
    gate.resolve()
    await browser.close()
    await writeFile(folder+'/report.json',JSON.stringify(report,null,2))
  }
}
for(const name of selected)await run(name)
