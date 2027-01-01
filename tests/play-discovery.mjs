// Browser play is isolated to one offline package. No port or account required.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {dealDiscovery,discoveryPanel,discoveryResult} from '../packages/game-core/rare.ts'

const [folder,shots]=process.argv.slice(2)
if(!folder)throw Error('Pass the built playable directory')
const url=pathToFileURL(resolve(folder,'discovery.html')).href
if(shots)await mkdir(shots,{recursive:true})
const seeds=[557,1,13,30,36,360,2857,3244]
const deal=(seed,locale)=>dealDiscovery({mode:'endless',difficulty:'easy',variant:'dive-1',seed,locale})
const opening=deal(557,'en')
assert.deepEqual(opening.ids.slice(0,2),['kitchen','instruments'])
assert.deepEqual(['spoon','air fryer','dzezva'].map(x=>discoveryResult(opening,0,x).score),[32,54,84])
function expected(locale){
 const rows=[]
 for(const seed of seeds){
   const r=deal(seed,locale)
   assert.deepEqual(r.ids,deal(seed,'en').ids)
   assert.equal(new Set(r.ids).size,5)
   let depth=0
   for(const [index,id] of r.ids.entries()){
     const panel=discoveryPanel(r,index)
     const pick=[...panel.picks].sort((a,b)=>b.name.length-a.name.length)
       .find(p=>discoveryResult(r,index,p.name)?.pick?.qid===p.qid)
     assert(pick,id)
     const score=100-pick.hands
     depth+=score
     assert(score<=99&&depth<=(index+1)*99)
     rows.push({id,index,question:panel.question,name:pick.name,score,depth})
   }
 }
 assert.equal(new Set(rows.slice(0,37).map(r=>r.id)).size,37)
 return rows
}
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
   const enter=async v=>{await id('word').fill(v);await id('check').tap()}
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
   let depth=0
   const verify=async (index,value)=>{
    const r=deal(557,locale)
    const result=discoveryResult(r,index,value)
    assert(result?.pick,value)
    depth+=result.score
    assert.equal(await id('question').textContent(),discoveryPanel(r,index).question)
    assert.equal(await id('status').locator('strong').textContent(),result.pick.name)
    assert((await id('status').innerText()).includes('100 − '+result.pick.hands+' = '+result.score))
    assert.equal(await id('scene').getAttribute('data-depth'),String(depth))
    assert.equal(await id('depth').textContent(),depth+(locale==='sr'?' м':' m'))
    if(index===4)assert((await id('status').innerText()).endsWith(' · '+Math.round(depth/5)+'/100'))
    assert(await id('answer').isHidden())
    assert(await id('next').isVisible())
    // Even a second programmatic form event cannot score a different answer.
    const saved=await id('status').textContent()
    await id('answer').evaluate(form=>{
      form.elements.namedItem('word').value='knife'
      form.requestSubmit()
    })
    assert.equal(await id('status').textContent(),saved)
    assert.equal(await id('metres').textContent(),String(depth))
   }
   try{
    await page.goto(url)
    await id('language').selectOption(locale)
    await page.evaluate(()=>document.fonts.ready)
    const art=await page.locator('#scene img,#sub').evaluateAll(async images=>{
      await Promise.all(images.map(im=>im.decode()))
      return images.map(im=>[im.id,im.src.startsWith('data:image/webp'),im.naturalWidth>0])
    })
    assert.deepEqual(art,['reef','twilit','temple','sub'].map(k=>[k,true,true]))
    assert.equal(await page.locator('.brand span').textContent(),'Oddsea')
    assert.equal(await id('word').getAttribute('maxlength'),'64')
    assert.equal(await id('word').getAttribute('aria-describedby'),'question')
    assert.equal(await id('status').getAttribute('aria-live'),'polite')
    assert.equal(await page.locator('html').getAttribute('lang'),locale)
    assert.equal(await id('metres').textContent(),'0')
    assert.equal(await id('water').isVisible(),locale==='en')
    assert(await id('next').isHidden())
    await shot('in')
    for(const word of ['spook','plane']){
     await enter(word)
     assert.equal(await id('status').locator('strong').count(),0)
     assert(await id('accept').isHidden())
     assert(await id('next').isHidden())
     assert.equal(await id('metres').textContent(),'0')
    }
    await id('word').fill(utensil)
    await id('word').press('Enter')
    await verify(0,utensil)
    await shot('out')
    await id('language').selectOption(locale==='en'?'sr':'en')
    assert.equal(await id('metres').textContent(),String(depth))
    assert(await id('word').isHidden())
    await id('language').selectOption(locale)
    assert.equal(await id('metres').textContent(),String(depth))
    await id('next').tap()
    await enter(locale==='sr'?'бисерница':'bisernica')
    assert(await id('accept').isVisible())
    await shot('confirm')
    await id('no').tap()
    assert.equal(await id('status').locator('strong').count(),0)
    assert.equal(await id('metres').textContent(),String(depth))
    await enter('bisernica')
    await id('yes').tap()
    await verify(1,'Tamburica')
    await shot('local')
    await page.reload()
    await id('language').selectOption(locale)
    depth=0
    await enter('džezva')
    await verify(0,'dzezva')
    await id('next').tap()
    await enter(instrument)
    await verify(1,instrument)
    for(let i=2;i<5;i++){
      await id('next').tap()
      const answer=discoveryPanel(deal(557,locale),i).picks[0].name
      await enter(answer)
      await verify(i,answer)
    }
    assert.equal(await id('next').getAttribute('data-end'),'true')
    assert(depth>=280)
    await page.waitForFunction(()=>getComputedStyle(document.getElementById('temple')).opacity==='1')
    await shot('end')
    await id('next').tap()
    assert.equal(await id('metres').textContent(),'0')
    assert.equal(await id('question').textContent(),discoveryPanel(deal(1,locale),0).question)
    await shot('again')
    const rows=expected(locale)
    for(const [w,h] of [[width,height],[320,568],[568,250]].filter(([w,h],i)=>!i||w!==width||h!==height)){
     await page.setViewportSize({width:w,height:h})
     await page.reload()
     await id('language').selectOption(locale)
     await page.evaluate(()=>document.fonts.ready)
     const sweep=await page.evaluate(rows=>{
      const byId=id=>document.getElementById(id)
      const seen=[],overflow=[]
      function check(tag){
        if(document.documentElement.scrollWidth>innerWidth+1||document.documentElement.scrollHeight>innerHeight+1)overflow.push(tag)
      }
      for(const row of rows){
        if(byId('question').textContent!==row.question||!byId('progress').textContent.endsWith((row.index+1)+' / 5'))throw Error('wrong deal '+row.id)
        if(byId('answer').hidden||!byId('next').hidden)throw Error('wrong phase')
        check(row.id+'-in')
        seen.push(row.id)
        byId('word').value=row.name
        byId('answer').requestSubmit()
        if(!byId('status').innerText.includes('= '+row.score)||byId('metres').textContent!==String(row.depth))throw Error('score '+row.id)
        const grade=byId('status').textContent.match(/ · (\d+)\/100$/u)
        if(row.index===4?Number(grade?.[1])!==Math.round(row.depth/5):grade!==null)throw Error('grade '+row.id)
        for(const [id,start,span] of [['twilit',60,60],['temple',200,80]]){
          const opacity=Math.min(1,Math.max(0,(row.depth-start)/span))
          if(Math.abs(Number(byId(id).style.opacity)-opacity)>.001)throw Error('zone '+row.id)
        }
        check(row.id+'-out')
        byId('next').click()
      }
      if(byId('question').textContent!==rows[0].question||byId('metres').textContent!=='0')throw Error('cycle')
      return {seen,overflow}
     },rows)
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
