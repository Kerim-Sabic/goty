// Portable wire comparison: a raw local export host against an unpacked portable
// candidate. Loopback only, no build, no host launch, no extra origins.
// Usage: node tests/portable-wire.mjs <rawPort> <candidatePort> [pairs=3] [--dir <candidate web folder>] [--wire]
// Phase 1 checks every encoding, validator and range case on both hosts with raw HTTP.
// Phase 2 runs fresh, serial, throttled Chromium matched pairs (ABBA order) through a
// real first gesture to the first plotted map, then a warm reload for the renderer cache.
// Phase 3 repeats the wire checks on the media and scripts the browser actually fetched.
import http from 'node:http'
import zlib from 'node:zlib'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdir,writeFile,readdir} from 'node:fs/promises'
import {join,relative,sep} from 'node:path'
import {chromium} from 'playwright'

const args=process.argv.slice(2)
const flag=k=>{const i=args.indexOf(k);return i<0?undefined:args.splice(i,2)[1]}
const dirArg=flag('--dir')
const wireOnly=args.includes('--wire')&&args.splice(args.indexOf('--wire'),1)
const [rawPort,candPort,pairsArg='3']=args
for(const p of [rawPort,candPort]){assert.match(p??'',/^[1-9]\d{3,4}$/,'ports');assert.ok(+p<=65535)}
const pairs=+pairsArg
assert.ok(Number.isInteger(pairs)&&pairs>=1&&pairs<=8)
const hosts={raw:rawPort,candidate:candPort}
const out='.cache/quality/claude/renderer/portable-wire/'+rawPort+'-'+candPort+'-'+Date.now()
await mkdir(out,{recursive:true})
console.log(out)
const network={offline:false,latency:150,downloadThroughput:1_000_000,uploadThroughput:187_500}
const KIB64=64*1024
const report={hosts,network,wire:{},browser:[],checks:[],failures:[]}
const sha=b=>createHash('sha256').update(b).digest('base64url')
function check(ok,label){report.checks.push({ok:!!ok,label});if(!ok){report.failures.push(label);console.log('FAIL',label)}}

// Raw HTTP so nothing decodes or adds Accept-Encoding on our behalf.
function get(port,path,headers={},method='GET'){
  return new Promise((resolve,reject)=>{
    const req=http.request({host:'127.0.0.1',port,path,method,headers:{host:'127.0.0.1:'+port,...headers},agent:false},res=>{
      const chunks=[]
      res.on('data',c=>chunks.push(c))
      res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}))
      res.on('error',reject)
    })
    req.on('error',reject)
    req.setTimeout(60000,()=>req.destroy(Error('timeout '+path)))
    req.end()
  })
}
function decode(r){
  const e=r.headers['content-encoding']
  return e==='br'?zlib.brotliDecompressSync(r.body):e==='gzip'?zlib.gunzipSync(r.body):r.body
}
const compressible=p=>/\.(js|wasm|ttf)$/.test(p.split('?')[0])
const summary=r=>({status:r.status,encoding:r.headers['content-encoding']??null,length:+(r.headers['content-length']??-1),
  body:r.body.length,etag:r.headers.etag??null,vary:r.headers.vary??null,cache:r.headers['cache-control']??null,
  ranges:r.headers['accept-ranges']??null,range:r.headers['content-range']??null})

