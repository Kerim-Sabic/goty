// Rebuild from the original WAVs saved alongside the private generation states.
// The extension WAV contains only the continuation. Join the source once.
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
const out=fileURLToPath(new URL('../assets/music/',import.meta.url))
if(!process.argv[2])throw Error('Supply the directory with the two WAV masters')
const root=resolve(process.argv[2])
const [opening,continuation]=['music-12s-64fab8b8c744.wav','music-44s-5e3fd1250fa9.wav'].map(n=>join(root,n))
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex')
function ff(...args){
 const r=spawnSync('ffmpeg',['-hide_banner','-nostdin',...args],{encoding:'utf8'})
 if(r.status!==0)throw r.error??Error(r.stderr)
 return r.stderr
}
const sources=[opening,continuation].map((path,i)=>({part:i?'continuation':'original',sha256:hash(path)}))
const result=[]
for(const [name,filter] of [
 ['gate','[0:a]atrim=0:1.90,afade=t=in:d=.016,afade=t=out:st=1.48:d=.4'],
 ['garden-gate','[0:a]atrim=0:10.6,afade=t=in:d=.016,afade=t=out:st=9:d=1.6[a];[1:a]atrim=0:44,afade=t=in:d=.012,afade=t=out:st=42.85:d=1.12[b];[a][b]concat=n=2:v=0:a=1']
]){
 const path=join(out,name+'.mp3')
 function level(gain){
   const af=filter.replaceAll('d=.','d=0.')+',volume='+gain+'dB[main]'
   ff('-y','-i',opening,'-i',continuation,'-filter_complex',af,'-map','[main]','-ar','48000','-map_metadata','-1','-c:a','libmp3lame','-b:a','160k',path)
   const meter=ff('-i',path,'-af','ebur128=peak=true','-f','null','-').split('Summary:').at(-1)
   return {gain,loudness:Number(meter.match(/I:\s+([-\d.]+) LUFS/)[1]),peak:Number(meter.match(/Peak:\s+([-\d.]+) dBFS/)[1])}
 }
 const raw=level(-4)
 const correction=Math.min((name==='gate'?-23:-21.5)-raw.loudness,-3.2-raw.peak)
 const mastered=level(Number((-4+correction).toFixed(2)))
 if(!(mastered.peak<=-3&&mastered.loudness< -20&&mastered.loudness> -25))throw Error(JSON.stringify(mastered))
 result.push({name,...mastered,sha256:hash(path)})
}
console.table(result)
writeFileSync(new URL('theme.json',import.meta.url),JSON.stringify({sources,result},null,2)+'\n')
