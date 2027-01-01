// An unconfirmed end of game in Play while the connection is stale.
// Loopback only: the host's in-memory /_play server issues real tickets; the test drops
// the first round.finish reply (the server has recorded it) and fails daily.status while
// "stale". No accounts, provider sign-in, database or external origin.
// Usage: GAME_URL=http://127.0.0.1:<port>/ node tests/pending-interruption.mjs [568|320|390 ...]
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {translate} from '../src/words.ts'
import {replayScale} from '../packages/game-core/scaleRevision.ts'

const base=process.env.GAME_URL
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base??'')&&new URL(base).href===base)
const views={568:{width:568,height:234,locale:'sr',large:true},320:{width:320,height:568,locale:'en'},390:{width:390,height:844,locale:'en'}}
const chosen=process.argv.slice(2).length?process.argv.slice(2):Object.keys(views)
assert.ok(chosen.every(k=>views[k]))
const out='.cache/quality/claude/pending-interruption/'+new URL(base).port+'-'+Date.now()+'/'
await mkdir(out,{recursive:true})
console.log(out)
const storage='witlands.journey.2'
const summary=[]

// Whole element inside the viewport and every clipping ancestor, centre hit, 44 px, no overlap with the other.
function exposure(e,otherId){
  const r=e.getBoundingClientRect()
  let l=0,t=0,b=innerHeight,w=innerWidth
  for(let a=e.parentElement;a;a=a.parentElement){
    const v=a.getBoundingClientRect(),s=getComputedStyle(a)
    if(s.overflowX!=='visible'){l=Math.max(l,v.left);w=Math.min(w,v.right)}
    if(s.overflowY!=='visible'){t=Math.max(t,v.top);b=Math.min(b,v.bottom)}
  }
  const o=otherId&&document.querySelector('[data-testid="'+otherId+'"]')?.getBoundingClientRect()
  const overlap=o?Math.max(0,Math.min(o.right,r.right)-Math.max(o.left,r.left))*Math.max(0,Math.min(o.bottom,r.bottom)-Math.max(o.top,r.top)):0
  const x=r.x+r.width/2,y=r.y+r.height/2
  const range=document.createRange();range.selectNodeContents(e)
  const cropped=[...range.getClientRects()].some(q=>q.width&&(q.left<r.left-1||q.right>r.right+1||q.top<r.top-1||q.bottom>r.bottom+1))
  return {rect:[r.x,r.y,r.width,r.height].map(Math.round),point:[x,y],fits:r.left>=l-.5&&r.top>=t-.5&&r.right<=w+.5&&r.bottom<=b+.5,
    hit:e.contains(document.elementFromPoint(x,y)),size:r.width>=43.9&&r.height>=43.9,overlap,cropped,
    label:e.getAttribute('aria-label'),role:e.getAttribute('role'),text:e.innerText.trim()}
}