// Every case for one path on one host. Returns comparable facts.
async function probePath(port,path){
  const f={}
  const id=await get(port,path)
  f.identity={...summary(id),sha:sha(id.body),size:id.body.length,lf:sha(Buffer.from(id.body.toString('latin1').split(String.fromCharCode(13,10)).join(String.fromCharCode(10)),'latin1'))}
  if(id.status!==200)return f
  const size=id.body.length
  for(const [k,ae] of [['br','br'],['gzip','gzip'],['chrome','gzip, deflate, br, zstd'],['refuse','identity;q=0']]){
    const r=await get(port,path,{'accept-encoding':ae})
    f[k]={...summary(r),sha:r.status===200?sha(decode(r)):null}
  }
  const head=await get(port,path,{'accept-encoding':'br'},'HEAD')
  f.headBr={...summary(head)}
  // Conditional validators for each representation.
  for(const k of ['identity','br','gzip']){
    const tag=f[k].etag,ae=k==='identity'?{}:{'accept-encoding':k}
    if(!tag)continue
    const same=await get(port,path,{...ae,'if-none-match':tag})
    const weak=await get(port,path,{...ae,'if-none-match':'W/'+tag})
    const star=await get(port,path,{...ae,'if-none-match':'*'})
    const list=await get(port,path,{...ae,'if-none-match':'"nope", '+tag})
    f['ifNoneMatch_'+k]={same:summary(same),weak:weak.status,star:star.status,list:list.status}
  }
  if(f.br.etag&&f.identity.etag&&f.br.etag!==f.identity.etag){
    const cross=await get(port,path,{'accept-encoding':'br','if-none-match':f.identity.etag})
    f.crossTag={...summary(cross),sha:cross.status===200?sha(decode(cross)):null}
  }
  // Partial ranges are always identity bytes of the public file.
  const ranges={}
  for(const [k,h] of [['head','bytes=0-99'],['tail','bytes=100-'],['middle','bytes=4096-8191'],['inverted','bytes=5-2'],['past','bytes='+size+'-'],['multi','bytes=0-1,5-6']]){
    const r=await get(port,path,{'accept-encoding':'br, gzip',range:h})
    // A multi-range falls back to the whole representation: compare decoded bytes.
    ranges[k]={...summary(r),sha:sha(r.headers['content-encoding']?decode(r):r.body)}
  }
  const ifr=await get(port,path,{'accept-encoding':'br',range:'bytes=0-99','if-range':f.identity.etag})
  ranges.ifRangeIdentity={...summary(ifr),sha:sha(ifr.body)}
  if(f.br.etag){
    const ifb=await get(port,path,{'accept-encoding':'br',range:'bytes=0-99','if-range':f.br.etag})
    ranges.ifRangeEncoded={...summary(ifb),sha:ifb.status===200?sha(decode(ifb)):sha(ifb.body)}
  }
  f.ranges=ranges
  f.expect={head:sha(id.body.subarray(0,100)),tail:sha(id.body.subarray(100)),middle:sha(id.body.subarray(4096,8192))}
  return f
}

function hostChecks(name,path,f){
  const L=name+' '+path+': '
  const id=f.identity
  check(id.status===200,L+'identity 200')
  if(id.status!==200)return
  check(id.encoding===null,L+'identity has no Content-Encoding')
  check(id.length===id.size,L+'identity Content-Length matches bytes')
  const enc=compressible(path)
  for(const k of ['br','gzip','chrome']){
    check(f[k].status===200&&f[k].sha===id.sha,L+k+' decodes to the identity bytes')
    check(f[k].length===f[k].body,L+k+' Content-Length matches the body')
  }
  if(enc){
    check(f.br.encoding==='br',L+'br served as br')
    check(f.gzip.encoding==='gzip',L+'gzip served as gzip')
    check(f.chrome.encoding==='br',L+'browser header prefers br')
    check(/accept-encoding/i.test(f.br.vary??'')&&/accept-encoding/i.test(id.vary??''),L+'Vary: Accept-Encoding on every representation')
    check(new Set([id.etag,f.br.etag,f.gzip.etag]).size===3,L+'a distinct ETag per representation')
    // Only identity named, and refused: no acceptable coding (shared coding()).
    check(f.refuse.status===406,L+'identity;q=0 alone is 406')
  }else{
    for(const k of ['br','gzip','chrome'])check(f[k].encoding===null,L+k+' request gets stored bytes (already compressed or not listed)')
    check(f.br.etag===id.etag,L+'one ETag when there is one representation')
    check(f.br.ranges==='bytes',L+'stored bytes advertise byte ranges')
    check(f.refuse.status===200&&f.refuse.encoding===null,L+'identity;q=0 is ignored for stored bytes')
  }
  check(f.headBr.status===f.br.status&&f.headBr.encoding===f.br.encoding&&f.headBr.length===f.br.length&&f.headBr.etag===f.br.etag&&f.headBr.body===0,
    L+'HEAD matches GET headers with no body')
  for(const k of ['identity','br','gzip']){
    const c=f['ifNoneMatch_'+k]
    if(!c)continue
    check(c.same.status===304&&c.same.body===0,L+k+' If-None-Match 304 with no body')
    check(c.weak===304&&c.star===304&&c.list===304,L+k+' weak, * and list validators 304')
  }
  if(f.crossTag)check(f.crossTag.status===200&&f.crossTag.sha===id.sha,L+'identity tag does not validate the br body')
  const r=f.ranges
  check(r.head.status===206&&r.head.encoding===null&&r.head.range==='bytes 0-99/'+id.size&&r.head.sha===f.expect.head,L+'range head is identity bytes 0-99')
  check(r.tail.status===206&&r.tail.sha===f.expect.tail,L+'open range is the identity tail')
  if(id.size>8192)check(r.middle.status===206&&r.middle.sha===f.expect.middle,L+'middle range is identity bytes')
  check(r.inverted.status===416&&r.inverted.range==='bytes */'+id.size,L+'inverted range 416')
  check(r.past.status===416,L+'range past the end 416')
  check(r.ifRangeIdentity.status===206&&r.ifRangeIdentity.sha===f.expect.head,L+'If-Range with the identity tag keeps the range')
  if(r.ifRangeEncoded&&enc)check(r.ifRangeEncoded.status===200&&r.ifRangeEncoded.sha===id.sha,L+'If-Range with an encoded tag sends the full file')
}

