import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import panels from '../content/top/panels.json' with {type:'json'}
import bank from '../content/lasso/groups.json' with {type:'json'}
import {topName,topScope} from '../packages/game-core/top.ts'
import {nobody,nobodyPanel} from '../packages/game-core/nobody.ts'
import {earnedCollections} from '../packages/game-core/expedition.ts'
import {reward} from '../packages/game-core/progress.ts'
import {takeIsland} from '../packages/game-core/achievements.ts'
import {translate} from '../src/words.ts'

const before=process.argv.includes('--before')
const base=process.env.GAME_URL??('http://127.0.0.1:'+(before?8687:8689)+'/')
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
if(before)assert.equal(new URL(base).port,'8687')
const portrait={width:320,height:568},wide={width:568,height:234}
const languages={
 en:['Tie','Plot','9 right','Pair','9 correct in a row'],
 sr:['Нерешено','Поље','9 тачних','Пар','9 тачних заредом'],
 bs:['Neriješeno','Polje','9 tačnih','Par','9 tačnih zaredom'],
 hr:['Neriješeno','Polje','9 točnih','Par','9 točnih zaredom'],
}
const b=await chromium.launch()
try{
 for(const locale of process.env.LOCALES?.split(',')??Object.keys(languages))await guest(locale)
}finally{await b.close()}

