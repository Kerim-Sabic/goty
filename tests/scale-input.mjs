// Serve an exported build locally: node tools/host.mjs <export-dir> 8251
// node tests/scale-input.mjs [webkit|chromium] [port]
import assert from 'node:assert/strict'
import {chromium,webkit} from 'playwright'
import {chain,generate,scaleScore} from '../packages/game-core/scale.ts'
import anchors from '../art/scale/anchors.json' with {type:'json'}
import props from '../art/benchmarks/sizes.json' with {type:'json'}

const [driver='chromium',port='8251']=process.argv.slice(2)
assert.ok(['chromium','webkit'].includes(driver)&&/^\d+$/.test(port))
const origin='http://127.0.0.1:'+port+'/'
const output='.cache/quality/amrudin/'+driver+'-'+port+'/'
const browser=await (driver==='chromium'?chromium:webkit).launch()
const errors=[]
const ppm={fridge:357.358}
for(const [id,o] of Object.entries(anchors))if(o.real)ppm[id]=o.real.pxPerMeter
for(const o of props)ppm[o.id]=o.pxPerMeter

async function open(width,height,locale,large=false,calm=false,reduced=false){
 const mobile=width<700
 const page=await browser.newPage({viewport:{width,height},locale,isMobile:mobile,hasTouch:mobile,
    reducedMotion:reduced?'reduce':'no-preference',colorScheme:large?'light':'dark'})
 page.setDefaultTimeout(6500)
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(prefs=>localStorage.setItem('witlands.save.1',JSON.stringify(prefs)),
   {large,calm,reduced,sound:false,haptics:false})
 const id=k=>page.getByTestId(k)
 const box=k=>id(k).boundingBox()
 const read=async()=>parseFloat((await id('guess').innerText()).replace(',','.'))
 const frame=()=>page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
 const shot=name=>page.screenshot({path:output+width+'-'+name+'.png'})
 const visit=async(query='')=>{
   await page.goto(origin+query,{waitUntil:'domcontentloaded'})
   await id('drop').waitFor()
   await page.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())))
   await page.waitForFunction(()=>getComputedStyle(document.querySelector('[data-testid=scale-reference]').parentElement).opacity==='1')
   await frame()
   const button=await box('drop')
   assert.ok(button.y+button.height<=height+1&&button.height>=44)
 }
 async function setSize(n,item=chain[0]){
   const rail=await box('ruler')
   const x=rail.x+14+(rail.width-28)*(n-item.lo)/(item.hi-item.lo)
   const y=rail.y+rail.height/2
   if(mobile)await page.touchscreen.tap(x,y)
   else await page.mouse.click(x,y)
   await frame()
   assert.equal(await read(),n,item.id+' ruler')
   assert.equal(Number(await id('ruler').getAttribute('aria-valuenow')),n)
 }
 async function reveal(guess,truth,viaKey=false){
   const ref=await box('scale-reference')
   if(viaKey){await page.keyboard.press('Enter');await page.keyboard.press('Enter')}
   else if(mobile)await id('drop').tap()
   else await id('drop').click()
   const stamp=id('scale-stamp')
   await stamp.waitFor()
   assert.equal(await stamp.getAttribute('aria-label'),scaleScore(guess,truth)+' / 100')
   await frame()
   assert.equal(await read(),truth)
   const current=await box('scale-reference')
   for(const k of ['x','y','width'])assert.ok(Math.abs(ref[k]-current[k])<1,'reference moved on reveal: '+k)
 }
 return {page,id,read,frame,box,shot,visit,setSize,reveal}
}

