// Cold, repeat and interrupted entry on real local builds. Keep the browser HTTP cache active.
// The observer is a forward proxy. No Playwright routes, asset fixtures, service worker or save injection.
import {chromium,webkit,devices} from 'playwright'
import {createServer,request} from 'node:http'
import {createHash} from 'node:crypto'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const [port='8427',previous='0',...profiles]=process.argv.slice(2)
const origin=p=>{
  assert.match(p,/^[1-9]\d{0,4}$/)
  assert.ok(+p<=65535)
  return 'http://127.0.0.1:'+p
}
const root=origin(port),older=previous==='0'?null:origin(previous)
const out='.cache/quality/amrudin/return-play/'+port+'-'+Date.now()+'-'+process.pid
const standard=['cache','warmWebkit','interrupt','webkit','cut','unavailable','stall']
const runs=profiles.length?profiles:[...standard,...(older?['swap']:[])]
assert.ok(runs.every(k=>standard.includes(k)||k==='bodyWebkit'||(k==='swap'&&older)))
await mkdir(out,{recursive:true})
console.log(out)

const atlas=/\/atlas\/(128|256)-6\..*\.webp$/
const script=/\/_expo\/static\/js\/web\/[^/]+\.js$/
const strict=process.env.RETURN_REQUIRE_FIXES==='1'
const headersOf=res=>({
  status:res.statusCode,encoding:res.headers['content-encoding']??'identity',
  bytes:Number(res.headers['content-length']??0),policy:res.headers['cache-control'],
  vary:res.headers.vary,etag:!!res.headers.etag,modified:!!res.headers['last-modified']
})

// Probe the served representation using raw HTTP, without automatic decompression or redirects.
function probe(source,path,method='GET',encoding='identity',extra={}){
  return new Promise((resolve,reject)=>{
    const q=request(source+path,{method,headers:{'Accept-Encoding':encoding,...extra}},res=>{
      const hash=createHash('sha256')
      let body=0
      res.on('data',chunk=>{hash.update(chunk);body+=chunk.length})
      res.on('error',reject)
      res.on('end',()=>resolve({method,path,encodingRequested:encoding,...headersOf(res),
        range:res.headers['content-range'],body,
        hash:body&&path!=='/'?hash.digest('hex'):undefined,
        validator:res.headers.etag?{'If-None-Match':res.headers.etag}:
          res.headers['last-modified']?{'If-Modified-Since':res.headers['last-modified']}:undefined}))
    })
    q.on('error',reject)
    q.setTimeout(10000,()=>q.destroy(new Error('probe timeout')))
    q.end()
  })
}
async function policies(network){
  const bundle=network.find(e=>script.test(e.path)).path
  const terrain=network.find(e=>atlas.test(e.path)).path
  const checks=[]
  for(const path of ['/',bundle,'/canvaskit.wasm',terrain]){
    const head=await probe(root,path,'HEAD','br')
    checks.push(head)
    if(path==='/')continue
    const match=head.validator??{'If-None-Match':'*'}
    for(const method of ['HEAD','GET']){
      const conditional=await probe(root,path,method,'br',match)
      checks.push({...conditional,condition:head.validator?'validator':'wildcard'})
    }
    if(head.validator){
      checks.push({...await probe(root,path,'GET','br',{'If-None-Match':'*'}),condition:'wildcard'})
      checks.push({...await probe(root,path,'GET','br',{'If-None-Match':'"other-build"'}),condition:'miss'})
    }
    for(const enc of ['br','gzip','identity'])checks.push(await probe(root,path,'GET',enc))
    const part=await probe(root,path,'GET','identity',{Range:'bytes=0-63'})
    checks.push(part)
    assert.equal(part.status,206)
    assert.equal(part.body,64)
  }
  for(const path of ['/sw.js','/service-worker.js'])checks.push(await probe(root,path,'HEAD'))
  return checks.map(({validator,...rest})=>rest)
}
async function compareBuilds(visits){
  const before=visits.played,after=visits.return
  assert.notEqual(before.script,after.script,'supply two distinct local bundles')
  assert.equal(visits.reload.script,after.script)
  const paths=new Set(before.assets.map(a=>a.path))
  const shared=[...new Set(after.assets.filter(e=>paths.has(e.path)&&/\.(wasm|webp|png|ico|ttf|mp3|js)$/.test(e.path)).map(a=>a.path))]
  const changed=[]
  for(const path of shared){
    const a=await probe(older,path),b=await probe(root,path)
    if(a.status!==200||b.status!==200||a.hash!==b.hash)changed.push(path)
  }
  return {before:before.script,after:after.script,shared:shared.length,changed}
}
function totals(rows){
  const counts={}
  for(const e of rows){
    const key=script.test(e.path)?'js':e.path.endsWith('.wasm')?'wasm':e.path.endsWith('.mp3')?'audio':
      e.path.includes('/atlas/')?'terrain':'other'
    counts[key]=(counts[key]??0)+e.body
  }
  return {requests:rows.length,body:Object.values(counts).reduce((n,x)=>n+x,0),counts,
    conditional:rows.filter(e=>e.conditional).length,ranges:rows.filter(e=>e.range).length}
}

