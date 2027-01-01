// Natural rests between pieces. Never speed up music with a game clock.
import {Platform} from 'react-native'
import {Asset} from 'expo-asset'
import {takeOpening} from './openingPlayer'
import {onAudioRetry,sustain} from './audioRecovery'
import {DUCK_SECONDS,gainAt,scheduleScore,scoreEnvelope,type GainPoint} from './scoreEnvelope'
import {createAudioPlayer} from 'expo-audio'

const tracks=[
 require('../assets/music/cloudbreak.mp3'),require('../assets/music/petalreach.mp3'),
 require('../assets/music/meridian.mp3'),require('../assets/music/emberfall.mp3'),
 require('../assets/music/frostveil.mp3'),require('../assets/music/sunken-crown.mp3'),
 require('../assets/music/garden-gate.mp3'),require('../assets/music/gate.mp3'),
 require('../assets/music/pocketbell.mp3')
]
const overtures:Record<number,number>={
 0:require('../assets/music/skypost.mp3'),
 1:require('../assets/music/highwater.mp3'),
 2:require('../assets/music/watchmaker.mp3'),
 3:require('../assets/music/kilnsong.mp3'),
 4:require('../assets/music/lanternice.mp3'),
 5:require('../assets/music/tidalkeys.mp3')
}
export const GARDEN_THEME=6,OPENING=7,FESTIVAL=8
// Two arrangements share one island position and rest. Choose the initial
// one on arrival. Only reaching the end switches to the other piece.
const longPhrase:(boolean|undefined)[]=[]
let introduced=false
const web=Platform.OS==='web'
let context:AudioContext|undefined
// Reuse the effects clock. Never create another graph during startup.
export function setScoreContext(ac:AudioContext){context=ac}
type Voice={index:number;update:()=>void;stop:(fade?:boolean)=>void;start:()=>void}
// Only the explicit Music switch gets a release. A visibility change, a
// new request, or unmount can take both retiring players down synchronously.
const releases=new Set<()=>void>()
function finishReleases(){for(const finish of releases)finish()}
const positions=tracks.map(()=>0),restUntil=tracks.map(()=>0)
let requested:number|undefined,foreground=true,quiet=false
let active:Voice|undefined,tail:Voice|undefined
let delay:ReturnType<typeof setTimeout>|undefined
let duckUntil=0
const seconds=()=>performance.now()/1000

