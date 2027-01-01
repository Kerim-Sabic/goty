// Local mask preview. Keep each original PNG intact.
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
const dir=process.argv[2]
assert(dir,'Pass a local folder containing the four original PNGs')
const config=JSON.parse(await readFile(new URL('icons.json',import.meta.url)))
const out=(name,body)=>writeFile(join(dir,name),body,{flag:'wx'})
const assets=[]
for(const {file} of config.assets){
  const data=await readFile(join(dir,file))
  assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
  const width=data.readUInt32BE(16),height=data.readUInt32BE(20)
  if(file!=='concepts.png')assert(width===height&&width>=1024)
  assets.push({file,width,height,bytes:data.length,sha256:createHash('sha256').update(data).digest('hex')})
}
assert.equal(new Set(assets.map(a=>a.sha256)).size,4)
const names=['Pip','Flying koi','Petalreach']
const samples=[128,60,48,32,24]
const rows=assets.slice(1).map(({file},i)=>'<div><b>'+names[i]+'</b>'+
  samples.map(n=>'<a href="'+file+'"><img src="'+file+'" width="'+n+'" height="'+n+'" alt="'+names[i]+' at '+n+' pixels"></a>').join('')+'</div>').join('')
const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src \'self\' file:; style-src \'unsafe-inline\'">'+
  '<title>Witlands · Icon studies</title><style>body{font:16px system-ui;margin:0;color:#102c43;background:#fcf2df}'+
  'section{padding:12px 20px 22px;width:max-content}div{display:grid;grid-template-columns:112px 144px 86px 72px 64px 50px;align-items:center;justify-items:center;min-height:142px}'+
  'b{justify-self:start}img{display:block;border-radius:23%}section+section{color:#f9f4e3;background:#0a2340}section+section img{border-radius:50%}'+
  'a{color:inherit}p{margin:16px}</style><section><p>WITLANDS &nbsp; / &nbsp; Rounded square · 128, 60, 48, 32, 24 px</p>'+rows+'</section>'+
  '<section><p>Circle · same scale</p>'+rows+'</section><p><a href="concepts.png">All twelve concepts</a></p></html>'
await out('index.html',html)
const browser=await chromium.launch()
try{
 const page=await browser.newPage({viewport:{width:568,height:1024},deviceScaleFactor:1})
 const urls=['index.html',...assets.map(a=>a.file)].map(f=>pathToFileURL(join(dir,f)).href)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.route('**/*',r=>{
   if(urls.includes(r.request().url())&&r.request().method()==='GET')return r.continue()
   errors.push('outside request')
   return r.abort()
 })
 await page.goto(urls[0])
 const sizes=await page.evaluate(()=>Promise.all([...document.images].map(async i=>{
   await i.decode()
   if(i.width!==i.height||i.naturalWidth<1024||i.getBoundingClientRect().right>innerWidth)throw Error('image')
   return i.getBoundingClientRect().width
 })))
 assert.deepEqual(sizes,Array(6).fill(samples).flat())
 assert.deepEqual(errors,[])
 await out('preview.png',await page.screenshot({fullPage:true}))
 await out('inventory.json',JSON.stringify({assets,sizes},null,2)+'\n')
 console.log(sizes.length,'mask previews, original bytes',assets.map(a=>a.bytes))
}finally{await browser.close()}
