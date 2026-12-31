// Local-only export acceptance. No system share sheet, clipboard or online play.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {chromium} from 'playwright'
import {collections} from '../packages/game-core/realmWardrobe.ts'
import {init,reward} from '../packages/game-core/progress.ts'
import {seedFor} from '../packages/game-core/common.ts'
import {chain} from '../packages/game-core/scale.ts'
import {scalePractice} from '../packages/game-core/scalePresentation.ts'
import {newBook,addSection,routeRound,wornKeeper} from '../packages/game-core/expedition.ts'
import {lockpick} from '../packages/game-core/lockpick.ts'

const base=process.env.GAME_URL??'http://127.0.0.1:8449/'
assert.match(base,/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/$/)
const before=process.argv.includes('--before')
const indexed=process.argv.includes('--indexed')
const root='.cache/quality/mesa/moment/'+new URL(base).port+(indexed?'-indexed':before?'-before':'')+'/',key='witlands.journey.2'
const prompt={en:'Match 100',bs:'Osvoji 100',hr:'Osvoji 100',sr:'Освоји 100'}
const oldPrompt={en:'Beat 100',bs:'Nadmaši 100',hr:'Nadmaši 100',sr:'Надмаши 100'}
mkdirSync(root,{recursive:true})
function prior(locale,reduced){
 let s={...init(locale),started:true,chosen:true,bridge:newBook(locale)}
 Object.assign(s.settings,{large:locale==='sr',sound:false,haptics:false,music:false,reduced})
 for(let i=0;i<3;i++)s.bridge=addSection(s.bridge,i,routeRound(i).start,true)
 const cards=chain.map(o=>({id:'scale:'+o.qid,name:o.name,art:'scale/'+o.id}))
 for(const name of lockpick.generate(1,'easy',locale,'endless','four').secrets)
   cards.push({id:'dial-'+locale+'-'+name,name,art:'games/dial'})
 for(const game of ['scale','perfect','line','lockpick'])for(let i=0;i<3;i++)
   s=reward(s,{game,seed:s.rounds+1,day:'2026-12-30',ms:5000,score:80,mode:'endless'},s.rounds?[]:cards)
 return s
}
function scenario(world,kind){
 const still=kind==='png',reduced=kind!=='motion',locale=['en','sr','bs','hr'][(world+(still?1:0))%4]
 const small=locale==='sr',family=collections[world],slot=world%4,look=family.looks[slot]
 const tag=world+'-'+kind+'-'+locale,path=root+tag
 return {tag,path,look,slot,small,locale,family,reduced,still}
}
async function run(browser,world,kind){
 const {tag,path,look,slot,small,locale,family,reduced,still}=scenario(world,kind)
 const ctx=await browser.newContext({viewport:small?{width:320,height:568}:{width:390,height:844},
   isMobile:true,hasTouch:true,locale,serviceWorkers:'block',reducedMotion:reduced?'reduce':'no-preference'})
 const errors=[],downloads=[]
 // Reproduce a recorder that emits its first data only at stop. The actual
 // encoder, bytes, application finalizer and download remain in the path.
 if(indexed)await ctx.addInitScript(()=>{
   const start=MediaRecorder.prototype.start
   MediaRecorder.prototype.start=function(){
     window.rawParts=[]
     this.addEventListener('dataavailable',e=>window.rawParts.push(e.data))
     return start.call(this)
   }
 })
 await ctx.addInitScript(png=>{
   const fill=CanvasRenderingContext2D.prototype.fillText
   window.wordsDrawn=new Set()
   CanvasRenderingContext2D.prototype.fillText=function(...args){
     if(this.canvas.width===720&&this.canvas.height===1280&&String(args[0]).includes('100'))window.wordsDrawn.add(String(args[0]))
     return fill.apply(this,args)
   }
   for(const prop of ['share','canShare','clipboard'])Object.defineProperty(navigator,prop,{value:undefined})
   document.execCommand=()=>false
   if(png)Object.defineProperty(HTMLCanvasElement.prototype,'captureStream',{value:undefined})
 },still)
 await ctx.routeWebSocket('**/*',s=>{s.close();errors.push('socket')})
 await ctx.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url())
   if(u.origin+'/'!==base||req.method()!=='GET'){
     if(u.origin+'/'!==base||u.pathname!=='/_play'||req.postDataJSON()?.op!=='hello')errors.push('blocked')
     return r.abort()
   }
   if(req.resourceType()==='document'){
     const response=await r.fetch({maxRedirects:0})
     return r.fulfill({response,body:(await response.text()).replace('<meta name="witlands-local" content="in-memory">','')})
   }
   return r.continue()
 })
 const p=await ctx.newPage(),id=k=>p.getByTestId(k),tap=k=>id(k).tap()
 p.setDefaultTimeout(15000)
 p.on('pageerror',()=>errors.push('page'))
 p.on('download',d=>downloads.push(d))
 const save=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).save,key)
 const shot=async name=>{
   await p.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))})
   await p.screenshot({path:path+'-'+name+'.png'})
 }
 try{
   await p.goto(base)
   await p.waitForFunction(k=>localStorage.getItem(k)!==null,key)
   await p.evaluate(([k,s])=>{
     const j=JSON.parse(localStorage.getItem(k))
     localStorage.setItem(k,JSON.stringify({...j,save:s}))
   },[key,prior(locale,reduced)])
   await p.reload()
   for(const k of ['tab-Hero','hero-keepers',family.id,'petal-'+slot])await tap(k)
   assert.equal(await id('petal-title').innerText(),look.name[locale])
   await shot('choice')
   await tap('petal-equip')
   await tap('petal-back')
   assert.equal(wornKeeper(await save())?.id,look.id)
   for(const k of ['tab-Play','pick-scale','mode-endless'])await tap(k)
   let clock=1798700000100
   while(scalePractice.generate(seedFor(clock,0,'scale'),'easy',locale,'endless').piece!==0)clock++
   await p.clock.setFixedTime(new Date(clock))
   await tap('launch')
   const rail=id('ruler')
   await id('size-fine').waitFor()
   await rail.press('Home')
   await rail.press('PageUp')
   assert.equal(Number(await rail.getAttribute('aria-valuenow')),30)
   await p.clock.setFixedTime(new Date(clock+2400))
   await tap('drop')
   await id('reveal-skip').tap({timeout:800}).catch(()=>{})
   await id('results').waitFor()
   const s=await save()
   assert.equal(s.history[0].score,100)
   assert.equal(s.rounds,13)
   assert.equal(wornKeeper(s)?.id,look.id)
   await p.waitForFunction(()=>document.querySelector('[data-testid=result-score]')?.innerText==='100')
   await shot('result')
   await tap('share')
   await id('moment-card').waitFor()
   assert.match(await id('moment-score').innerText(),/100/)
   const expected=(before?oldPrompt:prompt)[locale]
   const preview=await id('moment-card').innerText()
   assert.ok(preview.includes(expected),tag+' preview invitation')
   await shot('preview')
   if(world===0&&!reduced){
     await tap('moment-clip')
     await id('moment-progress').waitFor()
     await tap('moment-cancel')
     await id('moment-cancel').waitFor({state:'hidden'})
     await shot('cancel')
     assert.equal(downloads.length,0)
   }
   const [d]=await Promise.all([p.waitForEvent('download',{timeout:30000}),tap('moment-clip')])
   const ext=d.suggestedFilename().split('.').pop()
   assert.match(ext,still?/^png$/:/^(webm|mp4)$/)
   const file=path+'.'+ext
   await d.saveAs(file)
   if(indexed){
     assert.equal(ext,'mp4')
     const encoded=await p.evaluate(()=>new Promise(resolve=>{
       const reader=new FileReader()
       reader.onload=()=>resolve(reader.result.split(',')[1])
       reader.readAsDataURL(new Blob(window.rawParts))
     }))
     writeFileSync(path+'-source.mp4',Buffer.from(encoded,'base64'))
   }
   const words=await p.evaluate(()=>Array.from(window.wordsDrawn))
   assert.ok(words.some(text=>text.startsWith(expected)),tag+' file invitation '+JSON.stringify(words))
   if(!before)assert.ok(!words.some(text=>text.includes(oldPrompt[locale])))
   await shot('saved')
   if(still&&world===0){
     assert.ok(await p.evaluate(()=>!navigator.share&&!navigator.clipboard))
     const [again]=await Promise.all([p.waitForEvent('download'),tap('moment-share')])
     await again.saveAs(path+'-fallback.png')
     assert.ok(readFileSync(file).equals(readFileSync(path+'-fallback.png')))
     await shot('fallback-status')
   }
   await tap('moment-exit')
   await id('results').waitFor()
   assert.deepEqual(await save(),s)
   assert.deepEqual(errors,[])
   assert.equal(downloads.length,still&&world===0?2:1)
   console.log(tag,look.id,ext)
   return {file,path,tag,look,reduced,still}
 }finally{await ctx.close()}
}
// Decode saved bytes, independent of the preview's DOM and canvas draw calls.
const ff=(args,input)=>execFileSync('ffmpeg',['-loglevel','error','-threads','2',...args],
 {input,maxBuffer:32*1024*1024})
