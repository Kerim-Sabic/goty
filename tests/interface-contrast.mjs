// Take only localhost guest actions. Capture text against its own screen, including art.
import assert from 'node:assert/strict'
import {mkdir,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright'
import {PNG} from 'pngjs'
import {translate} from '../src/words.ts'

const port=process.argv[2]??'8594'
assert(/^[1-9]\d{0,4}$/.test(port)&&Number(port)<=65535,'Numeric loopback port only')
const base='http://127.0.0.1:'+port+'/'
const dir='.cache/quality/nabke/interface-contrast/'+port+'-'+Date.now()
await mkdir(dir,{recursive:true})
console.log(dir)
const results=[]

async function run(browser,width,height,locale){
 const sr=locale==='sr',colorScheme=sr?'dark':'light'
 const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:true,hasTouch:true,
    serviceWorkers:'block',locale:sr?'sr-RS':'en-US',colorScheme})
 const failed=[],ops=[],screens=[]
 await ctx.routeWebSocket('**/*',s=>{failed.push('socket');s.close()})
 await ctx.route('**/*',async r=>{
   const q=r.request(),u=new URL(q.url())
   if(u.origin===base.slice(0,-1)){
     if(q.method()==='GET')return r.continue()
     if(q.method()==='POST'&&u.pathname==='/_play'){
       const {op,game,mode}=q.postDataJSON()
       if(['hello','daily.status','sync','look.set'].includes(op)||
          op==='round.start'&&game==='scale'&&mode==='endless'||op==='round.finish'&&ops.includes('round.start')){
         const resp=await r.fetch({maxRedirects:0,maxRetries:0})
         const data=await resp.json()
         if(!resp.ok()||!data.ok||op==='hello'&&!data.user)failed.push(op)
         ops.push(op)
         return r.fulfill({response:resp})
       }
     }
   }
   failed.push('unapproved request')
   return r.abort()
 })
 const p=await ctx.newPage(),cdp=await ctx.newCDPSession(p)
 p.on('pageerror',e=>failed.push(e.name))
 p.setDefaultTimeout(8000)
 const id=k=>p.getByTestId(k)
 const button=k=>p.getByRole('button',{name:translate(locale,k),exact:true})
 const press=async k=>{await (typeof k==='string'?id(k):k).tap()}
 const state=(k,a,v)=>p.waitForFunction(([k,a,v])=>document.querySelector('[data-testid="'+k+'"]')?.getAttribute('aria-'+a)===v,[k,a,String(v)])
 const selected=(k)=>state(k,'pressed',true)
 const checked=(k,v)=>state('toggle-'+k,'checked',v)
 const rounds=n=>p.waitForFunction(n=>JSON.parse(localStorage.getItem('witlands.journey.2'))?.save.rounds===n,n)
 const open=()=>p.locator('[data-testid=drop]:not([aria-disabled=true])').waitFor()
 const map=async()=>{
   await id('plotNext').waitFor()
   await selected('tab-Map')
   await p.locator('[data-testid=attack]:not([aria-disabled=true])').waitFor()
 }
 const snap=async(name,ready,delay=370)=>{
   if(ready)await id(ready).waitFor()
   await p.evaluate(()=>document.fonts.ready.then(()=>true))
   await p.waitForTimeout(delay)
   const file=locale+'-'+name
   const entry=await capture(p,cdp,file)
   screens.push({name,...entry})
   const low=entry.text.filter(t=>t.measurements.none?.p10.ratio<3.5&&!t.vertical)
   console.log(file,low.map(t=>t.label.slice(0,22)+' '+t.measurements.none.p10.ratio).join(', '))
   await writeFile(dir+'/'+file+'.json',JSON.stringify(entry))
 }
 try{
   await p.goto(base+'?locale='+locale+(sr?'&large=1':''),{waitUntil:'domcontentloaded'})
   await open()
   await snap('intro','size-plus')
   await press('size-plus')
   await press('drop')
   await map()
   await rounds(1)
   assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('witlands.journey.2')).save.locale),locale)
   await snap('map','resource-gold',1370)
   await press('resource-gold')
   await snap('guide','resource-close')
   await press('resource-close')
   await id('resource-guide').waitFor({state:'detached'})
   await press(button('Settings'))
   await checked('sound',true)
   await press('toggle-sound')
   await checked('sound',false)
   await snap('settings','back-map')
   await press('toggle-sound')
   await checked('sound',true)
   await press('toggle-calm')
   await checked('calm',true)
   await state('toggle-alerts','disabled',true)
   if(sr&&await id('toggle-large').getAttribute('aria-checked')!=='true')await press('toggle-large')
   await checked('large',sr)
   await id('toggle-alerts').evaluate(e=>e.scrollIntoView({block:'center'}))
   await snap('calm','toggle-alerts')
   await press('toggle-calm')
   await checked('calm',false)
   await press('back-map')
   await map()
   await press('tab-Play')
   await selected('mode-endless')
   await snap('play','launch')
   await press('mode-daily')
   await selected('mode-daily')
   await snap('daily','launch')
   await press('mode-endless')
   await selected('mode-endless')
   await press('launch')
   await open()
   await press('drop')
   await rounds(2)
   await snap('results','result-return',1250)
   await press('retry')
   await open()
   await press('drop')
   await rounds(3)
   await press('result-return')
   await map()
   await press('tab-Crew')
   await selected('board-91')
   await snap('crew','join')
   await press('board-169')
   await selected('board-169')
   await snap('crew-large','join')
   await press('board-91')
   await selected('board-91')
   await id('campaign').evaluate(e=>e.scrollIntoView({block:'center'}))
   await snap('crew-more','capital')
   await press('capital')
   await id('building-market').waitFor()
   await press('building-market')
   await selected('building-market')
   const cost=p.locator('[aria-disabled=true][role=button]').filter({has:id('button-face')})
   await cost.scrollIntoViewIfNeeded()
   assert.equal(await cost.getAttribute('aria-disabled'),'true')
   await snap('capital','building-market')
   await press('tab-Hero')
   await selected('tab-Hero')
   await snap('hero','chest')
   await press('chest')
   await button('Open chest').waitFor()
   await snap('chest')
   await press(button('Open chest'))
   await button('Wear it').waitFor()
   await snap('prize','chest-try',520)
   await press(button('Back'))
   await id('chest').waitFor()
   await press(button('Season rewards'))
   await selected('season-tab-track')
   await snap('rewards','pin-reward')
   await press('season-tab-mastery')
   await selected('season-tab-mastery')
   await snap('mastery','mastery-play')
   await press(button('Back'))
   // Guest-facing entry only. No offer, price, store sign-in or purchase actions.
   await press('hero-shop')
   await id('storefront').waitFor()
   await snap('shop','shop-back')
   await press('shop-back')
   await selected('tab-Hero')
   await press('tab-Map')
   await map()
   const visited=new Set([await id('realm-title').innerText()])
   for(let i=1;i<6;i++){
     const last=await id('realm-title').innerText()
     await press('next-realm')
     await p.waitForFunction(last=>document.querySelector('[data-testid=realm-title]')?.innerText!==last,last)
     await map()
     visited.add(await id('realm-title').innerText())
     await snap('realm-'+i,'resource-gold')
   }
   const s=await p.evaluate(()=>{
     const {rounds,opened,locale,settings}=JSON.parse(localStorage.getItem('witlands.journey.2')).save
     return {rounds,opened,locale,calm:settings.calm,sound:settings.sound,large:settings.large}
   })
   assert.deepEqual(s,{rounds:3,opened:1,locale,calm:false,sound:true,large:sr})
   assert.equal(visited.size,6)
   assert.ok(ops.includes('hello'))
   for(const op of ['round.start','round.finish'])assert.equal(ops.filter(s=>s===op).length,2)
   assert.deepEqual(failed,[])
   results.push({width,height,colorScheme,locale,large:sr,ops,s,screens})
 }catch(e){
   console.error(locale,'after',screens.at(-1)?.name,ops,failed)
   await p.screenshot({path:dir+'/'+locale+'-error.png'})
   throw e
 }finally{await ctx.close()}
}


