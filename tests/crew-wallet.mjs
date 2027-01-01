import {nobody,nobodyPanel} from '../packages/game-core/nobody.ts'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {translate} from '../src/words.ts'

const clean=s=>s.replace(/\s+/g,' ').trim()
const base=process.env.GAME_URL,before=process.argv.includes('--before')
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
if(before)assert.equal(new URL(base).port,'8651')
const proof=process.env.WALLET_PROOF==='1'?'.cache/quality/amrudin/crew-wallet/'+new URL(base).port+'-'+Date.now():''
if(proof){await mkdir(proof,{recursive:true});console.log(proof)}
const browser=await chromium.launch()
try{
 for(const [locale,width,height] of [['sr',568,234],['en',320,568],['bs',390,844],['hr',320,568]]){
  const ctx=await browser.newContext({viewport:{width,height},locale,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
  const p=await ctx.newPage(),id=k=>p.getByTestId(k)
  const capture=async name=>{
    if(proof)await p.screenshot({path:proof+'/'+locale+'-'+name+'.png',animations:'disabled'})
  }
  p.setDefaultTimeout(7000)
  let offline=false
  const blocked=[],errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url())
    if(u.origin+'/'!==base)return r.abort()
    if(req.resourceType()==='document'&&req.method()==='GET'){
      const res=await r.fetch({maxRedirects:0})
      const html=await res.text(),marker='<meta name="witlands-local" content="in-memory">'
      offline=html.includes(marker)
      return r.fulfill({response:res,body:html.replace(marker,'')})
    }
    if(req.method()==='GET')return r.continue()
    blocked.push(req.method())
    return r.abort()
  })
  try{
   await p.goto(base+'?locale='+locale+'&large=1')
   await id('size-plus').tap();await id('drop').tap()
   await id('plotNext').waitFor()
   const tap=k=>id(k).tap()
   const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')))
   const text=k=>id(k).innerText().then(clean)
   const label=k=>id(k).getAttribute('aria-label')
   const tr=s=>translate(locale,s)
   const flag=n=>tr(['Greenfinches','Red Foxes'][n])
   const missing=async k=>assert.equal(await id(k).count(),0,k)
   const solo=[4,1]
   const balance=w=>[w.players.traveller.banners,w.players.traveller.scouts]
   async function readable(k){
     const loc=id(k)
     if(k==='crew-preview'&&width!==568)await loc.scrollIntoViewIfNeeded()
     const problem=await loc.evaluate(e=>{
       const b=e.getBoundingClientRect()
       const range=document.createRange()
       range.selectNodeContents(e)
       if(!b.width||!b.height||b.left<-.5||b.top<-.5||b.right>innerWidth+.5||b.bottom>innerHeight+.5)return 'off screen'
       if([...range.getClientRects()].some(r=>r.left<b.left-1||r.right>b.right+1||r.top<b.top-1||r.bottom>b.bottom+1))return 'text overflow'
       if(e.closest('[aria-hidden=true]'))return 'hidden'
     })
     assert.ok(!problem,k+' '+problem)
   }
   async function credit(n,size){
     const expected=tr('+1 scout')+' → '+flag(n)+' · '+size
     assert.equal(await text('crew-scout'),expected)
     await readable('crew-scout')
     const rect=await id('crew-scout').boundingBox()
     console.log(locale,'credit',expected,Math.round(rect.width)+'×'+Math.round(rect.height))
     const ax=await id('crew-scout').ariaSnapshot()
     assert.ok(ax.includes(expected),ax)
   }
   const amounts=([b,s])=>tr(b+' banners')+' · '+tr(s+(s===1?' scout':' scouts'))
   async function preview(n,size,pair,returning){
     const [fresh,saved,kept]={
       en:['New','Saved','Local · Solo map saved'],
       bs:['Nova','Sačuvana','Lokalno · Solo mapa ostaje'],
       hr:['Nova','Spremljena','Lokalno · Solo karta ostaje'],
       sr:['Нова','Сачувана','Локално · Соло мапа остаје']
     }[locale]
     const state=returning?saved:fresh
     const description=[tr('Local crew practice · solo map kept'),state,flag(n),tr(size+' hexes'),amounts(pair)].join(' · ')
     assert.equal(await label('crew-preview'),description)
     const visible=await text('crew-preview')
     assert.ok(visible.includes(kept)&&visible.includes(state),visible)
     assert.deepEqual(visible.match(/\d+/g),pair.map(String))
     await readable('crew-preview')
     if(width===568){
       const bottom=await id('tab-Map').boundingBox()
       for(const k of ['join','crew-preview','board-91','board-169']){
         const r=await id(k).boundingBox()
         assert.ok(r.y>=0&&r.y+r.height<=bottom.y+.5,k+' '+JSON.stringify(r))
       }
     }
   }
   async function verify(n,size,pair){
     const j=await read()
     assert.equal(j.save.crew,n)
     assert.deepEqual(balance(j.solo),solo)
     const w=n===null?j.solo:j.realm
     assert.equal(w.tiles.length,size)
     assert.deepEqual(balance(w),pair)
     assert.equal(j.save.scouts,pair[1])
     if(n!==null)assert.equal(w.players.traveller.crew,n)
     for(const [k,v] of [['banner',pair[0]+'/5'],['scout',String(pair[1])]]){
       assert.equal(await text('map-'+k),v)
       assert.ok((await label('resource-'+k)).endsWith(', '+v))
     }
   }
   async function join(n,size,prior){
     await tap('tab-Crew');await id('join').waitFor()
     await missing('crew-live');await missing('crew-solo')
     if(size===169)await tap('board-169')
     await p.getByRole('button',{name:flag(n),exact:true}).tap()
     const j=await read(),saved=j.reserves?.[n+'-'+size]
     assert.equal(!!saved,prior!==null)
     const pair=[5,prior??0]
     if(saved)assert.deepEqual(balance(saved),pair)
     if(before)await missing('crew-preview')
     else await preview(n,size,pair,!!saved)
     await capture((prior==null?'new-':'resume-')+n+'-'+size)
     await tap('join');await id('war-board').waitFor()
     await verify(n,size,pair)
   }
   async function leave(n,size,scouts){
     await tap('tab-Crew');await id('capital').waitFor()
     await missing('crew-preview')
     const exit=p.getByRole('button',{name:tr('Return to solo'),exact:true})
     const order=await p.locator('[role=button]').evaluateAll(es=>es.map(e=>e.dataset.testid||e.ariaLabel))
     if(before){
       await missing('crew-solo')
       assert.ok(order.indexOf(tr('Return to solo'))>order.indexOf('capital'))
       await exit.tap()
     }else{
       assert.ok(order.indexOf('campaign')<order.indexOf('crew-solo')&&order.indexOf('crew-solo')<order.indexOf('capital'),order.join(','))
       assert.equal(await label('crew-solo'),tr('Return to solo'))
       const note=tr('Keep both maps')+' · '+amounts(solo)
       assert.ok((await text('crew-solo')).includes(note),await text('crew-solo'))
       const hint=await id('crew-solo').evaluate(e=>document.getElementById(e.getAttribute('aria-describedby'))?.textContent)
       assert.equal(hint,note)
       if(scouts)await capture('solo')
       await tap('crew-solo')
     }
     await id('war-board').waitFor()
     await verify(null,91,solo)
     assert.deepEqual(balance((await read()).reserves[n+'-'+size]),[5,scouts])
   }
   async function win(n,size){
     await tap('islands');await id('plotNext').waitFor()
     const start=await read()
     await tap('plot-8');await tap('attack');await id('answer').waitFor()
     const q=clean(await id('arena-marquee').innerText())
     const panel=Array.from({length:12},(_,i)=>nobodyPanel(nobody.generate(i,'easy',locale),0)).find(x=>clean(x.question)===q)
     await id('answer').fill(panel.picks[0].name);await tap('answer-submit');await tap('nobody-next');await id('results').waitFor()
     const end=await read()
     assert.equal(end.save.rounds,start.save.rounds+1)
     assert.equal(end.save.scouts,start.save.scouts+1)
     assert.ok(end.save.stats.nobody.best>70)
     if(before||n===null)await missing('crew-scout')
     else {await credit(n,size);await capture('result')}
     if(n===null)solo[1]++
     await tap('result-return');await id('plotNext').waitFor()
     await verify(n,size,n===null?solo:[5,1])
   }
   assert.ok(offline)
   await verify(null,91,solo)
   const red=locale==='hr'||locale==='bs'
   const n=red?1:0,size=red?169:91,otherSize=260-size
   await join(n,size,null)
   await win(n,size)
   await leave(n,size,1)
   await win(null,91)
   await tap('tab-Crew');await tap('campaign');await id('war-board').waitFor()
   for(const [crew,tiles] of [[1-n,size],[n,otherSize],[1-n,otherSize]]){
     await join(crew,tiles,null)
     await leave(crew,tiles,0)
   }
   await p.reload();await id('war-board').waitFor()
   await join(1-n,size,0)
   await leave(1-n,size,0)
   await join(n,size,1)
   assert.deepEqual(errors,[])
   assert.deepEqual(blocked,[])
   console.log(locale,width,before?'baseline':'candidate','solo 4/2, restored',flag(n),size,'5/1, other three 5/0')
  }catch(e){console.error(width,blocked,(await p.locator('body').innerText()).slice(-300));throw e}
  finally{await ctx.close()}
 }
}finally{await browser.close()}
