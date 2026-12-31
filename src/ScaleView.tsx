import React,{useLayoutEffect,useEffect,useRef,useState} from 'react'
import {Platform,View,type GestureResponderEvent} from 'react-native'
import Animated,{type SharedValue,useAnimatedReaction,useSharedValue,useAnimatedStyle,withTiming,withDelay,withSequence,withSpring,Easing} from 'react-native-reanimated'
import {scheduleOnRN} from 'react-native-worklets'
import {GestureDetector,usePanGesture,usePinchGesture,useSimultaneousGestures} from 'react-native-gesture-handler'
import {LinearGradient} from 'expo-linear-gradient'
import {translate} from './words'
import {chain,scaleScore,type ScaleRound} from '../packages/game-core/scale'
import {Pic,T,CTA,Tap,useScreen,ink,white,center,spread,row,fill,gold} from './ui'
import {Back,navy} from './Chrome'
import {SkyWorld} from './Realms'
import {art} from './art'
import {fx} from './sound'
import {Tally} from './Motion'

type Info={pxWidth:number,pxHeight:number,real:{pxPerMeter:number}}
const benchmarks: {id:string,width:number,height:number,pxPerMeter:number}[]=require('../art/benchmarks/sizes.json')
const measurements:Record<string,Info>={
 ...Object.fromEntries(benchmarks.map(p=>[p.id,{pxWidth:p.width,pxHeight:p.height,real:p}])),
 ...require('../art/scale/anchors.json'),
 fridge:{pxWidth:338,pxHeight:687,real:{pxPerMeter:357.358}},
}
function dimensions(id:string){
 const obj=measurements[id]
 if(!obj)throw Error('Missing calibrated scale art for '+id)
 const px=obj.real.pxPerMeter
 return {width:obj.pxWidth/px,height:obj.pxHeight/px,size:768/px}
}
// Animate the scenery on the UI thread. Only the number needs a React update
// when the ruler crosses a measurement that can be submitted.
function Measurement({value,step,initial,unit,short,truth}:{value:SharedValue<number>,step:number,initial:number,unit:string,short:boolean,truth?:number}){
 const [reading,setReading]=useState(initial)
 useAnimatedReaction(
  ()=>Math.round(Math.round(value.value/step)*step*100)/100,
  (n,last)=>{if(last!==n&&truth===undefined)scheduleOnRN(setReading,n)},
  [step,truth,value]
 )
 return <T title color={gold} size={short?22:26} testID="guess">{truth??reading} {unit}</T>
}
function LandingDust({burst,side,size}:{burst:SharedValue<number>,side:number,size:number}){
 const style=useAnimatedStyle(()=>{
   const u=burst.value
   return {opacity:Math.sin(Math.PI*u)*.55,transform:[
     {translateX:side*size*(.3+u*.8)},{translateY:-size*.52*u},{scale:.4+u*.92}
   ]}
 })
 return <Animated.View style={[{position:'absolute',left:-size*.5,bottom:-size*.18},style]}>
   <Pic name={side>0?'icons/cloud1':'icons/cloud0'} size={size} style={{height:size*.6}}/>
 </Animated.View>
}
type Props={round:ScaleRound,intro?:boolean,exit:()=>void,finish:(guess:number)=>void,target?:number,step?:number,world?:number}
export function ScaleView({round,intro=false,exit,finish,target,step=0,world=1}:Props){
 const {w,h,reduced,large,locale}=useScreen()
 const left=chain[round.reference],item=chain[round.piece]
 const [settling,settle]=useState(false)
 const [guess,remember]=useState(round.start)
 const lastValue=useRef(round.start),busy=useRef(false)
 const {truth,lo,hi,step:delta}=item
 const a=dimensions(left.id),b=dimensions(item.id)
 const short=h<744,compact=h<660||short&&large
 const [available,setAvailable]=useState(Math.max(200,h-335))
 const size=Math.max(145,Math.min(w-12,available*1.14))
 const floor=size*.224,stageW=size*1.108,stageH=stageW*1300/1200
 // Reserve the largest allowed guess up front. Tuning the fridge never
 // moves the TV, changes the scale of the ruler or slides the feet sideways.
 const largest=hi/truth
 const unit=Math.min(size*.863/(a.width+b.width*largest),size*.60/Math.max(a.height,b.height*largest))
 const aw=unit*a.width,bw=unit*b.width*largest,refSize=unit*a.size,mySize=unit*b.size
 const gap=size*.054,inset=refSize<30
 const first=(size-bw-gap)*.5,second=(size+aw+gap)*.5+(inset?size*.083:0)
 const detail=Math.min(75,size*.18)
 const value=useSharedValue(round.start),base=useSharedValue(round.start)
 const locked=useSharedValue(false),drop=useSharedValue(0),display=useSharedValue(reduced?1:0)
 const burst=useSharedValue(0)
 const lastMark=useSharedValue(-1),lastAudio=useRef(0)
 const timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
 const settleRef=useRef(finish);settleRef.current=finish
 const trackWidth=w-128
 const deltaScale=(hi-lo)
 function rememberFinal(n:number){
    if(busy.current)return
    lastValue.current=n;remember(n)
 }
 function detent(v:number){
   const ms=performance.now()
   if(ms-lastAudio.current>164){lastAudio.current=ms;fx('stretching',.8+.32*v)}
 }
 function move(next:number){
   'worklet'
   if(locked.value)return
   value.value=Math.max(lo,Math.min(hi,next))
   const ratio=(value.value-lo)/deltaScale
   const mark=Math.floor(ratio*7)
   if(lastMark.value!==mark){lastMark.value=mark;scheduleOnRN(detent,ratio)}
 }
 function release(){
   'worklet'
   if(!locked.value){
     const num=Math.max(lo,Math.min(hi,Math.round(value.value/delta)*delta))
     value.value=num
     scheduleOnRN(rememberFinal,Math.round(num*1000)/1000)
   }
 }
 function nudge(by:number){
   if(locked.value)return
   const next=Number(Math.min(hi,Math.max(lo,lastValue.current+by*delta)).toFixed(2))
   value.value=next
   rememberFinal(next)
 }
 // Browser pinch recognition waits through two successive slop thresholds.
 // Read the touch span immediately, keeping native recognition on the UI thread.
 const two=useRef<{span:number,initial:number}|null>(null)
 function browserPinch(event:GestureResponderEvent){
   const fingers=event.nativeEvent.touches
   if(fingers.length<2){
     if(two.current){two.current=null;release()}
     return
   }
   const [a,b]=[fingers[0],fingers[1]]
   const span=Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY)
   if(!span)return
   if(!two.current){two.current={span,initial:value.value};return}
   move(two.current.initial*span/two.current.span)
 }
 const touch=Platform.OS==='web'?{onTouchStart:browserPinch,onTouchMove:browserPinch,onTouchEnd:browserPinch,onTouchCancel:()=>{two.current=null;release()}}:{}
 const pan=usePanGesture({
   minDistance:1,maxPointers:1,
   onBegin:()=>{base.value=value.value},
   onUpdate:e=>{move(base.value+deltaScale*(e.translationX*.68-e.translationY)/(size*.72))},
   onFinalize:release
 })
 const pinch=usePinchGesture({enabled:Platform.OS!=='web',onBegin:()=>{base.value=value.value},onUpdate:e=>{move(base.value*e.scale)},onFinalize:release})
 const gestures=useSimultaneousGestures(pan,pinch)
 const track=usePanGesture({
   minDistance:0,onBegin:e=>{move(lo+deltaScale*(e.x-14)/(trackWidth-28))},
   onUpdate:e=>{move(lo+deltaScale*(e.x-14)/(trackWidth-28))},onFinalize:release
 })
 const lens=useAnimatedStyle(()=>{
  const zoom=1+(1-display.value)*(step===0?.04:.38)
  return {opacity:.9+.1*display.value,transform:[{translateY:(1-zoom)*size*.335},{scale:zoom}]}
 })
 const leftStyle=useAnimatedStyle(()=>{
   return {transform:[{translateX:step>0?(1-display.value)*size*.23:0}]}
 })
 const rightStyle=useAnimatedStyle(()=>{
   const ratio=value.value/truth
   return {opacity:Math.min(1,display.value*1.7),transform:[{translateY:(1-ratio)*mySize*.44+drop.value},{scale:ratio}]}
 })
 const thumb=useAnimatedStyle(()=>({transform:[{translateX:(value.value-lo)/deltaScale*(trackWidth-28)}]}))
 const meter=useAnimatedStyle(()=>({transform:[{translateX:((value.value-lo)/deltaScale-1)*(trackWidth-28)}]}))
 useEffect(()=>{
  display.value=withTiming(1,{duration:reduced?0:340,easing:Easing.out(Easing.cubic)})
  return ()=>clearTimeout(timer.current)
 },[])
 function answer(){
   if(busy.current)return
   const chosen=Math.max(lo,Math.min(hi,Number((Math.round(value.value/delta)*delta).toFixed(2))))
   busy.current=true;locked.value=true;remember(chosen);settle(true)
   value.value=withTiming(truth,{duration:reduced?0:233,easing:Easing.out(Easing.cubic)})
   if(!reduced){
     drop.value=withSequence(withTiming(-size*.079,{duration:103}),withTiming(3,{duration:138,easing:Easing.in(Easing.quad)}),withSpring(0,{damping:9,stiffness:260}))
     burst.value=withDelay(241,withTiming(1,{duration:330,easing:Easing.out(Easing.quad)}))
   }
   timer.current=setTimeout(()=>{
     const weight=truth*(item.unit==='cm'?.01:item.unit==='km'?1000:1)
     fx('object-lands',weight<.25?1.13:weight<1?1.03:weight<4?.92:.83)
     timer.current=setTimeout(()=>settleRef.current(chosen),reduced?465:780)
   },reduced?0:241)
 }
 useLayoutEffect(()=>{
  if(Platform.OS!=='web')return
  const key=(e:KeyboardEvent)=>{
   if(e.ctrlKey||e.altKey||e.metaKey||e.isComposing)return
   if(e.key.startsWith('Arrow')){e.preventDefault();nudge(e.key==='ArrowUp'||e.key==='ArrowRight'?1:-1)}
   if(e.key==='Enter'&&document.activeElement===document.body)answer()
  }
  window.addEventListener('keydown',key)
  return ()=>window.removeEventListener('keydown',key)
 },[])
 const points=scaleScore(guess,truth)
 const name=item.id==='cat'?'Pip':item.id==='tv'?'TV':item.name
 const subject=name==='TV'?name:name.toLowerCase().replace(/^the /,'')
 const shortName=left.id==='cat'?'Pip':left.id==='tv'?'TV':left.name
 const hasStage=!!art['scale/stage']&&world===0
 return <View testID="scale" style={{flex:1,backgroundColor:navy}}>
    <SkyWorld world={world} flight={false}/>
    <LinearGradient colors={['#111D3AC4','#101A2B00']} style={{...fill,height:h*.221}}/>
    <View style={{...spread,marginHorizontal:14,paddingTop:compact?3:short?8:17}}>
     {intro?<View style={{width:44}}/>:<Back onPress={exit}/>}
     <View style={{...row,gap:4}}>
      <T title color="#FFDA64" size={17} style={{letterSpacing:2,textShadowColor:ink,textShadowRadius:4}}>TO SCALE</T>
     </View>
     <View style={{width:44,...row}}>{(target!==undefined||intro)&&<><Pic name="icons/banner" size={26}/><T size={17} title color={white}>{target??42}</T></>}</View>
    </View>
    <View style={{...center,paddingHorizontal:12,marginTop:compact?0:short?6:18,gap:3}}>
      <T title color={white} size={Math.min(name.length>=10?Math.floor(w*(large?.069:.081)):44,short?32:w*.113)} style={{textShadowColor:'#492C54',textShadowRadius:3,textShadowOffset:{width:0,height:3}}}>
        {settling?(points===100?'Spot on!':points>=80?'Sharp eye!':guess<truth?'A little small':'A little big'):item.id==='cat'?'Size up Pip':'Size the '+subject}
      </T>
      <T title color={white} size={short?17:19} style={{textShadowRadius:4,textShadowColor:ink,textShadowOffset:{width:0,height:1}}}>
       {settling?'You chose '+guess+' '+item.unit:item.id==='cat'&&left.id==='ball'?'How tall is he next to the ball?':item.id==='fridge'&&left.id==='tv'?'How tall is it next to the TV?':'Match the real '+(item.axis==='diameter'?'size':item.axis)}
      </T>
    </View>
    <GestureDetector gesture={gestures} touchAction="none">
     <View testID="scale-scene" {...touch} collapsable={false} onLayout={e=>setAvailable(e.nativeEvent.layout.height)}
        style={{flex:1,justifyContent:'flex-end',alignItems:'center'}}>
       <View pointerEvents="none" style={{width:size,height:size*.9,marginBottom:Math.max(0,available-size*.9)*.28}}>
        {hasStage?<View style={{position:'absolute',width:stageW,height:stageH,left:(size-stageW)/2,bottom:floor-stageH*.22}}>
         <Pic name="scale/stage" size={stageW} style={{height:stageH}}/>
        </View>:<Pic name="icons/dais" size={size*1.07} style={{height:size*.571,position:'absolute',bottom:-size*.077,left:-size*.035}}/>}
        <Animated.View style={[{position:'absolute',bottom:floor-size*.165,width:size,height:size},lens]}>
          <Animated.View testID="scale-reference" style={[{position:'absolute',left:first-refSize*.5,bottom:size*.165-refSize*.06},leftStyle]}>
           <Pic name={'scale/'+left.id} size={refSize}/>
          </Animated.View>
          <Animated.View testID="scale-target" style={[{position:'absolute',left:second-mySize*.5,bottom:size*.165-mySize*.06},rightStyle]}>
           <Pic name={'scale/'+item.id} size={mySize}/>
          </Animated.View>
          {settling&&!reduced&&<View style={{position:'absolute',left:second,bottom:size*.165}}>
           {[-1,1].map(side=><LandingDust key={side} side={side} burst={burst} size={Math.max(18,Math.min(47,unit*b.width*.39))}/>)}
          </View>}
        </Animated.View>
        {inset&&<View testID="scale-magnifier" style={{position:'absolute',left:size*.025,bottom:floor+size*.135,backgroundColor:ink,borderWidth:1.5,borderRadius:14,borderColor:gold,padding:4,...center}}>
          <Pic name={'scale/'+left.id} size={detail}/>
          <T color={white} title size={15}>×{Math.round(detail/refSize)}</T>
        </View>}
       </View>
     </View>
    </GestureDetector>
    <LinearGradient colors={['#0B203900','#0C213EF8',navy]} locations={[0,.21,1]} style={{paddingHorizontal:17,paddingTop:compact?5:14,marginTop:compact?-3:-15,paddingBottom:compact?8:short?14:24,gap:compact?2:short?5:12}}>
      <View style={{...row,marginHorizontal:3,gap:10}}>
       <View style={{flex:1,...center}}>
        <T title size={short?17:19} color={white}>{shortName}</T>
        <T title color="#76F7CB" size={short?22:26}>{left.truth} {left.unit}</T>
       </View>
       <View style={{width:1,height:44,backgroundColor:'#597290'}}/>
       <View style={{flex:1,...center}}>
        <T title color={white} size={short?17:19}>{name}</T>
        <Measurement value={value} step={delta} initial={round.start} short={short} unit={item.unit} truth={settling?truth:undefined}/>
       </View>
      </View>
      <View style={spread}>
        <Tap label="Smaller" onPress={()=>nudge(-1)} style={{...center}}><T title size={32} color={white}>−</T></Tap>
        <GestureDetector gesture={track} touchAction="none">
         <View accessible accessibilityRole="adjustable" accessibilityLabel={translate(locale??'en','Resize '+name)} accessibilityValue={{min:lo,max:hi,now:guess}} testID="ruler" accessibilityActions={[{name:'increment'},{name:'decrement'}]}
          onAccessibilityAction={e=>nudge(e.nativeEvent.actionName==='increment'?1:-1)}
          style={{width:trackWidth,height:52,justifyContent:'center'}}>
           <View style={{marginHorizontal:14,height:9,backgroundColor:'#485F7B',borderRadius:6,overflow:'hidden'}}>
             <Animated.View style={[{height:9,backgroundColor:'#33D5A7',borderRadius:6},meter]}/>
           </View>
           <Animated.View style={[{position:'absolute',left:-3,width:34,height:34,borderColor:'#FFE9A0',borderWidth:3,backgroundColor:gold,borderRadius:18,boxShadow:'0 3px 0 #A06009',...center},thumb]}>
             <View style={{...row,gap:3}}>{[0,1,2].map(i=><View key={i} style={{width:2,height:12,borderRadius:1,backgroundColor:'#A86409'}}/>)}</View>
           </Animated.View>
         </View>
        </GestureDetector>
        <Tap label="Larger" onPress={()=>nudge(1)} style={{...center}}><T title size={32} color={white}>+</T></Tap>
      </View>
      {settling?<View testID="scale-stamp" accessible accessibilityLabel={points+' / 100'} style={{...row,height:64,gap:7}}>
       {points>=80&&<Pic name="icons/medal" size={42}/>}
       <Tally end={points} size={35} quiet={reduced||points<=42}/>
       <T color={white} title size={22}>/ 100</T>
      </View>:<CTA label="Lock size" onPress={answer} testID="drop"/>}
      {!compact&&<T size={15} color="#C2D9EF">{settling?'True size · '+truth+' '+item.unit:'Drag up or pinch to resize '+(item.id==='cat'?name:'the '+subject)}</T>}
    </LinearGradient>
 </View>
}