// Intersect each line with its actual scrolling ancestors. A half-visible
// item at a scroll edge is recorded separately from width truncation.
function geometry(){
 const elements=[...document.querySelectorAll('body *')]
 const rect=r=>[r.left,r.top,r.right,r.bottom].map(v=>Math.round(v))
 const box=e=>rect(e.getBoundingClientRect())
 const controls={},text=[],modal=document.querySelector('[data-testid=resource-guide]')
 for(const e of elements){
   if(modal&&!modal.contains(e))continue
   const id=e.dataset.testid
   if(id&&/^(tab-|mode-|board-|season-tab-|toggle-|pick-|nav-beacon|navigation|pin-reward|mastery-play)/.test(id)){
     const on=e.getAttribute('aria-pressed')??e.getAttribute('aria-checked')
     const track=id.startsWith('toggle-')&&[...e.querySelectorAll('div')].find(t=>t.offsetWidth===56&&t.offsetHeight===32)
     controls[id]={box:box(e),on:on==='true',disabled:e.getAttribute('aria-disabled')==='true',track:track?box(track):undefined}
   }
   const nodes=[...e.childNodes].filter(n=>n.nodeType===3&&n.textContent.trim())
   if(!nodes.length||!e.offsetWidth||!e.offsetHeight)continue
   const css=getComputedStyle(e),b=box(e),clip=[0,0,innerWidth,innerHeight]
   let opacity=1
   for(let a=e;a;a=a.parentElement){
     const style=getComputedStyle(a),r=box(a)
     opacity*=Number(style.opacity)
     for(const [axis,o] of [style.overflowX,style.overflowY].entries())if(o!=='visible'){
       clip[axis]=Math.max(clip[axis],r[axis])
       clip[axis+2]=Math.min(clip[axis+2],r[axis+2])
     }
   }
   if(opacity<.1||css.visibility!=='visible')continue
   const lines=nodes.flatMap(n=>{
     const r=new Range()
     r.selectNodeContents(n)
     return [...r.getClientRects()].map(rect)
   })
   const visible=lines.map(([l,t,r,b])=>[Math.max(l,clip[0]),Math.max(t,clip[1]),Math.min(r,clip[2]),Math.min(b,clip[3])])
     .filter(([l,t,r,b])=>l<r&&t<b)
   if(!visible.length)continue
   const button=e.closest('[role=button],[role=switch]')
   text.push({id:id||button?.dataset.testid||e.closest('[data-testid]')?.dataset.testid||'',
     label:nodes.map(n=>n.textContent).join('').trim(),size:parseFloat(css.fontSize),box:b,lines:visible,
     disabled:button?.getAttribute('aria-disabled')==='true',primary:!!button?.querySelector('[data-testid=button-face]'),
     horizontal:Math.max(0,e.scrollWidth-e.clientWidth,...lines.map(([l,,r])=>Math.max(clip[0]-l,r-clip[2]))),
     vertical:Math.max(0,clip[1]-b[1],b[3]-clip[3])})
 }
 // Do not sample a clipped switch through the fixed title or footer.
 for(const [id,c] of Object.entries(controls))if(c.track&&!text.some(t=>t.id===id&&!t.vertical)){
   delete c.track
 }
 return {text,controls}
}

