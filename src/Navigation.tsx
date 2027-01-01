import React,{useEffect,useRef} from 'react'
import {View,Animated,Easing,Platform} from 'react-native'
import {useScreen,Pic,T,Tap,ink,fill,white,center} from './ui'

export type TabsProps={compact?:boolean,current?:string,reselect?:boolean,go?:(page:string)=>void}
const sections=['Map','Play','Crew','Hero'] as const
const web=Platform.OS==='web'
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
export function Tabs({current='Map',go,reselect=false,compact=false}:TabsProps){
 const {h,w,large,tap}=useScreen(),short=h<740,small=w<355
 const iconArea=compact?22:short?32:41
 const line=compact?20:large?24:20
 const bottom=compact?2:short?5:8
 // The entire seat is a touch target. The title and the rail never move.
 const height=iconArea+line+bottom+(compact?4:short?7:8)
 return <View testID="navigation" style={{height,width:'100%',flexDirection:'row',backgroundColor:'#0B1E35'}}>
   <View pointerEvents="none" style={fill}><Pic name="controls/dock-pier" size={w} style={{height}} fit="stretch"/></View>
   {sections.map(tab=>{
     const active=current===tab
     return <Tap key={tab} feedback="tab" quiet testID={'tab-'+tab} label={tab} selected={active}
       style={{width:'25%',height,borderRadius:14}} onPress={()=>{if(go&&(!active||reselect)){tap('nav-'+tab.toLowerCase());go(tab)}}}>
      <View pointerEvents="none" style={{...center,height,paddingBottom:bottom,justifyContent:'flex-end'}}>
       {active&&<Pic name="controls/dock-lantern" size={w/4} style={{position:'absolute',height,bottom:0}} fit="stretch"/>}
       <View style={{...center,width:w/4,height:iconArea}}>
        <Icon name={tab} active={active} size={(compact?22:short?32:42)+(active?2:0)} lift={2}/>
       </View>
       <T title size={small?15:16} color={active?'#FFE179':white} style={{lineHeight:line,textShadowColor:ink,textShadowOffset:{width:0,height:1.4},textShadowRadius:2}}>{tab}</T>
      </View>
     </Tap>
   })}
 </View>
}
