// One Chromium compositor stream at a time. Local guest preview, no save injection.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {setTimeout as delay} from 'node:timers/promises'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'

const url=process.env.GAME_URL||'http://127.0.0.1:8632/'
assert.match(url,/^http:\/\/127\.0\.0\.1:\d{1,5}\/?$/)
const {origin,port}=new URL(url)
const before=process.argv.includes('--before')
assert(before!==process.argv.includes('--strict'),'Choose --before or --strict')
const root='.cache/quality/mesa/wardrobe-transition/'+port
const cases=[[320,568,'reduced'],[390,844,'motion'],[568,234,'calm']]
const results=[]

// Sample only the body area, above the plinth, below the sky islands.
// Both selected day costumes have warm skin and deep ink hair or goggles.
function inspect(buffer,box){
 const {width,data}=PNG.sync.read(buffer)
 let warm=0,dark=0,total=0
 for(let y=Math.round(box.y+.25*box.width);y<box.y+.75*box.width;y++){
  for(let x=Math.round(box.x+.3*box.width);x<box.x+.66*box.width;x++){
   const i=(y*width+x)*4,r=data[i],g=data[i+1],b=data[i+2]
   warm+=r>145&&r>b+30
   dark+=r<105&&g<100&&b<130
   total++
  }
 }
 return Math.round(1000*(warm+dark)/total)
}