// The candidate may change only encoded sizes and encoded tags.
function pairChecks(path,a,b){
  const L='pair '+path+': '
  if(a.identity.status!==200||b.identity.status!==200){check(a.identity.status===b.identity.status,L+'same status');return}
  // tools/pack.py already rewrites CRLF to LF in these public notices (not part of this change).
  if(normalized.has(path)&&a.identity.sha!==b.identity.sha){
    check(a.identity.lf===b.identity.lf,L+'identical after the existing pack.py CRLF to LF rewrite')
    report.normalized.push(path)
    for(const k of ['br','gzip','chrome','refuse'])check(a[k].status===b[k].status&&a[k].encoding===b[k].encoding,L+k+' same status and coding')
    return
  }
  check(a.identity.sha===b.identity.sha,L+'identical public bytes')
  check(a.identity.etag===b.identity.etag,L+'identical identity ETag')
  check(a.identity.cache===b.identity.cache&&a.br.cache===b.br.cache,L+'identical Cache-Control')
  check(a.identity.vary===b.identity.vary,L+'identical Vary')
  for(const k of ['br','gzip','chrome','refuse'])check(a[k].status===b[k].status&&a[k].encoding===b[k].encoding,L+k+' same status and coding')
  for(const k of Object.keys(a.ranges))check(a.ranges[k].status===b.ranges[k].status&&a.ranges[k].sha===b.ranges[k].sha&&a.ranges[k].range===b.ranges[k].range,L+'range '+k+' identical')
  if(compressible(path)){
    // Only CanvasKit and Expo JS of 64 KiB or more are precompressed; fonts keep the current path.
    const big=a.identity.size>=KIB64&&/\.(wasm|js)$/.test(path.split('?')[0])
    const row={identity:a.identity.size,rawBr:a.br.length,candidateBr:b.br.length,rawGzip:a.gzip.length,candidateGzip:b.gzip.length}
    if(big){
      check(b.br.length<a.br.length,L+'candidate br smaller for a file of 64 KiB or more ('+a.br.length+' -> '+b.br.length+')')
    }else check(b.br.length===a.br.length,L+'file outside the precompressed set keeps the current br ('+b.br.length+')')
    report.sizes[path]=row
  }
}

async function hidden(port,paths){
  const tried=[]
  for(const p of paths){
    const base=p.split('?')[0]
    for(const h of [base+'.br',base+'.gz',base+'.brotli',base+'%2ebr','/web'+base+'.br',base+'.br?v=1','/br'+base,'/_br'+base,'/.br'+base]){
      const r=await get(port,h,{'accept-encoding':'br'})
      tried.push({path:h,status:r.status})
      check(r.status===404||r.status===403,'port '+port+' '+h+' is not public ('+r.status+')')
    }
  }
  return tried
}

async function wire(paths,label){
  const section=report.wire[label]={}
  for(const path of paths){
    const a=await probePath(rawPort,path),b=await probePath(candPort,path)
    section[path]={raw:a,candidate:b}
    hostChecks('raw',path,a)
    hostChecks('candidate',path,b)
    pairChecks(path,a,b)
  }
}
report.sizes={}
report.normalized=[]
const normalized=new Set(['/','/index.html','/privacy.html','/delete-account.html','/notice.css'])