async function run(key){
  const v=views[key],tr=s=>translate(v.locale,s)
  const browser=await chromium.launch()
  const ctx=await browser.newContext({viewport:{width:v.width,height:v.height},locale:v.locale,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
  const p=await ctx.newPage(),id=k=>p.getByTestId(k)
  p.setDefaultTimeout(9000)
  const row={key,...v,errors:[],blocked:[],finishes:[],starts:[],stale:{status:0},views:{},keyboard:{}}
  let stale=false,dropNext=true
  p.on('pageerror',e=>row.errors.push(e.message))
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url())
    if(u.protocol==='blob:'||u.protocol==='data:')return r.continue()
    if(u.origin+'/'!==base){row.blocked.push(u.origin);return r.abort()}
    if(req.method()==='GET')return r.continue()
    if(req.method()!=='POST'||u.pathname!=='/_play'){row.blocked.push(req.method()+' '+u.pathname);return r.abort()}
    const ask=req.postDataJSON(),op=ask.op
    if(op==='daily.status'&&stale){row.stale.status++;return r.abort('connectionreset')}
    if(!['hello','daily.status','round.start','round.finish','look.set','sync'].includes(op)){row.blocked.push(op);return r.abort()}
    const res=await r.fetch({maxRedirects:0,maxRetries:0})
    const body=await res.json()
    if(op==='round.start')row.starts.push(body.ticket)
    if(op==='round.finish'){
      row.finishes.push({ask,body,status:res.status(),dropped:dropNext})
      // The server has settled it. The client never hears back.
      if(dropNext){dropNext=false;return r.abort('connectionreset')}
    }
    return r.fulfill({response:res})
  })
  const state=()=>p.evaluate(k=>{
    const j=JSON.parse(localStorage.getItem(k))
    return {save:j.save,pending:j.unconfirmed?.map(u=>u.ticket.key)??[],last:j.lastSettlement??null,scouts:j.solo?.players?.traveller?.scouts}
  },storage)
  const paint=()=>p.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame)})
  const look=async(label,k,other)=>{
    await id(k).waitFor();await paint()
    const m=await id(k).evaluate(exposure,other)
    row.views[label+' '+k]=m
    return m
  }
  const exposed=async(label,k,other)=>{
    const m=await look(label,k,other)
    assert.ok(m.fits&&m.hit&&m.size&&!m.overlap&&!m.cropped&&m.label?.trim(),label+' '+k+' '+JSON.stringify(m))
    return m
  }
  const tap=async(label,k,other)=>{const m=await exposed(label,k,other);await p.touchscreen.tap(...m.point)}
  const shot=label=>p.screenshot({path:out+key+'-'+label+'.png'})
  // Real Tab traversal from the document start to an element; returns the count.
  async function tabTo(k){
    await p.evaluate(()=>{document.activeElement?.blur?.();window.focus()})
    for(let n=1;n<=80;n++){
      await p.keyboard.press('Tab')
      if(await p.evaluate(k=>document.activeElement?.closest('[data-testid]')?.dataset.testid===k,k))return n
    }
    return null
  }
  try{
    await p.goto(base+'?locale='+v.locale+(v.large?'&large=1':''))
    await id('size-plus').tap();await id('drop').tap()
    await id('plotNext').waitFor()
    await id('tab-Play').tap()
    await id('launch').waitFor()
    if(await id('pick-scale').getAttribute('aria-pressed')!=='true')await id('pick-scale').tap()
    await id('mode-daily').tap()
    await id('launch').tap()
    await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
    const before=await state(),t=row.starts.at(-1)
    assert.ok(t?.key&&t.id==='scale'&&t.mode==='daily','server daily ticket')
    await id('size-plus').tap();await id('drop').tap()
    // 1. The reply is lost: Verify offers Retry and Back, nothing is paid.
    await look('lost','retry-finish')
    await exposed('lost','retry-finish');await exposed('lost','finish-later')
    await shot('lost')
    const first=row.finishes[0]
    assert.ok(first&&first.ask.key===t.key&&first.body.ok&&!first.body.repeat,'server recorded the first finish')
    const replay=replayScale(t,first.ask.moves,first.body.elapsedMs)
    assert.ok(replay.ok&&replay.score===first.body.score,'replay matches the server score')
    const unpaid=async label=>{
      const s=await state()
      assert.deepEqual(s.pending,[t.key],label+' one pending receipt')
      assert.deepEqual(s.save,before.save,label+' save untouched')
      assert.equal(s.last,before.last,label+' no settlement')
    }
    await unpaid('lost')
    // 2. Back to Play while the connection is stale. The periodic bootstrap (12 s on the
    //    local host) fails daily.status and raises the notice next to Check last round.
    stale=true
    await tap('lost','finish-later')
    await id('resume-finish').waitFor()
    await id('network-notice').waitFor({timeout:16000})
    await paint()
    const n=await exposed('play','network-notice','resume-finish')
    const rf=await exposed('play','resume-finish','network-notice')
    assert.equal(n.label,tr('Connection interrupted')+' · '+tr('Dismiss'),'notice label')
    assert.equal(rf.label,tr('Check last round'),'recovery label')
    assert.ok(n.text.includes(tr('Connection interrupted'))&&!n.text.includes(tr('Check last round')),'notice text')
    assert.ok(rf.text.includes(tr('Check last round'))&&!rf.text.includes(tr('Connection interrupted')),'recovery text')
    for(const k of ['launch','tab-Map','tab-Play'])await exposed('play',k,'network-notice')
    // The same Play controls tests/play-interruption.mjs inspects: none may sit under
    // either notice, and any that is on screen must take its own centre tap.
    const games=['nobody','lockpick','scale','touchdown','lasso','line','perfect','top']
    row.covered=[];row.blockedCentres=[]
    for(const k of [...games.map(g=>'pick-'+g),'play-events','mode-endless','mode-daily','mode-duel','mode-war']){
      if(!await id(k).count())continue
      for(const other of ['network-notice','resume-finish']){
        const m=await id(k).evaluate(exposure,other)
        if(m.overlap>0)row.covered.push(k+' under '+other)
        if(m.fits&&!m.hit)row.blockedCentres.push(k)
      }
    }
    row.blockedCentres=[...new Set(row.blockedCentres)]
    assert.deepEqual(row.covered,[],'controls under a notice')
    assert.deepEqual(row.blockedCentres,[],'controls whose centre is blocked')
    await shot('play-both')
    await unpaid('play')
    // 3. Keyboard: both are reachable with Tab and act separately.
    row.keyboard.notice=await tabTo('network-notice')
    assert.ok(row.keyboard.notice,'notice reachable by Tab')
    await exposed('focus','network-notice','resume-finish')
    await p.keyboard.press('Enter')
    await id('network-notice').waitFor({state:'detached'})
    assert.equal(await id('resume-finish').count(),1,'dismissing the notice keeps Check last round')
    assert.equal(row.finishes.length,1,'dismiss sends nothing')
    row.keyboard.resume=await tabTo('resume-finish')
    assert.ok(row.keyboard.resume,'Check last round reachable by Tab')
    await exposed('focus','resume-finish')
    await p.keyboard.press('Enter')
    await look('resume','retry-finish')
    await exposed('resume','retry-finish');await exposed('resume','finish-later')
    assert.equal(row.finishes.length,1,'opening the receipt sends nothing')
    await shot('resume')
    await unpaid('resume')
    // 4. Reentry while still stale: the boot offers the receipt once, still unpaid.
    await p.reload()
    await look('reentry','recover-finish')
    await exposed('reentry','retry-finish');await exposed('reentry','finish-later')
    await unpaid('reentry')
    assert.equal(row.finishes.length,1,'reentry sends nothing by itself')
    await shot('reentry')
    // 5. The connection returns. Retry sends the same answers once; the server repeats.
    stale=false
    await tap('reentry','retry-finish')
    await id('results').waitFor({timeout:15000})
    assert.equal(row.finishes.length,2,'exactly one retry')
    const second=row.finishes[1]
    assert.ok(second.ask.key===t.key&&second.body.ok&&second.body.repeat&&second.body.score===first.body.score,'server repeat of the same round')
    assert.deepEqual(second.ask.moves,first.ask.moves,'same answers retried')
    const paid=await state(),a=paid.save,s0=before.save
    assert.deepEqual(paid.pending,[],'receipt closed')
    assert.equal(paid.last,t.key,'settled once')
    assert.equal(a.rounds,s0.rounds+1,'one round counted')
    assert.equal(a.stats.scale.count,s0.stats.scale.count+1,'one scale result')
    // The new round is prepended once; every earlier entry follows unchanged (the list may be capped).
    assert.ok(a.history.length>=1&&a.history.length<=s0.history.length+1,'history grew by at most one')
    assert.deepEqual(a.history.slice(1),s0.history.slice(0,a.history.length-1),'earlier history intact')
    assert.ok(a.history[0].seed===t.seed&&a.history[0].score===first.body.score,'history head is this round')
    assert.equal(a.history.filter(h=>h.seed===t.seed&&h.game==='scale').length,1,'one history entry')
    assert.equal(a.daily[second.body.daily.day+'/scale'],first.body.score,'daily result')
    row.reward={xp:a.xp-s0.xp,scouts:(a.scouts??0)-(s0.scouts??0),rounds:a.rounds-s0.rounds,score:first.body.score}
    await p.waitForFunction(n=>document.querySelector('[data-testid=result-score]')?.textContent===String(n),first.body.score)
    await exposed('results','result-return')
    await shot('results')
    // 6. Reenter again: nothing pending, nothing sent, nothing paid twice.
    await p.reload()
    await id('tab-Play').waitFor()
    await id('tab-Play').tap()
    await id('launch').waitFor()
    await paint()
    assert.equal(await id('resume-finish').count(),0,'no Check last round after settlement')
    assert.equal(await id('retry-finish').count(),0,'no Verify after settlement')
    const after=await state()
    assert.deepEqual(after.save.stats,paid.save.stats,'stats unchanged after reentry')
    assert.equal(after.save.xp,paid.save.xp,'xp unchanged after reentry')
    assert.equal(after.save.rounds,paid.save.rounds,'rounds unchanged after reentry')
    assert.deepEqual(after.pending,[]);assert.equal(after.last,t.key)
    assert.equal(row.finishes.length,2,'no further finish after reentry')
    assert.deepEqual(row.errors,[],'no page errors')
    assert.ok(row.blocked.every(b=>b!=='round.finish'),'no blocked finish')
    row.pass=true
    console.log('PASS',key,JSON.stringify({tabs:row.keyboard,reward:row.reward,staleFailures:row.stale.status,blocked:[...new Set(row.blocked)]}))
  }catch(e){
    row.failure=e.message
    console.log('FAIL',key,e.message)
    await shot('failure').catch(()=>{})
  }finally{
    await writeFile(out+key+'.json',JSON.stringify(row,null,1))
    await ctx.close();await browser.close()
  }
  summary.push(row)
}
for(const k of chosen)await run(k)
process.exitCode=summary.every(r=>r.pass)?0:1
