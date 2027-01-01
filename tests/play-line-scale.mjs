import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {line,solveLine} from '../packages/game-core/line.ts'
import {scale,chain} from '../packages/game-core/scale.ts'
import anchors from '../art/scale/anchors.json' with {type:'json'}

assert(process.argv[2],'Pass the folder containing line.html and scale.html')
const url=id=>pathToFileURL(resolve(process.argv[2],id+'.html')).href
const browser=await chromium.launch({args:['--disable-gpu']})
try{
 const errors=[]
 const ctx=await browser.newContext({viewport:{width:320,height:568},hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'})
 await ctx.route('**/*',r=>{
  const req=r.request()
  if(req.method()==='GET'&&[url('line'),url('scale')].includes(req.url()))return r.continue()
  errors.push(req.url())
  return r.abort()
 })
 await ctx.routeWebSocket('**/*',s=>{errors.push(s.url());s.close()})
 const p=await ctx.newPage()
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(2500)
 const cdp=await ctx.newCDPSession(p)
 const touch=(type,point)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:point?[point]:[]})
 const at=s=>p.locator(s)
 const text=s=>at(s).textContent()
 const cell=i=>'[data-cell="'+i+'"]'
 const key=k=>p.keyboard.press(k)
 const center=async s=>{
  const {x,y,width,height}=await at(s).boundingBox()
  return {x:x+width/2,y:y+height/2}
 }
 const shot=async id=>{
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  const bad=await p.evaluate(()=>[...document.querySelectorAll('.brand,h2,button,input,header,p')].flatMap(el=>{
   const {x,width,height}=el.getBoundingClientRect()
   if(!height)return []
   const button=el.matches('button,input')
   return x<0||x+width>innerWidth+.1||el.scrollWidth>el.clientWidth+1||
    (button&&(width<43.9||height<43.9))?[el.id||el.textContent]:[]
  }))
  assert.deepEqual(bad,[],id)
  if(process.env.PLAY_SHOTS)await p.screenshot({path:'.cache/quality/cipher/'+id+'.png',fullPage:true})
 }
 for(const [width,height] of [[320,568],[568,250]]){
  await p.setViewportSize({width,height})
  await p.goto(url('line'))
  await p.evaluate(()=>document.fonts.ready)
  await shot('line'+width)
  assert.equal(await text('.brand span'),'One Line')
  const round=line.generate(5,'easy','en','endless','calm')
  const path=solveLine(round)
  assert(path&&line.validate({round,moves:{path},elapsedMs:0}))
  const count=async n=>assert.equal(await text('#count'),n+' / 25 tiles')
  for(const [n,i] of round.waypoints.entries()){
   const badge=at(cell(i)+' span')
   assert.equal(await badge.innerText(),String(n+1))
   const box=await badge.boundingBox()
   assert(box.width>=25&&Math.abs(box.height-box.width)<.1,JSON.stringify(box))
  }
  assert.equal(await at('#sand i').count(),round.walls.length)
  await at('#sand').evaluate(b=>b.scrollIntoView({block:'center'}))
  await at(cell(9)).tap()
  await count(1)
  assert.match(await text('#note'),/wall/i)
  await at(cell(19)).tap()
  await at(cell(24)).tap()
  await count(3)
  await at(cell(19)).tap()
  await count(2)
  await at('#undo').tap()
  await count(1)
  await key('ArrowDown')
  await count(2)
  await at('#restart').tap()
  await count(1)
  await at('#sand').evaluate(b=>b.scrollIntoView({block:'center'}))
  await touch('touchStart',await center(cell(14)))
  await touch('touchMove',await center(cell(24)))
  await count(3)
  await touch('touchCancel')
  await count(1)
  for(const [i,step] of path.entries())await touch(i?'touchMove':'touchStart',await center(cell(step)))
  await touch('touchEnd')
  await count(25)
  assert.equal(await text('#goal'),line.score({round,moves:{path},elapsedMs:12345})+' / 100')
  await shot('solved'+width)
  await at('#another').tap()
  await at(cell(6)+'.head').waitFor()
  await count(1)
  assert.equal(await at('.head').getAttribute('data-cell'),'6')
  const second=line.generate(6,'easy','en','endless','calm'),solution=solveLine(second)
  for(let i=1;i<solution.length;i++){
   const d=solution[i]-solution[i-1]
   await key('Arrow'+({'1':'Right','-1':'Left','5':'Down','-5':'Up'})[d])
  }
  await count(25)
  assert.equal(await text('#goal'),line.score({round:second,moves:{path:solution},elapsedMs:0})+' / 100')

  await p.goto(url('scale'))
  await p.evaluate(()=>document.fonts.ready)
  await shot('scale'+width)
  assert.equal(await text('.brand span'),'To Scale')
  assert.equal(await text('#mark'),'How tall is Pip?')
  const r=scale.generate(0,'easy','en','endless'),cat=chain[r.piece],ball=chain[r.reference]
  assert.deepEqual([cat.id,cat.axis,ball.id,ball.axis],['cat','height','ball','diameter'])
  const near=(x,y)=>assert(Math.abs(x-y)<.15,x+' vs '+y)
  async function dimensions(guess){
   assert.equal(await text('#reading'),guess+' cm')
   assert.equal(await text('#width'),ball.truth+' cm across')
   const stage=await at('#scene').boundingBox()
   const [a,b]=await Promise.all(['cat','ball'].map(async id=>{
    const img=at('#'+id),box=await img.boundingBox(),anchor=anchors[id]
    assert.deepEqual(await img.evaluate(i=>[i.naturalWidth,i.naturalHeight]),anchor.size)
    near(box.width,box.height)
    const k=box.width/anchor.size[0], [l,t,h]=anchor.bbox
    const left=box.x+l*k,right=box.x+h*k,bottom=box.y+anchor.feetY*k
    assert(left>stage.x&&right<stage.x+stage.width&&box.y+t*k>stage.y&&bottom<stage.y+stage.height)
    return {k,left,right,bottom,y:box.y}
   }))
   assert(b.right<a.left)
   near(a.bottom,b.bottom)
   near((await at('#ear').boundingBox()).y,a.y+anchors.cat.earTip[1]*a.k)
   const pixelsPerCm=b.k*anchors.ball.real.pxPerMeter/100
   near(b.right-b.left,ball.truth*pixelsPerCm)
   near(a.k*anchors.cat.real.pxPerMeter*cat.truth/100,guess*pixelsPerCm)
  }
  await dimensions(r.start)
  await at('#more').tap()
  await dimensions(r.start+1)
  await at('#less').tap()
  await dimensions(r.start)
  const scene=await center('#scene')
  await touch('touchStart',scene)
  await touch('touchMove',{...scene,y:scene.y-36})
  assert(+await at('#height').inputValue()>r.start)
  await touch('touchCancel')
  await dimensions(r.start)
  await touch('touchStart',scene)
  await touch('touchMove',{...scene,y:scene.y-36})
  await touch('touchEnd')
  await dimensions(r.start+Math.round(36*44/await at('#scene').evaluate(s=>s.clientHeight)))
  const range=await at('#height').boundingBox()
  await at('#height').tap({position:{x:range.width/2,y:22}})
  await dimensions((cat.lo+cat.hi)/2)
  await at('#height').focus()
  await key('End')
  await dimensions(cat.hi)
  await shot('large'+width)
  await key('Home')
  await dimensions(cat.lo)
  await key('ArrowRight')
  for(const guess of [cat.lo+1,cat.truth]){
   if(guess===cat.truth)for(let i=r.start;i<guess;i++)await key('ArrowRight')
   await dimensions(guess)
   await at('#lock').tap()
   const mark=scale.score({round:r,moves:{guess},elapsedMs:0})+' / 100'
   assert.equal(await text('#mark'),mark)
   assert(!await at('#dial').isVisible())
   await shot('result'+width)
   await key('Enter')
   assert.equal(await text('#mark'),mark)
   await dimensions(cat.truth)
   await p.waitForTimeout(330)
   await at('#again').tap()
   await dimensions(r.start)
   await p.waitForTimeout(330)
  }
  console.log(width,height,'line and scale passed')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}