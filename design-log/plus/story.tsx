// Private Metro entry for visual QA. No app imports this file. No storage or account access.
import React,{useState} from 'react'
import {registerRootComponent} from 'expo'
import {useFonts} from 'expo-font'
import {useWindowDimensions,Text} from 'react-native'
import {prepareRenderer} from '../../src/prepareRenderer'
import {Screen} from '../../src/ui'
import {init,reward,type Save} from '../../packages/game-core/progress'
import {type Locale} from '../../packages/game-core/common'

function Story(){
 const {width:w,height:h}=useWindowDimensions()
 const query=new URLSearchParams(window.location.search)
 const [label,route]=useState('')
 const [save,update]=useState<Save>(()=>{
  let s=init((query.get('locale')||'en') as Locale)
  s.owned=['plus-month']
  s.daily={'2027-02-09/nobody':0,'2027-02-08/nobody':92}
  for(const [i,score] of [31,0,65,44,76,83,100].entries()){
   s=reward(s,{game:'nobody',mode:'endless',score,day:'2027-02-0'+(i+1),ms:10000,seed:i})
  }
  return s
 })
 const [ready]=useFonts({Bricolage:require('../../assets/fonts/Bricolage.ttf'),Onest:require('../../assets/fonts/Onest.ttf'),Black:require('../../assets/fonts/Black.ttf')})
 if(!ready)return null
 const {Plus}=require('../../src/Plus') as typeof import('../../src/Plus')
 return <Screen.Provider value={{w,h,calm:true,reduced:true,large:query.has('large'),locale:save.locale,tap:()=>{}}}>
  {label?<Text testID="route">{label}</Text>:<Plus save={save} set={patch=>update(s=>({...s,...patch}))}
    archive={(game,day)=>route(game+'/'+day)} go={route}/>}
 </Screen.Provider>
}
prepareRenderer(()=>registerRootComponent(Story))
