import {Platform} from 'react-native'
const id='witlands-daily'
export async function reminder(enable:boolean):Promise<boolean>{
 if(Platform.OS==='web')return false
 const N=await import('expo-notifications')
 await N.cancelScheduledNotificationAsync(id)
 if(!enable)return false
 if(Platform.OS==='android')await N.setNotificationChannelAsync(id,{name:'Daily puzzle',importance:N.AndroidImportance.DEFAULT})
 const state=await N.requestPermissionsAsync()
 if(!state.granted)return false
 await N.scheduleNotificationAsync({identifier:id,content:{title:'Witlands',body:'A fresh set of puzzles is ready.'},
   trigger:{type:N.SchedulableTriggerInputTypes.DAILY,hour:17,minute:0,channelId:id}})
 return true
}
