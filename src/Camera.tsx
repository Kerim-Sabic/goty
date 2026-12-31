import React,{useEffect} from 'react'
import {View} from 'react-native'
import Animated,{Easing,withTiming,useAnimatedStyle,useSharedValue} from 'react-native-reanimated'
import {fill,Pic,useScreen} from './ui'

// Camera coordinates are in display points in the shared game viewport.
export type Focus={x:number,y:number,side:number,art:string}
export function FlyInto({from,children}:{from?:Focus,children:React.ReactNode}){
 const {reduced,w,h}=useScreen()
 const position=useSharedValue(from?0:1)
 useEffect(()=>{
   if(from)position.value=withTiming(1,{duration:reduced?120:340,easing:Easing.out(Easing.cubic)})
 },[])
 const inner=useAnimatedStyle(()=>{
   const v=position.value
   return {opacity:reduced?.4+.6*v:.08+.92*v*v,transform:[{scale:reduced?1:.7+.3*v}]}
 })
 const top=useAnimatedStyle(()=>{
   const v=position.value
   return {opacity:reduced?0:Math.max(0,1-v*v*v),transform:[
     {translateX:((from?.x??0)-w*.5)*(1-v)},
     {translateY:((from?.y??0)-h*.5)*(1-v)},
     {scale:1+v*v*w*1.65/(from?.side||w)}]}
 })
 if(!from)return <>{children}</>
 return <View style={{flex:1}}>
  <Animated.View style={[fill,inner]}>{children}</Animated.View>
  {!reduced&&<Animated.View pointerEvents="none" style={[fill,{justifyContent:'center',alignItems:'center'},top]}>
   <Pic name={from.art} size={from.side}/>
  </Animated.View>}
 </View>
}
