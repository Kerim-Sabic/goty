import React,{createContext,useContext,useRef} from 'react'
import {Animated, Platform, Image, Pressable, StyleSheet, Text, View, type TextStyle, type ViewStyle} from 'react-native'
import {Asset} from 'expo-asset'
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
export type UI={locale?:Locale,navigationLocale?:Locale,w:number,h:number,reduced:boolean,large:boolean,calm:boolean,tap:(key?:string,rate?:number,step?:number)=>void}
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
// The same bundled controls mount on every tab. Store URL strings only.
const controlUrls=new Map<number,string>()
function controlUrl(source:number){
  let url=controlUrls.get(source)
  if(!url){url=Asset.fromModule(source).uri;controlUrls.set(source,url)}
  return url
}
export function Pic({name,size=36,style,fit='contain'}:{name:string,size?:number,style?:ViewStyle,fit?:'contain'|'cover'|'stretch'}){
  if(Platform.OS==='web'&&art[name]&&(name.startsWith('controls/')||name.startsWith('icons/')||name==='games/locked')){
    return <View key={name} {...{dataSet:{witlandsPending:name}}} style={{width:size,height:size,overflow:'hidden',...style}}>
      <img alt="" draggable={false} src={controlUrl(art[name])}
        onLoad={event=>event.currentTarget.parentElement?.removeAttribute('data-witlands-pending')}
        onError={event=>{event.currentTarget.style.visibility='hidden'}}
        style={{position:'absolute',inset:0,width:'100%',height:'100%',objectFit:fit==='stretch'?'fill':fit,pointerEvents:'none'}}/>
    </View>
  }
  return <Image accessible={false} source={art[name]} resizeMode={fit} fadeDuration={0} style={{width:size,height:size,...style} as any}/>
}
// Single-piece castings keep their fasteners and bevels at game-specific aspect ratios.
export type Casting='stone-bone'|'stone-gold'|'tile-ivory'|'tile-gold'|'key-ivory'|'key-gold'|'key-amethyst'|'key-slate'|'answer-ruby'|'answer-ocean'
export function CastingFace({name}:{name:Casting}){
 return <View pointerEvents="none" style={fill}>
  <Image accessible={false} source={art['controls/'+name]} resizeMode="stretch" fadeDuration={0} style={{width:'100%',height:'100%'}}/>
 </View>
}
export type ButtonTone='gold'|'blue'|'slate'|'danger'|'disabled'
// The lettering must work even if a button texture never arrives. Paint a
// slightly inset core behind all three slices so it stays inside the bevel.
const buttonBases:Record<ButtonTone,string>={
 gold:'#FFCA38',blue:'#233E65',slate:'#2D4359',danger:'#922E44',disabled:'#ADBFCE',
}
// Forged hardware is lit in Blender with the same sky as the island props.
// Keep the two end caps at full resolution. Only the undecorated middle
// scales horizontally, including at larger accessibility text sizes.
export function ButtonSurface({tone='blue',primary=false}:{tone?:ButtonTone,primary?:boolean}){
 const name=primary&&tone==='gold'?'wing-gold':'bar-'+tone
 const source=art['controls/'+name]
 const edge=primary?28:19
 // Paint the same three slices directly in their clipping boxes on web.
 // A 9-unit casting has one cap on each end and seven stretchable units.
 if(Platform.OS==='web'){
   const paint:React.CSSProperties={backgroundImage:'url("'+controlUrl(source)+'")',backgroundRepeat:'no-repeat'}
   const cap={...paint,width:'22%',maxWidth:edge,backgroundSize:'900% 100%'}
   const base:React.CSSProperties&{'--face':string}={'--face':buttonBases[tone]}
   return <div className="witlands-button" aria-hidden style={{...base,position:'absolute',inset:0,display:'flex',pointerEvents:'none'}}>
     <div style={cap}/>
     <div style={{...paint,flex:1,margin:'0 -0.65px',backgroundPosition:'center',backgroundSize:'128.5714% 100%'}}/>
     <div style={{...cap,backgroundPosition:'right'}}/>
   </div>
 }
 return <View pointerEvents="none" style={{...fill,flexDirection:'row'}}>
   <View style={{width:'22%',maxWidth:edge,overflow:'hidden'}}>
    <Image accessible={false} source={source} resizeMode="stretch" fadeDuration={0}
     style={{position:'absolute',left:0,top:0,width:'900%',height:'100%'}}/>
   </View>
   <View style={{flex:1,marginHorizontal:-.65,overflow:'hidden'}}>
    <Image accessible={false} source={source} resizeMode="stretch" fadeDuration={0}
     style={{position:'absolute',left:'-14.2857%',top:0,width:'128.5714%',height:'100%'}}/>
   </View>
   <View style={{width:'22%',maxWidth:edge,overflow:'hidden'}}>
    <Image accessible={false} source={source} resizeMode="stretch" fadeDuration={0}
     style={{position:'absolute',right:0,top:0,width:'900%',height:'100%'}}/>
   </View>
 </View>
}
export function IconFace({size=42,active=false,children}:{size?:number,active?:boolean,children?:React.ReactNode}){
 return <View pointerEvents="none" style={{...center,alignSelf:'center',width:size,height:size}}>
  <Pic name={active?'controls/coin-gold':'controls/coin-blue'} size={size} style={{position:'absolute'}}/>
  <View style={{...center,paddingBottom:size*.075}}>{children}</View>
 </View>
}
export function ArrowFace({forward=false,size=42}:{forward?:boolean,size?:number}){
 return <IconFace size={size}>
  <Pic name="icons/back" size={size*.71} style={{transform:[{rotate:forward?'180deg':'0deg'}]}}/>
 </IconFace>
}
type TapProps={face?:ButtonTone,onPress?:()=>void,onFocus?:()=>void,children:React.ReactNode,style?:ViewStyle,label:string,
 disabled?:boolean,testID?:string,quiet?:boolean,feedback?:'back'|'tab'|'confirm',selected?:boolean,raised?:boolean,hint?:string,verbatim?:boolean}
