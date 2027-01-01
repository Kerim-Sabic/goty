// Play preview loading: what a player sees while the eight game previews load and change.
// GAME_URL=http://127.0.0.1:<port>/ node tests/preview-loading.mjs [--only=390x844] [--scenarios=normal,slow,late]
// node tests/preview-loading.mjs --judge=<report.json>   re-applies the checks to a saved report, no browser.
// GET on that origin only. /_play (POST-only) is blocked through CDP and any other origin is aborted.
// Exits 1 when a check fails. Writes a JSON report and screenshots under .cache/quality/claude/preview-loading/.
import assert from 'node:assert/strict'
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'

const url=process.env.GAME_URL??'http://127.0.0.1:8691/'
assert.match(url,/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/?$/)
const {port,origin}=new URL(url)
const arg=k=>process.argv.find(a=>a.startsWith('--'+k+'='))?.split('=')[1]
const sizes=(arg('only')??'390x844,320x568').split(',').map(s=>s.split('x').map(Number))
const scenarios=(arg('scenarios')??'normal,slow,late').split(',')
const judgeFile=arg('judge')
const out='.cache/quality/claude/preview-loading/'+port+'-'+Date.now()
if(!judgeFile)await mkdir(out,{recursive:true})

// Count repeated parts. Oddsea draws its submarine directly in GamePreview.
// The other seven ArcadeDisplay previews still need their terrace.
const sub='dive/sub'
const wheels=['games/dial','games/dial','games/dial','games/locked','games/locked']
const sets={
  nobody:[[sub]],scale:[['scale/ball','scale/cat'],['games/paw-start'],['games/paw-tap'],['games/paw-rest']],perfect:[['games/stopwatch']],
  touchdown:[['games/parachute','touchdown/pin']],lockpick:[['games/vault',...wheels],['games/display-vault',...wheels]],
  line:[['games/slate','games/chalk']],lasso:[['games/rope']],top:[['games/scales','scale/duck','scale/mug'],['games/balance']]}
const parts=Object.fromEntries(Object.entries(sets).map(([g,v])=>[g,[...new Set(v.flat())]]))
// Picker symbols. A placeholder may show its own game's symbol, never another game's.
// games/miniatures is one sheet; the sampler names the visible cell as games/miniatures#<index>.
const symbols={nobody:sub,lockpick:'games/locked',scale:'scale/cat',touchdown:'games/parachute',
  lasso:'games/rope',line:'games/chalk',perfect:'games/stopwatch',top:'games/scales'}
const cells=['archive','scale','touchdown','lasso','line','perfect','top','respect','wow']
const titles={nobody:'Oddsea',lockpick:'Lockpick',scale:'To Scale',touchdown:'Touchdown',lasso:'Lasso',line:'One Line',perfect:'Instinct',top:'Top That'}
const late=['games/vault','games/display-vault',sub,'touchdown/pin','realm/atlas/valley-0','realm/deck-0','games/paw-tap']
const SLOW={offline:false,latency:150,downloadThroughput:1.6e6/8,uploadThroughput:7.5e5/8}
const assetName=u=>{const m=decodeURIComponent(u).match(/\/assets\/(?:assets\/)?(.+?)(?:\.[0-9a-f]{32})?\.(webp|png|jpg|svg)(\?|$)/);return m?m[1]:null}

