// Real encoded responses plus recovery *before* React boots. Loopback export only.
import assert from 'node:assert/strict'
import {request} from 'node:http'
import {mkdir} from 'node:fs/promises'
import {gunzipSync,brotliDecompressSync} from 'node:zlib'
import {chromium,webkit} from 'playwright'

const root=process.env.GAME_URL
assert.match(root,/^http:\/\/127\.0\.0\.1:[0-9]+\/$/)
const dir='.cache/quality/startup/'+new URL(root).port
await mkdir(dir,{recursive:true})

function raw(path,accept,method='GET',range,extra={}){
  return new Promise((resolve,reject)=>{
    const headers={'accept-encoding':accept,...(range?{range}:{}),...extra}
    const req=request(root+path.slice(1),{method,headers},res=>{
      const chunks=[]
      res.on('data',chunk=>chunks.push(chunk))
      res.once('error',reject)
      res.once('end',()=>resolve({status:res.statusCode,headers:res.headers,body:Buffer.concat(chunks)}))
    })
    req.on('error',reject)
    req.setTimeout(12000,()=>req.destroy(Error('host timeout')))
    req.end()
  })
}
const index=await raw('/','br')
assert.equal(index.status,200)
assert.equal(index.headers['content-encoding'],undefined)
assert.equal(index.headers['cache-control'],'no-store')
assert.equal(index.headers.etag,undefined)
assert.equal((await raw('/','br','GET',null,{'if-none-match':'*'})).status,200)
const entry=index.body.toString().match(/<script src="(\/_expo\/static\/js\/web\/[^"]+\.js)"/)?.[1]
assert.ok(entry)
for(const path of [entry,'/canvaskit.wasm']){
  const original=await raw(path,'identity')
  assert.equal(original.status,200)
  assert.equal(original.headers.vary,'Accept-Encoding')
  const tag=original.headers.etag
  assert.ok(tag)
  assert.match(original.headers['cache-control'],path===entry?/immutable/:/no-cache/)
  const sizes={raw:original.body.length}
  for(const [accept,decode] of [['br',brotliDecompressSync],['gzip',gunzipSync]]){
    const result=await raw(path,accept)
    assert.equal(result.headers['content-encoding'],accept)
    assert.equal(+result.headers['content-length'],result.body.length)
    assert.deepEqual(decode(result.body),original.body)
    assert.ok(result.body.length<original.body.length)
    const head=await raw(path,accept,'HEAD')
    assert.equal(head.body.length,0)
    assert.equal(+head.headers['content-length'],result.body.length)
    assert.equal(head.headers['content-encoding'],accept)
    assert.notEqual(result.headers.etag,tag)
    assert.equal(result.headers.etag,head.headers.etag)
    for(const method of ['GET','HEAD']){
      const match=await raw(path,accept,method,null,{'if-none-match':tag+', W/'+result.headers.etag})
      assert.equal(match.status,304)
      assert.equal(match.body.length,0)
      assert.equal(match.headers.etag,result.headers.etag)
      assert.equal(match.headers.vary,'Accept-Encoding')
    }
    const mismatch=await raw(path,accept,'HEAD',null,{'if-none-match':tag})
    assert.equal(mismatch.status,200)
    sizes[accept]=result.body.length
  }
  const segment=await raw(path,'br','GET','bytes=3-81')
  assert.equal(segment.status,206)
  assert.equal(segment.headers.etag,tag)
  const current=await raw(path,'identity','GET','bytes=0-31',{'if-range':tag})
  assert.equal(current.status,206)
  assert.deepEqual(current.body,original.body.subarray(0,32))
  const changed=await raw(path,'identity','GET','bytes=0-31',{'if-range':'"old"'})
  assert.equal(changed.status,200)
  assert.deepEqual(changed.body,original.body)
  assert.equal((await raw(path,'br','GET',null,{'if-none-match':'*'})).status,304)
  assert.equal(segment.headers['content-encoding'],undefined)
  assert.deepEqual(segment.body,original.body.subarray(3,82))
  assert.equal((await raw(path,'*;q=0')).status,406)
  console.log(path,sizes)
}

