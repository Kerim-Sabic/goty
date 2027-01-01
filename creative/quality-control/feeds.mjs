// Match every local playback and title check to the delivered feed films.
import {readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const [folder,logs,ocr]=process.argv.slice(2)
assert(folder&&logs&&ocr,'Pass delivery, playback log root and OCR folder')
const json=async(...path)=>JSON.parse((await readFile(join(...path),'utf8')).replace(/^\uFEFF/,''))
const titles=await json(ocr,'ocr.json')
assert.equal(titles.length,10)
const summary=[]
for(const i of [2,3,4,5,6])for(const gate of ['S','F']){
 const name='B0'+i+'-15-'+gate
 const file=name+'.mp4'
 const digest=createHash('sha256').update(await readFile(join(folder,file))).digest('hex')
 const source=await json(folder,'checks',name+'.json')
 assert.equal(source.sha256,digest)
 assert.equal(source.file,file)
 assert.deepEqual(source.size,[1080,gate==='S'?1080:1350])
 assert.equal(source.stereo_hz,48000)
 assert.equal(source.frames,360)
 assert.equal(source.fps,24)
 const title=titles.find(t=>t.file===file)
 assert(title?.letters_match&&title.frame===340)
 const playback=[]
 for(const rate of [1,.5,.25]){
   const play=await json(logs,'social-clock-'+gate,file+'-'+rate+'.json')
   assert(play.file===file&&play.sha256===digest&&play.rate===rate&&play.duration===15)
   assert.deepEqual([play.width,play.height],rate===1?source.size:source.size.map(n=>n/3))
   assert(play.ok&&play.callbacks===360&&play.total===360&&!play.dropped)
   assert(play.stalls.every(t=>t===0))
   assert.deepEqual([...new Set(play.frames.map(f=>Math.round(f[0]*24)))],Array.from({length:360},(_,f)=>f))
   playback.push({rate,viewport:[play.width,play.height],frames:play.total,callbacks:play.callbacks,dropped:play.dropped,stallsAfterStart:0})
 }
 summary.push({file,sha256:digest,source:source.audio,title,playback})
}
await writeFile(join(folder,'checks','playback.json'),JSON.stringify({method:'Isolated desktop Chromium, muted. Audio checked separately at encode.',films:summary},null,2)+'\n',{flag:'wx'})
console.log(summary.length,'films and',summary.length*3,'complete screenings')
