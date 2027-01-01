// Offline screening room. Read sibling deliveries only. Embed the sound captions
// so browsers can show them from local files without a loopback server.
import {resolve,join} from 'node:path'
import {readFile,writeFile,stat,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

const root=resolve(process.argv[2]??'../../outputs/brand')
const out=process.argv[3]||'review-01'
assert(/^review-\d+$/.test(out))
const main='your-mind-builds-worlds-01',stories='short-stories-01',feed='short-feeds-01'
const work=join(root,out)
const source=async p=>{
 assert(/^[a-z0-9./_-]+$/i.test(p)&&!p.includes('..'))
 const file=join(root,p)
 const info=await stat(file)
 assert(info.isFile()&&info.size>0,'Invalid delivery '+p)
 return file
}
async function record(p){
 const file=await source(p)
 const sha=createHash('sha256')
 for await(const part of createReadStream(file))sha.update(part)
 return {file:p,bytes:(await stat(file)).size,sha256:sha.digest('hex')}
}
const storiesById=[
 ['B01','Your Mind Builds Worlds','Pip spots a gap in the bridge. A small measurement sets a whole town in motion.',405],
 ['B02','A landing in Hanoi','The airship clock becomes a globe. Follow the canopy all the way to the 263 km result.',144],
 ['B03','One unbroken line','Study the numbered board, then follow the route through all 25 tiles.',116],
 ['B04','The last span','Compare the open canal with the brass rail, then see Pip make the crossing.',62],
 ['B05','How tall is Pip?','Use the football to estimate Pip’s height. The grove blooms after the answer.',54],
 ['B06','Lantern Fair','A crew reviews a 50 gold contribution. Watch the koi come to life above Petalreach.',132],
]
const films=[],tracks={},links=[
 ['Six games to try','playable-03/gallery/index.html','Instant offline play'],
 ['Store gallery','store-03/index.html','116 images · four languages'],
 ['Campaign paintings','key-art-01/index.html','Eight original illustrations'],
 ['Icon studies','icon-studies-01/index.html','Three directions and mask tests'],
]
const downloads=[
 ['All six playables','playable-03/Witlands-playables.zip'],
 ['Feature graphic','key-art-01/feature.png'],
 ['Brand film · edit sources',main+'/B01-edit.zip'],
 ['Five shorts · additional sources',stories+'/B02-B06-edit.zip'],
 ['Landscape · lossless',main+'/masters/B01-60-W.mov'],
 ['Portrait · lossless',main+'/masters/B01-60-V.mov']
]
for(const [,target] of [...links,...downloads])await source(target)
for(const [id,title,description,frame] of storiesById){
 for(const seconds of (id==='B01'?[60,45,30,15,6]:[15])){
  const cut=id+'-'+seconds,base=id==='B01'?main:stories
  tracks[cut]={}
  for(const lang of ['en','bs','hr','sr']){
   const path=base+'/captions/'+cut+'.'+lang+'.vtt'
   const vtt=await readFile(await source(path),'utf8')
   assert(vtt.includes('WEBVTT')&&vtt.includes(' --> ')&&!vtt.includes('<'))
   tracks[cut][lang]=vtt
  }
  for(const gate of ['W','V','S','F']){
   const folder=id!=='B01'&&['S','F'].includes(gate)?feed:base
   const file=folder+'/'+cut+'-'+gate+'.mp4'
   const meta=await record(file)
   const sound=base+'/sound/'+(id==='B01'?seconds:id)+'/'
   for(const p of ['master.wav','cue-sheet.csv','game.wav','character.wav','foley.wav','music.wav','location.wav','effects.wav'])await source(sound+p)
   films.push({id,cut,seconds,gate,...meta,sound})
  }
 }
}
assert.equal(films.length,40)
const css=await readFile(new URL('./screen.css',import.meta.url),'utf8')
const script=await readFile(new URL('./screen.js',import.meta.url),'utf8')
await mkdir(work)
const put=(name,content)=>writeFile(join(work,name),content,{flag:'wx'})
for(const movie of films){
 const {id,seconds,gate,cut}=movie
 const frame=id==='B01'&&seconds!==60?Math.floor(seconds*6):storiesById.find(s=>s[0]===id)[3]
 const jpg=execFileSync('ffmpeg',['-nostdin','-v','error','-threads','1','-ss',String(frame/24),'-i',join(root,movie.file),'-frames:v','1','-vf','scale=800:800:force_original_aspect_ratio=decrease:force_divisible_by=2:flags=lanczos','-q:v','2','-f','mjpeg','pipe:1'])
 await put(cut+'-'+gate+'.jpg',jpg)
}
await put('films.json',JSON.stringify(films,null,2)+'\n')
const cards=storiesById.map(([id,title])=>`<button class="story" data-id="${id}" type="button"><img src="${id}-${id==='B01'?60:15}-W.jpg" width="320" height="180" alt=""><span>${title}</span><small>${id} &nbsp;·&nbsp; ${id==='B01'?'5 edits':'15 s'}</small></button>`).join('')
const shelves=links.map(([title,file,label])=>`<a class="shelf" href="../${file}"><span>${title}</span><small>${label}</small></a>`).join('')
const refs=downloads.map(([title,file])=>`<a href="../${file}" download>${title}</a>`).join('')
const json=value=>JSON.stringify(value).replaceAll('<','\\u003c')
await put('index.html',`<!doctype html>
<html lang="en"><head><title>Witlands · Screening room</title><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<style>${css}</style></head><body>
<header><a href="#cinema" class="brand">Witlands</a><nav aria-label="Collections"><a href="#cinema">Films</a><a href="#library">Gallery</a><a href="#sources">Sources</a></nav></header>
<main>
<div class="stage" id="cinema">
 <div class="screen"><video preload="none" controls playsinline aria-label="Campaign film"></video></div>
 <div class="panel">
 <div class="kicker" id="shot">Private screening</div>
 <h1 id="name"></h1><p id="copy"></p>
 <div class="controls">
 <label for="length">Edit</label><select id="length"></select>
 <label for="format">Picture</label><select id="format"><option value="W">Landscape · 16∶9</option><option value="V">Portrait · 9∶16</option><option value="S">Square · 1∶1</option><option value="F">Feed · 4∶5</option></select>
 <label for="lang">Captions</label><select id="lang"><option value="">Off</option><option value="en">English</option><option value="bs">Bosanski</option><option value="hr">Hrvatski</option><option value="sr">Српски</option></select>
 </div>
 <p id="detail" role="status"></p>
 <div class="links"><a id="save" download>Save MP4</a><a id="captions" download>Sound captions</a></div>
 </div>
</div>
<section aria-labelledby="films"><h2 id="films">Choose a film</h2><div class="rail">${cards}</div></section>
<section id="library"><h2>Explore Witlands</h2><div class="library">${shelves}</div></section>
<section id="sources"><h2>Production sources</h2><p>Sound for the selected edit</p><div class="links" id="stems"></div>
<p>Editing archives and artwork</p><div class="links">${refs}<a href="films.json">File checksums</a></div>
<p class="note">Private review · English picture with localized sound captions. The game captures come from browser play. The paintings and icon studies are concept art. Keep both editing archives together to rebuild the five shorts.</p></section>
</main>
<script>const films=${json(films)},stories=${json(storiesById)},tracks=${json(tracks)};\n${script}</script></body></html>`)
console.log('40 verified films, 40 caption files and 40 previews in '+out)
