import {Platform,Vibration} from 'react-native'
import {Asset} from 'expo-asset'
import {createAudioPlayer,setAudioModeAsync,type AudioPlayer} from 'expo-audio'
import * as haptics from 'expo-haptics'
import {bank} from './bank'

const web=Platform.OS==='web'
const media=new Map<number,HTMLAudioElement>()
const native=new Map<number,AudioPlayer>()
const decoded=new Map<number,Promise<AudioBuffer>>()
const playing=new Set<AudioBufferSourceNode>()
let ctx:AudioContext|undefined
let audible=true,buzz=true
let ambienceGain=1, effectGain=.74
const picked:Record<string,number>={}
const last:Record<string,number>={}
const levels:Record<string,number>={button:.57,back:.61,stretching:.28,'score-tick':.28,'score-lands':.69,'hand-raised':.30,'many-hands':.31,nobody:.58,'camera-out':.47,'camera-dive':.53,'territory-ripple':.42,'hex-flips':.78,'dial-turn':.42,'dial-locks':.53,'object-lands':.86,'siege-drums':.31,'good-hit':.69,'great-hit':.76}
const cooldowns:Record<string,number>={button:65,stretching:150,'score-tick':70,'score-lands':320,'hand-raised':100,'territory-ripple':30,'dial-turn':66,'dial-locks':75}
export function mix(effects:number,ambience:number){
  effectGain=Math.min(1,Math.max(0,effects))
  if(ambienceGain!==ambience){ambient('');ambienceGain=Math.min(1,Math.max(0,ambience))}
}
let bed='',stopBed=()=>{},epoch=0
function buffer(id:number){
  const ac=ctx!
  if(!decoded.has(id)){
   const uri=Asset.fromModule(id).uri
   decoded.set(id,fetch(uri).then(r=>r.arrayBuffer()).then(data=>ac.decodeAudioData(data)).catch(e=>{decoded.delete(id);throw e}))
  }
  return decoded.get(id)!
}
function element(id:number){
 let p=media.get(id)
 if(!p){
   if(media.size>=36)for(const [key,clip] of media)if(clip.paused&&!clip.loop){media.delete(key);break}
   p=new Audio(Asset.fromModule(id).uri)
   p.preload='auto'
   media.set(id,p)
 }
 return p
}
function player(id:number){
  if(!native.has(id)){
    if(native.size>=30){
      for(const [key,value] of native)if(!value.playing&&!value.loop){value.remove(); native.delete(key);break}
    }
    native.set(id,createAudioPlayer(id,{updateInterval:500}))
  }
  return native.get(id)!
}
export function warm(){
 if(web&&!ctx&&typeof AudioContext!=='undefined')try{ctx=new AudioContext({latencyHint:'interactive'})}catch{}
 if(!web)void setAudioModeAsync({playsInSilentMode:false,interruptionMode:'mixWithOthers',shouldPlayInBackground:false,allowsRecording:false}).catch(()=>{})
 for (const name of ['button','stretching','object-lands','camera-out','hex-flips','score-tick','score-lands','territory-ripple','great-hit','good-hit','miss','camera-dive']){
    for(const id of bank[name]||[])if(web){if(ctx)void buffer(id).catch(()=>{});else if(typeof Audio!=='undefined')element(id)}else player(id)
 }
}
export function configureAudio(sound:boolean,hapticsOn:boolean){
 audible=sound;buzz=hapticsOn
 if(!sound){epoch++;ambient('');for(const s of playing)s.stop();for(const p of native.values())p.pause();for(const p of media.values())p.pause()}
}
function play(name:string,rate:number,loop=false){
 const takes=bank[name]
 if(!takes||!audible)return ()=>{}
 const now=performance.now()
 if(!loop && now-(last[name]??-Infinity)<(cooldowns[name]??25))return ()=>{}
 last[name]=now
 const volume=(levels[name]??.9)*(loop&&name!=='siege-drums'?ambienceGain:effectGain)
 if(!volume)return ()=>{}
 const index=picked[name]===undefined?Math.floor(Math.random()*takes.length):(picked[name]+1+Math.floor(Math.random()*(takes.length-1)))%takes.length
 const id=takes[index]
 picked[name]=index
 if(web){
   if(!ctx&&typeof AudioContext!=='undefined')warm()
   const ac=ctx
   if(!ac){
     if(typeof Audio==='undefined')return ()=>{}
     const p=element(id)
     p.loop=loop;p.preservesPitch=false;p.volume=volume;p.playbackRate=rate
     if(p.currentTime)p.currentTime=0
     let stopped=false
     const resume=()=>{if(!stopped&&audible)void p.play().catch(()=>{})}
     void p.play().catch(()=>{if(loop&&!stopped)window.addEventListener('pointerdown',resume,{once:true})})
     return ()=>{stopped=true;window.removeEventListener('pointerdown',resume);p.pause();p.loop=false}
   }
   if(ac.state==='suspended')void ac.resume().catch(()=>{})
   let cancelled=false
   const source=ac.createBufferSource(),ver=epoch
   source.loop=loop
   source.playbackRate.value=rate
   const gain=ac.createGain()
   gain.gain.value=volume
   source.connect(gain).connect(ac.destination)
   source.onended=()=>{playing.delete(source);source.disconnect();gain.disconnect()}
   void buffer(id).then(b=>{if(cancelled||ver!==epoch||(!loop&&performance.now()-now>240))return;source.buffer=b;playing.add(source);source.start()}).catch(()=>{})
   return ()=>{cancelled=true;if(playing.has(source)){
    const time=ac.currentTime
    gain.gain.setTargetAtTime(.001,time,.035)
    source.stop(time+.18)
   }}
 }
 const p=player(id)
 p.volume=volume;p.loop=loop;p.shouldCorrectPitch=false;p.playbackRate=rate
 if(p.currentTime>0)void p.seekTo(0,0,0).catch(()=>{})
 p.play()
 return ()=>{p.pause();p.loop=false}
}
export function ambient(name:string,fast=false){
 const next=name+(fast?'!':'')
 if(bed===next)return
 stopBed();bed=audible?next:''
 stopBed=name&&audible?play(name,fast?1.15:1,true):()=>{}
}
export function fx(name='button',rate=1){
 if(name==='button'&&ctx?.state==='suspended')void ctx.resume().catch(()=>{})
 play(name,rate*(.96+Math.random()*.08))
 if(!buzz)return
 const weight=['hex-flips','score-lands','wall-falls'].includes(name)?'Heavy':['object-lands','wall-hit','good-hit','great-hit','shield','rope-tightens'].includes(name)?'Medium':['button','back','dial-turn','dial-locks'].includes(name)?'Light':null
 if(name==='wall-falls'&&Platform.OS==='android')Vibration.vibrate(440)
 else if(weight)void haptics.impactAsync(haptics.ImpactFeedbackStyle[weight]).catch(()=>{})
}
