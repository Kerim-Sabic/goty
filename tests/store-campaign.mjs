// Audit a full private delivery and screen the actual files in groups small
// enough for a laptop. No external URLs or machine-local references in the gallery.
import assert from 'node:assert/strict'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {locales,sizes,pages} from '../creative/store-screenshots/layout.mjs'
import {inspect} from '../tools/store-scenes.mjs'

const [home,proof]=process.argv.slice(2)
assert(home&&proof)
const read=f=>readFile(join(home,f))
const gallery=(await read('index.html')).toString()
assert(!/file:|https?:|\b[a-z]:[\\/]/i.test(gallery))
const rows=JSON.parse(await read('frames.json'))
assert.equal(rows.length,116)
assert.equal(new Set(rows.map(r=>r.path)).size,116)
const paths=new Set(rows.map(r=>pathToFileURL(join(home,r.path)).href))
await mkdir(proof)
const browser=await chromium.launch()
let count=0
try{
 for(const locale of locales){
  for(const size of ['tall','compact','tablet']){
   const frames=rows.filter(r=>r.locale===locale&&r.size===size)
   const tablet=size==='tablet'
   const {width,height}=tablet?{width:2064,height:2752}:sizes[size]
   assert.equal(frames.length,tablet?5:12)
   if(!tablet)assert.deepEqual(frames.map(r=>r.page),pages)
   assert.equal(new Set(frames.map(r=>r.input?.sha256??r.sha256)).size,frames.length)
   const src=[]
   for(const row of frames){
    assert(gallery.includes('href="'+row.path+'"')&&gallery.includes('src="'+row.path+'"'))
    const {pixels,bytes,sha256}=inspect(await read(row.path),{width,height,dpr:1})
    assert.deepEqual({pixels,bytes,sha256},{pixels:row.pixels,bytes:row.bytes,sha256:row.sha256})
    if(!tablet){
     const original=await read('frames/'+size+'/'+locale+'/'+row.frame)
     assert.deepEqual(inspect(original,{width,height,dpr:1}),row.input)
     assert(row.heading.height<height/5 && row.screen.width>=width*.73)
     assert(row.lines.length===2 && row.lines.every(x=>x.trim().length>0))
     if(locale==='sr')assert(/[А-Яа-я]/.test(row.lines.join('')))
    }
    src.push(row.path)
   }
   const thumb=tablet?224:172
   const page=await browser.newPage({viewport:{width:(thumb+4)*(tablet?5:6),height:100}})
   const errors=[]
   const index=pathToFileURL(resolve(home,'index.html')).href
   await page.route('**/*',r=>{
     const url=r.request().url()
     if(url===index)return r.fulfill({contentType:'text/html',body:
       '<!doctype html><style>body{margin:0;display:grid;gap:4px;background:#05101d;grid-template-columns:repeat('+
       (tablet?5:6)+','+thumb+'px)}img{width:100%;display:block}</style>'+
       src.map(s=>'<img alt="" src="'+s+'">').join('')})
     if(paths.has(url))return r.continue()
     errors.push('network')
     return r.abort()
   })
   await page.goto(index)
   const all=await page.evaluate(async()=>Promise.all([...document.images].map(async i=>{
     await i.decode()
     return [i.naturalWidth,i.naturalHeight]
   })))
   assert.deepEqual(all,frames.map(()=>[width,height]))
   assert.deepEqual(errors,[])
   await writeFile(join(proof,size+'-'+locale+'.jpg'),await page.screenshot({fullPage:true,type:'jpeg',quality:93}),{flag:'wx'})
   await page.close()
   count+=all.length
  }
 }
 console.log(count,'checked frames and 12 contact sheets')
}finally{await browser.close()}