for(const engine of [chromium,webkit]){
  const b=await engine.launch()
  try{
    for(const [locale,width,label] of [['sr',320,'Покушај поново'],['en',390,'Try again'],['bs',360,'Pokušaj ponovo'],['hr',430,'Pokušaj ponovno']]){
      const page=await b.newPage({locale,viewport:{width,height:width===320?568:844},hasTouch:true,isMobile:true})
      let fail=true,wasm=0
      await page.addInitScript(()=>{
        let seen=false
        const monitor=new MutationObserver(()=>{
          if(document.getElementById('first-light'))seen=true
          else if(seen){
            window.stageAtHandoff=!!document.getElementById('witlands-stage')
            monitor.disconnect()
          }
        })
        monitor.observe(document,{childList:true,subtree:true})
      })
      const errors=[]
      page.on('pageerror',e=>errors.push(e.message))
      // Count actual request starts. WebKit may cancel an in-flight request
      // at reload before it reaches the route callback.
      page.on('request',r=>{if(new URL(r.url()).pathname==='/canvaskit.wasm')wasm++})
      await page.route('**/*',r=>{
        const url=new URL(r.request().url())
        if(url.origin!==root.slice(0,-1))return r.abort()
        if(fail&&url.pathname===entry)return r.abort()
        if(url.pathname.includes('/interface/compass.')||url.pathname.includes('/controls/wing-gold.')||url.pathname.includes('/games/locked.')||
          url.pathname.includes('/icons/map.')||url.pathname.includes('/icons/back.')||
          url.pathname.includes('/icons/gear.'))return r.abort()
        return r.continue()
      })
      // Script failure can beat the asynchronous renderer cache lookup.
      // Exercise one cold renderer request on each side of the reload.
      const initialRenderer=page.waitForRequest(r=>new URL(r.url()).pathname==='/canvaskit.wasm',{timeout:7000})
      await page.goto(root,{waitUntil:'commit'})
      const button=page.locator('#witlands-recovery button')
      await button.waitFor({timeout:7000})
      assert.equal(await button.textContent(),label)
      await page.waitForFunction(()=>document.querySelector('#first-light img')?.naturalWidth===64)
      const proof=name=>page.screenshot({path:dir+'/'+engine.name()+'-'+locale+'-'+name+'.png'})
      await proof('retry')
      assert.equal(await page.evaluate(()=>localStorage.getItem('witlands.journey.2')),null)
      await initialRenderer
      assert.equal(wasm,1,'expected a single request before retry')
      fail=false
      await button.press('Enter')
      const drop=page.getByTestId('drop')
      await page.waitForFunction(()=>{
        const el=document.querySelector('[data-testid=drop]')
        return el&&el.getAttribute('aria-disabled')!=='true'&&!document.querySelector('#first-light')
      })
      assert.equal(await page.evaluate(()=>window.stageAtHandoff),true)
      const face=await drop.getByTestId('button-face').evaluate(el=>{
        const style=getComputedStyle(el.firstElementChild)
        return [style.backgroundColor,style.backgroundImage]
      })
      assert.equal(face[0],'rgb(255, 196, 72)')
      assert.match(face[1],/linear-gradient/)
      // The grip, button faces and symbols require no fetched texture.
      await page.getByTestId('ruler').waitFor()
      await proof('fallback')
      await drop.tap()
      await page.getByTestId('map').waitFor()
      await page.getByTestId('plot-7').waitFor()
      assert.equal(await page.locator('#witlands-recovery').count(),0)
      for(const key of ['first-lock','resource-banner','resource-scout','resource-gold','tab-icon-Map','tab-icon-Play','tab-icon-Hero','tab-icon-Crew']){
        const ok=await page.getByTestId(key).locator('img[src^="data:image/svg+xml,"]').evaluate(async el=>{
          await el.decode()
          return el.naturalWidth>0&&el.getBoundingClientRect().width>=20&&el.src.startsWith('data:image/svg+xml,')
        })
        assert.ok(ok,key)
      }
      assert.equal(await page.locator('[data-witlands-pending^="controls/"]').count(),0)
      await proof('arrival')
      assert.equal(wasm,2)
      assert.deepEqual(errors,[])
      console.log(engine.name(),locale,'localized boot retry, fallback controls and first capture passed')
      await page.close()
    }
  }finally{await b.close()}
}
