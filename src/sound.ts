import {Platform,Vibration} from 'react-native'
import {Asset} from 'expo-asset'
import {createAudioPlayer,setAudioModeAsync,type AudioPlayer} from 'expo-audio'
import * as haptics from 'expo-haptics'
import {bank} from './bank'

const web=Platform.OS==='web'
const native=new Map<number,AudioPlayer>()
const decoded=new Map<number,Promise<AudioBuffer>>()
const playing=new Set<AudioBufferSourceNode>()
let ctx:AudioContext|undefined
let audible=true,buzz=true
let bed='',stopBed=()=>{},epoch=0
function buffer(id:number){
  const ac=ctx!
  if(!decoded.has(id)){
   const uri=Asset.fromModule(id).uri
   decoded.set(id,fetch(uri).then(r=>r.arrayBuffer()).then(data=>ac.decodeAudioData(data)).catch(e=>{decoded.delete(id);throw e}))
  }
  return decoded.get(id)!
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
 if(web&&!ctx&&typeof AudioContext!=='undefined')ctx=new AudioContext({latencyHint:'interactive'})
 if(!web)void setAudioModeAsync({playsInSilentMode:false,interruptionMode:'mixWithOthers',shouldPlayInBackground:false,allowsRecording:false}).catch(()=>{})
 for (const name of ['button','stretching','object-lands','camera-out','hex-flips','score-tick','score-lands','territory-ripple']){
    for(const id of bank[name]||[])if(web){if(ctx)void buffer(id).catch(()=>{})}else player(id)
 }
}
export function configureAudio(sound:boolean,hapticsOn:boolean){
 audible=sound;buzz=hapticsOn
 if(!sound){epoch++;ambient('');for(const s of playing)s.stop();for(const p of native.values())p.pause()}
}
function play(name:string,rate:number,loop=false){
 const takes=bank[name]
 if(!takes||!audible)return ()=>{}
 const id=takes[Math.floor(Math.random()*takes.length)]
 if(web){
   if(!ctx)warm()
   const ac=ctx
   if(!ac)return ()=>{}
   if(ac.state==='suspended')void ac.resume().catch(()=>{})
   let cancelled=false
   const source=ac.createBufferSource(),ver=epoch
   source.loop=loop
   source.playbackRate.value=rate
   source.connect(ac.destination)
   source.onended=()=>{playing.delete(source);source.disconnect()}
   void buffer(id).then(b=>{if(cancelled||ver!==epoch)return;source.buffer=b;playing.add(source);source.start()}).catch(()=>{})
   return ()=>{cancelled=true;if(playing.has(source))source.stop()}
 }
 const p=player(id)
 p.loop=loop;p.shouldCorrectPitch=false;p.playbackRate=rate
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
