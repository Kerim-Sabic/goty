import React,{createContext,useContext,useRef} from 'react'
import {Animated, Easing, Platform, Image, Pressable, StyleSheet, Text, View, type TextStyle, type ViewStyle} from 'react-native'
import {Asset} from 'expo-asset'
import {LinearGradient} from 'expo-linear-gradient'
import {translate} from './words'
import type {Locale} from '../packages/game-core/common'
import {Mark} from './Mark'
import {art} from './art'
import {actionSound,type ActionFeedback} from './actionFeedback'
export const ink='#101A2B',gold='#FFC21A',white='#FFFFFF', well='#EEF3FA',coral='#FF5B4A',crimson='#C81E3A',mint='#17B890'
export const colors=[coral,'#6C4DF6',mint,'#1369C4','#F28C28','#A4DE02','#FF4F9A','#00A6C7']
export const row:ViewStyle={flexDirection:'row',alignItems:'center',justifyContent:'center'}
export const spread:ViewStyle={...row,justifyContent:'space-between'}
export const center:ViewStyle={alignItems:'center',justifyContent:'center'}
export const fill=StyleSheet.absoluteFill
export type UI={connectionHint?:string,dockPosition?:Animated.Value,locale?:Locale,navigationLocale?:Locale,w:number,h:number,reduced:boolean,large:boolean,calm:boolean,tap:(key?:string,rate?:number,step?:number)=>void}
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
export function Pic({name,size=36,style,fit='contain',onLoad}:{name:string,onLoad?:()=>void,size?:number,style?:ViewStyle,fit?:'contain'|'cover'|'stretch'}){
  if(name==='icons/scout'||name==='icons/banner'||name==='icons/gold'){
   return <Mark name={name==='icons/scout'?'scout':name==='icons/banner'?'banner':'gold'} size={size} style={style}/>
 }
 if(name==='icons/back')return <View pointerEvents="none" style={{...center,width:size,height:size,...style}}>
   <View style={{width:size*.4,height:size*.4,borderColor:'#C3D8EC',borderRadius:1,
    borderLeftWidth:2.4,borderBottomWidth:2.4,transform:[{rotate:'45deg'}]}}/>
 </View>
 if(name==='icons/gear')return <Mark name="gear" size={size*.85} style={style}/>
 if(name==='ui/play')return <Mark name="playInk" size={size*.76} style={style}/>
 if(name==='ui/share')return <Mark name="share" size={size} style={style}/>
 if(name==='ui/war')return <Mark name="war" size={size} style={style}/>
 if(Platform.OS==='web'&&art[name]&&(name.startsWith('controls/')||name.startsWith('icons/')||name==='games/locked')){
    return <View key={name} {...{dataSet:{witlandsPending:name}}} style={{width:size,height:size,overflow:'hidden',...style}}>
      <img alt="" draggable={false} src={controlUrl(art[name])}
        onLoad={event=>event.currentTarget.parentElement?.removeAttribute('data-witlands-pending')}
        onError={event=>{event.currentTarget.style.visibility='hidden'}}
        style={{position:'absolute',inset:0,width:'100%',height:'100%',objectFit:fit==='stretch'?'fill':fit,pointerEvents:'none'}}/>
    </View>
  }
  return <Image accessible={false} source={art[name]} onLoad={onLoad} resizeMode={fit} fadeDuration={0} style={{width:size,height:size,...style} as any}/>
}
// The key light is shared across the keyboard, rope tiles, siege stones
// and comparison cards. Their own gesture handlers still drive the travel.
const pieces={
 'key-ivory':['#F5F8FF','#E3EAF5','#96ACC5'],
 'key-gold':['#FFE38A','#FFCC54','#D28926'],
 'key-amethyst':['#936ADC','#7248BC','#4B2C8F'],
 'key-slate':['#344865','#243854','#172841'],
 'tile-ivory':['#FFFDF2','#FFF1D4','#D1AB76'],
 'tile-gold':['#FFE485','#FFCB46','#CB822C'],
 'stone-bone':['#FBF6E9','#E4DDCB','#97938A'],
 'stone-gold':['#FFE693','#FFCD50','#C7872F'],
 'answer-ruby':['#CF3A56','#AD2448','#7B1C3D'],
 'answer-ocean':['#336EBE','#1F54A2','#123871'],
} as const
export type Casting=keyof typeof pieces
export function CastingFace({name}:{name:Casting}){
 const [lit,base,edge]=pieces[name]
 const key=name.startsWith('key'),answer=name.startsWith('answer')
 const radius=key?8:answer?19:13
 return <View pointerEvents="none" style={{...fill,backgroundColor:edge,borderRadius:radius}}>
  <LinearGradient colors={[lit,base]} style={{...fill,bottom:key?2:3,borderRadius:radius,backgroundColor:base,
    borderColor:answer?'#FFFFFF41':'#FFFFFF4D',borderWidth:1}}/>
 </View>
}
export type ButtonTone='ivory'|'gold'|'blue'|'slate'|'danger'|'disabled'
// The fixed wall carries the shadow. Only the face and label travel on touch.
// A solid undercoat is visible even before the gradient receives its layout.
const finishes={
 ivory:{light:'#FFFDF7',mid:'#FFF5DA',base:'#FFEDC8',low:'#F8DCAC',edge:'#B98651',line:'#FFFCF4'},
 gold:{light:'#FFE588',mid:'#FFD45B',base:'#FFC448',low:'#FFBF40',edge:'#B65911',line:'#FFF6C7'},
 blue:{light:'#3C587A',mid:'#294467',base:'#223857',low:'#1C3455',edge:'#0D1D35',line:'#92CAF078'},
 slate:{light:'#304B6A',mid:'#243C5C',base:'#1C304B',low:'#192F4D',edge:'#0D1F37',line:'#A2CEED5E'},
 danger:{light:'#BF4659',mid:'#AC344F',base:'#972E45',low:'#952D43',edge:'#651F35',line:'#FFBDCB88'},
 disabled:{light:'#B9CAD8',mid:'#ABBECE',base:'#9EB2C6',low:'#9AAFBE',edge:'#667D94',line:'#E6F3FF78'},
} as const

