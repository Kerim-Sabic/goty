import React,{memo,useEffect,useRef} from 'react'
import {Animated,Easing,Platform,Text,View} from 'react-native'
import {LinearGradient} from 'expo-linear-gradient'
import type {Locale} from '../packages/game-core/common'
import {ODDITIES,oddityCuts,type Oddity} from '../packages/game-core/oddity'
import {center,fill,Pic,row,T} from './ui'

const native=Platform.OS!=='web'
const mix=(v:Animated.Value,x:number[],y:number[])=>v.interpolate({inputRange:x,outputRange:y,extrapolate:'clamp'})

// Separate entrance and idle clocks. A new question unmounts both, and
// neither clock needs to update the answer form or count the player's depth.
export function useArrival(still:boolean,ms:number){
 const phase=useRef(new Animated.Value(still?1:0)).current
 useEffect(()=>{
   if(still){phase.setValue(1);return}
   phase.setValue(0)
   const enter=Animated.timing(phase,{toValue:1,duration:ms,easing:Easing.linear,useNativeDriver:native,isInteraction:false})
   enter.start()
   return ()=>enter.stop()
 },[ms,phase,still])
 return phase
}

export function Stars({find,size,phase}:{find:Oddity,size:number,phase?:Animated.Value}){
 return <View testID="odd-stars" style={{...row,gap:size*.13}} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
  {Array.from({length:find.rank},(_,i)=>{
    const distance=Math.abs(i-(find.rank-1)/2),delay=.055*i
    const tilt=(i-(find.rank-1)/2)*8
    return <Animated.View key={i} style={{transform:[{translateY:distance*size*.12},{rotate:tilt+'deg'},
       {scale:phase?mix(phase,[delay,delay+.19,delay+.29,1],[.1,1.34,1,1]):1}]}}>
     <Text allowFontScaling={false} style={{fontSize:size,lineHeight:Math.ceil(size*1.25),color:find.color,includeFontPadding:false,
       textShadowColor:find.glow,textShadowOffset:{width:0,height:0},textShadowRadius:7}}>★</Text>
    </Animated.View>
  })}
 </View>
}

