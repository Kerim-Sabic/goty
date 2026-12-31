import {useSyncExternalStore} from 'react'
import {AppState} from 'react-native'

// Local wall time drives atmosphere only. The server keeps its own UTC clock.
export function dayPhase(hour:number){
 return hour<5||hour>=21?'night':hour<8?'dawn':hour<17?'noon':'golden'
}
const read=()=>dayPhase(new Date().getHours())
const listeners=new Set<()=>void>()
let timer:ReturnType<typeof setTimeout>|undefined
let changes:ReturnType<typeof AppState.addEventListener>|undefined

function reschedule(){
 clearTimeout(timer)
 if(AppState.currentState==='background'||AppState.currentState==='inactive')return
 for(const notify of listeners)notify()
 // Recheck at the next clock hour, even if a time zone or DST changes.
 const now=new Date()
 timer=setTimeout(reschedule,3600000-((now.getMinutes()*60+now.getSeconds())*1000+now.getMilliseconds())+10)
}
function listen(notify:()=>void){
 listeners.add(notify)
 if(listeners.size===1){
   changes=AppState.addEventListener('change',reschedule)
   reschedule()
 }
 return ()=>{
   listeners.delete(notify)
   if(!listeners.size){
     changes?.remove()
     changes=undefined
     clearTimeout(timer)
   }
 }
}
export const useDayPhase=()=>useSyncExternalStore(listen,read,read)