function load(index:number):Voice{
 const track=longPhrase[index]?overtures[index]:tracks[index]
 let gain:GainNode|undefined,curve:GainPoint[]=[]
 let timer:ReturnType<typeof setTimeout>|undefined
 let ready=false,stopped=false
 let volume:(level:number)=>void,release:(fade:boolean)=>void
 const now=()=>gain?.context.currentTime??seconds()
 const retire=()=>{
   if(tail!==voice)return
   tail=undefined
   voice.stop()
 }
 // Only direct media and native players use JS for gain. A late callback
 // catches up to elapsed time rather than replaying missed volume steps.
 function sample(){
   if(stopped)return
   const at=now(),left=curve[curve.length-1].at-at
   volume(gainAt(curve,at))
   if(left>0)timer=setTimeout(sample,Math.min(32,Math.ceil(left*1000)))
   else retire()
 }
 function update(from=gainAt(curve,now())){
   clearTimeout(timer)
   if(stopped)return
   if(!ready){retire();return}
   const at=now(),leaving=voice===tail
   curve=scoreEnvelope(at,from,index===OPENING,quiet,duckUntil-seconds(),leaving)
   if(!gain){sample();return}
   scheduleScore(gain.gain,curve)
   // The audio thread reaches zero even if JS cannot remove the player yet.
   if(leaving)timer=setTimeout(retire,Math.ceil(1000*(curve[curve.length-1].at-at)))
 }
 const voice:Voice={index,update,start:()=>{},stop:(fade=false)=>{
   if(stopped)return
   stopped=true
   clearTimeout(timer)
   release(fade)
 }}
 function end(){
   if(stopped)return
   const current=active===voice
   if(current)active=undefined
   if(tail===voice)tail=undefined
   voice.stop()
   positions[index]=0
   if(overtures[index]!==undefined)longPhrase[index]=!longPhrase[index]
   restUntil[index]=Date.now()+48000
   if(index===OPENING){introduced=true;return}
   if(current)sync()
 }
 if(web){
   const uri=Asset.fromModule(track).uri
   const player=index===OPENING?takeOpening(uri):new Audio(uri)
   const ac=context
   let source:MediaElementAudioSourceNode|undefined
   let attempted=false,interrupted=false
   const current=()=>active===voice&&foreground&&!stopped
   const playback=sustain(player,()=>current()&&!interrupted)
   const retry=onAudioRetry(()=>{
     if(!current()||!ac||!interrupted)return
     void ac.resume().catch(()=>{}).finally(()=>{
       if(current()&&interrupted)retry.arm()
     })
   })
   // Never gate autoplay or the first note on an effects context. A silent
   // media element starts through the existing gesture/network recovery path.
   // Connect it once, only after playback starts and the clock is running.
   function route(){
     if(!current()||!ready||!ac||ac.state!=='running'||attempted||!ac.createMediaElementSource)return
     attempted=true
     const from=gainAt(curve,now())
     try{
       const node=ac.createGain()
       node.gain.value=from
       source=ac.createMediaElementSource(player)
       source.connect(node).connect(ac.destination)
       gain=node
       player.volume=1
       update(from)
     }catch{
       // An unsupported backend or a recorder that already owns the element
       // keeps direct volume control. Never attempt a second attachment.
       if(!source)return
       direct()
     }
   }
   function direct(){
     // A bound element cannot be detached back to the speakers. Replace it
     // only if its graph was lost, keeping the same requested cue and time.
     if(context===ac)context=undefined
     if(!current())return
     voice.stop()
     active=undefined
     sync()
   }
   function stateChanged(){
     if(!ac||stopped)return
     if(!source){route();return}
     if(ac.state==='closed'){direct();return}
     if(ac.state!=='running'){
       if(!current()){retire();return}
       interrupted=true
       ready=false
       player.pause()
       retry.arm()
     }else if(interrupted&&current()){
       retry.cancel()
       interrupted=false
       playback.start()
     }
   }
   // On touchscreens the first pointerdown can precede user activation.
   // The same touch's release may start a denied play, never reload a failed
   // stream. sustain coalesces a pending play and cancels its retry listeners.
   function activate(e:PointerEvent){
     if(e.pointerType==='mouse'||!current()||ready||interrupted||document.hidden||navigator.onLine===false)return
     if(player.paused&&!player.error)playback.start()
   }
   window.addEventListener('pointerup',activate,true)
   ac?.addEventListener('statechange',stateChanged)
   player.volume=0
   player.onended=end
   player.onloadedmetadata=()=>{
     if(current()&&positions[index]>0&&positions[index]<player.duration-.1)player.currentTime=positions[index]
   }
   player.onplaying=()=>{
     if(!current()||ready||interrupted)return
     window.removeEventListener('pointerup',activate,true)
     ready=true
     curve=[]
     route()
     if(!curve.length)update(0)
   }
   voice.start=playback.start
   volume=v=>{player.volume=v}
   release=fade=>{
     retry.cancel()
     window.removeEventListener('pointerup',activate,true)
     ac?.removeEventListener('statechange',stateChanged)
     player.onloadedmetadata=player.onended=player.onplaying=null
     playback.disarm()
     const dispose=()=>{
       clearTimeout(timer)
       releases.delete(dispose)
       ac?.removeEventListener('statechange',dispose)
       player.pause()
       source?.disconnect()
       gain?.disconnect()
       if(player.currentTime>0)positions[index]=player.currentTime
       player.removeAttribute('src')
       player.load()
     }
     if(fade&&gain&&ac?.state==='running'&&!player.paused&&!document.hidden){
       // Leave one render quantum for an in-flight audio block. Scheduling
       // into that block can otherwise reduce a 144-frame ramp to 16 frames.
       const from=ac.currentTime+128/ac.sampleRate,level=gainAt(curve,from)
       if(level>0){
         const end=from+.003
         try{
           // Truncate an existing rise at the change of slope. A step here
           // would lose the scheduled endpoint during the lead quantum.
           const volume=gain.gain
           // An explicit point also anchors the transition when the last
           // ramp is already over and the player has a steady gain.
           volume.cancelScheduledValues(from)
           volume.linearRampToValueAtTime(level,from)
           volume.linearRampToValueAtTime(0,end)
           releases.add(dispose)
           ac.addEventListener('statechange',dispose)
           // A wall timer can run before the audio device renders the ramp.
           // Retire on the audio clock, bounding cleanup on a stalled graph.
           const deadline=seconds()+.08
           const check=()=>{
             const left=end-ac.currentTime
             if(left<=0||ac.state!=='running'||seconds()>=deadline)dispose()
             else timer=setTimeout(check,Math.ceil(left*1000))
           }
           timer=setTimeout(check,Math.max(1,Math.ceil((end-ac.currentTime)*1000)))
           return
         }catch{/* Fall through to a synchronous stop on graph failure. */}
       }
     }
     dispose()
   }
 }else{
   const player=createAudioPlayer(track,{updateInterval:500})
   player.volume=0
   let resumed=false
   const sub=player.addListener('playbackStatusUpdate',s=>{
     if(s.didJustFinish)end()
     else if(!resumed&&s.isLoaded&&active===voice){
       resumed=true
       if(positions[index]>0&&positions[index]<s.duration-.1)void player.seekTo(positions[index]).catch(()=>{})
     }
   })
   voice.start=()=>{ready=true;player.play();update()}
   volume=v=>{player.volume=v}
   release=()=>{
     sub.remove()
     positions[index]=player.currentTime
     player.pause()
     player.remove()
   }
 }
 return voice
}

