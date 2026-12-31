import React,{useEffect,useRef} from 'react'
import {View,Animated,Easing,Platform} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {useScreen,Pic,T,Tap,ink,fill,white,center} from './ui'

export type TabsProps={current?:string,go?:(page:string)=>void}
const sections=['Map','Play','Crew','Hero'] as const
const web=Platform.OS==='web'
type Direction='pier'|'float'|'compass'|'banner'|'case'
function Icon({name,active,size,lift}:{name:string,active:boolean,size:number,lift:number}){
 const {reduced,calm}=useScreen()
 const t=useRef(new Animated.Value(active&&!reduced&&!calm?0:1)).current
 useEffect(()=>{
  if(!active||reduced||calm){t.setValue(1);return}
  const motion=Animated.timing(t,{toValue:1,duration:196,easing:Easing.out(Easing.cubic),useNativeDriver:!web})
  motion.start()
  return ()=>motion.stop()
 },[active,calm,reduced])
 return <Animated.View testID={'tab-icon-'+name} style={{transform:active?[
    {translateY:t.interpolate({inputRange:[0,.7,1],outputRange:[0,-lift-.45,-lift]})},
    {scale:t.interpolate({inputRange:[0,.76,1],outputRange:[.94,1.016,1]})}]:[]}}>
   <Pic name={'controls/dock-'+name.toLowerCase()} size={size}/>
 </Animated.View>
}
export function Tabs({current='Map',go}:TabsProps){
 const {h,w,large}=useScreen(),short=h<740,small=w<355
 const kind=(web?new URLSearchParams(window.location.search).get('dock')||'pier':'pier') as Direction
 const floating=kind==='float',dial=kind==='compass',ribbon=kind==='banner',shell=kind==='case'
 const border=shell?(small?4:12):floating?4:0
 const iconArea=(short?32:41)+(dial?6:0)
 const bottom=short?5:shell?10:9
 const height=iconArea+(large?24:20)+bottom+(short?4:6)
 return <View style={{backgroundColor:'#091A32',paddingHorizontal:border,paddingBottom:shell||floating?4:0}}>
  <View testID="navigation" style={{flexDirection:'row',width:'100%',height}}>
   {kind==='pier'||shell?<Pic name={'controls/dock-'+kind} size={w-border*2} fit="stretch" style={{position:'absolute',height}}/>:
    <LinearGradient style={fill} colors={ribbon?['#FFEDB0','#905321','#182E4D','#091A32']:['#122E4C','#07172B','#091A32','#091A32']} locations={[0,.036,.13,1]}/>}
   {sections.map((tab,i)=>{
     const active=current===tab,iconSize=(short?32:42)+(active?2:0)-(dial?2:0)
     const seatWidth=w/4-border/2
     const face=floating?active?'afloat':'float':active?ribbon?'banner':shell?'shell':dial?'':'lantern':''
     return <Tap key={tab} feedback="tab" testID={'tab-'+tab} label={tab} selected={active} style={{width:'25%',height,borderRadius:14}}
      onPress={()=>{if(!active)go?.(tab)}}>
      <View pointerEvents="none" style={{...center,height,paddingBottom:bottom,justifyContent:'flex-end'}}>
       {face!==''&&<Pic name={'controls/dock-'+face} size={seatWidth} style={{position:'absolute',height:height+(ribbon?7:0),bottom:0}} fit="stretch"/>}
       <View style={{...center,width:seatWidth,height:iconArea}}>
        {dial&&<Pic name={'controls/dock-'+(active?'compass':'seal')} size={iconArea+10} style={{position:'absolute',top:active?-8:-6}}/>}
        <Icon name={tab} active={active} size={iconSize} lift={ribbon?1:2}/>
       </View>
       <T title size={16} color={active?'#FFE179':white} style={{lineHeight:large?24:20,textShadowColor:ink,textShadowOffset:{width:0,height:1.4},textShadowRadius:2}}>{tab}</T>
      </View>
     </Tap>
   })}
  </View>
 </View>
}