// Discover the public entry points from the raw index.
const index=(await get(rawPort,'/')).body.toString()
const candIndex=(await get(candPort,'/')).body.toString()
check(sha(Buffer.from(index))===sha(Buffer.from(candIndex)),'identical index.html')
const meta=/name="witlands-renderer" content="([^"]+)"/.exec(index)?.[1]
const candMeta=/name="witlands-renderer" content="([^"]+)"/.exec(candIndex)?.[1]
const entry=[...index.matchAll(/src="(\/_expo\/static\/js\/web\/[^"]+\.js)"/g)].map(m=>m[1])
assert.ok(entry.length,'entry bundle')
const entryBody=(await get(rawPort,entry[0])).body.toString()
const chunks=[...new Set(entryBody.match(/\/_expo\/static\/js\/web\/[A-Za-z0-9_.-]+\.js/g)??[])]
const wasm=(await get(rawPort,'/canvaskit.wasm')).body
check(meta&&meta===sha(wasm),'raw renderer meta is the identity digest of /canvaskit.wasm')
check(candMeta===meta,'candidate renderer meta unchanged')
report.renderer={meta,candMeta,bytes:wasm.length}
const fixed=['/canvaskit.wasm','/canvaskit.wasm?v='+meta,...entry,...chunks,'/pip.png','/favicon.ico','/notice.css','/privacy.html']
await wire(fixed,'fixed')
report.hidden={raw:await hidden(rawPort,['/canvaskit.wasm',entry[0]]),candidate:await hidden(candPort,['/canvaskit.wasm',entry[0],...chunks])}

// Any precompressed file that exists in the unpacked candidate must never be public.
if(dirArg){
  const files=[]
  const walk=async d=>{for(const e of await readdir(d,{withFileTypes:true})){const p=join(d,e.name);if(e.isDirectory())await walk(p);else files.push(p)}}
  await walk(dirArg)
  const extra=files.map(f=>'/'+relative(dirArg,f).split(sep).join('/')).filter(p=>/\.(br|gz|brotli)$/.test(p)||p.split('/').some(s=>s.startsWith('.')))
  report.hiddenOnDisk=[]
  for(const p of extra){
    const r=await get(candPort,encodeURI(p),{'accept-encoding':'br'})
    report.hiddenOnDisk.push({path:p,status:r.status})
    check(r.status===404||r.status===403,'candidate on-disk '+p+' is not public ('+r.status+')')
  }
  check(extra.length>0,'candidate folder holds precompressed files ('+extra.length+')')
}

