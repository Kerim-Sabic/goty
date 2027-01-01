// Cold local web export, ordinary guest, no saved fixture, query or gameplay shortcut.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {probe} from './playback-probe.mjs'

const [port='8418',...requested]=process.argv.slice(2)
assert.match(port,/^[1-9]\d{0,4}$/)
assert.ok(+port<=65535)
const origin='http://127.0.0.1:'+port
const dir=(requested.length===1&&requested[0]==='noFace'?'.cache/quality/cipher/first-play/':'.cache/quality/amrudin/first-play/')+port+'-'+Date.now()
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
    const holdArt=name==='noFace'&&port!=='8692'&&/\/games\/(miniatures|display-vault)\./.test(url.pathname)
    const match=(name.endsWith('Wasm')&&url.pathname.endsWith('.wasm'))||
      (name.endsWith('Cat')&&/\/scale\/cat\..*webp$/.test(url.pathname))||
      (name==='noJS'&&url.pathname.startsWith('/_expo/static/js/')&&url.pathname.endsWith('.js'))||
      (name==='noFace'&&(url.pathname.includes('/controls/')||holdArt||url.pathname.includes('/icons/map.')||
        (port==='8692'&&['games/locked','games/miniatures','games/display-vault','icons/map'].some(path=>url.pathname.includes('/'+path+'.')))))
    if(blocked&&match){
      report.faults.push(url.pathname)
      seen.resolve()
      if(holdArt)await gate.promise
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
      const action=name==='noFace'&&request.method!=='GET'?'block':await policy(new URL(request.url))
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
      // 8692 still renders individual brass dials. New exports use a sheet
      // for seven pickers and a separate image for the large vault.
      const legacy=port==='8692'
      const props={nobody:'icons/hand',scale:'scale/cat',touchdown:'games/parachute',
        lasso:'games/rope',line:'games/chalk',perfect:'games/stopwatch',top:'games/scales'}
      const vault='img[src^="data:image/svg+xml"]'
      const reference=await id('first-lock').locator(vault).getAttribute('src')
      const failed=path=>assert.ok(report.faults.some(s=>s.includes('/'+path+'.')),'missing fault '+path)
      const checkBroken=async()=>{
        const art=await page.evaluate(()=>[...document.images].filter(i=>{
          const r=i.getBoundingClientRect()
          return /\/(controls|icons)\/|\/games\/locked\./.test(i.src)&&r.width>0&&r.height>0&&i.complete&&!i.naturalWidth
        }).map(i=>({file:i.src.split('/').pop(),pending:i.parentElement?.getAttribute('data-witlands-pending')||null})))
        report.brokenArt.push(...art)
        assert.ok(art.every(x=>x.pending),'broken control art without fallback '+JSON.stringify(art))
      }
      report.brokenArt=[]
      const drawn=async (parent,asset)=>{
        const el=id(parent).locator('[data-witlands-pending="'+asset+'"]').first()
        await el.waitFor()
        await page.waitForFunction(e=>{
          const img=e.querySelector('img')
          return img?.complete&&!img.naturalWidth
        },await el.elementHandle())
        failed(asset)
        assert.ok(await el.evaluate(e=>getComputedStyle(e).backgroundImage.includes('data:image/svg+xml')
          &&getComputedStyle(e.querySelector('img')).visibility==='hidden'),asset+' missing drawn fallback')
        assert.ok(await el.isVisible(),asset+' fallback hidden')
      }
      // Check each frame against the pixels under the real button, including
      // RN Web's painted background beside its invisible decoder image.
      async function stripPixels(pending){
        const png=(await page.screenshot()).toString('base64')
        const samples=await page.evaluate(async ({png,props,pending})=>{
          const shot=new Image()
          shot.src='data:image/png;base64,'+png
          await shot.decode()
          const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
          canvas.width=canvas.height=24
          const crop=(img,x,y,w,h)=>{
            ctx.clearRect(0,0,24,24)
            ctx.drawImage(img,x,y,w,h,0,0,24,24)
            return ctx.getImageData(0,0,24,24).data
          }
          return Object.entries(props).map(([game,path],index)=>{
            const button=document.querySelector('[data-testid="pick-'+game+'"]')
            const images=[...button.querySelectorAll('img')]
            const backup=images.find(i=>i.src.startsWith('data:image/webp'))
            const img=pending?backup:images.find(i=>i.src.includes('/'+path+'.'))
            if(!img?.naturalWidth||(!pending&&backup))throw Error(game+' wrong strip source')
            if(pending&&(img.naturalWidth!==108||img.naturalHeight!==108))throw Error(game+' wrong sheet size')
            const box=(pending?img.parentElement.parentElement:img.parentElement).getBoundingClientRect()
            const expected=pending?crop(img,index%3*36,Math.floor(index/3)*36,36,36):
              crop(img,0,0,img.naturalWidth,img.naturalHeight)
            const actual=crop(shot,box.x,box.y,box.width,box.height)
            let ink=0,matched=0
            for(let i=0;i<expected.length;i+=4){
              if(expected[i+3]<220)continue
              ink++
              if([0,1,2].every(k=>Math.abs(expected[i+k]-actual[i+k])<=60))matched++
            }
            return {game,ink,matched}
          })
        },{png,props,pending})
        if(pending)(report.pendingPixels??=[]).push(samples)
        else report.fullPixels=samples
        for(const s of samples)assert.ok(s.ink>=30&&s.matched>s.ink*.65,'unpainted picker '+JSON.stringify(s))
      }
      if(await id('network-notice').isVisible())await id('network-notice').tap()
      await id('tab-Play').tap()
      if(!legacy){
        // Exercise a sheet-backed hit area while the request is still held.
        const line=id('pick-line')
        await line.locator('img[src*="/games/miniatures."]').waitFor({state:'attached'})
        await line.tap()
        assert.equal(await line.getAttribute('aria-pressed'),'true')
        assert.equal(await id('play-title').innerText(),'One Line')
        await shot('sheet-pending')
        await stripPixels(true)
      }
      await id('pick-lockpick').tap()
      assert.equal(await id('pick-lockpick').getAttribute('aria-pressed'),'true')
      assert.equal(await id('play-title').innerText(),'Lockpick')
      // Compare opaque pixels of the inline artwork to the actual screenshot.
      // A decoded but hidden, covered or empty image is not sufficient.
      async function painted(parent){
        const img=id(parent).locator(vault)
        await img.waitFor()
        assert.equal(await img.getAttribute('src')===reference,true,parent+' must use the inline map vault')
        const png=await img.screenshot()
        const sample=await img.evaluate(async (el,base64)=>{
          await el.decode()
          const shot=new Image()
          shot.src='data:image/png;base64,'+base64
          await shot.decode()
          const c=document.createElement('canvas'),ctx=c.getContext('2d')
          c.width=shot.width;c.height=shot.height
          function pixels(source){
            ctx.drawImage(source,0,0,c.width,c.height)
            return ctx.getImageData(0,0,c.width,c.height).data
          }
          const expected=pixels(el),actual=pixels(shot)
          let opaque=0,matched=0
          for(let i=0;i<expected.length;i+=4){
            if(expected[i+3]<250)continue
            opaque++
            if([0,1,2].every(k=>Math.abs(expected[i+k]-actual[i+k])<=30))matched++
          }
          return {width:c.width,height:c.height,opaque,matched}
        },png.toString('base64'))
        report[parent]=sample
        assert.ok(sample.width>=24&&sample.opaque>sample.width*sample.height*.3&&sample.matched>sample.opaque*.85,
          parent+' vault not painted '+JSON.stringify(sample))
      }
      await painted('pick-lockpick')
      if(legacy)await drawn('play-preview','games/locked')
      else{
        // Release only after the sheet is in the seven real picker slots.
        // Let the wheels load normally so a missing dial cannot explain the fallback.
        for(const game of Object.keys(props))
          await id('pick-'+game).locator('img[src*="/games/miniatures."]').waitFor({state:'attached'})
        await id('preview-pieces').locator('img[src*="/games/display-vault."]').waitFor({state:'attached'})
        assert.equal(await id('preview-pieces').evaluate(el=>getComputedStyle(el).opacity),'0')
        await shot('vault-pending')
        await stripPixels(true)
        const failures=['games/display-vault','games/miniatures'].map(path=>
          page.waitForResponse(r=>r.status()===503&&r.url().includes('/'+path+'.')))
        gate.resolve()
        report.failedPlayArt=(await Promise.all(failures)).map(r=>[new URL(r.url()).pathname,r.status()])
        await painted('preview-symbol')
        assert.equal(await id('preview-pieces').evaluate(el=>getComputedStyle(el).opacity),'0')
      }
      assert.ok(report.faults.length,'expected a real blocked control request')
      await checkBroken()
      if(legacy)assert.ok(report.brokenArt.some(x=>x.pending==='games/locked'))
      // The resource must belong to the actual picker, not a prefetch or stage.
      report.fullArt=[]
      for(const [game,file] of Object.entries(props)){
        const icon=id('pick-'+game).locator('img[src*="/'+file+'."]')
        await icon.waitFor({state:'attached'})
        await icon.evaluate(img=>img.decode())
        assert.ok(await icon.evaluate(img=>{
          // RN Web uses a zero-opacity decoder beside a painted background.
          return img.naturalWidth>0&&[...img.parentElement.children].some(node=>{
            const r=node.getBoundingClientRect()
            return (node===img||getComputedStyle(node).backgroundImage.includes(img.src))&&
              r.width>0&&r.height>0&&node.checkVisibility({opacityProperty:true,visibilityProperty:true})
          })
        }),game+' missing full art')
        report.fullArt.push(game)
      }
      await shot('lock-fallback')
      await stripPixels(false)
      await id('pick-line').tap()
      assert.equal(await id('pick-line').getAttribute('aria-pressed'),'true')
      assert.equal(await id('play-title').innerText(),'One Line')
      // Atlas still uses a network icon and the original CSS silhouette.
      await id('tab-Hero').tap()
      await drawn('atlas','icons/map')
      await checkBroken()
      assert.ok(report.brokenArt.some(x=>x.pending==='icons/map'))
      await shot('atlas-fallback')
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
