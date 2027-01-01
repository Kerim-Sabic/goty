// Verify eight independent originals and render the feature layout at target size.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {inspect} from '../../tools/store-scenes.mjs'

const dir=process.argv[2]
assert(dir)
const out=(file,data)=>writeFile(join(dir,file),data,{flag:'wx'})
const url=file=>pathToFileURL(join(dir,file)).href
const config=JSON.parse(await readFile(new URL('./key-art.json',import.meta.url)))
const items=[]
for(const {file,title} of config.assets){
 const buf=await readFile(join(dir,file))
 const width=buf.readUInt32BE(16),height=buf.readUInt32BE(20)
 assert.equal(buf.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
 assert(Math.max(width,height)>=1200 && Math.min(width,height)>=840)
 items.push({file,title,width,height,bytes:buf.length,sha256:createHash('sha256').update(buf).digest('hex')})
}
assert.equal(items.length,8)
assert.equal(new Set(items.map(a=>a.sha256)).size,8)
const gallery=[7,0,4,3,5,6,1,2].map(i=>{
 const {file,title,width,height}=items[i]
 return '<a href="'+file+'"><img src="'+file+'" width="'+width+'" height="'+height+'" alt="'+title+'">'+
  '<span>'+title+'</span><small>'+width+' × '+height+'</small></a>'
}).join('')
const policy='<meta http-equiv="Content-Security-Policy" content="default-src \'none\';img-src file:;style-src \'unsafe-inline\'">'
await out('index.html',`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">${policy}
<title>Witlands · Key art</title>
<style>
*{box-sizing:border-box}body{margin:auto;max-width:1520px;padding:4%;font:17px system-ui;color:#fff4de;background:#06172b}
h1{letter-spacing:-.055em;font-size:clamp(44px,7vw,86px);margin:0}
p{color:#ace0eb;margin:5px 0 32px}section{display:grid;grid-template-columns:repeat(6,1fr);gap:3vw 2vw}
a{color:inherit;text-decoration:none;grid-column:span 2;min-width:0}
a:first-child{grid-column:span 6}a:nth-child(n+2):nth-child(-n+5){grid-column:span 3}
img{width:100%;height:auto;display:block;margin-bottom:12px;border-radius:12px}small{display:block;color:#96b6cf}
span{font-weight:700}a:hover,a:focus-visible{color:#ffe194}footer{margin-top:34px;color:#f8d799}
@media(max-width:650px){section{display:block}a{display:block;margin-bottom:32px}}
</style><h1>Witlands</h1><p>Private campaign art · Select a picture for the full-size original</p>
<section>${gallery}</section><footer><a href="feature.png">Feature graphic · 1024 × 500</a></footer></html>`)
await out('feature.html','<!doctype html><html lang="en"><meta charset="utf-8">'+policy+
 '<title>Witlands</title><style>body{margin:0;background:#0c58a5}img{display:block;width:1024px;height:500px;object-fit:cover}</style>'+
 '<img src="08-hero.png" alt="Pip lights the path across the cedar bridge"></html>')
const browser=await chromium.launch()
try{
 const p=await browser.newPage({viewport:{width:1024,height:500},deviceScaleFactor:1})
 const errors=[],files=['index.html','feature.html',...items.map(i=>i.file)].map(url)
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',r=>{
   if(files.includes(r.request().url())&&r.request().method()==='GET')return r.continue()
   errors.push('Unexpected request')
   return r.abort()
 })
 const ready=async()=>p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())))
 await p.goto(url('feature.html'))
 await ready()
 const png=await p.screenshot()
 const feature=inspect(png,{width:1024,height:500,dpr:1})
 await out('feature.png',png)
 await p.goto(url('index.html'))
 assert.equal((await ready()).length,8)
 for(const width of [320,390,1024,1440]){
   await p.setViewportSize({width,height:812})
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
 }
 assert.deepEqual(errors,[])
 await out('inventory.json',JSON.stringify({items,feature},null,2)+'\n')
 console.log('Eight originals, four viewport widths, feature',feature)
}finally{await browser.close()}
