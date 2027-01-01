import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {init,reward} from '../packages/game-core/progress.ts'
import {earnedCollections} from '../packages/game-core/expedition.ts'
import {collections} from '../packages/game-core/realmWardrobe.ts'
import {replayScale} from '../packages/game-core/scaleRevision.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8560/'
assert(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const mode=process.argv[2]
const gallery=mode==='--gallery'
assert((gallery||['--before','--strict'].includes(mode))&&process.argv.length===3)
const out='.cache/quality/mesa/wardrobe-short/'+new URL(base).port+'/'+mode.slice(2)+'/'
const storage='witlands.journey.2'
await mkdir(out,{recursive:true})

// Only the pre-round local progression is synthetic. No tickets or guest data are seeded.
function fixture(locale){
  let s={...init(locale),started:true,chosen:true}
  Object.assign(s.settings,{large:locale==='sr',sound:false,haptics:false,music:false})
  for(const [game,count] of [['perfect',5],['line',4],['scale',2]])
    for(let seed=1;seed<=count;seed++)
      s=reward(s,{game,seed,mode:'endless',day:'2026-12-30',ms:2500,score:40})
  assert.deepEqual(earnedCollections(s),[])
  return s
}

// Include the nested Results scroller. A visible outer rectangle alone can be misleading.
function bounds(el){
  const r=el.getBoundingClientRect()
  let l=0,t=0,b=innerHeight,h=innerWidth
  const scroll=[],horizontal=[]
  for(let e=el.parentElement;e;e=e.parentElement){
    const v=e.getBoundingClientRect(),s=getComputedStyle(e)
    if(['auto','scroll'].includes(s.overflowX)&&e.scrollWidth>e.clientWidth+1)horizontal.push([e.scrollLeft,e.scrollWidth-e.clientWidth])
    if(s.overflowX!=='visible'){l=Math.max(l,v.left);h=Math.min(h,v.right)}
    if(s.overflowY!=='visible'){
      t=Math.max(t,v.top);b=Math.min(b,v.bottom)
      if(e.scrollHeight>e.clientHeight+1)scroll.push([e.scrollTop,e.scrollHeight-e.clientHeight])
    }
  }
  const point=[r.x+r.width/2,r.y+r.height/2]
  const withinRow=t<=r.y+1&&b>=r.bottom-1&&horizontal.length>0&&(r.right>h+1||r.left<l-1)
  return {withinRow,rect:[r.x,r.y,r.width,r.height].map(Math.round),point,scroll,horizontal,
    fits:r.left>=l-1&&r.top>=t-1&&r.right<=h+1&&r.bottom<=b+1,
    height:Math.round(Math.max(0,Math.min(b,r.bottom)-Math.max(t,r.top))),
    hit:el.contains(document.elementFromPoint(...point)),size:r.width>=43.5&&r.height>=43.5}
}

async function run(browser,locale,path){
  const sr=locale==='sr',tag=browser.browserType().name()+'-'+locale+'-'+path
  const ctx=await browser.newContext({viewport:gallery?{width:550,height:234}:sr?{width:568,height:234}:{width:844,height:390},
    isMobile:true,hasTouch:true,locale,serviceWorkers:'block'})
  const p=await ctx.newPage(),id=k=>p.getByTestId(k)
  p.setDefaultTimeout(9000)
  const row={tag,views:{},issues:[],hello:0,taps:[]}
  p.on('pageerror',()=>row.issues.push('page exception'))
  p.on('crash',()=>row.issues.push('page crashed'))
  const starts=[],ends=[]
  let guest,stage='boot'
  const state=()=>p.evaluate(k=>{
    const j=JSON.parse(localStorage.getItem(k))
    return {save:j.save,scouts:j.solo.players.traveller.scouts,key:j.lastSettlement,pending:j.unconfirmed?.length??0}
  },storage)
  const paint=()=>p.evaluate(async()=>{
    await document.fonts.ready
    for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)
  })
  const shot=label=>p.screenshot({path:out+tag+'-'+label+'.png'})
  const note=(ok,label)=>{if(!ok)row.issues.push(label)}
  async function inspect(label,...keys){
    stage=label
    await id(keys[0]).waitFor()
    await paint()
    const view=row.views[label]={}
    for(const k of keys){
      const m=view[k]=await id(k).evaluate(bounds)
      if(k==='hero-keepers'||k==='petal-cheer'||k.startsWith('tab-')||k==='petal-back'||k==='petal-return'||k==='petal-equip')
        note(m.fits&&m.hit&&m.size,label+' '+k)
    }
    await shot(label)
    return view
  }
  async function tap(k){
    stage=k
    const el=id(k)
    await el.waitFor()
    await paint()
    let m=await el.evaluate(bounds)
    const touch={k,before:m}
    row.taps.push(touch)
    if(!m.fits||!m.hit){
      await el.evaluate(node=>{
        for(let e=node.parentElement;e;e=e.parentElement){
          const style=getComputedStyle(e)
          const r=node.getBoundingClientRect(),v=e.getBoundingClientRect()
          if(['auto','scroll'].includes(style.overflowX)&&e.scrollWidth>e.clientWidth)
            e.scrollLeft+=r.x+r.width/2-v.x-v.width/2
          if(['auto','scroll'].includes(style.overflowY)&&e.scrollHeight>e.clientHeight)
            e.scrollTop+=r.y+r.height/2-v.y-v.height/2
        }
      })
      await paint()
      m=await el.evaluate(bounds)
      touch.after=m
      if(['hero-keepers','petal-equip','petal-return'].includes(k))await shot('scroll-'+k)
    }
    note(m.size&&m.fits,'partial tap '+k)
    assert(m.hit)
    await p.touchscreen.tap(...m.point)
  }
  async function boot(reload){
    const [res]=await Promise.all([
      p.waitForResponse(r=>r.url()===base+'_play'&&r.request().postDataJSON().op==='daily.status'),
      reload?p.reload():p.goto(base+"?locale="+locale+(sr||gallery?"&large=1":""))
    ])
    const body=await res.json()
    assert(body.ok)
    return body.games.scale
  }
  async function hero(){
    await tap('tab-Hero')
    await inspect('hero','hero-keepers','hero-pose','tab-Map')
    await tap('hero-keepers')
    await id('petal-wardrobe').waitFor()
  }
  async function wardrobe(label,world,action){
    const family=collections[world]
    await id(action).waitFor()
    await paint()
    assert.equal(await id(family.id).getAttribute('aria-pressed'),'true')
    const selected=p.getByTestId(/^petal-[0-7]$/).and(p.locator('[aria-pressed=true]'))
    const x=family.looks[Number((await selected.getAttribute('data-testid')).slice(-1))]
    assert.equal(await id('petal-title').innerText(),x.name[locale])
    await p.waitForFunction(name=>[...document.images].some(img=>img.src.includes('/'+name+'.')&&img.naturalWidth&&img.parentElement.clientWidth>70),x.art)
    const image=p.locator('[data-testid=petal-wardrobe] img[src*="/'+x.art+'."]').first()
    const view=await inspect(label,'petal-title','petal-back',...collections.map(f=>f.id),'petal-cheer','petal-compare','petal-companion',...family.looks.map(x=>'petal-'+x.index),action)
    view.stage=await image.locator('..').evaluate(bounds)
    note(view.stage.fits&&view.stage.rect[2]>70,label+' stage')
    note(view['petal-title'].fits,label+' title')
    const usable=m=>m.size&&(m.fits&&m.hit||m.withinRow)
    note(collections.every(f=>usable(view[f.id])),label+' tabs')
    note(family.looks.every(x=>usable(view['petal-'+x.index])),label+' choices')
    note(['petal-companion','petal-compare'].every(k=>usable(view[k])),label+' tools')
    return x
  }
  async function pick(x){
    await tap('petal-'+x.index)
    await id('petal-'+x.index).and(p.locator('[aria-pressed=true]')).waitFor()
    assert.equal(await id('petal-title').innerText(),x.name[locale])
  }
  async function preview(world){
    const old=await state()
    await pick(collections[world].looks[7])
    await id('petal-return').waitFor()
    assert.equal(await id('petal-equip').count(),0)
    await shot('preview-'+world+'-'+p.viewportSize().width)
    assert.deepEqual(await state(),old)
  }
  async function inspectGallery(){
    // Try every real card without an inventory grant. Check text bounds as
    // well as the visible controls, including the longest companion names.
    row.frames=[]
    const keys=['petal-title','wardrobe-realm','wardrobe-goal','petal-return','petal-back',
      'petal-compare','petal-companion','petal-cheer',...collections.map(f=>f.id),
      ...collections[0].looks.map(x=>'petal-'+x.index)]
    async function check(label,art){
      stage=label
      const figure=p.locator('[data-testid=petal-wardrobe] img[src*="/'+art+'."]').first()
      await figure.evaluate(img=>img.decode())
      await paint()
      const visual=await figure.locator('..').evaluate(bounds)
      const bad=[]
      if(!visual.fits||visual.rect[2]<=70)bad.push('model')
      const fields=await p.getByTestId('petal-wardrobe').evaluate(root=>{
        const rows={}
        for(const node of root.querySelectorAll('[data-testid]')){
          const r=node.getBoundingClientRect(),pt=[r.x+r.width/2,r.y+r.height/2]
          const button=node.getAttribute('role')==='button'
          rows[node.dataset.testid]=r.x>=-1&&r.y>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&
            (!button||r.width>=43.5&&r.height>=43.5&&node.contains(document.elementFromPoint(...pt)))&&
            node.scrollWidth<=node.clientWidth+2&&node.scrollHeight<=node.clientHeight+2
        }
        return rows
      })
      for(const k of keys)if(!fields[k])bad.push(k)
      if('petal-equip' in fields)bad.push('unexpected Equip')
      row.frames.push([label,visual.rect,bad])
      if(bad.length){
        note(false,label+' '+bad.join(','))
        if(row.issues.length<4)await shot(label)
      }
    }
    for(const f of collections){
      await tap(f.id)
      for(const x of f.looks){
        await pick(x)
        await check(f.id+'-'+x.index,x.art)
        await tap('petal-companion')
        assert.equal(await id('petal-title').innerText(),x.companion[locale])
        await check(f.id+'-pet-'+x.index,x.pet)
        if(f.id==='family-frostveil'&&x.index===7)await shot(f.id+'-pet')
        await tap('petal-companion')
      }
      const last=f.looks[7]
      await tap('petal-compare')
      await id('petal-pair-3').waitFor()
      await check(f.id+'-pair',last.art)
      await shot(f.id+'-pair')
      await tap('petal-pair-3')
      assert.equal(await id('petal-title').innerText(),f.looks[3].name[locale])
      await tap('petal-compare')
      await id('petal-pair-3').waitFor({state:'detached'})
    }
    assert.equal(row.frames.length,102)
    note(row.taps.every(t=>!t.after),'required scrolling')
  }
  try{
    await ctx.routeWebSocket('**/*',s=>s.close())
    await ctx.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url())
      if(url.origin+'/'!==base)return route.abort()
      if(req.method()==='GET')return route.continue()
      if(req.method()!=='POST'||url.pathname!=='/_play')return route.abort()
      const ask=req.postDataJSON(),op=ask.op
      if(['daily.status','look.set','sync'].includes(op))return route.continue()
      if(!['hello','round.start','round.finish'].includes(op))return route.abort()
      const response=await route.fetch({maxRedirects:0,maxRetries:0})
      const body=await response.json()
      if(op==='hello'){
        if(!body.user||guest&&guest!==body.user)row.identityError=true
        guest=body.user
        row.hello++
      }else if(op==='round.start')starts.push(body.ticket)
      else{
        ends.push({ask,body})
        if(ends.length===1&&response.status()===200&&body.ok)return route.abort('connectionreset')
      }
      return route.fulfill({response})
    })
    await boot(false)
    if(path==='guest'){
      await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
      await tap('size-plus')
      await tap('drop')
      await id('plotNext').waitFor()
      const initial=await state()
      assert.equal(initial.save.rounds,1)
      await hero()
      if(gallery){
        await inspectGallery()
        await tap('petal-return')
        await id('hero-keepers').waitFor()
        assert.deepEqual((await state()).save,initial.save)
        assert(!row.identityError&&row.hello&&starts.length===0&&ends.length===0)
        row.complete=true
        return
      }
      await wardrobe('first',0,'petal-return')
      await tap(collections[4].id)
      await pick(collections[4].looks[2])
      await wardrobe('locked',4,'petal-return')
      await preview(4)
      await tap('petal-return')
      await id('hero-keepers').waitFor()
      assert.deepEqual((await state()).save,initial.save)
      assert(!row.identityError&&row.hello&&starts.length===0&&ends.length===0)
      row.complete=true
      return
    }
    await p.waitForFunction(k=>!!localStorage.getItem(k),storage)
    await p.evaluate(([k,s])=>{
      const j=JSON.parse(localStorage.getItem(k))
      j.save=s
      j.solo.players.traveller.scouts=s.scouts
      localStorage.setItem(k,JSON.stringify(j))
    },[storage,fixture(locale)])
    await boot(true)
    for(const k of ['tab-Play','pick-scale','mode-daily','launch'])await tap(k)
    await p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
    const before=await state(),s=before.save,t=starts[0]
    assert(s.rounds===11&&t.key&&t.locale===locale&&t.id==='scale'&&t.mode==='daily')
    await tap('size-plus')
    await tap('drop')
    await inspect('lost','retry-finish','finish-later')
    const first=ends[0]
    assert(first.ask.key===t.key&&first.body.ok&&!first.body.repeat)
    const replay=replayScale(t,first.ask.moves,first.body.elapsedMs)
    assert(replay.ok&&replay.score===first.body.score)
    const unpaid=async()=>{
      assert.equal(ends.length,1)
      assert.deepEqual(await state(),{...before,pending:1})
    }
    await unpaid()
    const daily=await boot(true)
    assert(daily.state==='done'&&daily.score===replay.score)
    await inspect('recover','recover-finish','retry-finish','finish-later')
    await tap('finish-later')
    await inspect('play','resume-finish','play-rule','launch','tab-Map')
    await tap('resume-finish')
    await inspect('resume','retry-finish','finish-later')
    await unpaid()
    await tap('retry-finish')
    await id('results').waitFor()
    const {ask,body}=ends[1]
    assert(ask.key===t.key&&body.ok&&body.repeat&&body.score===replay.score)
    assert.deepEqual(ask.moves,first.ask.moves)
    const paid=await state(),a=paid.save
    assert.equal(a.daily[body.daily.day+'/scale'],body.score)
    assert.equal(a.stats.scale.count,s.stats.scale.count+1)
    assert(paid.key===t.key&&!paid.pending&&paid.scouts===before.scouts+1&&a.scouts===s.scouts+1)
    assert(a.rounds===12&&a.history[0].seed===t.seed&&a.history[0].score===body.score)
    assert.deepEqual(a.history.slice(1),s.history)
    assert.deepEqual(earnedCollections(a),[3,4])
    row.reward={xp:a.xp-s.xp,scouts:a.scouts-s.scouts,rounds:a.rounds}
    assert.equal(row.reward.xp,10+Math.ceil(body.score*.6))
    const awards=['outfit-earned-3','outfit-earned-4']
    await p.waitForFunction(n=>document.querySelector('[data-testid=result-score]')?.textContent===String(n),body.score)
    await inspect('results','result-score','result-stats','outfit-total',...awards,'share','retry','result-return')
    assert((await id('result-stats').innerText()).includes('+'+row.reward.xp))
    assert((await id('outfit-total').innerText()).includes('2'))
    assert.equal(await p.locator('[data-testid^="outfit-earned-"]').count(),2)
    let current=paid
    for(const i of [3,4]){
      await tap('outfit-earned-'+i)
      await wardrobe('earned-'+i,i,'petal-equip')
      await preview(i)
      const x=collections[i].looks[i===3?2:1]
      await pick(x)
      await wardrobe('offer-'+i,i,'petal-equip')
      await tap('petal-cheer')
      const frame=p.locator('[data-testid=petal-wardrobe] img[src*="/'+x.cheer+'."]').first()
      await frame.evaluate(img=>img.decode())
      const view=row.views['cheer-'+i]=await frame.locator('../..').evaluate(bounds)
      note(view.fits,'cheer clipped '+i)
      await shot('cheer-'+i)
      view.poses=await p.evaluate(name=>new Promise(resolve=>{
        const seen=[],start=performance.now()
        function sample(){
          const img=[...document.images].find(i=>i.src.includes('/'+name+'.'))
          if(!img||performance.now()-start>2200)return resolve(seen)
          const a=img.parentElement.getBoundingClientRect(),b=img.parentElement.parentElement.getBoundingClientRect()
          const n=Math.round((b.x-a.x)/b.width)+4*Math.round((b.y-a.y)/b.height)
          if(seen.at(-1)!==n)seen.push(n)
          requestAnimationFrame(sample)
        }
        sample()
      }),x.cheer)
      assert(new Set(view.poses).size>=2)
      if(i===3){
        await p.setViewportSize(sr?{width:320,height:568}:{width:390,height:844})
        await paint()
        assert.equal((await wardrobe('portrait',3,'petal-equip')).id,x.id)
        await preview(3)
        await pick(x)
        await p.setViewportSize(sr?{width:568,height:234}:{width:844,height:390})
        await paint()
        assert.equal((await wardrobe('rotated',3,'petal-equip')).id,x.id)
      }
      assert.deepEqual(await state(),current)
      await tap('petal-equip')
      await p.waitForFunction(([k,id])=>JSON.parse(localStorage.getItem(k)).save.realmOutfit===id,[storage,x.id])
      const worn=await state()
      assert.deepEqual(worn,{...current,save:{...current.save,role:x.role,realmOutfit:x.id}})
      current=worn
      await shot('equipped-'+i)
      await tap(i===3?'petal-equip':'petal-back')
      await id('results').waitFor()
      await p.waitForFunction(name=>[...document.images].some(img=>img.src.includes('/'+name+'.')&&img.naturalWidth),x.art)
      const back=await inspect('return-'+i,'result-score',...awards,'result-return')
      note(back['result-score'].fits&&back['result-return'].hit,'return '+i)
      await p.waitForFunction(n=>document.querySelector('[data-testid=result-score]')?.textContent===String(n),body.score)
      assert.deepEqual(await state(),current)
    }
    await tap('result-return')
    await id('map').waitFor()
    await id('plotNext').waitFor()
    await boot(true)
    await tap('tab-Play')
    await id('launch').waitFor()
    assert.equal(await id('resume-finish').count(),0)
    assert.deepEqual(await state(),current)
    await hero()
    assert.equal((await wardrobe('persisted',4,'petal-equip')).id,current.save.realmOutfit)
    assert.deepEqual(await state(),current)
    row.complete=true
    assert(!row.identityError&&row.hello>=4&&starts.length===1&&ends.length===2)
  }catch(e){
    row.error=stage+' '+e.name
    row.line=e.stack.match(/wardrobe-short\.mjs:(\d+)/)?.[1]
    await shot('error').catch(()=>row.issues.push('error screenshot unavailable'))
  }finally{
    await ctx.close()
    await writeFile(out+tag+'.json',JSON.stringify(row,null,2))
    console.log(tag,row.error??'complete',row.line??'',row.issues.length,'issues')
    if(!row.complete||row.error||mode!=='--before'&&row.issues.length)process.exitCode=1
  }
}
for(const engine of [chromium,webkit]){
  const browser=await engine.launch()
  try{
    if(gallery){
      for(const locale of ['sr','en','bs','hr'])await run(browser,locale,'guest')
    }else for(const locale of ['sr','en'])
      for(const path of ['guest','earned'])await run(browser,locale,path)
  }
  finally{await browser.close()}
}