// Only the two named origins can supply bytes. Do not retain request headers,
// query strings, guest IDs, cookies, API payloads, storage or response bodies.
function relay(state){
  const server=createServer(async (req,res)=>{
    let url
    try{url=new URL(req.url)}catch{}
    if(url?.origin!==root||req.headers.host!==url.host||!['GET','HEAD','POST'].includes(req.method)){
      res.writeHead(403).end()
      return
    }
    const path=url.pathname,source=state.source
    const entry={path,method:req.method,phase:state.phase,port:new URL(source).port,
      conditional:!!(req.headers['if-none-match']||req.headers['if-modified-since']),
      range:!!req.headers.range,ifRange:!!req.headers['if-range'],body:0}
    state.network.push(entry)
    const fault=atlas.test(path)?state.fault:null
    if(fault){
      entry.fault=fault.kind
      if(fault.kind==='hold')await Promise.race([fault.release.promise,new Promise(resolve=>res.once('close',resolve))])
      if(res.destroyed)return
      if(fault.kind==='unavailable'){
        entry.status=503
        res.writeHead(503,{'Cache-Control':'no-store'}).end()
        return
      }
    }
    const headers={...req.headers,host:new URL(source).host}
    if(headers.origin===root)headers.origin=source
    delete headers['proxy-connection']
    const upstream=request(source+path+url.search,{method:req.method,headers},reply=>{
      Object.assign(entry,headersOf(reply))
      res.writeHead(reply.statusCode,reply.headers)
      reply.on('error',()=>res.destroy())
      if(fault?.kind==='cut'||fault?.kind==='body'){
        reply.once('data',chunk=>{
          reply.pause()
          const start=chunk.subarray(0,Math.min(chunk.length,1024))
          entry.heldBytes=entry.body=start.length
          res.write(start,()=>{
            if(fault.kind==='cut'){res.destroy();reply.destroy();return}
            fault.release.promise.then(()=>{
              if(res.destroyed)return
              entry.body+=chunk.length-start.length
              res.write(chunk.subarray(start.length))
              reply.on('data',rest=>{entry.body+=rest.length})
              reply.pipe(res)
            })
          })
        })
        return
      }
      reply.on('data',chunk=>{entry.body+=chunk.length})
      reply.pipe(res)
    })
    res.once('close',()=>{if(!res.writableFinished)upstream.destroy()})
    upstream.on('error',()=>res.destroy())
    req.pipe(upstream)
  })
  server.on('connect',(_,socket)=>socket.destroy())
  return server
}

