import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {lasso} from '../packages/game-core/lasso.ts'
import {generateLassoWorkshop} from '../packages/game-core/lassoWorkshop.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8621/'
assert(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const before=process.argv.includes('--before')
assert.notEqual(before,process.argv.includes('--strict'))
const engine=process.argv.includes('--webkit')?webkit:chromium
const dir='.cache/quality/mesa/lasso-counter/'+new URL(base).port+'/'+engine.name()
await mkdir(dir,{recursive:true})
const browser=await engine.launch()
async function run(locale,kind,width,height){
 const sr=locale==='sr',seed=sr?194:109,workshop=kind==='workshop',calm=kind==='calm',loss=kind==='loss',tag=[locale,kind,width].join('-')
 const ctx=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,locale,serviceWorkers:'block',
  reducedMotion:calm||workshop&&sr?'reduce':'no-preference'})
 try{
  await ctx.routeWebSocket('**/*',s=>s.close())
  await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
  const p=await ctx.newPage(),id=k=>p.getByTestId(k),shot=k=>p.screenshot({path:dir+'/'+tag+'-'+k+'.png'})
  const errors=[],log=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(12000)
  const tap=async k=>{
   const el=id(k)
   await el.waitFor()
   const {x,y,width:w,height:h}=await el.boundingBox(),point=[x+w/2,y+h/2]
   assert(await el.evaluate((e,[a,b])=>e.contains(document.elementFromPoint(a,b)),point),k)
   await p.touchscreen.tap(...point)
  }
  await p.goto(base+'?locale='+locale+'&large=1'+(workshop?'':'&game=lasso&mode=endless&difficulty=easy&seed='+seed+(calm?'&variant=calm':'')))
  if(workshop){
   for(const k of ['size-plus','drop','tab-Play','pick-lasso','mode-endless','workshop-start']){
    await id(k).waitFor()
    if(k==='drop')await p.waitForFunction(()=>document.querySelector('[data-testid=drop]')?.ariaDisabled!=='true')
    if(await id('network-notice').isVisible())await id('network-notice').tap()
    await id(k).tap()
   }
  }
  await id('tile-15').waitFor()
  const round=workshop?generateLassoWorkshop(Number(await id('workshop').getAttribute('data-workshop-seed')),locale,true):lasso.generate(seed,'easy',locale,'endless',calm?'calm':undefined)
  assert.deepEqual(await p.locator('[data-testid^="tile-"]').evaluateAll(ns=>ns.map(n=>n.ariaLabel)),round.words)
  await p.waitForTimeout(550)
  async function inspect(stage,n,lives){
   const final=stage==='final'
   const label=await id('lasso-ropes').getAttribute('aria-label')
   assert(label.includes(String(lives)),label)
   if(!before){
    const expected=workshop||final?(sr?'Групе':locale==='en'?'Groups':'Grupe'):(sr?'Макс.':locale==='en'?'Max':'Maks.')
    assert.equal(await id('lasso-caption').innerText(),expected)
    if(!workshop)assert.equal(await id('lasso-progress').innerText(),n+'/4')
   }
   if(workshop){
    assert.equal(await id('workshop-count').innerText(),n+'/4')
    for(const k of ['lasso-speed','lasso-worth','lasso-score'])assert.equal(await id(k).count(),0)
   }else{
    assert.equal(await id('lasso-speed').count(),calm?0:1)
    if(final&&!before)assert.equal(await id('lasso-worth').count(),0)
    else assert.equal(await id('lasso-worth').innerText(),String(final&&loss?0:100-(4-lives)*5))
   }
   const data=await p.evaluate(()=>{
    const bounds={},issues=[]
    const keys=['lasso-ropes','lasso-recall','lasso-worth','lasso-speed','lasso-pull','lasso-continue','lasso-drop','lasso-score','workshop-count','workshop-review','lasso-progress','lasso-caption']
    for(const k of keys){
     const el=document.querySelector('[data-testid="'+k+'"]')
     if(!el)continue
     const r=el.getBoundingClientRect()
     bounds[k]=[r.x,r.y,r.width,r.height]
     if(r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5)issues.push(k+' offscreen')
     if(el.role==='button'&&Math.min(r.width,r.height)<43.9)issues.push(k+' small')
     for(const child of [el,...el.querySelectorAll('div')])if(!child.childElementCount&&child.innerText&&(child.scrollWidth>child.clientWidth+1||child.scrollHeight>child.clientHeight+1))issues.push(k+' clipped')
    }
    const caption=document.querySelector('[data-testid=lasso-caption]')
    if(caption){
     const plate=caption.parentElement.parentElement.parentElement
     const r=plate.getBoundingClientRect()
     for(const e of plate.querySelectorAll('div')){
      if(e.childElementCount||!e.innerText)continue
      const b=e.getBoundingClientRect()
      if(b.left<r.left-1||b.right>r.right+1||b.top<r.top-1||b.bottom>r.bottom+1||e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1)issues.push('header '+e.innerText)
     }
    }
    return {bounds,issues}
   })
   log.push({stage,...data})
   await shot(stage)
   if(!before)assert.deepEqual(data.issues,[],tag+' '+stage+JSON.stringify(data.issues))
  }
  await inspect('start',0,4)
  const groups=round.groups.map(g=>g.members)
  const misses=groups[1].map(extra=>[...groups[0].slice(0,3),extra])
  const pulls=loss?misses:[misses[0],...groups]
  for(const [i,words] of pulls.entries()){
   for(const n of words)await tap('tile-'+n)
   assert(await id('lasso-pull').isEnabled())
   if(i===0)await inspect('ready',0,4)
   await tap('lasso-pull')
   if(i===pulls.length-1)break
   await p.waitForFunction(([i,tile,free])=>{
    const el=n=>document.querySelector('[data-testid=tile-'+n+']')
    return (i?el(tile).getAttribute('aria-hidden')==='true':!!document.querySelector('[data-testid=lasso-recall]')||!document.querySelector('[data-testid^=tile-][aria-pressed=true]'))&&el(free).getAttribute('aria-disabled')!=='true'
   },[loss?0:i,words[0],loss?groups[0][0]:groups[i][0]])
   await p.waitForTimeout(550)
   if(!i||i===1&&!loss)await inspect(i?'first':'miss',i,3)
  }
  await id(workshop?'workshop-review':'lasso-score').waitFor()
  await inspect('final',loss?0:4,loss?0:3)
  if(!workshop){
   assert.equal(await id('lasso-score').innerText(),loss?'0':'95')
   if(calm||loss)await tap('lasso-continue')
   await id('results').waitFor()
   const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.history[0])
   assert.equal(saved.game,'lasso')
   assert.equal(saved.seed,seed)
   assert.equal(saved.score,lasso.score({round,moves:{pulls},elapsedMs:saved.ms}))
   assert.equal(saved.score,loss?0:95)
  }
  else {await tap('workshop-review');await id('workshop-book').waitFor()}
  assert.deepEqual(errors,[])
  await writeFile(dir+'/'+tag+'.json',JSON.stringify(log))
  console.log(tag,workshop?'4/4':loss?'0':'95')
 }finally{await ctx.close()}
}
try{
 let runs=0
 for(const args of [['sr','timed',320,568],['en','calm',568,234],['sr','workshop',320,568],['en','timed',390,844],['sr','timed',568,234],['en','workshop',568,234],
   ['hr','loss',568,234],['bs','calm',320,568],['sr','workshop',568,234]]){
    if(!process.env.CASE||args.join('-').includes(process.env.CASE)){await run(...args);runs++}
   }
 assert(runs>0)
}finally{await browser.close()}
