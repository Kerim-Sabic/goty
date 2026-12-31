import {translate} from './words'
import type {Locale} from '../packages/game-core/common'
import {Platform} from 'react-native'
const id='witlands-daily'
export async function reminder(enable:boolean,locale:Locale='en'):Promise<boolean>{
 if(Platform.OS==='web')return false
 const N=await import('expo-notifications')
 await N.cancelScheduledNotificationAsync(id)
 if(!enable)return false
 if(Platform.OS==='android')await N.setNotificationChannelAsync(id,{name:translate(locale,'Daily puzzle'),importance:N.AndroidImportance.DEFAULT})
 const state=await N.requestPermissionsAsync()
 if(!state.granted)return false
 await N.scheduleNotificationAsync({identifier:id,content:{title:'Witlands',body:translate(locale,'A fresh set of puzzles is ready.')},
   trigger:{type:N.SchedulableTriggerInputTypes.DAILY,hour:17,minute:0,channelId:id}})
 return true
}