async function firstMove(width,height,locale,large,calm,reduced){
 const {page,id,read,frame,box,shot,visit,setSize,reveal}=await open(width,height,locale,large,calm,reduced)
 await visit()
 const hint=id('scale-hint')
 await hint.waitFor()
 const pad=await box('scale-scene'),cue=await hint.boundingBox()
 assert.ok(cue.y>pad.y&&cue.height<46)
 assert.equal(await read(),22)
 await shot('open')
 const x=Math.round(pad.x+pad.width*.64),y=Math.round(pad.y+pad.height*.62)
 if(width===1366){
   await page.mouse.click(x,y)
   assert.equal(await read(),22)
   await page.mouse.move(x,y);await page.mouse.down()
   await page.mouse.move(x,y-88);await page.mouse.up();await frame()
   assert.ok(await read()>25)
   await page.keyboard.press('Tab');await page.keyboard.press('Tab')
   assert.equal(await page.evaluate(()=>document.activeElement.dataset.testid),'ruler')
   for(const [key,val] of [['End',44],['Home',14],['ArrowRight',15],['ArrowUp',16],['ArrowDown',15],['ArrowLeft',14]]){
     await page.keyboard.press(key);await frame();assert.equal(await read(),val)
   }
   await page.keyboard.press('Tab')
   await page.keyboard.press('Enter');await frame()
   assert.equal(await read(),15,'Enter on Larger must only nudge')
   const lock=await box('drop')
   await page.mouse.move(x,y);await page.mouse.down()
   await page.mouse.move(x,lock.y+20);await page.mouse.up();await frame()
   assert.equal(await read(),14,'dragging beyond the stage retains pointer capture')
   assert.ok(await id('drop').isVisible())
 }else{
   await page.touchscreen.tap(x,y);await frame()
   assert.equal(await read(),22)
   assert.ok(await id('drop').isVisible())
   if(driver==='chromium'&&width===390){
     const cdp=await page.context().newCDPSession(page)
     const touch=(type,...points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id:id+1}))})
     const pinch=async end=>{
       await touch('touchStart',[x-40,y],[x+40,y])
       await touch('touchMove',[x-60,y],[x+60,y]);await frame()
       assert.equal(await read(),33)
       await touch(end);await frame()
     }
     await pinch('touchCancel')
     assert.equal(await read(),22)
     await touch('touchStart',[x,y]);await touch('touchMove',[x,y-88]);await frame()
     assert.equal(await read(),32,'one move, while finger is down')
     await touch('touchEnd')
     await touch('touchStart',[x,y-88])
     for(let i=1;i<=7;i++)await touch('touchMove',[x,y-88+88*i/7])
     await touch('touchEnd');await frame()
     assert.equal(await read(),22,'seven reverse moves')
     await pinch('touchEnd')
     assert.equal(await read(),33)
     const plus=page.getByRole('button',{name:'Larger'})
     await plus.tap();await plus.tap();await page.getByRole('button',{name:'Smaller'}).tap()
     await frame()
     assert.equal(await read(),34)
   }
 }
 await setSize(29)
 assert.equal(await id('ruler').getAttribute('aria-valuetext'),await id('guess').innerText())
 assert.equal(await hint.evaluate(el=>getComputedStyle(el).opacity),'0')
 await id('ruler').focus()
 await page.keyboard.press('ArrowUp');await frame()
 assert.equal(await read(),30)
 await reveal(30,30,width===1366)
 await page.waitForFunction(()=>document.querySelector('[data-testid=scale-stamp] [data-testid=result-score]')?.textContent==='100')
 await shot('exact')
 await id('map').waitFor()
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('witlands.journey.2'))?.save?.stats?.scale?.count)
 const save=await page.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save)
 assert.deepEqual([save.rounds,save.stats.scale.best,save.stats.scale.count],[1,100,1])
 await page.close()
 console.log('PASS first move, 100/100, one saved result',width,locale)
}

// At true size both 768 px sprites must use one physical scale and stand on
// the studio's y=722 line. Check all fourteen everyday objects as seven pairs.
async function compare(){
 const {page,id,read,frame,box,shot,visit,setSize,reveal}=await open(430,932,'hr',true,false,true)
 const pairs=new Set()
 for(const seed of [77,25,314,162,556,262,80,'step-2','step-4']){
   const preset=typeof seed==='string'
   const {reference,piece}=preset?{reference:+seed.at(-1)-1,piece:+seed.at(-1)}:generate(seed,'medium')
   const ref=chain[reference],item=chain[piece]
   await visit('?game=scale&locale=hr&difficulty=medium&'+(preset?'variant='+seed+'&seed=1':'seed='+seed))
   const before=await box('scale-reference')
   if(preset){
     await id('ruler').press('End');await frame()
     assert.equal(await read(),item.hi)
     const target=await box('scale-target')
     const right=target.x+target.width*(.5+(anchors[item.id]?.pxWidth??338)/1536)
     assert.ok(right<430,item.id+' cropped')
     await shot(item.id+'-max')
   }else{pairs.add(ref.id);pairs.add(item.id)}
   await setSize(item.truth,item)
   const a=await box('scale-reference'),b=await box('scale-target')
   assert.ok(Math.abs(a.width*ppm[ref.id]/ppm[item.id]-b.width)<.6,'physical ratio '+item.id)
   assert.ok(Math.abs(a.y+a.height*722/768-b.y-b.height*722/768)<.7,'feet '+item.id)
   assert.deepEqual(before,a)
   await shot(ref.id+'-'+item.id)
   if(seed===77){
     await page.keyboard.press('ArrowDown');await frame()
     assert.equal(await read(),8.75)
     await reveal(8.75,9)
     await shot('mug-reveal')
     await id('results').waitFor()
     assert.equal(await id('result-score').innerText(),String(scaleScore(8.75,9)))
   }
 }
 assert.equal(pairs.size,14)
 await page.close()
 console.log('PASS 9 physical comparisons, 14 props, max bounds and fractional reveal')
}

try{
 await firstMove(390,844,'en',false,false,false)
 await firstMove(320,568,'sr',true,true,false)
 await firstMove(412,915,'bs',false,false,true)
 await firstMove(1366,768,'en',false,false,false)
 await compare()
 assert.deepEqual(errors,[])
 console.log('PASS',driver,'To Scale',driver==='chromium'?'including multi-touch':'taps, mouse and keyboard')
}finally{await browser.close()}
