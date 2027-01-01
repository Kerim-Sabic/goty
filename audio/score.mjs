// Render the six original cue masters. Never include private generation data in the game.
import { readFileSync,mkdirSync,writeFileSync } from 'node:fs'
import { resolve,join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
const folder=fileURLToPath(new URL('.',import.meta.url))
const tracks=[
 {
  "key": "cloudbreak",
  "length": 34.3,
  "bpm": 84,
  "inst": [
   "felt piano",
   "pizzicato strings",
   "airy flute"
  ],
  "take": "music-34.3s-1bddf19bde25.wav",
  "gain": 4
 },
 {
  "key": "petalreach",
  "length": 31.6,
  "bpm": 76,
  "inst": [
   "wooden mallets",
   "nylon string guitar",
   "breathy reed"
  ],
  "take": "music-31.6s-5a69ebf03a1c.wav",
  "gain": 2.3
 },
 {
  "key": "meridian",
  "length": 30,
  "bpm": 96,
  "inst": [
   "muted piano",
   "pizzicato cello",
   "brushed metal"
  ],
  "take": "music-30s-9f8e1ac239e2.wav",
  "gain": 8.1
 },
 {
  "key": "emberfall",
  "length": 35.1,
  "bpm": 82,
  "inst": [
   "bowed low strings",
   "soft horn",
   "frame drum"
  ],
  "take": "music-35.1s-54757c2cbb1c.wav",
  "gain": 13.8
 },
 {
  "key": "frostveil",
  "length": 35.3,
  "bpm": 68,
  "inst": [
   "felt keys",
   "low strings",
   "glass harmonics"
  ],
  "take": "music-35.3s-07e85a03eab2.wav",
  "gain": 22.5
 },
 {
  "key": "sunken-crown",
  "length": 33.1,
  "bpm": 72.5,
  "inst": [
   "harp",
   "bass clarinet",
   "gentle bowed textures"
  ],
  "take": "music-33.1s-adf6d3515dc4.wav",
  "gain": 3
 }
]
const root=process.argv[2]
const staging=process.argv[3]==='--stage'
const scratch=resolve(folder,'../.cache/score-work')
const out=staging?join(scratch,'audition'):resolve(folder,'../assets/music')
mkdirSync(scratch,{recursive:true})
if(!root)throw Error('Pass the directory containing the original stereo WAV files.')
mkdirSync(out,{recursive:true})
const hash=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
function ff(...args){
 const r=spawnSync('ffmpeg',['-nostdin','-hide_banner',...args],{encoding:'utf8'})
 if(r.status!==0)throw r.error??Error(r.stderr)
 return r.stderr
}
function preprocess(key,file) {
 const path=join(scratch,key+'.wav')
 const runner=process.env.PYTHON|| (process.platform==='win32'?'py':'python3')
 const args=runner==='py'?['-3.12']:[]
 const render=spawnSync(runner,[...args,'-B',join(folder,'score_dsp.py'),key,file,path],{encoding:'utf8'})
 if(render.status!==0)throw render.error??Error(render.stderr)
 return path
}
const manifest=[]
for(const t of tracks){
 const file=join(root,t.take),path=join(out,t.key+'.mp3')
 const start=(t.length-(t.key==='frostveil'?3.2:1.1)).toFixed(2)
 const treatment=t.key==='meridian'?'symmetric-phase-108':t.key==='frostveil'?'highpass-5hz':undefined
 const render=['-y','-i',treatment?preprocess(t.key,file):file,'-af','volume='+t.gain+'dB,afade=t=in:d=0.035,afade=t=out:st='+start+':d='+(t.length-Number(start)-.06).toFixed(2),'-map_metadata','-1','-ar','48000','-codec:a','libmp3lame','-b:a','160k',path]
 ff(...render)
 const [meter]=ff('-i',path,'-af','ebur128=peak=true','-f','null','-').split('Summary:').slice(-1)
 const i=Number(meter.match(/I:\s+([-\d.]+) LUFS/)?.[1])
 const peak=Number(meter.match(/Peak:\s+([-\d.]+) dBFS/)?.[1])
 if(!(peak<=-2&&i>-23&&i< -19))throw Error(t.key+' measured '+i+' LUFS, '+peak+' dBTP')
 manifest.push({...t,treatment,sourceSha256:hash(file),sha256:hash(path),integratedLUFS:i,peakDBTP:peak})
 console.log(t.key,i,peak)
}
writeFileSync(join(staging?out:folder,'score.json'),JSON.stringify(manifest,null,2)+'\n')
