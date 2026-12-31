// Short phrases separated by natural ambience. Never speed up music with a game clock.
import {Platform} from 'react-native'
import {Asset} from 'expo-asset'
import {createAudioPlayer} from 'expo-audio'

const tracks=[
 require('../assets/music/cloudbreak.mp3'),require('../assets/music/petalreach.mp3'),
 require('../assets/music/meridian.mp3'),require('../assets/music/emberfall.mp3'),
 require('../assets/music/frostveil.mp3'),require('../assets/music/sunken-crown.mp3'),
 require('../assets/music/garden-gate.mp3'),require('../assets/music/gate.mp3')
]
export const GARDEN_THEME=6,OPENING=7
let introduced=false
const web=Platform.OS==='web'
type Voice={index:number,volume:(v:number)=>void,stop:()=>void,start:()=>void,level:number}
const positions=tracks.map(()=>0),restUntil=tracks.map(()=>0)
let requested:number|undefined,foreground=true,quiet=false
let active:Voice|undefined,tail:Voice|undefined
let transition:ReturnType<typeof setInterval>|undefined
let delay:ReturnType<typeof setTimeout>|undefined
let duckUntil=0
function load(index:number):Voice{
 const end=()=>{
  if(active!==voice)return
  restUntil[index]=Date.now()+48000
  active=undefined
  voice.stop()
  positions[index]=0
  if(index===OPENING){introduced=true;return}
  sync()
 }
 const voice:Voice={index,level:0,volume:()=>{},start:()=>{},stop:()=>{}}
 if(web){
   const player=new Audio(Asset.fromModule(tracks[index]).uri)
   const remove=()=>{
     window.removeEventListener('pointerdown',retry)
     window.removeEventListener('keydown',retry)
   }
   const retry=()=>{
     if(active!==voice)return
     void player.play().then(remove).catch(()=>{
       if(active===voice){
        window.addEventListener('pointerdown',retry,{once:true})
        window.addEventListener('keydown',retry,{once:true})
       }
     })
   }
   player.volume=0
   player.onended=end
   player.onloadedmetadata=()=>{
     if(active===voice&&positions[index]>0&&positions[index]<player.duration-.1)player.currentTime=positions[index]
   }
   voice.start=retry
   voice.volume=v=>{player.volume=v}
   voice.stop=()=>{
     remove()
     player.onloadedmetadata=player.onended=null
     player.pause()
     if(player.currentTime>0)positions[index]=player.currentTime
     player.removeAttribute('src')
     player.load()
   }
 }else{
   const player=createAudioPlayer(tracks[index],{updateInterval:500})
   player.volume=0
   let resumed=false
   const sub=player.addListener('playbackStatusUpdate',s=>{
     if(s.didJustFinish)end()
     else if(!resumed&&s.isLoaded&&active===voice){
       resumed=true
       if(positions[index]>0&&positions[index]<s.duration-.1)void player.seekTo(positions[index]).catch(()=>{})
     }
   })
   voice.start=()=>player.play()
   voice.volume=v=>{player.volume=v}
   voice.stop=()=>{
     sub.remove()
     positions[index]=player.currentTime
     player.pause()
     player.remove()
   }
 }
 return voice
}
function smooth(){
 if(transition)return
 const update=()=>{
   if(tail){
     tail.level=Math.max(0,tail.level-.085)
     tail.volume(tail.level)
     if(tail.level<=0){tail.stop();tail=undefined}
   }
   const ducked=Date.now()<duckUntil
   const target=(quiet?.225:.39)*(ducked?.59:1)
   if(active){
     const v=active.level
     active.level=v>target?Math.max(target,v-.055):Math.min(target,v+(active.index===OPENING?.095:.016))
     active.volume(active.level)
   }
   if(!tail&&(!active||(!ducked&&active.level===target))){
     clearInterval(transition)
     transition=undefined
   }
 }
 transition=setInterval(update,32)
 update()
}
function stop(){
 clearInterval(transition)
 clearTimeout(delay)
 transition=undefined
 delay=undefined
 active?.stop()
 tail?.stop()
 active=tail=undefined
}
function sync(){
 clearTimeout(delay)
 if(!foreground){stop();return}
 if(active?.index===requested&&active){smooth();return}
 if(active){
   tail?.stop()
   tail=active
   active=undefined
 }
 if(requested!==undefined){
   const index=requested
   const wait=restUntil[index]-Date.now()
   if(index===OPENING&&introduced){smooth();return}
   if(wait>0)delay=setTimeout(sync,wait)
   else if(tail?.index===index){active=tail;tail=undefined}
   else{
     try{
       active=load(index)
       active.start()
     }catch{active?.stop();active=undefined}
   }
 }
 smooth()
}
export function scoreScene(index:number|undefined,enabled:boolean,soft=false){
 const next=index!==undefined&&tracks[index]!==undefined?index:undefined
 if(requested===OPENING&&(!enabled||next!==OPENING))introduced=true
 if(!enabled){requested=undefined;stop();return}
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
 duckUntil=Date.now()+380
 smooth()
}