const linear=Array.from({length:256},(_,byte)=>{
 const c=byte/255
 return c<=.04045?c/12.92:((c+.055)/1.055)**2.4
})
const Y=([r,g,b])=>.2126*linear[r]+.7152*linear[g]+.0722*linear[b]
const ratio=(a,b)=>Math.round(100*(Math.max(Y(a),Y(b))+.05)/(Math.min(Y(a),Y(b))+.05))/100
const rgb=(buf,i)=>[buf[i],buf[i+1],buf[i+2]]
const pixel=(buf,width,[x,y])=>rgb(buf,4*(y*width+x))
const middle=([x,,right])=>Math.floor((x+right)/2)

// Find the centres of real glyphs independently of the text or sky colour.
// Two diagnostic captures differ only in glyph fill. Retain dark shadows.
function mask(white,black,lines){
 const weights=new Map()
 for(const [left,top,right,bottom] of lines){
   for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
     const i=4*(y*white.width+x),diff=rgb(white.data,i).map((a,c)=>a-black.data[i+c])
     const low=Math.min(...diff)
     if(low>=100&&Math.max(...diff)-low<=5)weights.set(i,low)
   }
 }
 const cutoff=Math.max(...weights.values())*.93
 return [...weights].filter(([,a])=>a>=cutoff).map(([i])=>i)
}
function contrast(image,under,indices){
 if(indices.length<5)return null
 const ranked=indices.map(i=>{
   const fg=rgb(image.data,i),bg=rgb(under.data,i)
   return {ratio:ratio(fg,bg),fg,bg,x:i/4%image.width,y:Math.floor(i/4/image.width)}
 }).sort((a,b)=>a.ratio-b.ratio)
 return {p10:ranked[Math.floor(indices.length/10)],median:ranked[Math.floor(indices.length/2)].ratio}
}


