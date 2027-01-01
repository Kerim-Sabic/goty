// Hero responsiveness without speculative chest downloads, on real fresh guests.
// GAME_URL=http://127.0.0.1:<port>/ node tests/hero-loading.mjs [--engines=chromium,webkit] [--sizes=390x844,320x568]
// Loopback GET only: /_play, other methods and other origins are aborted by the route.
// Fails on any treasure/reveal-* request (no earned chest is opened here), on an unearned chest
// that is not reachable, and on an oversized main-thread stall. Timings are reported, not gated exactly.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'

const url=process.env.GAME_URL??'http://127.0.0.1:8712/'
assert.match(url,/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/?$/)
const {port,origin}=new URL(url)
const arg=k=>process.argv.find(a=>a.startsWith('--'+k+'='))?.split('=')[1]
const engines=(arg('engines')??'chromium,webkit').split(',').map(n=>({chromium,webkit})[n])
const sizes=(arg('sizes')??'390x844,320x568').split(',').map(s=>s.split('x').map(Number))
const out='.cache/quality/claude/hero-loading/'+port+'-'+Date.now()
await mkdir(out,{recursive:true})
// The measured stall on 8707/8709 WebKit was 262-320 ms with the reveal sheets and 45-50 ms without.
// Only a clearly oversized stall fails; smaller differences are machine variation and are reported.
const STALL=250
const roles=['Barbarian','Knight','Mage','Rogue']
const report={url,date:new Date().toISOString(),runs:[],failures:[]}
const fail=(tag,msg)=>{report.failures.push(tag+': '+msg);console.log('FAIL',tag,msg)}

for(const engine of engines){
  const browser=await engine.launch()
  try{for(const [width,height] of sizes){
    const tag=engine.name()+'-'+width+'x'+height
    const run={tag,requests:[],aborted:[],errors:[],passes:[]}
    report.runs.push(run)
    const p=await browser.newPage({viewport:{width,height},locale:'en',deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'})
    p.setDefaultTimeout(30000)
    p.on('pageerror',e=>run.errors.push(e.message))
    const t0=Date.now()
    await p.route('**/*',route=>{
      const r=route.request(),u=r.url()
      if(/^(blob|data):/.test(u))return route.continue()
      if(!u.startsWith(origin)||u.includes('/_play')||r.method()!=='GET'){run.aborted.push(r.method()+' '+u.slice(0,70));return route.abort()}
      run.requests.push([Date.now()-t0,decodeURIComponent(new URL(u).pathname).replace(/\.[0-9a-f]{32}/,'')])
      return route.continue()
    })
    const id=k=>p.getByTestId(k)
    const dismiss=async()=>{if(await id('network-notice').isVisible().catch(()=>false))await id('network-notice').tap().catch(()=>{})}
    const tapAt=async el=>{const b=await el.boundingBox();await p.touchscreen.tap(b.x+b.width/2,b.y+b.height/2)}
    const reveals=()=>run.requests.filter(r=>/treasure\/reveal-/.test(r[1]))
    try{
      await p.goto(origin+'/?locale=en')
      await id('size-plus').tap();await id('drop').tap()
      await id('plotNext').waitFor();await dismiss()
      await p.waitForTimeout(2000)
      for(const pass of ['cold','warm']){
        // Bounded frame sampler: at most 400 callbacks, removed by itself.
        await p.evaluate(()=>{window.__f=[];const t=n=>{window.__f.push(n);if(window.__f.length<400)requestAnimationFrame(t)};requestAnimationFrame(t)})
        const mark=await p.evaluate(()=>performance.now())
        await tapAt(id('tab-Hero'))
        // Choose a different portrait soon after opening Hero.
        const portrait=p.getByRole('button',{name:roles[pass==='cold'?1:2],exact:true}).first()
        await portrait.waitFor()
        await p.waitForTimeout(120)
        const chosen=Date.now()
        await tapAt(portrait)
        await p.waitForFunction(n=>[...document.querySelectorAll('[role=button]')].some(b=>b.getAttribute('aria-label')===n&&(b.getAttribute('aria-selected')==='true'||b.getAttribute('aria-pressed')==='true')),roles[pass==='cold'?1:2],{timeout:5000}).catch(()=>{})
        const selectMs=Date.now()-chosen
        // A busy main thread answers trivial calls late.
        const trips=[]
        for(let i=0;i<30;i++){const t=Date.now();await p.evaluate(()=>0);trips.push(Date.now()-t)}
        await p.waitForTimeout(1200)
        const frames=await p.evaluate(m=>{const f=window.__f.filter(t=>t>=m),g=f.slice(1).map((t,i)=>t-f[i]);return {count:f.length,maxGap:g.length?Math.round(Math.max(...g)):null}},mark)
        const row={pass,selectMs,tripMax:Math.max(...trips),maxFrameGap:frames.maxGap,frames:frames.count,reveals:reveals().length}
        run.passes.push(row);console.log(tag,JSON.stringify(row))
        if(Math.max(row.tripMax,row.maxFrameGap??0)>STALL)fail(tag,pass+' Hero stall '+Math.max(row.tripMax,row.maxFrameGap)+' ms')
        if(pass==='cold'){await tapAt(id('tab-Map'));await p.waitForTimeout(1500)}
      }
      // Unearned chest view only. A ready chest is left closed: the earned path is not tested here.
      const chest=id('chest').first()
      const state=await chest.evaluate(e=>[e.getAttribute('aria-label'),e.getAttribute('aria-description'),e.getAttribute('title'),e.textContent].join(' | '))
      run.chest=state
      if(/Ready to open/i.test(state))run.treasure='not opened: chest is ready (earned path out of scope)'
      else{
        await tapAt(chest)
        await p.waitForTimeout(2000)
        run.treasure=await p.evaluate(()=>document.body.innerText.slice(0,160).replace(/\s+/g,' '))
        await p.screenshot({path:out+'/'+tag+'-chest.png'})
      }
      run.revealRequests=reveals().map(r=>r[0]+' '+r[1])
      if(run.revealRequests.length)fail(tag,'treasure/reveal requested before an earned visit '+run.revealRequests.join(', '))
    }catch(e){fail(tag,'probe '+String(e.message??e).split('\n')[0])}
    if(run.errors.length)fail(tag,'page errors '+run.errors.slice(0,2).join(' | '))
    if(run.aborted.some(a=>!a.includes('/_play')))fail(tag,'blocked non-loopback or non-GET '+run.aborted.filter(a=>!a.includes('/_play')).slice(0,3).join(', '))
    await p.close()
  }}finally{await browser.close()}
}
await writeFile(out+'/report.json',JSON.stringify(report,null,1))
console.log(out+'/report.json')
console.log(report.failures.length?report.failures.length+' failed checks':'All Hero loading checks passed')
process.exitCode=report.failures.length?1:0
