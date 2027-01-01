import React,{useEffect,useRef,useState} from 'react'
import {View,Image,Animated,AppState,Easing,Platform} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {ArrowFace,useScreen,Pic,T,Tap,fill,white,row,center} from './ui'
import {art} from './art'
import {useDayPhase} from './daylight'

export const realms=[
 {name:'Cloudbreak',key:'cloudbreak',page:0,tag:'The high meadows'},
 {name:'Petalreach',key:'petalreach',page:6,tag:'Gardens of spring'},
 {name:'Meridian',key:'meridian',page:7,tag:'City of clocks'},
 {name:'Emberfall',key:'emberfall',page:3,tag:'The dragon isles'},
 {name:'Frostveil',key:'frostveil',page:4,tag:'The winter sea'},
 {name:'Sunken Crown',key:'sunken-crown',page:5,tag:'Kingdom of tides'},
] as const
const native=Platform.OS!=='web'

type Phase=ReturnType<typeof useDayPhase>
// Frostveil's original aurora is its night plate. The glacier pass is daylight.
const backdrops=[
 [require('../assets/horizon/meadow.webp'),require('../assets/horizon/cloudbreak.webp')],
 [art['realm/sky/petalreach'],require('../assets/horizon/petalreach.webp')],
 [art['realm/sky/meridian'],require('../assets/horizon/meridian.webp')],
 [art['realm/sky/emberfall'],require('../assets/horizon/emberfall.webp')],
 [require('../assets/horizon/glacier.webp'),art['realm/sky/frostveil']],
 [art['realm/sky/sunken-crown'],require('../assets/horizon/sunken-crown.webp')],
] as const
export function horizonSource(world:number,phase:Phase):number{
 return backdrops[world][phase==='night'?1:0]
}
const light={
 dawn:['#46288187','#FFBED966','#FFDFB03D','#73E5EE1C','#5534A549'],
 golden:['#731F5D88','#FF982585','#FF6B253F','#F8662728','#751E4163']
} as const

// Preserve the outgoing sky until the new plate has decoded, then dissolve
// only scenery. No remount of foreground figures, targets or the camera.
function PhaseLayers({phase,children}:{phase:Phase,children:(time:Phase,loaded?:()=>void)=>React.ReactNode}){
 const {calm,reduced}=useScreen()
 const fade=useRef(new Animated.Value(1)).current
 const [settled,settle]=useState<Phase>(phase)
 const [loaded,ready]=useState<Phase>()
 const dissolve=settled!==phase && !calm && !reduced
 useEffect(()=>{
   if(!dissolve){settle(phase);fade.setValue(1);return}
   if(loaded!==phase)return
   fade.setValue(1)
   const change=Animated.timing(fade,{toValue:0,duration:1100,easing:Easing.inOut(Easing.sin),isInteraction:false,useNativeDriver:native})
   change.start(({finished})=>{if(finished)settle(phase)})
   return ()=>change.stop()
 },[dissolve,phase,loaded,fade])
 function layer(time:Phase){
   return <Animated.View key={time} style={{...fill,backgroundColor:'#0A2142',opacity:time===phase?1:fade}}>
     {children(time,time===phase?()=>ready(time):undefined)}
   </Animated.View>
 }
 return <>{layer(phase)}{dissolve&&layer(settled)}</>
}

function Horizon({world,phase,w,h}:{world:number,phase:Phase,w:number,h:number}){
 // Compact phones need sky above the plate to clear the taller toolbar.
 const width=Math.max(w,h*390/844),height=width*844/390
 const orb=[.19,.187,.184,.193,.162,.187][world]
 const target=Math.max(h*.202,h<760?166:186)
 const top=Math.min(60,Math.max(h-height,target-height*orb))
 const left=(w-width)/2
 return <PhaseLayers phase={phase}>{(time,loaded)=><>
     <Image accessible={false} source={horizonSource(world,time)} fadeDuration={0}
       style={{position:'absolute',width,height,left,top}} resizeMode="cover"
       onLoad={loaded} testID={'horizon-'+time}/>
     {top>0&&<LinearGradient colors={['#0A2142','#0A214200']} style={{position:'absolute',top,height:52,width:w}}/>}
     {(time==='dawn'||time==='golden')&&<LinearGradient colors={light[time]} locations={[0,.21,.34,.58,1]} style={fill}/>}
 </>}</PhaseLayers>
}

