// Opening chain and private Top That link. No storage writes or substituted replies.
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {top,topTurns} from '../packages/game-core/top.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8551/'
assert(/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(base),'numeric loopback only')
const root=new URL(base)
const mode=process.argv[2]?.slice(2)
assert(['before','strict'].includes(mode))
const languages=process.argv.includes('--languages')
const out='.cache/quality/mesa/results-short/'+root.port+'/'+mode+(languages?'-languages':'')
await mkdir(out,{recursive:true})

// Intersect with the viewport and every clipping parent including nested summary scroll.
function bounds(el){
  const r=el.getBoundingClientRect()
  let left=0,right=innerWidth,top=0,bottom=innerHeight
  const scroll=[]
  for(let node=el.parentElement;node;node=node.parentElement){
    const rect=node.getBoundingClientRect(),style=getComputedStyle(node)
    if(style.overflowX!=='visible'){
      left=Math.max(left,rect.left)
      right=Math.min(right,rect.right)
    }
    if(style.overflowY!=='visible'){
      top=Math.max(top,rect.top)
      bottom=Math.min(bottom,rect.bottom)
      if(node.scrollHeight>node.clientHeight+1)
        scroll.push([node.dataset.testid??'inner',style.overflowY,node.scrollTop,node.scrollHeight-node.clientHeight])
    }
  }
  const point=[r.x+r.width/2,r.y+r.height/2]
  const hit=el.contains(document.elementFromPoint(...point))
  const rect=[r.x,r.y,r.width,r.height].map(Math.round)
  const fits=b=>b.width>0&&b.height>0&&b.left>=left-1&&b.right<=right+1&&b.top>=top-1&&b.bottom<=bottom+1
  const visible=Math.max(0,Math.min(bottom,r.bottom)-Math.max(top,r.top))
  const range=document.createRange(),walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
  let textFits=true
  for(let t=walker.nextNode();t;t=walker.nextNode()){
    if(!t.textContent.trim())continue
    range.selectNodeContents(t)
    for(const b of range.getClientRects())if(b.width&&!fits(b))textFits=false
  }
  return {rect,visible:Math.round(visible),fits:fits(r),textFits,hit,point,scroll}
}

