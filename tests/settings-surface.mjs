// Guest settings, keyboard and tap parity, language and reload. No external requests.
import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const base=process.env.GAME_URL
assert(/^http:\/\/127\.0\.0\.1:\d+\/$/.test(base)&&new URL(base).href===base)
const dir='.cache/quality/amrudin/settings/'+new URL(base).port+'/'
await mkdir(dir,{recursive:true})
for(const engine of [chromium,webkit]){
 const b=await engine.launch()
 try{for(const [width,height,sr] of [[390,844,false],[320,568,true],[568,234,true]]){
 const tag=engine.name()+'-'+width
 const ctx=await b.newContext({viewport:{width,height},isMobile:true,hasTouch:true,serviceWorkers:'block',locale:sr?'sr-RS':'en-US',colorScheme:sr?'dark':'light',reducedMotion:sr?'reduce':'no-preference'})
 const p=await ctx.newPage(),id=k=>p.getByTestId(k),errors=[]
 p.on('pageerror',()=>errors.push(1))
 p.setDefaultTimeout(8000)
 await ctx.routeWebSocket('**/*',s=>s.close())
 await ctx.route('**/*',r=>r.request().method()==='GET'&&new URL(r.request().url()).origin+'/'===base?r.continue():r.abort())
 const shot=k=>p.screenshot({path:dir+tag+'-'+k+'.png'})
 const open=async()=>{
   await id('navigation').waitFor();if(await id('network-notice').isVisible())await id('network-notice').tap()
   await p.getByRole('button',{name:sr?'Подешавања':'Settings',exact:true}).first().tap()
   await id('toggle-sound').waitFor()
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
 }
 const read=()=>p.evaluate(()=>{const s=JSON.parse(localStorage.getItem('witlands.journey.2')).save;return [s.settings.sound,s.rounds,s.locale]})
 const sound=id('toggle-sound')
 const check=async val=>{
  await p.waitForFunction(v=>document.querySelector('[data-testid=toggle-sound]').getAttribute('aria-checked')===String(v)&&JSON.parse(localStorage.getItem('witlands.journey.2')).save.settings.sound===v,val)
 }
 try{
 await p.goto(base+'?locale='+(sr?'sr&large=1':'en'))
 await id('size-plus').tap()
 await id('drop').tap()
 await open()
 await shot('top')
 const back=await id('back-map').boundingBox()
 assert(back.y>=0&&back.y+back.height<=height+1&&back.x>=0&&back.x+back.width<=width+1&&back.height>=44,tag+' Back to map')
 const metrics=await p.getByRole('switch').evaluateAll(nodes=>nodes.map(n=>{const b=n.getBoundingClientRect();return [n.dataset.testid,b.x,b.y,b.width,b.height]}))
 assert.equal(metrics.length,9)
 assert(metrics.every(([,x,y,w,h])=>x>=0&&x+w<=width+1&&h>=44))
 const [,x,y,w,h]=metrics[0]
 assert(y>=0&&y+h<=height+1)
 await p.touchscreen.tap(x+w-32,y+h/2)
 await check(false)
 await sound.focus()
 await p.keyboard.press('Space')
 await check(true)
 await p.keyboard.press('Enter')
 await check(false)
 await p.waitForFunction(()=>{const r=document.querySelector('[data-testid=toggle-sound]');return r.getBoundingClientRect().right-r.lastElementChild.lastElementChild.getBoundingClientRect().right>32})
 await shot('focus')
 await id('toggle-calm').tap()
 assert.equal(await id('toggle-alerts').getAttribute('aria-disabled'),'true')
 await shot('calm')
 await id('toggle-calm').tap()
 const language=sr?'Српски':'English'
 const loc=name=>p.getByRole('button',{name,exact:true})
 for(const other of ['Bosanski','Hrvatski',sr?'English':'Српски']){await loc(other).tap();assert.equal(await loc(other).getAttribute('aria-pressed'),'true')}
 await loc(language).tap()
 assert.equal(await loc(language).getAttribute('aria-pressed'),'true')
 await shot('language')
 await id('credits').scrollIntoViewIfNeeded()
 await shot('legal'); await id('credits').tap(); await id('credits-sheet').waitFor();await shot('sheet');await id('credits-back').tap();await id('credits-sheet').waitFor({state:'hidden'})
 await loc(sr?'Сачувај посед':'Save your land').tap();await p.getByText(sr?'Сачувано на уређају':'Saved on this device',{exact:true}).waitFor();await shot('guest');await id('back-map').tap()
 await id('map').waitFor()
 await p.reload()
 await open()
 await check(false)
 assert.deepEqual(await read(),[false,1,sr?'sr':'en'])
 assert.equal(errors.length,0)
 console.log(tag,'PASS',metrics[0],await read())
 }catch(err){await shot('error');console.log(tag,err.name,err.stack?.match(/settings-surface.mjs:(\d+)/)?.[1]);process.exitCode=1}finally{await ctx.close()}
 }}finally{await b.close()}
}