// Runs in the page every frame while recording. A piece counts as visible when its image has decoded,
// nothing above it up to the preview is hidden, and its effective opacity exceeds 0.05.
function sampler(){
  window.__log=[];window.__taps=[];window.__rec=false
  const now=()=>performance.timeOrigin+performance.now()
  document.addEventListener('pointerdown',e=>window.__taps.push([now(),e.target.closest('[aria-label="Next game"]')?'Next game':e.target.closest('[data-testid]')?.dataset.testid??e.target.closest('[aria-label]')?.getAttribute('aria-label')]),true)
  const name=u=>{
    if(u.startsWith('data:image/svg'))return decodeURIComponent(u).toLowerCase().includes('#8b34c0')?'svg/vault-mark':'svg/other'
    const m=decodeURIComponent(u).match(/\/assets\/(?:assets\/)?(.+?)(?:\.[0-9a-f]{32})?\.(webp|png|jpg|svg)/);return m?m[1]:'other'}
  const seen=(el,root)=>{
    let o=1
    for(let e=el;e&&e!==root.parentElement;e=e.parentElement){
      const s=getComputedStyle(e)
      if(s.display==='none'||s.visibility==='hidden')return 0
      o*=parseFloat(s.opacity)
    }
    return o
  }
  const box=e=>{const b=e.getBoundingClientRect();return [Math.round(b.x*10)/10,Math.round(b.y*10)/10,Math.round(b.width*10)/10,Math.round(b.height*10)/10]}
  function sample(){
    if(window.__rec){
      const pv=document.querySelector('[data-testid=play-preview]')
      const pieces=[]
      let letters=0,dots=0;const loading=[]
      if(pv){
        for(const img of pv.querySelectorAll('img')){
          if(img.closest('[role=button]'))continue
          // react-native-web paints an Image as a background div and keeps a transparent <img> beside it.
          const painted=img.previousElementSibling&&getComputedStyle(img.previousElementSibling).backgroundImage!=='none'?img.parentElement:img
          const b=painted.getBoundingClientRect(),p=pv.getBoundingClientRect()
          const inside=b.width>1&&b.height>1&&b.right>p.left&&b.left<p.right&&b.bottom>p.top&&b.top<p.bottom
          const ready=img.complete&&img.naturalWidth>0
          let n=name(img.src)
          if(n==='games/miniatures'){
            const clip=painted.parentElement.getBoundingClientRect()
            n+='#'+(Math.round((clip.y-b.y)/clip.height)*3+Math.round((clip.x-b.x)/clip.width))
          }
          const o=inside?seen(painted,pv):0
          // Still downloading but already drawn: the browser paints a partly decoded image progressively.
          if(!ready&&o>.05&&painted!==img)loading.push(n)
          pieces.push([n,ready&&o>.05?1:0,box(painted)])
        }
        for(const t of pv.querySelectorAll('[dir=auto]'))if(!t.closest('[role=button]')&&t.textContent.trim()&&seen(t,pv)>.05)letters++
        for(const d of pv.querySelectorAll('div'))if(!d.closest('[role=button]')){
          const c=getComputedStyle(d).backgroundColor
          if((c==='rgb(86, 202, 177)'||c==='rgb(255, 232, 135)'||c==='rgb(98, 146, 142)')&&seen(d,pv)>.05)dots++
        }
      }
      const terrace=pv?.querySelector('[data-testid=terrace]'),symbol=pv?.querySelector('[data-testid=preview-symbol]')
      window.__log.push({t:now(),title:document.querySelector('[data-testid=play-title]')?.textContent??null,
        pick:[...document.querySelectorAll('[data-testid^=pick-][aria-pressed=true]')].map(e=>e.dataset.testid.slice(5)).join(),
        pieces,loading,letters,dots,terrace:terrace?box(terrace):null,symbol:!!symbol&&seen(symbol,pv)>.05,pv:pv?box(pv):null,launch:(e=>e?box(e):null)(document.querySelector('[data-testid=launch]'))})
    }
    requestAnimationFrame(sample)
  }
  requestAnimationFrame(sample)
}

const owner=n=>n.startsWith('divine/')||n==='icons/hand'?['archive']:
  n.startsWith('games/miniatures#')?[cells[+n.split('#')[1]]]:
  Object.keys(parts).filter(g=>parts[g].includes(n)||symbols[g]===n||(g==='lockpick'&&n==='svg/vault-mark'))
const base=n=>n.startsWith('realm/atlas/valley')||n.startsWith('realm/deck')
// How many of a set's parts are visible, counting repeats.
const have=(set,shown)=>{const pool=[...shown];let k=0;for(const w of set){const i=pool.indexOf(w);if(i>=0){pool.splice(i,1);k++}}return k}
// Classify one sampled frame for the selected game.
function judge(l,game){
  const shown=l.pieces.filter(x=>x[1]).map(x=>x[0])
  if(game==='nobody'){
    const wrong=shown.filter(n=>n!==sub)
    const count=shown.length-wrong.length
    return {complete:count===1&&!wrong.length,hollow:count>1,wrong:wrong.length?wrong:null,
      placeholder:false,empty:!shown.length}
  }
  const counts=sets[game].map(set=>[have(set,shown),set.length])
  const full=counts.some(([k,n])=>k===n),some=counts.some(([k])=>k>0)
  const wrong=shown.filter(n=>!base(n)&&owner(n).length&&!owner(n).includes(game))
  const vault=shown.includes('games/vault')||shown.includes('games/display-vault')
  const floating=(game==='lockpick'&&l.letters>0&&!vault)||(game==='line'&&l.dots>0&&!shown.includes('games/slate'))
  const partial=some&&!full
  const bare=some&&!shown.some(base)
  return {complete:full&&shown.some(base),hollow:partial||floating||bare,wrong:wrong.length?wrong:null,
    placeholder:!some&&(l.symbol||shown.some(n=>!base(n)&&n!=='games/contact')),empty:!shown.length}
}

