// Browser play is isolated to one offline package. No port or account required.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdir} from 'node:fs/promises'
import {dealDiscovery,discoveryPanel,discoveryResult} from '../packages/game-core/rare.ts'
import {ODDITIES,oddity} from '../packages/game-core/oddity.ts'

const [folder,shots]=process.argv.slice(2)
if(!folder)throw Error('Pass the built playable directory')
const url=pathToFileURL(resolve(folder,'discovery.html')).href
if(shots)await mkdir(shots,{recursive:true})
const seeds=[557,1,13,30,36,360,2857,3244]
const deal=(seed,locale)=>dealDiscovery({mode:'endless',difficulty:'easy',variant:'dive-2',seed,locale})
const opening=deal(557,'en')
assert.deepEqual(opening.ids.slice(0,2),['kitchen','instruments'])
assert.equal(opening.variant,'dive-2')
const rewards=[30,50,70,85,100]
assert.deepEqual(['plate','air fryer','garlic press','cezve','sahan'].map(x=>discoveryResult(opening,0,x).score),rewards)
assert.deepEqual(['spoon','dzezva'].map(x=>discoveryResult(opening,0,x).score),[30,85])
const goals={en:'Find a Legendary for 100 m.',bs:'Nađi legendarni ulov za 100 m.',
 hr:'Nađi legendarni ulov za 100 m.',sr:'Нађи легендарни улов за 100 м.'}
