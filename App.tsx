import './src/storage'
import {Game} from './src/Game'
import React from 'react'
import {useWindowDimensions,View,Platform,StatusBar} from 'react-native'
import {GestureHandlerRootView} from 'react-native-gesture-handler'
import {SafeAreaProvider,useSafeAreaInsets} from 'react-native-safe-area-context'
import {useFonts} from 'expo-font'
import {Screen,ink,center,fill,Sky} from './src/ui'
import {Gate} from './design/Gate'

export default function App(){
 const [ready,error]=useFonts({Bricolage:require('./assets/fonts/Bricolage.ttf'),Onest:require('./assets/fonts/Onest.ttf'),Black:require('./assets/fonts/Black.ttf')})
 // A failed optional typeface must never prevent play with the platform font.
 return <GestureHandlerRootView style={{flex:1,backgroundColor:ink}}><StatusBar hidden/><SafeAreaProvider>{(ready||!!error)&&<Stage/>}</SafeAreaProvider></GestureHandlerRootView>
}
function Stage(){
 const {width,height}=useWindowDimensions(),safe=useSafeAreaInsets()
 const h=height-safe.top-safe.bottom,w=Math.round(Math.min(width-safe.left-safe.right,Math.max(420,h*.615),650))
 const query=new URLSearchParams(Platform.OS==='web'?window.location.search:'')
 return <View style={{flex:1,...center,marginTop:safe.top,marginBottom:safe.bottom}}>
  <Screen.Provider value={{w,h,reduced:true,large:query.has('large'),calm:false,tap:()=>{}}}>
   <View style={{width:query.has('gate')?w:width-safe.left-safe.right,height:h,overflow:'hidden',backgroundColor:ink}}>
    {query.has('gate')?<Gate query={query}/>:<Game availableWidth={width-safe.left-safe.right}/>}
   </View>
  </Screen.Provider>
 </View>
}