async function run(browser,width,height,mode,lag){
 const label=mode+'-'+lag,dir=root+'/'+label
 await mkdir(dir,{recursive:true})
 const sr=width===320
 const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,
  locale:sr?'sr':'en',reducedMotion:mode==='reduced'?'reduce':'no-preference',serviceWorkers:'block'})
 const gates={},requests={},events=[],errors=[]
 for(const k of ['look','sheet']){
  let open
  const promise=new Promise(done=>{open=done})
  gates[k]={promise,open}
 }
 page.on('pageerror',e=>errors.push(e.name))
 await page.routeWebSocket('**/*',s=>s.close())
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url())
  if(req.method()!=='GET'||u.origin!==origin)return route.abort()
  const k=u.pathname.includes('/cloudbreak-wear/1-cheer')?'sheet':
   /\/cloudbreak-wear\/2\./.test(u.pathname)?'look':null
  if(k){
   requests[k]=(requests[k]||0)+1
   if(lag)await gates[k].promise
  }
  await route.continue()
 })
 const tap=k=>page.getByTestId(k).tap()
 const settle=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
 const c=await page.context().newCDPSession(page)
 try{
  page.setDefaultTimeout(7500)
  await page.goto(origin+'/?locale='+(sr?'sr&large=1':'en'))
  await tap('size-plus');await tap('drop')
  await page.getByTestId('plotNext').waitFor()
  if(await page.getByTestId('network-notice').isVisible())await tap('network-notice')
  if(mode==='calm'){
   await page.getByRole('button',{name:'Settings',exact:true}).first().tap()
   await tap('toggle-calm')
   await page.locator('[data-testid=toggle-calm][aria-checked=true]').waitFor()
   await tap('back-map')
  }
  for(const k of ['tab-Hero','hero-keepers','petal-cloud','petal-1'])await tap(k)
  const stage=page.locator('img[src*="/petalreach/plinth"]').first()
  await stage.waitFor({state:'attached'})
  await page.waitForFunction(()=>[...document.images].some(i=>i.src.includes('/cloudbreak-wear/1.')&&i.naturalWidth&&i.width>95))
  await settle()
  const plinth=await stage.boundingBox(),size=Math.round(plinth.width/1.01)
  const box={x:plinth.x+(plinth.width-size)/2,y:plinth.y-size*.776,width:size}
  const frames=[]
  c.on('Page.screencastFrame',({data,metadata,sessionId})=>{
   void c.send('Page.screencastFrameAck',{sessionId}).catch(()=>{})
   frames.push({time:metadata.timestamp*1000,buffer:Buffer.from(data,'base64')})
  })
  await c.send('Page.startScreencast',{format:'png',everyNthFrame:1})
  await page.evaluate(size=>{
   window.observed=[]
   const log=(name,time=performance.now())=>window.observed.push([performance.timeOrigin+time,name])
   document.addEventListener('touchend',e=>log('tap',e.timeStamp),true)
   let last
   function sample(){
    const poses=[]
    for(const i of document.images){
     if(!i.naturalWidth||!i.src.includes('/cloudbreak-wear/')||!i.parentElement.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))continue
     const rect=i.getBoundingClientRect()
     if(rect.width<size*.9)continue
     if(i.src.includes('1-cheer')){
      let p=i.parentElement
      while(p&&p.getBoundingClientRect().width>size*1.5)p=p.parentElement
      if(!p)continue
      const q=p.getBoundingClientRect()
      poses.push('f'+(Math.round((q.left-rect.left)/size)+4*Math.round((q.top-rect.top)/size)))
     }else if(i.src.includes('/1.'))poses.push('scribe')
     else if(i.src.includes('/2.'))poses.push('messenger')
    }
    const state=poses.join('+')||'none'
    if(state!==last){log(state);last=state}
    requestAnimationFrame(sample)
   }
   sample()
  },size)
  const capture=async name=>{
   const buffer=await page.screenshot()
   events.push({name,ink:inspect(buffer,box)})
   await writeFile(dir+'/'+name+'.png',buffer)
  }
  const pending={}
  const release=async key=>{
   if(lag){
    // CDP may send no frames for unchanged pixels. Check the actual hold too.
    const releaseAt=delay(lag).then(gates[key].open)
    await delay(lag/2)
    const shot=await page.screenshot()
    pending[key]=inspect(shot,box)
    await writeFile(dir+'/'+key+'-pending.png',shot)
    await releaseAt
    assert(requests[key],key+' never requested')
   }
  }
  await page.waitForFunction(()=>window.observed.at(-1)?.[1]==='scribe')
  await capture('idle')
  await tap('petal-cheer')
  await release('sheet')
  await page.waitForFunction(()=>window.observed.some(([,k])=>k.split('+').includes('f6')))
  await capture('cheer')
  if(mode==='motion'){
   await page.waitForFunction(()=>window.observed.some(([,k])=>k.includes('f11')))
   await page.waitForFunction(()=>window.observed.at(-1)[1]==='scribe')
  }else{
   await tap('petal-cheer')
   await page.waitForFunction(()=>window.observed.at(-1)[1]==='scribe')
  }
  await settle();await capture('rest')
  await tap('petal-2')
  await release('look')
  await page.waitForFunction(()=>window.observed.some(([,k])=>k.includes('messenger')))
  await settle();await capture('other')
  await tap('petal-1')
  await page.waitForFunction(()=>window.observed.at(-1)[1].includes('scribe'))
  await settle();await capture('back')
  await c.send('Page.stopScreencast')
  const observed=await page.evaluate(()=>window.observed)
  const taps=observed.filter(([,k])=>k==='tap').map(([t])=>t)
  const animated=mode==='motion'
  assert.equal(taps.length,animated?3:4)
  const phases=animated?['cheer','other','back']:['cheer','rest','other','back']
  const poses=observed.flatMap(([,k])=>k.split('+')).filter(k=>/^f\d+$/.test(k))
  const base=taps[0]
  const samples=[],gaps={}
  for(const {time,buffer} of frames){
   const n=taps.findLastIndex(t=>t<=time)
   if(n<0)continue
   const phase=phases[n],ink=inspect(buffer,box)
   samples.push([Math.round(time-base),phase,ink])
   if(ink<30||ink>970){
    const type=phase+(ink<30?'-gap':'-navy')
    if(!gaps[type])gaps[type]=[]
    if(!gaps[type].length)await writeFile(dir+'/'+type+'.png',buffer)
    gaps[type].push(Math.round(time-taps[n]))
   }
  }
  const record={label,size,requests,poses,events,pending,gaps,errors,samples,
   dom:observed.map(([t,k])=>[Math.round(t-base),k])}
  await writeFile(dir+'/trace.json',JSON.stringify(record,null,1))
  console.log(label,size,poses.join(','),events.map(e=>e.ink),samples.length,gaps)
  assert(requests.sheet&&requests.look&&samples.length>=phases.length)
  assert(phases.every(k=>samples.some(([,p])=>p===k)),label+' incomplete compositor trace')
  const [idle,held,rest,other,back]=events.map(e=>e.ink)
  assert(events.every(e=>e.ink>80&&e.ink<950),label+' missing settled pose')
  assert(Math.abs(rest-idle)<10&&Math.abs(back-idle)<10,label+' idle not restored')
  assert(Math.abs(other-idle)>60&&Math.abs(held-idle)>25,label+' missing visible change')
  assert.deepEqual(errors,[])
  results.push(record)
 }catch(error){
  const state=await page.evaluate(()=>({
   samples:window.observed,
   buttons:[...document.querySelectorAll('[role=button]')].map(e=>[e.dataset.testid,e.getAttribute('aria-pressed')])
  })).catch(()=>null)
  console.error(label,requests,errors,state?.samples?.slice(-5))
  await writeFile(dir+'/failure.json',JSON.stringify({requests,errors,state},null,1))
  await page.screenshot({path:dir+'/failure.png'}).catch(()=>{})
  throw error
 }finally{
  for(const g of Object.values(gates))g.open()
  await page.close()
 }
}

const browser=await chromium.launch()
try{
 for(const lag of [0,400])for(const args of cases)await run(browser,...args,lag)
}finally{await browser.close()}
assert.equal(results.length,6)
const failed=results.filter(r=>Object.keys(r.gaps).length||
 Object.values(r.pending).some(n=>Math.abs(n-r.events[0].ink)>10)||
 r.poses.join()!==(r.label.startsWith('motion')?Array.from({length:12},(_,j)=>'f'+j).join():'f6'))
console.log('Transition failures',failed.map(r=>r.label))
assert(before?failed.length===results.length:failed.length===0)