function stop(fade=false){
 finishReleases()
 clearTimeout(delay)
 delay=undefined
 duckUntil=0
 active?.stop(fade)
 tail?.stop(fade)
 active=tail=undefined
}
function sync(){
 clearTimeout(delay)
 if(!foreground){stop();return}
 const index=requested
 if(active&&active.index!==index){
   // A → B → A within the fade: bring A back up in place. Keep at most
   // one outgoing player and never load the same cue twice for an overlap.
   const outgoing=active
   const returning=tail?.index===index?tail:undefined
   if(tail&&!returning)tail.stop()
   active=returning
   tail=outgoing
   outgoing.update()
 }
 if(index===undefined||index===OPENING&&introduced)return
 if(tail?.index===index){active=tail;tail=undefined}
 if(active){active.update();return}
 const wait=restUntil[index]-Date.now()
 if(wait>0){delay=setTimeout(sync,wait);return}
 try{
   active=load(index)
   active.start()
 }catch{active?.stop();active=undefined}
}
export function scoreScene(index:number|undefined,enabled:boolean,soft=false,playOverture=true,switchOff=false){
 const next=index!==undefined&&tracks[index]!==undefined?index:undefined
 if(requested===OPENING&&(!enabled||next!==OPENING))introduced=true
 if(!enabled){requested=undefined;stop(switchOff&&foreground);return}
 finishReleases()
 if(next!==undefined&&overtures[next]!==undefined)longPhrase[next]??=playOverture
 if(next===requested&&soft===quiet)return
 requested=next
 quiet=soft
 sync()
}
export function finishOpening(){
 if(requested===OPENING){
   introduced=true
   requested=undefined
   sync()
 }
}
export function scoreForeground(on:boolean){
 if(!on)finishOpening()
 foreground=on
 sync()
}
export function lowerScore(){
 if(!active)return
 duckUntil=seconds()+DUCK_SECONDS
 active.update()
}