const raw=(file,args=[])=>ff(['-i',file,...args,'-pix_fmt','rgba','-f','rawvideo','pipe:1'])
const references=new Map()
function reference(look,portrait){
 const art=portrait?look.art:look.cheer
 if(!references.has(art))references.set(art,raw('assets/'+art+'.webp'))
 return references.get(art)
}
// Compare opaque interior samples against the authored portrait or each cell.
// Search the small range of breathing scales, never the hero's centre or foot line.
function match(frame,look,portrait){
 const pixels=reference(look,portrait),cell=portrait?512:256,width=portrait?512:1024
 let best={error:Infinity}
 for(let pose=0;pose<(portrait?1:12);pose++){
   const x0=pose%4*cell,y0=Math.floor(pose/4)*cell
   for(let size=portrait?372:366;size<=(portrait?372:378);size++){
     let n=0,total=0
     for(let y=4;y<cell;y+=cell/64)for(let x=4;x<cell;x+=cell/64){
       const i=((y+y0)*width+x0+x)*4
       if(pixels[i+3]<250)continue
       const u=Math.floor(360+((x+.5)/cell-.5)*size),v=Math.floor(724+((y+.5)/cell-1)*size)
       const j=(720*v+u)*4
       for(let c=0;c<3;c++)total+=Math.abs(frame[j+c]-pixels[i+c])
       n++
     }
     assert.ok(n>400)
     if(total/(3*n)<best.error)best={pose,error:total/(3*n)}
   }
 }
 return best
}
// The camera and character can move. Measure the final white lettering against its
// own adjacent dark ribbon in each decoded frame, without assuming constant cadence.
function ribbonTiming(file,times){
 const width=388,height=40,bytes=width*height
 const mono=ff(['-i',file,'-vf','crop=388:40:192:1144,format=gray','-fps_mode','passthrough','-enc_time_base','1:1000000','-f','rawvideo','pipe:1'])
 assert.equal(mono.length,times.length*bytes)
 const end=mono.subarray(-bytes), pairs=[]
 for(let j=0;j<bytes;j++){
   const x=j%width
   if(end[j]<200||x<5||x>=width-5)continue
   for(const offset of [-5,5])if(end[j+offset]<70){pairs.push([j,j+offset]);break}
 }
 assert.ok(pairs.length>300,'final ribbon has enough bright strokes')
 const contrast=times.map((_,i)=>{
   let delta=0
   for(const [a,b] of pairs)delta+=mono[bytes*i+a]-mono[bytes*i+b]
   return delta/pairs.length
 })
 const early=Math.max(...contrast.filter((_,i)=>times[i]<2.25))
 const late=Math.min(...contrast.filter((_,i)=>times[i]>3.15))
 const first=times[contrast.findIndex(c=>c>=20)]
 return {early:+early.toFixed(2),late:+late.toFixed(2),first,pairs:pairs.length}
}
function inspect({file,path,tag,look,reduced,still}){
 const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries',
   'stream=width,height,codec_name,duration:frame=best_effort_timestamp_time:format=format_name,duration',
   '-of','json',file],{encoding:'utf8'}))
 assert.equal(info.streams.length,1)
 const stream=info.streams[0]
 assert.deepEqual([stream.width,stream.height],[720,1280])
 const times=info.frames.map(f=>Number(f.best_effort_timestamp_time))
 const duration=Number(stream.duration??info.format.duration)
 const summary={tag,hero:look.id,codec:stream.codec_name,container:info.format.format_name,frames:times.length}
 if(still){
   assert.equal(stream.codec_name,'png')
   assert.equal(times.length,1)
 }else{
   const gaps=times.slice(1).map((t,i)=>t-times[i])
   assert.ok(gaps.every(d=>d>0)&&duration>4.7&&duration<5.4)
   assert.match(info.format.format_name,file.endsWith('.mp4')?/mp4/:/webm/)
   if(file.endsWith('.mp4')&&!before&&!process.argv.includes('--early')&&!process.argv.includes('--streaming')){
     const recording=readFileSync(file)
     if(indexed){
       const raw=readFileSync(path+'-source.mp4')
       const length=raw.readUInt32BE(raw.length-4), start=raw.length-length
       assert.ok(length>=76 && start>0 && (length-48)%28===0)
       assert.equal(raw.toString('ascii',start+4,start+8),'mfra')
       assert.equal(raw.readUInt32BE(start),length)
       const expected=Buffer.from(raw.subarray(0,length===76?raw.length:start))
       const clock=expected.indexOf('mdhd')+32
       assert.equal(expected.readUInt32BE(clock),expected.readUInt32BE(expected.indexOf('mvhd')+32))
       expected.writeUInt32BE(Math.round(duration*30000),clock)
       assert.ok(recording.equals(expected),'keep all samples and offsets, normalize only the clock and multi-fragment trailer')
     }
     for(const [field,offset,scale] of [['mvhd',36,1000],['tkhd',40,1000],['mdhd',36,30000]]){
       const start=recording.indexOf(field)-4
       assert.ok(start>0&&recording[start+8]===1,'expected Chromium MP4 header '+field)
       assert.ok(Math.abs(recording.readUInt32BE(start+offset)/scale-duration)<.0015,'duration in '+field)
     }
   }
   Object.assign(summary,{duration,fps:+(times.length/duration).toFixed(2),maxGapMs:Math.round(Math.max(...gaps)*1000)})
 }
 if(!reduced){
   summary.ribbon=ribbonTiming(file,times)
   if(process.argv.includes('--early'))assert.ok(summary.ribbon.early>=10,'expected old early invitation')
   else if(!before){
     const {early,late,first}=summary.ribbon
     assert.ok(early<10&&late>140&&first>2.25&&first<2.85,'medal before invitation '+JSON.stringify(summary.ribbon))
   }
 }
 if(process.argv.includes('--timing')){
   if(!reduced)console.log(tag,summary.frames,JSON.stringify(summary.ribbon))
   return
 }
 const indices=still?[0]:[0,1.1,2.1,3.25,4.7].map(t=>times.findIndex(x=>x>=t))
 assert.ok(indices.every(i=>i>=0))
 const data=raw(file,['-vf','select='+indices.map(i=>'eq(n\\,'+i+')').join('+'),'-fps_mode','passthrough'])
 const bytes=720*1280*4
 assert.equal(data.length,indices.length*bytes)
 const frames=indices.map((_,i)=>data.subarray(i*bytes,(i+1)*bytes))
 ff(['-f','rawvideo','-pixel_format','rgba','-video_size','720x1280','-i','pipe:0',
   '-vf','scale=270:480,tile='+indices.length+'x1','-frames:v','1','-y',path+'-strip.png'],data)
 const samples=frames.map((frame,i)=>{
   if(i===0&&!reduced)return
   const ranks=collections.map((family,n)=>{
     const ref=family.looks[n%4]
     return {id:ref.id,...match(frame,ref,reduced)}
   }).sort((a,b)=>a.error-b.error)
   const [best,next]=ranks
   assert.equal(best.id,look.id)
   assert.ok(best.error<20&&next.error>best.error+20,'ambiguous portrait')
   return {time:times[indices[i]],pose:best.pose,error:+best.error.toFixed(2),other:+next.error.toFixed(2)}
 }).filter(Boolean)
 if(!reduced)assert.ok(new Set(samples.map(s=>s.pose)).size>=2)
 // Probe the 1 stem and both closed gold zeroes at the settled badge size.
 for(const frame of reduced?frames:frames.slice(-2)){
   const gold=(x,y)=>{
     const i=(y*720+x)*4
     return frame[i]>195&&frame[i+1]>145&&frame[i+2]<100
   }
   for(const x of [312,332,364,383,414])assert.ok(gold(x,925),'missing score stroke')
   for(const x of [348,398])assert.ok(!gold(x,925)&&gold(x,905)&&gold(x,946),'missing zero')
 }
 if(reduced&&!still){
   const delta=frames.slice(1).map(frame=>{
     let diff=0
     for(let i=0;i<bytes;i++)diff+=Math.abs(frame[i]-frames[0][i])
     return diff/(720*1280*3)
   })
   summary.staticDelta=+Math.max(...delta).toFixed(3)
   // H.264 quantization changes fine detail on a stationary canvas.
   // Also compare 16px block averages to separate broad motion from codec noise.
   const blocks=frames.map(frame=>{
     const result=new Float64Array(45*80*3)
     for(let y=0;y<1280;y++)for(let x=0;x<720;x++){
       const b=((y>>4)*45+(x>>4))*3,i=(720*y+x)*4
       for(let c=0;c<3;c++)result[b+c]+=frame[i+c]/256
     }
     return result
   })
   summary.blockDelta=+Math.max(...blocks.slice(1).map(b=>
     b.reduce((sum,v,i)=>sum+Math.abs(v-blocks[0][i]),0)/b.length)).toFixed(3)
   assert.ok(summary.blockDelta<2&&summary.staticDelta<5,'reduced frames changed')
 }
 writeFileSync(path+'.json',JSON.stringify({...summary,samples},null,2))
 console.log(tag,summary.frames,summary.duration??'still',summary.fps??'-',summary.maxGapMs??'-',
   samples.map(s=>s.pose),Math.max(...samples.map(s=>s.error)),Math.min(...samples.map(s=>s.other)))
}
const browser=process.argv.includes('--inspect')||process.argv.includes('--timing')?null:await chromium.launch({args:['--mute-audio']})
try{
 for(const kind of ['motion','png','reduced'])for(const world of collections.keys()){
   if(indexed&&kind!=='reduced')continue
   if(kind==='reduced'&&world!==1)continue
   if(process.env.ONLY&&!process.env.ONLY.split(',').includes(world+'-'+kind))continue
   if(browser)inspect(await run(browser,world,kind))
   else{
     const info=scenario(world,kind)
     inspect({...info,file:info.path+(info.still?'.png':'.mp4')})
   }
 }
}finally{await browser?.close()}
