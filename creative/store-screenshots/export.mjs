import {verifiedSet} from './capture.mjs'
// Export review layouts from actual, complete local frames. All work stays offline.
import {createHash} from 'node:crypto'
import {readFile, mkdir, writeFile, mkdtemp} from 'node:fs/promises'
import {resolve, join} from 'node:path'
import {pathToFileURL,fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {describe,render,sizes,pages,locales} from './layout.mjs'
import {inspect} from '../../tools/store-scenes.mjs'

const dest=resolve(process.argv[2]||'.')
const pilot=process.argv.includes('--pilot')
const extraRoot=process.argv.find(k=>k.startsWith('--captures='))?.slice(11)
const journeyRoot=process.argv.find(k=>k.startsWith('--journey='))?.slice(10)
if(!pilot)assert(journeyRoot&&extraRoot,'Pass fresh --journey= and --captures= directories')
const dir=resolve(fileURLToPath(new URL('../../',import.meta.url)))
const tablet=resolve(journeyRoot??join(dir,'../../outputs/Witlands-layout-90ac1fe'),'ipad-13')
const runLocales=pilot?['en']:locales
const selection=pilot?[1,'world','character',9]:pages
const source=(size,locale,page)=>describe({size,locale,page,extraRoot,journeyRoot})
const tasks=runLocales.flatMap(locale=>Object.keys(sizes).flatMap(size=>
  selection.map(page=>source(size,locale,page))))
const sha=buf=>createHash('sha256').update(buf).digest('hex')
const write=async(file,data)=>{
  await mkdir(resolve(dest,file,'..'),{recursive:true})
  await writeFile(join(dest,file),data,{flag:'wx'})
}
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const verified=new Map()
if(journeyRoot){
 const archive=JSON.parse(await readFile(join(journeyRoot,'manifest.json'),'utf8'))
 for(const group of archive.rows)for(const f of group.files)verified.set(resolve(journeyRoot,f.file),f.sha256)
}
if(extraRoot){
 for(const locale of runLocales)for(const size of Object.keys(sizes)){
   const row=await verifiedSet(extraRoot,size,locale)
   assert(row,'Missing capture set '+size+'/'+locale)
   for(const f of Object.values(row.files))verified.set(resolve(extraRoot,f.file),f.sha256)
 }
}
const used=new Map()
const inventory=[]
const addFrame=async (row,file,image)=>{
  const {locale,size,width,height}=row
  const data=await readFile(file)
  const clean=inspect(data,{width,height,dpr:1})
  if(!pilot||journeyRoot&&extraRoot)assert.equal(verified.get(resolve(file)),clean.sha256,'Check capture provenance '+file)
  const group=size+'/'+locale
  if(!used.has(group))used.set(group,new Set())
  assert(!used.get(group).has(clean.sha256),'Unexpected duplicate source '+image)
  used.get(group).add(clean.sha256)
  await write('frames/'+group+'/'+image,data)
  return clean
}

await mkdir(dest,{recursive:false})
const review=[]
const scratch=await mkdtemp(join(dir,'.cache','store-layout-'))
const browser=await chromium.launch()
try{
 for(const locale of runLocales){
  for(const size of Object.keys(sizes)){
   const group=size+'/'+locale
   const viewport=sizes[size]
   const context=await browser.newContext({viewport,deviceScaleFactor:1,serviceWorkers:'block'})
   const errors=[]
   await context.route('**/*',route=>{
    const req=route.request(),url=new URL(req.url())
    if(req.method()==='GET'&&['file:','data:'].includes(url.protocol)&&!url.host)
      return route.continue()
    errors.push('non-local request')
    return route.abort()
   })
   const web=await context.newPage()
   web.on('pageerror',e=>errors.push(e.message))
   web.on('requestfailed',r=>errors.push(r.failure()?.errorText))
   const cards=[]
   for(const row of tasks.filter(x=>x.size===size&&x.locale===locale)){
    const {page,key,width,height,lines}=row
    const id=String(page).padStart(2,'0')+'-'+key
    const html=join(scratch,locale+'-'+size+'-'+id+'.html')
    // Work pages reference the selected source in place. The public review
    // uses only relative links to packaged, immutable PNGs.
    await writeFile(html,render({page,locale,size,extraRoot,journeyRoot}),{flag:'wx'})
    await web.goto(pathToFileURL(html).href)
    const metrics=await web.evaluate(async ()=>{
     const {screen,heading,fontSize}=await window.ready
     const texts=Array.from(document.querySelectorAll('h1 span')).map(s=>s.textContent)
     const visible=Array.from({length:9},(_,i)=>{
       const x=screen.left+1+(screen.width-2)*(i%3)/2
       const y=screen.top+1+(screen.height-2)*Math.floor(i/3)/2
       return document.elementFromPoint(x,y)?.id==='screen'
     })
     return {screen,heading,fontSize,texts,visible,source:document.querySelector('#screen').src,
       lang:document.documentElement.lang,width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight}
    })
    assert.equal(metrics.lang,locale)
    assert.equal(metrics.source,row.src)
    assert.deepEqual(metrics.texts,lines)
    assert.deepEqual([metrics.width,metrics.height],[width,height])
    assert(metrics.visible.every(Boolean),id)
    const {heading,screen,fontSize}=metrics
    for(const b of [screen,heading])assert(b.x>=0&&b.y>=0&&b.right<=width&&b.bottom<=height,id)
    assert(heading.bottom<screen.top||heading.top>screen.bottom,id)
    assert(heading.height/height<=.20,'Title height '+id)
    assert(fontSize>=width*.055,'Small type '+id)
    assert(screen.width>=width*.73&&screen.height>=height*.73,id)
    assert(Math.abs(screen.width/width-screen.height/height)<.001,id)
    const png=await web.screenshot({fullPage:true,animations:'disabled',type:'png'})
    const final=inspect(png,{width,height,dpr:1})
    const input=await addFrame(row,fileURLToPath(row.src),row.source.split('/').at(-1))
    const path=group+'/'+id+'.png'
    await write(path,png)
    assert.equal(sha(await readFile(join(dest,path))),final.sha256)
    assert.deepEqual(errors,[],path)
    inventory.push({page,key,locale,size,lines,path,frame:row.source.split('/').at(-1),input,
     screen,heading,fontSize,...final})
    cards.push('<a href="'+path+'"><img src="'+path+'" width="'+width+'" height="'+height+
     '" alt="'+esc(lines.join(' '))+'"></a>')
   }
   review.push('<h2>'+locale.toUpperCase()+' · '+viewport.width+' × '+viewport.height+'</h2><section>'+cards.join('')+'</section>')
   console.log(group,cards.length,'compositions')
   await context.close()
  }
  if(!pilot){
   const cards=[]
   for(const name of ['01-pip','02-survey','03-crossing','04-island','05-meridian']){
    const image=name+'.png'
    const path='frames/tablet/'+locale+'/'+image
    const info=await addFrame({locale,size:'tablet',width:2064,height:2752},join(tablet,locale,image),image)
    inventory.push({locale,size:'tablet',path,...info})
    cards.push('<a href="'+path+'"><img src="'+path+'" width="2064" height="2752" alt="'+name+'"></a>')
   }
   review.push('<h2>'+locale.toUpperCase()+' · Tablet · 2064 × 2752</h2><section>'+cards.join('')+'</section>')
  }
 }
 assert.equal(inventory.length,pilot?8:116)
 const home=`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Witlands · Store review</title><style>
body{background:#071b2d;color:#fff8ea;font:16px system-ui;margin:3vw}
h1{letter-spacing:-.04em;font-size:clamp(34px,4vw,68px);margin:0}
h2{margin-top:50px;color:#79f8e5}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(225px,100%),1fr));gap:16px}
img{width:100%;height:auto;display:block}a{color:#ffd882}a:focus-visible{outline:4px solid gold}
p{max-width:48em;line-height:1.6}</style>
<h1>Witlands</h1><p>Store layout review · Private browser captures. Select a frame to see it at full size.
The last two phone frames are alternate openings. The tablet series uses original captures.</p>`
 await write('index.html',home+review.join('')+'</html>')
 await write('frames.json',JSON.stringify(inventory,null,2)+'\n')
 console.log(inventory.length,'entries,',inventory.reduce((n,i)=>n+i.bytes,0),'bytes of finished frames')
}finally{await browser.close()}
