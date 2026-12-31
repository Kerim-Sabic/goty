import React,{useEffect,useState} from 'react'
import {Image,View,type ImageSourcePropType} from 'react-native'
import {useScreen} from './ui'
import {useTimeline} from './Motion'

type Square={size:number}

// Keep the decorations outside the hero catalogue. No hit targets or
// accessibility announcements over the underlying portrait or map tile.
function Decoration({source,size,frame,opacity=1}:Square & {
  source:ImageSourcePropType,frame?:number,opacity?:number
}){
  const sheet=frame!==undefined,index=frame??0
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{width:size,height:size,overflow:'hidden',opacity}}>
    <Image accessible={false} source={source} fadeDuration={0} resizeMode="stretch"
      style={{position:'absolute',width:size*(sheet?4:1),height:size*(sheet?3:1),
        top:-Math.floor(index/4)*size,left:-(index%4)*size}}/>
  </View>
}

export function FounderFrame({size}:Square){
  return <Decoration size={size} source={require('../assets/first-flight/frame.webp')}/>
}

export function FlightFlag({size}:Square){
  const {calm,reduced}=useScreen()
  const t=useTimeline(1200,!calm&&!reduced,true,10)
  return <Decoration size={size} frame={Math.min(11,Math.floor(t*12))}
    source={require('../assets/first-flight/flag.webp')}/>
}

function Capture({size}:Square){
  const {calm,reduced}=useScreen(),still=calm||reduced
  const [finished,finish]=useState(false)
  const t=useTimeline(800,!still&&!finished,false,15)
  useEffect(()=>{
    // Keep the expiry tied to the original capture even when the player
    // switches to reduced motion while the map still reports active.
    const timer=setTimeout(()=>finish(true),800)
    return ()=>clearTimeout(timer)
  },[])
  if(finished||t>=1)return null
  return <Decoration size={size} frame={still?5:Math.floor(t*12)}
    opacity={still?1:Math.min(1,(1-t)*3)} source={require('../assets/first-flight/burst.webp')}/>
}

// Unmounting the one-shot resets its clock for the next capture.
export function FlightBurst({size,active}:Square & {active:boolean}){
  return active?<Capture size={size}/>:null
}
