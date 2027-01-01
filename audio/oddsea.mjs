// Original non-musical game effects. Render from the repo root with Node
// and FFmpeg. No sampled recordings, downloads or external audio services.
import {spawnSync} from 'node:child_process'
import {resolve} from 'node:path'
const sr=48000,tau=2*Math.PI
let state=31721951
const rand=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
function render(name,seconds,write){
 const pcm=new Float32Array(Math.round(seconds*sr))
 const add=(at,dur,fn)=>{
   const start=Math.round(sr*at)
   for(let i=0;i<dur*sr&&start+i<pcm.length;i++){
     const t=i/sr
     pcm[start+i]+=fn(t)*Math.min(1,t/.001,(dur-t)/.016)
   }
 }
 // A collapsing air pocket briefly rises in frequency, then rings down.
 const bubble=(at,f,volume,decay)=>{
   const rate=1.2+rand()*1.5
   add(at,decay*6,t=>volume*(1-Math.exp(-t*850))*Math.exp(-t/decay)*
     Math.sin(tau*f*(t+rate*t*t*.5)))
 }
 write(add,bubble)
 const peak=pcm.reduce((a,x)=>Math.max(a,Math.abs(x)),0)
 if(!Number.isFinite(peak)||peak<=.01)throw Error('Unexpected level')
 for(let i=0;i<pcm.length;i++)pcm[i]*=.72/peak
 const file=resolve('assets/dive/'+name+'.mp3')
 const encode=spawnSync('ffmpeg',['-nostdin','-n','-v','error','-f','f32le','-ar',String(sr),'-ac','1',
   '-i','pipe:0','-map_metadata','-1','-c:a','libmp3lame','-b:a','128k',file],
   {input:Buffer.from(pcm.buffer),windowsHide:true})
 if(encode.status)throw Error(String(encode.stderr))
 console.log(file,pcm.length)
}
render('ping',1.12,(add,bubble)=>{
 for(const [t,a] of [[0,1],[.198,.181],[.369,.084],[.552,.042]]){
   add(t,.56,x=>a*(1-Math.exp(-x*170))*Math.exp(-x*10.8)*(
     Math.sin(tau*(1098*x+2.15*(1-Math.exp(-x*48))))+
     .16*Math.sin(tau*2251*x)*Math.exp(-x*30)))
 }
 bubble(.012,363,.58,.039)
 bubble(.092,729,.18,.028)
})
for(let i=0;i<3;i++)render('plunge-'+i,1.43,(add,bubble)=>{
 let water=0,deep=0
 add(0,1.4,t=>{
   const noise=2*rand()-1
   water+=.072*(noise-water)
   deep+=.019*(water-deep)
   const rumble=Math.sin(tau*(166*t-78*t*t+18*t*t*t)+Math.sin(54*t)*.36)
   return (2.5*deep+.23*rumble+.34*(water-deep))*Math.sin(Math.min(Math.PI,.001+Math.PI*t**.7/1.267))**2
 })
 bubble(.01,427+i*46,1,.037)
 bubble(.067,562+i*57,.53,.044)
 for(let n=0;n<39;n++){
   const t=.04+rand()*1.02
   bubble(t,190+1400*rand()**2,(.11+.38*rand())*Math.sin(t*Math.PI/1.16),.011+rand()*.021)
 }
})
