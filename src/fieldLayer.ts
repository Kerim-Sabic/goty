import {nextField,type FieldEvent} from './fieldScore'

export type FieldVoice={stop:()=>void,level:(gain:number)=>void}
export type FieldStart=(event:FieldEvent,gain:number,started:()=>void)=>FieldVoice

// An environmental event owns one voice. Do not advance history at schedule
// time. A muted sequence, missed decode or abandoned visit has no audible take.
export function createFieldLayer(start:FieldStart){
 let previous:FieldEvent|undefined,voice:FieldVoice|undefined
 let location:number|undefined,night=false,gain=0
 let timer:ReturnType<typeof setTimeout>|undefined
 let epoch=0
 function schedule(token:number){
   if(token!==epoch||location===undefined||gain===0)return
   const event=nextField(location,night,false,(Math.random()*2**32)>>>0,previous)
   if(!event)return
   timer=setTimeout(()=>{
     if(token!==epoch)return
     voice?.stop()
     let resolved=false
     function settle(ok:boolean){
       if(resolved||token!==epoch)return
       resolved=true
       clearTimeout(timer)
       if(ok)previous=event
       schedule(token)
     }
     // A missing decoder must never leave a permanently silent realm or
     // start a delayed event in the next scene.
     timer=setTimeout(()=>{voice?.stop();voice=undefined;settle(false)},3000)
     try{voice=start(event,gain,()=>settle(true))}
     catch{settle(false)}
   },event.delayMs)
 }
 return (world:number|undefined,dark:boolean,level:number)=>{
   const next=level>0?world:undefined
   gain=level
   if(location===next&&dark===night){
     voice?.level(gain)
     return
   }
   ++epoch
   clearTimeout(timer)
   voice?.stop()
   voice=undefined
   location=next;night=dark
   schedule(epoch)
 }
}
