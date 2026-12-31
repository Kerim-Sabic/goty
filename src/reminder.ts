import {translate} from './words'
import type {Locale} from '../packages/game-core/common'
import {Platform} from 'react-native'

const id='witlands-daily'
type Intent={enable:boolean,locale:Locale}
let latest:Intent|undefined
let tail:Promise<unknown>=Promise.resolve()

// One OS identifier, one writer. A newer choice can suppress a delayed
// permission result. If the system is already scheduling, its replacement
// must cancel after the old write actually finishes.
export function reminder(enable:boolean,locale:Locale='en',prompt=true):Promise<boolean|undefined>{
 const intent:Intent={enable,locale}
 latest=intent
 const current=()=>latest===intent
 async function apply(){
   if(!current())return
   if(Platform.OS==='web')return false
   const N=await import('expo-notifications')
   if(!current())return
   await N.cancelScheduledNotificationAsync(id)
   if(!current()||!enable)return false
   if(Platform.OS==='android'){
     await N.setNotificationChannelAsync(id,{name:translate(intent.locale,'Daily puzzle'),importance:N.AndroidImportance.DEFAULT})
   }
   if(!current())return
   const state=prompt?await N.requestPermissionsAsync():await N.getPermissionsAsync()
   if(!current()||!state.granted)return false
   while(current()){
     const language=intent.locale
     await N.scheduleNotificationAsync({identifier:id,content:{title:'Witlands',body:translate(language,'A fresh set of puzzles is ready.')},
       trigger:{type:N.SchedulableTriggerInputTypes.DAILY,hour:17,minute:0,channelId:id}})
     if(!current()||language===intent.locale)return true
     await N.cancelScheduledNotificationAsync(id)
   }
 }
 // A superseded operation has no authority to update a switch or status.
 const result=tail.then(apply).then(value=>current()?value:undefined,error=>{
   if(current())throw error
   return undefined
 }).finally(()=>{if(current())latest=undefined})
 tail=result.catch(()=>undefined)
 return result
}

export async function reminderLanguage(enabled:boolean,locale:Locale){
 if(latest){
   if(latest.enable)latest.locale=locale
   return
 }
 if(enabled)return reminder(true,locale,false)
}