type SurfaceProps={
 tone?:ButtonTone,primary?:boolean,lip?:number,pressure?:Animated.Value,travel?:Animated.AnimatedInterpolation<number>
}
export function ButtonSurface({tone='blue',primary=false,lip=primary?5:2,pressure,travel}:SurfaceProps){
 const {light,mid,base,low,edge,line}=finishes[tone]
 const bright=tone==='gold'&&primary
 const radius=primary?17:14
 const shape={...fill,borderRadius:radius}
 return <View pointerEvents="none" style={{...shape,backgroundColor:edge,
   boxShadow:bright?'0 2px 0px rgba(7,14,32,0.62), 0 5px 9px rgba(4,10,25,0.36)':'0 2px 5px rgba(4,12,31,0.22)'}}>
  {bright&&<LinearGradient colors={['#A84D12','#E99320','#D87713','#994307']} locations={[0,.13,.71,1]}
    start={{x:0,y:.5}} end={{x:1,y:.5}} style={{...shape,bottom:1}}/>}
  <Animated.View testID={primary?'button-face':undefined}
    style={{...shape,bottom:lip,transform:travel?[{translateY:travel}]:undefined}}>
   <LinearGradient colors={[light,mid,low,bright?'#F6A82F':low]} locations={[0,.44,.94,1]}
     start={{x:.48,y:0}} end={{x:.52,y:1}}
     style={{...shape,backgroundColor:base,borderColor:bright?'#FFF3B747':'#BCDBFB27',borderWidth:1,
      borderTopColor:line,borderTopWidth:bright?1.5:1,borderBottomColor:bright?'#E5962B':'#071B383B'}}/>
   {bright&&<LinearGradient colors={['#FFF5C000','#FFF9CCF0','#FFFCE58A','#FFFEED00']} locations={[0,.12,.42,1]}
      start={{x:0,y:.5}} end={{x:1,y:.5}} style={{position:'absolute',left:16,top:1.5,width:'37%',height:2,borderRadius:2}}/>}
   {pressure&&<Animated.View style={{...shape,opacity:pressure}}>
    <LinearGradient colors={bright?['#D78019','#FFBF42','#FFCF55','#FFC247']:['#020D21AB','#07163050','#0F203C28','#21314930']}
      locations={[0,.12,.72,1]} style={{...shape,borderBottomColor:'#FFF4C861',borderBottomWidth:1}}/>
   </Animated.View>}
  </Animated.View>
 </View>
}
export function IconFace({size=42,active=false,children}:{size?:number,active?:boolean,children?:React.ReactNode}){
 const small=size<=48,radius=size*(small?.39:.5)
 return <View pointerEvents="none" style={{...center,alignSelf:'center',width:size,height:size,borderRadius:radius,
   backgroundColor:active?'#146D75':'#091A34',boxShadow:'0 2px 4px rgba(4,11,30,0.32)'}}>
   <LinearGradient colors={active?['#376772','#214957','#153942']:['#354F70','#213A5B','#152A48']}
    style={{...fill,bottom:small?2:1,borderRadius:radius,backgroundColor:active?'#214957':'#1B3051',
     borderWidth:active?2:1,borderColor:active?'#75ECE0':'#A2D6FF46',borderTopColor:active?'#92FFF1':'#ACDCFF80'}}/>
   {children}
 </View>
}
export function ArrowFace({forward=false,size=42}:{forward?:boolean,size?:number}){
 return <IconFace size={size}>
  <View style={{width:size*.28,height:size*.28,borderRadius:1.5,borderColor:'#F1F7FF',
    borderTopWidth:3,borderRightWidth:3,transform:[{translateX:(forward?-1:1)*size*.045},{rotate:forward?'45deg':'225deg'}]}}/>
 </IconFace>
}
type TapProps={inlaid?:boolean,nativeID?:string,face?:ButtonTone,onPress?:()=>void,onFocus?:()=>void,children:React.ReactNode,style?:ViewStyle,label:string,
 disabled?:boolean,testID?:string,quiet?:boolean,feedback?:ActionFeedback,selected?:boolean,raised?:boolean,hint?:string,verbatim?:boolean}