const native=Platform.OS!=='web'
export function Tap({face,onPress,onFocus,children,style,label,disabled=false,testID,quiet=false,feedback,selected,raised,hint,verbatim}:TapProps){
  const {tap,reduced,calm,locale,navigationLocale}=useScreen()
  const lang=locale??(label==='Back'?navigationLocale:undefined)
  const value=useRef<Animated.Value|null>(null)
  const shift=value.current??(value.current=new Animated.Value(0))
  const still=reduced||calm
  const depth=feedback==='tab'?0:raised?2.5:1
  const press=()=>{
    if(!quiet&&feedback!=='confirm')tap(feedback==='back'?'back':'button')
    if(!still&&depth)Animated.timing(shift,{toValue:depth,duration:raised?70:60,useNativeDriver:native}).start()
  }
  const release=()=>{
    if(!still&&depth)Animated.timing(shift,{toValue:0,duration:raised?135:105,useNativeDriver:native}).start()
    else shift.setValue(0)
  }
  const shaped=raised||!!face
  // Leave the target still while the crown descends. Shorten the visible
  // lip on compression and keep the bottom edge fixed.
  return <Pressable testID={testID} accessibilityRole="button" accessibilityState={{disabled,selected}} android_disableSound
    {...(Platform.OS==='web'&&selected!=null?{'aria-pressed':selected}:{})}
    accessibilityHint={hint} accessibilityLabel={lang&&!verbatim?translate(lang,label):label} disabled={disabled}
    onFocus={onFocus} onPressIn={press} onPressOut={release} onPress={()=>{if(!quiet&&feedback==='confirm')tap('button');onPress?.()}}
    style={({pressed})=>({minHeight:44,minWidth:44,...(shaped?{...center,borderRadius:raised?19:12}:{}),
      opacity:disabled&&!raised?.66:pressed?(still?.74:raised?.97:.84):1,...style})}>
    {shaped&&<Animated.View pointerEvents="none" style={{...fill,transform:still?undefined:[
     {translateY:shift.interpolate({inputRange:[0,depth||1],outputRange:[0,depth*.5]})},
     {scaleY:shift.interpolate({inputRange:[0,depth||1],outputRange:[1,1-depth/(raised?64:44)]})}]}}>
     <ButtonSurface tone={disabled?raised?'disabled':'slate':face??'gold'} primary={raised}/>
    </Animated.View>}
    <Animated.View style={{alignSelf:'stretch',...(shaped?{...center,paddingBottom:raised?4:3}:{}),
     transform:disabled||still?undefined:[{translateY:shift}]}}>{children}</Animated.View>
  </Pressable>
}
export function CTA({label,accessibilityLabel,onPress,disabled,icon,style,testID,size=24,quiet}:{quiet?:boolean,label:string,accessibilityLabel?:string,onPress?:()=>void,disabled?:boolean,icon?:string,style?:ViewStyle,testID?:string,size?:number}){
  return <Tap raised quiet={quiet} feedback={testID&&/^(shop-action|restore|dominion-bundle)$/.test(testID)?'confirm':undefined} label={accessibilityLabel??label} style={{minHeight:64,...style}} onPress={onPress} disabled={disabled} testID={testID}>
    <View style={{...row,paddingVertical:8,paddingHorizontal:24,gap:7,width:'100%'}}>
      {icon&&<Pic name={icon} size={31} style={disabled?{opacity:.65}:undefined}/>}
      <T title size={size} color={disabled?'#193049':ink} style={{flexShrink:1,textShadowColor:disabled?'#B5C7D555':'#FFF3AED9',textShadowOffset:{width:0,height:1.2},textShadowRadius:0}}>{label}</T>
    </View>
  </Tap>
}
export const skies={noon:['#2189DC','#77D7FD','#C7EDFF','#59B8EA'],dawn:['#4477B2','#EEA987','#FFEFC6','#78B5DA'],golden:['#3683B5','#FFB869','#FFF1C6','#EB9073'],night:['#07152F','#17407A','#266397','#183760']} as const
export function Sky({phase='noon',breeze}:{phase?:keyof typeof skies,breeze?:Animated.Value}){
 const {w,h}=useScreen()
 const layers=[
   [[.03,.57,.59],[.146,-.17,.51],[.20,.3,.28],[.61,-.32,.62],[.63,.45,.68]],
   [[.16,.7,.72],[.3,-.47,.69],[.54,.73,.5],[.68,-.24,.86],[.716,.37,.9],[.79,-.5,1.05]]
 ]
 return <LinearGradient colors={skies[phase]} locations={[0,.29,.72,1]} style={{...fill,overflow:'hidden'}} pointerEvents="none">
  {layers.map((layer,k)=><Animated.View key={k} style={{...fill,opacity:k?.95:.61,
   transform:breeze?[{translateX:Animated.multiply(breeze,k?1:.35)}]:undefined}}>
   {layer.map(([y,x,u],i)=><Pic key={i} name={'realm/sky/cloud-'+phase+'-'+(i+k)%3}
      size={w*u} style={{position:'absolute',top:y*h-w*u*.14,height:w*u*.6,left:x*w}}/>)}
  </Animated.View>)}
  {phase!=='night'&&[.24,.29,.36].map((x,i)=><Pic name="icons/bird" size={i===1?20:15} key={x} style={{position:'absolute',left:w*x,top:.241*h+(i%2)*10,transform:[{rotate:i%2?'-16deg':'12deg'}]}}/>)}
 </LinearGradient>
}