// The two halves share a camera and transparent padding. Show each in
// its own margin so the centre stays fixed at any aspect ratio.
const wings=[
 require('../assets/horizon/wings-cloudbreak.webp'),require('../assets/horizon/wings-petalreach.webp'),
 require('../assets/horizon/wings-meridian.webp'),require('../assets/horizon/wings-emberfall.webp'),
 require('../assets/horizon/wings-frostveil.webp'),require('../assets/horizon/wings-sunken-crown.webp')
]
const air=[
 [['#1567AB','#82D9FF','#468CCC'],['#061132','#275E95','#152E62']],
 [['#592A54','#FFAB99','#78377E'],['#100927','#763A73','#27123F']],
 [['#073348','#46B7A1','#09555F'],['#010E26','#126773','#052038']],
 [['#6A2536','#F9824B','#723667'],['#0F0B29','#973544','#421837']],
 [['#194689','#ABE6F8','#3673B6'],['#070D35','#156996','#1A2465']],
 [['#155C90','#95DDCD','#166E90'],['#01102E','#087C86','#0B335E']]
] as const

export const WideSky=React.memo(function WideSky({world,width,height,board}:{world:number,width:number,height:number,board:number}){
 const phase=useDayPhase()
 const margin=(width-board)/2,edge=margin/width
 const size=Math.min(height*.61,margin)
 const wind=drift(19200,Math.min(24,margin*.12))
 return <View testID={'wide-'+realms[world].key+'-'+phase} pointerEvents="none" style={{...fill,overflow:'hidden'}}>
  <PhaseLayers key={world} phase={phase}>{(time,loaded)=><>
   <LinearGradient colors={air[world][time==='night'?1:0]} locations={[0,.41,1]} style={fill}/>
   {[false,true].map(right=><View key={Number(right)} style={{position:'absolute',overflow:'hidden',width:margin,height,left:right?width-margin:0}}>
     <Animated.View style={{...fill,transform:[{translateX:wind}]}}>
       <Pic name={'realm/sky/cloud-'+time+'-'+(right?0:1)} size={size*.79}
         style={{position:'absolute',left:margin*.5-size*(right?.22:.78),top:height*(right?.21:.098),height:size*.474,opacity:.45}}/>
     </Animated.View>
     <View style={{position:'absolute',top:height*.47-size*.75,left:(margin-size)/2,width:size,height:size*1.5,overflow:'hidden'}}>
       <Image onLoad={right?undefined:loaded} source={wings[world]} accessible={false} fadeDuration={0}
         style={{width:size*2,height:size*1.5,left:right?-size:0,opacity:time==='night'?.58:.8}}/>
     </View>
     <Pic name={'realm/sky/cloud-'+time+'-2'} size={size*1.56}
       style={{position:'absolute',left:margin*.5-size*(right?1:.64),top:height*.68,height:size*.936,opacity:.62}}/>
   </View>)}
   {(time==='dawn'||time==='golden')&&<LinearGradient colors={light[time]} locations={[0,.21,.34,.58,1]} style={fill}/>}
  </>}</PhaseLayers>
   <LinearGradient colors={['#07183360','#07183345','#06132CC4']} style={fill}/>
   <LinearGradient start={{x:0,y:0}} end={{x:1,y:0}} locations={[0,edge*.72,edge,1-edge,1-edge*.72,1]}
    colors={['#0C192447','#0C192410','#08152FB8','#08152FB8','#0C192410','#0C192447']} style={fill}/>
 </View>
})
export function drift(duration:number,amplitude:number,delay=0){
 const {reduced,calm}=useScreen()
 const value=useRef(new Animated.Value(0)).current
 useEffect(()=>{
  if(calm||reduced||!amplitude){value.setValue(0);return}
  function go(toValue:number,time:number){
   return Animated.timing(value,{toValue,duration:time,easing:Easing.inOut(Easing.sin),isInteraction:false,useNativeDriver:native})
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

export function SkyWorld({world,flight=true}:{world:number,flight?:boolean}){
 const {w,h}=useScreen(),id=realms[world].key
 const phase=useDayPhase()
 const size=Math.min(w*.37,h*.171),right=world===5||world===2
 const flying=flight&&world!==0
 const x=drift(8600,flying?(right?-w*.05:w*.05):0),y=drift(2120,flying?-8:0)
 const depth=drift(6500,flight&&world===2?-6:0,200)
 const wind=drift(16800,flight?w*.065:0,550)
 const width=Math.max(w,h*390/844),height=width*844/390
 return <View testID={'sky-'+id+'-'+phase} style={{...fill,overflow:'hidden',backgroundColor:'#0A2142'}} pointerEvents="none">
  <Horizon key={world} world={world} phase={phase} w={w} h={h}/>
  {world===2&&<Animated.View style={{...fill,transform:[{scale:1.024},{translateY:depth}]}}>
    <Pic name="realm/parallax/meridian" size={width} style={{position:'absolute',left:(w-width)/2,top:(h-height)*.185,height}}/>
  </Animated.View>}
  <Animated.View testID="sky-wind" style={{...fill,transform:[{translateX:wind}]}}>
    <Pic name={'realm/sky/cloud-'+phase+'-2'} size={w*.39}
      style={{height:w*.234,position:'absolute',top:h*(world===0?.26:.215),left:right?w*.74:-w*.21,opacity:world===0?.92:.56}}/>
    {world===0&&<>
      <Pic name={'realm/sky/cloud-'+phase+'-0'} size={w*.75} style={{height:w*.45,position:'absolute',top:h*.64,left:w*.62}}/>
      <Pic name={'realm/sky/cloud-'+phase+'-1'} size={w*.77} style={{height:w*.462,position:'absolute',top:h*.62,left:-w*.5}}/>
      {phase!=='night'&&[.21,.26,.33].map((u,i)=><Pic key={i} name="icons/bird" size={i===1?20:15}
        style={{position:'absolute',left:w*u,top:Math.max(138,.223*h)+(i%2)*10,transform:[{rotate:i%2?'-16deg':'12deg'}]}}/>)}
    </>}
  </Animated.View>
  {flying&&<Animated.View testID="sky-flight" style={{position:'absolute',top:Math.max(h*.154,h<760?133:145),left:right?w-size:w*.002,transform:[{translateX:x},{translateY:y}]}}>
    <Pic name={'realm/flight/'+id} size={size} style={{height:size*2/3}}/>
  </Animated.View>}
  <LinearGradient colors={['#091936A6','#09193600']} style={{position:'absolute',top:0,height:h*.215,width:w}}/>
 </View>
}
export function WorldTitle({world,set,status}:{world:number,set:(id:number)=>void,status?:React.ReactNode}){
 const {w,h,large}=useScreen(),small=h<760
 const arrow=(forward:boolean)=><Tap label={forward?'Next realm':'Previous realm'} testID={forward?'next-realm':'previous-realm'} onPress={()=>set((realms.length+world+(forward?1:-1))%realms.length)} style={{...center,width:47}}>
    <ArrowFace forward={forward} size={35}/>
 </Tap>
 return <View style={{...row,width:Math.min(w-12,420),alignSelf:'center',marginTop:small?0:1}}>
    {arrow(false)}
    {status??<T title lines={1} size={Math.min(w/(large?13.8:11),small?26:32)} color={white} testID="realm-title" style={{flex:1,letterSpacing:-.7,textShadowOffset:{width:0,height:1},textShadowColor:'#0B1639BF',textShadowRadius:4}}>{realms[world].name}</T>}
    {arrow(true)}
 </View>
}
