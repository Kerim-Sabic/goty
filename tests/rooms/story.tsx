// Isolated Metro entry, never imported by the app. No user, network or save changes.
import React from 'react'
import {useWindowDimensions,Text} from 'react-native'
import {registerRootComponent} from 'expo'
import {useFonts} from 'expo-font'
import {prepareRenderer} from '../../src/prepareRenderer'
import {init} from '../../packages/game-core/progress'
import {Screen} from '../../src/ui'
import type {Locale} from '../../packages/game-core/common'

function Story(){
 const {width:w,height:h}=useWindowDimensions()
 const [exit,go]=React.useState('')
 const [ready]=useFonts({Bricolage:require('../../assets/fonts/Bricolage.ttf'),Onest:require('../../assets/fonts/Onest.ttf'),Black:require('../../assets/fonts/Black.ttf')})
 if(!ready)return null
 const q=new URLSearchParams(window.location.search),locale=q.get('locale') as Locale
 const {Rooms}=require('../../src/Rooms') as typeof import('../../src/Rooms')
 return <Screen.Provider value={{w,h,locale,reduced:true,calm:false,large:q.has('large'),tap:()=>{}}}>
  {exit?<Text testID="exit">{exit}</Text>:<Rooms owner="fixture" save={init(locale)} set={()=>{throw Error('No rewards')}} initial="scale" code={q.get('room')??undefined} go={go}/>}
 </Screen.Provider>
}
prepareRenderer(()=>registerRootComponent(Story))
