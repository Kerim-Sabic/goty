// Browser play is isolated to one offline package. No port or account required.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {dealDiscovery,discoveryIds,discoveryPanel,discoveryResult} from '../packages/game-core/rare.ts'

const [folder,shots]=process.argv.slice(2)
if(!folder)throw Error('Pass the built playable directory')
const url=pathToFileURL(resolve(folder,'discovery.html')).href
if(shots)await mkdir(shots,{recursive:true})
const base={mode:'endless',difficulty:'easy',variant:'field-3'}
const rounds=new Map()
for(const i of [96,37,...Array.from({length:512},(_,n)=>n)]){
 const id=discoveryIds({...base,seed:i,locale:'en'})[0]
 if(!rounds.has(id))rounds.set(id,i)
}
assert.equal(rounds.size,37)
assert.deepEqual([...rounds.keys()].slice(0,2),['kitchen','instruments'])
const opening=dealDiscovery({...base,locale:'en',seed:96})
assert.deepEqual(['spoon','air fryer','dzezva'].map(x=>discoveryResult(opening,0,x).score),[32,54,84])
const errors=[],sizes=[]
const profiles=[['en',320,568,'air fryer','Qanun'],['bs',568,250,'dzezva','Šupeljka'],
 ['hr',390,844,'žlica','Lira'],['sr',640,320,'кувало','Шупељка']]