// Resource timing describes cache reads too. The relay counts only responses that crossed it.
function watch(){
  performance.setResourceTimingBufferSize(3000)
  const marks=window.arrival={early:0}
  const by=k=>document.querySelector('[data-testid="'+k+'"]')
  const mark=k=>{marks[k]??=Math.round(performance.now())}
  // Observe real request/transaction boundaries. Never retain the renderer
  // or inspect a game save, receipt, or other database.
  const open=IDBFactory.prototype.open
  IDBFactory.prototype.open=function(name,...args){
    const req=open.call(this,name,...args)
    if(name==='witlands-renderer'){
      mark('dbOpen')
      req.addEventListener('success',()=>mark('dbReady'))
    }
    return req
  }
  const get=IDBObjectStore.prototype.get
  IDBObjectStore.prototype.get=function(key){
    const req=get.call(this,key)
    if(this.transaction.db.name==='witlands-renderer'&&key==='/canvaskit.wasm'){
      mark('dbRead')
      req.addEventListener('success',()=>mark(req.result?'dbHit':'dbEmpty'))
      this.transaction.addEventListener('complete',()=>mark('dbComplete'))
    }
    return req
  }
  if(globalThis.crypto?.subtle){
    const digest=crypto.subtle.digest.bind(crypto.subtle)
    crypto.subtle.digest=function(algorithm,bytes){
      const result=digest(algorithm,bytes)
      if(algorithm==='SHA-256'&&bytes.byteLength>1000000){
        mark('digest')
        result.then(()=>mark('digestDone'),()=>mark('digestError'))
      }
      return result
    }
  }
  const fetch=window.fetch
  window.fetch=function(input,...args){
    if(typeof input==='string'&&input.startsWith('/canvaskit.wasm'))mark('rendererNetwork')
    return fetch.call(this,input,...args)
  }
  const sample=()=>{
    if(by('map')){
      mark('map')
      const plots=document.querySelectorAll('[data-testid^="plot-"]')
      const attack=by('attack')
      if(by('first-terrain')?.dataset.painted)mark('preview')
      if(by('island-loading'))mark('loading')
      if(by('island-retry'))mark('retry')
      if(plots.length===14)mark('plots')
      const score=by('score-7')
      if(score){
        mark('score')
        const box=score.getBoundingClientRect()
        if(score.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))){
          mark('target')
          if(!score.innerText.trim()||!score.checkVisibility({opacityProperty:true,visibilityProperty:true}))mark('invisible')
        }
      }
      if(attack&&attack.getAttribute('aria-disabled')!=='true')mark('enabled')
      if(!plots.length&&(by('score-7')||(attack&&attack.getAttribute('aria-disabled')!=='true')))marks.early++
      if(marks.plots&&marks.enabled)return
    }
    requestAnimationFrame(sample)
  }
  requestAnimationFrame(sample)
}
async function snapshot(page){
  return page.evaluate(async()=>{
    const by=k=>document.querySelector('[data-testid="'+k+'"]')
    const sw=navigator.serviceWorker
    const save=JSON.parse(localStorage.getItem('witlands.journey.2'))?.save
    const assets=performance.getEntriesByType('resource').filter(e=>e.name.startsWith(location.origin+'/'))
      .map(e=>({path:new URL(e.name).pathname,transfer:e.transferSize,encoded:e.encodedBodySize,
        end:Math.round(e.responseEnd),worker:e.workerStart>0}))
    const score=by('score-7')
    const rect=score?.getBoundingClientRect()
    return {elapsed:Math.round(performance.now()),marks:{...window.arrival},assets,
      rounds:save?.rounds??0,plots:document.querySelectorAll('[data-testid^="plot-"]').length,
      scores:document.querySelectorAll('[data-testid^="score-"]').length,
      loading:by('island-loading')?.getAttribute('aria-live')??null,
      retry:!!by('island-retry'),
      hit:!!rect&&score.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)),
      home:Number(score?.innerText.match(/\d+/)?.[0]??0),
      enabled:!!by('attack')&&by('attack').getAttribute('aria-disabled')!=='true',
      sw:sw?{registered:(await sw.getRegistrations()).length,controlled:!!sw.controller}:null,
      script:[...document.scripts].find(e=>e.src)?.src.split('/').pop()}
  })
}
async function journey(profile){
  const dir=out+'/'+profile
  await mkdir(dir)
  const ios=['webkit','warmWebkit','bodyWebkit'].includes(profile),swap=profile==='swap'
  const stalledProfile=profile==='stall'||profile==='bodyWebkit'
  const state={phase:'first',source:swap?older:root,network:[]}
  const result={profile,network:state.network,visits:{},errors:[]}
  const server=relay(state)
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
  let browser,page
  const id=k=>page.getByTestId(k)
  const take=async label=>{
    const v=await snapshot(page)
    result.visits[label]=v
    await page.screenshot({path:dir+'/'+label+'.png',scale:'css',timeout:5000})
    console.log(profile,label,v.rounds,v.home,v.plots,v.scores,v.enabled,v.marks)
    return v
  }
  const open=async()=>{
    page=await context.newPage()
    page.on('pageerror',e=>result.errors.push(e.name))
    await page.goto(root+'/',{waitUntil:'commit'})
  }
  const ready=async label=>{
    await id('plot-7').waitFor()
    await page.waitForFunction(()=>window.arrival?.enabled)
    if(label==='played'&&state.phase==='first')await page.waitForTimeout(1250)
    const v=await take(label)
    assert.equal(v.rounds,1)
    assert.equal(v.plots,14)
    assert.equal(v.marks.early,0,'attack or score before plots')
    assert.equal(v.marks.invisible,undefined,'home score clickable before visible')
    assert.equal(v.retry,false)
    assert.equal(v.loading,null)
    assert.ok(v.hit&&v.enabled&&v.home>0,'home score center and primary must be live')
    assert.equal(v.home,62,'23 cm opening score was lost')
    return v
  }
  const held=async label=>{
    await id('map').waitFor()
    await page.waitForTimeout(950)
    const v=await take(label)
    assert.equal(v.rounds,1)
    assert.equal(v.scores+v.plots,0)
    assert.equal(v.enabled,false)
    if(strict&&label!=='error')assert.equal(v.loading,'polite')
    assert.ok(state.network.some(e=>e.phase===state.phase&&e.fault),'no gated request')
    const b=await id('attack').boundingBox()
    await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2)
    await id('map').waitFor()
  }
  let context
  try{
    browser=await (ios?webkit:chromium).launch({proxy:{server:'http://127.0.0.1:'+server.address().port,bypass:'<-loopback>'}})
    result.version=browser.version()
    context=await browser.newContext({...(ios?devices['iPhone SE']:{viewport:{width:390,height:844},isMobile:true,hasTouch:true}),locale:'en-US'})
    context.setDefaultTimeout(10000)
    await context.addInitScript(watch)
    const gated=!['swap','cache','warmWebkit'].includes(profile)
    if(gated)state.fault={kind:'hold',release:Promise.withResolvers()}
    await open()
    await id('size-plus').tap()
    await page.waitForFunction(()=>document.querySelector('[data-testid=ruler]')?.getAttribute('aria-valuenow')==='23')
    await id('drop').tap()
    await id('scale-stamp').waitFor()
    await id('map').waitFor()
    assert.ok(state.network.some(e=>e.path==='/'),'loopback proxy did not see HTML')
    if(gated){
      await held('captured')
      // Keep the first navigation incomplete while the saved guest reloads.
      const first=state.fault
      state.phase='resume'
      const fails=['cut','unavailable'].includes(profile)
      state.fault=fails?{kind:profile}:{kind:profile==='bodyWebkit'?'body':'hold',release:Promise.withResolvers()}
      await page.reload({waitUntil:'commit'})
      first.release.resolve()
      if(fails){
        await id('island-retry').waitFor()
        await held('error')
        state.fault=null
        state.phase='retry'
        await id('island-retry').tap()
      }else{
        await held('returning')
        if(stalledProfile){
          await id('island-retry').waitFor({timeout:19000}).catch(e=>{
            if(e.name!=='TimeoutError')throw e
          })
          const stalled=await take('stalled')
          if(profile==='bodyWebkit')assert.ok(state.network.some(e=>e.fault==='body'&&e.body===1024))
          result.pendingMs=stalled.elapsed-stalled.marks.map
          // The locator can see the control before the next animation-frame sample.
          result.offeredRetry=stalled.retry
          if(!result.offeredRetry)console.warn('No pending terrain retry after',result.pendingMs,'ms')
        }
        // A timed-out transfer may remain open in the browser. Require retry
        // to succeed even while the old connection is still stalled.
        const pending=state.fault
        state.fault=null
        if(result.offeredRetry){
          state.phase='retry'
          try{
            await id('island-retry').tap()
            await id('plot-7').waitFor()
          }finally{pending.release.resolve()}
        }else pending.release.resolve()
      }
      await ready('played')
    }else{
      await ready('played')
      await page.close()
      state.source=root
      state.phase='return'
      await open()
      await ready('return')
      state.phase='reload'
      await page.reload({waitUntil:'commit'})
      await ready('reload')
    }
    if(profile==='cache'){
      result.policies=await policies(state.network)
      if(strict){
        assert.equal(result.policies.filter(p=>p.condition==='validator').length,6)
        for(const p of result.policies.filter(e=>e.condition)){
          assert.equal(p.status,p.condition==='miss'?200:304,p.path)
          if(p.status===304)assert.equal(p.body,0)
        }
      }
    }
    if(process.env.RETURN_REQUIRE_RENDERER==='1'&&['warmWebkit','cache'].includes(profile)){
      const gets=state.network.filter(e=>e.method==='GET'&&e.path.endsWith('.wasm')&&e.body>0)
      assert.deepEqual(gets.map(e=>e.phase),['first'],'renderer was downloaded again')
    }
    if(swap){
      result.builds=await compareBuilds(result.visits)
      assert.ok(state.network.some(e=>e.phase==='return'&&script.test(e.path)&&e.path.endsWith(result.builds.after)))
    }
    state.phase='controls'
    await id('score-6').tap()
    await page.waitForFunction(()=>document.querySelector('[data-testid=plot-6]')?.getAttribute('aria-pressed')==='true')
    assert.equal((await snapshot(page)).rounds,1)
    await id('score-7').tap()
    await page.waitForFunction(()=>document.querySelector('[data-testid=plot-7]')?.getAttribute('aria-pressed')==='true')
    await id('attack').tap()
    await id('ruler').waitFor()
    assert.equal((await snapshot(page)).rounds,1)
    result.replay=true
    if(strict&&stalledProfile)assert.ok(result.offeredRetry&&result.pendingMs<15000,'bounded retry absent')
    assert.deepEqual(result.errors,[])
    result.pass=true
  }catch(e){
    result.error=e.message.split('\n')[0].replace(/https?:\S+/g,'[url]').slice(0,120)
    console.error(profile,result.error)
    await take('failure').catch(()=>{})
    process.exitCode=1
  }finally{
    state.fault?.release?.resolve()
    await browser?.close()
    server.closeAllConnections()
    server.close()
    result.totals={}
    for(const phase of new Set(state.network.map(e=>e.phase))){
      const requests=state.network.filter(e=>e.phase===phase)
      result.totals[phase]=totals(requests)
    }
    console.log(profile,result.pass?'PASS':'FAIL',Object.values(result.totals).map(e=>e.body))
    await writeFile(dir+'/report.json',JSON.stringify(result,null,2))
  }
}
for(const profile of runs)await journey(profile)