// Browser runs -----------------------------------------------------------------
function observe(){
  performance.setResourceTimingBufferSize(4000)
  const t=window.wire={}
  const by=k=>document.querySelector('[data-testid="'+k+'"]')
  const mark=k=>{t[k]??=Math.round(performance.now())}
  const loaded=i=>i?.complete&&i.naturalWidth>0&&i.getBoundingClientRect().width>0
  for(const type of ['pointerdown','click'])document.addEventListener(type,e=>{
    const k=e.isTrusted&&e.target.closest('[data-testid]')?.dataset.testid
    if(k==='size-plus'||k==='drop')mark(k+'-'+type)
  },true)
  const tick=()=>{
    if(by('ruler')){
      mark('controls')
      const v=by('ruler').getAttribute('aria-valuenow')
      t.initial??=v
      if(t['size-plus-click']!=null&&v!==t.initial)mark('changed')
    }
    const lock=by('drop')
    if(lock&&lock.getAttribute('aria-disabled')!=='true'&&loaded(by('scale-target')?.querySelector('img'))&&loaded(by('scale-reference')?.querySelector('img')))mark('ready')
    if(by('scale-stamp'))mark('reveal')
    if(by('map'))mark('map')
    if(by('map')&&document.querySelectorAll('[data-testid^="plot-"]').length===14){mark('plots');return}
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
function rendererRecord(){
  return new Promise(resolve=>{
    const req=indexedDB.open('witlands-renderer',1)
    req.onerror=()=>resolve(null)
    req.onsuccess=()=>{
      const db=req.result
      try{
        const read=db.transaction('asset','readonly').objectStore('asset').get('/canvaskit.wasm')
        read.onsuccess=()=>{const v=read.result;db.close();resolve(v?{version:v.version,bytes:v.bytes?.byteLength}:null)}
        read.onerror=()=>{db.close();resolve(null)}
      }catch{db.close();resolve(null)}
    }
  })
}

async function run(side,order){
  const port=hosts[side],origin='http://127.0.0.1:'+port
  const browser=await chromium.launch()
  const row={side,order,port,version:browser.version(),errors:[],offOrigin:[]}
  try{
    const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block',locale:'en-US'})
    await context.routeWebSocket('**/*',s=>s.close())
    const page=await context.newPage()
    page.setDefaultTimeout(60000)
    page.on('pageerror',e=>row.errors.push(e.message))
    await page.addInitScript(observe)
    const cdp=await context.newCDPSession(page)
    const wireLog=new Map()
    let phase='cold'
    cdp.on('Network.requestWillBeSent',e=>{
      const u=new URL(e.request.url)
      if(u.protocol==='data:'||u.protocol==='blob:')return
      if(u.origin!==origin)row.offOrigin.push(u.href)
      wireLog.set(e.requestId,{phase,path:u.pathname+u.search,ae:e.request.headers['Accept-Encoding']??null})
    })
    cdp.on('Network.requestWillBeSentExtraInfo',e=>{const r=wireLog.get(e.requestId);if(r)r.ae=e.headers['accept-encoding']??e.headers['Accept-Encoding']??r.ae})
    cdp.on('Network.responseReceived',e=>{const r=wireLog.get(e.requestId);if(r){r.status=e.response.status;r.fromCache=e.response.fromDiskCache||e.response.fromServiceWorker
      r.encoding=Object.entries(e.response.headers).find(([k])=>k.toLowerCase()==='content-encoding')?.[1]??null}})
    cdp.on('Network.loadingFinished',e=>{const r=wireLog.get(e.requestId);if(r)r.wire=e.encodedDataLength})
    await cdp.send('Network.enable')
    await cdp.send('Network.emulateNetworkConditions',network)
    const id=k=>page.getByTestId(k)
    const wait=k=>page.waitForFunction(k=>window.wire?.[k]!=null,k)
    const tap=async k=>{
      const b=await id(k).boundingBox()
      assert.ok(b&&b.x>=-.5&&b.y>=-.5&&b.x+b.width<=390.5&&b.y+b.height<=844.5,k+' on screen')
      await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2)
    }
    await page.goto(origin+'/',{waitUntil:'commit'})
    await wait('ready')
    await tap('size-plus')
    await wait('changed')
    await tap('drop')
    await wait('plots')
    const cold=await page.evaluate(()=>({t:{...window.wire},res:performance.getEntriesByType('resource').map(e=>({path:new URL(e.name).pathname,
      end:Math.round(e.responseEnd),encoded:e.encodedBodySize,decoded:e.decodedBodySize}))}))
    row.times=cold.t
    const plots=cold.t.plots
    const coldLog=[...wireLog.values()].filter(r=>r.phase==='cold')
    row.requests=coldLog.length
    row.paths=coldLog.map(r=>r.path).sort()
    row.wireBytes=coldLog.reduce((s,r)=>s+(r.wire??0),0)
    const wasm=coldLog.filter(r=>r.path.startsWith('/canvaskit.wasm'))
    row.wasm=wasm.map(({path,ae,status,encoding,wire})=>({path,ae,status,encoding,wire}))
    const js=coldLog.filter(r=>r.path.endsWith('.js'))
    row.js={count:js.length,wire:js.reduce((s,r)=>s+(r.wire??0),0),encodings:[...new Set(js.map(r=>r.encoding))]}
    row.encodedThroughReady=cold.res.filter(r=>r.end<=cold.t.ready).reduce((s,r)=>s+r.encoded,0)
    row.encodedThroughPlots=cold.res.filter(r=>r.end<=plots).reduce((s,r)=>s+r.encoded,0)
    row.media=cold.res.filter(r=>/\.(webp|png|mp3|wav|ttf|woff2)$/.test(r.path)).map(r=>r.path)
    row.acceptEncoding=[...new Set(coldLog.map(r=>r.ae).filter(Boolean))]
    // Renderer cache after a successful first play, then a warm reload in the same profile.
    // remember() writes after a successful start; poll the real record, never a fixed sleep.
    for(let i=0;i<80&&!(row.saved=await page.evaluate(rendererRecord));i++)await page.waitForTimeout(250)
    phase='warm'
    await page.goto(origin+'/',{waitUntil:'commit'})
    // After the first round the game reopens on the map; wait for all plots.
    await wait('plots')
    row.warm={plots:(await page.evaluate(()=>window.wire.plots)),
      wasmRequests:[...wireLog.values()].filter(r=>r.phase==='warm'&&r.path.startsWith('/canvaskit.wasm')).length,
      wireBytes:[...wireLog.values()].filter(r=>r.phase==='warm').reduce((s,r)=>s+(r.wire??0),0)}
    await context.close()
  }finally{await browser.close()}
  return row
}

if(!wireOnly){
  const order=[]
  for(let i=0;i<pairs;i++)order.push(...(i%2?['candidate','raw']:['raw','candidate']))
  for(const [n,side] of order.entries()){
    const row=await run(side,n)
    report.browser.push(row)
    const L=side+' run '+n+': '
    console.log(side,n,JSON.stringify({ready:row.times.ready,plots:row.times.plots,wire:row.wireBytes,wasm:row.wasm.map(w=>w.encoding+' '+w.wire).join(' '),warm:row.warm.plots}))
    check(!row.errors.length,L+'no page errors '+row.errors.join('|'))
    check(!row.offOrigin.length,L+'no requests leave the local origin')
    check(row.wasm.length===1&&row.wasm[0].path==='/canvaskit.wasm?v='+meta&&row.wasm[0].status===200,L+'one versioned renderer request')
    check(row.saved?.version===meta&&row.saved?.bytes===wasm.length,L+'renderer cache holds the identity bytes under the public digest')
    check(row.warm.wasmRequests===0,L+'warm reload reads the renderer from the cache')
  }
  const sides=s=>report.browser.filter(r=>r.side===s)
  // No extra network requests: the candidate asks for the same public paths.
  const counts=rows=>rows.map(r=>r.requests)
  // The runtime picks sound takes at random, so audio compares by family (take number removed).
  // Every other path must match exactly, with the same multiplicity.
  const audio=p=>/\.(mp3|wav)$/.test(p)
  const family=p=>p.replace(/-\d+\.[0-9a-f]{32}\.(mp3|wav)$/,'')
  const fixedPaths=r=>r.paths.filter(p=>!audio(p)).join(' ')
  const families=r=>[...new Set(r.paths.filter(audio).map(family))].sort().join(' ')
  const base=sides('raw')[0]
  for(const r of report.browser){
    check(fixedPaths(r)===fixedPaths(base),r.side+' run '+r.order+' requests the same non-audio paths')
    check(families(r)===families(base),r.side+' run '+r.order+' requests the same sound families')
  }
  check(Math.max(...counts(sides('candidate')))<=Math.max(...counts(sides('raw'))),'no extra requests ('+counts(sides('raw'))+' vs '+counts(sides('candidate'))+')')
  const med=x=>{const s=[...x].sort((a,b)=>a-b);return s.length%2?s[s.length>>1]:(s[s.length/2-1]+s[s.length/2])/2}
  report.summary={}
  for(const s of ['raw','candidate']){
    const rows=sides(s)
    report.summary[s]={ready:med(rows.map(r=>r.times.ready)),changed:med(rows.map(r=>r.times.changed)),map:med(rows.map(r=>r.times.map)),
      plots:med(rows.map(r=>r.times.plots)),wireBytes:med(rows.map(r=>r.wireBytes)),wasmWire:med(rows.map(r=>r.wasm[0]?.wire??0)),
      jsWire:med(rows.map(r=>r.js.wire)),throughReady:med(rows.map(r=>r.encodedThroughReady)),warmPlots:med(rows.map(r=>r.warm.plots)),
      acceptEncoding:[...new Set(rows.flatMap(r=>r.acceptEncoding))],wasmEncoding:[...new Set(rows.map(r=>r.wasm[0]?.encoding))]}
  }
  // Matched pairs: the same pair index, opposite order on alternate pairs.
  report.pairs=[]
  for(let i=0;i<pairs;i++){
    const a=report.browser[2*i],b=report.browser[2*i+1]
    const raw=a.side==='raw'?a:b,cand=a.side==='raw'?b:a
    report.pairs.push({pair:i,first:a.side,readyDelta:cand.times.ready-raw.times.ready,plotsDelta:cand.times.plots-raw.times.plots,wireDelta:cand.wireBytes-raw.wireBytes})
  }
  check(report.summary.candidate.wasmWire<report.summary.raw.wasmWire,'candidate renderer downloads fewer bytes on the wire')
  console.log(JSON.stringify({summary:report.summary,pairs:report.pairs}))
  // Phase 3: the media and scripts first play actually used.
  const media=[...new Set(report.browser.flatMap(r=>r.media))]
  const pick=ext=>media.filter(p=>p.endsWith(ext)).slice(0,2)
  await wire([...pick('.webp'),...pick('.mp3'),...pick('.png'),...pick('.ttf'),...pick('.woff2')],'media')
}
report.passed=report.checks.filter(c=>c.ok).length
report.total=report.checks.length
await writeFile(out+'/report.json',JSON.stringify(report,null,1))
console.log((report.failures.length?'FAIL':'PASS')+' portable wire '+report.passed+'/'+report.total+' checks')
process.exitCode=report.failures.length?1:0