const report=judgeFile?{...JSON.parse(await readFile(judgeFile,'utf8')),judged:new Date().toISOString(),failures:[]}:{url,port,date:new Date().toISOString(),runs:[],failures:[]}
const fail=(where,msg)=>{report.failures.push(where+': '+msg);console.log('FAIL',where,msg)}
const browser=judgeFile?null:await chromium.launch()
try{
  if(!judgeFile)for(const [width,height] of sizes)for(const scenario of scenarios){
    const tag=width+'x'+height+'-'+scenario
    const run={tag,width,height,scenario,segments:[],net:[],errors:[],external:[],decks:{}}
    report.runs.push(run)
    const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'en',serviceWorkers:'block'})
    const reqs=new Map()
    async function open(){
      const p=await ctx.newPage()
      p.setDefaultTimeout(30000)
      p.on('pageerror',e=>run.errors.push(e.message))
      p.on('request',r=>{const u=r.url();if(!u.startsWith(origin)&&!/^(data|blob):/.test(u))run.external.push(u)})
      await p.addInitScript(sampler)
      const cdp=await ctx.newCDPSession(p)
      await cdp.send('Network.enable')
      await cdp.send('Network.setBlockedURLs',{urls:['*/_play*']})
      if(scenario==='slow')await cdp.send('Network.emulateNetworkConditions',SLOW)
      cdp.on('Network.requestWillBeSent',e=>{const o={id:e.requestId,method:e.request.method,name:assetName(e.request.url),start:Date.now(),doc:run.doc};reqs.set(e.requestId,o);run.net.push(o)})
      cdp.on('Network.requestServedFromCache',e=>{const o=reqs.get(e.requestId);if(o)o.memory=true})
      cdp.on('Network.responseReceived',e=>{const o=reqs.get(e.requestId);if(o){o.disk=!!e.response.fromDiskCache;o.status=e.response.status}})
      cdp.on('Network.dataReceived',e=>{const o=reqs.get(e.requestId);if(o)o.partial=(o.partial??0)+e.encodedDataLength})
      cdp.on('Network.loadingFinished',e=>{const o=reqs.get(e.requestId);if(o){o.end=Date.now();o.bytes=e.encodedDataLength}})
      // A canceled or failed request never reaches loadingFinished. Keep what it had received separately.
      cdp.on('Network.loadingFailed',e=>{const o=reqs.get(e.requestId);if(o){o.end=Date.now();o.failed=e.errorText;o.canceled=!!e.canceled}})
      // Routing disables the HTTP cache, so it is used only where objects must arrive late.
      if(scenario==='late')await p.route('**/*',async route=>{
        const u=route.request().url()
        if(!u.startsWith(origin))return route.abort()
        if(late.includes(assetName(u)))await new Promise(f=>setTimeout(f,2500))
        return route.continue()
      })
      return p
    }
    let p=await open()
    const id=k=>p.getByTestId(k)
    const dismiss=async()=>{if(await id('network-notice').isVisible().catch(()=>false))await id('network-notice').tap().catch(()=>{})}
    const selected=()=>p.evaluate(()=>document.querySelector('[data-testid^=pick-][aria-pressed=true]')?.dataset.testid.slice(5))
    // Require 12 frames of this selection, even when switching between cached games.
    const settle=(game,timeout)=>p.waitForFunction(([game,options])=>{
      const l=window.__log,n=12
      if(l.length<n)return false
      const tail=l.slice(-n),key=x=>JSON.stringify([x.terrace,x.pieces.filter(q=>q[1]).map(q=>q[0]+q[2])])
      const shown=tail[0].pieces.filter(q=>q[1]).map(q=>q[0])
      const full=options.some(set=>{const pool=[...shown];return set.every(w=>{const i=pool.indexOf(w);if(i<0)return false;pool.splice(i,1);return true})})
      const backdrop=game==='nobody'?shown.length===1:shown.some(s=>s.startsWith('realm/atlas/valley')||s.startsWith('realm/deck'))
      return full&&backdrop&&tail.every(x=>x.pick===game&&key(x)===key(tail[0]))
    },[game,sets[game]],{timeout,polling:'raf'}).then(()=>true,()=>false)
    async function deck(game){
      const l=await p.evaluate(()=>window.__log.at(-1))
      const terrace=l.terrace??l.pieces.find(x=>x[1]&&x[0].startsWith('realm/atlas/valley'))?.[2]??null
      run.decks[game]={terrace,preview:l.pv,launch:l.launch,pieces:l.pieces.filter(x=>x[1]).map(x=>x[0])}
    }
    async function toPlay(){
      run.doc=(run.doc??0)+1
      await p.goto(origin+'/?locale=en')
      await Promise.race([id('size-plus').waitFor(),id('tab-Play').waitFor()])
      if(await id('size-plus').isVisible())for(const k of ['size-plus','drop']){await id(k).waitFor();await dismiss();await id(k).tap()}
      await id('tab-Play').waitFor();await dismiss()
      run.playTap=run.playTap??Date.now()
      await p.evaluate(()=>{window.__rec=true})
      await id('tab-Play').tap()
      await id('play-preview').waitFor()
    }
    async function pick(game){await dismiss();await id('pick-'+game).tap()}
    const order=['lockpick','scale','touchdown','lasso','line','perfect','top','nobody']
    try{
      await toPlay()
      if(scenario==='slow'){
        // Pick Lockpick at once, while the Play downloads are still on the wire.
        await pick('lockpick')
        await p.waitForTimeout(700)
        await p.screenshot({path:out+'/'+tag+'-lockpick-early.png'})
        run.earlyLockpick=await settle('lockpick',40000)
      }
      for(const g of order){
        await pick(g)
        if(scenario==='late'&&(g==='lockpick'||g==='touchdown'||g==='nobody')){await p.waitForTimeout(400);await p.screenshot({path:out+'/'+tag+'-'+g+'-late.png'})}
        const ok=await settle(g,scenario==='normal'?6000:40000)
        if(!ok)fail(tag,g+' never complete and still')
        await deck(g)
        if((g==='touchdown'||g==='nobody')&&ok)await id('play-preview').screenshot({path:out+'/'+tag+'-'+g+'.png'})
      }
      // Rapid picker: seven Next taps 90 ms apart, then five strip taps 120 ms apart.
      await p.evaluate(()=>window.__taps.push([performance.timeOrigin+performance.now(),'phase:rapid']))
      const next=p.getByRole('button',{name:'Next game'})
      for(let i=0;i<7;i++){await next.tap();await p.waitForTimeout(90)}
      for(const g of ['top','scale','nobody','lockpick','touchdown']){await pick(g);await p.waitForTimeout(120)}
      await p.screenshot({path:out+'/'+tag+'-rapid-end.png'})
      if(!await settle('touchdown',40000))fail(tag,'touchdown not complete after rapid picking')
      if(scenario==='normal'){
        // Cached revisit: the same eight games again in the same document, after each was complete once.
        await p.evaluate(()=>window.__taps.push([performance.timeOrigin+performance.now(),'phase:revisit']))
        for(const g of order){await pick(g);if(!await settle(g,6000))fail(tag,'revisit '+g+' never complete and still')}
        // Warm: a new document in the same profile.
        await p.evaluate(()=>{window.__rec=false})
        run.logs=[await p.evaluate(()=>({log:window.__log,taps:window.__taps}))]
        await p.close();p=await open()
        await toPlay()
        for(const g of order){await pick(g);if(!await settle(g,6000))fail(tag,'warm '+g+' never complete and still')}
      }
      await p.evaluate(()=>{window.__rec=false})
      ;(run.logs??=[]).push(await p.evaluate(()=>({log:window.__log,taps:window.__taps})))
    }catch(e){fail(tag,'probe '+String(e.message??e).split('\n')[0])}
    await ctx.close()
  }
}finally{await browser?.close()}

