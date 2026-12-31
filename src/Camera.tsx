import React,{useEffect} from 'react'
import {View} from 'react-native'
import Animated,{Easing,withTiming,useAnimatedStyle,useSharedValue} from 'react-native-reanimated'
import {fill,Pic,useScreen} from './ui'
import {Frame} from './Motion'

// Camera coordinates are in display points in the shared game viewport.
export type Focus={x:number,y:number,side:number,art:string,frame?:number}
export function FlyInto({from,children}:{from?:Focus,children:React.ReactNode}){
 const {reduced,calm,w,h}=useScreen()
 const still=reduced||calm
 const position=useSharedValue(from&&!still?0:1)
 useEffect(()=>{
   if(!from||still){position.value=1;return}
   position.value=withTiming(1,{duration:360,easing:Easing.inOut(Easing.quad)})
 },[still,!!from])
 const inner=useAnimatedStyle(()=>{
   const v=position.value
   return {opacity:still?1:.12+.88*v,transform:[{scale:still?1:.84+.16*v}]}
 })
 const top=useAnimatedStyle(()=>{
   const v=position.value
   return {opacity:still?0:Math.min(1,(1-v)*1.7),transform:[
     {translateX:((from?.x??0)-w*.5)*(1-v)},
     {translateY:((from?.y??0)-(from?.side??0)*.10-h*.5)*(1-v)},
     {scale:1+v*v*w*1.65/(from?.side||w)}]}
 })
 if(!from)return <>{children}</>
 return <View style={{flex:1}}>
  <Animated.View style={[fill,inner]}>{children}</Animated.View>
  {!still&&<Animated.View pointerEvents="none" testID="dive-landmark"
    style={[{position:'absolute',left:(w-from.side)*.5,top:(h-from.side)*.5,width:from.side,height:from.side},top]}>
   {from.frame==null?<Pic name={from.art} size={from.side}/>:<Frame name={from.art} index={from.frame} rows={2} size={from.side}/>}
  </Animated.View>}
 </View>
}