async function guest(locale){
 const [tie,plot,right,pairLabel,streak]=languages[locale]
 const t=k=>translate(locale,k)
 const ctx=await b.newContext({viewport:locale==='en'?{width:390,height:844}:portrait,locale,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
 const p=await ctx.newPage(),id=k=>p.getByTestId(k),tap=k=>id(k).tap(),clean=s=>s.replace(/\s+/g,' ').trim(),txt=async k=>clean(await id(k).innerText())
 const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')))
 p.setDefaultTimeout(8000)
 await ctx.routeWebSocket('**/*',s=>s.close())
 await ctx.route('**/*',async r=>{
  const req=r.request()
  if(req.method()!=='GET'||new URL(req.url()).origin+'/'!==base)return r.abort()
  if(req.resourceType()!=='document')return r.continue()
  const response=await r.fetch({maxRedirects:0})
  return r.fulfill({response,body:(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')})
 })
 async function select(n){
  await id('plot-'+n).waitFor()
  if(await id('plot-'+n).getAttribute('aria-pressed')!=='true'){
    // On short maps the score is itself the visible press target over the plot.
    await tap((await id('score-'+n).isVisible()?'score-':'plot-')+n)
  }
  assert.equal(await id('plot-'+n).getAttribute('aria-pressed'),'true')

 }
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 const shot=async name=>{
  const {width,height}=p.viewportSize()
  await p.screenshot({path:'.cache/quality/cipher/solo-progress/'+new URL(base).port+'/'+locale+'-'+width+'x'+height+'-'+name+'.png'})
 }
 const selected=async n=>assert.equal(await id('plot-'+n).getAttribute('aria-pressed'),'true','selection '+n)
 async function fit(k){
  await id(k).waitFor()
  const ok=await id(k).evaluate(el=>{
   const r=el.getBoundingClientRect()
   return r.width>0&&r.height>0&&r.left>=-1&&r.top>=-1&&r.bottom<=innerHeight+1&&r.right<=innerWidth+1&&
    [el,...el.querySelectorAll('*')].filter(x=>!x.childElementCount&&x.textContent.trim()).every(x=>x.scrollWidth<=x.clientWidth+1&&x.scrollHeight<=x.clientHeight+1)
  })
  assert.ok(ok,k+' clipped')
 }
 async function finish(n,points,retry=false){
  const start=await read()
  if(!retry){await select(n);await tap('attack')}
  else {await tap('retry');await id('top-left').waitFor();assert.deepEqual((await read()).preview,start.preview)}
  if(n===8){
   const q=await txt('arena-marquee')
   const panel=Array.from({length:12},(_,i)=>nobodyPanel(nobody.generate(i,'easy',locale),0)).find(x=>clean(x.question)===q)
   assert.ok(panel,q)
   await id('answer').fill(panel.picks[0].name)
   await tap('answer-submit');await tap('nobody-next')
  }else if(n===11||n===5){
   await id('tile-0').waitFor()
   const words=await Promise.all(Array.from({length:16},(_,i)=>id('tile-'+i).getAttribute('aria-label')))
   const groups=bank[locale].map(g=>words.flatMap((w,i)=>g.words.some(v=>v.toLowerCase()===w.toLowerCase())?[i]:[])).filter(g=>g.length===4)
   assert.equal(groups.length,4)
   for(const group of groups){for(const j of group)await tap('tile-'+j);await tap('lasso-pull')}
  }else{
   const scope=await txt('top-scope'),kind=Object.keys(topScope).find(k=>topScope[k][locale].replace(' · ',' ')===scope.replace(' · ',' '))
   assert.ok(kind,scope)
   for(let i=0;i<10;i++){
    await id('top-left').waitFor()
    const pair=[]
    for(const side of [0,1]){
     const name=(await txt('top-name-'+side)).replace(/\u00ad/g,'')
     pair.push(panels[kind].find(c=>topName(c,locale)===name))
    }
    assert.ok(pair.every(Boolean),scope)
    const left=(pair[0].value>pair[1].value)!==(kind==='birth')
    const miss=i*10===points
    await tap(left!==miss?'top-left':'top-right')
    await tap('top-next')
    if(miss)break
   }
  }
  await id('retry').waitFor()
  const {save,preview}=await read(),[entry,...prior]=save.history
  assert.equal(save.rounds,start.save.rounds+1)
  assert.deepEqual(prior,start.save.history)
  assert.equal(entry.game,n===8?'nobody':n===11||n===5?'lasso':'top')
  assert.equal(entry.mode,'endless')
  if(points!=null)assert.equal(entry.score,points)
  assert.deepEqual(preview,takeIsland(n,start.preview,entry.score))
  const expected=reward(start.save,entry)
  for(const field of ['xp','stats','scouts','owned','opened','heroSkins','daily'])assert.deepEqual(save[field],expected[field],field)
  const verdict=await txt('result-verdict')
  console.log(locale,save.rounds,n+1,entry.score,verdict)
  if(retry)assert.notEqual(entry.seed,prior[0].seed)
  if(n===11&&start.preview[n]===100&&entry.score===100){
    assert.equal(verdict,t('Target 100 · Perfect'))
    assert.equal(await id('retry').getAttribute('aria-label'),t('Play endless'))
  }
  if(n===12&&points===80){
    await shot('tie')
    assert.equal(verdict,before?t('Target 80 · Great round'):tie+' · '+t('Beat 80'))
    assert.equal(await id('retry').getAttribute('aria-label'),t('Retry plot'))
    assert.equal(preview[12],undefined)
    await fit('result-verdict');await fit('retry')
    return
  }
  if(n===12||n===5||n===4&&points===80){
    assert.equal(verdict,t('Hex captured'))
    assert.equal(await id('retry').getAttribute('aria-label'),t('Play endless'))
  }
  await tap('result-return')
  await id('plot-7').waitFor()
  await selected(n)
 }
 async function check(n,held){
  const top=n===12,score=top?80:71,source=top?5:12,best=top?80:100
  await selected(held)
  assert.equal(await id('map-suggestion').count(),before?0:1)
  assert.equal(await id('map-progress').count(),0)
  await select(n)
  const label=await id('plot-'+n).getAttribute('aria-label')
  console.log(locale,label,await txt('map-status'))
  await shot('plot-'+(n+1))
  assert.ok(label.startsWith(t(top?'Top That':'Lasso')))
  if(before){assert.equal(await id('map-progress').count(),0);return}
  assert.ok(label.includes(plot+' '+source+' · '+t('Best '+best)+'. '+t('Beat '+score)+'.'),label)
  if(top)assert.ok(label.endsWith(streak+'.'))
  assert.equal(await txt('map-progress'),'>'+score+' · '+(top?right:pairLabel+' 1/2'))
  assert.equal(await id('score-'+n).getByTestId('map-suggestion').count(),1)
  await fit('map-progress')
 }
 async function reload(){
  const old=await read()
  await p.reload()
  await id('plot-7').waitFor()
  const now=await read()
  assert.deepEqual(now.preview,old.preview)
  assert.deepEqual(now.save.history,old.save.history)
  await selected(7)
 }
 try{
  await p.goto(base)
  await id('drop').waitFor()
  // Guest display preferences only. All marks and collection progress come from play.
  if(locale!=='en'){
    await p.waitForFunction(()=>!!localStorage.getItem('witlands.journey.2'))
    await p.evaluate(l=>{
      const k='witlands.journey.2',j=JSON.parse(localStorage.getItem(k))
      j.save.locale=l
      Object.assign(j.save.settings,{large:true,reduced:true})
      localStorage.setItem(k,JSON.stringify(j))
    },locale)
    await p.reload()
  }
  await tap('size-plus');await tap('drop');await id('plot-7').waitFor()
  assert.equal((await read()).save.rounds,1)
  for(const n of [8,8,8,11,11,11])await finish(n)
  for(const s of [0,10,80])await finish(4,s)
  const {preview,save}=await read()
  assert.equal(save.locale,locale)
  if(locale!=='en')assert.equal(save.settings.large,true)
  assert.equal(preview[11],100)
  assert.ok([0,4].every(i=>earnedCollections(save).includes(i)))
  await check(12,4)
  await reload()
  if(locale==='sr')await p.setViewportSize(wide)
  await check(12,7)
  await finish(12,80)
  await finish(12,90,true)
  await check(5,12)
  if(locale==='sr')await p.setViewportSize(portrait)
  await reload()
  await check(5,7)
  await finish(5,100)
  await reload()
  assert.equal(await id('map-suggestion').count(),0)
  assert.deepEqual((await read()).preview,{...preview,12:90,5:100})
  assert.deepEqual(errors,[])
  console.log(locale,'passed')
 }catch(e){await shot('error');console.error(await p.locator('body').innerText());throw e}
 finally{await ctx.close()}
}
