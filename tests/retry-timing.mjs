// Play on a local production export only. No user profiles or hosted credentials.
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {mkdir,writeFile} from 'node:fs/promises'
import {line,solveLine} from '../packages/game-core/line.ts'
import {top,topTurns} from '../packages/game-core/top.ts'
import {lasso} from '../packages/game-core/lasso.ts'
import {lockpick} from '../packages/game-core/lockpick.ts'

const base=process.env.GAME_URL||'http://127.0.0.1:8368/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const linked=process.env.LINKED==='1'
const cycles=Number(process.env.CYCLES??1)
assert.ok(Number.isInteger(cycles)&&cycles>0&&cycles<=30)
const out='.cache/quality/mesa/retry/'+new URL(base).port+(linked?'-linked':cycles>1?'-repeat':'')
await mkdir(out,{recursive:true})
const targets={scale:'drop',perfect:'perfect-cta',line:'line-board',lasso:'tile-0',top:'top-left',lockpick:'key-a',touchdown:'touchdown-action',nobody:'answer'}
const keyName='witlands.journey.2'
const runs=[]
async function exercise(b,game,small){
 const locale=small?'sr':'en'
 const tag=[b.browserType().name(),game,locale].join('-')
 const p=await b.newPage({viewport:small?{width:320,height:568}:{width:390,height:844},serviceWorkers:'block'})
 const row={tag,errors:[],failed:[]}
 runs.push(row)
 p.setDefaultTimeout(6500)
 const id=n=>p.getByTestId(n),key=k=>p.keyboard.press(k),click=n=>id(n).click(),see=n=>id(n).waitFor()
 const save=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,keyName)
 const shot=n=>p.screenshot({path:out+'/'+tag+'-'+n+'.png'})
 const blur=()=>p.evaluate(()=>window.dispatchEvent(new Event('blur')))
 p.on('pageerror',e=>row.errors.push(e.message))
 p.on('requestfailed',r=>{if(/image|font/.test(r.resourceType()))row.failed.push(new URL(r.url()).pathname.split('/').pop().split('.')[0])})
 try{
  await p.addInitScript(({small,locale,linked})=>{
   if(!localStorage.getItem('witlands.journey.2'))localStorage.setItem('witlands.save.1',JSON.stringify({captured:true,locale,large:small,reduced:small,calm:small,sound:false,music:false}))
   window.calls=[]
   const orig=window.fetch
   window.fetch=async(url,opts)=>{
    const u=new URL(url.url||url,location.href)
    if(u.origin===location.origin&&u.pathname==='/_play'){
     const op=JSON.parse(opts.body).op
     window.calls.push(op)
     if(linked&&navigator.onLine){
      const result=await orig(url,opts)
      if(op==='daily.status')window.connected=result.ok
      return result
     }
     await new Promise(r=>setTimeout(r,650))
     throw new TypeError('Local stub unavailable')
    }
    if(u.origin!==location.origin&&!['blob:','data:'].includes(u.protocol))throw new Error('External request')
    return orig(url,opts)
   }
  },{small,locale,linked})
  await p.goto(base+'?game='+game+'&mode=endless&difficulty=easy&locale='+locale+'&seed=25'+(game==='perfect'?'&variant=angle':''))
  const args=[25,'easy',locale,'endless']
  const target=game==='lockpick'&&small?'key-а':targets[game]
  await see(target)
  if(small){
   await p.evaluate(k=>{
    const j=JSON.parse(localStorage.getItem(k))
    j.save.locale='sr'
    Object.assign(j.save.settings,{large:true,calm:true,reduced:true})
    localStorage.setItem(k,JSON.stringify(j))
   },keyName)
   await p.reload()
   await see(target)
  }
  if(linked)await p.waitForFunction(()=>window.connected)
  const initial=await save()
  assert.equal(initial.settings.calm,small)
  assert.equal(initial.locale,locale)
  await blur()
  if(game==='perfect'){
   const cta='perfect-cta',score='perfect-craft-score'
   const watch=()=>p.waitForFunction(()=>/0[.,][3-9]/.test(document.querySelector('[data-testid=stopwatch-readout]')?.textContent||''))
   await click(cta)
   await see(score)
   await click(cta)
     for(let step=1;step<3;step++){
       await id(score).waitFor({state:'hidden'})
       const pad=p.locator('[data-testid=circle-pad],[data-testid=slice-pad]').first()
       if(await pad.count()){
         const {x,y,width:w}=await pad.boundingBox()
         await p.mouse.move(x+.1*w,y+.5*w)
         await p.mouse.down()
         if(await id('circle-pad').count()){
           for(let i=1;i<=32;i++)await p.mouse.move(x+w*(.5-.4*Math.cos(i*Math.PI/16)),y+w*(.5-.4*Math.sin(i*Math.PI/16)))
         }else await p.mouse.move(x+.9*w,y+.5*w,{steps:8})
         await p.mouse.up()
       }else{
         const twice=await id('stopwatch-touch').count()||await id('color-target').count()
         await click(cta)
         if(await id('stopwatch-touch').count())await watch()
         if(twice)await click(cta)
       }
       await see(score)
       await click(cta)
     }
   }else if(game==='line'){
     const r=line.generate(...args), path=solveLine(r)
     for(let i=1;i<path.length;i++)await key('Arrow'+({1:'Right','-1':'Left',[r.cols]:'Down',[-r.cols]:'Up'})[path[i]-path[i-1]])
   }else if(game==='lasso'){
     for(const g of lasso.generate(...args).groups){
       for(const i of g.members){
        const tile=id('tile-'+i)
        await tile.and(p.locator(':not([aria-disabled=true])')).waitFor()
        await tile.click()
        await tile.and(p.locator('[aria-pressed=true]')).waitFor()
       }
       await click('lasso-pull')
       await id('lasso-pull').and(p.locator('[aria-disabled=true]')).or(id('results')).first().waitFor()
     }
   }else if(game==='lockpick'){
     for(const ch of lockpick.generate(...args).secrets[0])await click('key-'+ch)
     await click('lockpick-try')
     await click('lockpick-continue')

   }else if(game==='top'){
     const [turn]=topTurns(top.generate(...args))
     await key(turn.winner?'ArrowLeft':'ArrowRight')
     await click('top-next')
   }else if(game==='nobody'){
     await id('answer').fill(locale==='sr'?'Ему':'Emu')
     await key('Enter')
     await click('nobody-next')
   }else if(game==='touchdown'){
     await key('ArrowRight')
     await click('touchdown-action')
     if(small)await click('touchdown-action')
     await see('distance')
     await click('touchdown-action')
   }else if(game==='scale'){
     await key('ArrowRight')
     await click('drop')

   }
  await see('results')
  await p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).save.rounds===n+1,[keyName,initial.rounds])
  const earned=await save()
  await p.evaluate(async()=>{
   await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))
   await document.fonts.ready
  })
  row.failed=[]
  const retry=await id('retry').boundingBox()
  await p.mouse.move(retry.x+retry.width/2,retry.y+retry.height/2)
  await p.mouse.down()
  await blur()
  await p.mouse.move(1,1)
  await p.mouse.up()
  await see('results')
  assert.deepEqual(await save(),earned)
  await p.context().setOffline(true)
  for(let attempt=0;attempt<(game==='scale'?cycles:1);attempt++){
   await p.evaluate(target=>{
    const find=n=>document.querySelector('[data-testid="'+n+'"]')
    window.timing=new Promise(resolve=>{
     find('retry').addEventListener('pointerup',()=>{
      const start=performance.now()
      let mounted,first,frames=0
      function tick(){
       const ms=performance.now()-start
       const e=target==='perfect-cta'?(find('circle-pad')||find('slice-pad')||find('angle-pad')||find(target)):find(target),r=e?.getBoundingClientRect()
       const opaque=node=>{
        for(;node;node=node.parentElement)if(+getComputedStyle(node).opacity<.95)return false
        return true
       }
       const layout=target!=='tile-0'||[...document.querySelectorAll('[data-testid^="tile-"]')].every(opaque)
       const pair=target!=='drop'||imgsReady()
       function imgsReady(){
        return ['scale-reference','scale-target'].every(side=>{
         const img=find(side)?.querySelector('img')
         return !!img?.complete&&img.naturalWidth>0
        })&&e?.getAttribute('aria-disabled')!=='true'
       }
       if(e)mounted??=ms
       const visible=e&&r.width&&r.height&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
       const imgs=[...document.images].filter(i=>i.getBoundingClientRect().width>0)
       const bad=imgs.filter(i=>!i.complete||!i.naturalWidth)
       if(visible&&!find('results')&&e.getAttribute('aria-disabled')!=='true'){
        first??=ms
        if(layout&&pair&&opaque(e)&&!bad.length)frames++
        else frames=0
       }else frames=0
       if(frames>=2||ms>1600){
        resolve({mounted,first,ready:frames>=2?ms:null,missing:bad.map(i=>i.src.split('/').pop().split('.')[0]),calls:window.calls,online:navigator.onLine})
       }else requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
     },{once:true,capture:true})
    })
   },target)
   await click('retry')
   const sample=await p.evaluate(()=>window.timing)
   if(!attempt){
    Object.assign(row,sample)
    await shot('retry')
   }
   if(cycles>1){
    const counts=await p.evaluate(()=>[document.images.length,document.querySelectorAll('*').length,document.querySelectorAll('[data-testid=drop]').length])
    row.samples??=[]
    row.samples.push({ms:sample.ready,counts})
    assert.equal(counts[2],1)
   }
   if(sample.ready==null)throw Error('unready after 1600ms')
   assert.equal(sample.online,false)
   assert.ok(!sample.calls.includes('round.start'),'offline retry requested a server ticket')
   await blur()
   // Prove continued play after focus interruption with an observable response.
   if(game==='scale'){
    await click('size-plus')
    await click('drop')
    await see('results')
    await p.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).save.rounds===n+1,[keyName,earned.rounds+attempt])
   }else {
    if(game==='lasso'){
     await click(target)
     assert.equal(await id(target).getAttribute('aria-pressed'),'true')
    }
    if(game==='nobody'){
     await id(target).fill('X')
     assert.equal(await id(target).inputValue(),'X')
    }
    if(game==='lockpick'){
     await click(target)
     await click('lockpick-erase')
    }
    if(game==='top'){
     await click(target)
     await see('top-next')
    }
    if(game==='touchdown'){
     const coords=await id('coordinates').textContent()
     await key('ArrowRight')
     await p.waitForFunction(s=>document.querySelector('[data-testid=coordinates]')?.textContent!==s,coords)
    }
    if(game==='line'){
     const old=await id('line-progress').textContent()
     for(const d of ['Up','Down','Left','Right']){
      await key('Arrow'+d)
      if(await id('line-progress').textContent()!==old)break
     }
     assert.notEqual(await id('line-progress').textContent(),old)
    }
    if(game==='perfect'){
     const pad=p.locator('[data-testid=circle-pad],[data-testid=slice-pad]').first()
     if(await pad.count()){
      const {x,y,width:w}=await pad.boundingBox()
      await p.mouse.move(x+w*.1,y+w*.5)
      await p.mouse.down()
      if(await id('circle-pad').count()){
       for(let i=1;i<=32;i++)await p.mouse.move(x+w*(.5-.4*Math.cos(i*Math.PI/16)),y+w*(.5-.4*Math.sin(i*Math.PI/16)))
      }else await p.mouse.move(x+w*.89,y+w*.5,{steps:12})
      await p.mouse.up()
      await see('perfect-craft-score')
     }else{
      const label=await id(target).textContent()
      await click(target)
      await p.waitForFunction(label=>document.querySelector('[data-testid=perfect-craft-score]')||document.querySelector('[data-testid=perfect-cta]')?.textContent!==label,label)
     }
    }
    assert.deepEqual(await save(),earned)
   }
  }
  assert.deepEqual(row.errors,[])
  assert.deepEqual(row.failed,[])
 }catch(e){
  row.error=e.message.slice(0,155)
  await shot('error').catch(()=>{})
 }finally{
  console.log(JSON.stringify(row))
  await p.context().close()
 }
}
for(const engine of [chromium,webkit]){
 if(process.env.BROWSER&&engine.name()!==process.env.BROWSER)continue
 const b=await engine.launch()
 try{
  for(const small of [false,true]){
   if(process.env.PROFILE&&process.env.PROFILE!==(small?'sr':'en'))continue
   for(const game of (process.env.GAMES?.split(' ')||Object.keys(targets)))await exercise(b,game,small)
  }
 }finally{await b.close()}
}
await writeFile(out+'/report'+(process.env.GAMES?'-'+process.env.GAMES.replace(/[^a-z]/g,'-'):'')+'.json',JSON.stringify(runs,null,2))
const times=runs.flatMap(r=>r.samples?.map(s=>s.ms)??[r.ready]).filter(Number.isFinite)
console.log(times.filter(n=>n<=250).length,'of',times.length,'ready samples within 250 ms')
assert.ok(runs.length&&runs.every(r=>!r.error&&r.ready!=null))
