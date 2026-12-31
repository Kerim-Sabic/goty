// Capture real web play. A browser clock drives the live UI on a 30 fps timeline.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
const base=process.env.GAME_URL??'http://127.0.0.1:8159/'
assert.match(base,/^http:\/\/127\.0\.0\.1:\d{4,5}\/$/)
const output='.cache/gameplay'
const fps=30
const files=['pip','fridge','arena','chest']
const count={pip:145,fridge:88,arena:116,chest:101}
const errors=[]
const start={pip:0,fridge:145,arena:233,chest:349}
const take=async()=>{
 const browser=await chromium.launch({args:['--enable-unsafe-swiftshader','--disable-background-timer-throttling']})
 const p=await browser.newPage({viewport:{width:360,height:640},deviceScaleFactor:2,locale:'en-US',colorScheme:'light'})
 const id=t=>p.getByTestId(t),button=t=>p.getByRole('button',{name:t,exact:true}).first()
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>errors.push(e.message.slice(0,160)))
 const clock=p.clock
 const dt=ms=>clock.runFor(ms)
 const cd=await p.context().newCDPSession(p)
 const load=async(query,wait)=>{
   await p.goto(base+query,{waitUntil:'domcontentloaded'})
   await wait.waitFor()
   await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()))})
   await clock.pauseAt(new Date(await p.evaluate(()=>Date.now()+750)))
 }
 async function shot(key,act){
   const dir=output+'/'+key
   await mkdir(dir,{recursive:true})
   for(let f=0;f<count[key];f++){
    await act(f)
    await dt(Math.round(1000*(f+1)/fps)-Math.round(1000*f/fps))
    const {data}=await cd.send('Page.captureScreenshot',{format:'jpeg',quality:97,fromSurface:true})
    await writeFile(dir+'/'+String(f).padStart(3,'0')+'.jpg',Buffer.from(data,'base64'))
   }
   console.log(key,count[key],(await p.locator('body').innerText()).split('\n').slice(0,5))
 }
 async function click(element){
   const rect=await element.boundingBox()
   if(!rect)throw Error('Control missing: '+element)
   await p.mouse.click(rect.x+rect.width/2,rect.y+rect.height/2)
 }
 async function compare(scene,lo,hi,truth,lock){
   const r=await id('ruler').boundingBox()
   const initial=parseFloat(await id('guess').innerText())
   const x=v=>r.x+14+(r.width-28)*(v-lo)/(hi-lo)
   const target=x(truth)
   await shot(scene,async f=>{
     if(f===10){await p.mouse.move(x(initial),r.y+r.height/2);await p.mouse.down()}
     if(f>=11&&f<=39){
      const t=(f-10)/29
      const m=t*t*(3-2*t)
      const at=x(initial)+(target-x(initial))*m
      await p.mouse.move(at,r.y+r.height/2)
     }
     if(f===40)await p.mouse.up()
     if(f===lock){
       const readout=parseFloat(await id('guess').innerText())
       assert.ok(Math.abs(readout-truth)<2,'drag to '+truth+' got '+readout)
       await click(id('drop'))
     }
   })
 }
 try{
  await clock.install({time:new Date('2026-12-31T12:00:00Z')})
  await load('',id('drop'))
  await compare('pip',14,44,30,51)
  await click(id('attack'));await dt(690)
  await click(id('drop'));await dt(1590)
  assert.ok((await p.locator('body').innerText()).includes('fridge'))
  await compare('fridge',84,265,180,59)
  await dt(380)
  await clock.resume()
  const entry=p.getByRole('textbox').first()
  await load('?game=nobody&seed=25&mode=endless&locale=en',entry)
  await shot('arena',async f=>{
    if(f===13)await entry.fill('E')
    if(f===18)await entry.fill('Em')
    if(f===22)await entry.fill('Emu')
    if(f===38)await click(button('Show hands'))
  })
  assert.ok(await id('nobody-missed').isVisible())
  await clock.resume()
  await load('',id('map'))
  await click(button('Hero'));await dt(470)
  await click(id('chest'));await dt(550)
  await shot('chest',async f=>{if(f===31)await click(button('Open chest'))})
  assert.ok(await button('Wear it').isVisible())
  assert.deepEqual(errors,[])
 }finally{await browser.close()}
}
if(!process.argv.includes('--edit'))await take()
if(!process.argv.includes('--capture')){
 // Each landing starts a 600 ms score roll. Keep room around the impact.
 const tally=frame=>[...[0,1,2].map(i=>['score-tick',frame+3+5*i,.16,.92+i*.08]),['score-lands',frame+18,.44]]
 const cues=[
  ['sky',0,.44],['land-nobody',233,.46],['night',349,.36],['stretching',11,.46],['button',51,.44],
  ['object-lands',58,.78,1.03],...tally(51),['camera-out',82,.65],['hex-flips',94,.81],['territory-ripple',99,.47],
  ['camera-dive',145,.55],['stretching',157,.51],['button',204,.54],['object-lands',211,.75,.92],...tally(204),
  ['button',246,.25],['button',251,.25],['button',255,.25],['many-hands',271,.25],['score-lands',293,.58],
  ['button',380,.31],['dial-turn',388,.70],['dial-locks',393,.68],['good-hit',400,.92]]
 const inputs=files.flatMap(k=>['-framerate',String(fps),'-i',output+'/'+k+'/%03d.jpg'])
 const filter=files.map((k,i)=>'['+i+':v]trim=end_frame='+count[k]+',setpts=PTS-STARTPTS,scale=720:1280:in_range=full:out_range=tv,format=yuv420p[v'+i+']')
 filter.push('[v0][v1][v2][v3]concat=n=4:v=1:a=0[v]')
 cues.forEach(([sound,f,gain,rate=1],i)=>{
   inputs.push('-i','assets/audio/'+sound+'-0.mp3')
   const bed=sound==='sky'?'afade=out:st=7.33:d=0.44,':sound==='land-nobody'?'afade=in:st=0:d=0.22,afade=out:st=3.45:d=0.4,':sound==='night'?'afade=in:st=0:d=0.28,':''
   const pitch=rate===1?'':'asetrate='+Math.round(rate*48000)+',aresample=48000,'
   filter.push('['+(i+files.length)+':a]aresample=48000,'+pitch+bed+'volume='+gain+',adelay='+Math.round(1000*f/fps)+':all=1[a'+i+']')
 })
 filter.push(cues.map((_,i)=>'[a'+i+']').join('')+'amix=inputs='+cues.length+':normalize=0,apad,atrim=duration=15,afade=out:st=14.55:d=0.45,alimiter=limit=0.82:level=false:latency=true[a]')
 await mkdir('dist',{recursive:true})
 execFileSync('ffmpeg',['-loglevel','error','-y',...inputs,'-filter_complex',filter.join(';'),'-map','[v]','-map','[a]','-c:v','libx264','-threads','4','-crf','16','-r','30','-c:a','aac','-b:a','160k','-movflags','+faststart','dist/Witlands-gameplay.mp4'],{stdio:'inherit'})
 console.log('15 s',start)
}
