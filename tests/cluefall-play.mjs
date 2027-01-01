import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {dealClue,playClue} from '../packages/game-core/cluefall.ts'
import {chain} from '../packages/game-core/scale.ts'
import {translate} from '../src/words.ts'

// Standalone, no browser. Memorize only the unordered sets from one deck.
if(process.argv.includes('--panels')){
 const signature=t=>[...t.options].sort().join(',')
 const known=new Map(),groups=new Map(),slots=[0,0,0,0]
 for(let i=0;i<14;i++){
  const t=dealClue(19,i)
  known.set(signature(t),t.card.answer)
 }
 assert.equal(known.size,14)
 let hits=0,heldOut=0
 for(let seed=0;seed<256;seed++)for(let i=0;i<14;i++){
  const t=dealClue(seed,i),k=signature(t),a=t.card.answer
  assert.ok(known.has(k)&&t.options.includes(a))
  if(!groups.has(k))groups.set(k,new Map())
  const counts=groups.get(k)
  counts.set(a,(counts.get(a)??0)+1)
  slots[t.options.indexOf(a)]++
  if(known.get(k)===a){hits++;if(seed!==19)heldOut++}
 }
 const values=[...groups.values()].flatMap(m=>[...m.values()])
 assert.equal(values.length,56)
 console.log({hits,heldOut,slots,min:Math.min(...values),max:Math.max(...values)})
 process.exit(0)
}