function signals({data,width,height},controls){
 const out={}
 function pair(name,a,b){
   if([a,b].some(([x,y])=>x<0||x>=width||y<0||y>=height))return
   const fill=pixel(data,width,a),other=pixel(data,width,b)
   out[name]={a,b,fill,other,ratio:ratio(fill,other)}
 }
 for(const prefix of ['tab-','mode-','board-','season-tab-','pick-']){
   const group=Object.entries(controls).filter(([id])=>id.startsWith(prefix)&&!id.startsWith('tab-icon-'))
   const a=group.find(([,c])=>c.on)?.[1].box
   const b=group.find(([,c])=>!c.on&&middle(c.box)>0&&middle(c.box)<width)?.[1].box
   if(!a||!b)continue
   const row=(name,y)=>pair(name,[middle(a),y],[middle(b),y])
   if(prefix==='tab-')row('beacon',controls.navigation.box[1]+1)
   if(prefix==='pick-')row('game-line',a[3]-2)
   if(prefix==='mode-'){
     row('mode-fill',a[1]+8)
     row('mode-edge',a[1]+3)
     row('mode-base',a[3]-5)
     pair('mode-mark-vs-fill',[middle(a),a[3]-5],[middle(a),a[1]+8])
   }
   if(prefix==='board-'){
     row('board-fill',a[1]+7)
     row('board-edge',a[1])
   }
   if(prefix==='season-tab-'){
     row('season-fill',a[1]+7)
     const action=(controls['pin-reward']??controls['mastery-play'])?.box
     if(action)pair('season-vs-primary',[middle(a),a[1]+7],[middle(action),action[1]+7])
   }
 }
 for(const [id,{track,on}] of Object.entries(controls))if(track){
   const [x,t,,b]=track,y=Math.floor((t+b)/2)
   const rail=[x+(on?25:31),y]
   pair(id+'-knob',[x+(on?40:16),y],rail)
   pair(id+'-rail',rail,[x-6,y])
 }
 const off=out['toggle-reduced-rail'],disabled=out['toggle-alerts-rail']
 if(off&&disabled&&controls['toggle-alerts'].disabled&&!controls['toggle-reduced'].on){
   pair('disabled-vs-off',disabled.a,off.a)
   pair('disabled-vs-off-knob',out['toggle-alerts-knob'].a,out['toggle-reduced-knob'].a)
 }
 return out
}
const types=['none','protanopia','deuteranopia','tritanopia','achromatopsia']
async function capture(p,cdp,file){
 const {text,controls}=await p.evaluate(geometry)
 const picture=async(color,path)=>{
   const style=color?'*{-webkit-text-fill-color:'+color+' !important}':undefined
   const img=PNG.sync.read(await p.screenshot({style,path}))
   assert.equal(img.width,p.viewportSize().width)
   assert.equal(img.height,p.viewportSize().height)
   return img
 }
 const white=await picture('white'),black=await picture('black')
 const masks=text.map(t=>mask(white,black,t.lines))
 const markers={}
 text.forEach((t,i)=>{t.n=masks[i].length;t.measurements={}})
 try{
   let original
   for(const type of types){
     if(type!=='none')await cdp.send('Emulation.setEmulatedVisionDeficiency',{type})
     const path=dir+'/'+file+(type==='none'?'':'-'+type)+'.png'
     const img=await picture(null,path)
     const under=await picture('transparent',type==='none'&&/-(chest|prize|intro|rewards)$/.test(file)?dir+'/'+file+'-back.png':undefined)
     if(type==='none')original=img.data
     else{
       let changed=0
       for(let i=0;i<img.data.length;i+=64){
         const [r,g,b]=rgb(img.data,i)
         if(type==='achromatopsia')assert(Math.max(r,g,b)-Math.min(r,g,b)<=2,'gray capture')
         if(Math.abs(r-original[i])+Math.abs(g-original[i+1])+Math.abs(b-original[i+2])>15)changed++
       }
       assert(changed>500,'missing '+type+' simulation')
     }
     text.forEach((t,i)=>{t.measurements[type]=contrast(img,under,masks[i])})
     markers[type]=signals(img,controls)
   }
 }finally{await cdp.send('Emulation.setEmulatedVisionDeficiency',{type:'none'})}
 const measured=text.filter(t=>t.measurements.none&&!t.vertical)
 const view=file.slice(3)
 if(view==='map'||view.startsWith('realm-')){
   assert.equal(measured.filter(t=>/^resource-name-/.test(t.id)).length,3,file+' resource labels')
   assert.equal(measured.filter(t=>/^map-(banner|scout|gold)$/.test(t.id)).length,3,file+' resource values')
   assert(measured.some(t=>t.id==='realm-title'))
 }
 if(view==='intro')assert(measured.some(t=>t.id==='drop'&&t.primary&&!t.disabled))
 if(view==='capital')assert(measured.some(t=>t.primary&&t.disabled),'missing disabled price')
 if(view==='crew-more')assert(measured.some(t=>t.id==='campaign'),'campaign row inaccessible')
 if(view==='chest'||view==='prize')assert(measured.length>=5&&measured.some(t=>t.primary))
 if(view==='results')assert(measured.some(t=>t.id==='result-score'))
 if(view==='play'||view==='daily')assert.equal(measured.filter(t=>/^mode-(endless|daily|duel|war)$/.test(t.id)).length,4)
 for(const m of Object.values(markers)){
   if(view==='play'||view==='daily')assert(m.beacon&&m['mode-edge']&&m['game-line'])
   if(view==='calm')assert(m['disabled-vs-off'])
   if(view==='rewards'||view==='mastery')assert(m['season-vs-primary'])
 }
 assert.ok(measured.length,'No measurable labels in '+file)
 return {markers,controls,text}
}