async function play(browser,locale,width,height,game){
  const name=[browser.browserType().name(),locale,width,height,game].join('-')
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:true,
    locale:({en:'en-US',sr:'sr-RS',bs:'bs-BA',hr:'hr-HR'})[locale],serviceWorkers:'block'})
  const p=await ctx.newPage()
  p.setDefaultTimeout(9000)
  const id=k=>p.getByTestId(k)
  const row={name,hello:0,issues:[],views:{},recovery:[],operations:[]}
  let stage='boot',owner
  const check=(ok,msg)=>{if(!ok)row.issues.push(msg)}
  const frames=(n=3)=>p.evaluate(count=>new Promise(resolve=>{
    const frame=()=>--count?requestAnimationFrame(frame):resolve()
    requestAnimationFrame(frame)
  }),n)
  const shot=k=>p.screenshot({path:out+'/'+name+'-'+k+'.png'})
  const state=()=>p.evaluate(()=>{
    const s=JSON.parse(localStorage.getItem('witlands.journey.2')).save
    return {rounds:s.rounds,history:s.history.map(r=>[r.game,r.score]),xp:s.xp}
  })
  // Use coordinates, never a locator action that would scroll before measurement.
  async function expose(el){
    await el.evaluate(node=>{
      for(let e=node.parentElement;e;e=e.parentElement){
        if(!['auto','scroll'].includes(getComputedStyle(e).overflowY))continue
        const r=node.getBoundingClientRect(),v=e.getBoundingClientRect()
        e.scrollTop+=r.y+r.height/2-v.y-v.height/2
      }
    })
    await frames(5)
    return el.evaluate(bounds)
  }
  async function tap(k){
    stage=k
    const el=id(k)
    await el.waitFor()
    await frames()
    let b=await el.evaluate(bounds)
    if(!b.fits||!b.hit){
      row.recovery.push(k)
      b=await expose(el)
      if(['retry','result-return'].includes(k))await shot('reached-'+k)
    }
    assert(b.hit,'tap centre inaccessible')
    await p.touchscreen.tap(...b.point)
  }
  async function results(label,n){
    stage=label
    await id('results').waitFor()
    const saved=await state()
    const [kind,score]=saved.history[0]
    assert(kind===game&&saved.rounds===n&&saved.history.length===n)
    if(game==='top')assert.equal(score,10)
    await p.waitForFunction(s=>document.querySelector('[data-testid=result-score]')?.textContent===String(s),score)
    await p.evaluate(()=>document.fonts.ready.then(()=>true))
    await frames(5)
    const view=row.views[label]={saved}
    for(const k of ['result-score','result-stats','share','retry','result-return','result-atlas']){
      if(k==='result-atlas'&&!await id(k).count())continue
      const b=view[k]=await id(k).evaluate(bounds)
      const action=!['result-score','result-stats'].includes(k)
      check(b.fits&&b.textFits&&(!action||b.hit&&b.rect[2]>=44&&b.rect[3]>=44),label+' '+k)
    }
    await shot(label)
    const xp=points=>10+Math.ceil(points*.6)
    assert.equal(saved.xp,saved.history.reduce((sum,[,v])=>sum+xp(v),0))
    const stats=await id('result-stats').innerText()
    check(stats.includes('+'+xp(score)),label+' XP label')
    if(mode==='strict'&&height>=320)check(/\d+ \/ \d+ XP/.test(stats),label+' rank target')
    if(!view['result-score'].fits||!view['result-stats'].fits){
      view.summaryAfterScroll=await expose(id('result-stats'))
      await shot(label+'-summary')
      check(view.summaryAfterScroll.fits,label+' cannot expose stats')
    }
    if(!view.share.fits){
      view.shareAfterScroll=await expose(id('share'))
      check(view.shareAfterScroll.hit&&view.shareAfterScroll.fits,label+' cannot expose share')
    }
  }
  async function lock(){
    await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
    await tap('size-plus')
    await tap('drop')
    await id('scale-stamp').waitFor()
    await id('scale-stamp').waitFor({state:'detached'})
  }
  try{
    await ctx.routeWebSocket('**/*',s=>s.close())
    await ctx.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url())
      if(u.origin!==root.origin)return route.abort()
      if(req.method()==='GET')return route.continue()
      if(req.method()!=='POST'||u.pathname!=='/_play')return route.abort()
      const {op}=req.postDataJSON()
      if(!['hello','daily.status','sync','look.set','round.start','round.finish'].includes(op))return route.abort()
      const res=await route.fetch({maxRedirects:0,maxRetries:0})
      const body=await res.json()
      row.operations.push([op,!!body.ok])
      if(op==='hello'&&res.ok()&&body.ok&&body.user){
        check(!owner||owner===body.user,'guest changed')
        owner=body.user
        row.hello++
      }
      await route.fulfill({response:res})
    })
    const link=game==='top'?'&game=top&mode=endless&seed=870&difficulty=medium':''
    await p.goto(root.href+'?locale='+locale+(locale==='sr'||languages?'&large=1':'')+link,{waitUntil:'domcontentloaded'})
    if(game==='top'){
      const turns=topTurns(top.generate(870,'medium',locale,'endless'))
      for(const i of [0,1]){
        const side=i?1-turns[i].winner:turns[i].winner
        await tap(side?'top-right':'top-left')
        await tap('top-next')
      }
      await results('challenge',1)
    }else{
      await lock()
      await id('plotNext').waitFor()
      await tap('attack')
      for(let i=1;i<=6;i++)await lock()
      await results('chain',7)
      await tap('retry')
      await lock()
      await results('again',8)
    }
    await tap('result-return')
    stage='map'
    await id('map').waitFor()
    await id('plotNext').waitFor()
    await frames()
    await shot('map')
    const first=await id('realm-title').innerText()
    await tap('next-realm')
    await p.waitForFunction(s=>document.querySelector('[data-testid=realm-title]')?.innerText!==s,first)
    await id('plotNext').waitFor()
    await tap('previous-realm')
    await p.waitForFunction(s=>document.querySelector('[data-testid=realm-title]')?.innerText===s,first)
    await id('plotNext').waitFor()
    assert.deepEqual(await state(),Object.values(row.views).at(-1).saved)
    assert(row.hello>0)
    if(game==='scale'){
      assert.deepEqual(row.views.again.saved.history.slice(1),row.views.chain.saved.history)
      for(const op of ['round.start','round.finish'])
        assert.equal(row.operations.filter(([k,ok])=>k===op&&ok).length,1)
    }
  }catch(e){
    row.error=stage+' '+e.name
    if(await id('results').count())await shot('error').catch(()=>{})
  }finally{
    await ctx.close()
    await writeFile(out+'/'+name+'.json',JSON.stringify(row,null,2))
    console.log(name,row.error??'completed',row.issues.join(', '))
    if(row.error||mode==='strict'&&row.issues.length)process.exitCode=1
  }
}
for(const engine of [chromium,webkit]){
  const browser=await engine.launch()
  try{
    for(const [width,height] of languages?[[550,234],[640,280],[704,320]]:[[568,234],[568,320],[844,390]])
      for(const game of ['top','scale'])
        await Promise.all((languages?['bs','hr']:['en','sr']).map(locale=>play(browser,locale,width,height,game)))
  }finally{await browser.close()}
}
