import {Platform,Vibration} from 'react-native'
import {Asset} from 'expo-asset'
import {createAudioPlayer,setAudioModeAsync,type AudioPlayer} from 'expo-audio'
import * as haptics from 'expo-haptics'
import {bank as effects} from './bank'
import {pageContacts} from './actionFeedback'
import {contact,contactGain} from './contact'
import {pawMix} from './crossingMix'
import {fieldSource,fieldFocus,windShade,type FieldFocus} from './fieldScore'
import {createFieldLayer} from './fieldLayer'
import {scoreForeground,lowerScore,setScoreContext} from './score'
import {onAudioRetry,sustain} from './audioRecovery'
import {createEffectCache} from './effectCache'

const cheers:Record<string,number[]>={
 'keeper-0':[require('../assets/keeper/keeper-0-0.mp3'),require('../assets/keeper/keeper-0-1.mp3')],
 'keeper-1':[require('../assets/keeper/keeper-1-0.mp3'),require('../assets/keeper/keeper-1-1.mp3')],
 'keeper-2':[require('../assets/keeper/keeper-2-0.mp3'),require('../assets/keeper/keeper-2-1.mp3')],
 'keeper-3':[require('../assets/keeper/keeper-3-0.mp3'),require('../assets/keeper/keeper-3-1.mp3')],
 'harbor-0':[require('../assets/harbor/harbor-0-0.mp3'),require('../assets/harbor/harbor-0-1.mp3')],
 'harbor-1':[require('../assets/harbor/harbor-1-0.mp3'),require('../assets/harbor/harbor-1-1.mp3')],
 'harbor-2':[require('../assets/harbor/harbor-2-0.mp3'),require('../assets/harbor/harbor-2-1.mp3')],
 'harbor-3':[require('../assets/harbor/harbor-3-0.mp3'),require('../assets/harbor/harbor-3-1.mp3')],
 'kiln-0':[require('../assets/kiln/kiln-0-0.mp3'),require('../assets/kiln/kiln-0-1.mp3')],
 'kiln-1':[require('../assets/kiln/kiln-1-0.mp3'),require('../assets/kiln/kiln-1-1.mp3')],
 'kiln-2':[require('../assets/kiln/kiln-2-0.mp3'),require('../assets/kiln/kiln-2-1.mp3')],
 'kiln-3':[require('../assets/kiln/kiln-3-0.mp3'),require('../assets/kiln/kiln-3-1.mp3')],
 'winter-0':[require('../assets/winter/winter-0-0.mp3'),require('../assets/winter/winter-0-1.mp3')],
 'winter-1':[require('../assets/winter/winter-1-0.mp3'),require('../assets/winter/winter-1-1.mp3')],
 'winter-2':[require('../assets/winter/winter-2-0.mp3'),require('../assets/winter/winter-2-1.mp3')],
 'winter-3':[require('../assets/winter/winter-3-0.mp3'),require('../assets/winter/winter-3-1.mp3')],
 'station-0':[require('../assets/station/station-0-0.mp3'),require('../assets/station/station-0-1.mp3')],
 'station-1':[require('../assets/station/station-1-0.mp3'),require('../assets/station/station-1-1.mp3')],
 'station-2':[require('../assets/station/station-2-0.mp3'),require('../assets/station/station-2-1.mp3')],
 'station-3':[require('../assets/station/station-3-0.mp3'),require('../assets/station/station-3-1.mp3')],
 'ridge-0':[require('../assets/ridge/ridge-0-0.mp3'),require('../assets/ridge/ridge-0-1.mp3')],
 'ridge-1':[require('../assets/ridge/ridge-1-0.mp3'),require('../assets/ridge/ridge-1-1.mp3')],
 'ridge-2':[require('../assets/ridge/ridge-2-0.mp3'),require('../assets/ridge/ridge-2-1.mp3')],
 'ridge-3':[require('../assets/ridge/ridge-3-0.mp3'),require('../assets/ridge/ridge-3-1.mp3')],
}
const ocean:Record<string,number[]>={
 'dive-sonar':[require('../assets/dive/ping.mp3')],
 'dive-wake':[require('../assets/dive/plunge-0.mp3'),require('../assets/dive/plunge-1.mp3'),require('../assets/dive/plunge-2.mp3')]
}
const bank={...effects,...contact,...cheers,...ocean}
const web=Platform.OS==='web'
const media=new Map<number,HTMLAudioElement>()
const native=new Map<number,AudioPlayer>()
const playing=new Set<AudioBufferSourceNode>()
const keyed=new Map<string,()=>void>()
let shadeWind:(()=>void)|undefined
let bedVolume:((v:number)=>void)|undefined
let ctx:AudioContext|undefined
let audible=true,buzz=true,foreground=true
let ambienceGain=1, effectGain=.74
const picked:Record<string,number>={}
const firstTake=new Map<string,number>()
const last:Record<string,number>={}
const levels:Record<string,number>={...contactGain,'dive-sonar':.30,'dive-wake':.53,'rope-circle':.14,'rope-tightens':.55,'rope-breaks':.55,'line-draws':.28,button:.57,back:.61,stretching:.28,'score-tick':.28,'score-lands':.69,'hand-raised':.30,'many-hands':.31,nobody:.58,'camera-out':.47,'camera-dive':.53,'territory-ripple':.42,'hex-flips':.78,'dial-turn':.42,'dial-locks':.53,'object-lands':.86,'siege-drums':.31,'good-hit':.69,'great-hit':.76}
const cooldowns:Record<string,number>={'dive-sonar':320,'rope-knot':52,'nav-map':70,'nav-play':70,'nav-crew':150,'nav-hero':70,'rail-tick':110,'pip-paw':80,'pip-curious':5000,'water-step':70,'water-gate':90,'water-float':360,'bridge-seat':250,button:65,stretching:150,'score-tick':70,'score-lands':320,'hand-raised':100,'territory-ripple':30,'dial-turn':66,'dial-locks':75}
export function mix(effects:number,ambience:number){
  effectGain=Math.min(1,Math.max(0,effects))
  const level=Math.min(1,Math.max(0,ambience))
  if(ambienceGain!==level){
    const was=ambienceGain
    ambienceGain=level
    if(was&&level&&bedVolume)bedVolume(level)
    else syncLoop()
    syncField()
  }
}
let bed='',requested='',accelerated=false,stopBed=()=>{},epoch=0
// Short physical contacts stay synchronous once decoded.
const {buffer,instant}=createEffectCache(async id=>{
  const ac=ctx!
  const response=await fetch(Asset.fromModule(id).uri)
  if(!response.ok)throw new Error('Audio unavailable')
  return ac.decodeAudioData(await response.arrayBuffer())
},new Set(Object.values(contact).flat()),new Set(Object.values(cheers).flat()))
// Keep the ambient accents outside the effects pool. The effects switch
// must not stop a stream or a distant bird. Release each temporary player.
const fields=createFieldLayer((event,level,started,focus)=>{
 const id=fieldSource(event.world,event.take)
 const amplitude=(v:number,position:FieldFocus)=>v*event.level*position.amplitude
 if(web&&ctx){
   const ac=ctx,source=ac.createBufferSource(),gain=ac.createGain()
   const pan=ac.createStereoPanner?.(),tone=ac.createBiquadFilter?.()
   let cancelled=false,live=false,released=false
   // A mono source otherwise feeds each speaker at unity. Compensate the
   // equal-power panner at centre, leaving overall energy equal across pans.
   const trim=pan?Math.SQRT2:1
   gain.gain.value=trim*amplitude(level,focus)
   if(pan)pan.pan.value=focus.pan
   if(tone){
     tone.type='lowpass';tone.frequency.value=focus.cutoff
     tone.Q.value=-3
   }
   const release=()=>{
     if(released)return
     released=true;live=false
     source.disconnect();tone?.disconnect();gain.disconnect();pan?.disconnect()
   }
   source.onended=release
   void buffer(id,true).then(clip=>{
     if(cancelled||ac.state!=='running'){release();return}
     source.buffer=clip
     if(tone)source.connect(tone).connect(gain)
     else source.connect(gain)
     if(pan)gain.connect(pan).connect(ac.destination)
     else gain.connect(ac.destination)
     source.start();live=true;started()
   }).catch(release)
   return {
     level:(v,position)=>{
       if(released||cancelled)return
       const t=ac.currentTime
       gain.gain.setTargetAtTime(trim*amplitude(v,position),t,.044)
       pan?.pan.setTargetAtTime(position.pan,t,.046)
       tone?.frequency.setTargetAtTime(position.cutoff,t,.065)
     },
     stop:()=>{
       cancelled=true
       if(live){
         gain.gain.setTargetAtTime(.0001,ac.currentTime,.012)
         source.stop(ac.currentTime+.055)
       }else release()
     }
   }
 }
 if(web){
   const player=new Audio(Asset.fromModule(id).uri)
   player.volume=amplitude(level,focus)
   player.onplaying=started
   void player.play().catch(()=>{})
   return {
     level:(v,position)=>{player.volume=amplitude(v,position)},
     stop:()=>{player.onplaying=null;player.pause();player.removeAttribute('src');player.load()}
   }
 }
 const clip=createAudioPlayer(id,{updateInterval:250})
 const status=clip.addListener('playbackStatusUpdate',s=>{if(s.playing)started()})
 clip.volume=amplitude(level,focus)
 clip.play()
 return {
   level:(v,position)=>{clip.volume=amplitude(v,position)},
   stop:()=>{status.remove();clip.pause();clip.remove()}
 }
})
export function landmarkView(world:number,x:number,y:number,zoom:number,inhabited:boolean){
 fields.position(world,fieldFocus(x,y,zoom,inhabited))
}
let fieldWorld:number|undefined,fieldNight=false
function syncField(){fields(foreground?fieldWorld:undefined,fieldNight,ambienceGain)}
export function landscape(world:number|undefined,night:boolean,calm:boolean){
 fieldWorld=calm?undefined:world
 fieldNight=night
 shadeWind?.()
 syncField()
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
export function warm(opening=false){
 if(web&&!ctx&&typeof AudioContext!=='undefined')try{
   ctx=new AudioContext({latencyHint:'interactive'})
   setScoreContext(ctx)
 }catch{}
 // Start the two committed opening families before the background bank.
 // Their renderer hints use the same URLs, CORS mode and shared decode cache.
 if(opening&&web&&ctx)prepareContacts('Round')
 // Browsers without Web Audio open a whole media pipeline per element.
 // Preparing every alternate during boot queued the very first tap behind
 // 36 competing decoders. Prime one first take for common actions only.
 if(web&&!ctx){
   if(audible&&typeof Audio!=='undefined')for(const name of opening?['miss','stretching']:['button','miss','stretching']){
     if(firstTake.has(name)||picked[name]!==undefined)continue
     const index=Math.floor(Math.random()*bank[name].length)
     firstTake.set(name,index)
     element(bank[name][index])
   }
   return
 }
 if(!web)void setAudioModeAsync({playsInSilentMode:false,interruptionMode:'mixWithOthers',shouldPlayInBackground:false,allowsRecording:false}).catch(()=>{})
 // Keep the first press and stretch in the native player pool. Preloading
 // every alternate first evicted those takes before the opening gesture.
 for (const name of ['camera-out','hex-flips','score-tick','score-lands','territory-ripple','miss','camera-dive', 'object-lands','stretching',...opening?[]:['button'],...web?['great-hit','good-hit']:[]]){
    for(const id of bank[name]||[])if(web)void buffer(id).catch(()=>{});else player(id)
 }
}
// Warm only the bank about to be touched. On Web Audio a pending decode
// promise can lose the entire attack to a heavy first frame of the new map.
export function prepareContacts(page:string){
 if(!audible||!foreground)return
 const groups=page==='Survey'||page==='Expedition'?['bridge-seat','pip-paw','pip-curious',...page==='Survey'?['rail-tick']:[]]
  :page==='Market'||page==='Garden'?['water-step','water-gate','water-float']
  :page==='Lasso'?['rope-knot']
  :['Map','Hero','Play','Crew'].includes(page)?['nav-map','nav-play','nav-crew','nav-hero']:[]
 for(const key of [...groups,...pageContacts(page)]){
   if(web&&ctx){
     for(const id of contact[key])if(!instant(id))void buffer(id).catch(()=>{})
   }else if(picked[key]===undefined){
     const index=firstTake.get(key)??Math.floor(Math.random()*contact[key].length)
     firstTake.set(key,index)
     if(web){if(typeof Audio!=='undefined')element(contact[key][index])}
     else player(contact[key][index])
   }
 }
}
// The first answer may land before a new sound has decoded. Only prepare
// this small bank once the player has actually entered the water.
export function prepareDive(){
 if(!foreground||!audible)return
 for(const key of ['dive-wake','dive-sonar','water-step','water-gate','water-float','great-hit','cloud-clears']){
   for(const id of bank[key]??[]){
     if(web&&ctx)void buffer(id).catch(()=>{})
     else if(!web)player(id)
     else if(typeof Audio!=='undefined')element(id)
   }
 }
}
// Load just the two takes for the selected outfit, about 626 KiB decoded.
export function prepareCheer(name:string){
 if(!foreground||!audible)return
 for(const id of cheers[name]??[]){
   if(web&&ctx)void buffer(id).catch(()=>{})
   else if(!web)player(id)
   else if(typeof Audio!=='undefined')element(id)
 }
}
export function playCheer(name:string){
 if(cheers[name])return play(name,1)
}
export function configureAudio(sound:boolean,hapticsOn:boolean){
 buzz=hapticsOn
 if(audible&&!sound)silence(true)
 audible=sound
}
function silence(contactsOnly=false){
 epoch++
 for(const stop of keyed.values())stop()
 keyed.clear()
 for(const s of playing)if(!contactsOnly||!s.loop)s.stop()
 for(const p of native.values())if(!contactsOnly||!p.loop)p.pause()
 for(const p of media.values())if(!contactsOnly||!p.loop)p.pause()
}
export function audioForeground(active:boolean){
 if(active===foreground)return
 foreground=active
 scoreForeground(active)
 syncLoop()
 syncField()
 if(!active)silence()
}
function play(name:string,rate:number,loop=false,step?:number,strength=1){
 const takes=bank[name]
 if(!takes||(!loop&&!audible)||!foreground)return ()=>{}
 const now=performance.now()
 const since=now-(last[name]??-Infinity)
 if(!loop&&since<(cooldowns[name]??25))return ()=>{}
 last[name]=now
 const paw=name==='pip-paw'&&step!==undefined?pawMix(step):undefined
 const base=cheers[name]?0.33:name==='rail-tick'&&since<=180?.14:paw?.level??levels[name]??(loop?.56:.87)
 const volume=base*(loop?ambienceGain:effectGain*strength)
 const slot=name.startsWith('nav-')?'navigation':name.startsWith('key-')||name==='back'?'interface':name
 const repeat=!loop&&/^(rope-knot|rope-circle|line-draws|dial-turn|rail-tick|stretching|score-tick|button|territory-ripple|camera-dive|navigation|interface|pip-paw|water-step|dive-sonar|dive-wake)$/.test(slot)
 // A completed stroke cannot continue under the next result. The keyed
 // callback fades a live Web Audio voice and cancels a pending decode.
 if(name==='rope-tightens')keyed.get('rope-circle')?.()
 if(name==='great-hit')keyed.get('line-draws')?.()
 if(name==='key-dismiss'||slot==='navigation')keyed.get('camera-dive')?.()
 if(slot==='navigation')keyed.get('interface')?.()
 if(slot==='interface')keyed.get('navigation')?.()
 if(repeat)keyed.get(slot)?.()
 if(!volume)return ()=>{}
 const index=picked[name]===undefined?(firstTake.get(name)??Math.floor(Math.random()*takes.length)):(picked[name]+1+Math.floor(Math.random()*(takes.length-1)))%takes.length
 firstTake.delete(name)
 const id=takes[index]
 picked[name]=index
 if(web){
   if(!ctx&&typeof AudioContext!=='undefined')warm()
   const ac=ctx
   if(!ac){
     if(typeof Audio==='undefined')return ()=>{}
     const p=element(id)
     p.loop=loop;p.preservesPitch=false;p.volume=volume;p.playbackRate=rate
     if(p.error)p.load()
     // play() already rewinds a completed cue. On WebKit, seeking to zero
     // while the ended event is settling can resolve play() and then pause.
     else if(p.currentTime&&!p.ended)p.currentTime=0
     if(loop){
       bedVolume=v=>{p.volume=base*v}
       const playback=sustain(p,()=>foreground&&ambienceGain>0)
       playback.start()
       return ()=>{playback.stop();p.loop=false}
     }
     if(repeat)keyed.set(slot,()=>p.pause())
     void p.play().catch(()=>{})
     return ()=>p.pause()
   }
   if(ac.state==='suspended')void ac.resume().catch(()=>{})
   let cancelled=false
   const source=ac.createBufferSource(),ver=epoch
   source.loop=loop
   source.playbackRate.value=rate
   const gain=ac.createGain()
   gain.gain.value=volume
   if(loop)bedVolume=v=>gain.gain.setTargetAtTime(base*v,ac.currentTime,.035)
   const fade=()=>{
     cancelled=true
     if(playing.has(source)){
       gain.gain.setTargetAtTime(.0001,ac.currentTime,.009)
       source.stop(ac.currentTime+.044)
     }
   }
   if(repeat)keyed.set(slot,fade)
   const pan=paw&&ac.createStereoPanner?ac.createStereoPanner():undefined
   source.connect(gain)
   const wind=loop&&(name==='sky'||name==='night')?ac.createBiquadFilter?.():undefined
   if(wind){
     wind.type='peaking'
     const shade=(initial=false)=>{
       const {hz,gain:depth,q}=windShade(fieldWorld,fieldNight)
       const at=ac.currentTime
       function ramp(param:AudioParam,value:number){
         if(initial)param.value=value
         else param.setTargetAtTime(value,at,.23)
       }
       ramp(wind!.gain,depth);ramp(wind!.frequency,hz);ramp(wind!.Q,q)
     }
     shade(true)
     shadeWind=shade
     gain.connect(wind).connect(ac.destination)
   }
   else if(pan&&paw){
     // A centered mono source sends 1/sqrt(2) of the amplitude to each ear.
     gain.gain.value=volume*Math.SQRT2
     pan.pan.value=paw.pan
     gain.connect(pan).connect(ac.destination)
   }
   else gain.connect(ac.destination)
   const release=()=>{
     if(repeat&&keyed.get(slot)===fade)keyed.delete(slot)
     playing.delete(source);source.disconnect();gain.disconnect();pan?.disconnect();wind?.disconnect()
   }
   source.onended=release
   const begin=(b:AudioBuffer)=>{
     const late=!loop&&performance.now()-now>(cheers[name]?85:contact[name]?110:240)
     if(cancelled||(!loop&&ver!==epoch)||late){release();return}
     source.buffer=b;playing.add(source);source.start()
   }
   if(loop){
     const retry=onAudioRetry(start)
     function start(){
       if(cancelled)return
       void buffer(id).then(begin,()=>{if(!cancelled)retry.arm()})
     }
     start()
     return ()=>{
       cancelled=true
       retry.cancel()
       if(!playing.has(source)){release();return}
       const time=ac.currentTime
       gain.gain.setTargetAtTime(.001,time,.035)
       source.stop(time+.18)
     }
   }
   const clip=instant(id)
   if(clip)begin(clip)
   else void buffer(id).then(begin).catch(release)
   return (settled=false)=>{
     cancelled=true
     if(playing.has(source)){
       // At settlement allow the first strike to ring briefly into the count.
       // Back and replacement sounds still retire in 35 milliseconds.
       gain.gain.setTargetAtTime(.0001,ac.currentTime,settled?.052:.008)
       source.stop(ac.currentTime+(settled?.24:.035))
     }
   }
 }
 const p=player(id)
 if(loop)bedVolume=v=>{p.volume=base*v}
 if(repeat)keyed.set(slot,()=>{if(native.get(id)===p)p.pause()})
 p.volume=volume;p.loop=loop;p.shouldCorrectPitch=false;p.playbackRate=rate
 if(p.currentTime>0)void p.seekTo(0,0,0).catch(()=>{})
 p.play()
 return ()=>{if(native.get(id)===p){p.pause();p.loop=false}}
}
export function ambient(name:string,fast=false){
 requested=name;accelerated=fast
 syncLoop()
}
function syncLoop(){
 const next=requested&&foreground&&ambienceGain?requested+(accelerated?'!':''):''
 if(bed===next)return
 stopBed();bedVolume=undefined;shadeWind=undefined;bed=next
 stopBed=next?play(requested,accelerated?1.15:1,true):()=>{}
}
let lastHaptic=-Infinity
export function fx(name='button',rate=1,step?:number){
  playEffect(name,rate,1,step)
}
// A round can retire only its own cue, including a pending decode. Existing
// fire-and-forget effects keep the same gain, cooldown and haptics.
export function playEffect(name:string,rate:number,strength:number,step?:number){
 if(!foreground)return
 if((name==='button'||name==='departure'||name.startsWith('key-'))&&ctx?.state==='suspended')void ctx.resume().catch(()=>{})
 if(name==='departure'){
   keyed.get('interface')?.()
   if(buzz)impact('button')
   return
 }
 if(audible&&['score-lands','great-hit','object-lands','bridge-seat','hex-flips','level-up','pin-lands'].includes(name))lowerScore()
 const stop=play(name,contact[name]?1:rate*(.96+Math.random()*.08),false,step,strength)
 if(buzz)impact(name)
 return stop
}
function impact(name:string){
 const now=performance.now()
 if(now-lastHaptic<55)return
 if(name.startsWith('nav-')||['key-card','key-catch','key-slip','key-mode','key-toggle','key-plot'].includes(name)){
   lastHaptic=now
   if(!web)void haptics.selectionAsync().catch(()=>{})
   return
 }
 const weight=['hex-flips','score-lands','wall-falls'].includes(name)?'Heavy':['object-lands','bridge-seat','wall-hit','good-hit','great-hit','shield','rope-tightens'].includes(name)?'Medium':['button','back','key-primary','key-review','key-clasp','key-social','dial-turn','rope-knot','rail-tick','dial-locks','water-gate','water-float','dive-wake'].includes(name)?'Light':null
 if(weight)lastHaptic=now
 if(name==='wall-falls'&&Platform.OS==='android')Vibration.vibrate(42)
 else if(weight)void haptics.impactAsync(haptics.ImpactFeedbackStyle[weight]).catch(()=>{})
}
