// Browser regressions for the packaged app. Only loopback and disposable guest saves.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {WIRE} from '../server/contract.ts'
import {translate} from '../src/words.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8150/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d{4,5}\/$/)
const driver=process.env.BROWSER==='webkit'?webkit:chromium
const out='.cache/word-controls/'+driver.name()
await mkdir(out,{recursive:true})
const browser=await driver.launch(driver===chromium?{args:['--enable-unsafe-swiftshader']}:undefined)
const errors=[]
async function open(query,desktop=false,locale=desktop?'en':'sr'){
 const p=await browser.newPage({viewport:desktop?{width:1366,height:768}:{width:320,height:568},
  isMobile:!desktop,hasTouch:!desktop,locale,reducedMotion:'reduce'})
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>errors.push(e.message.slice(0,135)))
 // WebKit routes the app's own CanvasKit blob through Playwright too.
 await p.route('**/*',r=>new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
 await p.addInitScript(({locale,desktop})=>localStorage.setItem('witlands.save.1',JSON.stringify({
  locale,reduced:true,large:!desktop,sound:false})),{locale,desktop})
 await p.goto(base+'?'+query,{waitUntil:'domcontentloaded'})
 const id=k=>p.getByTestId(k),tap=k=>id(k).tap()
 const shot=async k=>{
  await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))
  await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode().catch(()=>null))))
  await p.screenshot({path:out+'/'+k+'.png'})
 }
 return {p,id,tap,shot}
}
try{
 {
  const {p,id}=await open('game=nobody&seed=25&mode=endless&locale=en',true)
  await id('answer').waitFor()
  const fine=await p.evaluate(()=>window.matchMedia('(hover: hover) and (pointer: fine)').matches)
  if(fine)await p.waitForFunction(()=>document.activeElement?.dataset.testid==='answer')
  else await id('answer').focus()
  await p.keyboard.type('Kiwi')
  await p.keyboard.press('Enter')
  await id('nobody-next').waitFor()
  await p.keyboard.press('Enter')
  await id('retry').waitFor()
  console.log('Desktop answer and continue by keyboard, fine pointer',fine)
  await p.close()
 }
 {
  const {p,id,tap,shot}=await open('game=nobody&mode=endless&seed=6&locale=en')
  await id('answer').waitFor()
  await id('answer').fill('Iceland')
  await tap('answer-submit')
  await id('answer').waitFor()
  assert.equal(await id('answer').inputValue(),'')
  assert.equal(await id('nobody-next').count(),0)
  await tap('nobody-info')
  await id('nobody-about-close').waitFor()
  await tap('nobody-about-close')
  await p.setViewportSize({width:320,height:315})
  await p.waitForFunction(()=>{
   const box=document.querySelector('[data-testid=nobody-info]')?.getBoundingClientRect()
   return box&&box.height>=40&&box.top>=0&&box.top<60
  })
  await p.waitForFunction(()=>document.querySelector('[data-testid=answer-submit] img')?.naturalWidth>0)
  await shot('nobody-miss')
  await tap('nobody-info')
  await id('nobody-about-close').waitFor()
  await tap('nobody-about-close')
  console.log('Wrong country costs time, info reachable with reduced viewport')
  await p.close()
 }
 {
  const {p,id,tap,shot}=await open('game=lasso&mode=endless&seed=5&locale=sr&large=1')
  await id('tile-6').waitFor()
  const word=p.getByText('Бушилица',{exact:true})
  await word.waitFor()
  await p.evaluate(()=>document.fonts.ready)
  const fit=await word.evaluate(el=>{
   const bounds=el.getBoundingClientRect(), tile=el.closest('[data-testid^="tile-"]').getBoundingClientRect()
   return {font:parseFloat(getComputedStyle(el).fontSize),overflow:el.scrollWidth-el.clientWidth,
    inside:bounds.left>=tile.left-1&&bounds.right<=tile.right+1&&bounds.right<=innerWidth}
  })
  console.log('Lasso eight-letter label',fit)
  assert(fit.font>=15&&fit.overflow<=0&&fit.inside)
  await shot('lasso')
  await tap('tile-6')
  await p.close()
 }
 if(driver===chromium){
  const {p,id}=await open('game=lockpick&seed=25&locale=en')
  await id('key-t').waitFor()
  const cdp=await p.context().newCDPSession(p)
  async function key(l,idNum){
   const b=await id('key-'+l).boundingBox()
   return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2),id:idNum}
  }
  const send=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  const first=await key('t',1),second=await key('h',2)
  await send('touchStart',[first])
  await send('touchStart',[first,second])
  await send('touchEnd',[second])
  await send('touchEnd',[])
  const dials=await Promise.all([0,1].map(i=>id('dial-0-'+i).getAttribute('aria-label')))
  console.log('Overlapping touches',dials)
  assert.deepEqual(dials.map(l=>l.split(': ')[1].toUpperCase()),['T','H'])
  await p.close()
 }
 for(const locale of ['en','bs','hr','sr']){
  const {p,id,tap,shot}=await open('locale='+locale+'&large=1',false,locale)
  await tap('drop')
  await id('map').waitFor()
  await p.getByRole('button',{name:translate(locale,'Play'),exact:true}).last().tap()
  await id('play-room').waitFor()
  await tap('pick-scale')
  for(const game of ['scale','lockpick','nobody','touchdown','perfect','line','lasso','top']){
   await tap('pick-'+game)
   for(const mode of ['daily','duel','war','endless']){
    await tap('mode-'+mode)
    const visible=await id('mode-'+mode).evaluate(el=>{
     const info=el.parentElement.nextElementSibling,box=info.getBoundingClientRect()
     for(let n=info.parentElement;n;n=n.parentElement){
      if(getComputedStyle(n).overflowY==='visible')continue
      if(box.bottom>n.getBoundingClientRect().bottom+.5||n.scrollTop>0)return false
     }
     return box.bottom<=document.querySelector('[data-testid=launch]').getBoundingClientRect().top+.5
    })
    assert(visible,[locale,game,mode,'mode description'].join(' '))
    if(mode==='daily'&&game==='scale'&&locale==='sr')await shot('daily')
   }
  }
  console.log(locale,'all 32 large-type instructions')
  if(locale==='sr'){
   const sent=[]
   await p.route('**/_play',async r=>{
    const request=r.request().postDataJSON()
    sent.push(request.op)
    if(request.op!=='hello')return r.continue()
    const response=await r.fetch(),info=await response.json()
    assert.equal(info.wire,WIRE)
    return r.fulfill({response,json:{...info,wire:WIRE-1}})
   })
   await p.reload()
   await p.getByText(translate(locale,'Update Witlands to reconnect'),{exact:false}).first().waitFor()
   assert.deepEqual(sent,['hello'])
   console.log('Client refused mismatched service revision')
  }
  await p.close()
 }
 assert.deepEqual(errors,[])
 console.log(driver.name(),'passed')
}finally{await browser.close()}