const browser=await chromium.launch({channel:'chromium'})
try{
 await run(browser,320,568,'sr')
 await run(browser,390,844,'en')
}finally{await browser.close()}
await writeFile(dir+'/review.json',JSON.stringify(results,null,2))

const rows=['view\tid\ttext\tsize\tclippedX\tclippedY\tpixels\t'+types.join('\t')+'\tx\ty']
for(const group of results){
 assert.equal(group.screens.length,23)
 for(const {name,text} of group.screens)for(const t of text){
   const m=t.measurements
   rows.push([group.locale+'-'+name,t.id,t.label.replace(/\s+/g,' '),t.size,t.horizontal,t.vertical,t.n,...types.map(k=>m[k]?.p10.ratio),m.none?.p10.x,m.none?.p10.y].join('\t'))
 }
}
await writeFile(dir+'/text.tsv',rows.join('\n')+'\n')
console.log('Captured',results.length,'guest journeys,',results.flatMap(p=>p.screens).length,'views,',rows.length-1,'visible text runs')

// A local comparison sheet. Each number links to its unchanged capture.
const escape=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const cell=(v,file)=>'<td><a href="'+file+'">'+(v==null?'—':v.toFixed(2))+'</a></td>'
const sheet=['<!doctype html><meta charset="utf-8"><title>Witlands '+port+' · Contrast</title>',
 '<style>body{margin:2em auto;padding:0 1em;max-width:1140px;background:#101e39;color:#fff9eb;font:16px system-ui}a{color:#88e5d7}img{max-width:100%;vertical-align:top}summary{cursor:pointer}table{font-variant-numeric:tabular-nums;border-collapse:collapse}td,th{padding:5px;border-bottom:1px solid #345}th{text-align:left}.grid{display:flex;gap:10px;flex-wrap:wrap}section{margin:2em 0}</style>',
 '<h1>Witlands · '+port+'</h1><p>Choose a screen, then a ratio to open the capture. Text uses the lower tenth percentile of glyph cores. Controls use local pixel pairs. Dashes indicate insufficient samples.</p>']
const links=[],sections=[]
for(const {locale,screens} of results)for(const {name,text,markers} of screens){
 const key=locale+'-'+name
 const files=types.map(t=>key+(t==='none'?'':'-'+t)+'.png')
 links.push('<a href="#'+key+'">'+key+'</a>')
 const row=(name,values)=>'<tr><th>'+escape(name)+'</th>'+values.map((v,i)=>cell(v,files[i])).join('')+'</tr>'
 sections.push('<section id="'+key+'"><h2>'+key+' · <a href="#">Top</a></h2><div class="grid">',
   '<div><a href="'+files[0]+'"><img loading="lazy" src="'+files[0]+'" alt="Original"></a></div>',
   '<div><table><tr><th>Text and cues</th><th>Original</th><th>Protan</th><th>Deutan</th><th>Tritan</th><th>Gray</th></tr>',
   ...text.filter(t=>!t.vertical).map(t=>row(t.label,types.map(k=>t.measurements[k]?.p10.ratio))),
   ...Object.keys(markers.none).map(m=>row(m,types.map(k=>markers[k][m].ratio))),
   '</table></div></div></section>')
}
await writeFile(dir+'/index.html',[...sheet,'<nav>'+links.join(' · ')+'</nav>',...sections].join('\n'))