const base=process.env.GAME_URL,engine=process.env.BROWSER??'chromium'
assert.ok(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
assert.ok(['chromium','webkit'].includes(engine))
const out='.cache/quality/cipher/cluefall/'+new URL(base).port+'/'+engine
await mkdir(out,{recursive:true})
const seed=19
const profiles=[['en',320,568,false],['sr',320,568,true],['bs',568,234,true],['hr',640,320,true]]
const clean=s=>s.replace(/\s+/g,' ').trim()
const option=i=>'clue-option-'+i

async function visit(browser,[locale,width,height,large]){
 const ctx=await browser.newContext({locale,isMobile:true,hasTouch:true,viewport:{width,height},
  serviceWorkers:'block',acceptDownloads:false,reducedMotion:large?'reduce':'no-preference'})
 const errors=[]
 await ctx.routeWebSocket('**/*',socket=>{errors.push('socket');socket.close()})
 await ctx.route('**/*',r=>{
  const req=r.request(),url=new URL(req.url())
  if(url.origin+'/'!==base){errors.push('external');return r.abort()}
  if(url.pathname.startsWith('/_play'))return r.abort()
  if(req.method()!=='GET'){errors.push('write');return r.abort()}
  return r.continue()
 })
 const p=await ctx.newPage(),id=k=>p.getByTestId(k),key=k=>p.keyboard.press(k)
 p.setDefaultTimeout(6500)
 p.on('pageerror',e=>errors.push(e.message))
 const save=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')))
 const text=async k=>clean(await id(k).innerText())
 const shot=name=>p.screenshot({path:out+'/'+locale+'-'+name+'.png'})
 const tap=k=>id(k).tap()
 // Let the lab's 240 ms input guard expire between intentional decisions.
 // Repeated keys are sent within the same decision, without this pause.
 const decide=()=>p.waitForTimeout(270)
 let t=dealClue(seed)
 const act=(type,id)=>{t=playClue(t,{type,id})}
 async function number(k,n){
  const value=await text(k)
  assert.equal(value.match(/\d+/)?.[0],String(n),k+' '+value)
 }
 async function ready(){
  await id('clue-line').waitFor()
  await p.waitForFunction(()=>document.querySelectorAll('[data-testid^="clue-option-"] img').length===4)
  await p.evaluate(async()=>{
   await document.fonts.ready
   await Promise.all([...document.querySelectorAll('[data-testid^="clue-option-"] img')].map(i=>i.decode()))
  })
 }
 async function fit(k){
  const {width,height}=p.viewportSize()
  const b=await id(k).boundingBox()
  assert.ok(b&&b.width>=43.5&&b.height>=43.5&&b.x>=-.5&&b.y>=-.5&&b.x+b.width<=width+.5&&b.y+b.height<=height+.5,k+' '+JSON.stringify(b))
  assert.ok(await id(k).evaluate(e=>{
   const r=e.getBoundingClientRect()
   return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  }),k+' obstructed')
 }
 async function check(){
  await ready()
  await number('clue-value',t.score??[100,70,40][t.step])
  await number('clue-total',t.total)
  if(t.pick!==undefined){
   assert.equal(await text('clue-why'),t.card.why[locale])
   for(const [i,obj] of t.options.entries()){
    const button=id(option(i))
    assert.ok(await button.isDisabled())
    const mark=obj===t.card.answer?'✓':obj===t.pick?'×':String(i+1)
    assert.ok((await text(option(i))).startsWith(mark),obj+' '+mark)
   }
   await fit('clue-next')
   return
  }
  assert.equal(await text('clue-line'),t.card.lines[locale][t.step])
  assert.equal(await id('clue-why').count(),0)
  assert.equal(await p.locator('[data-testid^="clue-option-"]').count(),4)
  for(const [i,obj] of t.options.entries()){
   const k=option(i),button=id(k),label=translate(locale,chain.find(o=>o.id===obj).name)
   assert.ok((await text(k)).includes(label),label)
   assert.ok((await button.getAttribute('aria-label'))?.includes(label),label)
   assert.ok(await button.isEnabled())
   const art=await button.locator('img').evaluateAll(imgs=>imgs.filter(i=>i.complete&&i.naturalWidth).map(i=>new URL(i.src).pathname))
   assert.ok(art.some(path=>path.includes('/scale/'+obj+'.')),obj+' '+art.join(','))
   await fit(k)
  }
  if(t.step<2)await fit('clue-more')
  await fit('clue-back')
 }
 async function cancel(){
  const b=await id(option(0)).boundingBox(),x=b.x+b.width/2,y=b.y+b.height/2
  if(engine==='chromium'){
   const session=await ctx.newCDPSession(p)
   await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]})
   await session.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]})
   await session.detach()
  }else{
   await p.mouse.move(x,y)
   await p.mouse.down()
   await p.mouse.move(1,1,{steps:5})
   await p.mouse.up()
  }
  await check()
 }
 try{
  await p.goto(base+'?lab=cluefall&seed='+seed+'&locale='+locale+(large?'&large=1':''))
  await ready()
  const before=await save()
  if(before!==null){
   const {save:s}=before
   assert.equal(s.rounds,0)
   assert.equal(s.xp,0)
   assert.deepEqual(s.history,[])
  }
  async function unchanged(){
   const after=await save()
   if(before===null)return assert.equal(after,null)
   assert.deepEqual(after.save,before.save)
   // Boot advances the local simulation clock on reload.
   assert.ok(after.solo.now>=before.solo.now)
   after.solo.now=before.solo.now
   assert.deepEqual(after,before)
  }
  await shot('first')
  await check()
  await cancel()
  const scores=[],seen=new Set()
  for(let i=0;i<15;i++){
   if(i<14&&['sr','bs'].includes(locale))await shot('card-'+t.card.answer)
   seen.add(t.card.answer)
   if(i===13)assert.equal(seen.size,14)
   const hints=i%3
   for(let j=0;j<hints;j++){
    if(j===0)await key('h')
    else await tap('clue-more')
    act('more')
    await check()
   }
   if(hints===2){await key('h');await check()}
   const correct=t.options.indexOf(t.card.answer),pick=i===3?(correct+1)%4:correct
   if(i%2){
    const digit=String(pick+1)
    await p.keyboard.down(digit)
    await p.keyboard.down(digit)
    await p.keyboard.up(digit)
   }else await tap(option(pick))
   act('answer',t.options[pick])
   await id('clue-why').waitFor()
   await key(String((pick+1)%4+1))
   await key('h')
   await check()
   if([0,2,3,13].includes(i))await shot('review-'+i)
   scores.push(t.score)
   if(i%2){
    await tap('clue-next')
    if(i===1)await tap('clue-more')
   }
   else await key('Enter')
   act('next')
   await check()
   if(i===5)await shot('backpack')
   await unchanged()
  }
  assert.deepEqual(scores.slice(0,6),[100,70,40,0,70,40])
  assert.equal(t.total,0)
  await decide()
  await key('h')
  act('more')
  await check()
  await decide()
  await tap(option(t.options.indexOf(t.card.answer)))
  act('answer',t.card.answer)
  await id('clue-why').waitFor()
  await check()
  assert.equal(t.total,70)
  await p.reload()
  t=dealClue(seed)
  await check()
  await unchanged()
  await decide()
  if(locale==='en'||locale==='bs')await key('Escape')
  else await tap('clue-back')
  await id('clue-line').waitFor({state:'detached'})
  await id('drop').waitFor()
  assert.equal(p.url(),base)
  await unchanged()
  if(locale==='en'){
   async function orient(width,height){
    await p.setViewportSize({width,height})
    await p.waitForFunction(([w,h])=>{
     const field=document.querySelector('[data-testid="playfield"]')?.getBoundingClientRect()
     return field&&Math.abs(field.width-w)<1&&Math.abs(field.height-h)<1
    },[width,height])
   }
   // Fresh entry remains the measurement intro, and links to an expedition
   // or a named game take precedence over the laboratory.
   for(const [path,control] of [['','drop'],['?lab=cluefall&expedition=survey','survey-lock'],
      ['?lab=cluefall&game=lockpick&seed=26&difficulty=medium&locale=en','key-t']]){
    await p.goto(base+path)
    await id(control).waitFor()
    assert.equal(await id('clue-line').count(),0)
   }
   await orient(390,844)
   await p.goto(base+'?lab=cluefall&seed=0&locale=en')
   t=dealClue(0)
   await check()
   await shot('regular')
   await tap('clue-more')
   act('more')
   await orient(844,390)
   await check()
   await shot('rotated')
   await tap(option(t.options.indexOf(t.card.answer)))
   act('answer',t.card.answer)
   await orient(390,844)
   await check()
   assert.equal(t.total,70)
   await shot('rotated-back')
  }
  assert.deepEqual(errors,[])
  console.log(engine,locale,width,height,{scores,stored:before!==null})
 }catch(e){
  console.error(engine,locale,t.index,t.step,errors,await p.locator('body').innerText())
  await shot('failure')
  throw e
 }finally{await ctx.close()}
}

const browser=await ({chromium,webkit})[engine].launch()
try{for(const profile of profiles)await visit(browser,profile)}
finally{await browser.close()}