// Analysis of every recorded frame, segmented by tap.
for(const run of judgeFile?[]:report.runs){
  const s={drawnWhileLoading:{},hollowByGame:{},frames:0,hollow:0,wrong:0,wrongNames:[],placeholder:0,empty:0,titleMismatch:0,slowReactions:[],segments:[]}
  ;(run.logs??[]).forEach(({log,taps},doc)=>{
    // The normal scenario's second document is the warm pass. Markers split the first document.
    const phases=taps.filter(t=>t[1]?.startsWith('phase:'))
    const phaseAt=t=>phases.filter(m=>m[0]<=t).at(-1)?.[1].slice(6)??(doc&&run.scenario==='normal'?'warm':'first')
    const marks=taps.filter(t=>t[1]?.startsWith('pick-')||t[1]==='tab-Play'||t[1]==='Next game')
    marks.forEach((tap,i)=>{
      const seg=log.filter(l=>l.t>=tap[0]&&l.t<(marks[i+1]?.[0]??Infinity))
      if(!seg.length)return
      const game=seg.at(-1).pick
      if(!parts[game])return
      const want=tap[1].startsWith('pick-')?tap[1].slice(5):game
      const react=seg.find(l=>l.pick===want)
      const reactMs=react?react.t-tap[0]:null
      if(reactMs===null||reactMs>100)s.slowReactions.push([tap[1],reactMs&&Math.round(reactMs)])
      let first=null,hollow=0,wrong=0,placeholder=0,empty=0
      for(const l of seg){
        if(!parts[l.pick])continue
        s.frames++
        for(const n of new Set(l.loading??[]))s.drawnWhileLoading[n]=(s.drawnWhileLoading[n]??0)+1
        if(l.title!==titles[l.pick])s.titleMismatch++
        const j=judge(l,l.pick)
        if(j.hollow){hollow++;s.hollow++;s.hollowByGame[l.pick]=(s.hollowByGame[l.pick]??0)+1}
        if(j.wrong){wrong++;s.wrong++;s.wrongNames.push(l.pick+':'+j.wrong.join('+'))}
        if(j.placeholder){placeholder++;s.placeholder++}
        if(j.empty&&l.pv){empty++;s.empty++}
        if(first===null&&j.complete)first=l.t-tap[0]
      }
      s.segments.push({phase:phaseAt(tap[0]),tap:tap[1],game,reactMs:reactMs&&Math.round(reactMs),completeMs:first===null?null:Math.round(first),spanMs:Math.round(seg.at(-1).t-tap[0]),hollow,wrong,placeholder,empty})
    })
  })
  s.wrongNames=[...new Set(s.wrongNames)].slice(0,8)
  // Deck steadiness across games once each was complete and still.
  const decks=Object.values(run.decks).filter(d=>d.terrace)
  const range=k=>decks.length?Math.round((Math.max(...decks.map(d=>d.terrace[k]))-Math.min(...decks.map(d=>d.terrace[k])))*10)/10:null
  s.deckShift={y:range(1),height:range(3),games:decks.length}
  const pin=run.decks.touchdown
  s.pin=!!pin?.pieces.includes('touchdown/pin')
  // Downloads of preview objects after the Play tap, first document only.
  const previewNames=new Set([...Object.values(parts).flat(),...Object.values(symbols),'games/miniatures','games/contact','realm/atlas/valley-0','realm/deck-0'])
  const first=run.net.filter(n=>n.doc===1&&n.method==='GET')
  const isPreview=n=>!!n.name&&previewNames.has(n.name)
  s.bytes={beforePlay:first.filter(n=>n.start<run.playTap).reduce((a,n)=>a+(n.bytes??0),0),
    afterPlay:first.filter(n=>n.start>=run.playTap).reduce((a,n)=>a+(n.bytes??0),0),
    previewAfterPlay:first.filter(n=>n.start>=run.playTap&&isPreview(n)).reduce((a,n)=>a+(n.bytes??0),0),
    canceled:first.filter(n=>n.failed).map(n=>(n.name??'other')+' '+n.failed+' received '+(n.partial??0)),
    canceledBytes:first.filter(n=>n.failed).reduce((a,n)=>a+(n.partial??0),0),
    previewRequestsAfterPlay:first.filter(n=>n.start>=run.playTap&&isPreview(n)).length,
    // A request that joined one already in flight reports 0 bytes; only transfers with a body count.
    repeatNetwork:run.scenario==='late'?'not judged (routing disables the HTTP cache)':Object.entries(first.filter(n=>isPreview(n)&&!n.memory&&!n.disk&&n.status&&n.bytes>0).reduce((a,n)=>(a[n.name]=(a[n.name]??0)+1,a),{})).filter(([,c])=>c>1)}
  if(run.scenario==='normal'){
    const warm=run.net.filter(n=>n.doc===2&&isPreview(n)&&!n.memory&&!n.disk&&n.status)
    s.bytes.warmPreviewNetwork=warm.reduce((a,n)=>a+(n.bytes??0),0)
  }
  const early=s.segments.find(x=>x.tap==='pick-lockpick')
  s.earlyLockpickCompleteMs=run.scenario==='slow'?early?.completeMs??null:undefined
  // Placeholder flash per pass: tour picks only (each waited until complete), not the rapid picker.
  s.flash={}
  for(const x of s.segments.filter(x=>x.tap.startsWith('pick-')&&x.phase!=='rapid')){
    const f=s.flash[x.phase]??={picks:0,flashPicks:0,flashFrames:0,completeMs:[]}
    f.picks++;if(x.placeholder){f.flashPicks++;f.flashFrames+=x.placeholder}
    f.completeMs.push(x.completeMs)
  }
  for(const f of Object.values(s.flash)){const c=f.completeMs.filter(v=>v!=null);f.maxCompleteMs=c.length?Math.max(...c):null}
  delete run.logs
  run.summary=s
}
// Checks, applied to a fresh run or to a saved report (--judge).
const large=new Set(Object.values(parts).flat())
for(const run of report.runs){
  const s=run.summary,t=run.tag
  // A deck, valley or large part drawn before it has finished downloading is a partly painted picture.
  const early=Object.entries(s.drawnWhileLoading??{}).filter(([n])=>base(n)||large.has(n))
  if(early.length)fail(t,'drawn before ready '+early.map(([n,c])=>n+' '+c+' frames').join(', '))
  if(run.external.length)fail(t,'requests to other origins '+run.external.length)
  if(run.errors.length)fail(t,'page errors '+run.errors.slice(0,2).join(' | '))
  if(s.hollow)fail(t,s.hollow+' hollow frames '+JSON.stringify(s.hollowByGame))
  if(s.wrong)fail(t,s.wrong+' frames with another game\'s art '+s.wrongNames.join(' '))
  if(s.titleMismatch)fail(t,s.titleMismatch+' frames where title and selected tile disagree')
  if(s.slowReactions.length)fail(t,'selection later than 100 ms '+JSON.stringify(s.slowReactions.slice(0,4)))
  if(run.scenario==='normal'){
    const revisits=s.segments.filter(x=>x.phase==='revisit'&&x.tap.startsWith('pick-'))
    if(new Set(revisits.map(x=>x.game)).size!==8)fail(t,'incomplete cached tour')
    for(const x of revisits)if(x.placeholder||x.empty||x.completeMs===null)
      fail(t,x.game+' replaced complete art on a cached revisit')
  }
  if(!s.pin)fail(t,'touchdown pin not visible')
  if(s.deckShift.y>2||s.deckShift.height>2)fail(t,'terrace moves between games by y '+s.deckShift.y+' px, height '+s.deckShift.height+' px')
  if(Array.isArray(s.bytes.repeatNetwork)&&s.bytes.repeatNetwork.length)fail(t,'preview objects downloaded more than once '+JSON.stringify(s.bytes.repeatNetwork))
  if(s.bytes.warmPreviewNetwork)fail(t,'warm document downloaded '+s.bytes.warmPreviewNetwork+' preview bytes')
  console.log(t,JSON.stringify({flash:s.flash,hollow:s.hollowByGame,drawnWhileLoading:s.drawnWhileLoading,wrong:s.wrong,placeholder:s.placeholder,empty:s.empty,deck:s.deckShift,pin:s.pin,bytes:s.bytes,earlyLockpick:s.earlyLockpickCompleteMs,
    complete:s.segments.filter(x=>x.tap.startsWith('pick-')).map(x=>x.completeMs)}))
}
if(!judgeFile){await writeFile(out+'/report.json',JSON.stringify(report,null,1));console.log(out+'/report.json')}
console.log(report.failures.length?report.failures.length+' failed checks':'All preview loading checks passed')
process.exitCode=report.failures.length?1:0
