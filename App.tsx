import './src/storage'
import {Game} from './src/Game'
import React,{useEffect,useState} from 'react'
import * as SplashScreen from 'expo-splash-screen'
import {useWindowDimensions,View,Platform,StatusBar} from 'react-native'
import {GestureHandlerRootView} from 'react-native-gesture-handler'
import {SafeAreaProvider,useSafeAreaInsets} from 'react-native-safe-area-context'
import {useFonts} from 'expo-font'
import {Screen,ink,center,Pic} from './src/ui'
import {Gate} from './design/Gate'

const native=Platform.OS!=='web'
if(native)void SplashScreen.preventAutoHideAsync().catch(()=>{})

export default function App(){
 const [ready,error]=useFonts({Bricolage:require('./assets/fonts/Bricolage.ttf'),Onest:require('./assets/fonts/Onest.ttf'),Black:require('./assets/fonts/Black.ttf')})
 // Stop waiting for optional fonts if the device stalls during asset loading.
 const [fallback,allow]=useState(false)
 const usable=ready||!!error||fallback
 useEffect(()=>{
   if(usable){if(native)SplashScreen.hide();return}
   const timer=setTimeout(()=>allow(true),1800)
   return ()=>clearTimeout(timer)
 },[usable])
 return <GestureHandlerRootView style={{flex:1,backgroundColor:ink}}>
  <StatusBar hidden/><SafeAreaProvider>{usable?<Stage/>:
    <View style={{flex:1,...center}}><Pic name="icons/hero" size={92}/></View>}
  </SafeAreaProvider>
 </GestureHandlerRootView>
}
function Stage(){
 const {width,height}=useWindowDimensions(),safe=useSafeAreaInsets()
 const h=height-safe.top-safe.bottom,w=Math.round(Math.min(width-safe.left-safe.right,Math.max(420,h*.615),650))
 const query=new URLSearchParams(Platform.OS==='web'?window.location.search:'')
 const study=!native&&['127.0.0.1','localhost','[::1]'].includes(window.location.hostname)&&query.has('gate')
 return <View nativeID="witlands-stage" style={{flex:1,...center,marginTop:safe.top,marginBottom:safe.bottom,marginLeft:safe.left,marginRight:safe.right}}>
  <Screen.Provider value={{w,h,reduced:true,large:query.has('large'),calm:false,tap:()=>{}}}>
   <View style={{width:study?w:width-safe.left-safe.right,height:h,overflow:'hidden',backgroundColor:ink}}>
    {study?<Gate query={query}/>:<Game availableWidth={width-safe.left-safe.right}/>}
   </View>
  </Screen.Provider>
 </View>
}