assert.deepEqual(ODDITIES.map(t=>t.id),['common','uncommon','rare','epic','legendary'])
function showcase(locale,tiers=ODDITIES){
 const round=deal(557,locale)
 return tiers.map((tier,i)=>{
   const {picks}=discoveryPanel(round,i)
   const pick=picks.find(p=>oddity(100-p.hands,picks)?.id===tier.id&&discoveryResult(round,i,p.name)?.pick?.qid===p.qid)
   assert(pick,locale+' '+tier.id)
   const score=rewards[tier.rank-1]
   assert.equal(100-pick.hands,score)
   assert.equal(discoveryResult(round,i,pick.name).score,score)
   return {tier,pick,score}
 })
}
function expected(locale){
 const rows=[]
 const other=locale==='en'?'sr':'en'
 let switched=false
 for(const seed of seeds){
   const r=deal(seed,locale)
   assert.deepEqual(r.ids,deal(seed,'en').ids)
   assert.equal(new Set(r.ids).size,5)
   let depth=0
   for(const [index,id] of r.ids.entries()){
     const panel=discoveryPanel(r,index)
     assert.deepEqual([...new Set(panel.picks.map(p=>100-p.hands))].sort((a,b)=>a-b),rewards,id)
     const pick=[...panel.picks].sort((a,b)=>b.name.length-a.name.length)
       .find(p=>discoveryResult(r,index,p.name)?.pick?.qid===p.qid)
     assert(pick,id)
     const score=100-pick.hands
     depth+=score
     assert(depth<=(index+1)*100)
     const tier=oddity(score,panel.picks)
     assert(tier,id)
     assert.equal(score,rewards[tier.rank-1])
     // A translation may earn a different reward when played in that locale.
     // Switch after locking such a find so a silent rescore would fail the test.
     const switchTo=!switched&&discoveryPanel(deal(seed,other),index).picks.find(p=>p.qid===pick.qid).hands!==pick.hands
     if(switchTo)switched=true
     rows.push({id,index,question:panel.question,name:pick.name,score,depth,rank:tier.rank,title:tier.name[locale],
       animal:tier.id,switchTo:switchTo?other:null,translated:tier.name[other],locale})
   }
 }
 assert(switched,'need a cross-reward language switch in '+locale)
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
   const verifyFind=async (i,tier,score,lang)=>{
    assert.equal(score,rewards[tier.rank-1])
    const state=await page.evaluate(i=>{
      const el=id=>document.getElementById(id)
      const visible=[...document.querySelectorAll('#encounter img')].filter(x=>x.getClientRects().length)
      return {
       title:el('discovery-tier').innerText,stars:el('odd-stars').textContent,
       rank:el('game').dataset.rank,tint:el('game').style.getPropertyValue('--tint'),
       animal:visible.map(x=>x.id),points:el('rare-points').innerText,
       drop:el('odd-stop-'+i).textContent,icon:el('odd-stop-'+i).querySelector('img').dataset.id
      }
    },i)
    assert.deepEqual(state,{title:tier.name[lang],stars:'★'.repeat(tier.rank),rank:String(tier.rank),
      tint:tier.color,animal:['odd-find-'+tier.id],points:String(score),drop:String(score),icon:tier.id})
   }
   const verify=async (index,value)=>{
    const r=deal(557,locale)
    const result=discoveryResult(r,index,value)
    assert(result?.pick,value)
    depth+=result.score
    await verifyFind(index,oddity(result.score,discoveryPanel(r,index).picks),result.score,locale)
    assert.equal(await id('question').textContent(),discoveryPanel(r,index).question)
    assert.equal(await id('status').locator('strong').textContent(),result.pick.name)
    assert.equal(await id('gain').textContent(),'+'+result.score+(locale==='sr'?' м':' m'))
    assert.doesNotMatch(await id('status').textContent(),/100\s*[−-]/)
    assert.equal(await id('dive-goal').count(),0)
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
    const art=await page.locator('#scene img,#sub,#encounter img').evaluateAll(async images=>{
      await Promise.all(images.map(im=>im.decode()))
      return images.map(im=>[im.id,im.src.startsWith('data:image/webp'),im.naturalWidth>0])
    })
    assert.deepEqual(art,['reef','twilit','temple',...ODDITIES.map(t=>'odd-find-'+t.id),'sub'].map(k=>[k,true,true]))
    assert.equal(await page.locator('.brand span').textContent(),'Oddsea')
    assert.equal(await id('word').getAttribute('maxlength'),'64')
    assert.equal(await id('word').getAttribute('aria-describedby'),'question')
    assert.equal(await id('status').getAttribute('aria-live'),'polite')
    assert.equal(await page.locator('html').getAttribute('lang'),locale)
    assert.equal(await id('metres').textContent(),'0')
    assert.equal(await id('water').isVisible(),locale==='en')
    assert(await id('next').isHidden())
    assert.equal(await page.locator('#odd-stops li').count(),5)
    assert(await id('encounter').isHidden())
    assert(await id('dive-goal').isVisible())
    assert.equal(await id('dive-goal').textContent(),goals[locale])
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
    assert.equal(await id('dive-goal').count(),0)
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
    assert.equal(await id('dive-goal').textContent(),goals[locale])
    await shot('again')
    // One real answer of each rank. The fifth stop unlocks review, never a second attempt.
    await page.reload()
    await id('language').selectOption(locale)
    depth=0
    const finds=showcase(locale)
    for(const [i,{tier,pick}] of finds.entries()){
      if(i)await id('next').tap()
      assert.equal(await page.locator('#odd-stops button').count(),i)
      assert(await id('encounter').isHidden())
      await enter(pick.name)
      await verify(i,pick.name)
      await shot(tier.id)
    }
    assert.equal(depth,335)
    assert((await id('status').textContent()).endsWith(' · 67/100'))
    const other=locale==='en'?'sr':'en'
    await id('language').selectOption(other)
    for(const [i,{tier,pick,score}] of finds.entries()){
      const control=id('odd-stop-'+i).locator('button')
      await control.tap()
      assert.equal(await control.getAttribute('aria-pressed'),'true')
      await verifyFind(i,tier,score,other)
      const name=discoveryPanel(deal(557,other),i).picks.find(x=>x.qid===pick.qid).name
      assert.equal(await id('status').locator('strong').textContent(),name)
      assert((await id('status').innerText()).endsWith(' · '+Math.round(depth/5)+'/100'))
      assert.equal(await id('metres').textContent(),String(depth))
      assert(await id('word').isHidden())
    }
    await id('next').tap()
    assert.equal(await page.locator('#odd-stops button').count(),0)
    assert.equal(await id('metres').textContent(),'0')
    // Five top answers must reach the full 500 m and show the three-digit grade.
    await page.reload()
    await id('language').selectOption(locale)
    depth=0
    for(const [i,{pick}] of showcase(locale,Array(5).fill(ODDITIES[4])).entries()){
      if(i)await id('next').tap()
      await enter(pick.name)
      await verify(i,pick.name)
    }
    assert.equal(depth,500)
    assert((await id('status').textContent()).endsWith(' · 100/100'))
    await shot('perfect')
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
        if(byId('rare-points').textContent!==String(row.score)||byId('metres').textContent!==String(row.depth)||
           /100\s*[−-]/.test(byId('status').textContent))throw Error('score '+row.id)
        if(byId('discovery-tier').textContent!==row.title||byId('odd-stars').textContent!=='★'.repeat(row.rank)||
           byId('odd-find-'+row.animal).hidden||byId('odd-stop-'+row.index).textContent!==String(row.score))throw Error('find '+row.id)
        if(row.switchTo){
          const language=byId('language')
          language.value=row.switchTo
          language.dispatchEvent(new Event('change'))
          if(byId('discovery-tier').textContent!==row.translated||byId('rare-points').textContent!==String(row.score)||
             byId('metres').textContent!==String(row.depth)||!byId('answer').hidden)throw Error('regraded '+row.id)
          language.value=row.locale
          language.dispatchEvent(new Event('change'))
        }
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
