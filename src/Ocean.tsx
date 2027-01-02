import React,{memo,useEffect,useRef,useState} from 'react'
import {Animated,Easing,Platform,Pressable,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import {center,fill,Pic,T,white} from './ui'
import {playEffect} from './sound'
import type {Oddity} from '../packages/game-core/oddity'
import {Shoal} from './Shoal'

const native=Platform.OS!=='web'
const curve=Easing.bezier(.25,.06,.22,1)
const glow={textShadowColor:'#001637',textShadowOffset:{width:0,height:2},textShadowRadius:5}
const mix=(v:Animated.Value,x:number[],y:number[])=>v.interpolate({inputRange:x,outputRange:y,extrapolate:'clamp'})

type Water={find?:Oddity|null,width:number,height:number,depth:number,still:boolean,short:boolean,sonar:number}

// One clock moves all three underwater views, independently of the input and
// keyboard. An early Next does not snap the camera to the end of its travel.
function useDescent(depth:number,still:boolean){
 const travel=useRef(new Animated.Value(depth)).current
 const thrust=useRef(new Animated.Value(1)).current
 const old=useRef(depth)
 useEffect(()=>{
   const down=depth>old.current
   old.current=depth
   if(still||!down){travel.setValue(depth);thrust.setValue(1);return}
   thrust.setValue(0)
   const anim=Animated.parallel([
     Animated.timing(travel,{toValue:depth,duration:1500,easing:curve,useNativeDriver:native}),
     Animated.timing(thrust,{toValue:1,duration:1500,easing:Easing.linear,useNativeDriver:native})
   ])
   anim.start()
   return ()=>anim.stop()
 },[depth,still,travel,thrust])
 return {travel,thrust}
}

function useCycle(ms:number,still:boolean){
 const phase=useRef(new Animated.Value(0)).current
 useEffect(()=>{
   if(still){phase.setValue(0);return}
   const anim=Animated.loop(Animated.timing(phase,{toValue:1,duration:ms,easing:Easing.linear,useNativeDriver:native,isInteraction:false}))
   anim.start()
   return ()=>anim.stop()
 },[ms,phase,still])
 return phase
}

const Wake=memo(function Wake({span}:{span:number}){
 const flow=useCycle(3950,false)
 return <View style={{position:'absolute',left:span*.07,top:span*.36}}>
   {Array.from({length:12},(_,i)=>{
     const k=Animated.modulo(Animated.add(flow,i/12),1)
     const r=span*(.019+(i*7%11)*.004)
     return <Animated.View key={i} style={{position:'absolute',width:r,height:r,borderRadius:r,borderWidth:.8,
       backgroundColor:'#8FE9FD24',borderColor:'#CEFFFFDC',borderTopColor:'#FFFFFF',
       opacity:k.interpolate({inputRange:[0,.08,.65,1],outputRange:[0,.85,.4,0]}),
       transform:[{translateX:k.interpolate({inputRange:[0,.25,.64,1],outputRange:[0,-span*(.28+i%3*.11),-span*(.43+i%3*.18),-span*(.61+i%3*.18)]})},
         {translateY:k.interpolate({inputRange:[0,.25,.65,1],outputRange:[0,span*(.04-i%4*.028),-span*(.15+i%4*.08),-span*(.5+i%4*.15)]})}]}}/>
   })}
 </View>
})

// Marine snow floats at different distances. The nearby layer sweeps past
// only during descent, following the same pressure reading as the gauge.
const Current=memo(function Current({travel,w,h}:{travel:Animated.Value,w:number,h:number}){
 const tide=useCycle(17600,false)
 return <View pointerEvents="none" accessible={false} style={fill}>
   {Array.from({length:w>=770?34:20},(_,i)=>{
     const u=(i*41+17)%101/101
     const near=i%4===1
     const r=near?4+i%3:1.5+(i%3)*.75
     const shift=Animated.add(Animated.multiply(tide,i%3===1?2:1),i*.381)
     const phase=Animated.modulo(Animated.add(shift,Animated.multiply(travel,near?.009:.004)),1)
     return <Animated.View key={i} style={{position:'absolute',top:h*.88,left:w*u,width:r,height:r,borderRadius:r,
       backgroundColor:near?'#BBF9FF25':'#CCFFFF',borderColor:'#C2FCFFB8',borderWidth:near?.8:0,
       opacity:phase.interpolate({inputRange:[0,.16,.46,.68,.89,1],outputRange:[0,.2,.67,.3,.18,0]}),
       transform:[{translateY:Animated.multiply(phase,-h*.79)},{translateX:phase.interpolate({inputRange:[0,.25,.5,.75,1],outputRange:[0,10,0,-10,0]})}]}}/>
   })}
 </View>
})

function Beam({span}:{span:number}){
 // Two cones fan out from the actual nose lights. Their projected length
 // and brightness depend on visibility at depth.
 if(!native)return <svg width={span*1.45} height={span*.83} viewBox="0 0 260 150"
   style={{position:'absolute',left:span*.911,top:span*.303,pointerEvents:'none',overflow:'visible'}}>
   <defs><linearGradient id="lamp-shaft" x1="0" y1="0" x2="1" y2="0">
     <stop stopColor="#ffffbe" stopOpacity=".79"/><stop offset=".2" stopColor="#fffcaf" stopOpacity=".32"/>
     <stop offset="1" stopColor="#b9ffff" stopOpacity="0"/>
   </linearGradient></defs>
   <path d="M0 19 L260 3 L260 140 L0 29Z" fill="url(#lamp-shaft)"/>
   <path d="M8 19 L240 16 L240 112 L8 25Z" fill="url(#lamp-shaft)" opacity=".55"/>
 </svg>
 return <>{[0,1,2].map(i=><LinearGradient key={i} start={{x:0,y:.5}} end={{x:1,y:.5}}
  colors={['#FFF7B78F','#B0FFFF00']} style={{position:'absolute',left:span*.92,top:span*(.42+i*.065),width:span*1.5,height:span*.13,borderRadius:span*.07,
   transform:[{rotate:(6+i*5)+'deg'}]}}/>)}</>
}

function Vessel({w,h,short,travel,thrust,sonar,still,encounter}:{encounter:boolean,w:number,h:number,short:boolean,travel:Animated.Value,thrust:Animated.Value,sonar:number,still:boolean}){
 const [ping,setPing]=useState(0)
 const wave=useRef(new Animated.Value(1)).current
 const position=useRef(new Animated.Value(0)).current
 const drift=useCycle(5400,still)
 const pull=useRef(new Animated.Value(encounter?1:0)).current
 useEffect(()=>{
   const dest=encounter?1:0
   if(still){pull.setValue(dest);return}
   const move=Animated.timing(pull,{toValue:dest,duration:encounter?510:340,easing:curve,useNativeDriver:native})
   move.start()
   return ()=>move.stop()
 },[encounter,pull,still])
 const usable=short?w*.42-81:w-78
 const span=Math.min(w*(short?.19:.376),h*(short?.31:w>600?.272:.214),218)
 const x=short?usable*.50:Math.min(w*.445,usable-span*.66)
 const y=h*(short?.525:.528)
 useEffect(()=>{
   if(still||!(ping||sonar))return
   const sound=playEffect('dive-sonar',1,.86)
   wave.setValue(0)
   const run=Animated.timing(wave,{toValue:1,duration:1170,easing:Easing.out(Easing.quad),useNativeDriver:native})
   run.start()
   return ()=>{run.stop();sound?.()}
 },[wave,sonar,ping,still])
 const dx=mix(travel,[0,92,176,262,347,435,500],[0,.1,-.06,.13,-.03,.19,0].map(n=>n*span*(short?.37:1)))
 const pitch=thrust.interpolate({inputRange:[0,.13,.35,.68,.88,1],outputRange:['2deg','21deg','19deg','-6deg','0deg','2deg']})
 const sway=drift.interpolate({inputRange:[0,.25,.5,.75,1],outputRange:['0deg','-2deg','0deg','2deg','0deg']})
 const bob=mix(drift,[0,.16,.33,.50,.67,.84,1],[0,-.032,-.032,0,.032,.032,0].map(n=>n*span))
 return <>
   <Animated.View pointerEvents="none" testID="odd-sub" style={{position:'absolute',top:y-span/3,left:x-span/2,width:span,height:span/1.5,transform:[
     {translateX:Animated.add(Animated.add(dx,position),mix(pull,[0,1],[0,(short?w*.076:Math.max(w*.133,x-span*1.14))-x]))},{translateY:mix(pull,[0,1],[0,(short?h*.80:h*.581)-y])},
     {scale:mix(pull,[0,1],[1,short?.50:.44])},{translateY:Animated.add(bob,mix(thrust,[0,.1,.36,.67,.89,1],[0,-.05,.29,-.04,.01,0].map(n=>n*span)))},
     {rotate:pitch}]}}>
     <Animated.View style={{...fill,transform:[{rotate:sway}]}}>
      {!still&&<Wake span={span}/>}
      {!still&&[0,1].map(i=><Animated.View key={i} style={{position:'absolute',width:span,height:span,borderRadius:span,
        left:span*.11,top:-span*.16,borderColor:'#BBFDFF',borderWidth:1.5,opacity:mix(wave,[0,.15,.75,1],[0,.9,.34,0]),
        transform:[{scale:mix(wave,[0,1],[.22,i===0?3.3:2.52])}]}}/>)}
      <Animated.View style={{...fill,opacity:mix(travel,[0,130,275],[.48,.71,.95])}}><Beam span={span}/></Animated.View>
      <Pic name="dive/sub" size={span} style={{height:span/1.5}}/>
     </Animated.View>
   </Animated.View>
   {!still&&!encounter&&<Pressable accessible={false} focusable={false} testID="odd-sonar"
     style={{position:'absolute',left:x-span,top:y-span*.55,width:span*2,height:span*1.05}}
     onPress={e=>{
       const offset=Math.max(-.2,Math.min(short?.07:.12,((e.nativeEvent.locationX||span)-span)*.26/span))*span
       Animated.spring(position,{toValue:offset,stiffness:70,damping:12,mass:1,useNativeDriver:native}).start()
       setPing(p=>p+1)
     }}/>}
 </>
}

// Keep the numeric counter in its own component so it never re-renders the
// world, text entry or help controls while the submarine is moving.
function Sounding({travel,depth}:{travel:Animated.Value,depth:number}){
 const [m,setM]=useState(depth)
 useEffect(()=>{
   const watch=travel.addListener(({value})=>setM(Math.round(value)))
   return ()=>travel.removeListener(watch)
 },[travel])
 return <T testID="odd-depth" verbatim title size={20} color={white} style={{...glow,fontSize:20}}>{m+' m'}</T>
}

function Gauge({h,travel,depth,short}:{h:number,travel:Animated.Value,depth:number,short:boolean}){
 const length=Math.min(306,Math.floor(h*(short?.43:.32)))
 const step=Math.max(6,length/25)
 // Five identical groups cover the dial. Scroll within one group instead
 // of laying out all 500 metres behind the viewport.
 const count=Math.ceil(length/step)+6
 const ticks=Animated.modulo(travel,25).interpolate({inputRange:[0,25],outputRange:[0,-5*step]})
 return <View pointerEvents="none" style={{position:'absolute',top:h*.53-length/2,right:short?'58%':0,width:108,height:length,overflow:'hidden',justifyContent:'center'}}>
   <Animated.View style={{position:'absolute',top:0,right:4,transform:[{translateY:ticks}]}}>
    {Array.from({length:count},(_,i)=><View key={i} style={{height:step,alignItems:'flex-end',justifyContent:'center'}}>
      <View style={{width:i%5===0?17:9,height:i%5===0?2:1,borderRadius:2,backgroundColor:i%5===0?'#F3FDFFDD':'#DBF6FFA6'}}/>
    </View>)}
   </Animated.View>
   <View style={{...center,position:'absolute',right:0,paddingHorizontal:10,height:34,borderTopLeftRadius:17,borderBottomLeftRadius:17,
     backgroundColor:'#002A49F2',borderColor:'#B0FBFFBB',borderWidth:1,borderRightWidth:0}}>
    <Sounding travel={travel} depth={depth}/>
   </View>
 </View>
}

export const Ocean=memo(function Ocean({width:w,height:h,depth,still,short,sonar,find}:Water){
 const {travel,thrust}=useDescent(depth,still)
 const sw=Math.max(w,h*.53),sh=Math.max(h*1.29,sw*1.34)
 const layers=[
   {name:'reef',start:0,end:115,opacity:1},
   {name:'twilit',start:45,end:260,opacity:mix(travel,[50,120],[0,1])},
   {name:'temple',start:188,end:404,opacity:mix(travel,[185,272],[0,1])}
 ]
 return <View testID="arena-art" style={{...fill,overflow:'hidden',backgroundColor:'#023657'}} pointerEvents="box-none">
   <View style={fill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
    {layers.map(l=><Animated.View key={l.name} style={{position:'absolute',top:0,left:(w-sw)/2,width:sw,height:sh,opacity:l.opacity,
     transform:[{translateY:mix(travel,[l.start,l.end],[0,h-sh])}]}}>
      <Pic name={'dive/'+l.name} size={sw} fit="stretch" style={{height:sh}}/>
    </Animated.View>)}
    {!still&&<Current w={w} h={h} travel={travel}/>}
    <Shoal width={w} height={h} depth={depth} still={still}/>
    <LinearGradient colors={['#00182FA8','#011C407A','#001B3E66','#00173500','#00173100','#00142DF5']}
       locations={[0,.18,.28,.43,.59,.96]} style={fill}/>
    {short&&<LinearGradient start={{x:0,y:.5}} end={{x:1,y:.5}} colors={['#00172C00','#00224000','#001A3D8A','#001531CD']} locations={[0,.30,.54,1]} style={fill}/>}
   </View>
   {find&&<View pointerEvents="none" style={{...fill,backgroundColor:'#000E28B8'}}>
    <LinearGradient colors={['#00132852',find.glow+'21','#00071F9E']} locations={[0,.4,1]} style={fill}/>
   </View>}
   {h>212&&<Vessel encounter={!!find} w={w} h={h} short={short} travel={travel} thrust={thrust} sonar={sonar} still={still}/>}
   {h>195&&<Gauge h={h} depth={depth} travel={travel} short={short}/>}
 </View>
})
