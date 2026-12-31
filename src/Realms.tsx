import React,{useEffect,useRef} from 'react'
import {View,Animated,AppState,Easing,Platform} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {ArrowFace,useScreen,Pic,T,Tap,Sky,fill,white,ink,row,center,gold} from './ui'
import {art} from './art'

export const realms=[
 {name:'Cloudbreak',key:'cloudbreak',page:0,tag:'The high meadows'},
 {name:'Petalreach',key:'petalreach',page:6,tag:'Gardens of spring'},
 {name:'Meridian',key:'meridian',page:7,tag:'City of clocks'},
 {name:'Emberfall',key:'emberfall',page:3,tag:'The dragon isles'},
 {name:'Frostveil',key:'frostveil',page:4,tag:'The winter sea'},
 {name:'Sunken Crown',key:'sunken-crown',page:5,tag:'Kingdom of tides'},
] as const
const native=Platform.OS!=='web'

// Carry the rendered realm into the margins of landscape and desktop windows.
// Keep game coordinates and hit targets relative to the playfield.
export const WideSky=React.memo(function WideSky({world,width,height,board}:{world:number,width:number,height:number,board:number}){
 const asset='realm/sky/'+(world?realms[world].key:'petalreach')
 const edge=(1-board/width)/2
 return <View pointerEvents="none" style={{...fill,overflow:'hidden'}}>
   <Pic name={asset} size={width} style={{height}} fit="cover"/>
   <LinearGradient colors={['#07183365','#071833B0','#06132CEB']} style={fill}/>
   <LinearGradient start={{x:0,y:0}} end={{x:1,y:0}} locations={[0,edge*.8,edge,1-edge,1-edge*.8,1]}
    colors={['#0C192447','#0C192410','#08152FB8','#08152FB8','#0C192410','#0C192447']} style={fill}/>
 </View>
})
export function drift(duration:number,amplitude:number,delay=0){
 const {reduced,calm}=useScreen()
 const value=useRef(new Animated.Value(0)).current
 useEffect(()=>{
  if(calm||reduced||!amplitude){value.setValue(0);return}
  function go(toValue:number,time:number){
   return Animated.timing(value,{toValue,duration:time,easing:Easing.inOut(Easing.sin),useNativeDriver:native})
  }
  const flight=Animated.sequence([Animated.delay(delay),Animated.loop(Animated.sequence([go(amplitude,duration),go(0,duration)]))])
  if(AppState.currentState!=='background')flight.start()
  const listener=AppState.addEventListener('change',state=>{
   if(state==='active'){flight.reset();flight.start()}
   else flight.stop()
  })
  return ()=>{listener.remove();flight.stop()}
 },[duration,reduced,calm,amplitude,delay])
 return value
}
// Solar centres in the 1170 by 2532 Blender masters. Keep the same focal
// point when a taller screen crops the edges or a wide one trims the base.
const anchors=[[.5,.2],[.709,.187],[.303,.184],[.746,.193],[.737,.162],[.28,.187]]
const phaseLight={
 dawn:['#473C8644','#FFD2AD30','#88DDE219','#6854A137'],
 golden:['#74295736','#FF933643','#FA6D321A','#61215054'],
 night:['#040727A3','#0D1E607B','#01387A5A','#070936A8']
} as const
export function SkyWorld({world,flight=true}:{world:number,flight?:boolean}){
 const {w,h}=useScreen(),realm=realms[world]
 const id=realm.key
 const hour=useRef(new Date().getHours()).current
 const phase=hour<5||hour>=21?'night':hour<8?'dawn':hour<17?'noon':'golden'
 const size=Math.min(w*.37,h*.171),right=world===5||world===2
 const flying=flight&&world!==0
 const x=drift(8600,flying?(right?-w*.05:w*.05):0),y=drift(2120,flying?-8:0),depth=drift(6500,flight&&world===2?-6:0,200)
 const bank=world===1||world===2||world===4
 const wind=drift(16800,flight&&(bank||world===0)?w*.045:0,550)
 const [ax,ay]=anchors[world]??anchors[0]
 const width=Math.max(w,h*390/844),height=width*844/390
 const crop={position:'absolute' as const,top:(h-height)*ay,left:(w-width)*ax,height}
 return <View testID={'sky-'+id+'-'+phase} style={{...fill,overflow:'hidden'}} pointerEvents="none">
  {world===0?<Sky phase={phase} breeze={flight?wind:undefined}/>:<>
    <Pic name={'realm/sky/'+id} size={width} style={crop}/>
    {world===2&&<Animated.View style={{...fill,transform:[{scale:1.024},{translateY:depth}]}}><Pic name="realm/parallax/meridian" size={width} style={crop}/></Animated.View>}
    {phase!=='noon'&&<LinearGradient colors={phaseLight[phase]} locations={[0,.22,.51,1]} style={fill}/>}
    {bank&&<Animated.View style={{...fill,transform:[{translateX:wind}]}}>
     <Pic name={'realm/sky/cloud-'+phase+'-2'} size={w*.4} style={{height:w*.24,position:'absolute',top:h*.215,left:ax<.5?w*.69:-w*.21,opacity:world===4?.48:.65}}/>
    </Animated.View>}
    {flight&&<Animated.View style={{position:'absolute',top:Math.max(h*.154,133),left:right?w-size:w*.002,transform:[{translateX:x},{translateY:y}]}}>
     <Pic name={'realm/flight/'+id} size={size} style={{height:size*2/3}}/>
    </Animated.View>}
  </>}
  <LinearGradient colors={['#09193691','#09193600']} style={{position:'absolute',top:0,height:h*.215,width:w}}/>
 </View>
}
export function WorldTitle({world,set}:{world:number,set:(id:number)=>void}){
 const {w,h,large}=useScreen(),small=h<760
 const arrow=(forward:boolean)=><Tap label={forward?'Next realm':'Previous realm'} testID={forward?'next-realm':'previous-realm'} onPress={()=>set((realms.length+world+(forward?1:-1))%realms.length)} style={{...center,width:47}}>
    <ArrowFace forward={forward} size={35}/>
 </Tap>
 return <View style={{...row,width:Math.min(w-12,420),alignSelf:'center',marginTop:small?0:1}}>
    {arrow(false)}
    <T title lines={1} size={Math.min(w/(large?13.8:11),small?29:37)} color={white} testID="realm-title" style={{flex:1,textShadowOffset:{width:0,height:3},textShadowColor:'#163451',textShadowRadius:3}}>{realms[world].name}</T>
    {arrow(true)}
 </View>
}
