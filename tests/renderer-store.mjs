// Loopback only. Every case has a disposable browser profile and no accounts.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {chromium,webkit} from 'playwright'

const root=process.env.GAME_URL
assert.match(root,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const key='/canvaskit.wasm'
const body=Buffer.from(await (await fetch(new URL(key,root))).arrayBuffer())
const version=createHash('sha256').update(body).digest('base64url')

// Corrupt only the one renderer record in the private test context.
function record(change){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('witlands-renderer',1)
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>{
      const db=req.result
      const tx=db.transaction('asset',change?'readwrite':'readonly')
      const store=tx.objectStore('asset')
      const read=store.get('/canvaskit.wasm')
      const count=store.count()
      read.onsuccess=()=>{
        const saved=read.result
        if(!saved||!change)return
        if(change==='stale')saved.version='older'
        if(change==='corrupt')saved.bytes=new ArrayBuffer(16)
        store.put(saved,'/canvaskit.wasm')
      }
      tx.oncomplete=()=>{
        const item=read.result
        resolve(item&&[count.result,Object.keys(item).sort(),item.version,item.bytes.byteLength])
      }
      tx.onabort=()=>reject(tx.error)
      db.close()
    }
  })
}

for(const engine of [chromium,webkit]){
  const browser=await engine.launch()
  try{
    for(const state of ['normal','denied','hang','write-error','plain']){
      const page=await browser.newPage({viewport:{width:320,height:568},locale:'sr',hasTouch:true})
      page.setDefaultTimeout(12000)
      const errors=[],requests=[]
      let offline=false
      page.on('pageerror',e=>errors.push(e.name))
      if(!['plain','normal'].includes(state))await page.addInitScript(mode=>{
        const open=IDBFactory.prototype.open
        IDBFactory.prototype.open=function(name,...args){
          if(name==='witlands-renderer'){
            if(mode==='denied')throw new DOMException('Unavailable','SecurityError')
            if(mode==='hang')return {}
          }
          return open.call(this,name,...args)
        }
        const put=IDBObjectStore.prototype.put
        IDBObjectStore.prototype.put=function(...args){
          if(mode==='write-error'&&this.transaction.db.name==='witlands-renderer')
            throw new DOMException('Full','QuotaExceededError')
          return put.apply(this,args)
        }
      },state)
      await page.route('**/*',async route=>{
        const url=new URL(route.request().url())
        if(url.origin!==new URL(root).origin)return route.abort()
        if(state==='plain'&&url.pathname==='/'){
          const res=await route.fetch()
          const html=(await res.text()).replace(/<meta name="witlands-renderer"[^>]*>/,'')
          return route.fulfill({response:res,body:html})
        }
        if(url.pathname===key){
          requests.push(url.searchParams.get('v'))
          if(offline)return route.abort()
        }
        return route.continue()
      })
      async function play(expected){
        await page.goto(root,{waitUntil:'domcontentloaded'})
        await page.waitForFunction(()=>{
          const btn=document.querySelector('[data-testid="drop"]')
          return btn&&btn.getAttribute('aria-disabled')!=='true'&&!document.querySelector('#first-light')
        })
        assert.equal(await page.locator('#witlands-recovery').count(),0)
        assert.deepEqual(requests,Array(expected).fill(state==='plain'?null:version))
        assert.deepEqual(errors,[])
      }
      await play(1)
      if(state==='normal'){
        await assertRecord(page)
        offline=true
        await play(1)
        offline=false
        await page.evaluate(record,'stale')
        await play(2)
        await assertRecord(page)
        await page.evaluate(record,'corrupt')
        await play(3)
        await assertRecord(page)
        offline=true
        await play(3)
      }else await play(2)
      await page.close()
      console.log(engine.name(),state,'passed',requests.length,'renderer downloads')
    }
  }finally{await browser.close()}
}
async function assertRecord(page){
  let value
  for(let i=0;i<50;i++){
    value=await page.evaluate(record)
    if(value?.[2]===version&&value[3]===body.length)break
    await page.waitForTimeout(50)
  }
  assert.deepEqual(value,[1,['bytes','version'],version,body.length])
}