const native=Platform.OS!=='web'
// Web can retain implicit pointer capture while a finger slides away.
// Release the visual only. Pressable still owns activation and cancellation.
export function webPressFeedback(held:()=>boolean,release:()=>void){
  return native?{}:{
    delayPressIn:0,
    onPointerLeave:release,onPointerCancel:release,
    onPointerMove:(event:import('react-native').PointerEvent)=>{
      if(!held())return
      const {clientX:x,clientY:y}=event.nativeEvent
      const r=(event.currentTarget as unknown as HTMLElement).getBoundingClientRect()
      if(x<r.left||x>r.right||y<r.top||y>r.bottom)release()
    },
  }
}
export function Tap({inlaid,nativeID,face,onPress,onFocus,children,style,label,disabled=false,testID,quiet=false,feedback,selected,raised,hint,verbatim}:TapProps){
  const {tap,reduced,calm,locale,navigationLocale}=useScreen()
  // React Native Web forwards aria-describedby but drops accessibilityHint.
  const hintId=React.useId()
  const lang=locale??(label==='Back'?navigationLocale:undefined)
  const value=useRef<Animated.Value|null>(null)
  const shift=value.current??(value.current=new Animated.Value(0))
  const still=reduced||calm
  const shaped=raised||!!face
  const height=Number(style?.height??style?.minHeight??44)
  const lip=raised?(height>=60?5:height>=50?4:3):2
  const depth=feedback==='tab'||disabled||still?0:shaped?lip-1:1
  const travel=React.useMemo(()=>shift.interpolate({inputRange:[0,1],outputRange:[0,depth]}),[shift,depth])
  const down=useRef(false)
  const press=()=>{
    if(!depth)return
    down.current=true
    // Even a tap shorter than a frame gets a visible leading edge.
    shift.setValue(.55)
    Animated.timing(shift,{toValue:1,duration:56,easing:Easing.out(Easing.quad),useNativeDriver:native}).start()
  }
  const release=()=>{
    if(!down.current)return
    down.current=false
    if(depth)Animated.timing(shift,{toValue:0,duration:raised?138:105,easing:Easing.out(Easing.cubic),useNativeDriver:native}).start()
    else shift.setValue(0)
  }
  const webPress=webPressFeedback(()=>down.current,release)
  return <Pressable {...webPress} nativeID={nativeID} testID={testID} accessibilityRole="button" accessibilityState={{disabled,selected}} android_disableSound
    {...(Platform.OS==='web'&&selected!=null?{'aria-pressed':selected}:{})}
    {...(!native&&hint?{'aria-describedby':hintId}:{})}
    accessibilityHint={hint} accessibilityLabel={lang&&!verbatim?translate(lang,label):label} disabled={disabled}
    onFocus={onFocus} onPressIn={press} onPressOut={release} onPress={()=>{
      if(!onPress||disabled)return
      const sound=actionSound(feedback,raised)
      if(!quiet&&sound)tap(sound)
      onPress()
    }}
    style={({pressed})=>({minHeight:44,minWidth:44,...(shaped?{...center,borderRadius:raised?17:14}:{}),
      opacity:disabled&&!raised?.66:pressed?(still?.74:shaped||inlaid?1:.84):1,...style})}>
    {shaped&&<ButtonSurface tone={disabled?raised?'disabled':'slate':face??'gold'} primary={raised} lip={lip}
      pressure={depth?shift:undefined} travel={depth?travel:undefined}/>}
    {inlaid&&!!depth&&<Animated.View pointerEvents="none" style={{...fill,borderRadius:14,
      backgroundColor:'#06183194',borderBottomWidth:1,borderBottomColor:'#95C1E546',opacity:shift}}/>}
    <Animated.View style={{alignSelf:'stretch',...(shaped?{...center,paddingBottom:raised?3:1}:{}),
     transform:depth?[{translateY:travel}]:undefined}}>{children}</Animated.View>
    {!native&&!!hint&&<span id={hintId} hidden>{hint}</span>}
  </Pressable>
}
export function CTA({label,accessibilityLabel,onPress,disabled,icon,style,testID,size=22,quiet,feedback}:{feedback?:ActionFeedback,quiet?:boolean,label:string,accessibilityLabel?:string,onPress?:()=>void,disabled?:boolean,icon?:string,style?:ViewStyle,testID?:string,size?:number}){
  return <Tap raised quiet={quiet} feedback={feedback} label={accessibilityLabel??label} style={{minHeight:64,...style}} onPress={onPress} disabled={disabled} testID={testID}>
    <View style={{...row,paddingVertical:8,paddingHorizontal:24,gap:7,width:'100%'}}>
      {icon&&<Pic name={icon} size={31} style={disabled?{opacity:.65}:undefined}/>}
      <T title size={size} color={disabled?'#193049':ink} style={{flexShrink:1}}>{label}</T>
    </View>
  </Tap>
}
// A selected option is a position in a group. Reserve the raised gold
// surface for the action that advances the player from that group.
export const segmentPalette={track:'#0A172E',seat:'#233F58',accent:'#7DEBD4',text:'#CEDDF0',edge:'#A4F4ED35'} as const
export function Segment({label,active,onPress,style,disabled,testID,size=15,verbatim=false}:{
 label:string,active:boolean,onPress:()=>void,style?:ViewStyle,disabled?:boolean,testID?:string,size?:number,verbatim?:boolean
}){
 const p=segmentPalette
 return <Tap label={label} verbatim={verbatim} testID={testID} feedback="mode" selected={active}
   disabled={disabled} quiet={active} onPress={()=>{if(!active)onPress()}}
   style={{...center,borderRadius:13,...style}}>
   <View style={{...center,minHeight:44,paddingVertical:4}}>
    {active&&<>
     <View pointerEvents="none" style={{...fill,margin:3,borderRadius:11,backgroundColor:p.seat,borderWidth:1,borderColor:p.edge}}/>
     <View pointerEvents="none" style={{position:'absolute',bottom:3,width:'35%',height:3,maxWidth:52,borderRadius:2,backgroundColor:p.accent}}/>
    </>}
    <T verbatim={verbatim} title={active} color={active?p.accent:p.text} size={size}>{label}</T>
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