let checked=0
for(const engine of [chromium,webkit]){
 const browser=await engine.launch()
 try{
  for(const [locale,width,height,utensil,instrument] of profiles){
   const tag=engine.name()+'-'+locale
   const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,offline:true,serviceWorkers:'block',
    reducedMotion:locale==='en'?'no-preference':'reduce'})
   page.setDefaultTimeout(5000)
   page.on('pageerror',e=>errors.push(tag+' '+e.message))
   page.on('console',e=>{if(e.type()==='error')errors.push(tag+' '+e.text().slice(0,180))})
   page.on('request',r=>{if(r.url()!==url&&!r.url().startsWith('data:'))errors.push('request '+r.url().slice(0,100))})
   const id=s=>page.locator('#'+s)
   const mood=async expected=>assert.equal(await id('scene').getAttribute('data-mood'),expected)
   const enter=async v=>{await id('word').fill(v);await mood('think');await id('check').tap()}
   const shot=async name=>{
    await page.evaluate(async()=>{await Promise.all(document.getAnimations().filter(a=>a.effect?.target?.tagName==='BUTTON').map(a=>a.finished.catch(()=>{})))})
    const box=await page.evaluate(()=>{
      const all=[...document.querySelectorAll('button,input,select')].filter(e=>e.getClientRects().length)
      const rects=all.map(e=>{
       const b=e.getBoundingClientRect()
       return [e.id,b.x,b.y,b.width,b.height,e.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))]
      })
      return {w:document.documentElement.scrollWidth,h:document.documentElement.scrollHeight,rects}
    })
    if(box.w>width+1||box.h>height+1||box.rects.some(([,x,y,w,h,hit])=>!hit||x<-.5||y<-.5||x+w>width+1||y+h>height+1||w<43.9||h<43.9))sizes.push([tag,name,box])
    if(shots)await page.screenshot({path:join(shots,tag+'-'+name+'.png'),fullPage:true})
   }
   const verify=async (seed,text)=>{
    const r=dealDiscovery({...base,seed,locale})
    assert.equal(await id('question').textContent(),discoveryPanel(r,0).question)
    const result=discoveryResult(r,0,text)
    assert(result?.pick,text)
    assert.equal(await id('status').locator('strong').textContent(),result.pick.name)
    assert((await id('status').innerText()).includes('100 − '+result.pick.hands+' = '+result.score))
    assert((await id('streak').textContent()).includes(result.score+' / 100'))
    await page.waitForTimeout(locale==='en'?610:100)
    const ink=await page.locator('canvas').evaluate(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(b=>b>50))
    assert(ink)
    await mood('ovation')
    assert.equal(await page.locator('#scene .ovation').evaluate(e=>getComputedStyle(e).opacity),'1')
    const filled=await id('meter').evaluate(c=>{
     const data=c.getContext('2d').getImageData(0,7,c.width,1).data
     let n=0
     for(let i=0;i<data.length;i+=4)if(data[i+1]>155)n++
     return n
    })
    assert(Math.abs(filled-result.score*7.2)<6,tag+' score fill '+filled)
   }
   try{
    await page.goto(url)
    await id('language').selectOption(locale)
    await page.evaluate(()=>document.fonts.ready)
    const poses=await page.locator('#scene img').evaluateAll(async images=>{
      await Promise.all(images.map(im=>im.decode()))
      return images.map(im=>[im.className,im.src.startsWith('data:image/webp'),im.naturalWidth>0])
    })
    assert.deepEqual(poses,['host','think','ovation'].map(k=>[k,true,true]))
    await mood('host')
    assert.equal(await id('word').getAttribute('maxlength'),'64')
    assert.equal(await id('word').getAttribute('aria-describedby'),'question')
    assert.equal(await id('status').getAttribute('aria-live'),'polite')
    assert.equal(await page.locator('html').getAttribute('lang'),locale)
    assert.equal(await id('scene').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(11, 12, 36)')
    await shot('in')
    for(const word of ['spook','plane']){
     await enter(word)
     assert.equal(await id('status').locator('strong').count(),0)
     assert(await id('accept').isHidden())
    }
    await enter(utensil)
    await verify(96,utensil)
    await shot('out')
    const kitchen=dealDiscovery({...base,seed:96,locale})
    const {picks}=discoveryPanel(kitchen,0)
    const current=discoveryResult(kitchen,0,utensil).score
    const ceiling=100-picks[0].hands
    assert(ceiling>current)
    assert((await id('word').getAttribute('placeholder')).includes(String(current)))
    const previousBest=await id('streak').innerText()
    await enter(locale==='bs'?'Džezva':utensil)
    assert.equal(await id('streak').innerText(),previousBest)
    assert.equal(await id('status').locator('strong').count(),0)
    await enter(picks[0].name)
    await verify(96,picks[0].name)
    assert(!/\d/.test(await id('word').getAttribute('placeholder')))
    await shot('best')
    // The lowest-scoring HR name can already be the first answer.
    const initial=discoveryResult(kitchen,0,utensil).pick.qid
    const lower=[...picks].reverse().find(p=>p.qid!==initial&&100-p.hands<ceiling)
    assert(lower)
    await id('word').fill(lower.name)
    await id('word').press('Enter')
    assert((await id('streak').innerText()).includes(ceiling+' / 100'))
    assert.equal(await id('status').locator('strong').textContent(),lower.name)
    assert(!/\d/.test(await id('word').getAttribute('placeholder')))
    await id('next').tap()
    await mood('host')
    await enter(locale==='sr'?'бисерница':'bisernica')
    assert(await id('accept').isVisible())
    await shot('confirm')
    await id('no').tap()
    assert.equal(await id('status').locator('strong').count(),0)
    await enter('bisernica')
    await id('yes').tap()
    await verify(37,'Tamburica')
    await id('language').selectOption(locale==='en'?'sr':'en')
    await id('language').selectOption(locale)
    assert.equal(await id('streak').textContent(),'')
    await enter(instrument)
    await verify(37,instrument)
    await shot('local')
    // All 37 real prompt texts appear exactly once. Check one answer
    // per prompt without bypassing the UI or accessing handler state.
    const expected=[...rounds.entries()].map(([id,seed])=>{
      const r=dealDiscovery({...base,locale,seed}),panel=discoveryPanel(r,0)
      const pick=[...panel.picks].sort((a,b)=>b.name.length-a.name.length).find(p=>discoveryResult(r,0,p.name)?.pick?.qid===p.qid)
      return {id,question:panel.question,name:pick.name,score:100-pick.hands}
    })
    for(const [w,h] of [[width,height],[320,568],[568,250]].filter(([w,h],i)=>!i||w!==width||h!==height)){
     await page.setViewportSize({width:w,height:h})
     await page.reload()
     await id('language').selectOption(locale)
     await page.evaluate(()=>document.fonts.ready)
     const sweep=await page.evaluate(rows=>{
      let tick=1000
      const first=document.getElementById('question').textContent
      const clock=performance.now.bind(performance)
      Object.defineProperty(performance,'now',{configurable:true,value:()=>tick})
      const seen=[],overflow=[]
      try{
       for(const _ of rows){
        const byId=id=>document.getElementById(id)
        const row=rows.find(v=>v.question===byId('question').textContent)
        if(!row)throw Error('Unknown prompt')
        if(document.documentElement.scrollWidth>innerWidth+1||document.documentElement.scrollHeight>innerHeight+1)overflow.push(row.id+'-in')
        seen.push(row.id)
        byId('word').value=row.name
        byId('answer').requestSubmit()
        if(!byId('status').innerText.includes('= '+row.score))throw Error('score '+row.id+' '+byId('status').innerText)
        if(document.documentElement.scrollWidth>innerWidth+1||document.documentElement.scrollHeight>innerHeight+1)overflow.push(row.id+'-out')
        tick+=500
        byId('next').click()
       }
       if(document.getElementById('question').textContent!==first)throw Error('did not return to the kitchen')
      }finally{Object.defineProperty(performance,'now',{value:clock,configurable:true})}
      return {seen,overflow}
     },expected)
     assert.equal(new Set(sweep.seen).size,37)
     checked+=sweep.seen.length
     if(sweep.overflow.length)sizes.push([tag,w,h,sweep.overflow])
     console.log(tag,w,h,sweep.seen.length,sweep.overflow.length)
    }
   }catch(err){console.log(tag,errors.slice(0,2),err.message);throw err}finally{await page.close()}
  }
 }finally{await browser.close()}
}
assert.deepEqual(errors,[])
if(sizes.length){console.log(JSON.stringify(sizes).slice(0,1800));throw Error('layout')}
console.log(checked,'scores matched, no overflow or external requests')
