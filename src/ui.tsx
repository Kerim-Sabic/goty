import React,{createContext,useContext,useRef} from 'react'
import {Animated, Platform, Image, Pressable, StyleSheet, Text, View, type TextStyle, type ViewStyle} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {translate} from './words'
import type {Locale} from '../packages/game-core/common'
import {art} from './art'
export const ink='#101A2B',gold='#FFC21A',white='#FFFFFF', well='#EEF3FA',coral='#FF5B4A',crimson='#C81E3A',mint='#17B890'
export const colors=[coral,'#6C4DF6',mint,'#1369C4','#F28C28','#A4DE02','#FF4F9A','#00A6C7']
export const row:ViewStyle={flexDirection:'row',alignItems:'center',justifyContent:'center'}
export const spread:ViewStyle={...row,justifyContent:'space-between'}
export const center:ViewStyle={alignItems:'center',justifyContent:'center'}
export const fill=StyleSheet.absoluteFill
export type UI={locale?:Locale,w:number,h:number,reduced:boolean,large:boolean,calm:boolean,tap:(key?:string)=>void}
export const Screen=createContext<UI>({w:390,h:844,large:false,calm:false,reduced:false,tap:()=>{}})
export const useScreen=()=>useContext(Screen)
export function T({children,verbatim=false,size=17,color=ink,title=false,style,lines,testID}:{
  children:React.ReactNode,verbatim?:boolean,size?:number,color?:string,title?:boolean,style?:TextStyle,lines?:number,testID?:string
}) {
  const {large,locale}=useScreen()
  if(locale&&!verbatim){
    if(typeof children==='string')children=translate(locale,children)
    else if(Array.isArray(children)&&children.every(v=>typeof v==='number'||typeof v==='string'))children=translate(locale,children.join(''))
  }
  const cyrillic=/[\u0400-\u04ff]/.test(String(children))
  const fontSize=Math.max(15,size)*(large?1.16:1)
  return <Text testID={testID} numberOfLines={lines} style={{fontSize,color,fontFamily:title?cyrillic?'Black':'Bricolage':'Onest',letterSpacing:title?-size*.032:0,textAlign:'center',fontVariant:['tabular-nums'],includeFontPadding:false,...style}}>{children}</Text>
}
export function Pic({name,size=36,style,fit='contain'}:{name:string,size?:number,style?:ViewStyle,fit?:'contain'|'cover'|'stretch'}){
  return <Image accessible={false} source={art[name]} resizeMode={fit} fadeDuration={0} style={{width:size,height:size,...style} as any}/>
}
export function Tap({onPress,children,style,label,disabled=false,testID,quiet=false,selected}:{onPress?:()=>void,children:React.ReactNode,style?:ViewStyle,label:string,disabled?:boolean,testID?:string,quiet?:boolean,selected?:boolean}){
  const {tap,reduced,locale}=useScreen()
  const shift=useRef(new Animated.Value(0)).current
  return <Pressable testID={testID} accessibilityRole="button" accessibilityState={{disabled,selected}}
    {...(Platform.OS==='web'&&selected!=null?{'aria-pressed':selected}:{})}
    accessibilityLabel={locale?translate(locale,label):label} disabled={disabled} onPressIn={()=>{
    if(!quiet)tap()
    if(!reduced)Animated.timing(shift,{toValue:5,duration:40,useNativeDriver:Platform.OS!=='web'}).start()
  }} onPressOut={()=>Animated.spring(shift,{toValue:0,speed:42,bounciness:7,useNativeDriver:Platform.OS!=='web'}).start()} onPress={onPress} style={({pressed})=>({opacity:disabled?.52:pressed&&reduced?.76:1,minHeight:44,minWidth:44, ...style})}>
    <Animated.View style={{alignSelf:'stretch',transform:[{translateY:shift}]}}>{children}</Animated.View>
  </Pressable>
}
export function CTA({label,accessibilityLabel,onPress,disabled,icon,style,testID,size=24}:{label:string,accessibilityLabel?:string,onPress?:()=>void,disabled?:boolean,icon?:string,style?:ViewStyle,testID?:string,size?:number}){
  return <Tap label={accessibilityLabel??label} style={style} onPress={onPress} disabled={disabled} testID={testID}>
    <View style={{borderColor:'#63370D',borderWidth:2,borderRadius:19,paddingBottom:5,backgroundColor:'#D99400'}}>
      <LinearGradient colors={['#FFE580',gold,gold]} style={{...row,minHeight:55,borderRadius:16,paddingVertical:8,paddingHorizontal:12,borderWidth:2,borderColor:'#FFE88E',gap:9}}>
        {icon&&<Pic name={icon} size={31}/>}<T title size={size} style={{flexShrink:1}}>{label}</T>
      </LinearGradient>
    </View>
  </Tap>
}
export const skies={noon:['#2189DC','#77D7FD','#C7EDFF','#59B8EA'],dawn:['#4477B2','#EEA987','#FFEFC6','#78B5DA'],golden:['#3683B5','#FFB869','#FFF1C6','#EB9073'],night:['#07152F','#17407A','#266397','#183760']} as const
export function Sky({phase='noon'}:{phase?:keyof typeof skies}){
 const {w,h}=useScreen()
 return <LinearGradient colors={skies[phase]} locations={[0,.29,.72,1]} style={{...fill,overflow:'hidden'}} pointerEvents="none">
   {[[.15,-.29,.7],[.04,.65,.55],[.25,.74,.56],[.44,-.46,.67],[.51,.64,.76],[.67,-.28,.78],[.73,.5,.83],[.85,-.16,.65]].map(([y,x,u],i)=>
     <Pic key={i} name={'icons/cloud'+i%3} size={w*u} style={{position:'absolute',top:y*h,height:w*u*.6,left:x*w,opacity:phase==='night'?.22:i%2?.53:.8}}/>)}
   {[.22,.28,.35,.82,.76].map((x,i)=><Pic name="icons/bird" size={i%2?16:25} key={x} style={{position:'absolute',left:w*x,top:(i>2?.185:.266)*h+(i%2)*12,transform:[{rotate:i%2?'-16deg':'12deg'}]}}/>)}
 </LinearGradient>
}
