import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
const url=process.env.GAME_URL??'http://127.0.0.1:8351/'
assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
const baseline=process.env.BASELINE==='1'
const out='.cache/quality/mesa/map-touch/'+new URL(url).port+'-'+Date.now()+'-'+process.pid
await mkdir(out,{recursive:true})
const order=[0,1,2,3,4,5,6,8,9,10,11,12,13,7]
const rows=[]
for(const engine of [chromium,webkit]){
 const b=await engine.launch()
 try{
 for(const [width,height,locale] of [[320,568,'sr'],[390,844,'en']]){
  const name=engine.name()+'-'+width
  const p=await b.newPage({viewport:{width,height},isMobile:true,hasTouch:true,serviceWorkers:'block'})
  p.setDefaultTimeout(6000)
  const id=k=>p.getByTestId(k)
  const tap=k=>id(k).tap()
  const shot=k=>p.screenshot({path:out+'/'+name+'-'+k+'.png'})
  const row={name,errors:[],misses:[]}
  rows.push(row)
  p.on('pageerror',e=>row.errors.push(e.message))
  const active=()=>p.locator('[data-testid^=plot-][aria-pressed=true]').getAttribute('data-testid',{timeout:1100})
  const frames=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  const center=async k=>{
   const rect=await id(k).boundingBox()
   return [rect.x+rect.width/2,rect.y+rect.height/2]
  }
  try{
   let unblock,hold=false
   const gate=new Promise(resolve=>{unblock=resolve})
   await p.route('**/*',async r=>{
    const u=new URL(r.request().url())
    if(u.origin+'/'!==url)return r.abort()
    if(hold&&/\/atlas\/(128|256)-/.test(u.pathname))await gate
    await r.continue()
   })
   await p.goto(url+'?expedition=1')
   await id('drop').waitFor()
   await p.evaluate(lang=>{
    const k='witlands.journey.2',j=JSON.parse(localStorage.getItem(k))
    j.save.locale=lang
    Object.assign(j.save.settings,{large:lang==='sr',reduced:true,sound:false,music:false})
    localStorage.setItem(k,JSON.stringify(j))
   },locale)
   hold=true
   await p.reload()
   await tap('drop')
   await tap('route-map')
   await id('map').waitFor()
   if(!baseline){
    assert.equal(await p.locator('[data-testid^="plot-"],[data-testid^="score-"],[data-testid=plotNext],[data-testid=plotPrevious]').count(),0)
    assert.ok(await id('attack').isDisabled())
   }
   hold=false
   unblock()
   await id('plot-7').waitFor()
   await frames()
   await shot('map')
   await tap('map-scores')
   await id('score-0').waitFor()
   await frames()
   await shot('scores')
   row.bounds=await p.evaluate(()=>[...document.querySelectorAll('[data-testid^=plot-],[data-testid^=score-]')].map(e=>{
    const {x,y,width:w,height:h}=e.getBoundingClientRect()
    const hit=(x,y)=>document.elementFromPoint(x,y)?.closest('[data-testid]')?.dataset.testid
    return {id:e.dataset.testid,x,y,w,h,label:e.getAttribute('aria-label'),role:e.getAttribute('role'),tab:e.tabIndex,hit:hit(x+w/2,y+h/2)}
   }))
   for(const i of order){
    const k='plot-'+i
    await p.touchscreen.tap(...await center(k))
    await frames()
    const selected=await active()
    if(selected!==k)row.misses.push([k,selected])
   }
   async function swipe(k){
    const [x,y]=await center(k)
    await p.mouse.move(x,y)
    await p.mouse.down()
    await p.mouse.move(x+55,y+12,{steps:5})
    await p.mouse.move(x+2,y,{steps:4})
    await p.mouse.up()
    await frames()
    return active()
   }
   row.swipes=[await swipe('plot-4'),await swipe('score-3')]
   if(!baseline){
    assert.deepEqual(row.misses,[])
    assert.deepEqual(row.swipes,['plot-7','plot-7'])
    assert.equal(row.bounds.filter(x=>x.id.startsWith('score-')).length,14)
    if(engine===chromium){
     const session=await p.context().newCDPSession(p)
     for(const k of ['plot-4','score-3']){
      const [x,y]=await center(k)
      for(const [type,dx] of [['touchStart',0],['touchMove',35],['touchMove',1],['touchEnd',0]]){
       await session.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:x+dx,y}]})
      }
      await frames()
      assert.equal(await active(),'plot-7')
     }
     await session.detach()
    }
    const plots=row.bounds.filter(e=>e.id.startsWith('plot-'))
    assert.equal(plots.length,14)
    assert.equal(new Set(plots.map(e=>e.label)).size,14)
    for(const e of plots){
     assert.equal(e.role,'button')
     assert.equal(e.tab,0)
     assert.ok(e.label.includes((locale==='sr'?'Поље ':'Plot ')+(Number(e.id.slice(5))+1)))
    }
    for(const e of row.bounds.filter(e=>e.id.startsWith('score-')))assert.equal(e.tab,-1)
    const inspect=async i=>{
     assert.equal(await active(),'plot-'+i)
     const status=await id('map-status').innerText()
     const label=await id('plot-'+i).getAttribute('aria-label')
     const launch=await id('attack').getAttribute('aria-label')
     const title=label.split(' · ')[0]
     assert.ok(status.includes(title),label+' '+status)
     if(i!==7)assert.ok(launch.includes(title),launch+' '+title)
     else assert.equal(launch,locale==='sr'?'Измери ТВ':'Size the TV')
     const checks=await p.evaluate(()=>{
      const by=k=>document.querySelector('[data-testid="'+k+'"]')
      const status=by('map-status').getBoundingClientRect(),cta=by('attack').getBoundingClientRect()
      const failures=[]
      for(const key of ['plotNext','plotPrevious']){
       const el=by(key),r=el.getBoundingClientRect()
       if(r.width<44||r.height<44||r.bottom>cta.top||r.left<0||r.right>innerWidth||!el.getAttribute('aria-label')||el.getAttribute('role')!=='button')failures.push(key)
       for(const x of [3,r.width/2,r.width-3])for(const y of [3,r.height/2,r.height-3])
        if(!el.contains(document.elementFromPoint(r.x+x,r.y+y)))failures.push('covered '+key)
      }
      for(const el of document.querySelectorAll('[data-testid^=score-]')){
       const r=el.getBoundingClientRect()
       if(r.bottom>status.top)failures.push('status overlap '+el.dataset.testid)
       for(const u of [.15,.5,.85])for(const v of [.15,.5,.85])
        if(!el.contains(document.elementFromPoint(r.x+r.width*u,r.y+r.height*v)))failures.push('score '+el.dataset.testid+' '+u+' '+v)
      }
      for(const el of by('map-status').children)
       if(el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)failures.push('overflow')
      return failures
     })
     ;(row.picks??=[]).push({i,label,status,launch,checks})
     if(i===8||i===13)await shot('pick'+i)
    }
    for(let n=1;n<=14;n++){
     await tap('plotNext')
     await inspect((7+n)%14)
    }
    for(const i of order){
     await tap('score-'+i)
     assert.equal(await active(),'plot-'+i)
    }
    await tap('map-scores')
    await id('plotPrevious').focus()
    for(let n=1;n<=14;n++){
     await p.keyboard.press('Enter')
     assert.equal(await active(),'plot-'+(21-n)%14)
     assert.equal(await p.evaluate(()=>document.activeElement.dataset.testid),'plotPrevious')
    }
    for(const i of order){
     await id('plot-'+i).press('Enter')
     assert.equal(await active(),'plot-'+i)
    }
    await id('plotNext').press('Space')
    assert.equal(await active(),'plot-8')
    await tap('plotPrevious')
    assert.equal(await active(),'plot-7')
    await tap('plotNext')
    assert.equal(await active(),'plot-8')
    await tap('attack')
    await id('arena').waitFor()
    await tap('nobody-exit')
    await id('plot-8').waitFor()
    await tap('war-map')
    await id('overview').waitFor()
    assert.equal(await id('plotNext').count(),0)
    await tap('overview')
    await p.locator('[data-testid^=plot-]').nth(90).waitFor()
    await shot('war')
    assert.deepEqual(row.picks.flatMap(x=>x.checks),[])
   }
   console.log(name,'drags',row.swipes,'misses',row.misses,'height',row.bounds.find(e=>e.id==='plot-1').h)
   assert.deepEqual(row.errors,[])
  }catch(e){
   await shot('error').catch(()=>{})
   console.log(name,(await p.locator('body').innerText()).slice(0,140))
   throw e
  }finally{
   await writeFile(out+'/'+name+'.json',JSON.stringify(row,null,2))
   await p.close()
  }
 }
 }finally{await b.close()}
}
