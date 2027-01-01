import {fieldFocus,fieldSpacingMs,nextField,type FieldEvent,type FieldFocus} from './fieldScore.ts'

export type FieldVoice={stop:()=>void,level:(gain:number,focus:FieldFocus)=>void}
export type FieldStart=(event:FieldEvent,gain:number,started:()=>void,focus:FieldFocus)=>FieldVoice

// A single environmental voice lives outside the effects switch. Capture
// history when sound starts, never for a failed load or a cancelled timer.
export function createFieldLayer(start:FieldStart,now=()=>performance.now()){
 const history=new Map<number,FieldEvent>()
 let voice:FieldVoice|undefined,location:number|undefined,night=false,gain=0
 let focus=fieldFocus(0,0,1,false),camera:number|undefined
 let timer:ReturnType<typeof setTimeout>|undefined
 let epoch=0,lastStart=-Infinity
 const neutral=fieldFocus(0,0,1,false)
 const view=()=>camera===location?focus:neutral
 function schedule(token:number,arrival:boolean){
   if(token!==epoch||location===undefined||gain===0)return
   const world=location,seed=(Math.random()*2**32)>>>0
   const pick=()=>nextField(world,night,false,seed,history.get(world),arrival,view().inhabited)
   const plan=pick()
   if(!plan)return
   const delay=Math.max(plan.delayMs,Math.ceil(fieldSpacingMs-(now()-lastStart)))
   timer=setTimeout(()=>{
     if(token!==epoch)return
     // A bridge or building can finish while we wait. Retain the same roll.
     const event=pick()??plan
     voice?.stop()
     let resolved=false
     function settle(ok:boolean){
       if(resolved||token!==epoch)return
       resolved=true
       clearTimeout(timer)
       if(ok){
         lastStart=now()
         history.set(world,event)
       }
       schedule(token,false)
     }
     timer=setTimeout(()=>{voice?.stop();voice=undefined;settle(false)},3000)
     try{voice=start(event,gain,()=>settle(true),view())}
     catch{settle(false)}
   },delay)
 }
 function scene(world:number|undefined,dark:boolean,level:number){
   const next=level>0?world:undefined
   gain=level
   if(location===next&&dark===night){
     voice?.level(gain,view())
     return
   }
   ++epoch
   clearTimeout(timer)
   voice?.stop()
   voice=undefined
   location=next;night=dark
   schedule(epoch,true)
 }
 scene.position=(world:number,next:FieldFocus)=>{
   camera=world
   focus=next
   if(location===world)voice?.level(gain,next)
 }
 return scene
}