// The first two finds scatter bubbles. A ray casts a fan of light, a
// jellyfish rises in a veil of sparks and the whale swims through a sunburst.
export const SeaFind=memo(function SeaFind({find,width,height,still}:{find:Oddity,width:number,height:number,still:boolean}){
 const {rank,glow,color,id}=find
 const phase=useArrival(still,630+rank*115)
 const cycle=useRef(new Animated.Value(0)).current
 useEffect(()=>{
  if(still){cycle.setValue(0);return}
  const swim=Animated.loop(Animated.timing(cycle,{toValue:1,duration:[0,2800,3900,4500,3700,5400][rank],
    easing:Easing.linear,useNativeDriver:native,isInteraction:false}))
  swim.start()
  return ()=>swim.stop()
 },[cycle,rank,still])
 const span=Math.max(1,Math.min(width,height*1.85,565))
 const diameter=span*.59
 const beams=rank===5?16:rank===4?11:rank===3?8:0
 const x0=[0,.51,.29,.84,.09,.41][rank]*span
 const y0=[0,-.03,.20,-.19,.5,.25][rank]*span
 const size=span*[0,.56,.70,.85,.82,.99][rank]
 const picH=Math.min(height*.96,size*.80)
 const swaying=cycle.interpolate({inputRange:[0,.25,.50,.75,1],outputRange:['0deg','-3deg','0deg','3deg','0deg']})
 const entry=phase.interpolate({inputRange:[0,.38,.75,1],outputRange:[rank===4?'7deg':'-9deg','2deg','-2deg','0deg']})
 return <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{...center,width,height}}>
  <Animated.View style={{position:'absolute',...center,opacity:mix(phase,[0,.35,1],[0,1,.84]),
   transform:[{scale:mix(phase,[0,.56,1],[.26,1.19,1])}]}}>
   <View style={{position:'absolute',width:diameter*.84,height:diameter*.52,borderRadius:diameter,
      backgroundColor:glow+'40',boxShadow:'0 0 '+Math.ceil(diameter*.37)+'px '+Math.ceil(diameter*.09)+'px '+glow+'88'}}/>
   {beams>0&&<Animated.View style={{...center,position:'absolute',transform:[{rotate:cycle.interpolate({inputRange:[0,1],outputRange:['0deg',360/beams+'deg']})}]}}>
    {Array.from({length:beams},(_,i)=><View key={i} style={{position:'absolute',...center,transform:[{rotate:(i*360/beams)+'deg'}]}}>
      <LinearGradient colors={[glow+'00',glow+'35',color+'9C']} locations={[0,.6,1]}
       style={{position:'absolute',bottom:0,width:span*(i%3===0?.053:.023),height:span*.77,transform:[{scaleX:.85}]}}/>
    </View>)}
   </Animated.View>}
   {!still&&[0,...(rank>=4?[1]:[])].map(i=><Animated.View key={i} style={{position:'absolute',width:diameter,height:diameter,borderRadius:diameter,
     borderWidth:i?1:2,borderColor:color,opacity:mix(phase,[.16*i,.19+.16*i,.8+.16*i,1],[0,.75,0,0]),
     transform:[{scale:mix(phase,[.16*i,.9+.09*i],[.15,2.15])}]}}/>)}
  </Animated.View>
  {Array.from({length:3+rank*3},(_,i)=>{
    const angle=i*2.4,rad=.28+(i%4)*.075
    const x=span*rad*Math.cos(angle),y=span*rad*.72*Math.sin(angle)
    const step=(i%3)*.04,star=i%3===0&&rank>=3
    const spark=star?12+i%6:3+(i%4)
    return <Animated.View key={i} style={{...center,position:'absolute',width:spark,height:spark,borderWidth:star?0:1,borderColor:color,borderRadius:spark,
      backgroundColor:star?'transparent':glow+'80',opacity:mix(phase,[step,step+.28,.94,1],[0,1,.55,.75]),
      transform:[{translateX:mix(phase,[step,.81],[x*.1,x])},
        {translateY:Animated.add(mix(phase,[step,.92],[y*.1,y]),mix(cycle,[0,.5,1],[0,(i%2?1:-1)*span*.05,0]))},
        {scale:mix(cycle,[0,.5,1],i%2?[.65,1.16,.65]:[1,.4,1])}]}}>
      {star&&<Text allowFontScaling={false} style={{color,fontSize:spark,lineHeight:spark,textShadowColor:glow,textShadowRadius:6}}>✦</Text>}
    </Animated.View>
  })}
  <Animated.View testID={'odd-find-'+id} style={{...center,width:size,height:picH,opacity:mix(phase,[0,.23],[0,1]),
    transform:[{translateX:mix(phase,[0,.28,.62,.84,1],[x0,x0*.35,-span*.023,0,0])},
      {translateY:Animated.add(mix(phase,[0,.48,.78,1],[y0,-span*.033,span*.008,0]),mix(cycle,[0,.25,.5,.75,1],[0,-1,0,1,0].map(n=>n*span*(rank===4?.042:.018))))},
      {rotate:entry},{scale:mix(phase,[0,.38,.63,1],[rank===5?.28:.5,1.08,.98,1])}]}}>
    <Animated.View style={{transform:[{rotate:swaying}]}}><Pic size={size} style={{height:picH}} name={'dive/'+id}/></Animated.View>
  </Animated.View>
 </View>
})

export function FindGuide({locale,picks}:{locale:Locale,picks:readonly {hands:number}[]}){
 const cuts=oddityCuts(picks)
 const amounts=picks.map(p=>100-p.hands)
 return <View testID="odd-guide" style={{gap:3}}>
   {ODDITIES.map((f,i)=>{
    const inBand=amounts.filter(n=>n>=cuts[i]&&n<(cuts[i+1]??101))
    if(!inBand.length)return null
    const lo=Math.min(...inBand),hi=Math.max(...inBand)
    return <View style={{...row,gap:10,minHeight:37}} key={f.id}>
      <Pic name={'dive/'+f.id} size={49} style={{height:34}}/>
      <T title verbatim color={f.color} style={{textAlign:'left',flex:1}}>{f.name[locale]}</T>
      <T verbatim color={f.color} size={15}>{(lo===hi?lo:lo+'–'+hi)+(locale==='sr'?' м':' m')}</T>
    </View>
   })}
 </View>
}
